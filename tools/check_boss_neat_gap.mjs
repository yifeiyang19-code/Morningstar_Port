// Pure contracts only: no native adapter, browser input or gameplay acceptance.
import assert from 'node:assert/strict';
import NeatGapController, {neatGapIntervals, neatGapTrajectoryPasses} from '../src/Systems/boss-ai/NeatGap.js';

let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
function fixture() {
  const f = {time: 1000, phase: 'II', region: 'west', inactive: false, paused: false, revision: 7,
    capabilities: ['verified-neat-gap', 'targeted-shaftJet', 'targeted-scare'],
    setupGate: true, springGate: true, cleared: false, accept: true, serial: 0, casts: [], events: [],
    player: {left: 50, right: 84, top: 930, feet: 1000, grounded: true, observed: true, source: 'physics', previewData: false},
    profile: {confirmed: true, observed: true, source: 'observed-events', direction: 'right', score: 1, effectiveSamples: 6, share: .9},
    columns: [{id: 'a', x: 300, width: 180, topY: 400, bottomY: 1200}, {id: 'b', x: 675, width: 180, topY: 500, bottomY: 1200}, {id: 'c', x: 1050, width: 180, topY: 400, bottomY: 1200}],
    contextOverride: {}, proofOverride: {}, setupOverride: {}, springOverride: {}, mutateOnCast: null};
  const proof = extra => ({confirmed: true, checkedAt: f.time, revision: f.revision, ...extra});
  const routes = () => [proof({reachable: true, safe: true, routeId: 'left-walk', destination: {left: -100, right: -66, top: 930, feet: 1000}}),
    proof({reachable: true, safe: true, routeId: 'right-walk', destination: {left: 1300, right: 1334, top: 930, feet: 1000}})];
  f.adapter = {
    now: () => f.time, phase: () => f.phase, region: () => f.region, inactive: () => f.inactive, paused: () => f.paused,
    capabilities: () => f.capabilities,
    readNeatGapContext: () => ({...proof(), player: f.player, profile: f.profile,
      support: proof({standing: f.player.grounded}), bodyClear: proof({clear: true}), safeRoutes: routes(),
      shaftTarget: proof({x: 300, y: 1000}), ...f.contextOverride}),
    readNeatGapProof: request => ({...proof(), castId: request.castId, columnsSignature: request.columnsSignature,
      support: proof({standing: true}), bodyClear: proof({clear: true}), safeRoutes: routes(), ...f.proofOverride}),
    canStartSkill: skill => skill === 'shaftJet' ? f.setupGate : f.springGate,
    isCastCleared: () => f.cleared,
    castSkill(request) {
      f.casts.push(structuredClone(request));
      if (!f.accept) return {accepted: false, reason: 'native-gate'};
      const castId = request.skill + '-' + (++f.serial), warningMs = request.skill === 'shaftJet' ? 1800 : 800;
      const ack = {accepted: true, castId, warningMs, normalWarningMs: warningMs, mode: 'core-guarded-request'};
      if (request.skill === 'shaftJet') Object.assign(ack, {lockedColumns: f.columns}, f.setupOverride);
      else Object.assign(ack, {actualAction: {confirmed: true, source: 'actual-rush-warning', castId,
        x: 100, y: 1000, targetX: request.target.x, targetY: request.target.y, dx: 1, dy: 0, range: 1800}}, f.springOverride);
      f.mutateOnCast?.(request, ack);
      return ack;
    }
  };
  f.controller = new NeatGapController(f.adapter, {emit: (kind, data) => f.events.push({kind, ...data})});
  f.start = (sequenceId = 'shared-main-1') => f.controller.start({sequenceId, frequencyGranted: true});
  f.enter = () => {
    const gap = f.controller.current.gap, h = f.player.feet - f.player.top, w = f.player.right - f.player.left;
    f.player = {...f.player, left: gap.x - w / 2, right: gap.x + w / 2, top: gap.feet - h, feet: gap.feet};
    return f.controller.update();
  };
  f.endSetup = () => f.controller.observe('shaft-jet-ended', {castId: f.controller.current.setupCastId, reason: 'complete'});
  f.spring = () => {assert(f.start().started); assert.equal(f.enter(), false); assert(f.endSetup()); f.cleared = true; assert(f.controller.update());};
  return f;
}

