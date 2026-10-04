import {CUNNING_TUNING} from './CunningTuning.js';

const EPS = .001;
const finite = Number.isFinite;
const id = value => typeof value === 'string' && value.length > 0 || finite(value);
const interval = row => !!row && finite(row.left) && finite(row.right) && row.right > row.left && finite(row.y) && id(row.rootId);
const playerBounds = player => !!player && finite(player.left) && finite(player.right) && player.right > player.left && finite(player.feet);
const covered = (rows, target) => {
  let cursor = target.left;
  for (const row of rows.filter(row => interval(row) && row.rootId === target.rootId && Math.abs(row.y - target.y) <= EPS).sort((a, b) => a.left - b.left)) {
    if (row.left > cursor + EPS) break;
    if (row.right > cursor) cursor = row.right;
    if (cursor >= target.right - EPS) return true;
  }
  return false;
};
const behind = (target, player, direction) => direction === 'right' ? target.right <= player.left + EPS : direction === 'left' ? target.left >= player.right - EPS : false;
const sameTarget = (a, b) => interval(a) && interval(b) && a.rootId === b.rootId && Math.abs(a.y - b.y) <= EPS && a.left >= b.left - EPS && a.right <= b.right + EPS;

export const CUT_RETREAT_TUNING = Object.freeze({
  minimumScore: CUNNING_TUNING.minimumScore,
  failurePenalty: CUNNING_TUNING.failurePenalty,
  halfLife: CUNNING_TUNING.halfLife,
  sequenceTimeout: CUNNING_TUNING.sequenceTimeout,
  maxHistory: CUNNING_TUNING.maxHistory,
  evidenceMaxAgeMs: 250
});

/**
 * Pure controller, intentionally not connected to the native adapter.
 * The caller alone owns the shared phase/frequency budget and native skill updates.
 *
 * Required adapter (read-only queries unless noted):
 * now(), phase(), region(), inactive(), paused(), capabilities() => ['targeted-fracture']
 * readCutRetreatContext() => {
 *   checkedAt, revision, score, player:{left,right,feet,grounded:true},
 *   approach:{confirmed:true,physical:true,routeId,rootId,direction,intervals:[...]},
 *   rear:{confirmed:true,live:true,rootId,left,right,y,n?}, liveIntervals:[...],
 *   remainingRoute:{confirmed:true,reachable:true,routeId,revision,checkedAt}
 * }
 * Each interval is {rootId,left,right,y,live:true}; approach intervals represent
 * physically observed traversals, never Blink paths or guessed future movement.
 * readBridgeSnapshot(rootId) => {rootId,checkedAt,revision,player,liveIntervals,remainingRoute}
 * canStartSkill(skill,request) => true only when ALL original skill safety gates pass.
 * castSkill(request) [mutation] => {accepted,castId,lockedTarget,warningMs,normalWarningMs}
 * The fracture acknowledgement's lockedTarget must be within the verified rear.
 * Core fracture-cut/ended and arsenal-ended/cancelled events must contain castId;
 * fracture-cut additionally requires rootId. Player hits use their actual castId.
 */
export default class CutRetreatController {
  constructor(adapter, {emit = () => {}, tuning = {}} = {}) {
    this.a = adapter;
    this.emit = emit;
    this.t = {...CUT_RETREAT_TUNING, ...tuning};
    this.destroyed = false;
    this.reset();
  }

  _read(method, ...args) {
    try { return this.a?.[method]?.(...args); }
    catch (error) { this.coreError = String(error?.message ?? error); return undefined; }
  }
  _now() { return this._read('now'); }
  _fresh(value, now) { return finite(value) && value <= now + EPS && now - value <= this.t.evidenceMaxAgeMs; }
  _advance(now) {
    if (!finite(now)) return;
    if (finite(this.lastAt)) this.failures *= 2 ** (-Math.max(0, now - this.lastAt) / this.t.halfLife);
    this.lastAt = now;
  }
  _route(route, revision, now) {
    return !!route && route.confirmed === true && route.reachable === true && id(route.routeId) && route.revision === revision && this._fresh(route.checkedAt, now);
  }
  _block(reason) { this.blocked = reason; return {eligible: false, reason}; }

