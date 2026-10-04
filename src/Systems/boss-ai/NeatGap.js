import {CUNNING_TUNING} from './CunningTuning.js';

const EPS = .001;
const finite = Number.isFinite;
const id = value => typeof value === 'string' && value.length > 0 || finite(value);
const point = p => !!p && finite(p.x) && finite(p.y);
const body = p => !!p && [p.left, p.right, p.top, p.feet].every(finite) && p.right > p.left && p.feet > p.top;
const observedBody = (p, standing = true) => body(p) && p.observed === true && p.source === 'physics' && p.previewData === false && (!standing || p.grounded === true);
const contains = (gap, p) => body(p) && p.left >= gap.left + EPS && p.right <= gap.right - EPS && Math.abs(p.feet - gap.feet) <= EPS;
const column = c => !!c && id(c.id) && [c.x, c.width, c.topY, c.bottomY].every(finite) && c.width > 0 && c.bottomY > c.topY;
const intersectsColumn = (c, p) => p.left < c.x + c.width / 2 - EPS && p.right > c.x - c.width / 2 + EPS && p.top < c.bottomY - EPS && p.feet > c.topY + EPS;
const copyColumns = rows => rows.map(({id, x, width, topY, bottomY}) => ({id, x, width, topY, bottomY}));
export const neatGapColumnsSignature = rows => JSON.stringify(copyColumns(rows));

export const NEAT_GAP_TUNING = Object.freeze({
  minimumScore: CUNNING_TUNING.minimumScore, minimumSamples: CUNNING_TUNING.minimumSamples,
  minimumDirectionRatio: CUNNING_TUNING.minimumDirectionRatio,
  failurePenalty: CUNNING_TUNING.failurePenalty, halfLife: CUNNING_TUNING.halfLife,
  sequenceTimeout: CUNNING_TUNING.sequenceTimeout, maxHistory: CUNNING_TUNING.maxHistory, evidenceMaxAgeMs: 250
});

/** Derive real, body-wide gaps only between columns covering this standing floor. */
export function neatGapIntervals(columns, player, direction) {
  if (!Array.isArray(columns) || columns.length < 2 || columns.some(c => !column(c)) || !body(player) || !['left', 'right'].includes(direction)) return [];
  const height = player.feet - player.top, width = player.right - player.left, centre = (player.left + player.right) / 2;
  const rows = columns.filter(c => c.topY <= player.top + EPS && c.bottomY >= player.feet - EPS).sort((a, b) => a.x - b.x);
  const gaps = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i], left = a.x + a.width / 2, right = b.x - b.width / 2, x = (left + right) / 2;
    if (right - left <= width + EPS * 2 || direction === 'right' && x <= centre || direction === 'left' && x >= centre) continue;
    const gap = {id: String(a.id) + ':' + String(b.id), left, right, feet: player.feet, top: player.feet - height, bodyWidth: width, x, y: player.feet};
    if (!contains(gap, player) && !columns.some(c => intersectsColumn(c, {left: gap.left, right: gap.right, top: gap.top, feet: gap.feet}))) gaps.push(gap);
  }
  return gaps.sort((a, b) => Math.abs(a.x - centre) - Math.abs(b.x - centre));
}

