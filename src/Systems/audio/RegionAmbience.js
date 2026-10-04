// CC0 originals; two author-labelled rain loops, a crossfaded sea recording,
// and transient metal only when core reports an actual cut or repair.
import { LICENSED_AUDIO } from './LicensedAudioCatalog.js';
export const DEFAULT_ENVIRONMENT_ASSETS = Object.freeze({
  rainFar: Object.freeze({ key: 'cc0_rain_far', volume: 0.20, loop: true }),
  rainNear: Object.freeze({ key: 'cc0_rain_near', volume: 0.12, loop: true }),
  waves: Object.freeze({ key: 'cc0_ocean_waves', volume: 0.16, loop: false }),
  distantAlarm: null, electronicPrompt: null,
  structure: Object.freeze({ key: 'cc0_structure_sheet', volume: 0.20 })
});
export const ENVIRONMENT_SLOTS = Object.freeze(['rainFar', 'rainNear', 'waves', 'distantAlarm', 'electronicPrompt']);
export const REGION_AMBIENCE = Object.freeze({
  west: [0.5, 0.15, 0.1, 0.12, 0.1], cargo: [0.55, 0.35, 0.25, 0.1, 0.1],
  dock: [0.6, 0.45, 0.55, 0.1, 0.1], defense: [0.45, 0.2, 0.3, 0.2, 0.15],
  east: [0.5, 0.15, 0.15, 0.12, 0.1], bridge: [0.65, 0.5, 0.3, 0.18, 0.1],
  underWest: [0.12, 0, 0.05, 0.08, 0.18], underEast: [0.15, 0, 0.08, 0.1, 0.18]
});

export default class RegionAmbience {
  constructor(scene) {
    this.scene = scene; this.system = scene.audioSystem; this.region = null;
    this.voices = new Map(); this.owned = new Set(); this.repeatAt = new Map(); this.terrainSeen = new Set();
    this.destroyed = false;
    this.assets = { ...DEFAULT_ENVIRONMENT_ASSETS, ...(scene.registry?.get?.('gameConfig')?.audio?.environment || {}) };
    this.tick = () => this.update(); this.terrain = p => this.onTerrain(p); this.shutdown = () => this.destroy();
    scene.events.on('update', this.tick); scene.events.on('terrain-changed', this.terrain); scene.events.once('shutdown', this.shutdown);
  }
  target(slot) {
    const index = ENVIRONMENT_SLOTS.indexOf(slot), levels = REGION_AMBIENCE[this.region] || REGION_AMBIENCE.west;
    return levels[index] * (this.assets[slot]?.volume ?? 1);
  }
  usable(asset) {
    return asset?.key && LICENSED_AUDIO.some(row => row.key === asset.key && row.license === 'CC0 1.0') &&
      !!this.scene.cache?.audio?.exists?.(asset.key);
  }
  own(sound) {
    if (!sound) return null;
    this.owned.add(sound); sound.once?.('destroy', () => {
      this.owned.delete(sound);
      for (const [slot, current] of this.voices) if (current === sound) this.voices.delete(slot);
    });
    return sound;
  }
  start(slot) {
    const asset = this.assets[slot]; if (!this.usable(asset) || this.destroyed) return null;
    const sound = this.own(this.system.playKey(asset.key, { bus: 'ambience', clockDomain: 'world',
      category: 'environment:' + slot, volume: 0, loop: asset.loop !== false, cooldownMs: 0,
      maxConcurrent: asset.loop === false ? 2 : 1 }));
    if (!sound) return null;
    this.voices.set(slot, sound);
    const fadeMs = asset.fadeMs ?? 1600;
    // Read actual decoded duration; never claim an unverified original is seamless.
    const duration = this.scene.cache.audio.get?.(asset.key)?.duration ?? sound.duration;
    if (asset.loop === false && Number.isFinite(duration) && duration > 0) {
      const overlapMs = Math.min(fadeMs, duration * 500);
      this.repeatAt.set(slot, { at: this.system.clockNow('world') + duration * 1000 - overlapMs, overlapMs });
    }
    this.system.fadeSound(sound, this.target(slot), this.repeatAt.get(slot)?.overlapMs ?? fadeMs);
    return sound;
  }
  setRegion(region) {
    if (this.destroyed || this.region === region) return;
    this.region = region;
    for (const slot of ENVIRONMENT_SLOTS) {
      const asset = this.assets[slot]; if (!this.usable(asset)) continue;
      const sound = this.voices.get(slot) || this.start(slot);
      if (sound) this.system.fadeSound(sound, this.target(slot), this.repeatAt.get(slot)?.overlapMs ?? asset.fadeMs ?? 1600);
    }
  }
  update() {
    if (this.destroyed || !this.region || this.system.paused || this.system.worldPaused) return;
    for (const slot of ENVIRONMENT_SLOTS) {
      const old = this.voices.get(slot), repeat = this.repeatAt.get(slot);
      if (!old) { this.repeatAt.delete(slot); this.start(slot); continue; }
      if (!repeat || this.system.clockNow('world') < repeat.at) continue;
      // Keep the old tail if the mixer is full; retry without resetting its deadline.
      const next = this.start(slot);
      if (next) this.system.fadeAndStop(old, repeat.overlapMs);
    }
  }
  onTerrain(p) {
    if (this.destroyed || p?.source !== 'core' || p.previewData === true || p.preview === true || !Number.isFinite(p.worldMs) ||
        !Number.isInteger(p.version) || p.version < 0 || !['cut', 'repair'].includes(p.reason) ||
        !Array.isArray(p.bounds) || p.bounds.length !== 4 || !p.bounds.every(Number.isFinite) ||
        p.bounds[2] <= 0 || p.bounds[3] <= 0 || !this.usable(this.assets.structure)) return;
    const [x, y, w, h] = p.bounds, center = { x: x + w / 2, y: y + h / 2 };
    if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) return;
    const token = JSON.stringify([p.version, p.reason, p.segmentId, p.rootId, p.bounds]);
    if (this.terrainSeen.has(token)) return;
    this.terrainSeen.add(token); if (this.terrainSeen.size > 256) this.terrainSeen.delete(this.terrainSeen.values().next().value);
    this.own(this.system.playKey(this.assets.structure.key, { bus: 'ambience', clockDomain: 'world',
      category: 'environment:structure', volume: this.assets.structure.volume ?? 0.20,
      position: center, loop: false, maxConcurrent: 2, cooldownMs: 80 }));
  }
  destroy() {
    if (this.destroyed) return; this.destroyed = true;
    this.scene.events.off('update', this.tick); this.scene.events.off('terrain-changed', this.terrain); this.scene.events.off('shutdown', this.shutdown);
    for (const sound of [...this.owned]) this.system.stopSound(sound);
    this.owned.clear(); this.voices.clear(); this.repeatAt.clear(); this.terrainSeen.clear();
  }
  get missing() { return ENVIRONMENT_SLOTS.filter(slot => !this.usable(this.assets[slot])); }
}
