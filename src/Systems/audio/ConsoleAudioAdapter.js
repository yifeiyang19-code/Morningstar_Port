// Presentation only: consumes core console events, including dfa88c4 pending cancel.
// No input binding, battery changes, effect registration or independent timer.
import { LICENSED_AUDIO } from './LicensedAudioCatalog.js';

export const CONSOLE_AUDIO_GAPS = Object.freeze({
  orbitalStrike: 'Generic CC0 energy/metal candidates are connected; dedicated heavy orbital body/tail and listening remain pending.',
  emp: 'Dedicated EMP audio needs a suitable licensed source; key 2 only confirms the command.',
  steam: 'A raw CC0 hiss exists; sustained pressure-steam suitability and loop continuity remain unverified.',
  heat: 'Dedicated port heat audio needs a suitable licensed source.',
  devices: 'Platform, portal and decoy world effects need dedicated licensed sources.'
});

const UI_CUES = Object.freeze({
  'console-open': { key: 'cc0_ui_confirm', volume: 0.30 },
  'console-close': { key: 'cc0_ui_confirm', volume: 0.18 },
  'console-region': { key: 'cc0_ui_confirm', volume: 0.16 },
  'console-key-begin': { key: 'cc0_ui_confirm', volume: 0.20 },
  'console-key-cancel': { key: 'cc0_ui_confirm', volume: 0.16 },
  'console-key-fire': { key: 'cc0_ui_confirm', volume: 0.32 },
  'console-key-reject': { key: 'cc0_ui_error', volume: 0.38 }
});
for (const cue of Object.values(UI_CUES)) Object.freeze(cue);
export const DEFAULT_CONSOLE_AUDIO_CUES = Object.freeze({
  ...UI_CUES,
  'console-orbital-lock': Object.freeze({ key: 'cc0_warning_loop', volume: 0.48 }),
  // Generic author-distributed CC0 candidates, pending material/mix listening.
  // The real strike/hit own these; key-fire only confirms the UI command.
  'console-orbital-strike': Object.freeze({ key: 'cc0_energy_launch', volume: 0.46 }),
  'console-orbital-hit': Object.freeze({ key: 'cc0_structure_metal', volume: 0.30 })
});
const WORLD_EVENTS = ['console-orbital-lock', 'console-orbital-strike', 'console-orbital-hit', 'console-orbital-end',
  'console-platform-create', 'console-platform-end', 'console-heat-start', 'console-heat-end',
  'console-portal-open', 'console-portal-close', 'console-portal-pass', 'decoy-start', 'decoy-revealed', 'decoy-end'];
const EVENTS = [...Object.keys(UI_CUES), ...WORLD_EVENTS];
const knownKey = key => [1, 2, 3, 4, 5, 6, 'orbital', 'platform'].includes(key);
const identity = value => typeof value === 'string' ? value.length > 0 : Number.isFinite(value);
const point = value => !!value && Number.isFinite(value.x) && Number.isFinite(value.y);
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const nonnegative = value => Number.isFinite(value) && value >= 0;
const remember = (set, value) => {
  if (set.has(value)) return false;
  set.add(value);
  if (set.size > 512) set.delete(set.values().next().value);
  return true;
};

export default class ConsoleAudioAdapter {
  constructor(scene, { system = scene.audioSystem, cues = {} } = {}) {
    if (!system?.playKey || !system?.stopSound) throw new TypeError('ConsoleAudioAdapter requires the shared mixer.');
    this.scene = scene; this.system = system; this.destroyed = false;
    this.cues = { ...DEFAULT_CONSOLE_AUDIO_CUES, ...cues };
    this.consoleId = null; this.owned = new Set(); this.orbitalLoops = new Map();
    this.seen = new Set(); this.endedCommands = new Set(); this.listeners = new Map();
    for (const name of EVENTS) {
      const listener = payload => this.handle(name, payload);
      this.listeners.set(name, listener); scene.events.on(name, listener);
    }
    this.updateListener = () => this.update();
    this.shutdownListener = () => this.destroy();
    scene.events.on('update', this.updateListener);
    scene.events.once('shutdown', this.shutdownListener);
    this.syncIdentity();
  }

