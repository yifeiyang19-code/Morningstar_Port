import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import AdaptiveBgmEngine, { DEFAULT_BGM_EXAMPLE } from '../src/Systems/audio/AdaptiveBgmEngine.js';
import BossBgmManager from '../src/Systems/BossBgmManager.js';
import UnifiedAudioSystem, { DUCK_GAIN } from '../src/Systems/audio/UnifiedAudioSystem.js';

class Voice extends EventEmitter {
  constructor(config) { super(); Object.assign(this, config); }
  play(options = {}) { this.seek = options.seek ?? 0; this.isPlaying = true; this.isPaused = false; return true; }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.isPlaying = false; }
  destroy() { this.emit('destroy'); }
}
const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
function scenario(overrides = {}) {
  const missing = new Set(), played = [];
  const scene = {
    events: new EventEmitter(), cache: { audio: { exists: key => !missing.has(key) } },
    sound: { add: (key, config) => { const sound = new Voice(config); played.push({ key, sound }); return sound; } },
    clocks: { uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false }
  };
  const mixer = new UnifiedAudioSystem(scene);
  const song = (key, id = 'song', volume = 0.8) => ({ id, key, volume, group: 'completeSong', bus: 'music', sync: false, rate: 0.93, detune: -64 });
  const engine = new AdaptiveBgmEngine(mixer, {
    bpm: 120, fadeMs: 450, transition: null,
    states: {
      phase1: { layers: [song('bgm_a')] },
      phase2: { layers: [song('bgm_b')] },
      phase3: { layers: [song('bgm_c')] },
      rage: { layers: [song('bgm_c', 'song', 0.9)] },
      evacuation: { layers: [] }
    }, ...overrides
  });
  const songs = () => [...mixer.tracks.values()].filter(track => track.category === 'bgm:completeSong');
  function step(uiMs, worldPaused = false) {
    Object.assign(scene.clocks, { uiDelta: uiMs, worldDelta: worldPaused ? 0 : uiMs * 0.2, worldPaused });
    mixer.update(uiMs); engine.update();
    assert(songs().length <= 2, 'the actual mixer never owns three complete compositions');
  }
  const phase = state => engine.requestState(state, { immediate: true, transition: false });
  const dispose = () => { engine.destroy(); mixer.destroy(); assert.equal(scene.events.listenerCount('update'), 0); };
  return { scene, mixer, engine, missing, played, songs, step, phase, dispose };
}

assert.equal(DEFAULT_BGM_EXAMPLE.completeSongCrossfade, false, 'fallback is opt-in');
for (const completeSongCrossfade of [undefined, false, 'true', 1]) {
  const f = scenario({ completeSongCrossfade });
  f.engine.start(); f.step(450); f.phase('phase2');
  assert.equal(f.engine.snapshot().completeSongCrossfade, false);
  assert.deepEqual(f.songs().map(track => track.key), ['bgm_b'], 'closed fallback never overlaps unrelated complete songs');
  f.dispose();
}

