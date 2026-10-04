import assert from 'node:assert/strict';
import PloyScheduler from '../src/Systems/boss-ai/PloyScheduler.js';

// Pure, authoritative adapter contract mocks. No native gameplay/live evidence.
let checked = 0;
function check(name, body) { body(); checked++; console.log(`PASS ${name}`); }
function fixture({region = 'west', targeted = false, tuning, configure = () => {}} = {}) {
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
  configure(f, a);
  f.a = a;
  f.s = new PloyScheduler(a, {tuning, emit: (kind, data) => f.events.push({kind, ...data})});
  f.s.tick();
  f.due = () => { f.time = f.s.snapshot().nextAt; f.uiTime += 100; return f.s.select(16); };
  f.results = () => f.events.filter(row => row.kind === 'ploy-result');
  return f;
}
function setupParry(f) {
  const q = f.s.current;
  if (q?.ployId === 'shaft-herding') f.s.observe('pressure-cancelled', {attack: 'scare', castId: q.setupCastId, reason: 'parry'});
  else f.s.observe('parry-success', {});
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
  const f = fixture(); f.due(); setupParry(f);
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
  assert.equal(f.s.snapshot().nextAt, 60500); setupParry(f);
  f.time++; f.phase = 'berserk'; f.s.tick(); assert.equal(f.s.snapshot().nextAt, 50501);
  f.due(); assert.equal(f.s.snapshot().nextAt, 70501);
});
check('world pause freezes sequence, phase budget, history, and failure memory', () => {
  const f = fixture(); f.due(); setupParry(f); f.due();
  const before = f.s.snapshot(); const casts = f.casts.length; f.paused = true; f.uiTime += 200000;
  setupParry(f); f.s.tick(); assert.equal(f.s.select(16), null);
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
  const f = fixture({targeted: true}); f.due(); setupParry(f);
  f.region = 'cargo'; f.due(); setupParry(f);
  f.region = 'bridge'; f.due(); f.s.observe('environment-energy-hit', {amount: 1});
  const snap = f.s.snapshot(); assert.deepEqual(snap.history.map(row => row.ployId), ['shaft-herding', 'blink-bait', 'cut-retreat']);
  assert.deepEqual(snap.historyaggregate, snap.history);
  for (const id of ['shaft-herding', 'blink-bait', 'cut-retreat']) assert.equal(snap.memories[id].consecutiveBreaks, 1, JSON.stringify({id,history:snap.history}));
  assert.ok(snap.memories['shaft-herding'].failures < snap.memories['blink-bait'].failures);
  assert.ok(snap.memories['blink-bait'].failures < snap.memories['cut-retreat'].failures);
  assert.equal(snap.children['shaft-herding'].history.length, 1); assert.equal(snap.children['blink-bait'].history.length, 1);
});
check('scheduler preserves first direction memory and same-direction fallback', () => {
  const f = fixture(); f.due(); setupParry(f); f.due(); setupParry(f);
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

// These optional contracts are deliberately pure. The installed native adapter
// does not advertise them; no fixture is injected into a live scene.
const physicalBody = (x, feet = 1000, width = 34, height = 70) => ({left: x - width / 2, right: x + width / 2,
  top: feet - height, feet, observed: true, source: 'physics', previewData: false, grounded: true});
const physicalPoint = b => ({x: (b.left + b.right) / 2, y: b.feet});
function futureFixture({features = ['neat-gap'], region = 'west', neatScore = 1, fakeScore = 1, keepFirst = false} = {}) {
  return fixture({region, configure(f, a) {
    f.direction = keepFirst ? f.direction : null;
    f.caps = [];
    f.holding = false; f.cleared = true; f.actualUse = false; f.useStartedAt = null;
    f.presentations = []; f.finishes = []; f.presentation = null; f.fakeMotion = null;
    f.neatScore = neatScore; f.fakeScore = fakeScore; f.gapPlayer = physicalBody(100);
    f.fakePlayer = physicalBody(0); f.fakeBoss = physicalBody(1000, 1000, 400, 400);
    f.nativeGuards = []; f.onGuard = null; f.onCast = null; f.onPresentation = null;
    const stamp = () => ({confirmed: true, revision: f.revision, checkedAt: f.time});
    const routes = () => [-500, -250].map((x, i) => ({...stamp(), reachable: true, safe: true, routeId: `safe-${i}`,
      destination: {left: x, right: x + 100, top: 930, feet: 1000}}));
    const columns = () => [200, 600].map((x, i) => ({id: `column-${i}`, x, width: 180, topY: 0, bottomY: 1200}));
    const facilityIds = {facilityId: 'west-lift', positionId: 'actual-exit', destinationId: 'actual-stop'};
    const outlet = {left: 1500, right: 1700, top: 900, feet: 1100}, outletTarget = {x: 1600, y: 1000};
    a.capabilities = () => f.caps;
    a.canStartSkill = (skill, request) => { f.nativeGuards.push({skill, request}); f.onGuard?.(skill, request); return f.setupAllowed; };
    a.isCastCleared = () => f.cleared;
    if (features.includes('neat-gap')) {
      f.caps.push('verified-neat-gap', 'targeted-shaftJet', 'targeted-scare');
      a.readNeatGapContext = () => ({...stamp(), player: {...f.gapPlayer},
        profile: {confirmed: true, observed: true, source: 'observed-events', direction: 'right', score: f.neatScore, effectiveSamples: 9, share: 1},
        support: {...stamp(), standing: true}, bodyClear: {...stamp(), clear: true}, safeRoutes: routes(),
        shaftTarget: {...stamp(), x: 400, y: 1000}});
      a.readNeatGapProof = request => ({...stamp(), castId: request.castId, columnsSignature: request.columnsSignature,
        support: {...stamp(), standing: true}, bodyClear: {...stamp(), clear: true}, safeRoutes: routes()});
    }
    if (features.includes('facility-ambush')) {
      f.caps.push('verified-facility-ambush', 'observed-facility-use', 'observed-facility-exit', 'native-danger-slot', 'targeted-scare');
      a.readFacilityAmbushContext = () => ({...stamp(), source: 'actual-facility-state', player: physicalBody(1000),
        facility: {...stamp(), id: facilityIds.facilityId, kind: 'elevator', exists: true, available: true, place: {zh: '西梯', en: 'west lift'}},
        position: {...stamp(), source: 'actual-facility-geometry', id: facilityIds.positionId, destinationId: facilityIds.destinationId,
          kind: 'exit', bounds: {...outlet}, target: {...outletTarget}, supported: true, clear: true},
        profile: {...stamp(), observed: true, status: 'known', source: 'observed-facility-exits', ...facilityIds,
          effectiveSamples: 9, totalEffectiveSamples: 9,
          lastExit: {confirmed: true, observed: true, source: 'actual-physics-facility-exit', actor: 'player', ...facilityIds,
            useCastId: 'prior-actual-use', wholeBody: true, at: 0, player: physicalBody(1600)}},
        escapeOptions: [{...stamp(), source: 'actual-navigation-proof', kind: 'retreat', routeId: 'actual-retreat',
          reachable: true, safe: true, supported: true, clear: true, destination: {left: 900, right: 1100, top: 900, feet: 1100}}],
        dangerSlot: {...stamp(), source: 'native-danger-slots', exclusive: true, free: true},
        skillCandidates: [{...stamp(), source: 'native-skill-candidate', ...facilityIds, skill: 'scare', targetMode: 'point',
          legal: true, normalWarningMs: 900, escapeRouteIds: ['actual-retreat']}]});
      a.readFacilityWaitProof = request => ({...stamp(), ...request, source: 'actual-host-state', observed: true,
        pursuitStopped: f.holding, prepareStopped: f.holding});
      a.readFacilityAmbushProof = request => f.actualUse ? ({...stamp(), source: 'actual-facility-state',
        use: {confirmed: true, observed: true, source: 'actual-facility-use', actor: 'player', ...request,
          startedAt: f.useStartedAt, status: 'active'},
        destination: {...stamp(), source: 'actual-facility-state', ...facilityIds, useCastId: request.useCastId,
          bounds: {...outlet}, target: {...outletTarget}}}) : null;
    }
    if (features.includes('fake-recovery')) {
      f.caps.push('fake-recovery-presentation', 'verified-pressure-release', 'guarded-melee-requests');
      a.readPressureReleaseProtocol = () => ({confirmed: true, source: 'core-vfx-audio', protocolId: 'confirmed-protocol',
        trueRecoveryVisualId: 'actual-release-art', trueRecoveryAudioId: 'actual-release-audio',
        fakeRecoveryVisualId: 'confirmed-fake-art', fakeHasReleaseVisual: false, fakeHasReleaseAudio: false, worldClock: true});
      a.readFakeRecoveryContext = () => ({...stamp(), player: {...f.fakePlayer}, boss: {...f.fakeBoss},
        bossPlacement: {...stamp(), supported: true, clear: true, visible: true},
        profile: {confirmed: true, observed: true, source: 'observed-events', score: f.fakeScore, effectiveSamples: 9},
        setupSkill: 'shaftJet', meleeSkill: 'slaughter', approach: f.fakeMotion});
      a.canRequestFakeRecovery = () => true;
      a.requestFakeRecovery = request => {
        f.presentations.push({...request});
        const ack = {accepted: true, confirmed: true, source: 'core-presentation', presentationId: `presentation-${f.presentations.length}`,
          ...request, kind: 'fake-recovery', hasReleaseVisual: false, hasReleaseAudio: false, at: f.time, expiresAt: f.time + 5000,
          actorPoint: physicalPoint(f.fakeBoss), active: true};
        f.presentation = ack; f.onPresentation?.(request, ack); return ack;
      };
      a.readFakeRecoveryPresentation = () => f.presentation;
      a.finishFakeRecovery = request => { f.finishes.push({...request}); if (f.presentation?.presentationId === request.presentationId) f.presentation.active = false; };
    }
    a.castSkill = request => {
      if (!f.castAccepted) return {accepted: false, reason: 'native-rejection'};
      const castId = `${request.skill}-${++f.serial}`, warningMs = request.skill === 'shaftJet' ? 1800 : request.skill === 'scare' ? 900 : 1600;
      const ack = {accepted: true, castId, mode: 'core-guarded-request', lockedTarget: request.target ?? null, warningMs, normalWarningMs: warningMs};
      if (request.intent === 'neat-gap') {
        if (request.skill === 'shaftJet') ack.lockedColumns = columns();
        else ack.actualAction = {confirmed: true, source: 'actual-rush-warning', castId, x: 0, y: 1000,
          dx: 1, dy: 0, range: 1800, targetX: request.target.x, targetY: request.target.y};
      }
      if (request.intent === 'facility-ambush') Object.assign(ack, {
        actualLock: {...stamp(), source: 'actual-native-lock', castId, ...facilityIds, coversPosition: true, escapeRouteIds: ['actual-retreat']},
        guard: {confirmed: true, source: 'native-skill-guard', normalCooldown: true, exclusiveSlot: true}});
      f.casts.push({...request, ...ack}); f.onCast?.(request, ack); return ack;
    };
  }});
}
function endFutureSetup(f) {
  const q = f.s.current;
  f.s.observe('shaft-jet-ended', {castId: q.setupCastId, reason: 'complete'});
}
function useFacility(f) {
  const q = f.s.current; f.actualUse = true; f.useStartedAt = f.time;
  f.s.observe('facility-use-start', {confirmed: true, observed: true, source: 'actual-facility-use', actor: 'player',
    sequenceId: q.sequenceId, facilityId: q.facilityId, useCastId: 'actual-use', at: f.time, revision: f.revision});
}
function fakeApproach(f) {
  const q = f.s.current, from = {...q.previousPlayer}, fromAt = q.previousAt;
  f.time += 16; f.fakePlayer = physicalBody(300);
  f.fakeMotion = {confirmed: true, physical: true, source: 'physics-step', discontinuous: false,
    fromAt, toAt: f.time, from, to: physicalPoint(f.fakePlayer)};
}

check('optional ploys lacking actual interfaces keep all old selection and budget behavior', () => {
  const f = fixture(); f.due(); const snap = f.s.snapshot();
  for (const owner of ['neat-gap', 'facility-ambush', 'fake-recovery']) {
    assert.equal(snap.candidates[owner].eligible, false); assert.match(snap.candidates[owner].reason, /interface-unavailable/);
    assert.equal(snap.children[owner].current, null);
  }
  assert.equal(f.s.current.ployId, 'shaft-herding'); assert.equal(f.casts.length, 1); assert.equal(snap.nextAt, 90000);
});
check('capabilities without required host reads cannot reserve a pending wait', () => {
  for (const method of ['readFacilityWaitProof', 'readFacilityAmbushProof', 'readFacilityAmbushContext', 'isCastCleared']) {
    const f = futureFixture({features: ['facility-ambush']}); delete f.a[method];
    assert.equal(f.due(), null, method); assert.equal(f.s.awaitingFacility(), false); assert.equal(f.s.ownsSelection(), false);
    assert.equal(f.s.snapshot().nextAt, 45000); assert.equal(f.casts.length, 0); assert.equal(f.events.length, 0);
  }
});
check('true candidate score chooses the higher eligible optional ploy', () => {
  const f = futureFixture({features: ['neat-gap', 'fake-recovery'], neatScore: .8, fakeScore: .95});
  assert.equal(f.due(), true); assert.equal(f.s.current.ployId, 'fake-recovery');
  assert.equal(f.casts[0].intent, 'fake-recovery'); assert.equal(f.casts.length, 1); assert.equal(f.s.snapshot().nextAt, 90000);
});
check('equal scores use stable original then optional priority', () => {
  const old = futureFixture({features: ['neat-gap'], keepFirst: true}); old.due(); assert.equal(old.s.current.ployId, 'shaft-herding');
  const next = futureFixture({features: ['neat-gap', 'fake-recovery']}); next.due(); assert.equal(next.s.current.ployId, 'neat-gap');
});
check('candidate native gates are readable while mutation permission stays closed', () => {
  const f = futureFixture(); let attempted = 0;
  f.onGuard = () => {
    if (f.s.evaluating !== 'neat-gap') return;
    attempted++;
    const reply = f.s.children['neat-gap'].a.castSkill({skill: 'shaftJet'});
    assert.equal(reply.accepted, false); assert.equal(f.casts.length, 0);
  };
  assert.equal(f.due(), true); assert.ok(attempted > 0); assert.equal(f.casts.length, 1);
});
check('NeatGap setup and actual trajectory spring share one consumed interval', () => {
  const f = futureFixture(); f.due(); const next = f.s.snapshot().nextAt; assert.equal(f.s.current.ployId, 'neat-gap');
  endFutureSetup(f); f.gapPlayer = physicalBody(400); f.s.tick(); assert.equal(f.casts.length, 1);
  assert.equal(f.s.select(16), true); assert.equal(f.casts[1].skill, 'scare'); assert.equal(f.s.current.stage, 'spring');
  assert.equal(f.s.snapshot().nextAt, next);
  f.s.observe('pressure-ended', {attack: 'scare', castId: f.s.current.springCastId, reason: 'complete'});
  assert.equal(f.results().at(-1).result, 'evaded'); assert.equal(f.s.current, null);
});
check('fake presentation is requested only inside original selection after setup clears', () => {
  const f = futureFixture({features: ['fake-recovery']}); f.due(); const next = f.s.snapshot().nextAt; endFutureSetup(f);
  f.s.tick(); f.s.tick(); assert.equal(f.presentations.length, 0); assert.equal(f.casts.length, 1); assert.equal(f.s.current.stage, 'setup');
  assert.equal(f.s.select(16), true); assert.equal(f.presentations.length, 1); assert.equal(f.s.current.stage, 'fake');
  assert.equal(f.s.snapshot().nextAt, next);
  fakeApproach(f); const previous = {...f.s.current.previousPlayer}; f.s.tick();
  assert.deepEqual(f.s.current.previousPlayer, previous); assert.equal(f.casts.length, 1);
  assert.equal(f.s.select(16), true); assert.equal(f.casts[1].skill, 'slaughter'); assert.equal(f.finishes.length, 1);
  assert.equal(f.s.snapshot().nextAt, next);
});
check('pending facility preparation owns one reservation without frequency or subtitles', () => {
  const f = futureFixture({features: ['facility-ambush']}); assert.equal(f.due(), null);
  assert.equal(f.s.awaitingFacility(), true); assert.equal(f.s.ownsSelection(), true); assert.equal(f.s.current.stage, 'preparing');
  assert.equal(f.s.snapshot().activeConsumed, false); assert.equal(f.s.snapshot().nextAt, 45000); assert.equal(f.events.length, 0);
  f.direction = {right: 9, left: 0}; f.s.tick(); f.s.select(16);
  assert.equal(f.casts.length, 0); assert.equal(f.s.current.ployId, 'facility-ambush'); assert.equal(f.s.snapshot().nextAt, 45000);
});
check('real facility host wait ack consumes once only on select and emits one start', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); f.holding = true; f.s.tick();
  assert.equal(f.s.current.stage, 'preparing'); assert.equal(f.s.snapshot().nextAt, 45000); assert.equal(f.events.length, 0);
  assert.equal(f.s.select(16), true); assert.equal(f.s.current.stage, 'waiting'); assert.equal(f.s.snapshot().activeConsumed, true);
  assert.equal(f.s.snapshot().nextAt, 90000); assert.equal(f.events.filter(e => e.kind === 'ploy-start').length, 1);
  assert.equal(f.events[0].assistLineId, 'A-S-5'); assert.equal(f.casts.length, 0);
  f.s.select(16); f.s.tick(); assert.equal(f.events.filter(e => e.kind === 'ploy-start').length, 1); assert.equal(f.s.snapshot().nextAt, 90000);
});
check('actual facility use warns through native selection without waiting for guessed arrival', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); f.holding = true; f.s.select(16); useFacility(f);
  f.s.tick(); assert.equal(f.casts.length, 0); assert.equal(f.s.current.arrived, false);
  assert.equal(f.s.select(16), true); assert.equal(f.casts.length, 1); assert.equal(f.s.current.stage, 'spring');
  assert.equal(f.s.awaitingFacility(), false); assert.equal(f.s.snapshot().nextAt, 90000);
});
check('pending region cancellation emits no result and never resets due budget', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); const next = f.s.snapshot().nextAt;
  f.region = 'cargo'; f.s.tick(); assert.equal(f.s.current, null); assert.equal(f.s.snapshot().nextAt, next);
  assert.equal(f.results().length, 0); assert.equal(f.events.length, 0); assert.equal(f.s.awaitingFacility(), false);
  assert.equal(f.s.snapshot().memories['facility-ambush'].failures, 0);
});
check('pending timeout clears safely without consuming or teaching a crack', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); f.time += 18000; f.s.tick();
  assert.equal(f.s.current, null); assert.equal(f.s.snapshot().nextAt, 45000); assert.equal(f.results().length, 0);
  assert.equal(f.casts.length, 0); assert.equal(f.s.awaitingFacility(), false);
});
check('optional layout keeps consumed budget through pause, region abort and phase wait', () => {
  const f = futureFixture({features: ['fake-recovery']}); f.due(); const before = f.s.snapshot();
  f.paused = true; f.phase = 'III'; f.s.tick(); f.s.select(16);
  assert.equal(f.s.snapshot().nextAt, before.nextAt); assert.equal(f.s.current.sequenceId, before.current.sequenceId);
  assert.equal(f.casts.length, 1); assert.equal(f.presentations.length, 0);
  f.paused = false; f.s.tick(); assert.equal(f.s.current, null); assert.equal(f.s.snapshot().nextAt, 75000);
  assert.equal(f.s.select(16), null); assert.equal(f.s.snapshot().memories['fake-recovery'].consecutiveBreaks, 0);
  const n = futureFixture(); n.due(); const due = n.s.snapshot().nextAt; n.region = 'cargo'; n.s.tick();
  assert.equal(n.s.current, null); assert.equal(n.s.snapshot().nextAt, due); assert.equal(n.s.select(16), null);
});
check('one native callback refuses synchronous reentry and in-flight sibling casts', () => {
  const f = futureFixture(); let nested = 0;
  f.onCast = () => {
    nested++; assert.equal(f.s.select(16), null);
    assert.equal(f.s.children['neat-gap'].a.castSkill({skill: 'scare'}).accepted, false);
    assert.equal(f.s.children['fake-recovery'].a.castSkill({skill: 'shaftJet'}).accepted, false);
  };
  assert.equal(f.due(), true); assert.equal(nested, 1); assert.equal(f.casts.length, 1); assert.equal(f.s.snapshot().nextAt, 90000);
});
check('an accepted cast closes mutation permission for the rest of its callback', () => {
  const f = futureFixture(); const originalStart = f.s.children['neat-gap'].start.bind(f.s.children['neat-gap']);
  f.s.children['neat-gap'].start = options => {
    const result = originalStart(options);
    assert.equal(f.s.children['neat-gap'].a.castSkill({skill: 'scare'}).accepted, false);
    return result;
  };
  assert.equal(f.due(), true); assert.equal(f.casts.length, 1);
});
check('tick and observe cannot request any native cast or fake presentation', () => {
  const f = futureFixture({features: ['fake-recovery']}); f.due(); endFutureSetup(f); f.s.tick();
  const a = f.s.children['fake-recovery'].a;
  assert.equal(a.castSkill({skill: 'slaughter'}).accepted, false); assert.equal(a.requestFakeRecovery({}).accepted, false);
  assert.equal(a.canRequestFakeRecovery({}), false); assert.equal(f.casts.length, 1); assert.equal(f.presentations.length, 0);
});
check('shared preview observation filter protects both original and optional evidence', () => {
  const f = fixture(); f.due(); const q = f.s.current;
  f.s.observe('pressure-cancelled', {attack: 'scare', castId: q.setupCastId, reason: 'parry', previewData: true});
  f.s.observe('environment-energy-hit', {amount: 1, previewData: true}); assert.equal(f.s.current.sequenceId, q.sequenceId); assert.equal(f.results().length, 0);
  setupParry(f); assert.equal(f.results().length, 1);
  const n = futureFixture(); n.due(); n.s.observe('shaft-jet-ended', {castId: n.s.current.setupCastId, reason: 'complete', previewData: true});
  assert.equal(n.s.current.setupEnded, false); assert.equal(n.results().length, 0);
});
check('destroy disposes only owned fake presentation once and clears all six states', () => {
  const f = futureFixture({features: ['fake-recovery']}); f.due(); endFutureSetup(f); f.s.select(16); assert.equal(f.presentations.length, 1);
  f.s.destroy(); f.s.destroy(); assert.equal(f.finishes.length, 1); assert.equal(f.results().length, 1); assert.equal(f.s.current, null);
  assert.equal(f.s.awaitingFacility(), false); assert.equal(f.s.awaitingBlink(), false); assert.equal(f.s.select(16), null);
  for (const child of Object.values(f.s.snapshot().children)) assert.equal(child.current, null);
  const pending = futureFixture({features: ['facility-ambush']}); pending.due(); pending.s.destroy();
  assert.equal(pending.results().length, 0); assert.equal(pending.s.snapshot().nextAt, 45000);
});