  syncIdentity() {
    const rules = this.scene.consoleRules;
    const next = rules && !rules.destroyed && identity(rules.consoleId) ? rules.consoleId : null;
    if (next !== this.consoleId) {
      this.stop(); this.seen.clear(); this.endedCommands.clear(); this.consoleId = next;
    }
    return next;
  }

  accepts(payload) {
    const id = this.syncIdentity();
    return id !== null && object(payload) && payload.source === 'core' && payload.previewData === false &&
      payload.consoleId === id && Number.isFinite(payload.worldMs) && Number.isFinite(payload.uiMs);
  }

  validUi(name, p) {
    if (name === 'console-open' || name === 'console-close') return ['manual', 'hit', 'offline'].includes(p.reason);
    if (name === 'console-region') return typeof p.from === 'string' && typeof p.to === 'string' && p.from !== p.to;
    if (name === 'console-key-begin') return knownKey(p.key) && ['tap', 'hold'].includes(p.mode);
    if (name === 'console-key-cancel') return knownKey(p.key) && ['tap', 'hold'].includes(p.mode) &&
      typeof p.reason === 'string' && p.reason.length > 0;
    if (name === 'console-key-fire') return knownKey(p.key) && Number.isFinite(p.cost) && p.cost >= 0 && object(p.params);
    return name === 'console-key-reject' && (p.key === null || identity(p.key)) &&
      ['power', 'rage', 'busy', 'offline'].includes(p.reason);
  }

  eventIdentity(name, p) {
    return JSON.stringify([name, p.consoleId, p.worldMs, p.uiMs, p.key, p.reason, p.mode, p.from, p.to,
      p.commandId, p.platformId, p.gateId, p.decoyId, p.tier, p.cost,
      p.params?.commandId, p.params?.platformId, p.params?.turretId, p.params?.decoyId]);
  }

  validWorld(name, p) {
    if (name === 'console-orbital-strike') return identity(p.commandId) && point(p.target) && p.radius > 0 && Number.isFinite(p.radius) && typeof p.hitBoss === 'boolean';
    if (name === 'console-orbital-hit') return identity(p.commandId) && Number.isFinite(p.x) && Number.isFinite(p.y) && nonnegative(p.removedEnergy);
    if (name === 'console-orbital-end') return identity(p.commandId) && typeof p.reason === 'string' && !!p.reason;
    if (name === 'console-platform-create') return identity(p.platformId) && point(p.from) && point(p.to) && nonnegative(p.durationMs);
    if (name === 'console-platform-end') return identity(p.platformId) && typeof p.reason === 'string' && !!p.reason;
    if (name === 'console-heat-start') return ['low', 'medium', 'high'].includes(p.tier) && nonnegative(p.peak) && nonnegative(p.durationMs);
    if (name === 'console-heat-end') return typeof p.reason === 'string' && !!p.reason;
    if (name === 'console-portal-open') return identity(p.gateId) && point(p.endpoints?.west) && point(p.endpoints?.east) && nonnegative(p.durationMs);
    if (name === 'console-portal-close') return identity(p.gateId) && typeof p.reason === 'string' && !!p.reason;
    if (name === 'console-portal-pass') return identity(p.gateId) && typeof p.from === 'string' && typeof p.to === 'string' && Number.isFinite(p.x) && Number.isFinite(p.y);
    if (name === 'decoy-start') return identity(p.decoyId) && point(p.target) && nonnegative(p.durationMs) && Number.isFinite(p.until);
    return ['decoy-revealed', 'decoy-end'].includes(name) && identity(p.decoyId) && point(p.target) && typeof p.reason === 'string' && !!p.reason;
  }

