import assert from 'node:assert/strict';
import PloyScheduler from '../src/Systems/boss-ai/PloyScheduler.js';

// Pure, authoritative adapter contract mocks. No native gameplay/live evidence.
let checked = 0;
function check(name, body) { body(); checked++; console.log(`PASS ${name}`); }
function fixture({region = 'west', targeted = false, tuning} = {}) {
  const f = {time: 0, uiTime: 100000, phase: 'II', region, inactive: false, paused: false,
    direction: {left: 0, right: 9}, blinkProfile: {source: 'observed-magnetic-responses', magnetizedSamples: 8, blinkClears: 7},
    lastBlink: 0, isBlinking: false, casts: [], advances: [], events: [], states: new Map(), serial: 0,
    setupAllowed: true, springAllowed: true, cutAck: 'valid', castAccepted: true, missingBlinkId: false,
    cutGone: false, revision: 7, canSelect: true};
  const route = () => ({confirmed: true, reachable: true, routeId: 'observed-exit', revision: f.revision, checkedAt: f.time});
  const player = () => ({left: 1000, right: 1034, feet: 128, grounded: true});
  const target = {rootId: 'bridge-main', left: 200, right: 900, y: 128};
  const live = () => f.cutGone ? [{rootId: 'bridge-main', left: 900, right: 1500, y: 128, live: true}] : [{rootId: 'bridge-main', left: 0, right: 1500, y: 128, live: true}];
  const a = {
    now: () => f.time, phase: () => f.phase, region: () => f.region, inactive: () => f.inactive, paused: () => f.paused,
    profile: () => f.direction, geometry: () => ({playerX: 1100, playerY: 80, bossX: 900}),
    canSetup: () => f.setupAllowed, canSpring: () => f.springAllowed, canSelect: () => f.canSelect,
    blinkBaitProfile: () => f.blinkProfile,
    blinkState: () => ({clockDomain: 'ability-ui', now: f.uiTime, lastUsedAt: f.lastBlink, cooldownMs: 6500, isBlinking: f.isBlinking}),
    canBlinkSetup: () => f.setupAllowed, canBlinkSpring: () => f.springAllowed,
    cast(skill, target, sequenceId) {
      if (!f.castAccepted) return {accepted: false, reason: 'native-rejection'};
      const castId = `${skill}-${++f.serial}`;
      const cast = {accepted: true, castId, lockedTarget: target, actionAt: f.time,
        warningMs: {scare: 900, shaftJet: 1800, magnetic: 800, slaughter: 1600}[skill], mode: 'pure-contract-mock'};
      f.casts.push({skill, target, sequenceId, ...cast});
      f.states.set(castId, {known: true, status: 'active', active: true, dangerous: true});
      return f.missingBlinkId && skill === 'magnetic' ? {...cast, castId: undefined} : cast;
    },
    advance(skill, delta) { f.advances.push({skill, delta}); return true; },
    castState: (_skill, castId) => f.states.get(castId),
    capabilities: () => targeted ? ['targeted-fracture'] : [],
    readCutRetreatContext: () => ({checkedAt: f.time, revision: f.revision, score: 1, player: player(),
      approach: {confirmed: true, physical: true, routeId: 'observed-approach', rootId: target.rootId, direction: 'right', intervals: [{...target}]},
      rear: {...target, confirmed: true, live: true}, liveIntervals: live(), remainingRoute: route()}),
    readBridgeSnapshot: () => ({rootId: target.rootId, checkedAt: f.time, revision: f.revision, player: player(), liveIntervals: live(), remainingRoute: route()}),
    canStartSkill: () => f.setupAllowed,
    castSkill(request) {
      if (!f.castAccepted) return {accepted: false, reason: 'native-rejection'};
      const warningMs = request.skill === 'fracture' ? 1100 : 1600;
      const cast = {accepted: true, castId: `${request.skill}-${++f.serial}`, lockedTarget: request.target ?? null,
        warningMs, normalWarningMs: warningMs};
      f.casts.push({...request, ...cast});
      return f.cutAck === 'missing-warning' ? {...cast, normalWarningMs: undefined} : cast;
    }
  };
  f.a = a;
  f.s = new PloyScheduler(a, {tuning, emit: (kind, data) => f.events.push({kind, ...data})});
  f.s.tick();
  f.due = () => { f.time = f.s.snapshot().nextAt; f.uiTime += 100; return f.s.select(16); };
  f.results = () => f.events.filter(row => row.kind === 'ploy-result');
  return f;
}
function cutFinished(f) {
  const q = f.s.current;
  f.cutGone = true; f.revision++;
  f.s.observe('fracture-cut', {castId: q.fractureCastId, rootId: q.target.rootId, left: 200, right: 900, removed: 700});
  f.s.observe('fracture-ended', {castId: q.fractureCastId, rootId: q.target.rootId, reason: 'complete', removed: 700});
}
function blinkReady(f) {
  const id = f.s.current.setupCastId;
  f.s.observe('magnetic-magnetized', {castId: id});
  f.lastBlink = f.uiTime + 1; f.uiTime++; f.isBlinking = true;
  f.s.observe('magnetic-demagnetized', {castId: id, reason: 'blink'});
  f.states.set(id, {known: true, status: 'complete', active: false, dangerous: false});
  f.s.observe('magnetic-ended', {castId: id, reason: 'complete'});
}

