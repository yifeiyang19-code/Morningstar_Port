import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {installFullPortCunning} from '../src/Systems/boss-ai/FullPortCunning.js';
import PloyScheduler from '../src/Systems/boss-ai/PloyScheduler.js';
import NativeBlinkBaitAdapter from '../src/Systems/boss-ai/NativeBlinkBaitAdapter.js';

// Actual installer + actual controllers/adapters, with pure native contract mocks.
// No browser, player operation, balance, visual or live core evidence is implied.
let checked = 0;
const failures = [];
function check(name, body) {
  try { body(); checked++; console.log(`PASS ${name}`); }
  catch (error) { failures.push({name, error}); console.error(`FAIL ${name}\n${error.stack}`); }
}
function fixture({region = 'cargo', profile = true, traversal = true} = {}) {
  const f = {logs: [], requests: [], selections: [], advances: [], prepares: [], pursuits: [], order: [], serial: 0};
  const body = x => Object.freeze({center: Object.freeze({x, y: 1100}), bottom: 1135,
    x: x - 17, y: 1065, width: 34, height: 70, velocity: Object.freeze({x: 0, y: 0})});
  const scene = {events: new EventEmitter(), inspection: false, overviewOpen: false, exporting: false,
    clocks: {worldNow: 0, worldPaused: false}, time: {now: 0},
    player: Object.freeze({body: body(1500), x: 1500, y: 1100}),
    boss: Object.freeze({body: body(1000), x: 1000, y: 1100}),
    playerController: {blinkAbility: {lastBlinkTime: 0, isBlinking: false, config: Object.freeze({blinkCooldown: 6500})}},
    layout: {regions: [{id: region, bounds: [0, 0, 5000, 5000]}]},
    facilities: {beams: [], shots: [], turrets: []}};
  const e = scene.encounter = {clock: 0, result: null, stunUntil: 17, nextAttack: 23, parryGraceUntil: 29,
    energy: {canAttack: true, phase: 'primary', remaining: 500, max: 1000},
    canBossAttack: () => true,
    log(kind, data = {}) { f.order.push(`log:${kind}`); f.logs.push({kind, ...data}); return 'native-log-result'; }};
  const p = e.pressure = {action: null, nextScare: 41, meleeSafeUntil: 31,
    skills: {fields: []}, barrier: {barrier: null}, airspace: {occupied: () => false}, overpressure: {occupied: () => false},
    clearLine: () => true, busy: () => !!(p.action || p.magnetic.action || p.arsenal.action),
    attackCandidates: () => [['magnetic', () => true], ['slaughter', () => true]],
    selectAttack(delta) { f.selections.push({self: this, delta}); return 'native-selection'; },
    magnetic: {action: null, magnetized: null, flights: [], readyAt: 43,
      choose: () => true, update(delta) { f.advances.push({skill: 'magnetic', delta}); return true; }},
    arsenal: {action: null, ready: Object.freeze({slaughter: 47, rockets: 53}),
      update(delta) { f.advances.push({skill: 'slaughter', delta}); return true; }},
    shaftJet: {action: null, readyAt: 59, inRegion: () => false, choose: () => true,
      update(delta) { f.advances.push({skill: 'shaftJet', delta}); return true; }},
    updateAction(delta) { f.advances.push({skill: 'scare', delta}); return true; }};
  if (traversal) scene.bossTraversal = {
    prepareAttack(...args) { f.prepares.push({self: this, args}); return 'native-prepare'; },
    update(...args) { f.pursuits.push({self: this, args}); return 'native-pursuit'; }
  };
  scene.bossCore = {
    getBossCombatPhase: () => 'II',
    playerProfile: () => profile ? {source: 'observed-events', destroyed: false,
      escape: {status: 'unknown'}, blink: {status: 'known', effectiveSamples: 8,
        stages: [{skill: 'magnetic', stage: 'gather', effectiveSamples: 7}]}} : null,
    requestSkill(request) {
      f.requests.push({...request}); const castId = `${request.skill}-${++f.serial}`;
      if (request.skill === 'magnetic') {
        p.magnetic.action = {castId, id: castId, at: e.clock, stage: 'gather'};
        e.log('magnetic-warning', {castId, warningMs: 800});
      } else if (request.skill === 'slaughter') {
        p.arsenal.action = {kind: 'slaughter', castId, id: castId, at: e.clock, strikes: []};
        e.log('arsenal-warning', {attack: 'slaughter', castId, warningMs: 1600});
      } else return {accepted: false, reason: 'fixture-unsupported-skill'};
      return {accepted: true, castId, warningMs: request.skill === 'magnetic' ? 800 : 1600};
    }
  };
  f.scene = scene; f.e = e; f.p = p;
  f.original = {select: p.selectAttack, log: e.log, prepare: scene.bossTraversal?.prepareAttack, update: scene.bossTraversal?.update};
  f.install = () => installFullPortCunning(scene, {controllerClass: PloyScheduler, adapterClass: NativeBlinkBaitAdapter});
  f.installed = f.install();
  f.tick = () => scene.events.emit('preupdate');
  f.setTime = at => { e.clock = at; scene.clocks.worldNow = at; scene.time.now = at; };
  f.start = () => { f.tick(); f.setTime(f.installed.snapshot().nextAt); assert.equal(p.selectAttack(16), true); return f.installed.controller.current; };
  f.magnetize = () => {
    const id = f.installed.controller.current.setupCastId;
    p.magnetic.magnetized = {id}; e.log('magnetic-magnetized', {castId: id});
    assert.equal(f.installed.controller.awaitingBlink(), true); return id;
  };
  f.clearBlink = () => {
    const id = f.installed.controller.current.setupCastId; f.setTime(e.clock + 1);
    scene.playerController.blinkAbility.lastBlinkTime = scene.clocks.worldNow;
    scene.playerController.blinkAbility.isBlinking = true; p.magnetic.magnetized = null;
    e.log('magnetic-demagnetized', {castId: id, reason: 'blink'});
    assert.equal(f.installed.controller.awaitingBlink(), false); return id;
  };
  f.completeMagnetic = () => {
    const id = f.installed.controller.current.setupCastId; p.magnetic.action = null;
    e.log('magnetic-ended', {castId: id, reason: 'complete'}); return id;
  };
  f.protectedState = () => structuredClone({player: scene.player, boss: scene.boss,
    nextAttack: e.nextAttack, stunUntil: e.stunUntil, parryGraceUntil: e.parryGraceUntil,
    nextScare: p.nextScare, meleeSafeUntil: p.meleeSafeUntil, magneticReady: p.magnetic.readyAt,
    arsenalReady: p.arsenal.ready, shaftReady: p.shaftJet.readyAt, blinkConfig: scene.playerController.blinkAbility.config});
  return f;
}

