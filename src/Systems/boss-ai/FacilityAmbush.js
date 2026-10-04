import {CUNNING_TUNING} from './CunningTuning.js';

const EPS = .001;
const finite = Number.isFinite;
const id = value => typeof value === 'string' && value.length > 0;
const body = p => !!p && [p.left, p.right, p.top, p.feet].every(finite) && p.right > p.left && p.feet > p.top;
const physical = p => body(p) && p.observed === true && p.source === 'physics' && p.previewData === false;
const point = p => !!p && finite(p.x) && finite(p.y);
const preview = row => row?.previewData === true || /^(preview|fixture|diagnostic)([-:/]|$)/i.test(String(row?.source ?? ''));
const contains = (a, b) => body(a) && body(b) && b.left >= a.left - EPS && b.right <= a.right + EPS && b.top >= a.top - EPS && b.feet <= a.feet + EPS;
const sameBody = (a, b) => body(a) && body(b) && ['left', 'right', 'top', 'feet'].every(key => Math.abs(a[key] - b[key]) <= EPS);
const copyBody = ({left, right, top, feet}) => ({left, right, top, feet});
const distinct = (a, b) => !sameBody(a, b);
const KINDS = ['elevator', 'portal', 'valve'];
const CAPABILITIES = ['verified-facility-ambush', 'observed-facility-use', 'observed-facility-exit', 'native-danger-slot'];
// Existing formal skill identities only; grouped selectors are not skills.
export const FACILITY_AMBUSH_SKILLS = Object.freeze(['scare', 'shaftJet', 'slaughter', 'missiles', 'magnetic', 'anchorSweep', 'airspace', 'fracture', 'overpressure', 'prediction', 'barrier', 'gravity', 'scavenger', 'drones', 'suppression']);
export const FACILITY_AMBUSH_TUNING = Object.freeze({
  minimumScore: CUNNING_TUNING.minimumScore, minimumSamples: CUNNING_TUNING.minimumSamples,
  minimumDirectionRatio: CUNNING_TUNING.minimumDirectionRatio, reliabilityWeight: CUNNING_TUNING.reliabilityWeight,
  sampleWeight: CUNNING_TUNING.sampleWeight, sampleScale: CUNNING_TUNING.sampleScale,
  failurePenalty: CUNNING_TUNING.failurePenalty, halfLife: CUNNING_TUNING.halfLife,
  sequenceTimeout: CUNNING_TUNING.sequenceTimeout, maxHistory: CUNNING_TUNING.maxHistory, evidenceMaxAgeMs: 250
});