check('missing proof and targeted capabilities remain blocked without consuming a single skill', () => {
  const f = fixture(); f.capabilities = [];
  assert.equal(f.start().reason, 'neat-gap-interface-unavailable');
  assert.equal(f.casts.length, 0); assert.equal(f.events.length, 0);
  assert.equal(new NeatGapController({}).candidate().eligible, false);
});
check('phase I, unknown phase, inspection, pause and other regions never start the west subset', () => {
  for (const mode of ['I', 'unknown', 'inactive', 'paused', 'cargo']) {
    const f = fixture();
    if (mode === 'I' || mode === 'unknown') f.phase = mode;
    if (mode === 'inactive') f.inactive = true;
    if (mode === 'paused') f.paused = true;
    if (mode === 'cargo') f.region = mode;
    assert.equal(f.start().started, false, mode); assert.equal(f.casts.length, 0, mode);
  }
});
check('actual observed direction, samples, share and a score are mandatory', () => {
  for (const fields of [{confirmed: false}, {observed: false}, {source: 'guessed-input'}, {direction: 'unknown'}, {score: undefined}, {score: .59}, {effectiveSamples: 2.49}, {share: .64}]) {
    const f = fixture(); Object.assign(f.profile, fields);
    assert.equal(f.start().started, false, JSON.stringify(fields)); assert.equal(f.casts.length, 0);
  }
});
check('support, full body space, revision and fresh physical geometry cannot be guessed', () => {
  for (const mode of ['support', 'clear', 'revision', 'stale', 'future', 'preview', 'physical', 'grounded', 'target']) {
    const f = fixture();
    if (mode === 'support') f.contextOverride.support = {confirmed: false};
    if (mode === 'clear') f.contextOverride.bodyClear = {confirmed: false};
    if (mode === 'revision') f.contextOverride.revision = -1;
    if (mode === 'stale') f.contextOverride.checkedAt = f.time - 251;
    if (mode === 'future') f.contextOverride.checkedAt = f.time + 1;
    if (mode === 'preview') f.player.previewData = true;
    if (mode === 'physical') f.player.source = 'inspector';
    if (mode === 'grounded') f.player.grounded = false;
    if (mode === 'target') f.contextOverride.shaftTarget = {confirmed: true, x: 300, y: 1000, revision: -1, checkedAt: f.time};
    assert.equal(f.start().started, false, mode); assert.equal(f.casts.length, 0, mode);
  }
});
check('two distinct verified reachable routes are required before consuming frequency', () => {
  for (const rows of [[], [{confirmed: true}], [
    {confirmed: true, reachable: true, safe: true, routeId: 'same', revision: 7, checkedAt: 1000, destination: {left: -100, right: -66, top: 930, feet: 1000}},
    {confirmed: true, reachable: true, safe: true, routeId: 'same', revision: 7, checkedAt: 1000, destination: {left: 1300, right: 1334, top: 930, feet: 1000}}]]) {
    const f = fixture(); f.contextOverride.safeRoutes = rows;
    assert.equal(f.start().started, false); assert.equal(f.casts.length, 0);
  }
});
check('shared scheduler grant is mandatory and no private interval is created', () => {
  const f = fixture();
  assert(f.controller.candidate().eligible);
  assert.equal(f.controller.start({sequenceId: 's'}).reason, 'shared-frequency-not-granted');
  assert.equal(f.controller.start({frequencyGranted: true}).consumed, false);
  assert.equal(f.casts.length, 0);
  assert(f.start().started); assert.equal(f.casts[0].intent, 'neat-gap');
  assert.equal(f.casts[0].sequenceId, 'shared-main-1');
  assert.equal(f.controller.snapshot().nextAt, undefined);
});
check('native refusal leaves normal selection available and accepted bad acknowledgements are not edited or retried', () => {
  const rejected = fixture(); rejected.accept = false;
  assert.deepEqual(rejected.start(), {started: false, consumed: false, reason: 'native-gate'});
  assert.equal(rejected.events.length, 0);
  for (const override of [{mode: 'legacy-current-position'}, {castId: undefined}, {warningMs: 1799}, {lockedColumns: []}, {lockedColumns: [{id: 'bad', x: NaN}]}]) {
    const f = fixture(); f.setupOverride = override;
    const before = structuredClone(f.columns), result = f.start();
    assert.equal(result.started, false); assert.equal(result.consumed, true);
    assert.equal(f.casts.length, 1); assert.deepEqual(f.columns, before); assert.equal(f.events.length, 0);
  }
});
check('gaps come from actual accepted columns and retain exact native widths and heights', () => {
  const f = fixture(), before = structuredClone(f.columns);
  assert(f.start().started);
  assert.deepEqual(f.controller.current.gap, {id: 'a:b', left: 390, right: 585, feet: 1000, top: 930, bodyWidth: 34, x: 487.5, y: 1000});
  assert.deepEqual(f.columns, before);
  assert.equal(f.events[0].assistLineId, 'A-S-4');
  assert.equal(f.events[0].setupSkill, 'shaftJet');
  assert.equal(f.events[0].warningMs, 1800);
});
check('partial-height or a third overlapping column cannot form a false safe gap', () => {
  const f = fixture();
  const tall = structuredClone(f.columns);
  tall.push({id: 'wide', x: 250, width: 800, topY: 800, bottomY: 1100});
  assert.equal(neatGapIntervals(tall, f.player, 'right').some(g => g.id === 'a:b'), false);
  const short = [{...f.columns[0], topY: 970}, f.columns[1]];
  assert.equal(neatGapIntervals(short, f.player, 'right').length, 0);
});
check('narrow spaces and an already occupied gap are not treated as a new entry opportunity', () => {
  const f = fixture();
  const widePlayer = {...f.player, right: f.player.left + 200};
  assert.equal(neatGapIntervals(f.columns, widePlayer, 'right').length, 0);
  f.columns = f.columns.slice(0, 2);
  f.player = {...f.player, left: 470.5, right: 504.5};
  const result = f.start(); assert.equal(result.started, false); assert.equal(result.consumed, true);
});
check('post-cast geometry changes keep the accepted native skill single rather than starting a stale ploy', () => {
  const f = fixture(); f.mutateOnCast = () => f.revision++;
  const result = f.start();
  assert.equal(result.started, false); assert.equal(result.consumed, true);
  assert.equal(f.events.length, 0); assert.equal(f.casts.length, 1);
});
check('gap proof must match actual column signature, cast, revision and two hazard-safe destinations', () => {
  for (const override of [{castId: 'other'}, {columnsSignature: 'fake'}, {revision: -1}, {checkedAt: 749},
    {safeRoutes: [
      {confirmed: true, reachable: true, safe: true, routeId: 'a', revision: 7, checkedAt: 1000, destination: {left: 290, right: 324, top: 930, feet: 1000}},
      {confirmed: true, reachable: true, safe: true, routeId: 'b', revision: 7, checkedAt: 1000, destination: {left: 660, right: 694, top: 930, feet: 1000}}]}]) {
    const f = fixture(); f.proofOverride = override;
    const result = f.start(); assert.equal(result.started, false); assert.equal(result.consumed, true);
    assert.equal(f.events.length, 0);
  }
});
check('warning, setup damage or its full end alone cannot substitute for actual entry', () => {
  const f = fixture(); f.start();
  f.controller.observe('shaft-jet-warning', {castId: 'shaftJet-1'});
  f.controller.observe('player-hit', {castId: 'shaftJet-1', amount: 300});
  f.endSetup(); f.cleared = true;
  assert.equal(f.controller.update(), false); assert.equal(f.casts.length, 1);
  assert.equal(f.controller.current.hit, false);
});
check('entering with only part of the player body is insufficient', () => {
  const f = fixture(); f.start(); f.player = {...f.player, left: 380, right: 414};
  f.endSetup(); f.cleared = true;
  assert.equal(f.controller.update(), false); assert.equal(f.controller.current.entered, false);
  f.enter(); assert.equal(f.casts.length, 2);
});
check('complete matching setup event, clear damage slot and the original rush gate are all necessary', () => {
  const f = fixture(); f.start(); f.enter();
  assert.equal(f.controller.observe('shaft-jet-ended', {castId: 'other', reason: 'complete'}), false);
  assert.equal(f.controller.update(), false);
  f.endSetup(); assert.equal(f.controller.update(), false); assert.equal(f.casts.length, 1);
  f.cleared = true; f.springGate = false; assert.equal(f.controller.update(), false);
  f.springGate = true; assert(f.controller.update()); assert.equal(f.casts.length, 2);
  f.controller.update(); assert.equal(f.casts.length, 2);
});
check('a player who leaves the gap cannot trigger the waiting spring merely from earlier entry', () => {
  const f = fixture(); f.start(); f.enter(); f.player = {...f.player, left: -100, right: -66};
  f.endSetup(); f.cleared = true;
  assert.equal(f.controller.update(), false); assert.equal(f.casts.length, 1);
});
check('real aim base is kept separate and spring uses the actual native lock', () => {
  const f = fixture(); f.spring();
  assert.equal(f.casts[1].skill, 'scare');
  assert.deepEqual(f.casts[1].target, {x: 487.5, y: 1000});
  const event = f.events.find(row => row.kind === 'ploy-spring');
  assert.deepEqual(event.target, {x: 487.5, y: 1000});
  assert.equal(event.warningMs, 800);
});
check('a correct requested base cannot hide a wrong actual lock or trajectory', () => {
  for (const change of [{targetX: 650}, {targetY: 850}, {dx: -1}, {dy: .3}, {range: 100}, {confirmed: false}, {source: 'requested-aim-base'}]) {
    const f = fixture(); f.start(); f.enter(); f.endSetup(); f.cleared = true;
    f.mutateOnCast = (request, ack) => {if (request.skill === 'scare') Object.assign(ack.actualAction, change);};
    assert.equal(f.controller.update(), false, JSON.stringify(change));
    assert.equal(f.casts.length, 2); assert.equal(f.controller.current, null);
    assert.equal(f.events.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
    f.controller.update(); assert.equal(f.casts.length, 2);
  }
});
check('actual ray proof refuses a foreign cast and cannot assume range from the request', () => {
  const gap = {left: 390, right: 585, top: 930, feet: 1000};
  const action = {confirmed: true, source: 'actual-rush-warning', castId: 'r', x: 100, y: 1000, targetX: 487.5, targetY: 1000, dx: 1, dy: 0, range: 1800};
  assert(neatGapTrajectoryPasses(action, gap, 'r'));
  assert.equal(neatGapTrajectoryPasses(action, gap, 'other'), false);
  assert.equal(neatGapTrajectoryPasses({...action, range: undefined}, gap, 'r'), false);
});
check('only actual positive spring-cast damage and matching completion produce hit', () => {
  const f = fixture(); f.spring(); const castId = f.controller.current.springCastId;
  assert.equal(f.controller.observe('player-hit', {castId: 'other', amount: 125}), false);
  assert.equal(f.controller.observe('player-hit', {castId, amount: 0}), false);
  assert.equal(f.controller.observe('rush-contact', {castId, amount: 0}), false);
  assert.equal(f.controller.observe('rush-end', {castId: 'other', reason: 'complete'}), false);
  assert(f.controller.observe('rush-hit', {castId, amount: 125}));
  assert(f.controller.observe('rush-end', {castId, reason: 'complete'}));
  assert.equal(f.events.at(-1).result, 'hit'); assert.equal(f.controller.failures, 0);
  assert.equal(f.controller.observe('pressure-ended', {castId, attack: 'scare'}), false);
  assert.equal(f.events.filter(row => row.kind === 'ploy-result').length, 1);
});
check('jumping after spring remains a real completed evasion and memory halves after sixty world seconds', () => {
  const f = fixture(); f.spring(); const castId = f.controller.current.springCastId;
  f.player = {...f.player, grounded: false, top: 730, feet: 800};
  assert(f.controller.observe('rush-end', {castId, reason: 'complete'}));
  assert.equal(f.events.at(-1).result, 'evaded'); assert.equal(f.controller.failures, 1);
  f.time += 60000; f.controller.candidate(); assert.equal(f.controller.failures, .5);
});
check('two real rush Parry cancellations suppress this ploy for shared-scheduler adaptation', () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) {
    f.player = {...f.player, left: 50, right: 84};
    f.spring(); const castId = f.controller.current.springCastId;
    f.controller.observe('rush-end', {castId, reason: 'parry'});
    assert.equal(f.events.at(-1).result, 'countered');
  }
  assert.equal(f.controller.candidate().reason, 'adaptation-required');
  assert.equal(f.start().consumed, false);
});
check('timeout, revision, region, phase and native cancellation never fabricate a break', () => {
  for (const mode of ['timeout', 'revision', 'region', 'phase', 'cancel']) {
    const f = fixture(); f.start();
    if (mode === 'timeout') f.time += 18000;
    if (mode === 'revision') f.revision++;
    if (mode === 'region') f.region = 'cargo';
    if (mode === 'phase') f.phase = 'III';
    if (mode === 'cancel') f.controller.observe('shaft-jet-ended', {castId: 'shaftJet-1', reason: 'outside-view'});
    else f.controller.update();
    assert.equal(f.events.at(-1).result, 'aborted', mode); assert.equal(f.controller.failures, 0, mode);
  }
});
check('zero turret removal is not a counter, while a genuine environment result is', () => {
  const f = fixture(); f.start();
  assert.equal(f.controller.observe('turret-energy-hit', {removed: 0}), false);
  assert(f.controller.current);
  assert(f.controller.observe('turret-energy-hit', {removed: 1}));
  assert.equal(f.events.at(-1).result, 'countered'); assert.equal(f.controller.failures, 1);
});
check('pause does not spring and a confirmed earlier hit is retained through later cancellation', () => {
  const f = fixture(); f.start(); f.enter(); f.endSetup(); f.cleared = true;
  f.paused = true; assert.equal(f.controller.update(), false); assert.equal(f.casts.length, 1);
  f.paused = false; assert(f.controller.update()); const castId = f.controller.current.springCastId;
  f.controller.observe('player-hit', {castId, amount: 125});
  f.controller.observe('rush-end', {castId, reason: 'outside-view'});
  assert.equal(f.events.at(-1).result, 'hit'); assert.equal(f.controller.failures, 0);
});
check('snapshot column and gap edits cannot modify the current/native geometry', () => {
  const f = fixture(); f.start(); const snapshot = f.controller.snapshot();
  snapshot.current.columns[0].x = 9999; snapshot.current.gap.left = -9999;
  assert.equal(f.columns[0].x, 300);
  assert.equal(f.controller.current.columns[0].x, 300); assert.equal(f.controller.current.gap.left, 390);
});
check('retry and shutdown clear only controller state and are safe against synchronous result listeners', () => {
  const f = fixture(); f.start(); f.controller.observe('environment-energy-hit');
  f.controller.reset(); assert.equal(f.controller.failures, 0); assert.equal(f.controller.history.length, 0);
  f.start();
  const emit = f.controller.emit;
  f.controller.emit = (kind, data) => {emit(kind, data); if (kind === 'ploy-result') f.controller.destroy();};
  f.controller.observe('environment-energy-hit');
  const count = f.events.filter(row => row.kind === 'ploy-result').length, casts = f.casts.length;
  f.controller.destroy(); f.controller.update();
  assert.equal(f.events.filter(row => row.kind === 'ploy-result').length, count);
  assert.equal(f.casts.length, casts); assert.equal(f.controller.candidate().reason, 'destroyed');
});
check('later native parry cannot replace a proven spring hit with a failed layout', () => {
  for(const event of ['rush-end','pressure-cancelled']){
    const f=fixture(); f.spring(); const castId=f.controller.current.springCastId;
    f.controller.observe('player-hit',{castId,amount:125});
    f.controller.observe(event,{castId,attack:'scare',reason:'parry'});
    assert.equal(f.events.at(-1).result,'hit'); assert.equal(f.controller.failures,0);
  }
});
check('explicit preview hit and end cannot settle or teach a real gap layout', () => {
  const f=fixture(); f.spring(); const q=f.controller.current;
  assert.equal(f.controller.observe('rush-hit',{castId:q.springCastId,amount:125,previewData:true}),false);
  assert.equal(f.controller.observe('rush-end',{castId:q.springCastId,reason:'parry',previewData:true}),false);
  assert.equal(f.controller.current,q); assert.equal(q.hit,false); assert.equal(f.controller.failures,0);
});
console.log('Neat gap: ' + checks + ' pure west-subset contract checks passed; no native adapter or gameplay acceptance.');
