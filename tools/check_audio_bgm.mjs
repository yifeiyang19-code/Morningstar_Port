import assert from 'node:assert/strict';
import AdaptiveBgmEngine, { DEFAULT_BGM_EXAMPLE } from '../src/Systems/audio/AdaptiveBgmEngine.js';
import BossBgmManager from '../src/Systems/BossBgmManager.js';

// Public mixer contract fake: count real voice ownership, playback position,
// and commands without reproducing the engine's musical scheduling logic.
function makeMixer() {
  return {
    elapsedMs: 0, paused: false, voices: new Set(), calls: [],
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
    advance(dt, engine) { if (!this.paused) this.elapsedMs += dt; engine.update(); }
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
}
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

console.log(`PASS audio BGM: bus routing, layered seek, pause, endings, retry cleanup; bar switch max error ${maxErrorMs.toFixed(3)} ms (<= one frame).`);
