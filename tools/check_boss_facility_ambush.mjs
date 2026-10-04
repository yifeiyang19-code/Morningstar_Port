import assert from 'node:assert/strict';
import FacilityAmbushController from '../src/Systems/boss-ai/FacilityAmbush.js';
import {renderBattleText} from '../src/Systems/boss-ai/BattleTextCatalog.js';

// Pure future core/host contract mocks only. None of these fixtures is live evidence.
let checked = 0;
function check(name, body) { body(); checked++; console.log(`PASS ${name}`); }
const observedBody = bounds => ({...bounds, observed: true, source: 'physics', previewData: false});
function fixture({kind = 'elevator'} = {}) {
  const f = {now: 1000, phase: 'II', paused: false, inactive: false, region: 'west', revision: 7,
    holding: false, allowNative: true, nativeAccepted: true, castCleared: true, serial: 0, events: [], requests: [],
    sequence: 'facility-1', useCastId: 'use-1', actualUse: false, arrived: false, mutateContext: () => {}, mutateProof: () => {}, mutateAck: () => {},
    caps: ['verified-facility-ambush', 'observed-facility-use', 'observed-facility-exit', 'native-danger-slot', 'targeted-scare', 'native-slaughter']};
  const bounds = {left: 1500, right: 1700, top: 1000, feet: 1200}, target = {x: 1600, y: 1135};
  const priorBody = observedBody({left: 1583, right: 1617, top: 1065, feet: 1135});
  const here = observedBody({left: 1000, right: 1034, top: 1065, feet: 1135});
  const stamp = () => ({confirmed: true, revision: f.revision, checkedAt: f.now});
  const ids = {facilityId: 'facility-main', positionId: 'exit-main', destinationId: 'stop-main'};
  const context = () => {
    const c = {...stamp(), source: 'actual-facility-state', player: {...here},
      facility: {...stamp(), exists: true, available: true, id: ids.facilityId, kind, place: {zh: kind === 'valve' ? '阀门' : '西梯', en: kind === 'valve' ? 'valve' : 'west lift'}},
      position: {...stamp(), source: 'actual-facility-geometry', id: ids.positionId, destinationId: ids.destinationId,
        kind: kind === 'valve' ? 'beside' : 'exit', bounds: {...bounds}, target: {...target}, supported: true, clear: true},
      profile: {...stamp(), observed: true, status: 'known', source: 'observed-facility-exits', ...ids,
        effectiveSamples: 8, totalEffectiveSamples: 10,
        lastExit: {confirmed: true, observed: true, source: 'actual-physics-facility-exit', actor: 'player', ...ids,
          useCastId: 'prior-use', wholeBody: true, at: 400, player: {...priorBody}}},
      escapeOptions: [{...stamp(), source: 'actual-navigation-proof', kind: 'facility', routeId: 'alternate-route', facilityId: 'facility-other',
        available: true, usable: true, reachable: true, safe: true, supported: true, clear: true,
        destination: {left: 900, right: 1100, top: 1000, feet: 1200}}],
      dangerSlot: {...stamp(), source: 'native-danger-slots', exclusive: true, free: true},
      skillCandidates: [{...stamp(), source: 'native-skill-candidate', ...ids, skill: 'scare', targetMode: 'point', legal: true, normalWarningMs: 900, escapeRouteIds: ['alternate-route']}]};
    f.mutateContext(c); return c;
  };
  const arrival = () => ({...stamp(), observed: true, source: 'actual-physics-facility-exit', actor: 'player', ...ids,
    useCastId: f.useCastId, wholeBody: true, player: {...priorBody}});
  const a = {
    now: () => f.now, phase: () => f.phase, region: () => f.region, inactive: () => f.inactive, paused: () => f.paused,
    capabilities: () => f.caps, readFacilityAmbushContext: context,
    readFacilityWaitProof: () => ({...stamp(), observed: true, source: 'actual-host-state', sequenceId: f.sequence,
      facilityId: ids.facilityId, pursuitStopped: f.holding, prepareStopped: f.holding}),
    readFacilityAmbushProof: () => {
      if (!f.actualUse) return null;
      const proof = {...stamp(), source: 'actual-facility-state',
        use: {confirmed: true, observed: true, source: 'actual-facility-use', actor: 'player', sequenceId: f.sequence,
          facilityId: ids.facilityId, useCastId: f.useCastId, startedAt: f.useStartedAt ?? f.now, status: 'active'},
        destination: {...stamp(), source: 'actual-facility-state', ...ids, useCastId: f.useCastId, bounds: {...bounds}, target: {...target}}};
      if (f.arrived) proof.arrival = arrival(); f.mutateProof(proof); return proof;
    },
    canStartSkill: () => f.allowNative,
    castSkill(request) {
      if (!f.nativeAccepted) return {accepted: false, reason: 'native-rejected'};
      f.requests.push(structuredClone(request)); const castId = `native-${++f.serial}`;
      const ack = {accepted: true, mode: 'core-guarded-request', castId, normalWarningMs: 900, warningMs: 900,
        lockedTarget: request.target ? {...request.target} : null,
        actualLock: {...stamp(), source: 'actual-native-lock', castId, ...ids, coversPosition: true, escapeRouteIds: ['alternate-route']},
        guard: {confirmed: true, source: 'native-skill-guard', normalCooldown: true, exclusiveSlot: true}};
      f.mutateAck(ack); return ack;
    },
    isCastCleared: () => f.castCleared
  };
  const controller = new FacilityAmbushController(a, {emit: (kind, data) => f.events.push({kind, ...data})});
  Object.assign(f, {a, controller, bounds, target, here, priorBody, ids, arrival});
  f.prepare = () => controller.start({sequenceId: f.sequence, frequencyGranted: true});
  f.ack = () => { f.holding = true; return controller.update({frequencyGranted: true}); };
  f.begin = () => { assert.equal(f.prepare().pending, true); assert.equal(f.ack().consumed, true); };
  f.useEvent = (extra = {}) => ({confirmed: true, observed: true, source: 'actual-facility-use', actor: 'player',
    sequenceId: f.sequence, facilityId: ids.facilityId, useCastId: f.useCastId, at: f.now, revision: f.revision, ...extra});
  f.use = () => { f.actualUse = true; f.useStartedAt ??= f.now; return controller.observe('facility-use-start', f.useEvent()); };
  f.spring = () => { f.begin(); f.use(); return controller.update({allowCast: true}); };
  f.finish = (extra = {}) => controller.observe('facility-ambush-skill-ended', {confirmed: true, source: 'actual-native-cast',
    castId: controller.current?.skillCastId, skill: controller.current?.skill, reason: 'complete', ...extra});
  f.results = () => f.events.filter(event => event.kind === 'ploy-result');
  return f;
}

