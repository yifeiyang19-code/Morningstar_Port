import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CUNNING_TUNING as T, cunningPhase, directionScore } from '../src/Systems/boss-ai/CunningTuning.js';
import NativeCunningAdapter from '../src/Systems/boss-ai/NativeCunningAdapter.js';
import FullPortCunning, { installFullPortCunning } from '../src/Systems/boss-ai/FullPortCunning.js';
import { installCunningGame } from '../src/Systems/boss-ai/CunningBootstrap.js';

// Pure rule fixtures. These checks do not substitute for actual player-input acceptance.
let passed = 0, failed = 0;
function check(name, test) {
  try { test(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`); }
}
function ployFixture(phase = 'II') {
  const f = { now: 0, phase, region: 'west', inactive: false, paused: false,
    profile: { left: 0, right: 6 }, geometry: { bossX: 100, playerX: 500, playerY: 100 },
    setupAllowed: true, springAllowed: true, accepted: true, calls: [], advances: [], events: [],
    setupActor: null, ownedSetupActor: null, setupCastId: null, castMode: 'legacy-current-position' };
  const adapter = {
    now: () => f.now, phase: () => f.phase, region: () => f.region,
    inactive: () => f.inactive, paused: () => f.paused, profile: () => f.profile,
    geometry: () => ({ ...f.geometry }), canSetup: () => f.setupAllowed,
    canSpring: () => f.springAllowed,
    cast(skill, target, sequenceId) {
      f.calls.push({ skill, target: { ...target }, sequenceId });
      if (f.accepted && skill === 'scare') {
        f.setupActor = { kind: 'scare', at: f.now, castId: f.setupCastId };
        f.ownedSetupActor = f.setupActor;
      }
      return f.accepted ? { accepted: true, castId: skill === 'shaftJet' ? `shaft-native-${f.calls.length}` : f.setupCastId,
        actionAt: f.now, warningMs: skill === 'shaftJet' ? 1800 : 900,
        lockedTarget: { ...target }, mode: f.castMode } : { accepted: false, reason: 'native-rejected' };
    },
    advance(skill, delta) { f.advances.push({ skill, delta }); return true; },
    // Fixture actor exists only after an accepted native setup. Same time/kind
    // on a replacement object never proves ownership of that original action.
    matchesSetupEvent(q, data) {
      return q.mode === 'legacy-current-position' && data.castId == null && data.attack === 'scare' &&
        !!f.ownedSetupActor && f.setupActor === f.ownedSetupActor &&
        f.ownedSetupActor.kind === 'scare' && f.ownedSetupActor.at === q.setupAt;
    }
  };
  f.adapter = adapter;
  f.controller = new FullPortCunning(adapter, { emit: (kind, data) => f.events.push({ kind, ...data }) });
  f.tick = (ms = 0) => { f.now += ms; f.controller.tick(); };
  return f;
}
function startPloy(f) {
  f.tick(); f.now = f.controller.nextAt;
  assert.equal(f.controller.select(16), true);
  assert.equal(f.controller.current?.stage, 'setup');
  assert.equal(f.calls.at(-1).skill, 'scare');
  return f.controller.current;
}
function springPloy(f) {
  f.controller.observe('pressure-ended', { attack: 'scare' });
  f.tick();
  assert.equal(f.controller.current?.stage, 'waiting');
  assert.equal(f.controller.select(16), true);
  assert.equal(f.controller.current?.stage, 'spring');
  return f.controller.current;
}
function finishPloy(f, { hit = false } = {}) {
  const q = f.controller.current;
  if (hit) f.controller.observe('player-hit', { castId: q.castId, source: '井道喷流', amount: 100 });
  f.controller.observe('shaft-jet-ended', { castId: q.castId, reason: 'complete' });
  f.tick(); return f.controller.history.at(-1);
}
function nativeFixture() {
  const f = { canAttack: true, busy: false, airspaceBusy: false, overpressureBusy: false,
    jetAllowed: true, nativeAccepted: true, starts: [], updates: [], logs: [], selections: 0 };
  const e = { clock: 100000, result: null, stunUntil: 0, nextAttack: 0, parryGraceUntil: 0,
    energy: { canAttack: true, phase: 'primary', remaining: .5, max: 1 },
    learning: { memory: { score: key => key === 'action:move-right' ? 6 : 0 } },
    canBossAttack: () => f.canAttack,
    log(kind, data = {}) { f.logs.push({ kind, ...data }); return 'logged'; } };
  const scene = { encounter: e, inspection: false, overviewOpen: false, exporting: false,
    events: new EventEmitter(), ready: true,
    player: { body: { center: { x: 500, y: 100 }, bottom: 200 } },
    boss: { body: { center: { x: 100, y: 100 }, bottom: 200 } },
    layout: { regions: [{ id: 'west', bounds: [0, 0, 1000, 500] }] },
    facilities: { beams: [], shots: [], turrets: [] } };
  const p = e.pressure = { action: null, nextScare: 0, meleeSafeUntil: 0,
    skills: { fields: [] }, barrier: { barrier: null },
    airspace: { occupied: () => f.airspaceBusy },
    overpressure: { occupied: () => f.overpressureBusy }, clearLine: () => true,
    busy: () => f.busy || !!p.action || !!p.shaftJet.action,
    start(kind) {
      f.starts.push(kind); if (!f.nativeAccepted) return false;
      p.action = { kind, at: e.clock, x: scene.player.body.center.x, y: scene.player.body.center.y }; p.nextScare = e.clock + 8000;
      e.log('pressure-warning', { attack: kind, x: p.action.x, y: p.action.y }); return true;
    },
    updateAction: delta => { f.updates.push({ skill: 'scare', delta }); return true; },
    selectAttack() { f.selections++; return 'native-selection'; } };
  p.shaftJet = { action: null, readyAt: 0,
    inRegion: () => scene.player.body.center.x >= 0 && scene.player.body.center.x < 1000,
    choose: () => f.jetAllowed && e.clock >= p.shaftJet.readyAt,
    start() {
      f.starts.push('shaftJet'); if (!f.nativeAccepted || !p.shaftJet.choose()) return false;
      p.shaftJet.action = { id: 'shaft-native-1', at: e.clock, warningMs: 1800,
        columns: [{ x: scene.player.body.center.x, topY: -100, bottomY: 200, width: 180 }] }; p.shaftJet.readyAt = e.clock + 30000;
      e.log('shaft-jet-warning', { castId: 'shaft-native-1', warningMs: 1800 }); return true;
    },
    update: delta => { f.updates.push({ skill: 'shaftJet', delta }); return true; } };
  Object.assign(f, { e, scene, p });
  f.adapter = new NativeCunningAdapter(scene, { tuning: T });
  return f;
}

check('energy phase mapping gates I, II, III, berserk and nonattack phases', () => {
  const energy = { canAttack: true, phase: 'primary', remaining: 1, max: 1 };
  assert.equal(cunningPhase(energy), 'I');
  energy.remaining = T.phaseII; assert.equal(cunningPhase(energy), 'II');
  energy.remaining = T.phaseIII; assert.equal(cunningPhase(energy), 'III');
  energy.phase = 'berserk'; assert.equal(cunningPhase(energy), 'berserk');
  for (const phase of ['transition', 'scan', 'retreat', 'victory']) {
    energy.phase = phase; assert.equal(cunningPhase(energy), null);
  }
  energy.canAttack = false; assert.equal(cunningPhase(energy), null);
});
check('stage I cannot launch a ploy after arbitrary elapsed time', () => {
  const f = ployFixture('I'); f.tick(1000000);
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 0);
  assert.equal(f.controller.nextAt, Infinity);
});
check('direction gate requires effective evidence and directional reliability', () => {
  assert.equal(directionScore({ left: 0, right: T.minimumSamples - .001 }), null);
  assert.equal(directionScore({ left: 3, right: 3 }), null);
  const qualified = directionScore({ left: 7, right: 3 });
  assert.equal(qualified.direction, -1); assert.equal(qualified.reliability, .7);
  assert.equal(qualified.effectiveSamples, 10);
  assert.equal(directionScore({ left: 7, right: 3 }, .2).score, qualified.score - .2);
});
check('low score and missing usable setup return to native selection', () => {
  for (const mode of ['weak', 'geometry']) {
    const f = ployFixture(); f.tick(); f.now = f.controller.nextAt;
    if (mode === 'weak') f.profile = { left: .875, right: 1.625 };
    else f.setupAllowed = false;
    assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 0);
  }
});
for (const phase of ['II', 'III', 'berserk']) check(`${phase} waits the full interval before first and next ploy`, () => {
  const f = ployFixture(phase); f.tick(); const gap = T.intervals[phase];
  f.tick(gap - 1); assert.equal(f.controller.select(16), null);
  f.tick(1); assert.equal(f.controller.select(16), true);
  const startedAt = f.now; assert.equal(f.controller.nextAt, startedAt + gap);
  f.controller.end('aborted', 'fixture');
  f.tick(gap - 1); assert.equal(f.controller.select(16), null);
  f.tick(1); assert.equal(f.controller.select(16), true);
});
check('failure score penalty decays by exactly one half after 60 seconds', () => {
  const f = ployFixture(); startPloy(f); f.controller.end('evaded', 'fixture');
  const score = directionScore(f.profile).score;
  assert.equal(directionScore(f.profile, f.controller.failures * T.failurePenalty).score, score - T.failurePenalty);
  f.tick(T.halfLife); assert.equal(f.controller.failures, .5);
  assert.equal(directionScore(f.profile, f.controller.failures * T.failurePenalty).score, score - T.failurePenalty / 2);
});
check('two successive cracks suspend the only implemented ploy and use single attacks', () => {
  const f = ployFixture(); startPloy(f); f.controller.end('evaded', 'fixture');
  f.profile = { left: 0, right: 12 }; f.tick(T.intervals.II); startPloy(f);
  f.controller.end('countered', 'fixture'); f.tick(T.intervals.II);
  assert.equal(f.controller.consecutiveBreaks, 2);
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 2);
});
check('setup must complete before spring, with locked target and native warning duration', () => {
  const f = ployFixture(); startPloy(f);
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
  f.controller.observe('pressure-ended', { attack: 'gravity' }); f.tick();
  assert.equal(f.controller.current.stage, 'setup');
  const q = springPloy(f), event = f.events.find(v => v.kind === 'ploy-spring');
  assert.equal(q.castId, 'shaft-native-2'); assert.equal(event.warningMs, 1800);
  assert.deepEqual(event.target, { x: 500, y: 100 }); assert.equal(f.calls.length, 2);
});
check('modern setup foreign ended and cancelled cannot advance or teach a break', () => {
  const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-actual-1';
  const q = startPloy(f); assert.equal(q.setupCastId, 'rush-actual-1');
  f.controller.observe('pressure-ended', { attack: 'scare', castId: 'rush-foreign' });
  f.controller.observe('pressure-cancelled', { attack: 'scare', castId: 'rush-foreign', reason: 'parried' });
  f.tick(); assert.equal(f.controller.current, q); assert.equal(q.stage, 'setup'); assert.equal(q.setupEnded, false);
  assert.equal(f.controller.history.length, 0); assert.equal(f.controller.failures, 0);
  assert.equal(f.calls.length, 1);
});
check('modern setup rejects missing cast IDs even with its original actor still present', () => {
  const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-actual-1';
  const q = startPloy(f);
  for (const data of [{ attack: 'scare' }, { attack: 'scare', castId: null }]) {
    f.controller.observe('pressure-ended', data);
    f.controller.observe('pressure-cancelled', { ...data, reason: 'parried' });
  }
  f.tick(); assert.equal(f.controller.current, q); assert.equal(q.stage, 'setup'); assert.equal(q.setupEnded, false);
  assert.equal(f.controller.history.length, 0); assert.equal(f.controller.consecutiveBreaks, 0);
});
check('core accepted setup without ID cannot fall back to a legacy identity guess', () => {
  const f = ployFixture(); f.castMode = 'core-guarded-request'; let guessed = 0;
  f.adapter.matchesSetupEvent = () => { guessed++; return true; };
  const q = startPloy(f); assert.equal(q.setupCastId, null);
  f.controller.observe('pressure-ended', { attack: 'scare' });
  f.controller.observe('pressure-cancelled', { attack: 'scare', reason: 'parried' });
  f.tick(); assert.equal(f.controller.current, q); assert.equal(q.setupEnded, false);
  assert.equal(f.controller.history.length, 0); assert.equal(guessed, 0);
});
check('modern matching setup ID alone authorizes ended and cancellation', () => {
  for (const kind of ['pressure-ended', 'pressure-cancelled']) {
    const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-actual-1';
    f.adapter.matchesSetupEvent = () => assert.fail('modern cast must not need legacy matcher');
    const q = startPloy(f);
    f.controller.observe(kind, { attack: 'scare', castId: q.setupCastId, reason: 'parried' });
    if (kind === 'pressure-ended') {
      f.tick(); assert.equal(q.stage, 'waiting'); assert.equal(f.controller.select(16), true);
      assert.equal(f.calls.at(-1).skill, 'shaftJet'); assert.equal(f.controller.history.length, 0);
    } else {
      assert.equal(f.controller.current, null); assert.equal(f.controller.history.at(-1).result, 'countered');
      assert.equal(f.controller.history.length, 1);
    }
  }
});
check('legacy replacement actor at the same native time cannot authorize castless setup results', () => {
  const f = ployFixture(), q = startPloy(f), owned = f.ownedSetupActor;
  f.setupActor = { ...owned };
  f.controller.observe('pressure-ended', { attack: 'scare' });
  f.controller.observe('pressure-cancelled', { attack: 'scare', reason: 'parried' });
  f.tick(); assert.equal(f.controller.current, q); assert.equal(q.setupEnded, false);
  assert.equal(f.controller.history.length, 0); assert.equal(f.controller.failures, 0);
  f.setupActor = owned; f.controller.observe('pressure-ended', { attack: 'scare' }); f.tick();
  assert.equal(q.stage, 'waiting');
});
check('legacy explicit foreign ID is rejected despite the correct current actor', () => {
  const f = ployFixture(), q = startPloy(f);
  f.controller.observe('pressure-ended', { attack: 'scare', castId: 'rush-foreign' });
  f.controller.observe('pressure-cancelled', { attack: 'scare', castId: 'rush-foreign', reason: 'parried' });
  f.tick(); assert.equal(f.controller.current, q); assert.equal(q.setupEnded, false);
  assert.equal(f.controller.history.length, 0); assert.equal(f.controller.consecutiveBreaks, 0);
});
check('legacy exact owned action authorizes correct castless ended and ordinary cancelled', () => {
  for (const kind of ['pressure-ended', 'pressure-cancelled']) {
    const f = ployFixture(), q = startPloy(f);
    f.controller.observe(kind, { attack: 'scare', reason: 'interrupted' });
    if (kind === 'pressure-ended') { f.tick(); assert.equal(q.stage, 'waiting'); assert.equal(q.setupEnded, true); }
    else { assert.equal(f.controller.current, null); assert.equal(f.controller.history.at(-1).result, 'aborted'); }
    assert.equal(f.controller.failures, 0); assert.equal(f.controller.consecutiveBreaks, 0);
  }
});
check('legacy matcher absence and actor disappearance never authorize setup completion', () => {
  for (const mode of ['no-matcher', 'cleared-actor', 'wrong-time']) {
    const f = ployFixture(), q = startPloy(f);
    if (mode === 'no-matcher') delete f.adapter.matchesSetupEvent;
    if (mode === 'cleared-actor') f.setupActor = null;
    if (mode === 'wrong-time') f.setupActor.at++;
    f.controller.observe('pressure-ended', { attack: 'scare' });
    f.controller.observe('pressure-cancelled', { attack: 'scare', reason: 'parried' });
    f.tick(); assert.equal(f.controller.current, q, mode); assert.equal(q.setupEnded, false, mode);
    assert.equal(f.controller.history.length, 0, mode);
  }
});
check('native legacy matcher keeps real actor identity, setup time, attack and no-ID boundaries', () => {
  const f = nativeFixture(), cast = f.adapter.cast('scare', { x: 500, y: 200 }, 'identity');
  const q = { mode: cast.mode, setupAt: cast.actionAt, setupCastId: cast.castId }, actor = f.p.action;
  assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'scare' }), true);
  assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'gravity' }), false);
  assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'scare', castId: 'foreign' }), false);
  assert.equal(f.adapter.matchesSetupEvent({ ...q, setupAt: q.setupAt + 1 }, { attack: 'scare' }), false);
  assert.equal(f.adapter.matchesSetupEvent({ ...q, mode: 'core-guarded-request' }, { attack: 'scare' }), false);
  f.p.action = { ...actor }; assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'scare' }), false);
  f.p.action = actor; assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'scare' }), true);
  f.p.action = null; assert.equal(f.adapter.matchesSetupEvent(q, { attack: 'scare' }), false);
});
check('actual installer associates legacy setup result only before native action clears', () => {
  for (const kind of ['pressure-ended', 'pressure-cancelled']) {
    const f = nativeFixture(), installed = installFullPortCunning(f.scene);
    f.scene.events.emit('preupdate'); f.e.clock = installed.controller.nextAt; assert.equal(f.p.selectAttack(16), true);
    const q = installed.controller.current, actor = f.p.action;
    f.p.action = { ...actor }; f.e.log(kind, { attack: 'scare', reason: 'interrupted' });
    assert.equal(installed.controller.current, q); assert.equal(q.setupEnded, false);
    f.p.action = actor; f.e.log(kind, { attack: 'scare', reason: 'interrupted' });
    if (kind === 'pressure-ended') { assert.equal(q.setupEnded, true); f.p.action = null; f.scene.events.emit('preupdate'); assert.equal(q.stage, 'waiting'); }
    else { assert.equal(installed.controller.current, null); assert.equal(installed.controller.history.at(-1).result, 'aborted'); }
    assert.equal(installed.controller.failures, 0); installed.destroy();
  }
});
check('wrong cast logs cannot finish or hit the current spring', () => {
  const f = ployFixture(); startPloy(f); springPloy(f);
  f.controller.observe('player-hit', { castId: 'other-cast', amount: 300 });
  f.controller.observe('shaft-jet-ended', { castId: 'other-cast', reason: 'complete' }); f.tick();
  assert.equal(f.controller.current.hit, false); assert.equal(f.controller.history.length, 0);
  assert.equal(finishPloy(f).result, 'evaded');
});
check('actual positive spring damage produces exactly one hit result', () => {
  const f = ployFixture(); startPloy(f); const q = springPloy(f);
  assert.equal(finishPloy(f, { hit: true }).result, 'hit');
  f.controller.observe('shaft-jet-ended', { castId: q.castId, reason: 'complete' }); f.tick();
  assert.equal(f.controller.history.length, 1); assert.equal(f.controller.failures, 0);
});
check('zero damage and contact or presentation logs do not create hit results', () => {
  const f = ployFixture(); startPloy(f); const q = springPloy(f);
  f.controller.observe('player-hit', { castId: q.castId, amount: 0 });
  f.controller.observe('shaft-jet-hit', { castId: q.castId, amount: 100 });
  f.controller.observe('rush-contact', { amount: 250 });
  assert.equal(finishPloy(f).result, 'evaded');
});
check('routing behind the original boss is a visible crack', () => {
  const f = ployFixture(); startPloy(f);
  f.geometry.playerX = f.geometry.bossX - T.behindMargin - 1; f.tick();
  assert.equal(f.controller.history.at(-1).result, 'evaded');
  assert.equal(f.controller.history.at(-1).reason, 'player-crossed-behind');
});
check('native rush crossing the player does not fabricate a player crack', () => {
  const f = ployFixture(); startPloy(f);
  f.controller.observe('pressure-ended', { attack: 'scare' }); f.tick();
  f.geometry.bossX = 700; f.controller.select(16);
  assert.equal(f.controller.history.length, 0);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].skill, 'shaftJet');
  f.geometry.playerX = 59; f.controller.current.stage='waiting'; f.tick();
  assert.equal(f.controller.history.at(-1).reason, 'player-crossed-behind');
});
check('setup Parry and real environmental hits count once as countered', () => {
  for (const [kind, data] of [['parry-success', {}], ['pressure-cancelled', { attack: 'scare', reason: 'parried' }],
    ['environment-energy-hit', { source: '吊箱', accelerated: true }], ['turret-energy-hit', { removed: .0003 }]]) {
    const f = ployFixture(); startPloy(f); f.controller.observe(kind, data);
    f.controller.observe(kind, data); assert.equal(f.controller.history.length, 1);
    assert.equal(f.controller.history[0].result, 'countered');
  }
});
check('zero primary-energy removal is not a turret counter', () => {
  const f = ployFixture('berserk'); startPloy(f);
  f.controller.observe('turret-energy-hit', { removed: 0 });
  assert.ok(f.controller.current); assert.equal(f.controller.failures, 0);
});
check('native cancels and unavailable or rejected spring abort without teaching a crack', () => {
  for (const mode of ['setup-cancel', 'spring-cancel', 'spring-unavailable', 'spring-rejected']) {
    const f = ployFixture(); startPloy(f);
    if (mode === 'setup-cancel') f.controller.observe('pressure-cancelled', { attack: 'scare', reason: 'outside-view' });
    else if (mode === 'spring-cancel') { const q = springPloy(f); f.controller.observe('shaft-jet-ended', { castId: q.castId, reason: 'region/view changed' }); }
    else { f.controller.observe('pressure-ended', { attack: 'scare' }); f.tick();
      if (mode === 'spring-unavailable') f.springAllowed = false; else f.accepted = false;
      assert.equal(f.controller.select(16), null); }
    assert.equal(f.controller.history.at(-1).result, 'aborted');
    assert.equal(f.controller.failures, 0); assert.equal(f.controller.consecutiveBreaks, 0);
  }
});
check('region exit, inspection/death and phase transition abort without a failure score', () => {
  for (const mode of ['region', 'inactive', 'phase']) {
    const f = ployFixture(); startPloy(f);
    if (mode === 'region') f.region = 'cargo'; else if (mode === 'inactive') f.inactive = true; else f.phase = null;
    f.tick(); assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
check('completed miss followed by inspection or region exit does not teach a crack', () => {
  for (const mode of ['inactive', 'region']) {
    const f = ployFixture(); startPloy(f); const q = springPloy(f);
    f.controller.observe('shaft-jet-ended', { castId: q.castId, reason: 'complete' });
    if (mode === 'inactive') f.inactive = true; else f.region = 'cargo';
    f.tick(); assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
check('a real final hit remains hit when native damage triggers synchronous death', () => {
  const f = ployFixture(); startPloy(f); const q = springPloy(f);
  f.controller.observe('player-hit', { castId: q.castId, amount: 100 });
  f.controller.observe('shaft-jet-ended', { castId: q.castId, reason: 'cancel' });
  f.inactive = true; f.tick(); assert.equal(f.controller.history.at(-1).result, 'hit');
  assert.equal(f.controller.failures, 0);
});
check('world-clock pause preserves active sequence and all countdowns', () => {
  const f = ployFixture(); startPloy(f); f.paused = true;
  const before = f.controller.snapshot(); for (let i = 0; i < 50; i++) f.tick();
  const after = f.controller.snapshot(); assert.equal(after.nextAt, before.nextAt);
  assert.equal(after.current.at, before.current.at); assert.equal(after.failures, before.failures);
  assert.equal(after.history.length, before.history.length);
});
check('sequence timeout releases control to normal attacks without a deadlock', () => {
  const f = ployFixture(); startPloy(f); f.tick(T.sequenceTimeout);
  assert.equal(f.controller.current, null); assert.equal(f.controller.history.at(-1).reason, 'sequence-timeout');
  assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.select(16), null);
});
check('native eligibility respects cooldown, rest, stun, gravity melee safety and Parry grace', () => {
  for (const path of ['nextScare', 'meleeSafeUntil', 'nextAttack', 'stunUntil', 'parryGraceUntil', 'jetReadyAt']) {
    const f = nativeFixture(); assert.equal(f.adapter.canSetup(1), true);
    if (path === 'jetReadyAt') f.p.shaftJet.readyAt = f.e.clock + 1;
    else if (path in f.p) f.p[path] = f.e.clock + 1; else f.e[path] = f.e.clock + 1;
    assert.equal(f.adapter.canSetup(1), false, path);
  }
});
check('native setup requires observed side, same layer, range and clear terrain', () => {
  for (const mode of ['side', 'feet', 'near', 'far', 'wall', 'view', 'region', 'busy', 'penetrating']) {
    const f = nativeFixture();
    if (mode === 'side') assert.equal(f.adapter.canSetup(-1), false);
    else {
      if (mode === 'feet') f.scene.player.body.bottom += 140;
      if (mode === 'near') f.scene.player.body.center.x = 370;
      if (mode === 'far') f.scene.player.body.center.x = 950;
      if (mode === 'wall') f.p.clearLine = () => false;
      if (mode === 'view') f.canAttack = false;
      if (mode === 'region') f.scene.player.body.center.x = 1500;
      if (mode === 'busy') f.busy = true;
      if (mode === 'penetrating') f.jetAllowed = false;
      assert.equal(f.adapter.canSetup(1), false, mode);
    }
  }
});
check('all native persistent hazards and turret fire reserve the layout slot', () => {
  for (const mode of ['field', 'barrier', 'airspace', 'overpressure', 'beam', 'shot', 'boss-turret', 'linking']) {
    const f = nativeFixture();
    if (mode === 'field') f.p.skills.fields.push({});
    if (mode === 'barrier') f.p.barrier.barrier = {};
    if (mode === 'airspace') f.airspaceBusy = true;
    if (mode === 'overpressure') f.overpressureBusy = true;
    if (mode === 'beam') f.scene.facilities.beams.push({});
    if (mode === 'shot') f.scene.facilities.shots.push({});
    if (mode === 'boss-turret') f.scene.facilities.turrets.push({ model: { owner: 'boss', state: 'ready' } });
    if (mode === 'linking') f.scene.facilities.turrets.push({ model: { owner: 'neutral', state: 'linking' } });
    assert.equal(f.adapter.canSelect(), false, mode); assert.equal(f.adapter.canSpring(), false, mode);
  }
});
check('inactive/pause states and replaced encounter cannot select through native adapter', () => {
  for (const mode of ['inspection', 'result', 'energy', 'overview', 'export', 'replacement']) {
    const f = nativeFixture();
    if (mode === 'inspection') f.scene.inspection = true;
    if (mode === 'result') f.e.result = 'defeat';
    if (mode === 'energy') f.e.energy.canAttack = false;
    if (mode === 'overview') f.scene.overviewOpen = true;
    if (mode === 'export') f.scene.exporting = true;
    if (mode === 'replacement') f.scene.encounter = {};
    assert.equal(f.adapter.canSelect(), false, mode);
  }
});
check('legacy casting preserves current-point targeting, native warnings and native cooldown results', () => {
  const f = nativeFixture(), restBefore = f.e.nextAttack;
  const beforeActors = JSON.stringify({ player: f.scene.player, boss: f.scene.boss });
  const scare = f.adapter.cast('scare', { x: 99999, y: -99999 }, 'ploy-test');
  assert.equal(scare.accepted, true); assert.deepEqual(scare.lockedTarget, { x: 500, y: 100 });
  f.p.action = null;
  const jet = f.adapter.cast('shaftJet', { x: 99999, y: -99999 }, 'ploy-test');
  assert.equal(jet.warningMs, 1800); assert.equal(jet.castId, 'shaft-native-1');
  assert.equal(f.p.shaftJet.action.columns[0].x, 500);
  assert.deepEqual(jet.lockedTarget,{x:500,y:200});
  assert.deepEqual(jet.lockedColumns,f.p.shaftJet.action.columns);
  assert.notEqual(jet.lockedColumns[0],f.p.shaftJet.action.columns[0]);
  jet.lockedColumns[0].x=800; assert.equal(f.p.shaftJet.action.columns[0].x,500);
  assert.equal(JSON.stringify({ player: f.scene.player, boss: f.scene.boss }), beforeActors);
  assert.deepEqual({ nextScare: f.p.nextScare, readyAt: f.p.shaftJet.readyAt, nextAttack: f.e.nextAttack }, { nextScare: f.e.clock + 8000, readyAt: f.e.clock + 30000, nextAttack: restBefore });
});
check('core adapter receives explicit skill/target/intent without mutating native skill objects', () => {
  const f = nativeFixture(), requests = [];
  const a = new NativeCunningAdapter(f.scene, { coreAdapter: { castBossSkill: request => {
    requests.push(request); return { accepted: false, reason: 'not-ready' }; } } });
  assert.deepEqual(a.cast('shaftJet', { x: 450, y: 90 }, 'ploy-x'), { accepted: false, reason: 'not-ready' });
  assert.deepEqual(requests[0], { skill: 'shaftJet', target: { x: 450, y: 90 }, intent: 'shaft-herding', sequenceId: 'ploy-x' });
  assert.equal(f.starts.length, 0); assert.equal(f.p.shaftJet.action, null);
});
check('installation is idempotent and emits exactly once through original log', () => {
  const f = nativeFixture(), originalSelect = f.p.selectAttack, originalLog = f.e.log;
  const first = installFullPortCunning(f.scene), second = installFullPortCunning(f.scene);
  assert.equal(first, second); assert.equal(f.scene.events.listenerCount('preupdate'), 1);
  f.scene.events.emit('preupdate'); f.e.clock = first.controller.nextAt;
  assert.equal(f.p.selectAttack(16), true);
  assert.equal(f.starts.filter(v => v === 'scare').length, 1);
  assert.equal(f.logs.filter(v => v.kind === 'ploy-start').length, 1);
  assert.equal(f.e.log('unrelated', {}), 'logged');
  first.destroy(); first.destroy(); assert.equal(f.p.selectAttack, originalSelect); assert.equal(f.e.log, originalLog);
  assert.equal(f.scene.events.listenerCount('preupdate'), 0); assert.equal(f.scene.cunning, undefined);
});
check('uninstall never overwrites wrappers installed by another system', () => {
  const f = nativeFixture(), installed = installFullPortCunning(f.scene);
  const select = f.p.selectAttack, log = f.e.log;
  const laterSelect = function(delta) { return select.call(this, delta); };
  const laterLog = function(kind, data) { return log.call(this, kind, data); };
  f.p.selectAttack = laterSelect; f.e.log = laterLog; installed.destroy();
  assert.equal(f.p.selectAttack, laterSelect); assert.equal(f.e.log, laterLog);
  assert.equal(f.p.selectAttack(16), 'native-selection'); assert.equal(f.starts.length, 0);
});
check('shutdown aborts once and R/new encounter gets clean evidence and listeners', () => {
  const f = nativeFixture(), installed = installFullPortCunning(f.scene);
  f.scene.events.emit('preupdate'); f.e.clock = installed.controller.nextAt; f.p.selectAttack(16);
  f.scene.events.emit('shutdown'); assert.equal(installed.controller.history.at(-1).result, 'aborted');
  assert.equal(installed.controller.failures, 0); assert.equal(f.scene.events.listenerCount('preupdate'), 0);
  const fresh = nativeFixture(); const next = installFullPortCunning(fresh.scene);
  assert.equal(next.controller.history.length, 0); assert.equal(next.controller.failures, 0);
  assert.equal(next.controller.consecutiveBreaks, 0); next.destroy();
});
check('bootstrap attaches only to ready formal scene and unregisters its game poll', () => {
  const f = nativeFixture(), events = new EventEmitter(); f.scene.ready = false;
  const game = { events, scene: { getScene: key => { assert.equal(key, 'FullPortScene'); return f.scene; } } };
  const stop = installCunningGame(game); events.emit('poststep'); assert.equal(f.scene.cunning, undefined);
  f.scene.ready = true; events.emit('poststep'); const first = f.scene.cunning;
  events.emit('poststep'); assert.equal(f.scene.cunning, first);
  stop(); assert.equal(events.listenerCount('poststep'), 0); first.destroy();
});

check('two cracks never invent a reverse direction from weak or unknown evidence', () => {
  const f=ployFixture(); startPloy(f); f.controller.end('evaded','fixture'); f.tick(T.intervals.II);
  startPloy(f); f.controller.end('countered','fixture'); f.tick(T.intervals.II);
  for(const profile of [null,{left:1,right:0},{left:4,right:4},{left:0,right:12}]){
    f.profile=profile; assert.equal(f.controller.select(16),null);
  }
  assert.equal(f.calls.length,2); assert.equal(f.controller.history.length,2);
});
check('strong actual opposite evidence can reverse a twice cracked herding ploy', () => {
  const f=ployFixture(); startPloy(f); f.controller.end('evaded','fixture'); f.tick(T.intervals.II);
  startPloy(f); f.controller.end('countered','fixture'); f.tick(T.intervals.II);
  f.profile={left:12,right:0}; f.geometry.playerX=-300;
  assert.equal(f.controller.select(16),true); assert.equal(f.controller.current.direction,-1);
  assert.equal(f.controller.history.length,2); assert.equal(f.calls.at(-1).skill,'scare');
  assert.equal(f.events.filter(v=>v.kind==='ploy-start').at(-1).direction,'left');
});

check('core Rush actual parry cancellation teaches one break before the following generic success', () => {
  const f=ployFixture(); f.castMode='core-guarded-request'; f.setupCastId='rush-actual-parry';
  const q=startPloy(f);
  f.controller.observe('pressure-cancelled',{attack:'scare',castId:q.setupCastId,reason:'parry'});
  f.controller.observe('parry-success',{});
  assert.equal(f.controller.current,null); assert.equal(f.controller.history.length,1);
  assert.equal(f.controller.history[0].result,'countered'); assert.equal(f.controller.consecutiveBreaks,1);
});
check('generic foreign or phantom Parry cannot settle a modern setup', () => {
  const f=ployFixture(); f.castMode='core-guarded-request'; f.setupCastId='rush-actual-parry';
  const q=startPloy(f);
  f.controller.observe('parry-success',{phantom:true});
  f.controller.observe('parry-success',{castId:'foreign'});
  f.controller.observe('pressure-cancelled',{attack:'scare',castId:'foreign',reason:'parry'});
  assert.equal(f.controller.current,q); assert.equal(f.controller.failures,0);
});
check('explicit preview hit cancellation and environment data cannot change a real ploy', () => {
  const f=ployFixture(); const q=startPloy(f);
  f.controller.observe('pressure-cancelled',{attack:'scare',reason:'parried',previewData:true});
  f.controller.observe('environment-energy-hit',{previewData:true});
  assert.equal(f.controller.current,q); assert.equal(f.controller.failures,0);
  springPloy(f);
  f.controller.observe('player-hit',{castId:q.castId,amount:100,previewData:true});
  assert.equal(q.hit,false);
});

check('owned core Rush EMP cancellation is one real counter without synthetic damage fields', () => {
  const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-emp-owned';
  const q = startPloy(f), nextAt = f.controller.nextAt;
  const event = {attack: 'scare', castId: q.setupCastId, reason: 'console-emp'};
  f.controller.observe('pressure-cancelled', event);
  f.controller.observe('pressure-cancelled', event);
  f.controller.observe('environment-energy-hit', {source: 'console-emp'});
  assert.equal(f.controller.current, null); assert.equal(f.controller.history.length, 1);
  assert.equal(f.controller.history[0].result, 'countered'); assert.equal(f.controller.history[0].reason, 'console-emp');
  assert.equal(f.controller.failures, 1); assert.equal(f.controller.consecutiveBreaks, 1);
  assert.equal(f.controller.nextAt, nextAt); assert.equal(Object.hasOwn(event, 'amount'), false);
  assert.equal(Object.hasOwn(event, 'removed'), false);
});
check('foreign missing or preview core Rush EMP cancellation does not settle the setup', () => {
  const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-emp-owned';
  const q = startPloy(f);
  for (const event of [
    {attack: 'scare', castId: 'foreign', reason: 'console-emp'},
    {attack: 'scare', reason: 'console-emp'},
    {attack: 'scare', castId: q.setupCastId, reason: 'console-emp', previewData: true},
    {attack: 'other', castId: q.setupCastId, reason: 'console-emp'}
  ]) f.controller.observe('pressure-cancelled', event);
  assert.equal(f.controller.current, q); assert.equal(f.controller.history.length, 0);
  assert.equal(f.controller.failures, 0); assert.equal(q.setupEnded, false);
});
check('legacy castless setup cancellation can abort but cannot invent an EMP counter', () => {
  const f = ployFixture(); startPloy(f);
  f.controller.observe('pressure-cancelled', {attack: 'scare', reason: 'console-emp'});
  assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  assert.equal(f.controller.consecutiveBreaks, 0);
});
check('owned shaft EMP terminal counters once without waiting for a later environment log', () => {
  const f = ployFixture(); startPloy(f); const q = springPloy(f), nextAt = f.controller.nextAt;
  f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'console-emp'});
  assert.equal(f.controller.history.at(-1).result, 'countered'); assert.equal(f.controller.history.at(-1).reason, 'console-emp');
  f.controller.observe('environment-energy-hit', {source: 'console-emp'}); f.tick();
  assert.equal(f.controller.history.length, 1); assert.equal(f.controller.failures, 1);
  assert.equal(f.controller.consecutiveBreaks, 1); assert.equal(f.controller.nextAt, nextAt);
});
check('foreign missing and preview shaft EMP terminals do not settle or teach a break', () => {
  const f = ployFixture(); startPloy(f); const q = springPloy(f);
  for (const event of [
    {castId: 'foreign', reason: 'console-emp'}, {reason: 'console-emp'},
    {castId: q.castId, reason: 'console-emp', previewData: true}
  ]) f.controller.observe('shaft-jet-ended', event);
  f.controller.observe('environment-energy-hit', {source: 'console-emp', previewData: true});
  assert.equal(f.controller.current, q); assert.equal(f.controller.history.length, 0);
  assert.equal(f.controller.failures, 0); assert.equal(q.hit, false);
});
check('actual positive shaft damage wins over the EMP terminal or immediate environment counter', () => {
  for (const first of ['terminal', 'environment']) {
    const f = ployFixture(); startPloy(f); const q = springPloy(f);
    f.controller.observe('player-hit', {castId: q.castId, amount: 90});
    if (first === 'terminal') f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'console-emp'});
    f.controller.observe('environment-energy-hit', {source: 'console-emp'});
    f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'console-emp'}); f.tick();
    assert.equal(f.controller.history.length, 1, first); assert.equal(f.controller.history[0].result, 'hit', first);
    assert.equal(f.controller.failures, 0, first); assert.equal(f.controller.consecutiveBreaks, 0, first);
  }
});
check('other native cancellations remain aborted and false hits cannot defeat EMP evidence', () => {
  for (const stage of ['setup', 'spring']) {
    const f = ployFixture(); f.castMode = 'core-guarded-request'; f.setupCastId = 'rush-other-reason';
    const q = startPloy(f);
    if (stage === 'setup') f.controller.observe('pressure-cancelled', {attack: 'scare', castId: q.setupCastId, reason: 'environment hit'});
    else {
      f.controller.observe('pressure-ended', {attack: 'scare', castId: q.setupCastId}); f.tick(); f.controller.select(16);
      f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'environment hit'});
    }
    assert.equal(f.controller.history.at(-1).result, 'aborted', stage); assert.equal(f.controller.failures, 0, stage);
  }
  const f = ployFixture(); startPloy(f); const q = springPloy(f);
  for (const event of [{castId: q.castId, amount: 0}, {castId: 'foreign', amount: 90},
    {castId: q.castId, amount: 90, previewData: true}]) f.controller.observe('player-hit', event);
  f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'console-emp'});
  assert.equal(f.controller.history.at(-1).result, 'countered'); assert.equal(f.controller.failures, 1);
});
check('installer keeps preview logs visible without passing them into the accepted-cast ledger', () => {
  const f = nativeFixture(), adapterEvents = [], controllerEvents = [], observations = [];
  class WatchingAdapter extends NativeCunningAdapter {
    observe(kind, data) { adapterEvents.push({kind, data}); }
  }
  const installed = installFullPortCunning(f.scene, {adapterClass: WatchingAdapter});
  const observe = installed.controller.observe.bind(installed.controller);
  installed.controller.observe = (kind, data) => { controllerEvents.push({kind, data}); observe(kind, data); };
  f.scene.events.on('boss-ai-observation', event => observations.push(event));
  const preview = {attack: 'slaughter', castId: 'owned', reason: 'console-emp', previewData: true};
  assert.equal(f.e.log('arsenal-cancelled', preview), 'logged');
  assert.equal(adapterEvents.length, 0); assert.equal(controllerEvents.length, 0);
  assert.equal(f.logs.at(-1).previewData, true); assert.equal(observations.at(-1).previewData, true);
  const real = {attack: 'slaughter', castId: 'owned', reason: 'console-emp'};
  f.e.log('arsenal-cancelled', real);
  assert.deepEqual(adapterEvents, [{kind: 'arsenal-cancelled', data: real}]);
  assert.deepEqual(controllerEvents, adapterEvents); assert.equal(observations.length, 2); installed.destroy();
});
check('nonfinite and nonpositive shaft damage cannot override the real EMP counter', () => {
  for (const amount of [NaN, Infinity, -Infinity, 0, -90]) {
    const f = ployFixture(); startPloy(f); const q = springPloy(f);
    f.controller.observe('player-hit', {castId: q.castId, amount}); assert.equal(q.hit, false);
    f.controller.observe('shaft-jet-ended', {castId: q.castId, reason: 'console-emp'});
    assert.equal(f.controller.history.at(-1).result, 'countered'); assert.equal(f.controller.failures, 1);
  }
});
console.log(`${passed} passed, ${failed} failed; pure fixtures only, actual player acceptance required.`);
if (failed) process.exitCode = 1;