const f = scenario({ completeSongCrossfade: true });
f.engine.start(); f.step(450); f.phase('phase2');
assert.deepEqual(f.songs().map(track => track.key), ['bgm_a', 'bgm_b']);
assert.deepEqual(f.engine.snapshot().retiringSongs, ['bgm_a']);
f.step(225, true);
for (const track of f.songs()) {
  near(track.baseVolume, 0.4);
  assert.equal(track.clockDomain, 'ui');
  assert.equal(track.sound.rate, 0.93);
  assert.equal(track.sound.detune, -64);
  assert.equal(track.sound.isPaused, false, 'world pause cannot stop either complete song');
}
const beforeDuck = new Map(f.songs().map(track => [track.sound, track.outputVolume]));
const warning = f.mixer.playKey('cc0_warning_loop', { bus: 'warning', loop: true, volume: 0.1 });
for (const track of f.songs()) near(track.outputVolume / beforeDuck.get(track.sound), DUCK_GAIN);
f.mixer.setMasterVolume(0);
for (const track of f.songs()) assert.equal(track.outputVolume, 0, 'mute includes the outgoing song');
f.mixer.setMasterVolume(0.35);
f.mixer.setPaused(true);
const heldPosition = f.engine.snapshot().positionMs;
f.step(1000, true);
assert.equal(f.engine.snapshot().positionMs, heldPosition);
assert.equal(f.songs().length, 2, 'manual/M audio pause also holds retirement deadlines');
for (const track of f.songs()) assert(track.sound.isPaused);
f.mixer.setPaused(false); f.step(225, true);
assert.deepEqual(f.songs().map(track => track.key), ['bgm_b'], 'outgoing song retires after 450 UI ms');
f.mixer.stopSound(warning);
f.phase('phase3'); f.step(100); f.phase('phase2');
assert.deepEqual(f.songs().map(track => track.key), ['bgm_c', 'bgm_b'], 'rapid third transition discards the oldest tail');
assert.equal(f.engine.pendingLayers.size, 0, 'latest song is not swallowed by the real concurrent cap');
f.step(450); f.phase('phase3'); f.step(450);
const sameSong = f.engine.layers.get('song').sound;
const sameSongPlayCount = f.played.filter(item => item.key === 'bgm_c').length;
f.phase('rage');
assert.equal(f.engine.layers.get('song').sound, sameSong, 'phase3 to rage retains the same playback object');
assert.equal(f.played.filter(item => item.key === 'bgm_c').length, sameSongPlayCount);
f.phase('phase2'); f.step(50);
const active = f.engine.layers.get('song').sound;
f.engine.requestState('phase1');
const queued = { ...f.engine.pending };
f.engine.setCompleteSongCrossfade(false);
assert.equal(f.engine.layers.get('song').sound, active);
assert.deepEqual(f.engine.pending, queued, 'user toggle cannot cancel a queued gameplay phase');
assert.deepEqual(f.songs().map(track => track.key), ['bgm_b']);
near(f.mixer.tracks.get(active).baseVolume, 0.8);
const external = f.mixer.playKey('external-rain', { bus: 'ambience', loop: true, volume: 0.1 });
f.engine.stop();
assert.deepEqual([...f.mixer.tracks.keys()], [external], 'score cleanup never stops another owner');
f.dispose();

// Same-tick A/B/C and alternate ids use one shared complete-song category.
const burst = scenario({ completeSongCrossfade: true });
burst.engine.start(); burst.phase('phase2'); burst.phase('phase3');
assert.deepEqual(burst.songs().map(track => track.key), ['bgm_b', 'bgm_c']);
burst.step(450); assert.deepEqual(burst.songs().map(track => track.key), ['bgm_c']);
burst.dispose();
const acrossIds = scenario({ completeSongCrossfade: true, states: {
  phase1: { layers: [{ id: 'a', key: 'bgm_a', group: 'completeSong', bus: 'music', sync: false }] },
  phase2: { layers: [{ id: 'b', key: 'bgm_b', group: 'completeSong', bus: 'music', sync: false }] },
  phase3: { layers: [{ id: 'c', key: 'bgm_c', group: 'completeSong', bus: 'music', sync: false }] }
} });
acrossIds.engine.start(); acrossIds.phase('phase2'); acrossIds.phase('phase3');
assert.deepEqual(acrossIds.songs().map(track => track.key), ['bgm_b', 'bgm_c']);
acrossIds.dispose();