check('actual installer uses scheduler/native Blink adapter and is idempotent', () => {
  const f = fixture(); assert.ok(f.installed.controller instanceof PloyScheduler); assert.ok(f.installed.adapter instanceof NativeBlinkBaitAdapter);
  assert.equal(f.install(), f.installed); assert.equal(f.scene.events.listenerCount('preupdate'), 1);
  assert.equal(f.scene.events.listenerCount('shutdown'), 1); f.installed.destroy();
});
check('before the shared interval native selection remains available', () => {
  const f = fixture(); f.tick(); f.setTime(44999);
  assert.equal(f.p.selectAttack(32), 'native-selection'); assert.equal(f.selections.length, 1);
  assert.equal(f.selections[0].self, f.p); assert.equal(f.requests.length, 0); f.installed.destroy();
});
check('active setup returning null cannot leak a native single attack', () => {
  const f = fixture(); const q = f.start(); assert.equal(q.ployId, 'blink-bait');
  assert.equal(f.p.selectAttack(16), false); assert.equal(f.requests.length, 1); assert.equal(f.selections.length, 0);
  assert.equal(f.installed.controller.ownsSelection(), true); f.installed.destroy();
});
check('magnetization wait blocks prepareAttack and ordinary pursuit update', () => {
  const f = fixture(); f.start(); f.magnetize(); const before = f.protectedState();
  assert.equal(f.scene.bossTraversal.prepareAttack(16, 'slaughter'), false);
  assert.equal(f.scene.bossTraversal.update(16), undefined);
  assert.equal(f.p.selectAttack(16), false); assert.equal(f.prepares.length, 0); assert.equal(f.pursuits.length, 0);
  assert.equal(f.selections.length, 0); assert.equal(f.requests.length, 1); assert.deepEqual(f.protectedState(), before); f.installed.destroy();
});
check('active but unmagnetized setup delegates traversal with receiver/arguments intact', () => {
  const f = fixture(); f.start(); const t = f.scene.bossTraversal;
  assert.equal(t.prepareAttack(18, 'native-aim'), 'native-prepare'); assert.equal(t.update(19, 'native-route'), 'native-pursuit');
  assert.equal(f.prepares[0].self, t); assert.deepEqual(f.prepares[0].args, [18, 'native-aim']);
  assert.equal(f.pursuits[0].self, t); assert.deepEqual(f.pursuits[0].args, [19, 'native-route']); f.installed.destroy();
});
check('real mock Blink clear releases traversal while native setup ownership remains', () => {
  const f = fixture(); f.start(); f.magnetize(); f.clearBlink();
  assert.equal(f.scene.bossTraversal.prepareAttack(16), 'native-prepare'); assert.equal(f.scene.bossTraversal.update(16), 'native-pursuit');
  assert.equal(f.p.selectAttack(16), false); assert.equal(f.requests.length, 1); assert.equal(f.selections.length, 0);
  f.completeMagnetic(); assert.equal(f.p.selectAttack(16), true); assert.equal(f.requests[1].skill, 'slaughter');
  assert.equal(Object.hasOwn(f.requests[1], 'target'), false); f.installed.destroy();
});
for (const [name, mutate] of [
  ['inspection', f => { f.scene.inspection = true; }],
  ['encounter result', f => { f.e.result = 'victory'; }],
  ['energy cannot attack', f => { f.e.energy.canAttack = false; }],
  ['overview pause', f => { f.scene.overviewOpen = true; }],
  ['export pause', f => { f.scene.exporting = true; }],
  ['world clock pause', f => { f.scene.clocks.worldPaused = true; }]
]) check(`${name} does not falsely hold traversal even before controller cleanup`, () => {
  const f = fixture(); f.start(); f.magnetize(); mutate(f);
  assert.equal(f.scene.bossTraversal.prepareAttack(16), 'native-prepare'); assert.equal(f.scene.bossTraversal.update(16), 'native-pursuit');
  assert.equal(f.prepares.length, 1); assert.equal(f.pursuits.length, 1); f.installed.destroy();
});
check('native log runs before adapter, adapter before controller, then one observation', () => {
  const f = fixture(); f.start(); f.magnetize(); f.clearBlink();
  const adapterObserve = f.installed.adapter.observe.bind(f.installed.adapter);
  const controllerObserve = f.installed.controller.observe.bind(f.installed.controller);
  f.installed.adapter.observe = (kind, data) => { f.order.push(`adapter:${kind}`); adapterObserve(kind, data); };
  f.installed.controller.observe = (kind, data) => {
    f.order.push(`controller:${kind}`);
    assert.equal(f.installed.adapter.castState('magnetic', data.castId).status, 'complete'); controllerObserve(kind, data);
  };
  const observations = []; f.scene.events.on('boss-ai-observation', row => { f.order.push(`scene:${row.kind}`); observations.push(row); });
  f.order.length = 0; const id = f.installed.controller.current.setupCastId; f.p.magnetic.action = null;
  assert.equal(f.e.log('magnetic-ended', {castId: id, reason: 'complete'}), 'native-log-result');
  assert.deepEqual(f.order, ['log:magnetic-ended', 'adapter:magnetic-ended', 'controller:magnetic-ended', 'scene:magnetic-ended']);
  assert.deepEqual(observations, [{kind: 'magnetic-ended', castId: id, reason: 'complete', at: f.e.clock}]); f.installed.destroy();
});
check('uninstall restores each owned selector/log/traversal wrapper', () => {
  const f = fixture(); f.installed.destroy(); f.installed.destroy();
  assert.equal(f.p.selectAttack, f.original.select); assert.equal(f.e.log, f.original.log);
  assert.equal(f.scene.bossTraversal.prepareAttack, f.original.prepare); assert.equal(f.scene.bossTraversal.update, f.original.update);
  assert.equal(f.scene.cunning, undefined); assert.equal(f.scene.events.listenerCount('preupdate'), 0);
  assert.equal(f.scene.events.listenerCount('shutdown'), 0);
});
check('uninstall preserves all wrappers subsequently installed by another system', () => {
  const f = fixture(); const previous = {select: f.p.selectAttack, log: f.e.log,
    prepare: f.scene.bossTraversal.prepareAttack, update: f.scene.bossTraversal.update};
  const later = Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, function(...args) { return value.apply(this, args); }]));
  f.p.selectAttack = later.select; f.e.log = later.log; f.scene.bossTraversal.prepareAttack = later.prepare; f.scene.bossTraversal.update = later.update;
  f.installed.destroy(); assert.equal(f.p.selectAttack, later.select); assert.equal(f.e.log, later.log);
  assert.equal(f.scene.bossTraversal.prepareAttack, later.prepare); assert.equal(f.scene.bossTraversal.update, later.update);
  assert.equal(f.p.selectAttack(16), 'native-selection'); assert.equal(f.e.log('after-unload', {}), 'native-log-result');
  assert.equal(f.scene.bossTraversal.prepareAttack(16), 'native-prepare'); assert.equal(f.scene.bossTraversal.update(16), 'native-pursuit');
  assert.equal(f.requests.length, 0);
});
check('shutdown destroys scheduler and native adapter once, clearing owned listeners', () => {
  const f = fixture(); f.start(); f.magnetize(); let controllerDestroyed = 0, adapterDestroyed = 0;
  const destroyController = f.installed.controller.destroy.bind(f.installed.controller), destroyAdapter = f.installed.adapter.destroy.bind(f.installed.adapter);
  f.installed.controller.destroy = () => { controllerDestroyed++; destroyController(); };
  f.installed.adapter.destroy = () => { adapterDestroyed++; destroyAdapter(); };
  f.scene.events.emit('shutdown'); f.scene.events.emit('shutdown');
  assert.equal(controllerDestroyed, 1); assert.equal(adapterDestroyed, 1); assert.equal(f.installed.controller.destroyed, true);
  assert.equal(f.installed.adapter.dead, true); assert.equal(f.installed.adapter.casts.size, 0); assert.equal(f.installed.controller.current, null);
  assert.equal(f.installed.snapshot().history.length, 1); assert.equal(f.installed.snapshot().history[0].result, 'aborted');
  assert.equal(f.scene.events.listenerCount('preupdate'), 0); assert.equal(f.scene.events.listenerCount('shutdown'), 0);
  assert.equal(f.scene.cunning, undefined); assert.equal(f.p.selectAttack, f.original.select);
});
check('manual unload then reinstall leaves one shutdown listener and fresh memory', () => {
  const f = fixture(); f.installed.destroy(); assert.equal(f.scene.events.listenerCount('shutdown'), 0);
  const retry = f.install(); assert.notEqual(retry, f.installed); assert.equal(f.scene.events.listenerCount('shutdown'), 1);
  assert.equal(f.scene.events.listenerCount('preupdate'), 1); assert.equal(retry.snapshot().history.length, 0);
  assert.equal(retry.snapshot().memories['blink-bait'].failures, 0); f.scene.events.emit('shutdown');
  assert.equal(f.scene.events.listenerCount('shutdown'), 0); assert.equal(f.scene.events.listenerCount('preupdate'), 0);
});
check('AI installation, wait, spring and unload preserve positions and native cooldown values', () => {
  const f = fixture(); const before = f.protectedState(); f.start(); f.magnetize();
  f.scene.bossTraversal.prepareAttack(16); f.scene.bossTraversal.update(16); f.p.selectAttack(16);
  f.clearBlink(); f.completeMagnetic(); assert.equal(f.p.selectAttack(16), true);
  assert.deepEqual(f.protectedState(), before); f.installed.destroy(); assert.deepEqual(f.protectedState(), before);
  assert.equal(f.requests.length, 2); assert.equal(f.requests[0].skill, 'magnetic'); assert.equal(f.requests[1].skill, 'slaughter');
});
check('no usable profile releases native selection and never fabricates a core cast', () => {
  const f = fixture({profile: false}); f.tick(); f.setTime(45000);
  assert.equal(f.p.selectAttack(16), 'native-selection'); assert.equal(f.installed.controller.ownsSelection(), false);
  assert.equal(f.requests.length, 0); assert.equal(f.installed.snapshot().blockedReason, 'no-reliable-blink-profile'); f.installed.destroy();
});
check('missing cut capability releases native selection in bridge region', () => {
  const f = fixture({region: 'bridge'}); f.tick(); f.setTime(45000);
  assert.equal(f.p.selectAttack(16), 'native-selection'); assert.equal(f.requests.length, 0);
  assert.equal(f.installed.snapshot().blockedReason, 'targeted-fracture-not-supported'); f.installed.destroy();
});
check('optional traversal absence does not prevent selection/log installation or clean unload', () => {
  const f = fixture({traversal: false}); f.start(); assert.equal(f.p.selectAttack(16), false); f.installed.destroy();
  assert.equal(f.p.selectAttack, f.original.select); assert.equal(f.e.log, f.original.log);
  assert.equal(f.scene.events.listenerCount('preupdate'), 0); assert.equal(f.scene.events.listenerCount('shutdown'), 0);
});
console.log(`${failures.length ? 'FAIL' : 'PASS'} ${checked}/${checked + failures.length} pure installer combination checks; live integration not covered.`);
if (failures.length) process.exitCode = 1;
