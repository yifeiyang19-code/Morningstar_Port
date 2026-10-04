// Pure contract tests with explicit core stubs. These are not gameplay evidence.
import assert from 'node:assert/strict';
import CutRetreatController from '../src/Systems/boss-ai/CutRetreat.js';

let checks = 0;
function check(name, run) { run(); checks++; console.log('PASS ' + name); }
function fixture() {
  const f = {time: 1000, phase: 'II', region: 'bridge', inactive: false, paused: false,
    capability: ['targeted-fracture'], fractureGate: true, slaughterGate: true,
    castAccepted: true, casts: [], events: [], serial: 0, bridgeRevision: 7,
    player: {left: 1000, right: 1034, feet: 128, grounded: true},
    rear: {confirmed: true, live: true, rootId: 'bridge-main', left: 200, right: 900, y: 128},
    live: [{rootId: 'bridge-main', left: 0, right: 1500, y: 128, live: true}],
    approach: {confirmed: true, physical: true, routeId: 'physical-walk-1', rootId: 'bridge-main', direction: 'right', intervals: [{rootId: 'bridge-main', left: 0, right: 1000, y: 128}]},
    contextOverride: {}, snapshotOverride: {}, routeOverride: {}, castOverride: {}};
  const route = () => ({confirmed: true, reachable: true, routeId: 'proven-exit-1', revision: f.bridgeRevision, checkedAt: f.time, ...f.routeOverride});
  f.adapter = {
    now: () => f.time, phase: () => f.phase, region: () => f.region,
    inactive: () => f.inactive, paused: () => f.paused, capabilities: () => f.capability,
    readCutRetreatContext: () => ({checkedAt: f.time, revision: f.bridgeRevision, score: 1,
      player: f.player, approach: f.approach, rear: f.rear, liveIntervals: f.live,
      remainingRoute: route(), ...f.contextOverride}),
    readBridgeSnapshot: rootId => ({rootId, checkedAt: f.time, revision: f.bridgeRevision,
      player: f.player, liveIntervals: f.live, remainingRoute: route(), ...f.snapshotOverride}),
    canStartSkill: skill => skill === 'fracture' ? f.fractureGate : f.slaughterGate,
    castSkill(request) {
      f.casts.push(structuredClone(request));
      if (!f.castAccepted) return {accepted: false, reason: 'native-rejected'};
      const warningMs = request.skill === 'fracture' ? 1800 : 1600;
      return {accepted: true, castId: request.skill + '-' + (++f.serial),
        lockedTarget: request.skill === 'fracture' ? {...request.target} : {x: 1017, y: 93},
        warningMs, normalWarningMs: warningMs, ...f.castOverride};
    }
  };
  f.controller = new CutRetreatController(f.adapter, {emit: (kind, data) => f.events.push({kind, ...data})});
  f.start = (sequenceId = 'main-sequence-1') => f.controller.start({sequenceId, frequencyGranted: true});
  f.cut = ({left = 200, right = 900, castId = f.controller.current?.fractureCastId, rootId = 'bridge-main', removed = right - left} = {}) => {
    f.bridgeRevision++;
    f.live = f.live.flatMap(row => row.right <= left || row.left >= right ? [row] : [
      ...(row.left < left ? [{...row, right: left}] : []),
      ...(row.right > right ? [{...row, left: right}] : [])
    ]);
    return f.controller.observe('fracture-cut', {castId, rootId, left, right, removed});
  };
  f.endSetup = () => f.controller.observe('fracture-ended', {castId: f.controller.current?.fractureCastId, rootId: 'bridge-main', reason: 'complete', removed: 700});
  f.spring = () => { assert(f.start().started); assert(f.cut()); assert(f.endSetup()); assert(f.controller.update()); };
  return f;
}

