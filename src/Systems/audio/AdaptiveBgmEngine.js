/**
 * Pause-aware, real-time musical transport. No Phaser dependency: playback goes
 * through the shared mixer. Real stems need one key/tempo and loopBars.
 * Existing complete MP3s are separate demonstration cue groups, not stems.
 */
export const DEFAULT_BGM_EXAMPLE = Object.freeze({
  bpm: 120, beatsPerBar: 4, fadeMs: 450, exampleOnly: true,
  completeSongCrossfade: false,
  transition: { key: "boss_phase_overload_clean", bus: "sfx", clockDomain: "ui", volume: 0.45 },
  states: {
    exploration: { layers: [] },
    phase1: { layers: [
      { id: "song", key: "bgm_protocol", group: "completeSong", bus: "music", volume: 0.8, sync: false },
      { id: "machine", key: "boss_machine_bed_phase_1_clean", bus: "ambience", volume: 0.04, sync: false }
    ] },
    phase2: { layers: [
      { id: "song", key: "bgm_menu_weight_of_stone", group: "completeSong", bus: "music", volume: 0.8, sync: false },
      { id: "machine", key: "boss_machine_bed_phase_2_clean", bus: "ambience", volume: 0.07, sync: false }
    ] },
    phase3: { layers: [
      { id: "song", key: "bgm_boss_main", group: "completeSong", bus: "music", volume: 0.8, sync: false },
      { id: "machine", key: "boss_machine_bed_phase_3_clean", bus: "ambience", volume: 0.1, sync: false }
    ] },
    rage: { layers: [
      { id: "song", key: "bgm_boss_main", group: "completeSong", bus: "music", volume: 0.9, sync: false },
      { id: "machine", key: "boss_machine_bed_phase_3_clean", bus: "ambience", volume: 0.18, sync: false, highIntensity: true }
    ] },
    evacuation: { layers: [] },
    victory: { layers: [], oneShot: { key: "boss_core_shutdown_clean", bus: "sfx", clockDomain: "ui", volume: 0.35 } }
  }
});

