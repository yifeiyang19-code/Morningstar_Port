import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import Mixer, { DUCK_GAIN } from '../src/Systems/audio/UnifiedAudioSystem.js';
import ConsoleAudioAdapter, { CONSOLE_AUDIO_GAPS } from '../src/Systems/audio/ConsoleAudioAdapter.js';
import { LICENSED_AUDIO } from '../src/Systems/audio/LicensedAudioCatalog.js';

class Voice extends EventEmitter {
  constructor(key, config) { super(); this.key = key; Object.assign(this, config); this.seek = 0; }
  play() { this.isPlaying = true; this.isPaused = false; return true; }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.isPlaying = false; }
  destroy() { this.dead = true; this.emit('destroy'); }
  advance(ms) { if (this.isPlaying) this.seek += ms / 1000 * this.rate * 2 ** (this.detune / 1200); }
}

function fixture(keys = LICENSED_AUDIO.map(row => row.key), options = {}) {
  const sounds = [], cache = new Set(keys), scene = {
    events: new EventEmitter(), consoleRules: { consoleId: 'actual-console', destroyed: false },
    encounter: { result: null }, cache: { audio: { exists: key => cache.has(key) } },
    sound: { add: (key, config) => { const voice = new Voice(key, config); sounds.push(voice); return voice; } },
    clocks: { worldNow: 900000, uiNow: 1800000, worldDelta: 0, uiDelta: 0, worldScale: 0.2, worldPaused: false }
  };
  const mixer = scene.audioSystem = new Mixer(scene, { maxVoices: 100 });
  const adapter = new ConsoleAudioAdapter(scene, options);
  const payload = data => ({ consoleId: scene.consoleRules.consoleId, source: 'core', previewData: false,
    worldMs: scene.clocks.worldNow, uiMs: scene.clocks.uiNow, ...data });
  const emit = (name, data) => { const p = payload(data); scene.events.emit(name, p); return p; };
  const frame = (ms, scale = scene.clocks.worldScale, paused = scene.clocks.worldPaused) => {
    const c = scene.clocks;
    Object.assign(c, { uiDelta: ms, worldDelta: paused ? 0 : Math.min(ms, 50) * scale, worldScale: scale, worldPaused: paused });
    c.uiNow += ms; c.worldNow += c.worldDelta;
    scene.events.emit('update', c.uiNow, ms);
    for (const voice of sounds) voice.advance(ms);
  };
  const step = (ms, scale = scene.clocks.worldScale, paused = scene.clocks.worldPaused) => {
    if (!ms) return frame(0, scale, paused);
    while (ms > 0) { const part = Math.min(ms, 50); frame(part, scale, paused); ms -= part; }
  };
  return { scene, mixer, adapter, sounds, cache, payload, emit, frame, step };
}
const closeFixture = f => { f.adapter.destroy(); f.mixer.destroy(); };
const lock = (commandId = 'command-1') => ({ commandId, target: { x: 200, y: 300 }, radius: 300, warningMs: 1500 });
const lastTrack = f => [...f.mixer.tracks.values()].at(-1);

// Actual shared mixer: UI is unscaled, warnings inherit world speed and duck.
const f = fixture();
f.emit('console-open', { reason: 'manual' });
const ui = lastTrack(f);
assert.equal(ui.key, 'cc0_ui_confirm'); assert.equal(ui.clockDomain, 'ui'); assert.equal(ui.bus, 'ui');
f.emit('console-orbital-lock', lock());
const warning = lastTrack(f);
assert.equal(warning.key, 'cc0_warning_loop'); assert.equal(warning.clockDomain, 'world');
assert.equal(warning.bus, 'warning'); assert.equal(warning.sound.rate, 0.2); assert.equal(f.mixer.duckGain, DUCK_GAIN);
f.step(5000);
assert.equal(f.mixer.elapsedMs, 5000); assert.equal(f.mixer.worldElapsedMs, 1000);
assert(Math.abs(ui.sound.seek - 5) < 1e-10); assert(Math.abs(warning.sound.seek - 1) < 1e-10);
assert(f.adapter.orbitalLoops.has('command-1'), 'absolute core time must not be mixed with relative mixer time');
f.step(5000);
assert(f.adapter.orbitalLoops.has('command-1'), 'warningMs does not fabricate an end without the core event');
f.emit('console-close', { reason: 'manual' });
assert(f.adapter.orbitalLoops.has('command-1'), 'closing the panel preserves actual world effects');
f.emit('console-orbital-end', { commandId: 'command-1', reason: 'complete' });
assert(warning.sound.dead); assert.equal(f.adapter.orbitalLoops.size, 0);