  candidate() {
    const now = this._now();
    this._advance(now);
    if (this.destroyed) return this._block('destroyed');
    if (this.current) return this._block('sequence-active');
    const capabilities = this._read('capabilities');
    if (!Array.isArray(capabilities) || !capabilities.includes('targeted-fracture')) return this._block('targeted-fracture-not-supported');
    if (!finite(now)) return this._block('clock-unavailable');
    if (this._read('inactive') !== false || this._read('paused') !== false) return this._block('combat-unavailable');
    const phase = this._read('phase');
    if (!['II', 'III', 'berserk'].includes(phase)) return this._block(phase === 'I' ? 'phase-I' : 'phase-unavailable');
    if (this._read('region') !== 'bridge') return this._block('outside-bridge');
    if (this.consecutiveBreaks >= 2) return this._block('adaptation-required');
    const context = this._read('readCutRetreatContext');
    if (!context || !this._fresh(context.checkedAt, now) || !finite(context.revision)) return this._block('live-context-unavailable');
    const {approach, rear, player, liveIntervals, remainingRoute} = context;
    if (!playerBounds(player) || player.grounded !== true) return this._block('player-support-unverified');
    if (!approach || approach.confirmed !== true || approach.physical !== true || !id(approach.routeId) || !['left', 'right'].includes(approach.direction) || !Array.isArray(approach.intervals)) return this._block('physical-approach-unavailable');
    if (!interval(rear) || rear.confirmed !== true || rear.live !== true || approach.rootId !== rear.rootId || !covered(approach.intervals, rear)) return this._block('rear-bridge-unverified');
    if (!behind(rear, player, approach.direction)) return this._block('target-not-behind');
    if (!Array.isArray(liveIntervals) || !covered(liveIntervals.filter(row => row.live === true), rear)) return this._block('rear-bridge-not-live');
    if (!this._route(remainingRoute, context.revision, now)) return this._block('remaining-route-unverified');
    if (!finite(context.score) || context.score < 0 || context.score > 1) return this._block('profile-score-unavailable');
    const score = Math.max(0, context.score - this.failures * this.t.failurePenalty);
    if (score < this.t.minimumScore) return this._block('score-too-low');
    const target = {rootId: rear.rootId, left: rear.left, right: rear.right, y: rear.y};
    const request = {skill: 'fracture', target, intent: 'cut-retreat'};
    if (this._read('canStartSkill', 'fracture', request) !== true) return this._block('fracture-safety-gate');
    this.blocked = null;
    return {eligible: true, score, target, direction: approach.direction, context, phase};
  }

  start({sequenceId, frequencyGranted = false} = {}) {
    if (frequencyGranted !== true || !id(sequenceId)) return {started: false, consumed: false, reason: 'shared-frequency-not-granted'};
    // Re-read everything; a candidate from an earlier frame is never sufficient.
    const choice = this.candidate();
    if (!choice.eligible) return {started: false, consumed: false, reason: choice.reason};
    const request = {skill: 'fracture', target: {...choice.target}, intent: 'cut-retreat', sequenceId};
    const cast = this._read('castSkill', request);
    if (cast?.accepted !== true) return {started: false, consumed: false, reason: cast?.reason ?? 'fracture-rejected'};
    if (!id(cast.castId) || !sameTarget(cast.lockedTarget, choice.target) || !finite(cast.warningMs) || !finite(cast.normalWarningMs) || cast.normalWarningMs <= 0 || cast.warningMs < cast.normalWarningMs) {
      // An accepted native cast is not repeated or edited. It continues as a single.
      this.blocked = 'fracture-contract-unverified';
      return {started: false, consumed: true, reason: this.blocked, castId: cast.castId};
    }
    this.current = {ployId: 'cut-retreat', sequenceId, phase: choice.phase, at: this._now(),
      stage: 'setup', direction: choice.direction, target: {...cast.lockedTarget},
      fractureCastId: cast.castId, initialRevision: choice.context.revision,
      cuts: [], cutAnnounced: false, setupEnded: false, hit: false, score: choice.score};
    const n = choice.context.rear.n;
    this._event('ploy-start', {region: 'bridge', setupSkill: 'fracture', castId: cast.castId,
      target: {...cast.lockedTarget}, warningMs: cast.warningMs, score: choice.score,
      bossLineId: finite(n) && n > 0 ? 'B-S-5' : 'B-S-1', params: finite(n) && n > 0 ? {n} : {}});
    return {started: true, consumed: true, castId: cast.castId};
  }