/** Both the actual native lock and the directed original-range line must cross the gap. */
export function neatGapTrajectoryPasses(action, gap, castId) {
  if (!action || action.confirmed !== true || action.source !== 'actual-rush-warning' || action.castId !== castId ||
      ![action.x, action.y, action.dx, action.dy, action.range, action.targetX, action.targetY].every(finite) ||
      action.range <= 0 || Math.abs(Math.hypot(action.dx, action.dy) - 1) > EPS) return false;
  if (action.targetX <= gap.left + EPS || action.targetX >= gap.right - EPS || action.targetY < gap.top - EPS || action.targetY > gap.feet + EPS) return false;
  const tx = action.targetX - action.x, ty = action.targetY - action.y, length = Math.hypot(tx, ty);
  if (length <= EPS || Math.abs(tx / length - action.dx) > EPS || Math.abs(ty / length - action.dy) > EPS) return false;
  // Segment/rectangle clipping in feet coordinates; no simulated hit or damage is inferred.
  let enter = 0, exit = action.range;
  for (const [origin, delta, low, high] of [[action.x, action.dx, gap.left + EPS, gap.right - EPS], [action.y, action.dy, gap.top, gap.feet]]) {
    if (Math.abs(delta) <= EPS) { if (origin < low - EPS || origin > high + EPS) return false; continue; }
    const a = (low - origin) / delta, b = (high - origin) / delta;
    enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
    if (enter > exit + EPS) return false;
  }
  return exit >= Math.max(0, enter) - EPS;
}

/**
 * Pure west-tower subset. No native adapter is installed by this module.
 * The shared scheduler alone grants frequency and updates native skills.
 *
 * Required adapter:
 * now/phase/region/inactive/paused; capabilities() includes
 * ['verified-neat-gap','targeted-shaftJet','targeted-scare'].
 * readNeatGapContext() => {confirmed:true,checkedAt,revision,player,
 *   profile:{confirmed:true,observed:true,source:'observed-events',direction,score,effectiveSamples,share},
 *   support:{confirmed:true,standing:true,revision,checkedAt},
 *   bodyClear:{confirmed:true,clear:true,revision,checkedAt},
 *   safeRoutes:[{confirmed:true,reachable:true,safe:true,routeId,revision,checkedAt,destination:{left,right,top,feet}}...],
 *   shaftTarget:{confirmed:true,revision,checkedAt,x,y}}
 * player must be an observed actual physics body, grounded, previewData:false;
 * route destinations are proven supported clear bodies, never predicted inputs.
 * readNeatGapProof({gap,columns,columnsSignature,castId,revision}) => same
 * support/bodyClear/safeRoutes proof plus confirmed,checkedAt,revision,castId,columnsSignature.
 * canStartSkill(skill,request) preserves every native guard; isCastCleared(castId)
 * confirms the setup action and released damage slots have really cleared.
 * castSkill(request) uses core guarded requests only. Accepted acknowledgements
 * need mode:'core-guarded-request',castId,warningMs,normalWarningMs; shaftJet
 * supplies lockedColumns; scare supplies actualAction:{confirmed:true,
 * source:'actual-rush-warning',castId,x,y,targetX,targetY,dx,dy,range}.
 * All read proofs must use the current geometry revision and be <=250 world ms old.
 */
