import { DEFAULT_SKILL_CUES } from './LicensedAudioCatalog.js';

export const ANCHOR_AUDIO_EVENTS = Object.freeze([
  'windup', 'release', 'hit', 'guard-break', 'cargo-launch', 'endpoint', 'end'
]);
export const MAGNETIC_AUDIO_EVENTS = Object.freeze([
  'gather', 'lock', 'fire', 'magnetize', 'home', 'demagnetize',
  'reflect', 'reflect-hit', 'hit', 'end'
]);
export const SHAFT_AUDIO_EVENTS = Object.freeze(['warning', 'erupt', 'front', 'sustain', 'hit', 'burn', 'lift', 'end']);
export const RUSH_AUDIO_EVENTS = Object.freeze(['warning', 'dash', 'stop', 'hit', 'end']);
export const PHANTOM_AUDIO_EVENTS = Object.freeze(['release', 'pass-terrain', 'hit', 'parried']);
// CC0 defaults only. Unavailable dash/hit/burn roles are intentionally silent;
// authoritative events still retire the skill's old borrowed cannon cue.
const NEXT_LEGACY_KEYS = Object.freeze({
  'shaft.warning': 'destruction_charge_clean', 'shaft.erupt': 'destruction_fire_clean',
  'rush.warning': 'destruction_charge_clean', 'rush.dash': 'destruction_fire_clean',
  'phantom.release': 'destruction_fire_clean'
});
export const NEXT_SKILL_AUDIO_CUES = Object.freeze(Object.fromEntries(
  Object.entries(DEFAULT_SKILL_CUES).map(([role, cue]) => [role,
    Object.freeze({ ...(cue || { key: null }), legacyKey: NEXT_LEGACY_KEYS[role] })])
));
const NEXT_LEGACY_EVENTS = Object.freeze({
  'shaft-jet-warning': ['shaft', 'destruction_charge_clean'],
  'shaft-jet-fired': ['shaft', 'destruction_fire_clean'],
  'rush-warning': ['rush', 'destruction_charge_clean'],
  'rush-dash': ['rush', 'destruction_fire_clean'],
  'slash-strike': ['phantom', 'destruction_fire_clean']
});
const LEGACY_KEYS = Object.freeze({
  anchor: new Set(['destruction_charge_clean', 'destruction_fire_clean']),
  scavenger: new Set(['destruction_charge_clean', 'destruction_fire_clean', 'tumie_servo_warning_clean']),
  magnetic: new Set(['destruction_charge_clean', 'destruction_fire_clean']),
  shaft: new Set(['destruction_charge_clean', 'destruction_fire_clean']),
  rush: new Set(['destruction_charge_clean', 'destruction_fire_clean']),
  phantom: new Set(['destruction_fire_clean'])
});
const canonicalSkill = name => ({
  anchorSweep: 'anchor', 'anchor-sweep': 'anchor', anchor: 'anchor',
  scavenger: 'scavenger', magnetic: 'magnetic', 'rail-tether': 'magnetic',
  shaft: 'shaft', shaftJet: 'shaft', 'shaft-jet': 'shaft',
  rush: 'rush', scare: 'rush', phantom: 'phantom', slaughter: 'phantom'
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
    this.magneticVoices = new Map();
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
        skill: c.skill, castId: c.id, stage: c.stage, loops: [...c.loops.keys()],
        entityIds: [...(c.entities?.keys() || [])], observation: c.observation, lastLogKind: c.lastLogKind
      })),
      voices: this.sounds.size, releasedMagneticVoices: this.magneticVoices.size
    };
  }

  start() {
    if (this.running || this.destroyed || !this.audio) return this;
    this.running = true;
    for (const type of ANCHOR_AUDIO_EVENTS) this.bind('anchor-' + type, p => this.onAnchor(type, p));
    for (const type of MAGNETIC_AUDIO_EVENTS) this.bind('magnetic-' + type, p => this.onMagnetic(type, p));
    this.bind('scavenger-vfx', p => this.onScavenger(p?.type, p));
    for (const type of SHAFT_AUDIO_EVENTS) this.bind('shaft-jet-' + type, p => this.onShaft(type, p));
    for (const type of RUSH_AUDIO_EVENTS) this.bind('rush-' + type, p => this.onRush(type, p));
    for (const type of PHANTOM_AUDIO_EVENTS) this.bind('phantom-' + type, p => this.onPhantom(type, p));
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
    // Boss casting ends independently of already released crates. Detached
    // launch tails remain under their actual crate, never under caster cleanup.
    if (type === 'end') return this.end(this.find('magnetic', p.castId), true);
    if (type === 'reflect' || type === 'reflect-hit' || (type === 'hit' && p.target === 'range-end')) {
      this.stopMagneticVoice(p.castId, p.crateId);
    }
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
      this.play(c, 'drone_locking_beep_clean', { bus: 'warning', volume: 0.18, cooldownMs: 120, position: finitePoint(p) || c.position });
    } else if (type === 'fire' && this.once(c, type, p.crateId)) {
      this.claim(c, 'destruction_fire_clean');
      this.playMagneticVoice(c, p);
    }
    // Reflect/hit feedback already travels through player Parry/environment
    // hit entries. Preserve it once; emitted crates may outlive cast recovery.
  }

  magneticVoiceToken(castId, crateId) { return JSON.stringify([String(castId), String(crateId)]); }
  playMagneticVoice(c, p) {
    const voice = { castId: c.id, crateId: String(p.crateId), position: finitePoint(p) || c.position };
    const sound = this.play(c, 'destruction_fire_clean', { cooldownMs: 80, position: () => voice.position });
    if (!sound) return;
    // It is still globally owned for R/inspection/result/shutdown/rewind.
    c.sounds.delete(sound);
    const token = this.magneticVoiceToken(c.id, p.crateId); voice.sound = sound;
    this.magneticVoices.set(token, voice);
    const release = () => { if (this.magneticVoices.get(token) === voice) this.magneticVoices.delete(token); };
    sound.once?.('complete', release); sound.once?.('destroy', release);
  }
  stopMagneticVoice(castId, crateId) {
    const token = this.magneticVoiceToken(castId, crateId), voice = this.magneticVoices.get(token);
    if (!voice) return;
    this.magneticVoices.delete(token); this.audio.stopSound(voice.sound); this.sounds.delete(voice.sound);
  }
  updateMagneticVoices() {
    const flights = this.scene.encounter?.pressure?.magnetic?.flights;
    // Legacy fixtures/scenes without this view have no authority to retire a
    // released entity. Real core drop/reflect/removal owns the terminal state.
    if (!Array.isArray(flights)) return;
    for (const voice of [...this.magneticVoices.values()]) {
      const flight = flights.find(f => String(f.id) === voice.castId && String(f.b?.id) === voice.crateId);
      if (!flight || flight.phase !== 'shot' || flight.b.hp <= 0) {
        this.stopMagneticVoice(voice.castId, voice.crateId); continue;
      }
      const b = flight.b, position = finitePoint({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
      if (position) voice.position = position;
    }
  }

  entity(c, id, point) {
    c.entities ||= new Map();
    const key = String(id), entity = c.entities.get(key) || { id: key, position: c.position };
    entity.position = finitePoint(point) || entity.position;
    c.entities.set(key, entity);
    return entity;
  }
  cue(c, role, identity = '', options = {}) {
    const defaults = NEXT_SKILL_AUDIO_CUES[role];
    const overrides = this.scene.registry?.get?.('gameConfig')?.audio?.skillCues;
    const override = overrides && Object.hasOwn(overrides, role) ? overrides[role] : undefined;
    const cue = { ...defaults, ...(typeof override === 'string' ? { key: override } : override || {}) };
    if (override === null) cue.key = null;
    // Silence is deliberate, even when a replacement has not been preloaded.
    // A claim is usable only by the exact same-cast legacy call below.
    if (defaults.legacyKey) {
      c.legacyClaims ||= new Map();
      c.legacyClaims.set(defaults.legacyKey, { at: Math.round(this.clock), identity: role.startsWith('shaft.') ? '' : String(identity), consumed: false });
    }
    if (!cue.key) return null;
    const { key, legacyKey, ...config } = cue;
    const bus = ['sfx', 'warning', 'ambience'].includes(config.bus) ? config.bus : 'sfx';
    const sound = this.play(c, key, { ...config, ...options, bus, clockDomain: 'world', category: c.skill + ':' + role });
    if (sound && cue.loop) c.loops.set(role + ':' + identity, sound);
    return sound;
  }

  onShaft(type, p = {}) {
    if (type === 'end') return this.end(this.find('shaft', p.castId), p.reason !== 'complete');
    if (!this.canReceive()) return;
    const c = type === 'warning' ? this.cast('shaft', p) : this.find('shaft', p.castId);
    if (!c) return;
    c.stage = type;
    if (type === 'warning' && this.once(c, type)) {
      for (const column of p.columns || []) this.entity(c, column.id, { x: column.x, y: column.bottomY });
      const columns = [...(c.entities?.values() || [])];
      if (columns.length) c.position = { x: columns.reduce((sum, e) => sum + e.position.x, 0) / columns.length, y: columns[0].position.y };
      this.cue(c, 'shaft.warning');
    } else if (type === 'erupt' && this.once(c, type, p.columnId)) {
      const entity = c.entities?.get(String(p.columnId));
      // Column identities remain separate, but the old cannon cue is cast-wide.
      this.stopLoop(c, 'shaft.warning:');
      this.cue(c, 'shaft.erupt', p.columnId, { position: () => entity?.position || c.position });
    } else if (type === 'front') {
      const entity = c.entities?.get(String(p.columnId));
      if (entity && Number.isFinite(p.frontY)) entity.position = { x: entity.position.x, y: p.frontY };
    } else if (type === 'sustain' && this.once(c, type, p.columnId)) {
      const entity = c.entities?.get(String(p.columnId));
      this.cue(c, 'shaft.sustain', p.columnId, { position: () => entity?.position || c.position });
    } else if (type === 'burn') {
      c.burnState = p.state;
      if (p.state === 'end') this.stopLoop(c, 'shaft.burn:');
      else if (this.once(c, type)) this.cue(c, 'shaft.burn');
    }
    // hit and lift observe real outcomes; existing common hurt/A4 stays single.
  }

  onRush(type, p = {}) {
    if (type === 'end') return this.end(this.find('rush', p.castId), p.reason !== 'complete');
    if (!this.canReceive()) return;
    const c = type === 'warning' ? this.cast('rush', p) : this.find('rush', p.castId);
    if (!c) return;
    c.position = finitePoint(p) || c.position; c.stage = type;
    const entity = this.entity(c, p.segment, p);
    if (type === 'warning' && this.once(c, type, p.segment)) {
      this.stopLoops(c); this.cue(c, 'rush.warning', p.segment);
    } else if (type === 'dash' && this.once(c, type, p.segment)) {
      this.stopLoops(c); this.cue(c, 'rush.dash', p.segment, { position: () => entity.position });
    } else if (type === 'stop' && this.once(c, type, p.segment)) {
      this.stopLoops(c);
      // Only an actual wall collision supports the optional plate impact.
      if (p.reason === 'wall') this.cue(c, 'rush.stop', p.segment, { position: () => entity.position });
    }
  }

  onPhantom(type, p = {}) {
    if (!this.canReceive() || p.index === undefined) return;
    const action = this.currentAction('phantom', this.scene.encounter);
    if (action?.castId !== p.castId) return;
    const point = type === 'release' ? { x: p.spawnX, y: p.spawnY } : p;
    const c = type === 'release' ? this.cast('phantom', p) : this.find('phantom', p.castId);
    if (!c) return;
    const entity = this.entity(c, p.index, point); entity.unit = p.unit; c.stage = type;
    if (type === 'release' && this.once(c, type, p.index)) {
      this.cue(c, 'phantom.release', p.index, { position: () => entity.position });
    } else if (type === 'pass-terrain' && this.once(c, type, p.index)) {
      // Digital traversal, once per actual phantom; never a fabricated impact.
      this.cue(c, 'phantom.passTerrain', p.index, { position: () => entity.position });
    }
    // Parry affects this slash only. Its event must not stop the retained combo.
  }

  suppressNext(key, context, encounter) {
    const latest = encounter?.logs?.at?.(-1), expected = NEXT_LEGACY_EVENTS[latest?.kind];
    if (!expected || expected[1] !== key || latest.at !== Math.round(this.clock)) return false;
    const skill = expected[0], explicit = canonicalSkill(context.skill || context.skillName);
    if (explicit && explicit !== skill) return false;
    const action = this.currentAction(skill, encounter), id = action?.id ?? action?.castId;
    if (!id || (context.castId !== undefined && context.castId !== id) || (latest.castId !== undefined && latest.castId !== id)) return false;
    const c = this.find(skill, id), claim = c?.legacyClaims?.get(key);
    const identity = skill === 'rush' ? latest.segment : skill === 'phantom' ? latest.index : '';
    if (!claim || claim.consumed || claim.at !== Math.round(this.clock) || claim.identity !== String(identity)) return false;
    claim.consumed = true; this.metrics.suppressed++; return true;
  }

  observeMissiles() {
    // da67 has no missile emitter and direct mixer voices bypass the gate.
    // Read actual audit/entities only; playing here would duplicate those voices.
    const e = this.scene.encounter, action = e?.pressure?.arsenal?.action;
    if (action?.kind !== 'missiles' || !action.castId) return;
    const c = this.find('missiles', action.castId) || this.cast('missiles', { castId: action.castId });
    c.stage = action.stage; c.observation = 'audit-only';
    for (const missile of action.missiles || []) {
      const entity = this.entity(c, missile.index, missile);
      entity.stage = missile.done ? 'done' : missile.locked ? 'locked' : 'flight';
    }
    const row = e.audit?.findLast(row => row.castId === action.castId && /^(missile-|arsenal-warning)/.test(row.kind));
    c.lastLogKind = row?.kind;
  }

  ownsDirectCue(key, skillName) {
    const skill = canonicalSkill(skillName);
    return !!skill && !!LEGACY_KEYS[skill]?.has(key);
  }
  currentAction(skill, encounter) {
    const pressure = encounter?.pressure;
    if (skill === 'anchor') return pressure?.anchorSweep?.action;
    if (skill === 'magnetic') return pressure?.magnetic?.action;
    if (skill === 'shaft') return pressure?.shaftJet?.action;
    if (skill === 'rush') return pressure?.action?.kind === 'scare' ? pressure.action : null;
    if (skill === 'phantom') return pressure?.arsenal?.action?.kind === 'slaughter' ? pressure.arsenal.action : null;
    if (skill === 'missiles') return pressure?.arsenal?.action?.kind === 'missiles' ? pressure.arsenal.action : null;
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
    if (this.suppressNext(key, context, encounter)) return true;
    const now = Math.round(this.clock);
    const explicitSkill = canonicalSkill(context.skill || context.skillName);
    if (['shaft', 'rush', 'phantom'].includes(explicitSkill)) return false;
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
      if (['shaft', 'rush', 'phantom'].includes(skill)) continue;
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
    else {
      this.updateMagneticVoices();
      this.observeMissiles();
      for (const c of [...this.casts.values()]) {
        const action = this.currentAction(c.skill, this.scene.encounter);
        if (c.skill === 'rush' && action?.castId === c.id) {
          const b = this.scene.boss?.body;
          if (b) { c.position = { x: b.center.x, y: b.bottom }; this.entity(c, action.segment, c.position); }
        }
        if (!['phantom', 'missiles'].includes(c.skill)) continue;
        if ((action?.id ?? action?.castId) !== c.id) this.end(c, true);
        else if (c.skill === 'phantom') {
          for (const strike of action.strikes || []) {
            if (strike.released && !strike.done) this.entity(c, strike.index, { x: strike.previous, y: strike.feet });
          }
        }
      }
    }
    this.lastClock = now;
  }
  clear() {
    for (const c of [...this.casts.values()]) this.end(c, true);
    for (const sound of [...this.sounds]) this.audio.stopSound(sound);
    this.sounds.clear();
    this.magneticVoices.clear();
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

