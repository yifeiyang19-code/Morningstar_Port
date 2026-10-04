import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/Systems/audio/SkillAudioAdapter.js', import.meta.url), 'utf8')
  .replace('./LicensedAudioCatalog.js', new URL('../src/Systems/audio/LicensedAudioCatalog.js', import.meta.url).href);
const { default: SkillAudioAdapter, ANCHOR_AUDIO_EVENTS, MAGNETIC_AUDIO_EVENTS } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const events = new EventEmitter();
const played = [], stopped = [];
const audio = {
  playKey(key, options) {
    const sound = new EventEmitter();
    sound.key = key;
    sound.options = options;
    played.push(sound);
    return sound;
  },
  stopSound(sound) { stopped.push(sound); sound.emit('destroy'); }
};
const encounter = {
  clock: 100, logs: [],
  pressure: { anchorSweep: { action: null }, magnetic: { action: null }, skills: { action: null } }
};
const scene = { events, audioSystem: audio, encounter, inspection: false };
const adapter = new SkillAudioAdapter(scene).start().start();
assert.equal(ANCHOR_AUDIO_EVENTS.length, 7, 'all seven anchor events');
for (const event of ANCHOR_AUDIO_EVENTS) assert.equal(events.listenerCount('anchor-' + event), 1);
for (const event of MAGNETIC_AUDIO_EVENTS) assert.equal(events.listenerCount('magnetic-' + event), 1);
assert.equal(events.listenerCount('scavenger-vfx'), 1, 'idempotent subscriptions');

// Event sounds take ownership only of the matched legacy cast.
encounter.pressure.anchorSweep.action = { id: 'anchor-1', kind: 'anchorSweep' };
events.emit('anchor-windup', { castId: 'anchor-1', x: 10, y: 20 });
events.emit('anchor-windup', { castId: 'anchor-1', x: 10, y: 20 });
assert.equal(played.length, 2, 'duplicate windup does not replay charge or warning loop');
assert.equal(played[0].key, 'destruction_charge_clean');
assert.equal(played[1].key, 'drone_locking_beep_loop_clean');
assert.equal(played[1].options.bus, 'warning', 'warning loop engages mixer ducking');
assert.equal(played[1].options.loop, true);
assert.deepEqual(played[1].options.position(), { x: 10, y: 20 }, 'world position delivered to mixer');
encounter.logs.push({ at: 100, kind: 'anchor-warning', castId: 'anchor-1' });
assert.equal(adapter.suppressDirect('destruction_charge_clean', { encounter }), true);
assert.equal(adapter.suppressDirect('player_hurt_clean', { encounter }), false, 'common hurt feedback preserved');
encounter.logs.push({ at: 100, kind: 'fracture-warning', castId: 'fracture-1' });
assert.equal(adapter.suppressDirect('destruction_charge_clean', { encounter }), false, 'unrelated same-tick reuse preserved');

// Anchor legacy release precedes its event: the same-tick authoritative log
// claims it; afterward only the event voice is played.
encounter.clock = 1700;
encounter.logs.push({ at: 1700, kind: 'anchor-fired', castId: 'anchor-1' });
assert.equal(adapter.suppressDirect('destruction_fire_clean', { encounter }), true);
events.emit('anchor-release', { castId: 'anchor-1' });
assert.ok(stopped.includes(played[1]), 'release stops the warning sustain');
assert.equal(played.filter(s => s.key === 'destruction_fire_clean').length, 1);
events.emit('anchor-guard-break', { castId: 'anchor-1', x: 15, y: 25 });
events.emit('anchor-guard-break', { castId: 'anchor-1', x: 15, y: 25 });
assert.equal(played.filter(s => s.key === 'anchor-gb-metal').length, 1, 'approved A4 metal break plays once');
events.emit('anchor-hit', { castId: 'anchor-1', x: 15, y: 25 });
events.emit('anchor-cargo-launch', { castId: 'anchor-1', x: 45, y: 50 });
events.emit('anchor-endpoint', { castId: 'anchor-1', x: 100, y: 25 });
events.emit('anchor-end', { castId: 'anchor-1', reason: 'complete' });
assert.equal(adapter.casts.size, 0);
encounter.pressure.anchorSweep.action = null;
assert.equal(adapter.suppressDirect('destruction_fire_clean', { encounter }), false, 'finished cast owns no future legacy cue');

