import {CUNNING_TUNING} from './CunningTuning.js';

const EPS = .001;
const finite = Number.isFinite;
const id = v => typeof v === 'string' && v.length > 0 || finite(v);
const point = p => !!p && finite(p.x) && finite(p.y);
const physicalBody = p => !!p && [p.left, p.right, p.top, p.feet].every(finite) && p.right > p.left && p.feet > p.top &&
  p.observed === true && p.source === 'physics' && p.previewData === false;
const centre = p => ({x: (p.left + p.right) / 2, y: p.feet});
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const SETUP_SKILLS = ['scare', 'shaftJet', 'magnetic', 'slaughter'];
const MELEE_SKILLS = ['scare', 'slaughter'];

export const FAKE_RECOVERY_TUNING = Object.freeze({
  minimumScore: CUNNING_TUNING.minimumScore, minimumSamples: CUNNING_TUNING.minimumSamples,
  failurePenalty: CUNNING_TUNING.failurePenalty, halfLife: CUNNING_TUNING.halfLife,
  sequenceTimeout: CUNNING_TUNING.sequenceTimeout, maxHistory: CUNNING_TUNING.maxHistory, evidenceMaxAgeMs: 250
});

/**
 * Pure contract only. No recovery animation, sound, pursuit or native timer is changed.
 * The current native core lacks this presentation contract, so it stays blocked.
 *
 * Adapter reads: now/phase/region/inactive/paused/capabilities. Capabilities include
 * ['fake-recovery-presentation','verified-pressure-release','guarded-melee-requests'].
 * readPressureReleaseProtocol() => {confirmed:true,source:'core-vfx-audio',protocolId,
 * trueRecoveryVisualId,trueRecoveryAudioId,fakeRecoveryVisualId,
 * fakeHasReleaseVisual:false,fakeHasReleaseAudio:false,worldClock:true}.
 * The protocol must be backed by actual normal-release art/audio and a distinct
 * fake presentation; strings or timing estimates are never gameplay evidence.
 * readFakeRecoveryContext() => {confirmed:true,checkedAt,revision,player,boss,
 * bossPlacement:{confirmed:true,revision,checkedAt,supported:true,clear:true,visible:true},
 * profile:{confirmed:true,observed:true,source:'observed-events',score,effectiveSamples},
 * setupSkill:'scare'|'shaftJet'|'magnetic'|'slaughter',meleeSkill:'scare'|'slaughter'}.
 * Both bodies are observed physics bodies with previewData:false.
 * A melee trigger additionally needs approach:{confirmed:true,physical:true,
 * source:'physics-step',discontinuous:false,fromAt,toAt,from:{x,y},to:{x,y}}.
 * It must match the previous and current observed body centres/world times exactly;
 * Blink, repositioning, preview and inferred movement never count as an approach.
 *
 * canStartSkill/castSkill use only core guarded existing skills, no target/timer
 * overrides. Accepted casts require mode:'core-guarded-request', castId and
 * warningMs >= normalWarningMs > 0. isCastCleared(castId) includes released damage.
 * canRequestFakeRecovery({setupCastId,sequenceId,protocolId}) must preserve all
 * original recovery/placement/pursuit rules and confirm the cast is fully over.
 * requestFakeRecovery(request) only creates its own visual presentation, returning
 * {accepted:true,confirmed:true,source:'core-presentation',presentationId,
 * setupCastId,sequenceId,protocolId,kind:'fake-recovery',hasReleaseVisual:false,
 * hasReleaseAudio:false,at,expiresAt,actorPoint:{x,y}} in the WORLD clock.
 * readFakeRecoveryPresentation(id) returns that same actual state plus active:true.
 * finishFakeRecovery({presentationId,setupCastId,sequenceId,reason}) owns only that
 * presentation and must not mutate original cast times, cooldowns or animations.
 */
