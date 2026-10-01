// Named slots deliberately stay empty until licensed rain/wave assets are delivered.
export const ENVIRONMENT_SLOTS = Object.freeze(['rainFar', 'rainNear', 'waves', 'distantAlarm', 'electronicPrompt']);
export const REGION_AMBIENCE = Object.freeze({
  west: [0.5, 0.15, 0.1, 0.12, 0.1], cargo: [0.55, 0.35, 0.25, 0.1, 0.1],
  dock: [0.6, 0.45, 0.55, 0.1, 0.1], defense: [0.45, 0.2, 0.3, 0.2, 0.15],
  east: [0.5, 0.15, 0.15, 0.12, 0.1], bridge: [0.65, 0.5, 0.3, 0.18, 0.1],
  underWest: [0.12, 0, 0.05, 0.08, 0.18], underEast: [0.15, 0, 0.08, 0.1, 0.18]
});
export default class RegionAmbience {
  constructor(scene) {
    this.scene = scene; this.system = scene.audioSystem; this.region = null; this.voices = new Map();
    this.assets = scene.registry?.get?.('gameConfig')?.audio?.environment || {};
  }
  setRegion(region) {
    if (this.region === region) return;
    this.region = region;
    const levels = REGION_AMBIENCE[region] || REGION_AMBIENCE.west;
    ENVIRONMENT_SLOTS.forEach((slot, index) => {
      const asset = this.assets[slot]; if (!asset?.key) return;
      let sound = this.voices.get(slot);
      if (!sound) {
        sound = this.system.playKey(asset.key, { bus: 'ambience', category: `environment:${slot}`, volume: 0, loop: true, cooldownMs: 0, maxConcurrent: 1 });
        if (sound) this.voices.set(slot, sound);
      }
      if (sound) this.system.fadeSound(sound, levels[index] * (asset.volume ?? 1), asset.fadeMs ?? 1600);
    });
  }
  destroy() { for (const sound of this.voices.values()) this.system.stopSound(sound); this.voices.clear(); }
  get missing() { return ENVIRONMENT_SLOTS.filter(slot => !this.assets[slot]?.key || !this.scene.cache.audio.exists(this.assets[slot].key)); }
}