// Scavenger uses the exact multiplexed VFX events; field updates remain
// silent and its live warning is cleaned at fall, cancel, and restart.
encounter.clock = 2000;
encounter.pressure.skills.action = { id: 'scavenger-1', kind: 'scavenger' };
events.emit('scavenger-vfx', { type: 'call', castId: 'scavenger-1', origin: { x: 30, y: 40 } });
assert.equal(adapter.suppressDirect('tumie_servo_warning_clean', { skill: 'scavenger', encounter }), true, 'VFX direct entry deduplicated');
events.emit('scavenger-vfx', { type: 'launch', castId: 'scavenger-1' });
events.emit('scavenger-vfx', { type: 'lock', castId: 'scavenger-1', x: 50, y: 60 });
const warning = played.at(-1);
assert.equal(warning.key, 'drone_locking_beep_loop_clean');
const beforeUpdate = played.length;
events.emit('scavenger-vfx', { type: 'search-update', castId: 'scavenger-1', x: 55, y: 65 });
events.emit('scavenger-vfx', { type: 'field-update', castId: 'scavenger-1', x: 60, y: 70 });
assert.equal(played.length, beforeUpdate, 'continuous VFX updates do not spawn audio voices');
assert.deepEqual(warning.options.position(), { x: 60, y: 70 });
encounter.clock = 3300;
events.emit('scavenger-vfx', { type: 'fall', castId: 'scavenger-1' });
assert.ok(stopped.includes(warning));
encounter.clock = 3750;
events.emit('scavenger-vfx', { type: 'impact', castId: 'scavenger-1' });
assert.equal(adapter.suppressDirect('destruction_fire_clean', { encounter }), true, 'impact direct cue claimed without timing the skill separately');
events.emit('scavenger-vfx', { type: 'field-start', castId: 'scavenger-1' });
events.emit('scavenger-vfx', { type: 'player-hurt', castId: 'scavenger-1' });
events.emit('scavenger-vfx', { type: 'player-dash', castId: 'scavenger-1' });
events.emit('scavenger-vfx', { type: 'field-end', castId: 'scavenger-1', reason: 'expired' });
encounter.pressure.skills.action = null;
assert.equal(adapter.casts.size, 0);

// Per-crate fire deduplication and late released-flight events do not leak
// a cast or silence another skill's shared fire cue.
encounter.clock = 10000;
encounter.pressure.magnetic.action = { id: 'magnetic-1' };
events.emit('magnetic-gather', { castId: 'magnetic-1', boss: { x: 100, y: 200 } });
events.emit('magnetic-lock', { castId: 'magnetic-1', crateId: 'box-1', x: 120, y: 220 });
events.emit('magnetic-fire', { castId: 'magnetic-1', crateId: 'box-1' });
events.emit('magnetic-fire', { castId: 'magnetic-1', crateId: 'box-1' });
events.emit('magnetic-fire', { castId: 'magnetic-1', crateId: 'box-2' });
assert.equal(played.filter(s => s.options.category === 'magnetic:destruction_fire_clean').length, 2);
events.emit('magnetic-end', { castId: 'magnetic-1', reason: 'complete' });
encounter.pressure.magnetic.action = null;
events.emit('magnetic-hit', { castId: 'magnetic-1', crateId: 'box-1' });
events.emit('magnetic-reflect', { castId: 'magnetic-1', crateId: 'box-2' });
events.emit('magnetic-reflect-hit', { castId: 'magnetic-1', crateId: 'box-2' });
assert.equal(adapter.casts.size, 0, 'late flights do not recreate audio cast state');

