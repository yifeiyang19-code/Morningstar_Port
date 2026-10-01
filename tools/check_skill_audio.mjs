import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/Systems/audio/SkillAudioAdapter.js', import.meta.url), 'utf8');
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
console.log('PASS skill audio adapter: event ownership, seven anchor events, scavenger and magnetic, exact legacy suppression, cast warning cleanup, restart and shutdown.');