// Frozen world leaves panel feedback running; global pause still holds all buses.
f.step(0, 0, true);
f.emit('console-key-reject', { key: null, reason: 'offline' });
const reject = lastTrack(f); assert.equal(reject.key, 'cc0_ui_error'); assert.equal(reject.clockDomain, 'ui');
f.emit('console-orbital-lock', lock('frozen'));
const frozen = lastTrack(f); assert(frozen.sound.isPaused);
f.step(500, 0, true); assert.equal(frozen.sound.seek, 0); assert(Math.abs(reject.sound.seek - 0.5) < 1e-10);
f.mixer.setPaused(true); const seek = reject.sound.seek;
f.step(500, 0, true); assert.equal(reject.sound.seek, seek); assert(reject.sound.isPaused);
f.scene.overviewOpen = true; f.step(50); f.mixer.setPaused(false);
assert(f.mixer.paused, 'M pause is retained after releasing manual pause');
f.mixer.setPaused(true); f.scene.overviewOpen = false; f.step(50);
assert(f.mixer.paused, 'manual pause is retained after closing M');
f.mixer.setPaused(false); assert(reject.sound.isPlaying); assert(frozen.sound.isPaused);
f.step(50, 0.2, false); assert(frozen.sound.isPlaying); assert.equal(frozen.sound.rate, 0.2);
f.frame(100); assert.equal(frozen.sound.rate, 0.1, 'long-frame cap also applies to adapter warning playback');
f.emit('console-orbital-end', { commandId: 'frozen', reason: 'cancel' }); assert(frozen.sound.dead);

// Pending cancellation is UI feedback only: it cannot cancel an already fired
// orbital warning or alter the world's time domain.
const pendingCancel = fixture();
pendingCancel.emit('console-orbital-lock', lock('already-fired'));
const firedWarning = lastTrack(pendingCancel).sound;
const cancelPayload = pendingCancel.emit('console-key-cancel', { key: 6, mode: 'hold', reason: 'pan' });
const cancelCue = lastTrack(pendingCancel);
assert.equal(cancelCue.key, 'cc0_ui_confirm'); assert.equal(cancelCue.baseVolume, 0.16);
assert.equal(cancelCue.clockDomain, 'ui'); assert.equal(cancelCue.sound.rate, 1);
assert(!firedWarning.dead && pendingCancel.adapter.orbitalLoops.has('already-fired'));
const cancelCount = pendingCancel.sounds.length;
pendingCancel.scene.events.emit('console-key-cancel', { ...cancelPayload });
pendingCancel.emit('console-key-cancel', { key: 6, mode: 'hold', reason: '' });
pendingCancel.emit('console-key-cancel', { key: 'unknown', mode: 'hold', reason: 'pan' });
pendingCancel.scene.events.emit('console-key-cancel', { ...cancelPayload, previewData: true, uiMs: cancelPayload.uiMs + 1 });
assert.equal(pendingCancel.sounds.length, cancelCount);
pendingCancel.step(500, 0, true);
assert(Math.abs(cancelCue.sound.seek - 0.5) < 1e-10);
assert.equal(firedWarning.seek, 0); assert(firedWarning.isPaused);
closeFixture(pendingCancel);

// Copies of an event never duplicate sound; late lock replay cannot resurrect it.
const begin = f.emit('console-key-begin', { key: 6, mode: 'tap' }), count = f.sounds.length;
f.scene.events.emit('console-key-begin', { ...begin }); assert.equal(f.sounds.length, count);
f.emit('console-orbital-lock', lock('cancelled')); const cancelled = lastTrack(f).sound;
f.step(50); f.emit('console-orbital-lock', lock('cancelled')); assert.equal(f.adapter.orbitalLoops.size, 1);
f.emit('console-orbital-end', { commandId: 'other-command', reason: 'cancel' }); assert(!cancelled.dead);
f.emit('console-orbital-end', { commandId: 'cancelled', reason: 'cancel' }); assert(cancelled.dead);
const endedCount = f.sounds.length;
f.step(50); f.emit('console-orbital-lock', lock('cancelled')); assert.equal(f.sounds.length, endedCount);