/**
 * Pure future-host controller. No scene installation, actor/cooldown writes or
 * native facility inference. Frequency and native skill updates belong to host.
 *
 * Required common methods: now/phase/region/inactive/paused; capabilities() must
 * explicitly include CAPABILITIES above and targeted-<skill> or native-<skill>.
 * readFacilityAmbushContext({facilityId?,positionId?}) => confirmed:true,
 * source:'actual-facility-state', checkedAt, revision, player: observed physics
 * body {left,right,top,feet,observed:true,source:'physics',previewData:false},
 * facility:{confirmed:true,exists:true,available,id,kind:'elevator'|'portal'|'valve',
 *   place:{zh,en},revision,checkedAt},
 * position:{confirmed:true,source:'actual-facility-geometry',id,destinationId,
 *   kind:'exit'|'beside',bounds,target:{x,y},supported:true,clear:true,revision,checkedAt},
 * escapeOptions:[{confirmed:true,source:'actual-navigation-proof',kind:'facility'|'retreat',
 *   routeId,reachable:true,safe:true,supported:true,clear:true,destination:bounds,
 *   facilityId?,available?,usable?,revision,checkedAt}],
 * profile:{confirmed:true,observed:true,status:'known',source:'observed-facility-exits',
 *   facilityId,positionId,destinationId,effectiveSamples,totalEffectiveSamples,revision,checkedAt,
 *   lastExit:{confirmed:true,observed:true,source:'actual-physics-facility-exit',
 *     actor:'player',facilityId,positionId,destinationId,useCastId,wholeBody:true,at,player}},
 * dangerSlot:{confirmed:true,source:'native-danger-slots',exclusive:true,free:true,revision,checkedAt},
 * skillCandidates:[{confirmed:true,source:'native-skill-candidate',skill,
 *   positionId,destinationId,targetMode:'point'|'native',legal:true,normalWarningMs,
 *   escapeRouteIds:[...routes validated against this proposed native warning],revision,checkedAt}].
 * Past completed whole-body exits establish the profile. Usage frequency alone
 * never establishes a destination. At least one distinct reachable safe escape
 * option is required in the same current geometry revision (<=250 world ms old).
 *
 * readFacilityWaitProof({sequenceId,facilityId,positionId}) => confirmed:true,
 * observed:true,source:'actual-host-state',sequenceId,facilityId,pursuitStopped:true,
 * prepareStopped:true,revision,checkedAt. start() creates a pending wait without
 * consuming frequency or emitting subtitles. update({frequencyGranted:true})
 * consumes it only after this actual host acknowledgement, emitting A-S-5 once.
 *
 * facility-use-start observation: confirmed:true,observed:true,actor:'player',
 * source:'actual-facility-use',sequenceId,facilityId,useCastId,at,revision.
 * readFacilityAmbushProof({sequenceId,facilityId,positionId,useCastId}) =>
 * confirmed:true,source:'actual-facility-state',revision,checkedAt,
 * use:{confirmed:true,observed:true,source:'actual-facility-use',actor:'player',
 *   sequenceId,facilityId,useCastId,startedAt,status:'active'|'complete'},
 * destination:{confirmed:true,source:'actual-facility-state',facilityId,useCastId,
 *   positionId,destinationId,bounds,target,revision,checkedAt}, arrival?:{...
 *   actual-physics-facility-exit fields above, revision,checkedAt}.
 * Destination is the ACTUAL selected stop/portal endpoint/adjacent valve body
 * position, not an inferred arrival. When it matches the historical exit, the
 * controller requests normal warning EARLY during this actual operation; this
 * operation's whole-body arrival is recorded later, not required before warning.
 *
 * canStartSkill(skill,request) must preserve ALL original guards/normal cooldowns
 * and atomic exclusive danger-slot reservation. castSkill(request) is the sole
 * mutation; no cooldown, warning, direction, actor or facility override allowed.
 * Accepted ack: mode:'core-guarded-request',castId,warningMs,normalWarningMs,
 * lockedTarget (point mode), actualLock:{confirmed:true,source:'actual-native-lock',
 *   castId,positionId,destinationId,coversPosition:true,
 *   escapeRouteIds:[...actual lock leaves these verified routes safe],revision,checkedAt},
 * guard:{confirmed:true,source:'native-skill-guard',normalCooldown:true,exclusiveSlot:true}.
 * isCastCleared(castId) confirms action AND released dangerous ordnance clear.
 * Terminal event facility-ambush-skill-ended/cancelled: confirmed:true,
 * source:'actual-native-cast',castId,skill,reason. Ordinary same-cast player-hit
 * uses actual amount>0. No hit/arrival is inferred from timers or coordinates.
 *
 * Actual switch uses facility-use-start for a different facility. Actual retreat
 * uses facility-retreated with same sequence/facility/current useCastId (null
 * before use), confirmed:true,observed:true,actor:'player',source:
 * 'actual-physics-retreat',directionReversed:true,awayFromFacility:true,
 * routeId,player,revision,checkedAt; full body must be in
 * the verified alternate destination. Elevator arrival logs alone are ignored.
 */
