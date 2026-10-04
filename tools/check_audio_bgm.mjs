import assert from 'node:assert/strict';
import AdaptiveBgmEngine, { DEFAULT_BGM_EXAMPLE } from '../src/Systems/audio/AdaptiveBgmEngine.js';
import BossBgmManager from '../src/Systems/BossBgmManager.js';
import UnifiedAudioSystem from '../src/Systems/audio/UnifiedAudioSystem.js';
import { EventEmitter } from 'node:events';

// Public mixer contract fake: count real voice ownership, playback position,
// and commands without reproducing the engine's musical scheduling logic.
function makeMixer() {
  return {
    elapsedMs: 0, worldElapsedMs: 0, paused: false, voices: new Set(), calls: [],
    clockNow(domain) { return domain === 'world' ? this.worldElapsedMs : this.elapsedMs; },
    playKey(key, options) {
      const sound = { key, options: { ...options }, isPlaying: true };
      this.voices.add(sound); this.calls.push({ type: 'play', key, at: this.elapsedMs, options });
      return sound;
    },
    fadeSound(sound, volume, duration) {
      assert(this.voices.has(sound), 'never fade a sound owned by another engine');
      this.calls.push({ type: 'fade', key: sound.key, at: this.elapsedMs, volume, duration });
    },
    stopSound(sound) {
      this.voices.delete(sound); sound.isPlaying = false;
      this.calls.push({ type: 'stop', key: sound.key, at: this.elapsedMs });
    },
    advance(dt, engine, worldScale = 1) {
      if (!this.paused) { this.elapsedMs += dt; this.worldElapsedMs += dt * worldScale; }
      engine.update();
    }
  };
}

const stems = {
  bpm: 120, beatsPerBar: 4, fadeMs: 50, transition: { key: 'transition', bus: 'music', volume: 0.25 },
  states: {
    exploration: { layers: [] },
    phase1: { layers: [{ id: 'drone', key: 'drone', loopBars: 8, volume: 0.2 }] },
    phase2: { layers: [
      { id: 'drone', key: 'drone', loopBars: 8, volume: 0.2 },
      { id: 'drums', key: 'drums', loopBars: 8, volume: 0.3 },
      { id: 'strings', key: 'strings', loopBars: 16, volume: 0.25 }
    ] },
    rage: { layers: [
      { id: 'drone', key: 'drone', loopBars: 8, volume: 0.2 },
      { id: 'drums', key: 'drums', loopBars: 8, volume: 0.3 },
      { id: 'rage', key: 'rage', loopBars: 8, volume: 0.35, highIntensity: true }
    ] },
    evacuation: { layers: [], fadeMs: 300 },
    victory: { layers: [], oneShot: { key: 'sad-long-tone', volume: 0.2 } }
  }
};

const mixer = makeMixer(), engine = new AdaptiveBgmEngine(mixer, stems);
assert.equal(engine.requestState('phase2'), false);
assert.equal(mixer.voices.size, 0, 'combat phase selection before start must not play music');
assert.equal(engine.start(), true);
assert.equal(mixer.voices.size, 1);
mixer.advance(725, engine);
engine.requestState('phase2');
assert.equal(engine.pending.dueMs, 2000);
assert.equal(engine.currentState, 'phase1');
mixer.advance(1274, engine);
assert.equal(engine.currentState, 'phase1', 'never switch before the bar');

// A wall-clock pause cannot age the pending musical request or the fade.
mixer.paused = true;
for (let n = 0; n < 100; n++) mixer.advance(250, engine);
assert.equal(mixer.elapsedMs, 1999);
assert.equal(engine.currentState, 'phase1');
mixer.paused = false;
mixer.advance(1, engine);
assert.equal(engine.currentState, 'phase2');
assert.equal(engine.history.at(-1).errorMs, 0);
assert.equal(mixer.voices.size, 4, 'three concurrent musical stems plus the transition');
assert.equal(mixer.calls.filter(c => c.type === 'play' && c.key === 'drone').length, 1,
  'continuous base stem is retained across phase changes');
for (const key of ['drums', 'strings']) {
  assert.equal(mixer.calls.find(c => c.type === 'play' && c.key === key).options.seek, 2,
    'joining stems seek to the same musical transport position');
}