  _event(kind, data = {}) {
    const q = this.current;
    this.emit(kind, {ployId: 'cut-retreat', sequenceId: q?.sequenceId, at: this._now(), direction: q?.direction, ...data});
  }
  _snapshotBridge(q) {
    const now = this._now(), state = this._read('readBridgeSnapshot', q.target.rootId);
    if (!state || state.rootId !== q.target.rootId || !finite(state.revision) || state.revision < q.initialRevision || !this._fresh(state.checkedAt, now) || !playerBounds(state.player) || !Array.isArray(state.liveIntervals) || state.liveIntervals.some(row => !interval(row) || row.live !== true || row.rootId !== q.target.rootId)) return null;
    if (!this._route(state.remainingRoute, state.revision, now)) return null;
    return state;
  }
  _gone(state, target) {
    return !state.liveIntervals.some(row => Math.abs(row.y - target.y) <= EPS && row.left < target.right - EPS && row.right > target.left + EPS);
  }
  _confirmedCut(q, data) {
    if (data.castId !== q.fractureCastId || data.rootId !== q.target.rootId || !finite(data.removed) || data.removed <= 0 || !finite(data.left) || !finite(data.right) || data.right <= data.left || data.removed > data.right - data.left + EPS) return false;
    const cut = {rootId: data.rootId, left: data.left, right: data.right, y: q.target.y};
    if (!sameTarget(cut, q.target)) return false;
    const state = this._snapshotBridge(q);
    if (!state || !behind(cut, state.player, q.direction) || !this._gone(state, cut)) return false;
    q.cuts.push(cut);
    if (!q.cutAnnounced) {
      q.cutAnnounced = true;
      this._event('assist-line', {id: 'A-S-3', lineId: 'A-S-3', reason: 'verified-rear-cut', params: {}});
    }
    return true;
  }

  update() {
    const now = this._now();
    this._advance(now);
    const q = this.current;
    if (!q || this.destroyed) return false;
    if (this._read('inactive') !== false) { this._end('aborted', 'inactive'); return false; }
    if (this._read('phase') !== q.phase) { this._end('aborted', 'phase-changed'); return false; }
    if (this._read('paused') !== false) return false;
    if (this._read('region') !== 'bridge') { this._end('aborted', 'region-changed'); return false; }
    if (!finite(now) || now - q.at >= this.t.sequenceTimeout) { this._end('aborted', 'sequence-timeout'); return false; }
    if (q.stage !== 'setup' || !q.setupEnded) return false;
    const state = this._snapshotBridge(q);
    if (!state || !behind(q.target, state.player, q.direction) || !this._gone(state, q.target) || !covered(q.cuts, q.target)) {
      this._end('aborted', 'rear-cut-or-route-unverified');
      return false;
    }
    const request = {skill: 'slaughter', intent: 'cut-retreat', sequenceId: q.sequenceId};
    // No overrides of cooldowns, warning length, direction or per-slash height.
    if (this._read('canStartSkill', 'slaughter', request) !== true) return false;
    const cast = this._read('castSkill', request);
    if (cast?.accepted !== true) { this._end('aborted', cast?.reason ?? 'slaughter-rejected'); return false; }
    if (!id(cast.castId) || !finite(cast.warningMs) || !finite(cast.normalWarningMs) || cast.normalWarningMs <= 0 || cast.warningMs < cast.normalWarningMs) {
      this._end('aborted', 'slaughter-contract-unverified');
      return false;
    }
    q.stage = 'spring';
    q.springCastId = cast.castId;
    this._event('ploy-spring', {region: 'bridge', skill: 'slaughter', castId: cast.castId, warningMs: cast.warningMs, target: cast.lockedTarget ?? null});
    return true;
  }

