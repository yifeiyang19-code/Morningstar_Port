import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import Mixer, { DUCK_GAIN } from '../src/Systems/audio/UnifiedAudioSystem.js';
import AdaptiveBgmEngine from '../src/Systems/audio/AdaptiveBgmEngine.js';

class Voice extends EventEmitter {
  constructor(config) { super(); Object.assign(this, config); this.seek = 0; }
  play(options = {}) { this.seek = options.seek || 0; this.isPlaying = true; this.isPaused = false; return true; }
  setVolume(volume) { this.volume = volume; }
  setPan(pan) { this.pan = pan; }
  setRate(rate) { this.rate = rate; }
  pause() { this.isPlaying = false; this.isPaused = true; this.pauseCount = (this.pauseCount || 0) + 1; }
  resume() { this.isPlaying = true; this.isPaused = false; this.resumeCount = (this.resumeCount || 0) + 1; }
  stop() { this.isPlaying = false; }
  destroy() { this.dead = true; this.emit('destroy'); }
  advance(realMs) { if (this.isPlaying) this.seek += realMs / 1000 * this.rate * 2 ** (this.detune / 1200); }
}

function fixture() {
  const sounds = [], scene = {
    events: new EventEmitter(), cache: { audio: { exists: () => true } },
    sound: { add: (_key, config) => { const voice = new Voice(config); sounds.push(voice); return voice; } },
    clocks: { uiNow: 0, uiDelta: 0, worldNow: 0, worldDelta: 0, worldScale: 1, worldPaused: false }
  };
  const mixer = new Mixer(scene, { maxVoices: 100 });
  function step(uiMs, scale = scene.clocks.worldScale, paused = scene.clocks.worldPaused) {
    Object.assign(scene.clocks, { uiDelta: uiMs, worldDelta: paused ? 0 : uiMs * scale,
      worldScale: scale, worldPaused: paused });
    scene.clocks.uiNow += uiMs; scene.clocks.worldNow += scene.clocks.worldDelta;
    scene.events.emit('update', scene.clocks.uiNow, uiMs);
    for (const voice of sounds) voice.advance(uiMs);
  }
  return { scene, mixer, sounds, step };
}

const { scene, mixer, step, sounds } = fixture();
const music = mixer.playKey('music', { bus: 'music', loop: true, clockDomain: 'world' });
const ui = mixer.playKey('ui-panel', { bus: 'ui', loop: true, clockDomain: 'world' });
const combat = mixer.playKey('combat-loop', { loop: true, rate: 1.25, detune: -120 });
const ambience = mixer.playKey('rain', { bus: 'ambience', loop: true });
for (let n = 0; n < 100; n++) step(50, 0.2);
assert.equal(mixer.elapsedMs, 5000, 'music transport advances five real seconds');
assert.equal(mixer.worldElapsedMs, 1000, 'audio world transport advances one world second');
assert(Math.abs(music.seek - 5) < 1e-10, 'music playback remains at real speed');
assert(Math.abs(ui.seek - 5) < 1e-10, 'panel feedback remains at real speed');
assert(Math.abs(ambience.seek - 1) < 1e-10, 'existing environment voices slow with the world');
assert.equal(combat.rate, 0.25); assert.equal(combat.detune, -120);
assert.equal(music.rate, 1); assert.equal(music.detune, 0);
const fresh = mixer.playKey('new-warning', { bus: 'warning', rate: 0.8, detune: 200 });
assert(Math.abs(fresh.rate - 0.16) < 1e-12, 'new voices start with the current world rate');
assert.equal(fresh.detune, 200, 'rate change does not rewrite the source pitch offset');
assert.equal(mixer.state.voices.find(v => v.key === 'new-warning').clockDomain, 'world');

// Rates recover continuously rather than compounding each frame's multiplier.
for (const scale of [0.4, 0.6, 0.8, 1]) {
  step(50, scale);
  assert.equal(combat.rate, 1.25 * scale); assert.equal(fresh.rate, 0.8 * scale);
  assert.equal(music.rate, 1); assert.equal(ui.rate, 1);
}
assert.equal(combat.rate, 1.25); assert.equal(combat.detune, -120);

const pausedSeek = combat.seek, musicSeek = music.seek, worldAt = mixer.worldElapsedMs;
step(1000, 0, true);
assert(combat.isPaused && fresh.isPaused && ambience.isPaused);
assert(music.isPlaying && ui.isPlaying, 'a world freeze never pauses music or panel sounds');
assert.equal(combat.seek, pausedSeek); assert.equal(mixer.worldElapsedMs, worldAt);
assert(Math.abs(music.seek - musicSeek - 1) < 1e-10);
const frozenVoice = mixer.playKey('created-frozen', { bus: 'sfx' });
assert(frozenVoice.isPaused, 'a voice born during world pause is held immediately');
step(0, 0.2, false);
assert(combat.isPlaying && frozenVoice.isPlaying); assert.equal(combat.rate, 0.25);