export default class FakeRecoveryController {
  constructor(adapter, {emit = () => {}, tuning = {}} = {}) {
    this.a = adapter; this.emit = emit; this.t = {...FAKE_RECOVERY_TUNING, ...tuning}; this.destroyed = false; this.reset();
  }
  _read(method, ...args) { try { return this.a?.[method]?.(...args); } catch (error) { this.coreError = String(error?.message ?? error); return undefined; } }
  _now() { return this._read('now'); }
  _fresh(at, now) { return finite(at) && finite(now) && at <= now + EPS && now - at <= this.t.evidenceMaxAgeMs; }
  _advance(now) {
    if (!finite(now)) return;
    if (finite(this.lastAt)) this.failures *= 2 ** (-Math.max(0, now - this.lastAt) / this.t.halfLife);
    this.lastAt = finite(this.lastAt) ? Math.max(this.lastAt, now) : now;
  }
  _protocol() {
    const p = this._read('readPressureReleaseProtocol');
    return p?.confirmed === true && p.source === 'core-vfx-audio' && id(p.protocolId) && id(p.trueRecoveryVisualId) &&
      id(p.trueRecoveryAudioId) && id(p.fakeRecoveryVisualId) && p.fakeRecoveryVisualId !== p.trueRecoveryVisualId &&
      p.fakeHasReleaseVisual === false && p.fakeHasReleaseAudio === false && p.worldClock === true ? p : null;
  }
  _state(now) {
    const s = this._read('readFakeRecoveryContext'), placement = s?.bossPlacement;
    if (!s || s.confirmed !== true || !finite(s.revision) || !this._fresh(s.checkedAt, now) || !physicalBody(s.player) || !physicalBody(s.boss)) return null;
    if (!placement || placement.confirmed !== true || placement.revision !== s.revision || !this._fresh(placement.checkedAt, now) ||
        placement.supported !== true || placement.clear !== true || placement.visible !== true) return null;
    return s;
  }
  _ack(cast) { return cast?.accepted === true && cast.mode === 'core-guarded-request' && id(cast.castId) &&
    finite(cast.warningMs) && finite(cast.normalWarningMs) && cast.normalWarningMs > 0 && cast.warningMs >= cast.normalWarningMs; }
  _block(reason) { this.blocked = reason; return {eligible: false, reason}; }
  candidate() {
    const now = this._now(); this._advance(now);
    if (this.destroyed) return this._block('destroyed');
    if (this.resetting) return this._block('resetting');
    if (this.current || this.starting) return this._block('sequence-active');
    const caps = this._read('capabilities');
    if (!Array.isArray(caps) || !['fake-recovery-presentation', 'verified-pressure-release', 'guarded-melee-requests'].every(c => caps.includes(c)) ||
        !['requestFakeRecovery', 'readFakeRecoveryPresentation', 'finishFakeRecovery', 'canRequestFakeRecovery', 'isCastCleared', 'canStartSkill', 'castSkill'].every(method => typeof this.a?.[method] === 'function')) return this._block('fake-recovery-interface-unavailable');
    const protocol = this._protocol();
    if (!protocol) return this._block('true-release-visual-audio-unverified');
    if (!finite(now)) return this._block('clock-unavailable');
    if (this._read('inactive') !== false || this._read('paused') !== false) return this._block('combat-unavailable');
    const phase = this._read('phase'), region = this._read('region');
    if (!['II', 'III', 'berserk'].includes(phase)) return this._block(phase === 'I' ? 'phase-I' : 'phase-unavailable');
    if (!id(region)) return this._block('region-unavailable');
    if (this.consecutiveBreaks >= 2) return this._block('adaptation-required');
    const context = this._state(now), profile = context?.profile;
    if (!context) return this._block('live-physics-placement-unverified');
    if (!profile || profile.confirmed !== true || profile.observed !== true || profile.source !== 'observed-events' ||
        !finite(profile.score) || profile.score < 0 || profile.score > 1 || !finite(profile.effectiveSamples) ||
        profile.effectiveSamples < this.t.minimumSamples) return this._block('observed-profile-unavailable');
    const score = profile.score - this.failures * this.t.failurePenalty;
    if (score < this.t.minimumScore) return this._block('score-too-low');
    if (!SETUP_SKILLS.includes(context.setupSkill) || !MELEE_SKILLS.includes(context.meleeSkill)) return this._block('original-skill-unverified');
    const request = {skill: context.setupSkill, intent: 'fake-recovery'};
    if (this._read('canStartSkill', context.setupSkill, request) !== true) return this._block('setup-safety-gate');
    this.blocked = null;
    return {eligible: true, context, protocol, phase, region, score};
  }
  start({sequenceId, frequencyGranted = false} = {}) {
    if (frequencyGranted !== true || !id(sequenceId)) return {started: false, consumed: false, reason: 'shared-frequency-not-granted'};
    const choice = this.candidate();
    if (!choice.eligible) return {started: false, consumed: false, reason: choice.reason};
    const epoch = this.epoch; this.starting = true;
    const cast = this._read('castSkill', {skill: choice.context.setupSkill, intent: 'fake-recovery', sequenceId});
    this.starting = false;
    if (cast?.accepted !== true) return {started: false, consumed: false, reason: cast?.reason ?? 'setup-rejected'};
    if (this.destroyed || this.epoch !== epoch || this.current) return {started: false, consumed: true, reason: 'controller-unavailable-after-cast', castId: cast.castId};
    if (!this._ack(cast)) {
      this.blocked = 'setup-contract-unverified'; return {started: false, consumed: true, reason: this.blocked, castId: cast.castId};
    }
    const live = this._state(this._now());
    if (!live || live.revision !== choice.context.revision || this._read('phase') !== choice.phase || this._read('region') !== choice.region || this._read('inactive') !== false || this._read('paused') !== false) {
      this.blocked = 'setup-context-changed'; return {started: false, consumed: true, reason: this.blocked, castId: cast.castId};
    }
    this.current = {ployId: 'fake-recovery', sequenceId, at: this._now(), phase: choice.phase, region: choice.region,
      revision: choice.context.revision, protocolId: choice.protocol.protocolId, stage: 'setup',
      setupSkill: choice.context.setupSkill, meleeSkill: choice.context.meleeSkill, setupCastId: cast.castId,
      setupEnded: false, hit: false, score: choice.score};
    this._event('ploy-start', {region: choice.region, setupSkill: choice.context.setupSkill, castId: cast.castId,
      warningMs: cast.warningMs, bossLineId: 'B-S-1', params: {}});
    return {started: true, consumed: true, castId: cast.castId};
  }
  _event(kind, data = {}) { const q = this.current; this.emit(kind, {ployId: 'fake-recovery', sequenceId: q?.sequenceId, at: this._now(), ...data}); }
  _ownedPresentation(p, q) { return p?.source === 'core-presentation' && p.setupCastId === q.setupCastId && p.sequenceId === q.sequenceId && p.protocolId === q.protocolId && id(p.presentationId); }
  _disposePresentation(p, q, reason) {
    if (this._ownedPresentation(p, q)) this._read('finishFakeRecovery', {presentationId: p.presentationId, setupCastId: q.setupCastId, sequenceId: q.sequenceId, reason});
  }
  _validPresentation(p, q, now) {
    return p?.accepted === true && p.confirmed === true && p.source === 'core-presentation' && id(p.presentationId) &&
      p.setupCastId === q.setupCastId && p.sequenceId === q.sequenceId && p.protocolId === q.protocolId && p.kind === 'fake-recovery' &&
      p.hasReleaseVisual === false && p.hasReleaseAudio === false && finite(p.at) && p.at >= q.setupEndedAt - EPS && p.at <= now + EPS &&
      finite(p.expiresAt) && p.expiresAt > now && point(p.actorPoint);
  }
  _live() {
    const now = this._now(), q = this.current; this._advance(now);
    if (!q || this.destroyed) return null;
    const abort = reason => {this._end(q.hit ? 'hit' : 'aborted', reason); return null;};
    if (this._read('inactive') !== false) return abort('inactive');
    if (this._read('phase') !== q.phase) return abort('phase-changed');
    if (this._read('paused') !== false) return null;
    if (this._read('region') !== q.region) return abort('region-changed');
    if (!finite(now) || now < q.at || now - q.at >= this.t.sequenceTimeout) return abort('sequence-timeout-or-clock-reset');
    const protocol = this._protocol(), state = this._state(now);
    if (!protocol || protocol.protocolId !== q.protocolId || !state || state.revision !== q.revision) return abort('presentation-or-geometry-proof-changed');
    if (q.stage === 'fake') {
      const p = this._read('readFakeRecoveryPresentation', q.presentationId);
      if (!this._validPresentation(p, q, now) || p.presentationId !== q.presentationId || p.active !== true || distance(p.actorPoint, q.anchor) > EPS ||
          distance(centre(state.boss), q.anchor) > EPS) return abort('fake-presentation-ended-or-moved');
    }
    return state;
  }
  update() {
    let state = this._live(), q = this.current;
    if (!state || !q || q.stage === 'spring') return false;
    if (q.stage === 'setup') {
      if (!q.setupEnded || this._read('isCastCleared', q.setupCastId) !== true) return false;
      const request = {setupCastId: q.setupCastId, sequenceId: q.sequenceId, protocolId: q.protocolId};
      if (this._read('canRequestFakeRecovery', request) !== true) return false;
      const ack = this._read('requestFakeRecovery', request), now = this._now();
      if (this.current !== q || this.destroyed) {
        this._disposePresentation(ack, q, 'controller-unavailable');
        return false;
      }
      state = this._live();
      if (!state || this.current !== q) {this._disposePresentation(ack, q, 'live-proof-changed'); return false;}
      if (!this._validPresentation(ack, q, now) || ack.active !== true || distance(ack.actorPoint, centre(state.boss)) > EPS) {
        if (this._ownedPresentation(ack, q)) q.presentationId = ack.presentationId;
        this._end('aborted', ack?.reason ?? 'fake-presentation-contract-unverified'); return false;
      }
      q.stage = 'fake'; q.presentationId = ack.presentationId; q.anchor = {...ack.actorPoint};
      q.previousPlayer = centre(state.player); q.previousDistance = distance(q.previousPlayer, q.anchor); q.previousAt = now;
      this._event('assist-line', {id: 'A-S-6', lineId: 'A-S-6', reason: 'verified-fake-recovery', params: {}});
      return true;
    }
    const player = centre(state.player), currentDistance = distance(player, q.anchor), now = this._now();
    const motion = state.approach;
    const approach = motion?.confirmed === true && motion.physical === true && motion.source === 'physics-step' && motion.discontinuous === false &&
      finite(motion.fromAt) && Math.abs(motion.fromAt - q.previousAt) <= EPS && finite(motion.toAt) && Math.abs(motion.toAt - now) <= EPS &&
      point(motion.from) && distance(motion.from, q.previousPlayer) <= EPS && point(motion.to) && distance(motion.to, player) <= EPS &&
      now > q.previousAt && distance(player, q.previousPlayer) > EPS && currentDistance < q.previousDistance - EPS;
    q.previousPlayer = player; q.previousDistance = currentDistance; q.previousAt = now;
    if (!approach) return false;
    // Original melee safety includes rest, cooldown, gravity grace, slots, view and full placement.
    const request = {skill: q.meleeSkill, intent: 'fake-recovery', sequenceId: q.sequenceId};
    if (this._read('isCastCleared', q.setupCastId) !== true || this._read('canStartSkill', q.meleeSkill, request) !== true) return false;
    const cast = this._read('castSkill', request);
    if (this.current !== q || this.destroyed) return cast?.accepted === true;
    if (cast?.accepted !== true) {this._end('aborted', cast?.reason ?? 'melee-rejected'); return false;}
    if (!this._ack(cast)) {this._end('aborted', 'melee-contract-unverified'); return false;}
    q.stage = 'spring'; q.springCastId = cast.castId;
    const presentationId = q.presentationId; q.presentationId = null;
    this._read('finishFakeRecovery', {presentationId, setupCastId: q.setupCastId, sequenceId: q.sequenceId, reason: 'spring'});
    if (this.current !== q || this.destroyed) return true;
    this._event('ploy-spring', {region: q.region, skill: q.meleeSkill, castId: cast.castId, warningMs: cast.warningMs, target: cast.lockedTarget ?? null});
    return true;
  }
  _ended(kind, data, skill) {
    if (skill === 'scare') {
      if (kind === 'rush-end' || kind === 'pressure-ended' && data.attack === 'scare' || kind === 'pressure-cancelled' && data.attack === 'scare') return {complete: data.reason === 'complete' || kind === 'pressure-ended' && data.reason === undefined, parried: data.reason === 'parry', reason: data.reason};
    } else if (skill === 'shaftJet' && ['shaft-jet-ended', 'shaft-jet-end'].includes(kind)) return {complete: data.reason === 'complete', reason: data.reason};
    else if (skill === 'magnetic' && kind === 'magnetic-ended') return {complete: data.reason === 'complete', reason: data.reason};
    else if (skill === 'slaughter' && data.attack === 'slaughter' && ['arsenal-ended', 'arsenal-cancelled'].includes(kind)) return {complete: kind === 'arsenal-ended' || data.reason === 'complete', reason: data.reason};
    return null;
  }
  observe(kind, data = {}) {
    if (data.previewData === true) return false;
    // Actual matching damage can be the synchronous event that ends the encounter.
    const pending = this.current;
    if (pending?.stage === 'spring' && data.castId === pending.springCastId &&
        (kind === 'player-hit' || kind === 'rush-hit') && finite(data.amount) && data.amount > 0 &&
        data.previewData !== true && this._read('paused') === false) pending.hit = true;
    const state = this._live(), q = this.current;
    if (!state || !q) return false;
    if (kind === 'environment-energy-hit' && (finite(data.amount) && data.amount > 0 || finite(data.removed) && data.removed > 0) ||
        kind === 'turret-energy-hit' && finite(data.removed) && data.removed > 0) {
      this._end('countered', 'environment-counter'); return true;
    }
    if (q.stage === 'setup' && data.castId === q.setupCastId) {
      const ended = this._ended(kind, data, q.setupSkill);
      if (!ended) return false;
      if (ended.complete) {q.setupEnded = true; q.setupEndedAt = this._now();}
      else this._end('aborted', ended.reason ?? 'setup-cancelled');
      return true;
    }
    if (q.stage === 'spring' && data.castId === q.springCastId) {
      if ((kind === 'player-hit' || kind === 'rush-hit') && finite(data.amount) && data.amount > 0) {q.hit = true; return true;}
      const ended = this._ended(kind, data, q.meleeSkill);
      if (!ended) return false;
      if (q.hit) this._end('hit', ended.reason ?? 'native-melee-ended');
      else if (ended.parried) this._end('countered', 'native-melee-parried');
      else this._end(ended.complete ? 'evaded' : 'aborted', ended.reason ?? 'native-melee-ended');
      return true;
    }
    return false;
  }
  _end(result, reason) {
    const q = this.current; if (!q) return; this._advance(this._now());
    if (result === 'evaded' || result === 'countered') {this.failures++; this.consecutiveBreaks++;}
    else if (result === 'hit') this.consecutiveBreaks = 0;
    const row = {ployId: 'fake-recovery', sequenceId: q.sequenceId, result, reason, setupCastId: q.setupCastId,
      castId: q.springCastId ?? q.setupCastId, at: this._now(), failureWeight: this.failures, consecutiveBreaks: this.consecutiveBreaks, params: {}};
    this.history.push(row); if (this.history.length > this.t.maxHistory) this.history.shift();
    this.current = null;
    if (id(q.presentationId)) this._read('finishFakeRecovery', {presentationId: q.presentationId, setupCastId: q.setupCastId, sequenceId: q.sequenceId, reason});
    this._event('ploy-result', row);
  }
  snapshot() { return {blocked: this.blocked, coreError: this.coreError, failures: this.failures, consecutiveBreaks: this.consecutiveBreaks,
    current: this.current ? {...this.current, anchor: this.current.anchor ? {...this.current.anchor} : undefined,
      previousPlayer: this.current.previousPlayer ? {...this.current.previousPlayer} : undefined} : null,
    history: this.history.map(row => ({...row, params: {...row.params}}))}; }
  reset() {
    const q = this.current; this.current = null; this.epoch = (this.epoch ?? 0) + 1; this.resetting = true;
    this.failures = 0; this.consecutiveBreaks = 0; this.lastAt = null; this.blocked = null; this.coreError = null; this.history = [];
    if (id(q?.presentationId)) this._read('finishFakeRecovery', {presentationId: q.presentationId, setupCastId: q.setupCastId, sequenceId: q.sequenceId, reason: 'reset'});
    this.resetting = false;
  }
  destroy() {if (this.destroyed) return; this.destroyed = true; this.epoch++; this._end('aborted', 'shutdown');}
}
export {FakeRecoveryController};