  observe(kind, data = {}) {
    const q = this.current;
    if (!q || this.destroyed) return false;
    if (this._read('inactive') !== false) { this._end('aborted', 'inactive'); return false; }
    if (this._read('paused') !== false || this._read('region') !== 'bridge') return false;
    if (kind === 'environment-energy-hit' || kind === 'turret-energy-hit' && finite(data.removed) && data.removed > 0) {
      this._end('countered', 'environment-counter');
      return true;
    }
    if (q.stage === 'setup') {
      if (kind === 'fracture-cut') return this._confirmedCut(q, data);
      if (kind === 'fracture-ended' && data.castId === q.fractureCastId) {
        if (data.reason !== 'complete') { this._end('aborted', data.reason ?? 'fracture-cancelled'); return true; }
        if (data.rootId !== q.target.rootId || !finite(data.removed) || data.removed <= 0) { this._end('aborted', 'fracture-ended-unverified'); return true; }
        q.setupEnded = true;
        return true;
      }
      return false;
    }
    if (q.stage === 'spring' && data.castId === q.springCastId) {
      if (kind === 'player-hit' && finite(data.amount) && data.amount > 0) { q.hit = true; return true; }
      // Parrying one slash does not cancel the rest of the approved six-slash skill.
      if (kind === 'arsenal-projectile-parried') return true;
      if (kind === 'arsenal-ended' && data.attack === 'slaughter') { this._end(q.hit ? 'hit' : 'evaded', 'native-slaughter-complete'); return true; }
      if (kind === 'arsenal-cancelled' && data.attack === 'slaughter' && data.reason !== 'complete') { this._end(q.hit ? 'hit' : 'aborted', data.reason ?? 'slaughter-cancelled'); return true; }
    }
    return false;
  }

  _end(result, reason) {
    const q = this.current;
    if (!q) return;
    this._advance(this._now());
    if (result === 'evaded' || result === 'countered') { this.failures++; this.consecutiveBreaks++; }
    else if (result === 'hit') this.consecutiveBreaks = 0;
    const row = {ployId: q.ployId, sequenceId: q.sequenceId, result, reason, direction: q.direction,
      castId: q.springCastId ?? q.fractureCastId, consecutiveBreaks: this.consecutiveBreaks,
      failureWeight: this.failures, at: this._now(), params: {}};
    this.history.push(row);
    if (this.history.length > this.t.maxHistory) this.history.shift();
    this.current = null;
    this._event('ploy-result', row);
  }
  snapshot() { return {blocked: this.blocked, coreError: this.coreError, failures: this.failures, consecutiveBreaks: this.consecutiveBreaks, current: this.current ? {...this.current, target: {...this.current.target}, cuts: this.current.cuts.map(row => ({...row}))} : null, history: this.history.map(row => ({...row}))}; }
  reset() { this.current = null; this.failures = 0; this.consecutiveBreaks = 0; this.lastAt = null; this.blocked = null; this.coreError = null; this.history = []; }
  destroy() { if (this.destroyed) return; this._end('aborted', 'shutdown'); this.destroyed = true; }
}

export {CutRetreatController};
