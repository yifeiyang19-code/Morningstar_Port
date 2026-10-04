import AdaptiveBgmEngine from "./audio/AdaptiveBgmEngine.js";

/** Legacy scene API backed by shared buses and the pause-aware transport. */
export default class BossBgmManager {
  constructor(scene) {
    this.scene = scene;
    this.config = scene.registry?.get?.("gameConfig")?.audio?.bgm || {};
    this.engine = null;
    this.currentPhase = 1;
    this.destroyed = false;
    this.updateListener = () => this.engine?.update();
    this.scene.events?.on?.("update", this.updateListener);
  }

  get system() { return this.scene.audioSystem || this.scene.audioCues?.system; }
  get started() { return Boolean(this.engine?.started); }
  get music() {
    return [...(this.engine?.layers.values() || [])].find(layer => layer.bus === "music")?.sound || null;
  }
  get machineBed() { return this.engine?.layers.get("machine")?.sound || null; }
  get currentMachineBedCue() { return this.started ? this.getMachineBedCue(this.currentPhase) : null; }

  ensureEngine() {
    if (this.destroyed || !this.system) return null;
    if (!this.engine) this.engine = new AdaptiveBgmEngine(this.system, this.config);
    return this.engine;
  }

  start() {
    if (this.started || this.scene.gameOver || this.destroyed) return;
    if (this.scene.registry?.get?.("gameConfig")?.audio?.enabled === false) return;
    this.currentPhase = this.scene.bossPhase || this.currentPhase;
    this.ensureEngine()?.start(this.stateForPhase(this.currentPhase));
  }

  stateForPhase(phase) { return phase >= 4 ? "rage" : `phase${Math.max(1, Math.min(3, phase))}`; }
  getMachineBedCue(phase) { return `bossMachineBedPhase${Math.max(1, Math.min(3, phase))}`; }

  setPhase(phase, immediate = false) {
    this.currentPhase = phase;
    if (this.started) this.engine.requestState(this.stateForPhase(phase), { immediate });
  }

  setEnding(ending, immediate = false) {
    if (ending !== "evacuation" && ending !== "victory") return false;
    return this.started && this.engine.requestState(ending, { immediate, transition: false });
  }

  setLayerEnabled(id, enabled) { this.ensureEngine()?.setLayerEnabled(id, enabled); }
  setCompleteSongCrossfade(enabled) {
    this.config.completeSongCrossfade = enabled === true;
    return this.engine?.setCompleteSongCrossfade(enabled) ?? this.config.completeSongCrossfade;
  }
  setVolume(volume) { this.config.volume = volume; this.engine?.setVolume(volume); }
  fadeOut(duration = 900) { this.engine?.fadeOut(duration); }
  stop() { this.engine?.stop(); }
  snapshot() { return this.engine?.snapshot() || { state: "exploration", started: false, completeSongCrossfade: this.config.completeSongCrossfade === true }; }

  destroy() {
    this.scene.events?.off?.("update", this.updateListener);
    this.engine?.destroy();
    this.destroyed = true;
  }
}