const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export default class AdaptiveBgmEngine {
  constructor(system, config = {}) {
    if (!system?.playKey || !system?.fadeSound || !system?.stopSound) {
      throw new TypeError("AdaptiveBgmEngine requires the shared audio mixer.");
    }
    this.system = system;
    this.config = { ...DEFAULT_BGM_EXAMPLE, ...config,
      states: config.states || DEFAULT_BGM_EXAMPLE.states };
    this.bpm = Math.max(1, finite(this.config.bpm, 120));
    this.beatsPerBar = Math.max(1, finite(this.config.beatsPerBar, 4));
    this.barMs = 60000 / this.bpm * this.beatsPerBar;
    this.volume = clamp(finite(config.volume, 1), 0, 1);
    this.originMs = null;
    this.currentState = "exploration";
    this.pending = null;
    this.layers = new Map();
    this.pendingLayers = new Map();
    this.retiring = new Set();
    this.oneShots = new Set();
    this.disabledLayers = new Set();
    this.history = [];
    this.started = false;
    this.destroyed = false;
  }

  get now() { return finite(this.system.clockNow?.("ui") ?? this.system.elapsedMs, 0); }
  get completeSongCrossfade() { return this.config.completeSongCrossfade === true; }

  setCompleteSongCrossfade(enabled) {
    const wasEnabled = this.completeSongCrossfade;
    this.config.completeSongCrossfade = enabled === true;
    if (wasEnabled && !this.completeSongCrossfade) {
      // A user turning the option off removes only this score's outgoing
      // complete songs; the current song and world beds keep their identity.
      this.clearRetiringSongs();
      for (const layer of this.layers.values()) {
        if (layer.group === "completeSong") this.system.fadeSound(layer.sound, this.gain(layer), 0);
      }
    }
    return this.completeSongCrossfade;
  }

  clearRetiringSongs(keep = 0) {
    const songs = [...this.retiring].filter(layer => layer.group === "completeSong");
    while (songs.length > keep) {
      const retired = songs.shift();
      this.system.stopSound(retired.sound);
      this.retiring.delete(retired);
    }
  }

  makeRoomForCompleteSong() {
    const active = [...this.layers.values()].filter(layer => layer.group === "completeSong").length;
    // A -> B -> C keeps B/C, even if B was deferred or has barely faded in.
    // No third full composition can consume the incoming song's voice slot.
    this.clearRetiringSongs(this.completeSongCrossfade ? Math.max(0, 1 - active) : 0);
  }

  layerDomain(layer) {
    // Machinery beds share the world; musical stems remain at their source
    // rate even if an older configuration accidentally marked them world.
    return layer.bus === "ambience" ? "world" : "ui";
  }

  clockNow(domain) {
    return finite(this.system.clockNow?.(domain) ??
      (domain === "world" ? this.system.worldElapsedMs : this.system.elapsedMs), this.now);
  }

  nextBarTime(now = this.now) {
    const origin = this.originMs ?? now;
    return origin + Math.ceil(Math.max(0, now - origin) / this.barMs - 1e-9) * this.barMs;
  }

  start(state = "phase1") {
    if (this.destroyed || this.started) return false;
    if (!this.config.states[state]) return false;
    // A fresh battle after a fade may not inherit still-retiring voices.
    if (this.retiring.size || this.oneShots.size) this.stop();
    this.started = true;
    this.originMs = this.now;
    return this.requestState(state, { immediate: true, transition: false });
  }

  requestState(state, options = {}) {
    if (this.destroyed || !this.config.states[state]) return false;
    if (state === this.currentState && !this.pending) return true;
    // Phase selection before combat begins must remain silent.
    if (!this.started) return false;
    this.pending = { state, dueMs: options.immediate ? this.now : this.nextBarTime(),
      transition: options.transition !== false };
    this.update();
    return true;
  }

  update() {
    if (this.destroyed || this.system.paused || this.system.state?.paused) return;
    let voiceFreed = false;
    for (const retired of this.retiring) {
      if (this.clockNow(retired.clockDomain) >= retired.stopAtMs) {
        this.system.stopSound(retired.sound);
        this.retiring.delete(retired);
        voiceFreed = true;
      }
    }
    for (const sound of this.oneShots) {
      if (sound?.isPlaying === false && !sound?.isPaused) this.oneShots.delete(sound);
    }
    if (this.pending && this.now + 1e-7 >= this.pending.dueMs) {
      const request = this.pending;
      this.pending = null;
      this.applyState(request);
    }
    for (const [id, deferred] of this.pendingLayers) {
      if (this.now < deferred.retryAtMs && !voiceFreed) continue;
      const created = this.startLayer(deferred.layer, deferred.boundaryMs, deferred.fadeMs);
      if (created) { this.layers.set(id, created); this.pendingLayers.delete(id); }
      else deferred.retryAtMs = this.now + 50;
    }
  }

  desiredLayers(state) {
    const groups = new Set();
    return (this.config.states[state]?.layers || []).filter(layer => {
      if (this.disabledLayers.has(layer.id)) return false;
      if (layer.group && groups.has(layer.group)) return false;
      if (layer.group) groups.add(layer.group);
      return true;
    });
  }

  gain(layer) {
    return finite(layer.volume, 1) * ((layer.bus || "music") === "music" ? this.volume : 1);
  }

  startLayer(layer, boundaryMs, fadeMs) {
    if (layer.group === "completeSong") this.makeRoomForCompleteSong();
    const loopMs = this.barMs * Math.max(1, finite(layer.loopBars, 8));
    const seek = layer.sync === false ? 0 :
      (((this.now - this.originMs) % loopMs) + loopMs) % loopMs / 1000;
    const sound = this.system.playKey(layer.key, {
      bus: layer.bus || "music", volume: fadeMs ? 0 : this.gain(layer),
      clockDomain: this.layerDomain(layer),
      rate: layer.rate, detune: layer.detune,
      loop: layer.loop !== false, seek, cooldownMs: 0,
      category: layer.group === "completeSong" ? "bgm:completeSong" : `bgm:${layer.id}`, maxConcurrent: 2
    });
    if (!sound) return null;
    if (fadeMs) this.system.fadeSound(sound, this.gain(layer), fadeMs);
    return { ...layer, clockDomain: this.layerDomain(layer), sound, startBoundaryMs: boundaryMs };
  }

  retireLayer(layer, fadeMs) {
    if (!fadeMs) { this.system.stopSound(layer.sound); return; }
    this.system.fadeSound(layer.sound, 0, fadeMs);
    const clockDomain = this.layerDomain(layer);
    // Musical scheduling stays real-time; an environment tail retires only
    // when its world-timed mixer fade has actually completed.
    this.retiring.add({ sound: layer.sound, clockDomain, group: layer.group, id: layer.id, key: layer.key,
      stopAtMs: this.clockNow(clockDomain) + fadeMs });
  }

  playOneShot(cue, category) {
    if (!cue?.key) return null;
    const sound = this.system.playKey(cue.key, {
      ...cue, bus: cue.bus || "music", clockDomain: "ui", loop: false, cooldownMs: 0,
      category, maxConcurrent: 1,
      volume: finite(cue.volume, 1) * ((cue.bus || "music") === "music" ? this.volume : 1)
    });
    if (sound) this.oneShots.add(sound);
    return sound;
  }

  applyState(request) {
    // A full class of world-timed fade tails can temporarily block the new
    // layer. Only the current state's missing layers may be retried later.
    this.pendingLayers.clear();
    const previous = this.currentState;
    const stateConfig = this.config.states[request.state];
    const fadeMs = Math.max(0, finite(stateConfig.fadeMs, finite(this.config.fadeMs, 450)));
    const desired = new Map(this.desiredLayers(request.state).map(layer => [layer.id, layer]));
    const incomingSong = [...desired.values()].find(layer => layer.group === "completeSong");
    const retainedSong = incomingSong && [...this.layers].find(([, layer]) =>
      layer.group === "completeSong" && layer.key === incomingSong.key);
    if (retainedSong && retainedSong[0] !== incomingSong.id) {
      // Config ids describe roles; a matching complete-song key describes the
      // recording. Moving that role must keep its voice and current playhead.
      const [oldId, active] = retainedSong;
      this.layers.delete(oldId);
      const displaced = this.layers.get(incomingSong.id);
      if (displaced) this.retireLayer(displaced, fadeMs);
      this.layers.set(incomingSong.id, active);
    }
    for (const [id, active] of this.layers) {
      const replacement = desired.get(id);
      if (!replacement || replacement.key !== active.key) {
        // Full-song overlap is an explicitly selected fallback, never an
        // assertion that unrelated compositions are genuine musical stems.
        const changingSong = active.group === "completeSong" && incomingSong;
        this.retireLayer(active, changingSong && !this.completeSongCrossfade ? 0 : fadeMs);
        this.layers.delete(id);
      }
    }
    for (const [id, layer] of desired) {
      const active = this.layers.get(id);
      if (active) {
        Object.assign(active, layer, { clockDomain: this.layerDomain(layer) });
        this.system.fadeSound(active.sound, this.gain(layer), fadeMs);
      } else {
        const created = this.startLayer(layer, request.dueMs, fadeMs);
        if (created) this.layers.set(id, created);
        else this.pendingLayers.set(id, { layer, boundaryMs: request.dueMs,
          fadeMs, retryAtMs: this.now + 50 });
      }
    }
    this.currentState = request.state;
    if (request.transition && previous !== request.state && previous !== "exploration") {
      this.playOneShot(stateConfig.transition ?? this.config.transition, "bgm:transition");
    }
    this.playOneShot(stateConfig.oneShot, `bgm:ending:${request.state}`);
    this.history.push({ from: previous, to: request.state, boundaryMs: request.dueMs,
      appliedAtMs: this.now, errorMs: this.now - request.dueMs });
    if (this.history.length > 64) this.history.shift();
  }

  setLayerEnabled(id, enabled = true) {
    if (enabled) this.disabledLayers.delete(id);
    else this.disabledLayers.add(id);
    if (this.started) {
      // Toggling a layer must not cancel a queued gameplay phase change.
      this.pending ||= { state: this.currentState, dueMs: this.nextBarTime(), transition: false };
      this.update();
    }
  }

  setVolume(volume, durationMs = 80) {
    this.volume = clamp(finite(volume, this.volume), 0, 1);
    for (const layer of this.layers.values()) this.system.fadeSound(layer.sound, this.gain(layer), durationMs);
  }

  fadeOut(durationMs = 900) {
    this.pending = null;
    this.pendingLayers.clear();
    for (const layer of this.layers.values()) this.retireLayer(layer, Math.max(0, durationMs));
    this.layers.clear();
    this.started = false;
    this.currentState = "exploration";
  }

  stop() {
    this.pending = null;
    this.pendingLayers.clear();
    for (const layer of this.layers.values()) this.system.stopSound(layer.sound);
    for (const retired of this.retiring) this.system.stopSound(retired.sound);
    for (const sound of this.oneShots) this.system.stopSound(sound);
    this.layers.clear(); this.retiring.clear(); this.oneShots.clear();
    this.started = false; this.originMs = null; this.currentState = "exploration";
  }

  destroy() { this.stop(); this.destroyed = true; }

  snapshot() {
    return { state: this.currentState, started: this.started, bpm: this.bpm,
      beatsPerBar: this.beatsPerBar, barMs: this.barMs,
      positionMs: this.originMs === null ? 0 : this.now - this.originMs,
      pending: this.pending ? { ...this.pending } : null,
      pendingLayers: [...this.pendingLayers.keys()],
      clockDomain: "ui", completeSongCrossfade: this.completeSongCrossfade,
      retiringSongs: [...this.retiring].filter(layer => layer.group === "completeSong").map(layer => layer.key),
      layers: [...this.layers.values()].map(({ id, key, bus, clockDomain }) => ({ id, key, bus, clockDomain })),
      transitions: this.history.map(item => ({ ...item })) };
  }
}