  play(name, p, { loop = false } = {}) {
    const configured = this.cues[name], cue = typeof configured === 'string' ? { key: configured } : configured;
    if (!object(cue) || !LICENSED_AUDIO.some(row => row.key === cue.key && row.license === 'CC0 1.0')) return null;
    const cache = this.scene.cache?.audio;
    if (!(cache?.exists?.(cue.key) || cache?.has?.(cue.key))) return null;
    const ui = Object.hasOwn(UI_CUES, name);
    const bus = ui ? 'ui' : name === 'console-orbital-lock' ? 'warning' :
      ['sfx', 'ambience', 'warning'].includes(cue.bus) ? cue.bus : 'sfx';
    return this.own(this.system.playKey(cue.key, { bus, clockDomain: ui ? 'ui' : 'world',
      volume: cue.volume ?? (ui ? 0.30 : 0.48), rate: cue.rate, detune: cue.detune, loop,
      ...(ui ? {} : { position: point(p.target) ? { x: p.target.x, y: p.target.y } :
        Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null }),
      category: `console:${this.consoleId}:${name}${loop ? ':' + p.commandId : ''}`,
      cooldownMs: 0, maxConcurrent: loop ? 1 : 4 }));
  }

  endOrbital(commandId) {
    remember(this.endedCommands, commandId);
    const sound = this.orbitalLoops.get(commandId);
    this.orbitalLoops.delete(commandId);
    if (sound) { this.owned.delete(sound); this.system.stopSound(sound); }
  }

  stopOrbitalLoops() {
    for (const id of this.orbitalLoops.keys()) this.endOrbital(id);
  }

  own(sound) {
    if (!sound) return null;
    this.owned.add(sound);
    sound.once?.('destroy', () => {
      this.owned.delete(sound);
      for (const [id, voice] of this.orbitalLoops) if (voice === sound) this.orbitalLoops.delete(id);
    });
    return sound;
  }

  handle(name, payload) {
    if (this.destroyed || !this.accepts(payload)) return false;
    if (this.scene.gameOver || this.scene.encounter?.result) { this.stop(); return false; }
    const p = payload;
    if (Object.hasOwn(UI_CUES, name)) {
      if (!this.validUi(name, p) || !remember(this.seen, this.eventIdentity(name, p))) return false;
      return !!this.play(name, p);
    }
    if (this.scene.inspection === true) { this.stopOrbitalLoops(); return false; }
    if (name === 'console-orbital-lock') {
      if (!identity(p.commandId) || !point(p.target) || !Number.isFinite(p.radius) || p.radius <= 0 ||
          !Number.isFinite(p.warningMs) || p.warningMs < 0 || this.orbitalLoops.has(p.commandId) ||
          this.endedCommands.has(p.commandId) || !remember(this.seen, this.eventIdentity(name, p))) return false;
      const sound = this.play(name, p, { loop: true });
      if (sound) this.orbitalLoops.set(p.commandId, sound);
      return !!sound;
    }
    if (!WORLD_EVENTS.includes(name) || !this.validWorld(name, p) || !remember(this.seen, this.eventIdentity(name, p))) return false;
    if (name === 'console-orbital-strike' || name === 'console-orbital-end') this.endOrbital(p.commandId);
    // Unmapped specialist bodies remain silent; configured cues require CC0.
    return !!this.play(name, p);
  }

  update() {
    if (this.destroyed) return;
    this.syncIdentity();
    if (this.scene.gameOver || this.scene.encounter?.result || this.scene.consoleRules?.destroyed) this.stop();
    else if (this.scene.inspection === true) this.stopOrbitalLoops();
    // worldMs is the central absolute clock; mixer clocks are relative.
    // Warning duration is owned by core and ends on its actual strike/end event.
  }

  stop() {
    for (const id of this.orbitalLoops.keys()) remember(this.endedCommands, id);
    for (const sound of [...this.owned]) this.system.stopSound(sound);
    this.owned.clear(); this.orbitalLoops.clear();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const [name, listener] of this.listeners) this.scene.events.off(name, listener);
    this.scene.events.off('update', this.updateListener);
    this.scene.events.off('shutdown', this.shutdownListener);
    this.stop(); this.listeners.clear(); this.seen.clear(); this.endedCommands.clear(); this.consoleId = null;
  }
}
