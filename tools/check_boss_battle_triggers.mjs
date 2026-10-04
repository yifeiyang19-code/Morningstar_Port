import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {BATTLE_TEXT_CATALOG, EXCLUDED_STORY_LINE_IDS} from '../src/Systems/boss-ai/BattleTextCatalog.js';
import {BattleTextTriggers, installBattleTextTriggers} from '../src/Systems/boss-ai/BattleTextTriggers.js';

let checks = 0;
function check(name, run) { run(); checks++; console.log('PASS ' + name); }
function fixture({inspection = false} = {}) {
  let phase = 'I';
  const state = {inspection, result: null, hp: 2000, maxHp: 2000, energy: {phase: 'primary', remaining: 1, max: 1, canAttack: true}};
  const rows = [];
  const trigger = new BattleTextTriggers({readState: () => state, getPhase: () => phase, emit: (type, data) => rows.push({type, ...data})});
  return {state, rows, trigger, phase(value) { phase = value; trigger.update(); }, ids() { return rows.flatMap(row => row.ids ?? [row.id]); }};
}
const count = (f, id) => f.ids().filter(item => item === id).length;

check('inspection does not create battle, phase, hit or facility subtitles', () => {
  const f = fixture({inspection: true});
  f.trigger.update();
  f.phase('II');
  f.state.hp = 100;
  f.state.energy.remaining = .05;
  f.trigger.observe({kind: 'environment-energy-hit'});
  f.trigger.observe({kind: 'player-hit', hp: 100, amount: 1900});
  f.trigger.shaftBurn({castId: 's1', state: 'start', durationMs: 4000});
  assert.equal(f.rows.length, 0);
  f.state.inspection = false;
  f.trigger.update();
  assert.deepEqual(f.ids(), ['B-P1-1']);
  f.state.inspection = true;
  f.trigger.update();
  f.state.inspection = false;
  f.trigger.update();
  assert.equal(count(f, 'B-P1-1'), 1);
});
check('battle entry requires the actual active encounter, not a loading or finished state', () => {
  const f = fixture();
  f.state.energy.canAttack = false;
  f.trigger.update();
  assert.equal(f.rows.length, 0);
  f.state.energy.canAttack = true;
  f.trigger.update();
  assert.equal(count(f, 'B-P1-1'), 1);
  f.trigger.update();
  assert.equal(count(f, 'B-P1-1'), 1);
});
check('phase I→II→III and actual berserk transition each trigger once', () => {
  const f = fixture();
  f.trigger.update();
  f.phase('II');
  f.phase('II');
  f.phase('III');
  f.state.energy.phase = 'transition';
  f.state.energy.canAttack = false;
  f.phase(null);
  f.state.energy.phase = 'berserk';
  f.state.energy.canAttack = true;
  f.phase('berserk');
  f.trigger.observe({kind: 'energy-phase', to: 'berserk'});
  assert.equal(count(f, 'B-P2-1'), 1);
  assert.equal(count(f, 'A-P-1'), 1);
  assert.equal(count(f, 'B-P3-1'), 1);
  assert.equal(count(f, 'B-P4-1'), 1);
  assert.equal(count(f, 'B-P4-2'), 1);
  assert.equal(count(f, 'A-P-2'), 1);
  assert.equal(f.rows.filter(row => row.reason === 'berserk' && row.type === 'boss-line').length, 1);
  f.phase('II');
  f.phase('berserk');
  assert.equal(count(f, 'A-P-2'), 1);
});
check('player-hit health reminder triggers only on a valid 25 percent boundary', () => {
  const f = fixture();
  f.trigger.update();
  f.trigger.observe({kind: 'player-hit', hp: NaN, amount: 10});
  f.trigger.observe({kind: 'player-hit', hp: 400, amount: 0});
  assert.equal(count(f, 'A-T-3'), 0);
  f.state.hp = 500;
  f.trigger.observe({kind: 'player-hit', hp: 500, amount: 1500});
  f.trigger.observe({kind: 'player-hit', hp: 400, amount: 100});
  assert.equal(count(f, 'A-T-3'), 1);
  f.state.hp = 600;
  f.trigger.update();
  f.state.hp = 400;
  f.trigger.observe({kind: 'player-hit', hp: 400, amount: 200});
  assert.equal(count(f, 'A-T-3'), 2);
});
check('primary energy reminder is an actual 10 percent edge, not repeated berserk zero', () => {
  const f = fixture();
  f.trigger.update();
  f.state.energy.remaining = .10;
  f.trigger.update();
  f.state.energy.remaining = .05;
  f.trigger.update();
  assert.equal(count(f, 'B-L-3'), 1);
  assert.equal(count(f, 'A-P-4'), 1);
  f.state.energy.phase = 'berserk';
  f.state.energy.remaining = 0;
  f.phase('berserk');
  assert.equal(count(f, 'A-P-4'), 1);
});
check('invalid fractions and absent max values do not invent thresholds', () => {
  const f = fixture();
  f.state.maxHp = undefined;
  f.state.energy.max = 0;
  f.trigger.update();
  f.state.hp = -2;
  f.state.energy.remaining = NaN;
  assert.equal(f.trigger.observe({kind: 'player-hit', hp: 10, amount: 100}), false);
  f.trigger.update();
  assert.equal(count(f, 'A-T-3'), 0);
  assert.equal(count(f, 'A-P-4'), 0);
});
check('actual environment and positive turret hits preserve real turret numbers', () => {
  const f = fixture();
  f.trigger.update();
  f.trigger.observe({kind: 'environment-energy-hit', source: 'cargo'});
  assert.equal(count(f, 'B-E-1'), 1);
  assert.equal(f.trigger.observe({kind: 'turret-energy-hit', removed: 0}), false);
  assert.equal(f.trigger.observe({kind: 'turret-energy-hit', removed: -1, n: 9}), false);
  f.trigger.observe({kind: 'turret-energy-hit', removed: .0003});
  assert.equal(count(f, 'B-E-1'), 2);
  f.trigger.observe({kind: 'turret-energy-hit', removed: .0003, params: {n: 2}});
  const turretLine = f.rows.find(row => row.id === 'B-E-3');
  assert.deepEqual(turretLine.params, {n: 2});
});
check('shaft burn uses real start/end events and does not read attack warnings as burns', () => {
  const f = fixture();
  f.trigger.update();
  f.trigger.observe({kind: 'shaft-jet-warning', castId: 's1'});
  f.trigger.observe({kind: 'shaft-jet-fired', castId: 's1'});
  assert.equal(count(f, 'A-T-2'), 0);
  assert.equal(f.trigger.shaftBurn({state: 'start', durationMs: 4000}), false);
  assert.equal(f.trigger.shaftBurn({castId: 's1', state: 'start', durationMs: 0}), false);
  f.trigger.shaftBurn({castId: 's1', state: 'start', durationMs: 4000});
  f.trigger.shaftBurn({castId: 's1', state: 'start', durationMs: 4000});
  assert.equal(count(f, 'A-T-2'), 1);
  f.trigger.shaftBurn({castId: 's1', state: 'end', durationMs: 0});
  f.trigger.shaftBurn({castId: 's1', state: 'start', durationMs: 4000});
  assert.equal(count(f, 'A-T-2'), 2);
});
check('rail hit alone cannot fabricate magnetization; real magnetic state logs can', () => {
  const f = fixture();
  f.trigger.update();
  f.trigger.observe({kind: 'magnetic-player-hit', amount: 120, castId: 'm1'});
  assert.equal(count(f, 'A-T-1'), 0);
  assert.equal(f.trigger.observe({kind: 'magnetic-magnetized'}), false);
  f.trigger.observe({kind: 'magnetic-magnetized', castId: 'm1'});
  f.trigger.observe({kind: 'magnetic-magnetized', castId: 'm1'});
  assert.equal(count(f, 'A-T-1'), 1);
  f.trigger.observe({kind: 'magnetic-demagnetized', castId: 'm1'});
  f.trigger.observe({kind: 'magnetic-magnetized', castId: 'm1'});
  assert.equal(count(f, 'A-T-1'), 2);
});
check('ordinary learning movement and parry counts never become fabricated player profiles', () => {
  const f = fixture();
  f.trigger.update();
  for (const kind of ['learning-transition', 'learning-evidence', 'move-count', 'parry-success', 'learning-parry-failure']) {
    f.trigger.observe({kind, count: 1000, score: 900, action: 'move-left', rate: .99});
  }
  assert.deepEqual(f.ids(), ['B-P1-1']);
  assert.equal(f.trigger.confirmed('player-escape-repeat', {n: 100}), false);
  assert.equal(f.trigger.confirmed('player-facility-repeat', {n: 9}), false);
  f.trigger.confirmed('player-escape-repeat', {params: {dir: 'left', n: 3}});
  f.trigger.confirmed('facility-habit-exploited', {params: {place: {zh: '电梯', en: 'lift'}, n: 2}});
  assert.equal(count(f, 'B-H-1'), 1);
  assert.equal(count(f, 'A-H-2'), 1);
});
check('finished outcomes never use excluded story lines or fabricate replacement endings', () => {
  for (const result of ['victory', 'defeat']) {
    const f = fixture();
    f.trigger.update();
    f.trigger.observe({kind: result});
    f.trigger.observe({kind: 'environment-energy-hit'});
    assert.deepEqual(f.ids(), ['B-P1-1']);
    for (const id of f.ids()) assert(!EXCLUDED_STORY_LINE_IDS.includes(id));
    assert.equal(f.trigger.snapshot().finished, true);
  }
});
check('installation keeps e.log untouched, consumes confirmed events and clears listeners on retry/shutdown', () => {
  const events = new EventEmitter();
  const originalLog = () => {};
  let phase = 'I';
  const scene = {events, inspection: true, encounter: {log: originalLog, hp: 2000, maxHp: 2000, result: null, energy: {phase: 'primary', remaining: 1, max: 1, canAttack: true}}, cunning: {adapter: {phase: () => phase}}};
  const rows = [];
  const record = row => rows.push(row);
  events.on('boss-line', record);
  events.on('assist-line', record);
  const api = installBattleTextTriggers(scene);
  events.emit('update');
  assert.equal(rows.length, 0);
  scene.inspection = false;
  events.emit('update');
  assert.equal(rows[0].id, 'B-P1-1');
  phase = 'II';
  events.emit('update');
  events.emit('boss-ai-confirmed-trigger', {kind: 'bridge-span-cut'});
  assert.equal(rows.filter(row => row.id === 'A-F-8').length, 0);
  events.emit('boss-ai-confirmed-trigger', {confirmed: true, kind: 'bridge-span-cut'});
  events.emit('shaft-jet-burn', {castId: 's1', state: 'start', durationMs: 4000});
  events.emit('boss-ai-observation', {kind: 'magnetic-magnetized', castId: 'm1'});
  assert.equal(rows.filter(row => row.id === 'A-F-8').length, 1);
  assert.equal(rows.filter(row => row.id === 'A-T-2').length, 1);
  assert.equal(rows.filter(row => row.id === 'A-T-1').length, 1);
  assert.equal(scene.encounter.log, originalLog);
  events.emit('battle-retry');
  assert.equal(api.triggers.snapshot().started, false);
  assert.equal(api.triggers.burnCasts.size, 0);
  assert.equal(api.triggers.magnetizedCasts.size, 0);
  scene.inspection = true;
  events.emit('update');
  const length = rows.length;
  events.emit('shutdown');
  events.emit('boss-ai-observation', {kind: 'environment-energy-hit'});
  events.emit('update');
  assert.equal(rows.length, length);
  for (const type of ['boss-ai-observation', 'shaft-jet-burn', 'boss-ai-confirmed-trigger', 'bridge-span-cut', 'update', 'battle-retry', 'boss-ai-reset', 'shutdown', 'destroy']) assert.equal(events.listenerCount(type), 0, type);
  api.destroy();
});
check('replacing an encounter resets the previous game without carrying terminal state', () => {
  const events = new EventEmitter();
  const scene = {events, inspection: false, encounter: {hp: 2000, maxHp: 2000, energy: {phase: 'primary', remaining: 1, max: 1, canAttack: true}}, cunning: {adapter: {phase: () => 'I'}}};
  const rows = [];
  events.on('boss-line', row => rows.push(row));
  const api = installBattleTextTriggers(scene);
  api.update();
  events.emit('boss-ai-observation', {kind: 'defeat'});
  scene.encounter = {hp: 2000, maxHp: 2000, energy: {phase: 'primary', remaining: 1, max: 1, canAttack: true}};
  events.emit('boss-ai-observation', {kind: 'environment-energy-hit'});
  assert.equal(rows.filter(row => row.id === 'B-P1-1').length, 2);
  assert.equal(rows.filter(row => row.id === 'B-E-1').length, 1);
  api.destroy();
});
check('core phase accessor is read with its receiver and every emitted line is delivered source', () => {
  const events = new EventEmitter();
  const scene = {events, inspection: false, encounter: {hp: 2000, maxHp: 2000, energy: {phase: 'primary', remaining: 1, max: 1, canAttack: true}}};
  const rows = [];
  events.on('boss-line', row => rows.push(row));
  events.on('assist-line', row => rows.push(row));
  const core = {phase: 'I', getBossCombatPhase() { return this.phase; }};
  const api = installBattleTextTriggers(scene, {coreAdapter: core});
  api.update();
  core.phase = 'II';
  api.update();
  assert.equal(rows.filter(row => row.id === 'B-P2-1').length, 1);
  for (const row of rows) for (const id of row.ids ?? [row.id]) assert(BATTLE_TEXT_CATALOG[id] && !EXCLUDED_STORY_LINE_IDS.includes(id));
  api.destroy();
});

console.log(`Battle text triggers: ${checks} checks passed.`);