check('synchronous host shutdown during native request cannot resurrect original state', () => {
  const f = fixture(), original = f.a.cast;
  f.a.cast = (...args) => { const ack = original(...args); f.s.destroy(); return ack; };
  f.due(); assert.equal(f.casts.length, 1); assert.equal(f.advances.length, 0); assert.equal(f.s.current, null);
  assert.equal(f.s.ownsSelection(), false); assert.equal(f.s.select(16), null);
  for (const child of Object.values(f.s.snapshot().children)) assert.equal(child.current, null);
});
check('synchronous fake presentation callbacks cannot open a skill or second presentation', () => {
  const f = futureFixture({features: ['fake-recovery']}); f.due(); endFutureSetup(f);
  f.onPresentation = () => {
    assert.equal(f.s.select(16), null);
    const a = f.s.children['fake-recovery'].a;
    assert.equal(a.requestFakeRecovery({}).accepted, false); assert.equal(a.castSkill({skill: 'slaughter'}).accepted, false);
  };
  assert.equal(f.s.select(16), true); assert.equal(f.casts.length, 1); assert.equal(f.presentations.length, 1);
});

check('confirmed same facility transaction remains valid across a physical region boundary', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); f.holding = true; f.s.select(16); useFacility(f);
  const sequence = f.s.current.sequenceId, next = f.s.snapshot().nextAt; f.region = 'cargo'; f.time += 16; f.s.tick();
  assert.equal(f.s.current.sequenceId, sequence); assert.equal(f.s.current.useCastId, 'actual-use');
  assert.equal(f.s.snapshot().nextAt, next); assert.equal(f.results().length, 0); assert.equal(f.casts.length, 0);
  assert.equal(f.s.select(16), true); assert.equal(f.s.current.ployId, 'facility-ambush'); assert.equal(f.casts.length, 1);
  assert.equal(f.casts[0].useCastId, 'actual-use'); assert.equal(f.s.snapshot().nextAt, next);
});
check('acknowledged waiting without actual use aborts on region exit without new budget', () => {
  const f = futureFixture({features: ['facility-ambush']}); f.due(); f.holding = true; f.s.select(16);
  const next = f.s.snapshot().nextAt; assert.equal(f.s.current.useCastId, null); f.region = 'cargo'; f.time += 16; f.s.tick();
  assert.equal(f.s.current, null); assert.equal(f.s.awaitingFacility(), false); assert.equal(f.s.snapshot().nextAt, next);
  assert.equal(f.results().length, 1); assert.equal(f.results()[0].result, 'aborted');
  assert.equal(f.s.snapshot().memories['facility-ambush'].consecutiveBreaks, 0);
  assert.equal(f.s.select(16), null); assert.equal(f.casts.length, 0);
});

console.log(`PASS ${checked} pure scheduler checks; native integration/live play not covered.`);