export default class NeatGapController {
  constructor(adapter, {emit = () => {}, tuning = {}} = {}) {
    this.a = adapter; this.emit = emit; this.t = {...NEAT_GAP_TUNING, ...tuning}; this.destroyed = false; this.reset();
  }
  _read(method, ...args) { try { return this.a?.[method]?.(...args); } catch (error) { this.coreError = String(error?.message ?? error); return undefined; } }
  _now() { return this._read('now'); }
  _fresh(at, now) { return finite(at) && finite(now) && at <= now + EPS && now - at <= this.t.evidenceMaxAgeMs; }
  _advance(now) {
    if (!finite(now)) return;
    if (finite(this.lastAt)) this.failures *= 2 ** (-Math.max(0, now - this.lastAt) / this.t.halfLife);
    this.lastAt = finite(this.lastAt) ? Math.max(this.lastAt, now) : now;
  }
  _proof(row, revision, now, flag) { return !!row && row.confirmed === true && row[flag] === true && row.revision === revision && this._fresh(row.checkedAt, now); }
  _routes(rows, revision, now, columns = []) {
    if (!Array.isArray(rows)) return false;
    const valid = rows.filter(r => this._proof(r, revision, now, 'reachable') && r.safe === true && id(r.routeId) && body(r.destination) && !columns.some(c => intersectsColumn(c, r.destination)));
    if (valid.length < 2) return false;
    return valid.some((a, i) => valid.slice(i + 1).some(b => a.routeId !== b.routeId &&
      (Math.abs(a.destination.left - b.destination.left) > EPS || Math.abs(a.destination.feet - b.destination.feet) > EPS)));
  }
  _state(now, standing = true) {
    const state = this._read('readNeatGapContext');
    if (!state || state.confirmed !== true || !finite(state.revision) || !this._fresh(state.checkedAt, now) || !observedBody(state.player, standing)) return null;
    if (standing && !this._proof(state.support, state.revision, now, 'standing') || !this._proof(state.bodyClear, state.revision, now, 'clear') || !this._routes(state.safeRoutes, state.revision, now)) return null;
    return state;
  }
  _gapProof(q, gap = q.gap) {
    const now = this._now(), proof = this._read('readNeatGapProof', {gap: {...gap}, columns: copyColumns(q.columns),
      columnsSignature: q.columnsSignature, castId: q.setupCastId, revision: q.revision});
    return !!proof && proof.confirmed === true && proof.castId === q.setupCastId && proof.columnsSignature === q.columnsSignature &&
      proof.revision === q.revision && this._fresh(proof.checkedAt, now) &&
      this._proof(proof.support, q.revision, now, 'standing') && this._proof(proof.bodyClear, q.revision, now, 'clear') &&
      this._routes(proof.safeRoutes, q.revision, now, q.columns);
  }
  _ack(cast) {
    return cast?.accepted === true && cast.mode === 'core-guarded-request' && id(cast.castId) &&
      finite(cast.warningMs) && finite(cast.normalWarningMs) && cast.normalWarningMs > 0 && cast.warningMs >= cast.normalWarningMs;
  }
  _block(reason) { this.blocked = reason; return {eligible: false, reason}; }
  candidate() {
    const now = this._now(); this._advance(now);
    if (this.destroyed) return this._block('destroyed');
    if (this.current) return this._block('sequence-active');
    const capabilities = this._read('capabilities');
    if (!Array.isArray(capabilities) || !['verified-neat-gap', 'targeted-shaftJet', 'targeted-scare'].every(c => capabilities.includes(c))) return this._block('neat-gap-interface-unavailable');
    if (!finite(now)) return this._block('clock-unavailable');
    if (this._read('inactive') !== false || this._read('paused') !== false) return this._block('combat-unavailable');
    const phase = this._read('phase');
    if (!['II', 'III', 'berserk'].includes(phase)) return this._block(phase === 'I' ? 'phase-I' : 'phase-unavailable');
    if (this._read('region') !== 'west') return this._block('outside-west-subset');
    if (this.consecutiveBreaks >= 2) return this._block('adaptation-required');
    const context = this._state(now), profile = context?.profile;
    if (!context) return this._block('live-geometry-proof-unavailable');
    if (!profile || profile.confirmed !== true || profile.observed !== true || profile.source !== 'observed-events' ||
        !['left', 'right'].includes(profile.direction) || !finite(profile.score) || profile.score < 0 || profile.score > 1 ||
        !finite(profile.effectiveSamples) || profile.effectiveSamples < this.t.minimumSamples ||
        !finite(profile.share) || profile.share < this.t.minimumDirectionRatio || profile.share > 1) return this._block('observed-direction-profile-unavailable');
    const score = profile.score - this.failures * this.t.failurePenalty;
    if (score < this.t.minimumScore) return this._block('score-too-low');
    if (!point(context.shaftTarget) || context.shaftTarget.confirmed !== true || context.shaftTarget.revision !== context.revision ||
        !this._fresh(context.shaftTarget.checkedAt, now)) return this._block('shaft-target-unverified');
    const target = {x: context.shaftTarget.x, y: context.shaftTarget.y};
    if (this._read('canStartSkill', 'shaftJet', {skill: 'shaftJet', target, intent: 'neat-gap'}) !== true) return this._block('shaft-safety-gate');
    this.blocked = null;
    return {eligible: true, score, context, phase, direction: profile.direction, target};
  }
  start({sequenceId, frequencyGranted = false} = {}) {
    if (frequencyGranted !== true || !id(sequenceId)) return {started: false, consumed: false, reason: 'shared-frequency-not-granted'};
    const choice = this.candidate();
    if (!choice.eligible) return {started: false, consumed: false, reason: choice.reason};
    const cast = this._read('castSkill', {skill: 'shaftJet', target: {...choice.target}, intent: 'neat-gap', sequenceId});
    if (cast?.accepted !== true) return {started: false, consumed: false, reason: cast?.reason ?? 'shaft-rejected'};
    const rows = cast.lockedColumns;
    if (!this._ack(cast) || !Array.isArray(rows) || rows.length < 2 || rows.some(c => !column(c)) || new Set(rows.map(c => c.id)).size !== rows.length) {
      this.blocked = 'shaft-contract-unverified'; return {started: false, consumed: true, reason: this.blocked, castId: cast.castId};
    }
    const state = this._state(this._now());
    if (!state || state.revision !== choice.context.revision) {
      this.blocked = 'post-cast-geometry-unverified'; return {started: false, consumed: true, reason: this.blocked, castId: cast.castId};
    }
    const q = {ployId: 'neat-gap', sequenceId, phase: choice.phase, at: this._now(), stage: 'setup', direction: choice.direction,
      revision: state.revision, setupCastId: cast.castId, columns: copyColumns(rows), columnsSignature: neatGapColumnsSignature(rows),
      setupEnded: false, entered: false, hit: false, score: choice.score};
    const gap = neatGapIntervals(q.columns, state.player, q.direction).find(g => this._gapProof(q, g));
    if (!gap) { this.blocked = 'real-safe-gap-unverified'; return {started: false, consumed: true, reason: this.blocked, castId: cast.castId}; }
    q.gap = gap; this.current = q;
    this._event('ploy-start', {region: 'west', setupSkill: 'shaftJet', castId: q.setupCastId, gap: {...gap}, target: {...choice.target},
      warningMs: cast.warningMs, bossLineId: 'B-S-1', assistLineId: 'A-S-4', params: {}});
    return {started: true, consumed: true, castId: q.setupCastId};
  }
  _event(kind, data = {}) { const q = this.current; this.emit(kind, {ployId: 'neat-gap', sequenceId: q?.sequenceId, at: this._now(), direction: q?.direction, ...data}); }
  _live() {
    const now = this._now(), q = this.current; this._advance(now);
    if (!q || this.destroyed) return null;
    const abort = reason => { this._end(q.hit ? 'hit' : 'aborted', reason); return null; };
    if (this._read('inactive') !== false) return abort('inactive');
    if (this._read('phase') !== q.phase) return abort('phase-changed');
    if (this._read('paused') !== false) return null;
    if (this._read('region') !== 'west') return abort('region-changed');
    if (!finite(now) || now < q.at || now - q.at >= this.t.sequenceTimeout) return abort('sequence-timeout-or-clock-reset');
    const state = this._state(now, false);
    if (!state || state.revision !== q.revision || !this._gapProof(q)) return abort('geometry-or-safe-route-changed');
    if (q.stage === 'setup' && !q.entered && state.player.grounded === true && contains(q.gap, state.player)) { q.entered = true; q.enteredAt = now; }
    return state;
  }
  update() {
    const state = this._live(), q = this.current;
    if (!state || !q || q.stage !== 'setup' || !q.setupEnded || !q.entered || state.player.grounded !== true || !contains(q.gap, state.player)) return false;
    if (this._read('isCastCleared', q.setupCastId) !== true) return false;
    const request = {skill: 'scare', target: {x: q.gap.x, y: q.gap.feet}, intent: 'neat-gap', sequenceId: q.sequenceId};
    if (this._read('canStartSkill', 'scare', request) !== true) return false;
    const cast = this._read('castSkill', request);
    if (cast?.accepted !== true) { this._end('aborted', cast?.reason ?? 'rush-rejected'); return false; }
    if (!this._ack(cast) || !neatGapTrajectoryPasses(cast.actualAction, q.gap, cast.castId)) {
      this._end('aborted', 'actual-rush-gap-lock-unverified'); return false;
    }
    q.stage = 'spring'; q.springCastId = cast.castId;
    this._event('ploy-spring', {region: 'west', skill: 'scare', castId: cast.castId, gap: {...q.gap},
      target: {x: cast.actualAction.targetX, y: cast.actualAction.targetY}, aimBase: {...request.target}, warningMs: cast.warningMs});
    return true;
  }
  observe(kind, data = {}) {
    if (data.previewData === true) return false;
    const state = this._live(), q = this.current;
    if (!state || !q) return false;
    if (kind === 'environment-energy-hit' || kind === 'turret-energy-hit' && finite(data.removed) && data.removed > 0) {
      this._end('countered', 'environment-counter'); return true;
    }
    if (q.stage === 'setup' && data.castId === q.setupCastId) {
      if (kind === 'shaft-jet-ended') {
        if (data.reason === 'complete') q.setupEnded = true;
        else this._end('aborted', data.reason ?? 'shaft-cancelled');
        return true;
      }
      if (kind === 'shaft-jet-end') {
        // The presentation event's reason=cancel lacks the original cancellation reason.
        if (data.reason === 'complete') q.setupEnded = true;
        else this._end('aborted', 'shaft-cancelled');
        return true;
      }
    }
    if (q.stage === 'spring' && data.castId === q.springCastId) {
      if ((kind === 'player-hit' || kind === 'rush-hit') && finite(data.amount) && data.amount > 0) { q.hit = true; return true; }
      if (kind === 'rush-end' || kind === 'pressure-ended' && data.attack === 'scare') {
        if (['parry', 'parried'].includes(data.reason)) this._end(q.hit ? 'hit' : 'countered', 'native-rush-parried');
        else if (data.reason === 'complete' || kind === 'pressure-ended' && data.reason === undefined) this._end(q.hit ? 'hit' : 'evaded', 'native-rush-complete');
        else this._end(q.hit ? 'hit' : 'aborted', data.reason ?? 'rush-cancelled');
        return true;
      }
      if (kind === 'pressure-cancelled' && data.attack === 'scare') {
        this._end(q.hit ? 'hit' : ['parry', 'parried'].includes(data.reason) ? 'countered' : 'aborted', data.reason ?? 'rush-cancelled'); return true;
      }
    }
    return false;
  }
  _end(result, reason) {
    const q = this.current; if (!q) return; this._advance(this._now());
    if (result === 'evaded' || result === 'countered') { this.failures++; this.consecutiveBreaks++; }
    else if (result === 'hit') this.consecutiveBreaks = 0;
    const row = {ployId: 'neat-gap', sequenceId: q.sequenceId, result, reason, direction: q.direction,
      castId: q.springCastId ?? q.setupCastId, setupCastId: q.setupCastId, at: this._now(),
      failureWeight: this.failures, consecutiveBreaks: this.consecutiveBreaks, params: {}};
    this.history.push(row); if (this.history.length > this.t.maxHistory) this.history.shift();
    this.current = null; this._event('ploy-result', row);
  }
  snapshot() { return {blocked: this.blocked, coreError: this.coreError, failures: this.failures, consecutiveBreaks: this.consecutiveBreaks,
    current: this.current ? {...this.current, gap: {...this.current.gap}, columns: copyColumns(this.current.columns)} : null,
    history: this.history.map(row => ({...row, params: {...row.params}}))}; }
  reset() { this.current = null; this.failures = 0; this.consecutiveBreaks = 0; this.lastAt = null; this.blocked = null; this.coreError = null; this.history = []; }
  destroy() { if (this.destroyed) return; this._end('aborted', 'shutdown'); this.destroyed = true; }
}
export {NeatGapController};
