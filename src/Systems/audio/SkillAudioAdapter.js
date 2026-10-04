export const ANCHOR_AUDIO_EVENTS = Object.freeze([
  'windup', 'release', 'hit', 'guard-break', 'cargo-launch', 'endpoint', 'end'
]);
export const MAGNETIC_AUDIO_EVENTS = Object.freeze([
  'gather', 'lock', 'fire', 'magnetize', 'home', 'demagnetize',
  'reflect', 'reflect-hit', 'hit', 'end'
]);
const LEGACY_KEYS = Object.freeze({
  anchor: new Set(['destruction_charge_clean', 'destruction_fire_clean']),
  scavenger: new Set(['destruction_charge_clean', 'destruction_fire_clean', 'tumie_servo_warning_clean']),
  magnetic: new Set(['destruction_charge_clean', 'destruction_fire_clean'])
});
const canonicalSkill = name => ({
  anchorSweep: 'anchor', 'anchor-sweep': 'anchor', anchor: 'anchor',
  scavenger: 'scavenger', magnetic: 'magnetic', 'rail-tether': 'magnetic'
})[name];
const terminalScavenger = new Set(['cancel', 'field-end']);
const finitePoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;

/**
 * Presentation only: audio follows the exact VFX cast events. No damage,
 * surface selection, attack timing, or independent skill state lives here.
 */
export default class SkillAudioAdapter {
  constructor(scene, audio = scene.audioSystem) {
    this.scene = scene;
    this.audio = audio;
    this.running = false;
    this.destroyed = false;
    this.casts = new Map();
    this.sounds = new Set();
    this.handlers = new Map();
    this.lastClock = this.clock;
    this.metrics = { events: 0, voices: 0, suppressed: 0, cleaned: 0 };
    this.tick = () => this.update();
    this.shutdown = () => this.destroy();
  }

  // All skill claims and lifecycle checks use the same world domain. The
  // encounter clock is only a compatibility fallback for scenes without it.
  get clock() { return this.scene.clocks?.worldNow ?? this.scene.encounter?.clock ?? this.scene.time?.now ?? 0; }
  get state() {
    return {
      running: this.running, destroyed: this.destroyed, ...this.metrics,
      casts: [...this.casts.values()].map(c => ({
        skill: c.skill, castId: c.id, stage: c.stage, loops: [...c.loops.keys()]
      })),
      voices: this.sounds.size
    };
  }

  start() {
    if (this.running || this.destroyed || !this.audio) return this;
    this.running = true;
    for (const type of ANCHOR_AUDIO_EVENTS) this.bind('anchor-' + type, p => this.onAnchor(type, p));
    for (const type of MAGNETIC_AUDIO_EVENTS) this.bind('magnetic-' + type, p => this.onMagnetic(type, p));
    this.bind('scavenger-vfx', p => this.onScavenger(p?.type, p));
    this.scene.events.on('postupdate', this.tick);
    this.scene.events.once('shutdown', this.shutdown);
    return this;
  }

  bind(event, handler) {
    this.handlers.set(event, handler);
    this.scene.events.on(event, handler);
  }
  handlesEvent(event) {
    return this.running && !this.destroyed && this.handlers.has(event);
  }
  canReceive() {
    return this.running && !this.destroyed && !this.scene.inspection && !this.scene.encounter?.result;
  }
  cast(skill, p = {}) {
    if (!p.castId) return null;
    const id = String(p.castId), token = skill + ':' + id;
    let c = this.casts.get(token);
    if (!c) {
      c = { skill, id, token, stage: null, position: null, loops: new Map(), sounds: new Set(), seen: new Set(), claims: new Map() };
      this.casts.set(token, c);
    }
    c.position = finitePoint(p) || finitePoint(p.origin) || finitePoint(p.boss) || c.position;
    this.metrics.events++;
    return c;
  }
  claim(c, key) { c.claims.set(key, Math.round(this.clock)); }
  once(c, event, identity = '') {
    const token = event + ':' + identity;
    if (c.seen.has(token)) return false;
    c.seen.add(token);
    return true;
  }

