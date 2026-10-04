import { COMBAT_ZOOM } from '../CombatView.js';
import { LICENSED_AUDIO, resolveLicensedAudioKey } from './LicensedAudioCatalog.js';

export const AUDIO_BUSES = Object.freeze(['music', 'sfx', 'ambience', 'ui', 'warning']);
export const DUCK_GAIN = Math.pow(10, -6 / 20);
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number(n) || 0));
export function classifyAudio(key) {
  const licensed = LICENSED_AUDIO.find(item => item.key === key);
  if (licensed) return licensed.bus;
  if (/bgm|music/.test(key)) return 'music';
  if (/warning|charge|locking|lock-beep/.test(key)) return 'warning';
  if (/bed|rain|wave|ambient|ambience/.test(key)) return 'ambience';
  if (/^ui|interface/.test(key)) return 'ui';
  return 'sfx';
}
export function spatialAudio(position, camera) {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return { gain: 1, pan: 0 };
  const zoom = camera?.zoom || COMBAT_ZOOM;
  const width = (camera?.width || 1920) / zoom, height = (camera?.height || 1080) / zoom;
  const view = camera?.worldView;
  const cx = view?.centerX ?? ((view?.x ?? camera?.scrollX ?? 0) + width / 2);
  const cy = view?.centerY ?? ((view?.y ?? camera?.scrollY ?? 0) + height / 2);
  const dx = (position.x - cx) / (width / 2), dy = (position.y - cy) / (height / 2);
  return { gain: 1 / (1 + Math.hypot(dx, dy) ** 2), pan: clamp(dx, -1, 1) };
}