export default class FacilityAmbushController {
  constructor(adapter, {emit = () => {}, tuning = {}} = {}) {
    this.a = adapter; this.emit = emit; this.t = {...FACILITY_AMBUSH_TUNING, ...tuning}; this.destroyed = false; this.reset();
  }
  _read(method, ...args) { try { return this.a?.[method]?.(...args); } catch (error) { this.coreError = String(error?.message ?? error); return undefined; } }
  _now() { return this._read('now'); }
  _fresh(at, now) { return finite(at) && finite(now) && at <= now + EPS && now - at <= this.t.evidenceMaxAgeMs; }
  _advance(now) {
    if (!finite(now) || this._read('paused') !== false) return;
    if (finite(this.lastAt)) this.failures *= 2 ** (-Math.max(0, now - this.lastAt) / this.t.halfLife);
    this.lastAt = finite(this.lastAt) ? Math.max(now, this.lastAt) : now;
  }
  _proof(row, revision, now) { return !!row && !preview(row) && row.confirmed === true && row.revision === revision && this._fresh(row.checkedAt, now); }
  _position(p, revision, now, player) {
    return this._proof(p, revision, now) && p.source === 'actual-facility-geometry' && id(p.id) && id(p.destinationId) &&
      ['exit', 'beside'].includes(p.kind) && p.supported === true && p.clear === true && body(p.bounds) && point(p.target) &&
      p.bounds.right - p.bounds.left >= player.right - player.left && p.bounds.feet - p.bounds.top >= player.feet - player.top &&
      p.target.x >= p.bounds.left && p.target.x <= p.bounds.right && p.target.y >= p.bounds.top && p.target.y <= p.bounds.feet;
  }
  _escapes(context, now) {
    return (Array.isArray(context.escapeOptions) ? context.escapeOptions : []).filter(row =>
      this._proof(row, context.revision, now) && row.source === 'actual-navigation-proof' && id(row.routeId) &&
      row.reachable === true && row.safe === true && row.supported === true && row.clear === true &&
      body(row.destination) && distinct(row.destination, context.position.bounds) &&
      row.destination.right - row.destination.left >= context.player.right - context.player.left &&
      row.destination.feet - row.destination.top >= context.player.feet - context.player.top &&
      (row.kind === 'retreat' || row.kind === 'facility' && id(row.facilityId) && row.facilityId !== context.facility.id && row.available === true && row.usable === true));
  }
  _context(now, current = this.current, available = !current?.useCastId) {
    const c = this._read('readFacilityAmbushContext', current ? {facilityId: current.facilityId, positionId: current.positionId} : {});
    if (!c || preview(c) || c.confirmed !== true || c.source !== 'actual-facility-state' || !finite(c.revision) || !this._fresh(c.checkedAt, now) || !physical(c.player)) return null;
    const f = c.facility;
    if (!this._proof(f, c.revision, now) || !id(f.id) || !KINDS.includes(f.kind) || f.exists !== true || available && f.available !== true ||
        !f.place || !['zh', 'en'].every(language => typeof f.place[language] === 'string' && f.place[language].trim().length > 0) ||
        !this._position(c.position, c.revision, now, c.player)) return null;
    if (f.kind === 'valve' && c.position.kind !== 'beside' || f.kind !== 'valve' && c.position.kind !== 'exit' || !this._escapes(c, now).length) return null;
    if (current && (c.revision !== current.revision || f.id !== current.facilityId || c.position.id !== current.positionId ||
        c.position.destinationId !== current.destinationId || !sameBody(c.position.bounds, current.bounds) ||
        Math.abs(c.position.target.x - current.target.x) > EPS || Math.abs(c.position.target.y - current.target.y) > EPS)) return null;
    return c;
  }
  _profile(c, now) {
    const p = c.profile, e = p?.lastExit;
    if (!this._proof(p, c.revision, now) || p.observed !== true || p.status !== 'known' || p.source !== 'observed-facility-exits' ||
        p.facilityId !== c.facility.id || p.positionId !== c.position.id || p.destinationId !== c.position.destinationId ||
        !finite(p.effectiveSamples) || p.effectiveSamples < this.t.minimumSamples || !finite(p.totalEffectiveSamples) || p.totalEffectiveSamples < p.effectiveSamples ||
        !e || preview(e) || e.confirmed !== true || e.observed !== true || e.source !== 'actual-physics-facility-exit' || e.actor !== 'player' ||
        e.facilityId !== p.facilityId || e.positionId !== p.positionId || e.destinationId !== p.destinationId || !id(e.useCastId) ||
        e.wholeBody !== true || !finite(e.at) || e.at > now || !physical(e.player) || !contains(c.position.bounds, e.player)) return null;
    const reliability = p.effectiveSamples / p.totalEffectiveSamples;
    if (reliability < this.t.minimumDirectionRatio) return null;
    const score = reliability * this.t.reliabilityWeight + Math.min(1, p.effectiveSamples / this.t.sampleScale) * this.t.sampleWeight - this.failures * this.t.failurePenalty;
    return {score, reliability, effectiveSamples: p.effectiveSamples};
  }
  _request(skill, c, sequenceId, useCastId) {
    const request = {skill: skill.skill, intent: 'facility-ambush', sequenceId, facilityId: c.facility.id, positionId: c.position.id,
      destinationId: c.position.destinationId, useCastId};
    if (skill.targetMode === 'point') request.target = {...c.position.target};
    return request;
  }
  _skill(c, now, sequenceId, useCastId) {
    const caps = this._read('capabilities'), slot = c.dangerSlot;
    if (!Array.isArray(caps) || !this._proof(slot, c.revision, now) || slot.source !== 'native-danger-slots' || slot.exclusive !== true || slot.free !== true) return null;
    return (Array.isArray(c.skillCandidates) ? c.skillCandidates : []).find(row => this._proof(row, c.revision, now) &&
      row.source === 'native-skill-candidate' && row.legal === true && FACILITY_AMBUSH_SKILLS.includes(row.skill) &&
      row.positionId === c.position.id && row.destinationId === c.position.destinationId && ['point', 'native'].includes(row.targetMode) &&
      Array.isArray(row.escapeRouteIds) && this._escapes(c, now).some(route => row.escapeRouteIds.includes(route.routeId)) &&
      finite(row.normalWarningMs) && row.normalWarningMs > 0 && caps.includes(`${row.targetMode === 'point' ? 'targeted' : 'native'}-${row.skill}`) &&
      this._read('canStartSkill', row.skill, this._request(row, c, sequenceId, useCastId)) === true) ?? null;
  }
  _block(reason) { this.blockedReason = reason; return {eligible: false, reason}; }
  candidate() {
    const now = this._now(); this._advance(now);
    if (this.destroyed) return this._block('destroyed');
    if (this.current) return this._block('sequence-active');
    const caps = this._read('capabilities');
    if (!Array.isArray(caps) || !CAPABILITIES.every(cap => caps.includes(cap))) return this._block('facility-ambush-interface-unavailable');
    if (!finite(now)) return this._block('clock-unavailable');
    if (this._read('inactive') !== false || this._read('paused') !== false) return this._block('combat-unavailable');
    const phase = this._read('phase');
    if (!['II', 'III', 'berserk'].includes(phase)) return this._block(phase === 'I' ? 'phase-I' : 'phase-unavailable');
    if (this.consecutiveBreaks >= 2) return this._block('adaptation-required');
    const context = this._context(now, null, true);
    if (!context) return this._block('facility-exit-or-escape-proof-unavailable');
    const profile = this._profile(context, now);
    if (!profile) return this._block('completed-physical-exit-profile-unavailable');
    if (profile.score < this.t.minimumScore) return this._block('score-too-low');
    const skill = this._skill(context, now);
    if (!skill) return this._block('legal-native-exit-skill-unavailable');
    this.blockedReason = null; return {eligible: true, phase, context, skill, ...profile};
  }
  start({sequenceId, frequencyGranted = false} = {}) {
    if (frequencyGranted !== true || !id(sequenceId)) return {started: false, pending: false, consumed: false, reason: 'shared-frequency-not-granted'};
    const choice = this.candidate();
    if (!choice.eligible) return {started: false, pending: false, consumed: false, reason: choice.reason};
    const {facility, position, revision} = choice.context;
    this.current = {ployId: 'facility-ambush', sequenceId, phase: choice.phase, region: this._read('region'), at: this._now(),
      stage: 'preparing', revision, facilityId: facility.id, facilityKind: facility.kind, place: {...facility.place},
      positionId: position.id, destinationId: position.destinationId, bounds: copyBody(position.bounds), target: {...position.target},
      score: choice.score, reliability: choice.reliability, effectiveSamples: choice.effectiveSamples,
      frequencyConsumed: false, useCastId: null, useStartedAt: null, skillCastId: null, arrived: false, hit: false};
    return {started: false, pending: true, consumed: false};
  }
  _event(kind, data = {}) { const q = this.current; this.emit(kind, {ployId: 'facility-ambush', sequenceId: q?.sequenceId, at: this._now(), ...data}); }
  _wait(q, now) {
    const proof = this._read('readFacilityWaitProof', {sequenceId: q.sequenceId, facilityId: q.facilityId, positionId: q.positionId});
    return this._proof(proof, q.revision, now) && proof.observed === true && proof.source === 'actual-host-state' &&
      proof.sequenceId === q.sequenceId && proof.facilityId === q.facilityId && proof.pursuitStopped === true && proof.prepareStopped === true;
  }
  _arrival(q, row, now) {
    return id(q.useCastId) && this._proof(row, q.revision, now) && row.observed === true && row.source === 'actual-physics-facility-exit' &&
      row.actor === 'player' && row.facilityId === q.facilityId && row.useCastId === q.useCastId && row.positionId === q.positionId &&
      row.destinationId === q.destinationId && row.wholeBody === true && physical(row.player) && contains(q.bounds, row.player);
  }
  _operation(q, c, now) {
    const proof = this._read('readFacilityAmbushProof', {sequenceId: q.sequenceId, facilityId: q.facilityId, positionId: q.positionId, useCastId: q.useCastId});
    if (!this._proof(proof, q.revision, now) || proof.source !== 'actual-facility-state') return null;
    const u = proof.use, d = proof.destination;
    if (!u || preview(u) || u.confirmed !== true || u.observed !== true || u.source !== 'actual-facility-use' || u.actor !== 'player' ||
        u.sequenceId !== q.sequenceId || u.facilityId !== q.facilityId || u.useCastId !== q.useCastId ||
        !finite(u.startedAt) || u.startedAt !== q.useStartedAt || u.startedAt < q.activeAt || u.startedAt > now || !['active', 'complete'].includes(u.status) ||
        !this._proof(d, q.revision, now) || d.source !== 'actual-facility-state' || d.facilityId !== q.facilityId || d.useCastId !== q.useCastId ||
        d.positionId !== q.positionId || d.destinationId !== q.destinationId || !sameBody(d.bounds, q.bounds) ||
        !point(d.target) || Math.abs(d.target.x - c.position.target.x) > EPS || Math.abs(d.target.y - c.position.target.y) > EPS) return null;
    if (this._arrival(q, proof.arrival, now)) q.arrived = true;
    return proof;
  }
  _live({duringUseEvent = false} = {}) {
    const now = this._now(), q = this.current;
    if (!q || this.destroyed) return null;
    if (this._read('paused') !== false) return null;
    this._advance(now);
    const abort = reason => { this._end(q.hit ? 'hit' : 'aborted', reason); return null; };
    if (this._read('inactive') !== false) return abort('inactive');
    if (this._read('phase') !== q.phase) return abort('phase-changed');
    if (!finite(now) || now < q.at || now - q.at >= this.t.sequenceTimeout) return abort('sequence-timeout-or-clock-reset');
    const context = this._context(now, q, !q.useCastId && !duringUseEvent);
    if (!context) return abort('geometry-or-escape-proof-changed');
    return context;
  }
  update({frequencyGranted = false, allowCast = false} = {}) {
    const none = {started: false, consumed: false, castAccepted: false};
    const c = this._live(), q = this.current, now = this._now();
    if (!c || !q) return none;
    if (q.stage === 'preparing') {
      if (frequencyGranted !== true || !this._wait(q, now)) { this.blockedReason = 'awaiting-real-host-wait-ack'; return none; }
      const profile = this._profile(c, now);
      if (!profile || profile.score < this.t.minimumScore || !this._skill(c, now, q.sequenceId)) {
        this._end('aborted', 'preparation-evidence-changed'); return none;
      }
      q.stage = 'waiting'; q.preparedAt = q.at; q.at = now; q.activeAt = now; q.frequencyConsumed = true; this.blockedReason = null;
      this._event('ploy-start', {region: q.region, setupSkill: null, setupIntent: 'wait-for-facility', facilityId: q.facilityId,
        positionId: q.positionId, score: q.score, effectiveSamples: q.effectiveSamples, reliability: q.reliability,
        frequencyConsumed: true, assistLineId: 'A-S-5', params: {place: {...q.place}}});
      return {started: true, consumed: true, castAccepted: false};
    }
    if (q.stage === 'spring') { this._operation(q, c, now); return none; }
    if (q.stage !== 'waiting' || !q.useCastId) return none;
    if (!this._wait(q, now)) { this._end('aborted', 'host-wait-no-longer-confirmed'); return none; }
    const operation = this._operation(q, c, now);
    if (!operation) { this._end('aborted', 'actual-use-destination-unverified'); return none; }
    if (allowCast !== true) return none;
    const skill = this._skill(c, now, q.sequenceId, q.useCastId);
    if (!skill) { this.blockedReason = 'legal-native-exit-skill-unavailable'; return none; }
    const request = this._request(skill, c, q.sequenceId, q.useCastId), cast = this._read('castSkill', request);
    if (cast?.accepted !== true) { this._end('aborted', cast?.reason ?? 'native-skill-rejected'); return none; }
    const lock = cast.actualLock, guard = cast.guard;
    const actualState = this._context(this._now(), q, false);
    if (preview(cast) || !actualState || cast.mode !== 'core-guarded-request' || !id(cast.castId) || !finite(cast.warningMs) ||
        cast.normalWarningMs !== skill.normalWarningMs || cast.warningMs < cast.normalWarningMs ||
        !this._proof(lock, q.revision, now) || lock.source !== 'actual-native-lock' || lock.castId !== cast.castId ||
        lock.positionId !== q.positionId || lock.destinationId !== q.destinationId || lock.coversPosition !== true ||
        !Array.isArray(lock.escapeRouteIds) || !this._escapes(actualState, now).some(route => lock.escapeRouteIds.includes(route.routeId) && skill.escapeRouteIds.includes(route.routeId)) ||
        guard?.confirmed !== true || preview(guard) || guard.source !== 'native-skill-guard' || guard.normalCooldown !== true || guard.exclusiveSlot !== true ||
        skill.targetMode === 'point' && (!point(cast.lockedTarget) || Math.abs(cast.lockedTarget.x - request.target.x) > EPS || Math.abs(cast.lockedTarget.y - request.target.y) > EPS)) {
      this._end('aborted', 'native-skill-contract-unverified');
      return {...none, castAccepted: true, reason: 'native-skill-contract-unverified'};
    }
    if (this.destroyed || this.current !== q) return {...none, castAccepted: true};
    q.stage = 'spring'; q.skill = skill.skill; q.skillCastId = cast.castId; this.blockedReason = null;
    this._event('ploy-spring', {region: this._read('region'), skill: q.skill, castId: cast.castId, useCastId: q.useCastId,
      facilityId: q.facilityId, positionId: q.positionId, destinationId: q.destinationId,
      target: skill.targetMode === 'point' ? {...cast.lockedTarget} : null, warningMs: cast.warningMs, arrived: q.arrived, params: {place: {...q.place}}});
    return {...none, castAccepted: true};
  }
  observe(kind, data = {}) {
    const q = this.current;
    if (!q || this.destroyed || preview(data) || this._read('paused') !== false) return false;
    if (q.stage === 'spring' && kind === 'player-hit' && data.castId === q.skillCastId && finite(data.amount) && data.amount > 0) { q.hit = true; return true; }
    const now = this._now();
    const actualUse = kind === 'facility-use-start' && data.confirmed === true && data.observed === true && data.actor === 'player' &&
      data.source === 'actual-facility-use' && data.sequenceId === q.sequenceId && id(data.facilityId) && id(data.useCastId) &&
      data.revision === q.revision && this._fresh(data.at, now) && data.at >= q.activeAt;
    const c = this._live({duringUseEvent: actualUse && data.facilityId === q.facilityId}), current = this.current;
    if (!c || !current || q !== current) return false;
    if (q.stage === 'preparing') return false;
    if (kind === 'environment-energy-hit' && (finite(data.amount) && data.amount > 0 || finite(data.removed) && data.removed > 0) ||
        kind === 'turret-energy-hit' && finite(data.removed) && data.removed > 0) { this._end('countered', 'environment-counter'); return true; }
    if (actualUse) {
      if (data.facilityId !== q.facilityId) { this._end(q.hit ? 'hit' : 'evaded', 'player-used-other-facility'); return true; }
      if (q.useCastId && q.useCastId !== data.useCastId) { this._end('aborted', 'operation-identity-changed'); return true; }
      q.useCastId = data.useCastId; q.useStartedAt ??= data.at;
      if (!this._operation(q, c, now)) this._end('aborted', 'actual-use-destination-unverified');
      return true;
    }
    if (kind === 'facility-retreated' && this._proof(data, q.revision, now) && data.confirmed === true && data.observed === true &&
        data.actor === 'player' && data.source === 'actual-physics-retreat' && data.directionReversed === true && data.awayFromFacility === true && data.sequenceId === q.sequenceId &&
        data.facilityId === q.facilityId && data.useCastId === q.useCastId && physical(data.player) &&
        this._escapes(c, now).some(row => row.routeId === data.routeId && contains(row.destination, data.player))) {
      this._end(q.hit ? 'hit' : 'evaded', 'player-physically-retreated'); return true;
    }
    if (kind === 'facility-exit' && this._arrival(q, data, now)) { q.arrived = true; return true; }
    if (q.stage === 'spring' && ['facility-ambush-skill-ended', 'facility-ambush-skill-cancelled'].includes(kind) &&
        data.confirmed === true && data.source === 'actual-native-cast' && data.castId === q.skillCastId && data.skill === q.skill) {
      if (data.reason === 'complete') {
        if (this._read('isCastCleared', q.skillCastId) !== true) return false;
        this._end(q.hit ? 'hit' : 'evaded', 'native-cast-complete');
      } else this._end(q.hit ? 'hit' : data.reason === 'parried' ? 'countered' : 'aborted', data.reason ?? 'native-cast-cancelled');
      return true;
    }
    return false;
  }
  awaitingFacility() { return !this.destroyed && !!this.current && ['preparing', 'waiting'].includes(this.current.stage); }
  ownsSelection() { return !this.destroyed && !!this.current; }
  _end(result, reason) {
    const q = this.current; if (!q) return; this._advance(this._now());
    // Unacknowledged pending waits are not completed layouts or failures.
    if (!q.frequencyConsumed) { this.current = null; this.blockedReason = reason; return; }
    if (result === 'evaded' || result === 'countered') { this.failures++; this.consecutiveBreaks++; }
    else if (result === 'hit') this.consecutiveBreaks = 0;
    const row = {ployId: q.ployId, sequenceId: q.sequenceId, result, reason, facilityId: q.facilityId, positionId: q.positionId,
      useCastId: q.useCastId, castId: q.skillCastId, arrived: q.arrived, failureWeight: this.failures,
      consecutiveBreaks: this.consecutiveBreaks, at: this._now(), params: {place: {...q.place}}};
    this.history.push(row); if (this.history.length > this.t.maxHistory) this.history.shift();
    this.current = null; this._event('ploy-result', row);
  }
  snapshot() { return {blockedReason: this.blockedReason, coreError: this.coreError, failures: this.failures, consecutiveBreaks: this.consecutiveBreaks,
    awaitingFacility: this.awaitingFacility(), current: this.current ? {...this.current, place: {...this.current.place}, bounds: {...this.current.bounds}, target: {...this.current.target}} : null,
    history: this.history.map(row => ({...row, params: {place: {...row.params.place}}}))}; }
  reset() { this.current = null; this.failures = 0; this.consecutiveBreaks = 0; this.lastAt = null; this.history = []; this.blockedReason = null; this.coreError = null; }
  destroy() { if (this.destroyed) return; this.destroyed = true; this._end('aborted', 'shutdown'); }
}
export {FacilityAmbushController};
