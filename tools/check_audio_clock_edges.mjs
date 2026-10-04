import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { pathToFileURL } from 'node:url';
import Mixer from '../src/Systems/audio/UnifiedAudioSystem.js';

class Voice extends EventEmitter {
  constructor(config) { super(); Object.assign(this, config); this.seek = 0; }
  play() { this.isPlaying = true; return true; }
  setRate(rate) { this.rate = rate; }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.isPlaying = false; }
  destroy() { this.emit('destroy'); }
}
const scene = { events: new EventEmitter(), cache: { audio: { exists: () => true } },
  sound: { add: (_key, config) => new Voice(config) },
  clocks: { worldScale: .2, worldPaused: false, uiDelta: 100, worldDelta: 10 } };
const mixer = new Mixer(scene);
const combat = mixer.playKey('combat', { loop: true, rate: 1.25 });
const music = mixer.playKey('music', { bus: 'music', loop: true });
const panel = mixer.playKey('ui', { bus: 'ui', loop: true });
assert.equal(combat.rate, .125, 'new world voices follow actual capped simulation progress');
assert.equal(music.rate, 1); assert.equal(panel.rate, 1);
for (let i = 0; i < 10; i++) scene.events.emit('update', 0, 100);
assert.equal(mixer.worldElapsedMs, 100); assert.equal(mixer.elapsedMs, 1000);
assert.equal(mixer.state.worldRateScale, .1);
scene.clocks.worldScale = .05;
scene.events.emit('update', 0, 100);
assert.equal(combat.rate, .0625, 'an immediately lowered scale wins over the previous frame ratio');
Object.assign(scene.clocks, { worldScale: .2, uiDelta: 0, worldDelta: 0 });
scene.events.emit('update', 0, 0); assert.equal(combat.rate, .25, 'zero-delta frames use the configured scale');

scene.overviewOpen = true; scene.events.emit('update', 0, 100);
assert(mixer.paused && combat.isPaused && music.isPaused);
mixer.setPaused(true);
scene.overviewOpen = false; scene.events.emit('update', 0, 100);
assert(mixer.paused && music.isPaused, 'closing an automatic pause preserves a manual pause');
mixer.setPaused(false); assert(!mixer.paused && music.isPlaying);
scene.exporting = true; scene.events.emit('update', 0, 100);
mixer.setPaused(false); assert(mixer.paused, 'manual resume cannot release an active export pause');
scene.exporting = false; scene.events.emit('update', 0, 0);
assert(!mixer.paused && combat.isPlaying);
scene.clocks.worldPaused = true;
scene.events.emit('update', 0, 0);
assert(combat.isPaused && music.isPlaying && panel.isPlaying);
scene.overviewOpen = true; scene.events.emit('update', 0, 0);
scene.overviewOpen = false; scene.events.emit('update', 0, 0);
assert(combat.isPaused && music.isPlaying, 'closing M preserves the separate world freeze');
scene.clocks.worldPaused = false; scene.events.emit('update', 0, 0);
assert(combat.isPlaying && combat.rate === .25);
mixer.destroy();

// Optional integration with boss-core's real central clock, never a local copy.
if (process.env.AUDIO_CLOCK_SOURCE) {
  const { default: FullPortTime } = await import(pathToFileURL(process.env.AUDIO_CLOCK_SOURCE));
  const events = new EventEmitter();
  // Phaser's emitter accepts removing an unset install=false callback.
  events.off = function(event, listener) { return typeof listener === 'function'
    ? EventEmitter.prototype.off.call(this, event, listener) : this.removeAllListeners(event); };
  const clockScene = { events, cache: scene.cache, sound: scene.sound };
  const clock = new FullPortTime(clockScene, { install: false });
  const integrated = new Mixer(clockScene);
  clock.setBulletTime(true);
  const worldVoice = integrated.playKey('world', { loop: true });
  const song = integrated.playKey('music', { bus: 'music', loop: true });
  let worldPositionMs = 0, musicPositionMs = 0;
  for (let i = 0; i < 10; i++) {
    clock.advance(i * 100, 100);
    clockScene.events.emit('update', i * 100, 100);
    worldPositionMs += worldVoice.rate * 100;
    musicPositionMs += song.rate * 100;
  }
  assert.equal(clock.worldNow, 100); assert.equal(integrated.worldElapsedMs, 100);
  assert.equal(worldPositionMs, clock.worldNow); assert.equal(musicPositionMs, 1000);
  integrated.destroy(); clock.destroy();
  console.log('PASS actual FullPortTime capped-frame integration');
}
console.log('PASS audio clock edges: capped world frames, immediate scale changes, independent automatic/manual pauses, export and world freeze composition');