check('current missing core capabilities block without calls, throws or fake waiting', () => {
  const c = new FacilityAmbushController({}); assert.equal(c.candidate().reason, 'facility-ambush-interface-unavailable');
  assert.equal(c.start({sequenceId: 's', frequencyGranted: true}).consumed, false); assert.equal(c.awaitingFacility(), false);
  assert.equal(c.update().castAccepted, false); c.destroy();
});
check('phase I and unavailable combat cannot prepare a layout', () => {
  for (const mode of ['I', 'inactive', 'paused']) {
    const f = fixture(); if (mode === 'I') f.phase = 'I'; else f[mode] = true;
    assert.equal(f.prepare().pending, false); assert.equal(f.controller.current, null); assert.equal(f.requests.length, 0);
  }
});
check('start requires external frequency grant and has no private interval', () => {
  const f = fixture(); assert.equal(f.controller.start({sequenceId: f.sequence}).reason, 'shared-frequency-not-granted');
  assert.equal(f.controller.current, null); assert.equal(Object.hasOwn(f.controller, 'nextAt'), false);
});
check('pending wait consumes nothing and emits no subtitle before actual host acknowledgement', () => {
  const f = fixture(); assert.deepEqual(f.prepare(), {started: false, pending: true, consumed: false});
  assert.equal(f.controller.awaitingFacility(), true); assert.equal(f.controller.update({frequencyGranted: true}).consumed, false);
  assert.equal(f.events.length, 0); assert.equal(f.requests.length, 0); assert.equal(f.controller.current.frequencyConsumed, false);
  f.controller.destroy(); assert.equal(f.results().length, 0);
});
check('actual host ack still requires current external frequency grant', () => {
  const f = fixture(); f.prepare(); f.holding = true; assert.equal(f.controller.update().consumed, false);
  assert.equal(f.events.length, 0); assert.equal(f.controller.current.stage, 'preparing');
});
check('ack consumes exactly once and emits only existing A-S-5 with actual bilingual place', () => {
  const f = fixture(); f.begin(); assert.equal(f.controller.update({frequencyGranted: true}).consumed, false);
  const starts = f.events.filter(e => e.kind === 'ploy-start'); assert.equal(starts.length, 1);
  assert.equal(starts[0].assistLineId, 'A-S-5'); assert.equal(starts[0].bossLineId, undefined);
  assert.equal(renderBattleText('A-S-5', 'zh', starts[0].params).text, '它放你去西梯。');
  assert.equal(renderBattleText('A-S-5', 'en', starts[0].params).text, 'It is letting you reach the west lift.');
  assert.equal(starts[0].frequencyConsumed, true); assert.equal(f.controller.current.stage, 'waiting');
});
check('only same-use confirmed current destination can warn early, before this body exits', () => {
  const f = fixture(); f.begin(); assert.equal(f.controller.update({allowCast: true}).castAccepted, false);
  f.use(); assert.equal(f.controller.current.arrived, false); assert.equal(f.controller.update({allowCast: true}).castAccepted, true);
  assert.equal(f.requests.length, 1); assert.deepEqual(f.requests[0].target, f.target);
  assert.equal(f.requests[0].useCastId, 'use-1'); assert.equal(f.controller.current.stage, 'spring');
  assert.equal(f.controller.current.arrived, false); assert.equal(f.controller.awaitingFacility(), false);
  assert.equal(f.events.find(e => e.kind === 'ploy-spring').warningMs, 900);
});
check('default update never applies a skill request without selection permission', () => {
  const f = fixture(); f.begin(); f.use(); f.controller.update(); assert.equal(f.requests.length, 0);
});
check('candidate selects first legal existing skill, never an invented skill or illegal outlet', () => {
  const f = fixture(); f.mutateContext = c => { c.skillCandidates = [
    {...c.skillCandidates[0], skill: 'new-trap'}, {...c.skillCandidates[0], legal: false}, c.skillCandidates[0]
  ]; };
  assert.equal(f.controller.candidate().skill.skill, 'scare'); f.spring(); assert.equal(f.requests[0].skill, 'scare');
  assert.deepEqual(Object.keys(f.requests[0]).sort(), ['destinationId', 'facilityId', 'intent', 'positionId', 'sequenceId', 'skill', 'target', 'useCastId'].sort());
});
check('native targeting mode omits target override and requires its native lock proof', () => {
  const f = fixture(); f.mutateContext = c => { c.skillCandidates[0].skill = 'slaughter'; c.skillCandidates[0].targetMode = 'native'; };
  f.spring(); assert.equal(f.requests[0].skill, 'slaughter'); assert.equal(Object.hasOwn(f.requests[0], 'target'), false);
});
for (const [name, mutate, expected] of [
  ['uses frequency only', c => { c.profile.source = 'observed-facility-uses'; }, 'completed-physical-exit-profile-unavailable'],
  ['no prior whole-body exit', c => { c.profile.lastExit.wholeBody = false; }, 'completed-physical-exit-profile-unavailable'],
  ['prior exit body outside outlet', c => { c.profile.lastExit.player.right = 1800; }, 'completed-physical-exit-profile-unavailable'],
  ['prior exit to different destination', c => { c.profile.lastExit.destinationId = 'other-stop'; }, 'completed-physical-exit-profile-unavailable'],
  ['insufficient weighted exits', c => { c.profile.effectiveSamples = 2; }, 'completed-physical-exit-profile-unavailable'],
  ['balanced facility habit', c => { c.profile.effectiveSamples = 5; }, 'completed-physical-exit-profile-unavailable'],
  ['stale live profile', c => { c.profile.checkedAt -= 251; }, 'completed-physical-exit-profile-unavailable'],
  ['stale physical geometry', c => { c.position.checkedAt -= 251; }, 'facility-exit-or-escape-proof-unavailable'],
  ['mismatched revision', c => { c.position.revision++; }, 'facility-exit-or-escape-proof-unavailable'],
  ['preview body', c => { c.player.previewData = true; }, 'facility-exit-or-escape-proof-unavailable'],
  ['narrow outlet', c => { c.position.bounds.right = c.position.bounds.left + 20; }, 'facility-exit-or-escape-proof-unavailable'],
  ['unsupported outlet', c => { c.position.supported = false; }, 'facility-exit-or-escape-proof-unavailable'],
  ['no safe escape', c => { c.escapeOptions.length = 0; }, 'facility-exit-or-escape-proof-unavailable'],
  ['same facility escape', c => { c.escapeOptions[0].facilityId = c.facility.id; }, 'facility-exit-or-escape-proof-unavailable'],
  ['escape blocked', c => { c.escapeOptions[0].usable = false; }, 'facility-exit-or-escape-proof-unavailable'],
  ['escape revision differs', c => { c.escapeOptions[0].revision++; }, 'facility-exit-or-escape-proof-unavailable'],
  ['escape destination equals ambush', c => { c.escapeOptions[0].destination = {...c.position.bounds}; }, 'facility-exit-or-escape-proof-unavailable'],
  ['danger slot occupied', c => { c.dangerSlot.free = false; }, 'legal-native-exit-skill-unavailable'],
  ['proposed native warning leaves no proven escape', c => { c.skillCandidates[0].escapeRouteIds = ['unproved']; }, 'legal-native-exit-skill-unavailable'],
  ['preview context', c => { c.previewData = true; }, 'facility-exit-or-escape-proof-unavailable'],
  ['preview historical exit', c => { c.profile.lastExit.previewData = true; }, 'completed-physical-exit-profile-unavailable']
]) check(`${name} safely blocks candidate instead of inventing evidence`, () => {
  const f = fixture(); f.mutateContext = mutate; assert.equal(f.controller.candidate().reason, expected);
  assert.equal(f.prepare().consumed, false); assert.equal(f.events.length, 0); assert.equal(f.requests.length, 0);
});
check('verified supported retreat is sufficient when another usable facility is absent', () => {
  const f = fixture(); f.mutateContext = c => { c.escapeOptions[0].kind = 'retreat'; delete c.escapeOptions[0].facilityId; };
  assert.equal(f.controller.candidate().eligible, true); f.spring(); assert.equal(f.requests.length, 1);
});
check('valve beside evidence and portal actual endpoint evidence use the same safe contract', () => {
  for (const kind of ['valve', 'portal']) { const f = fixture({kind}); f.spring(); assert.equal(f.requests.length, 1); assert.equal(f.controller.current.facilityKind, kind); }
});
check('candidate and host ack are revalidated after pending preparation', () => {
  const f = fixture(); f.prepare(); f.mutateContext = c => { c.profile.source = 'unknown'; };
  assert.equal(f.ack().consumed, false); assert.equal(f.controller.current, null); assert.equal(f.events.length, 0);
});
check('unconfirmed host suppression never emits A-S-5 or consumes frequency', () => {
  const f = fixture(); f.prepare(); f.holding = true; f.a.readFacilityWaitProof = () => ({confirmed: true, source: 'preview-host', pursuitStopped: true});
  assert.equal(f.controller.update({frequencyGranted: true}).consumed, false); assert.equal(f.events.length, 0);
});
check('lift arrival, ordinary facility log, old transaction and foreign actor do not count as use/exit', () => {
  const f = fixture(); f.begin();
  f.controller.observe('lift-arrived', {facilityId: f.ids.facilityId, stop: f.ids.destinationId});
  f.controller.observe('facility-use-start', f.useEvent({actor: 'boss'}));
  f.controller.observe('facility-use-start', f.useEvent({at: f.now - 500}));
  f.controller.observe('facility-exit', f.arrival());
  assert.equal(f.controller.current.useCastId, null); assert.equal(f.controller.current.arrived, false); assert.equal(f.requests.length, 0);
});
for (const [name, mutate] of [
  ['current target stop differs', p => { p.destination.destinationId = 'other-stop'; }],
  ['unknown destination source', p => { p.destination.source = 'frequency-guess'; }],
  ['different operation cast', p => { p.use.useCastId = 'use-other'; }],
  ['operation startedAt contradicts real start event', p => { p.use.startedAt--; }],
  ['destination stale', p => { p.destination.checkedAt -= 251; }],
  ['destination wrong revision', p => { p.destination.revision++; }]
]) check(`${name} blocks early warning without crediting a guessed break`, () => {
  const f = fixture(); f.begin(); f.mutateProof = mutate; f.use(); f.controller.update({allowCast: true});
  assert.equal(f.requests.length, 0); assert.equal(f.results().at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
});
check('native cooldown/slot gates are rechecked immediately before request', () => {
  const f = fixture(); f.begin(); f.use(); f.allowNative = false;
  assert.equal(f.controller.update({allowCast: true}).castAccepted, false); assert.equal(f.requests.length, 0);
  f.allowNative = true; f.mutateContext = c => { c.dangerSlot.free = false; };
  assert.equal(f.controller.update({allowCast: true}).castAccepted, false); assert.equal(f.requests.length, 0);
});
for (const [name, mutate] of [
  ['shorter warning', ack => { ack.warningMs = 899; }],
  ['missing normal cooldown guard', ack => { ack.guard.normalCooldown = false; }],
  ['exclusive-slot guard absent', ack => { ack.guard.exclusiveSlot = false; }],
  ['foreign actual lock', ack => { ack.actualLock.castId = 'another'; }],
  ['actual native lock seals all verified routes', ack => { ack.actualLock.escapeRouteIds = ['unproved']; }],
  ['wrong locked point', ack => { ack.lockedTarget.x++; }],
  ['unverified native mode', ack => { ack.mode = 'legacy-guess'; }]
]) check(`${name} never edits/repeats the accepted native cast`, () => {
  const f = fixture(); f.mutateAck = mutate; const result = f.spring(); assert.equal(result.castAccepted, true);
  assert.equal(f.requests.length, 1); assert.equal(f.controller.current, null); assert.equal(f.results().at(-1).result, 'aborted');
  assert.equal(f.controller.failures, 0); assert.equal(f.controller.update({allowCast: true}).castAccepted, false); assert.equal(f.requests.length, 1);
});
check('native rejection aborts the layout and retains already acknowledged budget consumption', () => {
  const f = fixture(); f.nativeAccepted = false; assert.equal(f.spring().castAccepted, false);
  assert.equal(f.results().at(-1).reason, 'native-rejected'); assert.equal(f.events.filter(e => e.frequencyConsumed).length, 1);
});
check('only genuine alternate facility use is a switch break', () => {
  const f = fixture(); f.begin(); const alternate = f.useEvent({facilityId: 'facility-other', useCastId: 'alternate-use'});
  f.controller.observe('facility-use-start', {...alternate, confirmed: false}); assert.equal(f.controller.current.stage, 'waiting');
  assert.equal(f.controller.observe('facility-use-start', alternate), true); assert.equal(f.results().at(-1).reason, 'player-used-other-facility');
  assert.equal(f.controller.failures, 1); assert.equal(f.controller.consecutiveBreaks, 1);
});
check('only observed physical return to a proven safe route is a retreat break', () => {
  const f = fixture(); f.begin(); const event = {confirmed: true, observed: true, source: 'actual-physics-retreat', actor: 'player',
    sequenceId: f.sequence, facilityId: f.ids.facilityId, useCastId: null, directionReversed: true, awayFromFacility: true,
    routeId: 'alternate-route', player: {...f.here}, revision: f.revision, checkedAt: f.now};
  f.controller.observe('action:move-left', event); assert.equal(f.controller.failures, 0);
  f.controller.observe('facility-retreated', {...event, directionReversed: false}); assert.equal(f.controller.failures, 0);
  f.controller.observe('facility-retreated', {...event, routeId: 'unproved'}); assert.equal(f.controller.failures, 0);
  f.controller.observe('facility-retreated', event); assert.equal(f.results().at(-1).reason, 'player-physically-retreated'); assert.equal(f.controller.failures, 1);
});
check('same-use whole-body arrival is recorded later, partial exit or floor arrival is ignored', () => {
  const f = fixture(); f.spring(); f.controller.observe('lift-arrived', f.arrival()); assert.equal(f.controller.current.arrived, false);
  f.controller.observe('facility-exit', {...f.arrival(), useCastId: 'foreign'}); assert.equal(f.controller.current.arrived, false);
  f.controller.observe('facility-exit', {...f.arrival(), player: observedBody({left: 1690, right: 1724, top: 1065, feet: 1135})});
  assert.equal(f.controller.current.arrived, false); f.controller.observe('facility-exit', f.arrival()); assert.equal(f.controller.current.arrived, true);
});
check('active spring polls same-operation body arrival without waiting to issue the initial warning', () => {
  const f = fixture(); f.spring(); assert.equal(f.controller.current.arrived, false); f.arrived = true;
  f.controller.update(); assert.equal(f.controller.current.arrived, true); assert.equal(f.requests.length, 1);
});
check('real valve use may consume its availability without losing the accepted operation', () => {
  const f = fixture({kind: 'valve'}); f.begin(); f.mutateContext = c => { c.facility.available = false; };
  f.use(); assert.equal(f.controller.current.useCastId, 'use-1'); assert.equal(f.controller.update({allowCast: true}).castAccepted, true);
});
check('layout timeout starts at real acknowledgement rather than pending host request', () => {
  const f = fixture(); f.prepare(); f.now += 1000; f.ack(); assert.equal(f.controller.current.preparedAt, 1000);
  assert.equal(f.controller.current.at, 2000); assert.equal(f.controller.current.activeAt, 2000);
});
check('preview positive hits, facility uses and exits cannot produce hit/cast/arrival', () => {
  const f = fixture(); f.begin(); f.actualUse = true;
  assert.equal(f.controller.observe('facility-use-start', f.useEvent({previewData: true})), false);
  assert.equal(f.controller.current.useCastId, null); assert.equal(f.controller.update({allowCast: true}).castAccepted, false);
  f.use(); f.controller.update({allowCast: true}); const id = f.controller.current.skillCastId;
  assert.equal(f.controller.observe('player-hit', {castId: id, amount: 100, previewData: true}), false);
  assert.equal(f.controller.current.hit, false); assert.equal(f.controller.observe('player-hit', {castId: id, amount: 100, source: 'preview:hit'}), false);
  assert.equal(f.controller.current.hit, false); assert.equal(f.controller.observe('facility-exit', {...f.arrival(), previewData: true}), false);
  assert.equal(f.controller.current.arrived, false);
});
check('actual hit remains hit when later native Parry cancellation occurs', () => {
  const f = fixture(); f.spring(); const id = f.controller.current.skillCastId;
  f.controller.observe('player-hit', {castId: id, amount: 100});
  f.controller.observe('facility-ambush-skill-cancelled', {confirmed: true, source: 'actual-native-cast', castId: id, skill: 'scare', reason: 'parried'});
  assert.equal(f.results().at(-1).result, 'hit'); assert.equal(f.controller.failures, 0);
});
check('post-cast geometry and safe-route evidence are reread before crediting a spring', () => {
  const f = fixture(); f.mutateAck = () => { f.revision++; };
  assert.equal(f.spring().castAccepted, true); assert.equal(f.requests.length, 1);
  assert.equal(f.events.filter(e => e.kind === 'ploy-spring').length, 0); assert.equal(f.results().at(-1).result, 'aborted');
});
check('hit and terminal require the native cast; released danger must be cleared before miss result', () => {
  const f = fixture(); f.spring(); const id = f.controller.current.skillCastId;
  f.controller.observe('player-hit', {castId: 'foreign', amount: 100}); assert.equal(f.controller.current.hit, false);
  f.controller.observe('player-hit', {castId: id, amount: 0}); assert.equal(f.controller.current.hit, false);
  f.controller.observe('player-hit', {castId: id, amount: 100}); assert.equal(f.controller.current.hit, true);
  assert.equal(f.finish({castId: 'foreign'}), false); f.castCleared = false; assert.equal(f.finish(), false);
  f.castCleared = true; assert.equal(f.finish(), true); assert.equal(f.results().at(-1).result, 'hit'); assert.equal(f.controller.failures, 0);
});
check('actual completed miss and actual positive environment damage lower the layout score', () => {
  const f = fixture(); f.spring(); f.finish(); assert.equal(f.results().at(-1).result, 'evaded');
  const lowered = f.controller.candidate().score; assert.ok(lowered < .87); f.now += 60000;
  assert.equal(f.controller.candidate().score > lowered, true); assert.equal(f.controller.failures, .5);
  const g = fixture(); g.begin(); g.controller.observe('environment-energy-hit', {amount: 0}); assert.equal(g.controller.failures, 0);
  g.controller.observe('turret-energy-hit', {removed: 2}); assert.equal(g.results().at(-1).result, 'countered'); assert.equal(g.controller.failures, 1);
});
check('two consecutive real breaks block repeated use rather than fabricating a new habit', () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) { f.sequence = `facility-${i}`; f.begin(); f.controller.observe('facility-use-start', f.useEvent({facilityId: 'other', useCastId: `other-${i}`})); }
  assert.equal(f.controller.consecutiveBreaks, 2); assert.equal(f.controller.candidate().reason, 'adaptation-required');
});
check('pause freezes pending state/phase and failure memory on the real world clock', () => {
  const f = fixture(); f.begin(); const before = f.controller.snapshot(); f.paused = true; f.phase = 'III';
  f.controller.update({frequencyGranted: true, allowCast: true}); f.controller.observe('facility-use-start', f.useEvent());
  assert.deepEqual(f.controller.snapshot(), before); f.paused = false; f.controller.update(); assert.equal(f.controller.current, null);
  assert.equal(f.results().at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
});
check('geometry revision, loss of escape or vanished hold abort without counting a break', () => {
  for (const mode of ['revision', 'escape', 'hold']) {
    const f = fixture(); f.begin(); f.use();
    if (mode === 'revision') f.revision++; else if (mode === 'escape') f.mutateContext = c => { c.escapeOptions.length = 0; }; else f.holding = false;
    f.controller.update({allowCast: true}); assert.equal(f.controller.current, null); assert.equal(f.results().at(-1).result, 'aborted');
    assert.equal(f.controller.failures, 0); assert.equal(f.requests.length, 0);
  }
});
check('accepted hit takes precedence over synchronous death cleanup and later escape', () => {
  const f = fixture(); f.spring(); const id = f.controller.current.skillCastId; f.inactive = true;
  f.controller.observe('player-hit', {castId: id, amount: 100}); f.controller.update(); assert.equal(f.results().at(-1).result, 'hit');
});
check('retry clears identities/memory and old operations cannot advance the new sequence', () => {
  const f = fixture(); f.spring(); const old = f.controller.current.skillCastId; f.controller.reset();
  assert.equal(f.controller.snapshot().history.length, 0); assert.equal(f.controller.snapshot().failures, 0);
  f.sequence = 'retry'; f.actualUse = false; f.begin();
  f.controller.observe('facility-ambush-skill-ended', {confirmed: true, source: 'actual-native-cast', castId: old, skill: 'scare', reason: 'complete'});
  f.controller.observe('facility-use-start', f.useEvent({sequenceId: 'facility-1'})); assert.equal(f.controller.current.useCastId, null);
});
check('synchronous destroy from start/result is idempotent and never asks for another native cast', () => {
  const f = fixture(); f.controller.emit = (kind, data) => { f.events.push({kind, ...data}); if (kind === 'ploy-start' || kind === 'ploy-result') f.controller.destroy(); };
  f.prepare(); const result = f.ack(); assert.equal(result.consumed, true); assert.equal(f.controller.current, null);
  f.controller.destroy(); assert.equal(f.results().length, 1); assert.equal(f.requests.length, 0); assert.equal(f.controller.awaitingFacility(), false);
});
check('pure layout never mutates actors, facilities or native cooldowns', () => {
  const f = fixture(); const native = Object.freeze({bossX: 1000, playerX: 1017, nextScare: 8000, nextAttack: 9000,
    blinkCooldown: 6500, doorOpen: true, valveOpen: false}); f.a.nativeState = native;
  const before = structuredClone(native); f.spring(); f.finish(); f.controller.destroy(); assert.deepEqual(native, before);
});
console.log(`PASS ${checked} pure facility-ambush contract checks; missing native exit/host capabilities keep live integration blocked.`);