// Loop position wraps at each stem's declared length, not at state entry.
mixer.advance(15001, engine); // Transport = 17001ms, 8-bar loop = 16000ms.
engine.requestState('rage', { immediate: true });
assert.equal(mixer.calls.find(c => c.type === 'play' && c.key === 'rage').options.seek, 1.001);
assert(engine.layers.has('drums') && engine.layers.has('rage'));
engine.setLayerEnabled('drums', false);
engine.requestState('phase2');
assert.equal(engine.pending.state, 'phase2');
engine.setLayerEnabled('strings', false);
assert.equal(engine.pending.state, 'phase2', 'layer audition must preserve queued gameplay stage');
mixer.advance(999, engine);
assert.equal(engine.currentState, 'phase2');
assert(!engine.layers.has('drums') && !engine.layers.has('strings'));

engine.requestState('evacuation', { immediate: true, transition: false });
assert.equal(engine.layers.size, 0);
assert(engine.retiring.size > 0, 'evacuation fades the active score');
mixer.advance(300, engine);
assert.equal(engine.retiring.size, 0);
engine.requestState('victory', { immediate: true, transition: false });
assert(mixer.calls.some(c => c.type === 'play' && c.key === 'sad-long-tone' && !c.options.loop));
const externalAmbience = mixer.playKey('external-rain', { bus: 'ambience' });
engine.stop();
assert.deepEqual([...mixer.voices], [externalAmbience], 'stop cleans only this score, including transitions and tails');
assert.equal(engine.pending, null);
assert.equal(engine.originMs, null);
engine.start();
assert.equal(engine.originMs, mixer.elapsedMs, 'retry resets the musical transport origin');
engine.destroy();
assert.deepEqual([...mixer.voices], [externalAmbience]);

// Irregular render cadence bounds lateness to one actual update interval.
let maxErrorMs = 0;
for (const bpm of [120, 117.5, 143]) {
  for (const requestAt of [1, 77, 182, 947, 1899, 2419, 10379]) {
    const m = makeMixer(), e = new AdaptiveBgmEngine(m, { ...stems, bpm });
    e.start(); m.advance(requestAt, e); e.requestState('phase2');
    const boundary = e.pending.dueMs;
    assert(Math.abs(boundary / e.barMs - Math.round(boundary / e.barMs)) < 1e-8);
    let n = 0;
    while (e.pending) {
      const dt = [16, 17, 15, 18, 14, 19][n++ % 6];
      m.advance(dt, e);
      if (!e.pending) {
        const error = e.history.at(-1).errorMs;
        assert(error >= 0 && error < dt + 1e-6, `late switch ${error}ms exceeds this frame ${dt}ms`);
        maxErrorMs = Math.max(maxErrorMs, error);
      }
    }
    e.destroy();
  }
}

// The supplied three MP3s must never be mixed as supposed musical stems.
const demoMixer = makeMixer(), demo = new AdaptiveBgmEngine(demoMixer);
for (const state of ['phase1', 'phase2', 'phase3', 'rage']) {
  if (!demo.started) demo.start(state);
  else demo.requestState(state, { immediate: true });
  const songs = [...demoMixer.voices].filter(s => s.options.bus === 'music');
  assert.equal(songs.length, 1);
  assert.equal(songs[0].options.seek, 0, 'full songs do not claim a stem loop position');
  assert.equal(songs[0].options.clockDomain, 'ui', 'all musical layers declare their real-time domain');
  assert.equal(demo.layers.get('machine').sound.options.clockDomain, 'world', 'machine beds belong to world time');
}
assert(demoMixer.calls.filter(c => c.type === 'play' && c.key === 'boss_phase_overload_clean')
  .every(c => c.options.bus === 'sfx' && c.options.clockDomain === 'ui'),
  'an SFX-bus music transition must never inherit combat slowdown');
assert.equal(DEFAULT_BGM_EXAMPLE.exampleOnly, true);
demo.destroy();
assert.equal(demoMixer.voices.size, 0);

// Wrapper keeps existing scene calls and removes its update subscription.
const listeners = new Map(), scene = {
  audioSystem: makeMixer(), bossPhase: 2, registry: { get: () => ({ audio: { bgm: stems } }) },
  events: { on: (event, fn) => listeners.set(event, fn), off: (event, fn) => {
    if (listeners.get(event) === fn) listeners.delete(event);
  } }
};
const wrapper = new BossBgmManager(scene);
wrapper.setPhase(2);
assert.equal(scene.audioSystem.voices.size, 0);
wrapper.start();
assert.equal(wrapper.snapshot().state, 'phase2');
wrapper.setPhase(4, true);
assert.equal(wrapper.snapshot().state, 'rage');
assert.equal(wrapper.setEnding('evacuation', true), true);
wrapper.destroy();
assert.equal(listeners.size, 0);
assert.equal(scene.audioSystem.voices.size, 0);