// Cancel, rewind, inspection, and shutdown clean every adapter-owned voice.
encounter.clock = 11000;
events.emit('scavenger-vfx', { type: 'call', castId: 'scavenger-2' });
events.emit('scavenger-vfx', { type: 'lock', castId: 'scavenger-2' });
events.emit('scavenger-vfx', { type: 'cancel', castId: 'scavenger-2', reason: 'outside-view' });
assert.equal(adapter.casts.size, 0);
events.emit('anchor-windup', { castId: 'anchor-2', x: 20, y: 30 });
events.emit('postupdate');
encounter.clock = 0;
events.emit('postupdate');
assert.equal(adapter.sounds.size, 0, 'clock rewind clears owned sounds');
assert.equal(adapter.casts.size, 0);
events.emit('anchor-windup', { castId: 'anchor-3', x: 20, y: 30 });
scene.inspection = true;
events.emit('postupdate');
assert.equal(adapter.sounds.size, 0, 'inspection clears owned sounds');
const duringInspection = played.length;
events.emit('anchor-windup', { castId: 'anchor-4' });
assert.equal(played.length, duringInspection);
scene.inspection = false;
events.emit('shutdown');
adapter.destroy();
assert.equal(events.listenerCount('postupdate'), 0);
for (const event of ANCHOR_AUDIO_EVENTS) assert.equal(events.listenerCount('anchor-' + event), 0);
assert.equal(adapter.destroyed, true);
assert.equal(adapter.sounds.size, 0);
assert.equal(adapter.casts.size, 0);
// The formal scene supplies both clocks. A world value of zero is authoritative,
// even when the encounter compatibility alias or Phaser clock has another value.
const worldEvents = new EventEmitter();
const worldEncounter = {
  clock: 9000, logs: [],
  pressure: { anchorSweep: { action: { id: 'world-anchor' } }, magnetic: { action: null }, skills: { action: null } }
};
const worldScene = {
  events: worldEvents, audioSystem: audio, encounter: worldEncounter, inspection: false,
  time: { now: 12000 },
  clocks: { worldNow: 0, worldDelta: 0, worldScale: 1, worldPaused: false, uiNow: 12000, uiDelta: 0 }
};
const worldAdapter = new SkillAudioAdapter(worldScene).start();
assert.equal(worldAdapter.clock, 0, 'zero world time takes priority over legacy and native clocks');
const worldStart = played.length;
worldEvents.emit('anchor-windup', { castId: 'world-anchor', x: 20, y: 30 });
const worldCast = worldAdapter.find('anchor', 'world-anchor');
assert.equal(worldCast.claims.get('destruction_charge_clean'), 0);
assert.equal(played.length, worldStart + 2);
for (const sound of played.slice(worldStart)) {
  assert.equal(sound.options.clockDomain, 'world', 'both skill warnings and SFX explicitly use world transport');
}
worldEncounter.logs.push({ at: 0, kind: 'anchor-warning', castId: 'world-anchor' });
assert.equal(worldAdapter.suppressDirect('destruction_charge_clean', { encounter: worldEncounter }), true,
  'same-tick suppression uses authoritative world time rather than stale encounter time');
worldEncounter.logs.push({ at: 0, kind: 'fracture-warning', castId: 'other-skill' });
assert.equal(worldAdapter.suppressDirect('destruction_charge_clean', { encounter: worldEncounter }), false,
  'same world tick still preserves another skill using the shared source');

// UI continues and can even restart independently while world time is frozen.
// This must preserve active ownership and never replay a repeated cast event.
worldScene.clocks.worldPaused = true;
worldScene.clocks.worldScale = 0;
worldScene.clocks.uiNow = 15000;
worldScene.time.now = 15000;
worldEncounter.clock = 15000;
worldEvents.emit('postupdate');
assert.equal(worldAdapter.lastClock, 0);
assert.equal(worldAdapter.find('anchor', 'world-anchor'), worldCast, 'world pause retains the cast');
worldEvents.emit('anchor-windup', { castId: 'world-anchor' });
assert.equal(played.length, worldStart + 2, 'paused duplicate does not spawn audio');
worldEncounter.logs.push({ at: 0, kind: 'anchor-warning', castId: 'world-anchor' });
assert.equal(worldAdapter.suppressDirect('destruction_charge_clean', { encounter: worldEncounter }), true,
  'paused cast retains exact legacy suppression as UI advances');
