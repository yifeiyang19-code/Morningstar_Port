import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..');
const { default: Mixer, DUCK_GAIN, spatialAudio } = await import(pathToFileURL(path.join(root, 'src/Systems/audio/UnifiedAudioSystem.js')));
class Sound extends EventEmitter {
  play() { this.isPlaying = true; return true; }
  setVolume(v) { this.volume = v; }
  setPan(v) { this.pan = v; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.isPlaying = false; }
  destroy() { this.dead = true; this.emit('destroy'); }
}
const sounds = [], scene = { events: new EventEmitter(), registry: { get: () => ({}) }, cache: { audio: { exists: k => k !== 'missing' } },
  sound: { add: () => { const s = new Sound(); sounds.push(s); return s; } },
  cameras: { main: { width: 1920, height: 1080, zoom: 0.6, worldView: { x: 0, y: 0, centerX: 1600, centerY: 900 } } } };
const mixer = new Mixer(scene, { masterVolume: 1, headroom: 1, busVolumes: { music: 1, sfx: 1, ambience: 1, ui: 1, warning: 1 } });
const music = mixer.playKey('music', { bus: 'music', volume: 0.2, loop: true });
const env = mixer.playKey('rain', { bus: 'ambience', volume: 0.1, loop: true });
for (const bus of ['music', 'ambience', 'sfx', 'ui', 'warning']) {
  const before = mixer.busVolumes[bus]; mixer.setBusVolume(bus, 0.25); assert.equal(mixer.busVolumes[bus], 0.25);
  if (bus === 'music') { assert.equal(music.volume, 0.05); assert.equal(env.volume, 0.1); }
  mixer.setBusVolume(bus, before);
}
const warning = mixer.playKey('warning', { bus: 'warning', volume: 0.1 });
assert(Math.abs(music.volume / 0.2 - DUCK_GAIN) < 1e-12); assert(Math.abs(env.volume / 0.1 - DUCK_GAIN) < 1e-12);
const warning2 = mixer.playKey('warning2', { bus: 'warning', volume: 0.1 });
warning.emit('complete'); mixer.update(1000); assert.equal(mixer.duckGain, DUCK_GAIN, 'overlapping warning keeps duck');
warning2.emit('complete'); mixer.update(250); mixer.update(250); assert.equal(mixer.duckGain, 1);
for (let i = 0; i < 3; i++) assert(mixer.playKey('impact', { category: 'impact', cooldownMs: 0, volume: 0.1 }));
assert.equal(mixer.playKey('impact', { category: 'impact', cooldownMs: 0 }), null, 'category cap is real overlapping voices');
const firstImpact = sounds.find(s => mixer.tracks.get(s)?.category === 'impact'); firstImpact.emit('complete');
assert(mixer.playKey('impact', { category: 'impact', cooldownMs: 0, volume: 0.1 }), 'released voice frees capacity');
assert.equal(mixer.playKey('missing'), null);
const at = mixer.elapsedMs; mixer.setPaused(true); mixer.update(2000);
assert.equal(mixer.elapsedMs, at); assert.equal(mixer.playKey('pause-blocked'), null);
assert([...mixer.tracks.values()].every(t => t.sound.isPaused)); mixer.setPaused(false);
assert([...mixer.tracks.values()].every(t => !t.sound.isPaused));
const left = spatialAudio({ x: 0, y: 900 }, scene.cameras.main), right = spatialAudio({ x: 3200, y: 900 }, scene.cameras.main);
assert.equal(left.pan, -1); assert.equal(right.pan, 1); assert.equal(left.gain, right.gain);
assert.equal(spatialAudio({ x: 1600, y: 900 }, scene.cameras.main).gain, 1);
const zoomed = { ...scene.cameras.main, zoom: 1.2 };
assert(spatialAudio({ x: 3200, y: 900 }, zoomed).gain < right.gain, 'distance follows current camera zoom');
mixer.fadeAndStop(env, 500); mixer.update(250); assert(Math.abs(mixer.tracks.get(env).baseVolume - 0.05) < 1e-12); mixer.update(250); assert(!mixer.tracks.has(env));
for (let i = 0; i < 12; i++) mixer.playKey(`loud-${i}`, { volume: 1, cooldownMs: 0 });
assert([...mixer.tracks.values()].reduce((n, t) => n + t.outputVolume, 0) <= 1.000000000001, 'sum gain headroom');
scene.events.emit('shutdown'); assert.equal(mixer.tracks.size, 0); assert.equal(mixer.cooldowns.size, 0); assert.equal(mixer.elapsedMs, 0);
assert(sounds.every(s => s.dead)); assert.equal(scene.events.listenerCount('update'), 0);
const fresh = new Mixer(scene); assert.equal(fresh.state.voices.length, 0); assert.equal(fresh.state.duckGain, 1); fresh.destroy();
console.log('PASS audio: independent buses, -6dB overlapping duck, voice cap, zoom/pan, pause, fades, headroom, restart cleanup');