// Exercise the actual mixer with independently advancing UI/world clocks.
// This catches routing mistakes that an option-only fake cannot detect:
// SFX-bus transitions, stale domain metadata, and world-domain retirement.
class ClockVoice extends EventEmitter {
  constructor(config) { super(); Object.assign(this, config); }
  play(options = {}) { this.seek = options.seek || 0; this.isPlaying = true; this.isPaused = false; return true; }
  setVolume(volume) { this.volume = volume; }
  setPan(pan) { this.pan = pan; }
  setRate(rate) { this.rate = rate; }
  pause() { this.isPaused = true; this.isPlaying = false; }
  resume() { this.isPaused = false; this.isPlaying = true; }
  stop() { this.isPlaying = false; }
  destroy() { this.emit('destroy'); }
}
const dualScene = {
  events: new EventEmitter(), cache: { audio: { exists: () => true } },
  sound: { add: (_key, config) => new ClockVoice(config) },
  clocks: { uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false }
};
const dualMixer = new UnifiedAudioSystem(dualScene);
const baseLayer = { id: 'base', key: 'base-music', bus: 'music', rate: 0.95, detune: -80, clockDomain: 'world' };
const machineLayer = { id: 'machine', key: 'bed', bus: 'ambience', rate: 0.75, detune: -30, sync: false, clockDomain: 'ui' };
const dualScore = new AdaptiveBgmEngine(dualMixer, {
  bpm: 120, fadeMs: 1000,
  transition: { key: 'sfx-bus-musical-transition', bus: 'sfx', clockDomain: 'world', rate: 1.1, detune: 125 },
  states: {
    phase1: { layers: [baseLayer, machineLayer] },
    phase2: { layers: [baseLayer, machineLayer, { id: 'lead', key: 'lead-music', loopBars: 8 }] },
    victory: { layers: [], oneShot: { key: 'sfx-bus-ending', bus: 'sfx', clockDomain: 'world', rate: 1.3, detune: -90 } }
  }
});
function dualStep(realMs, scale = dualScene.clocks.worldScale, paused = false) {
  Object.assign(dualScene.clocks, { uiDelta: realMs, worldDelta: paused ? 0 : realMs * scale,
    worldScale: scale, worldPaused: paused });
  dualMixer.update(realMs); dualScore.update();
}
const findTrack = key => [...dualMixer.tracks.values()].find(track => track.key === key);
dualScore.start();
assert.equal(findTrack('base-music').clockDomain, 'ui', 'music cannot inherit stale world metadata');
assert.equal(findTrack('bed').clockDomain, 'world', 'machine bed cannot inherit stale UI metadata');
for (let n = 0; n < 20; n++) dualStep(50);
assert.equal(dualScore.snapshot().positionMs, 1000);
assert.equal(dualMixer.worldElapsedMs, 200);
assert.equal(findTrack('base-music').baseVolume, 1, 'music fade finishes after one real second');
assert.equal(findTrack('bed').baseVolume, 0.2, 'machine fade advances only 200 world milliseconds');
assert.equal(findTrack('base-music').sound.rate, 0.95);
assert.equal(findTrack('base-music').sound.detune, -80);
assert(Math.abs(findTrack('bed').sound.rate - 0.15) < 1e-12);
assert.equal(findTrack('bed').sound.detune, -30);
dualScore.requestState('phase2');
dualStep(999, 0, true);
assert.equal(dualScore.currentState, 'phase1');
dualStep(1, 0, true);
assert.equal(dualScore.currentState, 'phase2', 'musical bar scheduling proceeds through a world-only pause');
assert.equal(dualScore.history.at(-1).errorMs, 0);
assert.equal(findTrack('lead-music').sound.seek, 2);
assert.equal(findTrack('base-music').sound.rate, 0.95);
assert.equal(findTrack('base-music').sound.detune, -80);
assert(findTrack('bed').sound.isPaused);
const transitionTrack = findTrack('sfx-bus-musical-transition');
assert.equal(transitionTrack.clockDomain, 'ui');
assert.equal(transitionTrack.sound.rate, 1.1);
assert.equal(transitionTrack.sound.detune, 125);
assert(transitionTrack.sound.isPlaying, 'musical transition starts even during world pause');
for (const scale of [0.4, 0.6, 0.8, 1]) {
  dualStep(50, scale);
  assert.equal(findTrack('base-music').sound.rate, 0.95);
  assert.equal(findTrack('bed').sound.rate, 0.75 * scale);
  assert.equal(transitionTrack.sound.rate, 1.1);
  assert.equal(transitionTrack.sound.detune, 125);
}
dualScore.requestState('victory', { immediate: true, transition: false });
assert.equal(findTrack('sfx-bus-ending').clockDomain, 'ui');
assert.equal(findTrack('sfx-bus-ending').sound.rate, 1.3);
assert.equal(findTrack('sfx-bus-ending').sound.detune, -90);
dualStep(1000, 0, true);
assert(!findTrack('base-music'), 'music tail retires after one UI second during world pause');
assert(findTrack('bed'), 'world-paused machine tail may not retire on a musical deadline');
assert(findTrack('sfx-bus-ending').sound.isPlaying);
for (let n = 0; n < 100; n++) dualStep(50, 0.2);
assert(!findTrack('bed'), 'machine tail retires after its own one world second');
dualScore.destroy(); dualMixer.destroy();
assert.equal(dualMixer.tracks.size, 0);