worldScene.clocks.uiNow = 20;
worldScene.time.now = 0;
worldEncounter.clock = 0;
worldEvents.emit('postupdate');
assert.equal(worldAdapter.find('anchor', 'world-anchor'), worldCast, 'UI or fallback rewind cannot clear a world cast');

// A slow world advances its claims only by world milliseconds. A legacy
// release cue that precedes the event remains owned at this world boundary.
worldScene.clocks.worldPaused = false;
worldScene.clocks.worldScale = 0.2;
worldScene.clocks.worldNow = 100;
worldScene.clocks.worldDelta = 10;
worldScene.clocks.uiNow = 520;
worldEncounter.clock = 5000;
worldEvents.emit('postupdate');
assert.equal(worldAdapter.lastClock, 100);
worldEncounter.logs.push({ at: 100, kind: 'anchor-fired', castId: 'world-anchor' });
assert.equal(worldAdapter.suppressDirect('destruction_fire_clean', { encounter: worldEncounter }), true);
const beforeWorldRelease = played.length;
worldEvents.emit('anchor-release', { castId: 'world-anchor' });
worldEvents.emit('anchor-release', { castId: 'world-anchor' });
assert.equal(played.length, beforeWorldRelease + 1, 'slow-time release plays once');
assert.equal(worldCast.claims.get('destruction_fire_clean'), 100, 'slow-time claim records world time');
assert.equal(played.at(-1).options.clockDomain, 'world');
worldEvents.emit('anchor-guard-break', { castId: 'world-anchor' });
assert.equal(worldCast.guardBreakSound.options.clockDomain, 'world', 'approved guard-break voice follows world time');

// Cancellation is authoritative even during pause and immediately releases
// both live loops and short tails; subsequent legacy playback is not muted.
worldScene.clocks.worldPaused = true;
worldScene.clocks.worldScale = 0;
worldEvents.emit('anchor-end', { castId: 'world-anchor', reason: 'cancelled' });
assert.equal(worldAdapter.casts.size, 0);
assert.equal(worldAdapter.sounds.size, 0, 'paused cancellation releases all adapter voices');
assert.equal(worldAdapter.suppressDirect('destruction_fire_clean', { encounter: worldEncounter }), false);
worldScene.clocks.worldPaused = false;
worldScene.clocks.worldScale = 1;
worldEncounter.pressure.anchorSweep.action = { id: 'world-restart' };
worldEvents.emit('anchor-windup', { castId: 'world-restart' });
worldEvents.emit('postupdate');
worldScene.clocks.worldNow = 0;
worldScene.clocks.uiNow = 9000;
worldScene.time.now = 9000;
worldEncounter.clock = 9000;
worldEvents.emit('postupdate');
assert.equal(worldAdapter.casts.size, 0, 'world rewind cleans casts although UI and legacy clocks continue');
assert.equal(worldAdapter.sounds.size, 0, 'world rewind stops all adapter voices');
worldEvents.emit('shutdown');
assert.equal(worldEvents.listenerCount('postupdate'), 0);
assert.equal(worldAdapter.destroyed, true);

// The adapter remains usable in old scenes before FullPortTime is installed.
const fallbackScene = { events: new EventEmitter(), audioSystem: audio, time: { now: 77 } };
const fallbackAdapter = new SkillAudioAdapter(fallbackScene);
assert.equal(fallbackAdapter.clock, 77, 'native time is only a fallback with neither world nor encounter clocks');
fallbackScene.encounter = { clock: 0 };
assert.equal(fallbackAdapter.clock, 0, 'zero legacy encounter time is also valid');
fallbackAdapter.destroy();

console.log('PASS skill audio adapter: event ownership, seven anchor events, scavenger and magnetic, exact legacy suppression, explicit world domain, world/UI clock separation, pause/cancel, restart and shutdown.');