  play(c, key, options = {}) {
    const sound = this.audio.playKey(key, {
      bus: 'sfx', clockDomain: 'world', volume: 0.65, cooldownMs: 0, maxConcurrent: 2,
      category: c.skill + ':' + key, position: () => c.position,
      ...options
    });
    if (!sound) return null;
    c.sounds.add(sound);
    this.sounds.add(sound);
    const release = () => { c.sounds.delete(sound); this.sounds.delete(sound); };
    sound.once?.('complete', release);
    sound.once?.('destroy', release);
    this.metrics.voices++;
    return sound;
  }
  startWarning(c) {
    if (c.loops.has('warning')) return;
    const sound = this.play(c, 'drone_locking_beep_loop_clean', {
      bus: 'warning', volume: 0.14, loop: true, maxConcurrent: 1,
      category: c.skill + ':warning-loop'
    });
    if (sound) c.loops.set('warning', sound);
  }
  stopLoop(c, name) {
    const sound = c.loops.get(name);
    if (!sound) return;
    c.loops.delete(name);
    this.audio.stopSound(sound);
    c.sounds.delete(sound);
    this.sounds.delete(sound);
  }
  stopLoops(c) { for (const name of [...c.loops.keys()]) this.stopLoop(c, name); }
  end(c, cancelled = false) {
    if (!c) return;
    this.stopLoops(c);
    if (cancelled) {
      for (const sound of [...c.sounds]) {
        this.audio.stopSound(sound);
        this.sounds.delete(sound);
      }
      c.sounds.clear();
    }
    this.casts.delete(c.token);
    this.metrics.cleaned++;
  }
  find(skill, id) { return this.casts.get(skill + ':' + id); }

  onAnchor(type, p = {}) {
    if (type === 'end') return this.end(this.find('anchor', p.castId), p.reason !== 'complete');
    if (!this.canReceive()) return;
    const c = this.cast('anchor', p);
    if (!c) return;
    c.stage = type;
    if (type === 'windup' && this.once(c, type)) {
      this.claim(c, 'destruction_charge_clean');
      this.play(c, 'destruction_charge_clean', { bus: 'warning' });
      this.startWarning(c);
    } else if (type === 'release' && this.once(c, type)) {
      this.stopLoops(c);
      this.claim(c, 'destruction_fire_clean');
      this.play(c, 'destruction_fire_clean');
    } else if (type === 'guard-break' && this.once(c, type)) {
      // Same approved metal-break asset, now owned by the shared audio mixer.
      c.guardBreakSound = this.play(c, 'anchor-gb-metal', { volume: 0.5, category: 'player:guard-break', maxConcurrent: 1 });
    }
    // hit retains the common player-hurt cue. Cargo/endpoint have no approved
    // dedicated source: their events are subscribed without inventing a sound.
  }

  onScavenger(type, p = {}) {
    if (terminalScavenger.has(type)) return this.end(this.find('scavenger', p.castId), type === 'cancel');
    if (!this.canReceive() || !type) return;
    const c = this.cast('scavenger', p);
    if (!c) return;
    c.stage = type;
    if (type === 'call' && this.once(c, type)) {
      this.claim(c, 'destruction_charge_clean');
      this.claim(c, 'tumie_servo_warning_clean');
      this.play(c, 'tumie_servo_warning_clean', { volume: 0.12 });
      this.play(c, 'destruction_charge_clean', { bus: 'warning' });
    } else if (type === 'launch' && this.once(c, type)) {
      this.claim(c, 'destruction_fire_clean');
      this.play(c, 'destruction_fire_clean', { volume: 0.12 });
    } else if (type === 'lock' && this.once(c, type)) {
      this.startWarning(c);
    } else if (type === 'fall' && this.once(c, type)) {
      this.stopLoops(c);
      this.claim(c, 'destruction_fire_clean');
      this.play(c, 'destruction_fire_clean');
    } else if (type === 'impact' && this.once(c, type)) {
      this.claim(c, 'destruction_fire_clean');
      this.play(c, 'destruction_fire_clean');
    }
    // field-update follows the live collision contour via the event position.
    // Common player hurt/dash cues remain the responsibility of their owner.
  }