check('II budget is 45s and starts exactly once at the boundary', () => {
  const f = fixture(); assert.equal(f.s.snapshot().nextAt, 45000);
  f.time = 44999; assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 0);
  f.time++; assert.equal(f.s.select(16), true); assert.equal(f.s.current.ployId, 'shaft-herding');
  assert.equal(f.s.snapshot().nextAt, 90000); assert.equal(f.casts.length, 1);
  assert.equal(f.s.select(16), null); assert.equal(f.s.ownsSelection(), true); assert.equal(f.casts.length, 1);
});
check('moving to cargo cannot bypass the consumed shared interval', () => {
  const f = fixture(); f.due(); f.s.observe('parry-success', {});
  f.region = 'cargo'; f.time++;
  assert.equal(f.s.select(16), null); assert.equal(f.s.snapshot().blockedReason, 'shared-interval');
  assert.equal(f.casts.length, 1); f.due(); assert.equal(f.s.current.ployId, 'blink-bait');
  assert.equal(f.casts[1].skill, 'magnetic');
});
check('region changes abort one sequence without starting another or rearming global budget', () => {
  const f = fixture(); f.due(); const next = f.s.snapshot().nextAt;
  f.region = 'cargo'; f.time += 10; f.s.tick();
  assert.equal(f.s.ownsSelection(), false); assert.equal(f.results()[0].result, 'aborted');
  assert.equal(f.s.snapshot().nextAt, next); assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 1);
});
check('shaft spring uses the same budget and preserves target/normal skill call', () => {
  const f = fixture(); f.due(); const next = f.s.snapshot().nextAt;
  f.s.observe('pressure-ended', {attack: 'scare',castId:f.s.current.setupCastId}); f.s.tick();
  assert.equal(f.s.current.stage, 'waiting'); assert.equal(f.s.select(16), true);
  assert.equal(f.casts[1].skill, 'shaftJet'); assert.deepEqual(f.casts[1].target, {x: 1100, y: 80});
  assert.equal(f.s.snapshot().nextAt, next); assert.equal(f.s.current.stage, 'spring');
});
check('magnetization waits exclusively, then only actual Blink clear allows spring', () => {
  const f = fixture({region: 'cargo'}); f.due(); const next = f.s.snapshot().nextAt;
  f.s.observe('magnetic-magnetized', {castId: f.s.current.setupCastId});
  assert.equal(f.s.awaitingBlink(), true); assert.equal(f.s.select(16), null); assert.equal(f.s.ownsSelection(), true);
  assert.equal(f.casts.length, 1); blinkReady(f); assert.equal(f.s.awaitingBlink(), false);
  assert.equal(f.s.select(16), true); assert.equal(f.casts[1].skill, 'slaughter'); assert.equal(f.casts[1].target, null);
  assert.equal(f.s.snapshot().nextAt, next);
});
check('native magnetic threat slots continue to block the spring', () => {
  const f = fixture({region: 'cargo'}); f.due(); blinkReady(f);
  f.states.set(f.s.current.setupCastId, {known: true, status: 'complete', active: false, dangerous: true});
  assert.equal(f.s.select(16), null); assert.equal(f.s.ownsSelection(), true);
  assert.equal(f.s.snapshot().blockedReason, 'awaiting-native-threat-slots'); assert.equal(f.casts.length, 1);
});
check('cut spring cannot launch from preupdate tick; only selection may launch', () => {
  const f = fixture({region: 'bridge', targeted: true}); f.due(); const next = f.s.snapshot().nextAt; cutFinished(f);
  f.s.tick(); assert.equal(f.casts.length, 1); assert.equal(f.s.current.stage, 'setup');
  assert.equal(f.s.select(16), true); assert.equal(f.casts[1].skill, 'slaughter'); assert.equal(f.s.current.stage, 'spring');
  assert.equal(f.s.snapshot().nextAt, next); assert.equal(Object.hasOwn(f.casts[1], 'target'), false);
});
check('missing targeted cut capability safely releases ordinary selection', () => {
  const f = fixture({region: 'bridge'}); delete f.a.readCutRetreatContext; delete f.a.readBridgeSnapshot; delete f.a.castSkill;
  assert.equal(f.due(), null); assert.equal(f.s.snapshot().blockedReason, 'targeted-fracture-not-supported');
  assert.equal(f.s.ownsSelection(), false); assert.equal(f.casts.length, 0); assert.equal(f.s.snapshot().nextAt, 45000);
});
check('accepted incomplete cut acknowledgement still consumes one global interval', () => {
  const f = fixture({region: 'bridge', targeted: true}); f.cutAck = 'missing-warning'; assert.equal(f.due(), true);
  assert.equal(f.casts.length, 1); assert.equal(f.s.current, null); assert.equal(f.s.ownsSelection(), false);
  assert.equal(f.s.snapshot().blockedReason, 'fracture-contract-unverified'); assert.equal(f.s.snapshot().nextAt, 90000);
  f.region = 'west'; f.time++; assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 1);
});
check('accepted untracked Blink cast cannot be followed by another ploy', () => {
  const f = fixture({region: 'cargo'}); f.missingBlinkId = true; assert.equal(f.due(), true);
  assert.equal(f.s.current, null); assert.equal(f.s.snapshot().nextAt, 90000); assert.equal(f.casts.length, 1);
  f.region = 'west'; f.time++; assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 1);
});
check('native cast rejection does not consume budget or force ownership', () => {
  const f = fixture(); f.castAccepted = false;
  assert.equal(f.due(), null); assert.equal(f.s.snapshot().nextAt, 45000); assert.equal(f.s.ownsSelection(), false);
  f.castAccepted = true; assert.equal(f.s.select(16), true); assert.equal(f.casts.length, 1);
});
check('each region requires its own reliable profile', () => {
  const f = fixture(); f.direction = null; assert.equal(f.due(), null); assert.equal(f.casts.length, 0);
  assert.equal(f.s.snapshot().blockedReason, 'no-reliable-direction-profile');
  f.region = 'cargo'; f.blinkProfile = null; assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 0);
  assert.equal(f.s.snapshot().blockedReason, 'no-reliable-blink-profile');
  f.region = 'east'; assert.equal(f.s.select(16), null); assert.equal(f.s.snapshot().blockedReason, 'no-ploy-for-region');
});
check('phase I blocks all ploys; III and berserk use their own shared intervals', () => {
  const f = fixture(); f.phase = 'I'; f.s.tick(); assert.equal(f.s.snapshot().nextAt, Infinity); assert.equal(f.s.select(16), null);
  f.time = 500; f.phase = 'III'; f.s.tick(); assert.equal(f.s.snapshot().nextAt, 30500); f.due();
  assert.equal(f.s.snapshot().nextAt, 60500); f.s.observe('parry-success', {});
  f.time++; f.phase = 'berserk'; f.s.tick(); assert.equal(f.s.snapshot().nextAt, 50501);
  f.due(); assert.equal(f.s.snapshot().nextAt, 70501);
});
check('world pause freezes sequence, phase budget, history, and failure memory', () => {
  const f = fixture(); f.due(); f.s.observe('parry-success', {}); f.due();
  const before = f.s.snapshot(); const casts = f.casts.length; f.paused = true; f.uiTime += 200000;
  f.s.observe('parry-success', {}); f.s.tick(); assert.equal(f.s.select(16), null);
  const paused = f.s.snapshot(); assert.equal(paused.current.sequenceId, before.current.sequenceId);
  assert.equal(paused.nextAt, before.nextAt); assert.deepEqual(paused.memories, before.memories); assert.deepEqual(paused.history, before.history);
  assert.equal(f.casts.length, casts); f.paused = false; f.s.tick(); assert.equal(f.s.current.sequenceId, before.current.sequenceId);
});
check('phase changes during pause are applied on world resume only', () => {
  const f = fixture(); f.due(); f.paused = true; f.phase = 'III'; f.s.tick();
  assert.equal(f.s.snapshot().phase, 'II'); assert.equal(f.s.current.ployId, 'shaft-herding');
  f.paused = false; f.s.tick(); assert.equal(f.s.current, null); assert.equal(f.s.snapshot().nextAt, 75000);
  assert.equal(f.results()[0].result, 'aborted'); assert.equal(f.s.snapshot().memories['shaft-herding'].consecutiveBreaks, 0);
});
check('all three failure memories remain independent and aggregate history names each ploy', () => {
  const f = fixture({targeted: true}); f.due(); f.s.observe('parry-success', {});
  f.region = 'cargo'; f.due(); f.s.observe('parry-success', {});
  f.region = 'bridge'; f.due(); f.s.observe('environment-energy-hit', {amount: 1});
  const snap = f.s.snapshot(); assert.deepEqual(snap.history.map(row => row.ployId), ['shaft-herding', 'blink-bait', 'cut-retreat']);
  assert.deepEqual(snap.historyaggregate, snap.history);
  for (const id of ['shaft-herding', 'blink-bait', 'cut-retreat']) assert.equal(snap.memories[id].consecutiveBreaks, 1);
  assert.ok(snap.memories['shaft-herding'].failures < snap.memories['blink-bait'].failures);
  assert.ok(snap.memories['blink-bait'].failures < snap.memories['cut-retreat'].failures);
  assert.equal(snap.children['shaft-herding'].history.length, 1); assert.equal(snap.children['blink-bait'].history.length, 1);
});
check('scheduler preserves first direction memory and same-direction fallback', () => {
  const f = fixture(); f.due(); f.s.observe('parry-success', {}); f.due(); f.s.observe('parry-success', {});
  assert.equal(f.due(), null); assert.equal(f.s.snapshot().blockedReason, 'same-direction-twice-broken');
  assert.equal(f.s.snapshot().memories['shaft-herding'].consecutiveBreaks, 2); assert.equal(f.casts.length, 2);
  f.direction = {left: 9, right: 0}; assert.equal(f.s.select(16), true); assert.equal(f.s.current.direction, -1);
});
check('inactive combat aborts without counting a break and waits full budget after resume', () => {
  const f = fixture(); f.due(); f.inactive = true; f.time += 100; f.s.tick();
  assert.equal(f.s.current, null); assert.equal(f.results()[0].result, 'aborted'); assert.equal(f.s.snapshot().nextAt, 90100);
  f.inactive = false; assert.equal(f.s.select(16), null); assert.equal(f.s.snapshot().memories['shaft-herding'].consecutiveBreaks, 0);
});
check('snapshot current includes canonical Blink ploy id without altering child state', () => {
  const f = fixture({region: 'cargo'}); f.due(); assert.equal(f.s.snapshot().current.ployId, 'blink-bait');
  assert.equal(f.s.snapshot().children['blink-bait'].current.ployId, undefined);
});
check('destroy is idempotent and new retry has no active sequence or failure memory', () => {
  const f = fixture({region: 'cargo'}); f.due(); f.s.destroy(); f.s.destroy();
  assert.equal(f.results().length, 1); assert.equal(f.results()[0].reason, 'shutdown'); assert.equal(f.s.current, null);
  assert.equal(f.s.select(16), null); assert.equal(f.s.ownsSelection(), false); assert.equal(f.s.awaitingBlink(), false);
  const retry = new PloyScheduler(f.a); retry.tick(); assert.equal(retry.snapshot().history.length, 0);
  assert.equal(retry.snapshot().nextAt, 90000); assert.equal(retry.snapshot().memories['blink-bait'].failures, 0);
});
check('synchronous destroy on start cannot advance or start a second child', () => {
  const f = fixture(); const scheduler = new PloyScheduler(f.a, {emit: kind => { if (kind === 'ploy-start') scheduler.destroy(); }});
  scheduler.tick(); f.time = 45000; scheduler.select(16);
  assert.equal(f.casts.length, 1); assert.equal(f.advances.length, 0); assert.equal(scheduler.current, null);
  assert.equal(scheduler.ownsSelection(), false); assert.equal(scheduler.select(16), null);
});
check('missing common adapter contract blocks without throwing', () => {
  const scheduler = new PloyScheduler({}); scheduler.tick(); assert.equal(scheduler.select(16), null);
  assert.equal(scheduler.snapshot().blockedReason, 'shared-adapter-unavailable'); scheduler.destroy();
});
console.log(`PASS ${checked} pure scheduler checks; native integration/live play not covered.`);