// Every completed key produces UI confirmation, never a second device body sound.
for (const key of [1, 2, 3, 4, 5, 6, 'orbital', 'platform']) {
  f.step(50); const before = f.sounds.length;
  f.emit('console-key-fire', { key, cost: 10, params: {} });
  assert.equal(f.sounds.length, before + 1);
  const track = lastTrack(f); assert.equal(track.key, 'cc0_ui_confirm'); assert.equal(track.bus, 'ui');
  assert.equal(track.clockDomain, 'ui'); assert.equal(track.sound.rate, 1);
  f.mixer.stopSound(track.sound);
}
const silentCount = f.sounds.length;
for (const name of ['console-orbital-strike', 'console-orbital-hit', 'console-heat-start', 'console-platform-create',
  'console-portal-open', 'decoy-start', 'console-key-progress', 'console-power']) f.emit(name, { key: 4 });
assert.equal(f.sounds.length, silentCount, 'dedicated world gaps and continuously changing UI fields stay silent');
assert(Object.keys(CONSOLE_AUDIO_GAPS).includes('emp'));

// Strike ends the same actual lock; unrelated strikes cannot stop another one.
f.emit('console-orbital-lock', lock('strike-command')); const striking = lastTrack(f).sound;
f.emit('console-orbital-strike', { ...lock('different-command'), hitBoss: false }); assert(!striking.dead);
f.emit('console-orbital-strike', { ...lock('strike-command'), hitBoss: true }); assert(striking.dead);
f.emit('console-orbital-end', { commandId: 'strike-command', reason: 'complete' });
assert.equal(f.adapter.orbitalLoops.size, 0);

// Default orbital bodies follow only their actual world events. A UI command
// cannot duplicate the beam, a miss cannot fabricate a hit, and copies dedupe.
const body = fixture();
body.emit('console-orbital-lock', lock('body'));
const bodyWarning = lastTrack(body).sound;
body.emit('console-key-fire', { key: 'orbital', cost: 40, params: lock('body') });
assert.equal(body.sounds.filter(sound => sound.key === 'cc0_energy_launch').length, 0);
const bodyStrike = body.emit('console-orbital-strike', { ...lock('body'), hitBoss: false });
const beam = lastTrack(body);
assert(bodyWarning.dead); assert.equal(beam.key, 'cc0_energy_launch');
assert.equal(beam.bus, 'sfx'); assert.equal(beam.clockDomain, 'world');
assert.equal(beam.baseVolume, 0.46); assert.equal(beam.sound.rate, 0.2);
assert.equal(body.sounds.filter(sound => sound.key === 'cc0_structure_metal').length, 0);
body.scene.events.emit('console-orbital-strike', { ...bodyStrike });
assert.equal(body.sounds.filter(sound => sound.key === 'cc0_energy_launch').length, 1);
const bodyHit = body.emit('console-orbital-hit', { commandId: 'body', x: 201, y: 301, removedEnergy: 1 });
const metal = lastTrack(body);
assert.equal(metal.key, 'cc0_structure_metal'); assert.equal(metal.clockDomain, 'world');
assert.equal(metal.baseVolume, 0.30); assert.equal(metal.sound.rate, 0.2);
body.scene.events.emit('console-orbital-hit', { ...bodyHit });
assert.equal(body.sounds.filter(sound => sound.key === 'cc0_structure_metal').length, 1);
body.step(500); assert(Math.abs(beam.sound.seek - 0.1) < 1e-10);
body.step(500, 0, true);
assert(Math.abs(beam.sound.seek - 0.1) < 1e-10); assert(beam.sound.isPaused); assert(metal.sound.isPaused);
body.emit('console-close', { reason: 'manual' });
assert(!beam.sound.dead && !metal.sound.dead, 'closing panel does not clear emitted world bodies');
closeFixture(body);
const silentBodies = fixture(undefined, { cues: { 'console-orbital-strike': null, 'console-orbital-hit': null } });
silentBodies.emit('console-orbital-strike', { ...lock('silent'), hitBoss: true });
silentBodies.emit('console-orbital-hit', { commandId: 'silent', x: 200, y: 300, removedEnergy: 1 });
assert.equal(silentBodies.sounds.length, 0, 'explicit null opts out without a borrowed fallback');
closeFixture(silentBodies);