// At 20% world time, a 450-world-ms tail lasts 2250 real ms. Two prior
// machinery beds can therefore fill the per-class limit at the next bar.
// The newest bed must join once a tail ends, without dropping tails or
// increasing the concurrent class limit. Obsolete states must not revive.
const retryScene = {
  events: new EventEmitter(), cache: { audio: { exists: () => true } },
  sound: { add: (_key, config) => new ClockVoice(config) },
  clocks: { uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false }
};
const retryMixer = new UnifiedAudioSystem(retryScene), retryScore = new AdaptiveBgmEngine(retryMixer);
const bedTracks = () => [...retryMixer.tracks.values()].filter(track => track.category === 'bgm:machine');
function retryStep(ms) {
  Object.assign(retryScene.clocks, { uiDelta: ms, worldDelta: ms * 0.2 });
  retryMixer.update(ms); retryScore.update();
  assert(bedTracks().length <= 2, 'same-class overlap stays limited to two voices');
}
retryScore.start();
retryStep(1000); retryScore.requestState('phase2'); retryStep(1000);
assert.equal(retryScore.currentState, 'phase2');
assert.equal(bedTracks().length, 2);
retryStep(1000); retryScore.requestState('phase3'); retryStep(1000);
assert.equal(retryScore.currentState, 'phase3');
assert.equal(retryScore.layers.has('machine'), false, 'old world tails temporarily fill the machine class');
assert.deepEqual(retryScore.snapshot().pendingLayers, ['machine']);
assert.deepEqual(bedTracks().map(track => track.key), ['boss_machine_bed_phase_1_clean', 'boss_machine_bed_phase_2_clean']);
retryStep(249);
assert.equal(retryScore.layers.has('machine'), false, '450 world ms have not elapsed yet');
retryStep(1);
assert.equal(retryScore.layers.get('machine').key, 'boss_machine_bed_phase_3_clean', 'latest bed is eventually constructed');
assert.deepEqual(retryScore.snapshot().pendingLayers, []);
assert(bedTracks().some(track => track.key === 'boss_machine_bed_phase_2_clean'), 'the other valid fade tail remains');

// Reproduce a blocked creation, then leave combat before its retry deadline.
retryScore.stop(); retryScore.start();
retryStep(1000); retryScore.requestState('phase2'); retryStep(1000);
retryStep(1000); retryScore.requestState('phase3'); retryStep(1000);
assert.equal(retryScore.pendingLayers.size, 1);
retryScore.requestState('evacuation', { immediate: true, transition: false });
assert.equal(retryScore.pendingLayers.size, 0);
retryStep(5000);
assert.equal(bedTracks().length, 0);
assert.equal(retryScore.layers.size, 0, 'an ending cannot revive the previous state\'s blocked layer');
retryScore.destroy(); retryMixer.destroy();
assert.equal(retryMixer.tracks.size, 0);

console.log(`PASS audio BGM: layered seek, UI music/transition/ending, source rate/pitch, world beds/fades, bounded deferred layers, pause, retry cleanup; bar switch max error ${maxErrorMs.toFixed(3)} ms (<= one frame).`);