check('missing targeted fracture capability is blocked and leaves single selection available', () => {
  const f = fixture();
  f.capability = [];
  assert.equal(f.controller.candidate().reason, 'targeted-fracture-not-supported');
  assert.deepEqual(f.start(), {started: false, consumed: false, reason: 'targeted-fracture-not-supported'});
  assert.equal(f.casts.length, 0);
  assert.equal(f.events.length, 0);
  assert.equal(new CutRetreatController({}).candidate().eligible, false);
});
check('phase I, inspection, pause and wrong region cannot start a ploy', () => {
  for (const mode of ['phase', 'inactive', 'paused', 'region']) {
    const f = fixture();
    if (mode === 'phase') f.phase = 'I';
    if (mode === 'inactive') f.inactive = true;
    if (mode === 'paused') f.paused = true;
    if (mode === 'region') f.region = 'cargo';
    assert.equal(f.start().started, false, mode);
    assert.equal(f.casts.length, 0, mode);
  }
});
check('real physical approach, supported player, rear and remaining route are all mandatory', () => {
  for (const mode of ['approach', 'physical', 'root', 'route', 'grounded', 'live', 'score', 'stale', 'revision']) {
    const f = fixture();
    if (mode === 'approach') f.approach = null;
    if (mode === 'physical') f.approach.physical = false;
    if (mode === 'root') f.approach.rootId = 'other-root';
    if (mode === 'route') f.routeOverride.reachable = false;
    if (mode === 'grounded') f.player.grounded = false;
    if (mode === 'live') f.live = [];
    if (mode === 'score') f.contextOverride.score = undefined;
    if (mode === 'stale') f.contextOverride.checkedAt = f.time - 251;
    if (mode === 'revision') f.routeOverride.revision = -1;
    assert.equal(f.start().started, false, mode);
    assert.equal(f.casts.length, 0, mode);
  }
});
check('plain moves and Blink paths never substitute for a physical approach proof', () => {
  const f = fixture();
  f.approach = {direction: 'right', moveCount: 99, blinkPath: [0, 1000]};
  assert.equal(f.start().started, false);
  assert.equal(f.casts.length, 0);
});
check('target must be behind the full player body and covered by actual prior traversal', () => {
  const f = fixture();
  f.rear.right = 1010;
  assert.equal(f.start().reason, 'rear-bridge-unverified');
  f.approach.intervals[0].right = 1100;
  assert.equal(f.start().reason, 'target-not-behind');
});
check('caller must grant the shared frequency; controller has no private interval clock', () => {
  const f = fixture();
  assert.equal(f.controller.candidate().eligible, true);
  assert.equal(f.controller.start({sequenceId: 's'}).reason, 'shared-frequency-not-granted');
  assert.equal(f.controller.start({frequencyGranted: true}).started, false);
  assert.equal(f.casts.length, 0);
  const started = f.start();
  assert.equal(started.started, true);
  assert.equal(started.consumed, true);
  assert.equal(f.casts[0].intent, 'cut-retreat');
  assert.equal(f.casts[0].sequenceId, 'main-sequence-1');
  assert.equal(f.controller.snapshot().nextAt, undefined);
});
check('start rechecks the live candidate after an earlier preview becomes stale', () => {
  const f = fixture();
  assert(f.controller.candidate().eligible);
  f.live = [{rootId: 'bridge-main', left: 901, right: 1500, y: 128, live: true}];
  assert.equal(f.start().started, false);
  assert.equal(f.casts.length, 0);
});
check('native rejection preserves single selection; accepted bad ack is never edited or recast', () => {
  const rejected = fixture();
  rejected.castAccepted = false;
  assert.equal(rejected.start().consumed, false);
  assert.equal(rejected.events.length, 0);
  for (const mode of ['warning', 'root', 'castId']) {
    const f = fixture();
    if (mode === 'warning') f.castOverride.warningMs = 1799;
    if (mode === 'root') f.castOverride.lockedTarget = {...f.rear, rootId: 'other'};
    if (mode === 'castId') f.castOverride.castId = undefined;
    const before = structuredClone(f.rear);
    const result = f.start();
    assert.equal(result.started, false, mode);
    assert.equal(result.consumed, true, mode);
    assert.equal(f.casts.length, 1, mode);
    assert.deepEqual(f.rear, before, mode);
    assert.equal(f.events.length, 0, mode);
  }
});
check('warning and firing are not cut evidence or permission to spring', () => {
  const f = fixture();
  f.start();
  f.controller.observe('fracture-warning', {castId: 'fracture-1'});
  f.controller.observe('fracture-fired', {castId: 'fracture-1'});
  assert.equal(f.controller.update(), false);
  assert.equal(f.casts.length, 1);
  assert.equal(f.events.filter(event => event.id === 'A-S-3').length, 0);
});
check('positive cut needs the same cast and root plus actual removed live geometry', () => {
  const f = fixture();
  f.start();
  const event = {castId: 'fracture-1', rootId: 'bridge-main', left: 200, right: 900, removed: 700};
  for (const override of [{castId: 'other'}, {rootId: 'other'}, {removed: 0}, {removed: 900}, {left: 1000, right: 1200}]) assert.equal(f.controller.observe('fracture-cut', {...event, ...override}), false);
  assert.equal(f.controller.observe('fracture-cut', event), false, 'bridge still exists');
  assert.equal(f.events.filter(row => row.id === 'A-S-3').length, 0);
  assert(f.cut());
  assert.equal(f.events.filter(row => row.id === 'A-S-3').length, 1);
});
check('a stale or invalid post-cut route proof cannot trigger an assist or spring', () => {
  for (const mode of ['time', 'revision', 'reachable', 'player']) {
    const f = fixture();
    f.start();
    if (mode === 'time') f.snapshotOverride.checkedAt = f.time - 251;
    if (mode === 'revision') f.routeOverride.revision = -1;
    if (mode === 'reachable') f.routeOverride.reachable = false;
    if (mode === 'player') f.player.left = 100;
    assert.equal(f.cut(), false, mode);
    f.endSetup();
    assert.equal(f.controller.update(), false, mode);
    assert.equal(f.casts.length, 1, mode);
  }
});
check('progressive real chunks announce once and full completion must precede spring', () => {
  const f = fixture();
  f.start();
  for (let left = 200; left < 900; left += 80) assert(f.cut({left, right: Math.min(900, left + 80)}));
  assert.equal(f.events.filter(row => row.id === 'A-S-3').length, 1);
  assert.equal(f.controller.update(), false);
  assert.equal(f.casts.length, 1);
  assert(f.endSetup());
  assert(f.controller.update());
  assert.equal(f.casts[1].skill, 'slaughter');
  assert.equal(f.casts[1].target, undefined);
  assert.equal(f.events.filter(row => row.kind === 'ploy-spring')[0].warningMs, 1600);
});
check('partial or cancellation flushes never masquerade as the whole rear cut', () => {
  const f = fixture();
  f.start();
  f.cut({left: 200, right: 280});
  f.controller.observe('fracture-ended', {castId: 'fracture-1', rootId: 'bridge-main', reason: 'complete', removed: 80});
  f.controller.update();
  assert.equal(f.casts.length, 1);
  assert.equal(f.events.at(-1).result, 'aborted');
  const cancelled = fixture();
  cancelled.start();
  cancelled.cut();
  cancelled.controller.observe('fracture-ended', {castId: 'fracture-1', rootId: 'bridge-main', reason: 'environment hit', removed: 700});
  assert.equal(cancelled.events.at(-1).result, 'aborted');
});
check('the unchanged native slaughter gate can delay spring without changing any cooldown', () => {
  const f = fixture();
  f.start();
  f.cut();
  f.endSetup();
  f.slaughterGate = false;
  assert.equal(f.controller.update(), false);
  assert.equal(f.casts.length, 1);
  assert.equal(f.controller.current.stage, 'setup');
  f.slaughterGate = true;
  assert(f.controller.update());
  assert.equal(f.casts.length, 2);
  f.controller.update();
  assert.equal(f.casts.length, 2);
});
check('shortened phantom warning is not accepted as a spring and native skill is not retried', () => {
  const f = fixture();
  f.start();
  f.cut();
  f.endSetup();
  f.castOverride.warningMs = 1599;
  assert.equal(f.controller.update(), false);
  assert.equal(f.events.at(-1).result, 'aborted');
  assert.equal(f.casts.length, 2);
  assert.equal(f.controller.current, null);
});
check('hit and completion require actual spring cast, and one Parry keeps six-slash spring alive', () => {
  const f = fixture();
  f.spring();
  const castId = f.controller.current.springCastId;
  assert.equal(f.controller.observe('player-hit', {castId: 'other', amount: 90}), false);
  f.controller.observe('arsenal-projectile-parried', {castId});
  assert.equal(f.controller.current.stage, 'spring');
  f.controller.observe('player-hit', {castId, amount: 90});
  assert.equal(f.controller.observe('arsenal-ended', {attack: 'slaughter'}), false);
  f.controller.observe('arsenal-ended', {castId, attack: 'slaughter'});
  assert.equal(f.events.at(-1).result, 'hit');
  assert.equal(f.controller.consecutiveBreaks, 0);
});
check('successful evasion lowers score and failures halve with the existing 60 second memory', () => {
  const f = fixture();
  f.spring();
  f.controller.observe('arsenal-ended', {castId: f.controller.current.springCastId, attack: 'slaughter'});
  assert.equal(f.events.at(-1).result, 'evaded');
  assert.equal(f.controller.failures, 1);
  f.time += 60000;
  f.controller.update();
  assert.equal(f.controller.failures, .5);
});
check('two consecutive counters block this ploy so the shared scheduler can choose another', () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) {
    assert(f.start('shared-' + i).started);
    f.controller.observe('environment-energy-hit', {source: 'real-cargo-hit'});
    assert.equal(f.events.at(-1).result, 'countered');
  }
  assert.equal(f.controller.candidate().reason, 'adaptation-required');
  assert.equal(f.start().consumed, false);
  assert.equal(f.casts.length, 2);
});
check('zero turret removal and inspector events cannot fake a successful counter', () => {
  const f = fixture();
  f.start();
  assert.equal(f.controller.observe('turret-energy-hit', {removed: 0}), false);
  assert.equal(f.controller.current.stage, 'setup');
  f.inactive = true;
  assert.equal(f.controller.observe('environment-energy-hit'), false);
  assert.equal(f.events.at(-1).result, 'aborted');
  assert.equal(f.controller.failures, 0);
});
check('region, phase and timeout cancellation do not count as breaks', () => {
  for (const mode of ['region', 'phase', 'timeout']) {
    const f = fixture();
    f.start();
    if (mode === 'region') f.region = 'cargo';
    if (mode === 'phase') f.phase = 'III';
    if (mode === 'timeout') f.time += 18000;
    f.controller.update();
    assert.equal(f.events.at(-1).result, 'aborted', mode);
    assert.equal(f.controller.failures, 0, mode);
  }
});
check('leftward rear proof works without reflecting any skill geometry', () => {
  const f = fixture();
  f.player = {left: 100, right: 134, feet: 128, grounded: true};
  f.approach.direction = 'left';
  assert(f.start().started);
  assert.equal(f.casts[0].target.left, 200);
  assert.equal(f.casts[0].target.right, 900);
  assert.equal(f.events[0].direction, 'left');
});
check('retry clears evidence and penalties; shutdown is idempotent and cannot cast', () => {
  const f = fixture();
  f.start();
  f.controller.observe('environment-energy-hit');
  f.controller.reset();
  assert.equal(f.controller.failures, 0);
  assert.equal(f.controller.history.length, 0);
  assert(f.start().started);
  f.controller.destroy();
  const eventCount = f.events.length, castCount = f.casts.length;
  f.controller.destroy();
  f.controller.update();
  assert.equal(f.controller.candidate().reason, 'destroyed');
  assert.equal(f.events.length, eventCount);
  assert.equal(f.casts.length, castCount);
});
check('result listeners can synchronously destroy the controller without a second result', () => {
  const f = fixture();
  const originalEmit = f.controller.emit;
  f.controller.emit = (kind, data) => {
    originalEmit(kind, data);
    if (kind === 'ploy-result') f.controller.destroy();
  };
  f.start();
  f.controller.observe('environment-energy-hit');
  assert.equal(f.events.filter(row => row.kind === 'ploy-result').length, 1);
  assert.equal(f.controller.failures, 1);
  assert.equal(f.controller.current, null);
  assert.equal(f.controller.destroyed, true);
});

console.log(`Cut retreat: ${checks} pure contract checks passed; no native adapter or gameplay fixture used.`);