// Only current core identity with explicit non-preview metadata is accepted.
const invalidCount = f.sounds.length;
for (const overrides of [{ source: 'preview' }, { source: undefined }, { previewData: true }, { previewData: undefined },
  { consoleId: 'other-console' }, { worldMs: NaN }, { uiMs: undefined }]) {
  f.scene.events.emit('console-key-reject', f.payload({ key: null, reason: 'busy', ...overrides }));
  f.scene.events.emit('console-orbital-lock', f.payload({ ...lock('fake'), ...overrides }));
}
assert.equal(f.sounds.length, invalidCount);
f.emit('console-orbital-lock', lock('old-console-loop')); const old = lastTrack(f).sound;
f.scene.events.emit('console-orbital-end', f.payload({ commandId: 'old-console-loop', reason: 'cancel', previewData: true }));
assert(!old.dead, 'preview cancellation cannot stop the real warning');
f.scene.events.emit('console-orbital-end', f.payload({ commandId: 'old-console-loop', reason: 'cancel', source: 'preview' }));
assert(!old.dead, 'non-core cancellation cannot stop the real warning');
f.scene.consoleRules.consoleId = 'new-console'; f.step(0); assert(old.dead);
const oldCount = f.sounds.length;
f.scene.events.emit('console-open', f.payload({ reason: 'manual', consoleId: 'actual-console' }));
assert.equal(f.sounds.length, oldCount);
f.emit('console-open', { reason: 'manual' }); assert.equal(f.sounds.length, oldCount + 1);
f.emit('console-orbital-lock', lock('cancelled')); assert(f.adapter.orbitalLoops.has('cancelled'), 'new identity gets a fresh command namespace');
f.scene.encounter.result = 'victory';
f.emit('console-orbital-end', { commandId: 'cancelled', reason: 'encounter' });
assert.equal(f.adapter.owned.size, 0, 'real retirement cleans immediately even before the next update');
f.step(0); assert.equal(f.adapter.orbitalLoops.size, 0);
const victoryCount = f.sounds.length; f.emit('console-open', { reason: 'manual' }); assert.equal(f.sounds.length, victoryCount);
closeFixture(f);

// Missing cache and missing real rules must skip cleanly, with no fallback asset.
const missing = fixture([]);
missing.emit('console-open', { reason: 'manual' }); missing.emit('console-key-reject', { key: null, reason: 'power' });
missing.emit('console-orbital-lock', lock()); assert.equal(missing.sounds.length, 0); assert.equal(missing.adapter.owned.size, 0);
missing.scene.consoleRules = null; missing.cache.add('cc0_ui_confirm');
missing.scene.events.emit('console-open', { consoleId: 'actual-console', source: 'core', previewData: false,
  worldMs: 1, uiMs: 1, reason: 'manual' }); assert.equal(missing.sounds.length, 0);
closeFixture(missing);

// Optional mappings still require catalogued CC0 and cache; clock domains cannot be overridden.
const mapped = fixture(undefined, { cues: {
  'console-open': { key: 'cc0_warning_lock', bus: 'warning', clockDomain: 'world', rate: 1.2, detune: -50 },
  'console-orbital-strike': { key: 'cc0_parry_metal', bus: 'ui', clockDomain: 'ui', rate: 1.25, detune: 100 },
  'console-region': null,
  'console-key-fire': { key: 'boss_phase_overload_clean' },
  'console-key-reject': { key: 'unregistered-audio' }
} });
mapped.cache.add('boss_phase_overload_clean'); mapped.cache.add('unregistered-audio');
mapped.emit('console-open', { reason: 'manual' });
const mappedUi = lastTrack(mapped); assert.equal(mappedUi.bus, 'ui'); assert.equal(mappedUi.clockDomain, 'ui');
assert.equal(mappedUi.sound.rate, 1.2); assert.equal(mappedUi.sound.detune, -50);
mapped.emit('console-orbital-lock', lock('mapped')); const mappedLock = lastTrack(mapped).sound;
mapped.emit('console-orbital-strike', { ...lock('mapped'), hitBoss: true });
const mappedWorld = lastTrack(mapped); assert(mappedLock.dead); assert.equal(mappedWorld.key, 'cc0_parry_metal');
assert.equal(mappedWorld.bus, 'sfx'); assert.equal(mappedWorld.clockDomain, 'world');
assert.equal(mappedWorld.sound.rate, 0.25); assert.equal(mappedWorld.sound.detune, 100);
const mappedCount = mapped.sounds.length;
mapped.emit('console-region', { from: 'west', to: 'cargo' });
mapped.emit('console-key-fire', { key: 2, cost: 70, params: {} });
mapped.emit('console-key-reject', { key: null, reason: 'offline' });
assert.equal(mapped.sounds.length, mappedCount, 'disabled/uncatalogued unknown-licence overrides must stay silent');
mapped.cache.delete('cc0_parry_metal');
mapped.emit('console-orbital-strike', { ...lock('missing-mapped'), hitBoss: false });
assert.equal(mapped.sounds.length, mappedCount, 'catalogued but uncached mappings skip cleanly');
closeFixture(mapped);