// A global M/export pause retains its legacy all-bus behavior and transport.
mixer.setPaused(true); const globalAt = mixer.elapsedMs;
step(1000, 0.2, true); assert.equal(mixer.elapsedMs, globalAt);
assert(sounds.filter(v => !v.dead).every(v => v.isPaused));
mixer.setPaused(false);
assert(combat.isPaused, 'global resume must not release a separately paused world');
assert(music.isPlaying && ui.isPlaying);
step(0, 0.2, false);
assert(combat.isPlaying);
scene.exporting = true; step(500);
assert(mixer.paused && music.isPaused && combat.isPaused);
scene.exporting = false; step(0);
assert(!mixer.paused && music.isPlaying && combat.isPlaying);

// Cooldown, fades, and expiry cannot be accelerated by slow-world real time.
const timing = fixture(); timing.step(0, 0.2);
assert(timing.mixer.playKey('repeat', { category: 'cooldown', cooldownMs: 1000, maxConcurrent: 10 }));
timing.step(1000);
assert.equal(timing.mixer.playKey('repeat', { category: 'cooldown', cooldownMs: 1000, maxConcurrent: 10 }), null);
timing.step(4000);
assert(timing.mixer.playKey('repeat', { category: 'cooldown', cooldownMs: 1000, maxConcurrent: 10 }));
const worldFade = timing.mixer.playKey('fading-world', { volume: 1 });
const uiFade = timing.mixer.playKey('fading-ui', { bus: 'ui', volume: 1 });
timing.mixer.fadeAndStop(worldFade, 1000); timing.mixer.fadeAndStop(uiFade, 1000);
timing.step(500);
assert.equal(timing.mixer.tracks.get(worldFade).baseVolume, 0.9);
assert.equal(timing.mixer.tracks.get(uiFade).baseVolume, 0.5);
timing.step(500);
assert(!timing.mixer.tracks.has(uiFade)); assert(timing.mixer.tracks.has(worldFade));
timing.step(4000); assert(!timing.mixer.tracks.has(worldFade));
const warning = timing.mixer.playKey('warning-duck', { bus: 'warning' });
timing.mixer.stopSound(warning); timing.step(1000);
assert.equal(timing.mixer.duckGain, DUCK_GAIN, 'warning tail holds for 250 world ms');
timing.step(1000); assert(timing.mixer.duckGain > DUCK_GAIN);
timing.step(1000); assert.equal(timing.mixer.duckGain, 1);

// Musical bar scheduling must still advance on the unscaled real transport.
const score = fixture(), engine = new AdaptiveBgmEngine(score.mixer, {
  bpm: 120, beatsPerBar: 4, fadeMs: 0, transition: null,
  states: { phase1: { layers: [{ id: 'base', key: 'base', loopBars: 8 }] },
    phase2: { layers: [{ id: 'base', key: 'base', loopBars: 8 }, { id: 'lead', key: 'lead', loopBars: 8 }] } }
});
engine.start(); score.step(500, 0.2); engine.requestState('phase2');
score.step(1499); engine.update(); assert.equal(engine.currentState, 'phase1');
score.step(1); engine.update(); assert.equal(engine.currentState, 'phase2');
assert.equal(score.mixer.elapsedMs, 2000); assert.equal(score.mixer.worldElapsedMs, 400);
assert.equal(score.mixer.state.voices.find(v => v.key === 'lead').rate, 1);
engine.destroy();

// A score's machinery layer follows the same world fade as other ambience;
// the real musical retirement timer cannot prematurely remove that voice.
const tails = fixture(), tailsEngine = new AdaptiveBgmEngine(tails.mixer, {
  fadeMs: 1000, transition: null,
  states: { phase1: { layers: [{ id: 'song', key: 'song', bus: 'music' },
    { id: 'machine', key: 'machine', bus: 'ambience', sync: false }] }, phase2: { layers: [] } }
});
tailsEngine.start(); tails.step(1000); tailsEngine.update();
const songTail = [...tails.mixer.tracks.values()].find(t => t.key === 'song').sound;
const machineTail = [...tails.mixer.tracks.values()].find(t => t.key === 'machine').sound;
tailsEngine.requestState('phase2', { immediate: true });
tails.step(1000, 0.2); tailsEngine.update();
assert(!tails.mixer.tracks.has(songTail), 'music tail ends after one real second');
assert(tails.mixer.tracks.has(machineTail), 'world ambience tail survives until its own fade completes');
assert.equal(tails.mixer.tracks.get(machineTail).baseVolume, 0.8);
tails.step(4000); tailsEngine.update();
assert(!tails.mixer.tracks.has(machineTail)); assert.equal(tailsEngine.retiring.size, 0);
tailsEngine.destroy(); tails.mixer.destroy();
scene.events.emit('shutdown'); assert.equal(mixer.tracks.size, 0);
assert.equal(mixer.elapsedMs, 0); assert.equal(mixer.worldElapsedMs, 0);
assert.equal(scene.events.listenerCount('update'), 0);
timing.mixer.destroy(); score.mixer.destroy();
console.log('PASS audio clocks: five real seconds / one world second; existing/new rates, pitch, music/UI, freeze composition, cooldowns, fades, expiry, duck, BGM real bar scheduling and world ambience retirement, cleanup.');