// Owns all scene voices; Phaser SoundManager remains the decoding/output backend.
export default class UnifiedAudioSystem {
  constructor(scene, overrides = {}) {
    this.scene = scene;
    const config = { ...(scene.registry?.get?.('gameConfig')?.audio || {}), ...overrides };
    this.enabled = config.enabled !== false;
    this.masterVolume = clamp(config.masterVolume ?? 0.35);
    this.busVolumes = { music: 0.8, sfx: 1, ambience: 0.65, ui: 0.7, warning: 1, ...(config.busVolumes || {}) };
    for (const bus of AUDIO_BUSES) this.busVolumes[bus] = clamp(this.busVolumes[bus]);
    this.tracks = new Map(); this.cooldowns = new Map(); this.elapsedMs = 0; this.worldElapsedMs = 0;
    this.paused = false; this.manualPaused = false; this.autoPaused = false; this.destroyed = false; this.duckGain = 1; this.duckUntil = -Infinity;
    this.duckReleaseUntil = { ui: -Infinity, world: -Infinity }; this.duckRecoveryDomain = 'world';
    this.maxVoices = config.maxVoices ?? 32; this.defaultMaxConcurrent = config.maxConcurrent ?? 3;
    this.headroom = clamp(config.headroom ?? 0.8); this.serial = 0;
    this.updateListener = (_time, delta) => this.update(delta);
    this.shutdownListener = () => this.destroy();
    scene.events?.on?.('update', this.updateListener);
    scene.events?.once?.('shutdown', this.shutdownListener);
  }
  setMasterVolume(value) { this.masterVolume = clamp(value); this.refresh(); }
  setBusVolume(bus, value) {
    if (!AUDIO_BUSES.includes(bus)) throw new Error(`Unknown audio bus: ${bus}`);
    this.busVolumes[bus] = clamp(value); this.refresh();
  }
  clockNow(domain = 'ui') { return domain === 'world' ? this.worldElapsedMs : this.elapsedMs; }
  get worldScale() {
    const scale = this.scene.clocks?.worldScale;
    return Number.isFinite(scale) ? Math.max(0, scale) : 1;
  }
  get worldRateScale() {
    const clocks = this.scene.clocks;
    if (clocks?.worldPaused || this.worldScale === 0) return 0;
    // The central simulation caps long frames. Follow its actual progress,
    // also respecting a scale lowered immediately between frame updates.
    if (Number.isFinite(clocks?.uiDelta) && clocks.uiDelta > 0 && Number.isFinite(clocks?.worldDelta)) {
      return Math.min(this.worldScale, Math.max(0, clocks.worldDelta / clocks.uiDelta));
    }
    return this.worldScale;
  }
  get worldPaused() { return this.worldRateScale === 0; }
  syncTrackClock(track) {
    const world = track.clockDomain === 'world';
    const rate = track.baseRate * (world ? this.worldRateScale : 1);
    track.effectiveRate = rate;
    // Phaser cannot play at rate 0; a stopped world holds the voice instead.
    if (rate > 0 && rate !== track.appliedRate) {
      track.sound.setRate?.(rate); track.appliedRate = rate;
    }
    const paused = this.paused || (world && this.worldPaused);
    if (paused !== track.transportPaused) {
      paused ? track.sound.pause?.() : track.sound.resume?.();
      track.transportPaused = paused;
    }
  }
  playKey(key, options = {}) {
    if (!this.enabled || this.destroyed || this.paused || !key) return null;
    const cache = this.scene.cache?.audio;
    // Keep logical identity for de-duplication, buses and limits; only select
    // the decoded source here, after the shared skill gate has run.
    const assetKey = resolveLicensedAudioKey(key, options.cueContext, options);
    if (!(cache?.exists?.(assetKey) || cache?.has?.(assetKey))) return null;
    const bus = AUDIO_BUSES.includes(options.bus) ? options.bus : classifyAudio(key);
    // Music and interface feedback never inherit the world's rate or pitch.
    const clockDomain = bus === 'music' || bus === 'ui' ? 'ui' :
      (options.clockDomain === 'ui' ? 'ui' : 'world');
    const category = options.category || key, limit = options.maxConcurrent ?? this.defaultMaxConcurrent;
    const same = [...this.tracks.values()].filter(track => track.category === category);
    if (same.length >= limit) return null;
    if (this.tracks.size >= this.maxVoices) {
      if (bus !== 'warning') return null;
      const victim = [...this.tracks.values()].find(track => track.bus !== 'warning' && !track.loop);
      if (!victim) return null;
      this.stopSound(victim.sound);
    }
    const name = `${clockDomain}:${options.cooldownName || category}`, cooldown = options.cooldownMs ?? 80;
    const now = this.clockNow(clockDomain);
    if (now - (this.cooldowns.get(name) ?? -Infinity) < cooldown) return null;
    const baseRate = Number.isFinite(options.rate) && options.rate > 0 ? options.rate : 1;
    const baseDetune = Number.isFinite(options.detune) ? options.detune : 0;
    const effectiveScale = clockDomain === 'world' ? this.worldRateScale : 1;
    const rate = baseRate * (effectiveScale > 0 ? effectiveScale : 1);
    const sound = this.scene.sound.add(assetKey, { volume: 0, loop: !!options.loop, rate, detune: baseDetune });
    const track = { id: ++this.serial, sound, key, assetKey, bus, category, loop: !!options.loop,
      clockDomain, baseRate, baseDetune, appliedRate: rate, effectiveRate: rate, transportPaused: false,
      baseVolume: clamp(options.volume ?? 1), position: options.position || (Number.isFinite(options.x) ? { x: options.x, y: options.y } : null), gain: 0, pan: 0 };
    this.tracks.set(sound, track);
    sound.once?.('complete', () => this.stopSound(sound));
    sound.once?.('destroy', () => this.tracks.delete(sound));
    this.refresh();
    if (!sound.play({ ...(options.seek !== undefined ? { seek: options.seek } : {}) })) { this.stopSound(sound); return null; }
    this.syncTrackClock(track);
    this.cooldowns.set(name, now);
    return sound;
  }
  fadeSound(sound, targetVolume, durationMs = 0) {
    const track = this.tracks.get(sound); if (!track) return;
    if (durationMs <= 0) { track.baseVolume = clamp(targetVolume); track.fade = null; this.refresh(); return; }
    track.fade = { from: track.baseVolume, to: clamp(targetVolume), at: this.clockNow(track.clockDomain), duration: durationMs };
  }
  stopSound(sound) {
    const track = this.tracks.get(sound); if (!track) return;
    this.tracks.delete(sound);
    if (track.bus === 'warning') {
      this.duckUntil = this.clockNow(track.clockDomain) + 250;
      this.duckReleaseUntil[track.clockDomain] = this.duckUntil;
      this.duckRecoveryDomain = track.clockDomain;
    }
    sound.stop?.(); sound.destroy?.(); this.refresh();
  }
  fadeAndStop(sound, durationMs = 0) {
    if (!durationMs) return this.stopSound(sound);
    this.fadeSound(sound, 0, durationMs);
    const track = this.tracks.get(sound); if (track) track.stopAt = this.clockNow(track.clockDomain) + durationMs;
  }
  setPaused(paused) {
    if (this.destroyed) return;
    this.manualPaused = !!paused;
    this.syncPauseState();
  }
  syncPauseState() {
    this.autoPaused = !!(this.scene.overviewOpen || this.scene.exporting);
    const paused = this.manualPaused || this.autoPaused;
    if (this.paused === paused) return;
    this.paused = paused;
    for (const track of this.tracks.values()) this.syncTrackClock(track);
  }
  update(delta = 0) {
    if (this.destroyed) return;
    this.syncPauseState();
    if (this.paused) return;
    const clocks = this.scene.clocks;
    const uiDelta = Math.max(0, Number.isFinite(clocks?.uiDelta) ? clocks.uiDelta : Number(delta) || 0);
    const worldDelta = this.worldPaused ? 0 : Math.max(0,
      Number.isFinite(clocks?.worldDelta) ? clocks.worldDelta : uiDelta * this.worldScale);
    // elapsedMs is deliberately the real, pause-aware BGM transport.
    this.elapsedMs += uiDelta; this.worldElapsedMs += worldDelta;
    for (const track of [...this.tracks.values()]) {
      this.syncTrackClock(track);
      const now = this.clockNow(track.clockDomain);
      if (track.fade) {
        const f = track.fade, t = clamp((now - f.at) / f.duration);
        track.baseVolume = f.from + (f.to - f.from) * t;
        if (t >= 1) track.fade = null;
      }
      if (track.stopAt !== undefined && now >= track.stopAt) this.stopSound(track.sound);
    }
    this.refresh(this.duckRecoveryDomain === 'world' ? worldDelta : uiDelta);
  }
  refresh(delta = 0) {
    const warning = [...this.tracks.values()].some(track => track.bus === 'warning' && track.baseVolume > 0);
    const tail = Object.entries(this.duckReleaseUntil).some(([domain, until]) => this.clockNow(domain) < until);
    const target = warning || tail ? DUCK_GAIN : 1;
    if (target < this.duckGain) this.duckGain = target;
    else this.duckGain = Math.min(target, this.duckGain + Math.max(0, delta) / 250 * (1 - DUCK_GAIN));
    let total = 0;
    for (const track of this.tracks.values()) {
      const spatial = spatialAudio(typeof track.position === 'function' ? track.position() : track.position, this.scene.cameras?.main);
      const duck = track.bus === 'music' || track.bus === 'ambience' ? this.duckGain : 1;
      track.gain = track.baseVolume * this.masterVolume * this.busVolumes[track.bus] * duck * (track.bus === 'warning' ? Math.max(0.65, spatial.gain) : spatial.gain);
      track.pan = spatial.pan; total += track.gain;
    }
    // Conservative gain-sum ceiling provides headroom for simultaneous PCM sources.
    const scale = total > this.headroom ? this.headroom / total : 1;
    for (const track of this.tracks.values()) {
      track.outputVolume = track.gain * scale;
      track.sound.setVolume?.(track.outputVolume);
      track.sound.setPan?.(track.pan);
    }
  }
  get state() {
    return { elapsedMs: this.elapsedMs, worldElapsedMs: this.worldElapsedMs,
      worldScale: this.worldScale, worldRateScale: this.worldRateScale, worldPaused: this.worldPaused, paused: this.paused, manualPaused: this.manualPaused, autoPaused: this.autoPaused, destroyed: this.destroyed,
      masterVolume: this.masterVolume, busVolumes: { ...this.busVolumes }, duckGain: this.duckGain,
      voices: [...this.tracks.values()].map(t => ({ key: t.key, assetKey: t.assetKey, bus: t.bus, category: t.category,
        clockDomain: t.clockDomain, baseRate: t.baseRate, baseDetune: t.baseDetune,
        rate: t.effectiveRate, paused: t.transportPaused,
        baseVolume: t.baseVolume, outputVolume: t.outputVolume, pan: t.pan, loop: t.loop })) };
  }
  destroy() {
    if (this.destroyed) return;
    this.scene.events?.off?.('update', this.updateListener);
    this.scene.events?.off?.('shutdown', this.shutdownListener);
    for (const sound of [...this.tracks.keys()]) this.stopSound(sound);
    this.cooldowns.clear(); this.duckUntil = -Infinity; this.duckReleaseUntil = { ui: -Infinity, world: -Infinity };
    this.duckGain = 1; this.elapsedMs = 0; this.worldElapsedMs = 0;
    this.destroyed = true;
  }
}