// A fired warning must retire when the real combat panel returns to inspection.
// Closing the console preserves the active world effect, inspection does not.
const inspection = fixture();
const inspectionExternal = inspection.mixer.playKey('cc0_warning_lock', { bus: 'sfx', loop: true });
inspection.emit('console-orbital-lock', lock('inspection-live'));
const inspectionWarning = lastTrack(inspection).sound;
inspection.emit('console-close', { reason: 'manual' });
assert(!inspectionWarning.dead, 'closing the panel preserves the fired warning');
inspection.scene.inspection = true; inspection.step(50);
assert(inspectionWarning.dead, 'returning to inspection must retire the orbital warning');
assert.equal(inspection.adapter.orbitalLoops.size, 0);
assert(!inspectionExternal.dead, 'inspection cleanup must preserve other mixer owners');
const inspectionCount = inspection.sounds.length;
inspection.emit('console-orbital-lock', lock('inspection-late'));
inspection.emit('console-orbital-strike', { ...lock('inspection-late'), hitBoss: false });
assert.equal(inspection.sounds.length, inspectionCount, 'inspection cannot start world console audio');
inspection.emit('console-key-reject', { key: 1, reason: 'busy' });
const inspectionUi = lastTrack(inspection).sound; inspection.step(50);
assert(!inspectionUi.dead, 'actual console UI feedback remains available in inspection');
inspection.scene.inspection = false; inspection.step(50);
const resumedCount = inspection.sounds.length;
inspection.emit('console-orbital-lock', lock('inspection-live'));
assert.equal(inspection.sounds.length, resumedCount, 'retired warning replay must not resurrect');
inspection.emit('console-orbital-lock', lock('new-battle-command'));
assert(inspection.adapter.orbitalLoops.has('new-battle-command'));
closeFixture(inspection);

// Explicit stop/shutdown/retry destroy only this adapter's voices and listeners.
const cleanup = fixture();
const external = cleanup.mixer.playKey('cc0_warning_lock', { bus: 'sfx', loop: true, rate: 1.25, detune: -100 });
cleanup.emit('console-open', { reason: 'manual' }); cleanup.emit('console-orbital-lock', lock());
cleanup.adapter.stop(); assert(!external.dead); assert.equal(cleanup.adapter.owned.size, 0); assert(!cleanup.mixer.destroyed);
cleanup.step(50); cleanup.emit('console-orbital-lock', lock('shutdown')); const shutdownVoice = lastTrack(cleanup).sound;
cleanup.adapter.destroy(); cleanup.adapter.destroy(); assert(shutdownVoice.dead); assert(!external.dead);
assert.equal(cleanup.scene.events.listenerCount('console-open'), 0);
assert.equal(cleanup.scene.events.listenerCount('console-orbital-lock'), 0);
assert.equal(cleanup.scene.events.listenerCount('update'), 1, 'shared mixer listener remains installed');
assert.equal(cleanup.scene.events.listenerCount('shutdown'), 1, 'shared mixer shutdown handler remains installed');
const afterDestroy = cleanup.sounds.length; cleanup.emit('console-open', { reason: 'manual' }); assert.equal(cleanup.sounds.length, afterDestroy);
const next = new ConsoleAudioAdapter(cleanup.scene);
cleanup.emit('console-open', { reason: 'manual' }); assert.equal(cleanup.sounds.length, afterDestroy + 1);
next.destroy(); cleanup.mixer.destroy();
const shutdown = fixture(); shutdown.emit('console-orbital-lock', lock()); shutdown.scene.events.emit('shutdown');
assert(shutdown.adapter.destroyed); assert.equal(shutdown.adapter.owned.size, 0);
assert.equal(shutdown.scene.events.listenerCount('console-orbital-end'), 0);
assert.equal(shutdown.scene.events.listenerCount('update'), 0);
console.log('PASS console audio: strict core/current identity, UI/world clocks and pauses, actual orbital end/cancel, dedup, gaps, cache skip, own-only cleanup and retry/shutdown.');