// Recording identity survives changing role ids, with either fallback choice.
for (const completeSongCrossfade of [false, true]) {
  const moved = scenario({ completeSongCrossfade, states: {
    phase1: { layers: [{ id: 'a', key: 'bgm_same', group: 'completeSong', bus: 'music', volume: 0.8, sync: false }] },
    phase2: { layers: [{ id: 'b', key: 'bgm_same', group: 'completeSong', bus: 'music', volume: 0.9, sync: false }] }
  } });
  moved.engine.start(); moved.step(450);
  const voice = moved.engine.layers.get('a').sound;
  voice.seek = 27;
  moved.phase('phase2'); moved.step(450);
  assert.equal(moved.engine.layers.get('b').sound, voice);
  assert.equal(voice.seek, 27, 'changing a song role cannot reset its playhead');
  assert.equal(moved.played.length, 1);
  assert.equal(moved.songs().length, 1);
  assert.deepEqual(moved.engine.snapshot().retiringSongs, []);
  assert.equal(moved.engine.layers.get('b').id, 'b');
  near(moved.mixer.tracks.get(voice).baseVolume, 0.9);
  moved.dispose();
}
// A song moving into an existing world-layer id must retire that displaced
// voice instead of orphaning it; the new world layer may then reuse the old id.
const swapped = scenario({ completeSongCrossfade: true, states: {
  phase1: { layers: [
    { id: 'a', key: 'bgm_same', group: 'completeSong', bus: 'music', sync: false },
    { id: 'b', key: 'old_machine', bus: 'ambience', sync: false }
  ] },
  phase2: { layers: [
    { id: 'b', key: 'bgm_same', group: 'completeSong', bus: 'music', sync: false },
    { id: 'a', key: 'new_machine', bus: 'ambience', sync: false }
  ] }
} });
swapped.engine.start(); swapped.step(450);
const swappedSong = swapped.engine.layers.get('a').sound;
const oldMachine = swapped.engine.layers.get('b').sound;
swapped.phase('phase2');
assert.equal(swapped.engine.layers.get('b').sound, swappedSong);
assert.equal(swapped.engine.layers.get('a').key, 'new_machine');
assert([...swapped.engine.retiring].some(layer => layer.sound === oldMachine && layer.clockDomain === 'world'));
swapped.step(2250);
assert(!swapped.mixer.tracks.has(oldMachine));
assert.equal(swapped.played.filter(item => item.key === 'bgm_same').length, 1);
swapped.dispose();

// A failed start must retry only the most recent state, even with no active song.
const deferred = scenario({ completeSongCrossfade: true });
deferred.engine.start(); deferred.step(450);
deferred.missing.add('bgm_b'); deferred.phase('phase2');
assert.equal(deferred.engine.layers.size, 0);
assert.deepEqual(deferred.engine.snapshot().pendingLayers, ['song']);
deferred.missing.add('bgm_c'); deferred.phase('phase3');
deferred.missing.delete('bgm_b'); deferred.missing.delete('bgm_c'); deferred.step(50);
assert.equal(deferred.engine.layers.get('song').key, 'bgm_c');
assert(!deferred.played.some(item => item.key === 'bgm_b'), 'an obsolete failed state cannot revive');
deferred.missing.add('bgm_b'); deferred.phase('phase2'); deferred.phase('evacuation'); deferred.step(500);
assert.equal(deferred.songs().length, 0);
assert.equal(deferred.engine.pendingLayers.size, 0, 'ending cancels all retries');
deferred.dispose();

const instant = scenario({ completeSongCrossfade: true, fadeMs: 0 });
instant.engine.start(); instant.phase('phase2');
assert.equal(instant.songs().length, 1);
near(instant.songs()[0].baseVolume, 0.8);
instant.dispose();
const disabled = scenario({ completeSongCrossfade: true });
disabled.mixer.enabled = false; disabled.engine.start(); disabled.phase('phase2');
assert.equal(disabled.mixer.tracks.size, 0);
disabled.engine.stop(); disabled.mixer.enabled = true; disabled.step(1000);
assert.equal(disabled.mixer.tracks.size, 0, 'disabled/stop cannot leave a deferred playback request');
disabled.dispose();

// The scene wrapper exposes an explicit silent pre-battle choice; defaults reset.
const wrapped = scenario();
wrapped.scene.registry = { get: () => ({ audio: {} }) };
const manager = new BossBgmManager(wrapped.scene);
assert.equal(manager.snapshot().completeSongCrossfade, false);
manager.setCompleteSongCrossfade(true);
assert.equal(manager.snapshot().completeSongCrossfade, true);
assert.equal(wrapped.mixer.tracks.size, 0);
manager.start(); assert.equal(manager.snapshot().completeSongCrossfade, true);
manager.setCompleteSongCrossfade(false); assert.equal(manager.snapshot().completeSongCrossfade, false);
manager.destroy(); wrapped.dispose();

console.log('PASS default-off BGM fallback: actual mixer overlap cap, UI fades/pause, source pitch, latest-state retries, shared group across ids, same-song retention, duck/mute, explicit choice and cleanup.');