  onMagnetic(type, p = {}) {
    if (type === 'end') return this.end(this.find('magnetic', p.castId), p.reason !== 'complete');
    if (!this.canReceive()) return;
    // Released flights can report hits after the cast ends; no audio state
    // should be recreated for those passive events.
    if (!['gather', 'lock', 'fire'].includes(type)) { this.metrics.events++; return; }
    const c = type === 'gather' ? this.cast('magnetic', p) : this.find('magnetic', p.castId);
    if (!c) return;
    c.stage = type;
    if (type === 'gather' && this.once(c, type)) {
      this.claim(c, 'destruction_charge_clean');
      this.play(c, 'destruction_charge_clean', { bus: 'warning' });
    } else if (type === 'lock' && this.once(c, type, p.crateId)) {
      this.play(c, 'drone_locking_beep_clean', { bus: 'warning', volume: 0.18, cooldownMs: 120 });
    } else if (type === 'fire' && this.once(c, type, p.crateId)) {
      this.claim(c, 'destruction_fire_clean');
      this.play(c, 'destruction_fire_clean', { cooldownMs: 80 });
    }
    // Reflect/hit feedback already travels through player Parry/environment
    // hit entries. Preserve it once; emitted crates may outlive cast recovery.
  }

  ownsDirectCue(key, skillName) {
    const skill = canonicalSkill(skillName);
    return !!skill && !!LEGACY_KEYS[skill]?.has(key);
  }
  currentAction(skill, encounter) {
    const pressure = encounter?.pressure;
    if (skill === 'anchor') return pressure?.anchorSweep?.action;
    if (skill === 'magnetic') return pressure?.magnetic?.action;
    const action = pressure?.skills?.action;
    return action?.kind === 'scavenger' ? action : null;
  }

  /**
   * Called ONLY by legacy shared playback entrances. Event playback never uses
   * this gate. Matching cast + same-tick evidence prevents global key muting.
   */
  suppressDirect(key, context = {}) {
    if (!this.running || this.destroyed) return false;
    const encounter = context.encounter || this.scene.encounter;
    const now = Math.round(this.clock);
    const explicitSkill = canonicalSkill(context.skill || context.skillName);
    if (explicitSkill) {
      const action = this.currentAction(explicitSkill, encounter);
      const id = context.castId ?? action?.id ?? action?.castId;
      const c = this.find(explicitSkill, id);
      if (c && this.ownsDirectCue(key, explicitSkill)) {
        this.metrics.suppressed++;
        return true;
      }
      return false;
    }

    const latest = encounter?.logs?.at?.(-1);
    const logSkill = latest?.kind?.startsWith('anchor-') ? 'anchor'
      : latest?.kind?.startsWith('magnetic-') ? 'magnetic'
      : latest?.kind?.startsWith('scavenger-') || (latest?.kind === 'skill-warning' && latest.attack === 'scavenger') ? 'scavenger'
      : null;
    if (logSkill && latest.at === now && this.ownsDirectCue(key, logSkill)) {
      const action = this.currentAction(logSkill, encounter);
      const c = this.find(logSkill, latest.castId ?? action?.id);
      // anchor fires its legacy cue immediately before anchor-release.
      const expectedKey = latest.kind === 'anchor-fired' || latest.kind === 'magnetic-fired' || latest.kind === 'scavenger-released'
        ? 'destruction_fire_clean' : latest.kind === 'anchor-warning' || latest.kind === 'magnetic-warning' || latest.kind === 'skill-warning'
          ? 'destruction_charge_clean' : null;
      if (c && expectedKey === key) { this.metrics.suppressed++; return true; }
    }

    for (const skill of Object.keys(LEGACY_KEYS)) {
      const action = this.currentAction(skill, encounter);
      const c = this.find(skill, action?.id ?? action?.castId);
      if (c && (!latest || latest.at !== now || logSkill === skill) && this.ownsDirectCue(key, skill) && c.claims.get(key) === now) {
        this.metrics.suppressed++;
        return true;
      }
    }
    return false;
  }

  update() {
    if (!this.running || this.destroyed) return;
    const now = this.clock;
    if (now < this.lastClock || this.scene.inspection || this.scene.encounter?.result) this.clear();
    this.lastClock = now;
  }
  clear() {
    for (const c of [...this.casts.values()]) this.end(c, true);
    for (const sound of [...this.sounds]) this.audio.stopSound(sound);
    this.sounds.clear();
  }
  destroy() {
    if (this.destroyed) return;
    this.clear();
    for (const [event, handler] of this.handlers) this.scene.events.off(event, handler);
    this.scene.events.off('postupdate', this.tick);
    this.scene.events.off('shutdown', this.shutdown);
    this.handlers.clear();
    this.running = false;
    this.destroyed = true;
  }
}

