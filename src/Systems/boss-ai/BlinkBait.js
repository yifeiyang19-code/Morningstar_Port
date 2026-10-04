import { CUNNING_TUNING } from './CunningTuning.js';

export const BLINK_BAIT_TUNING = Object.freeze({ ...CUNNING_TUNING, blinkWindow: 6500 });
const REQUIRED = ['now', 'phase', 'region', 'inactive', 'paused', 'canSelect',
  'blinkBaitProfile', 'blinkState', 'canBlinkSetup', 'canBlinkSpring', 'cast', 'advance', 'castState'];
const castId = value => typeof value === 'string' && value.length > 0;

// Core snapshots are already observed events with the existing 60-second decay.
// The core exposes Blink timing under magnetic threat, not a magnetization
// opportunity count. Keep that denominator honest; the live sequence still
// requires an actual magnetization followed by a proven Blink clear.
export function blinkBaitScore(profile, penalty = 0, tuning = BLINK_BAIT_TUNING) {
  let samples, clears, source;
  if (profile?.source === 'observed-events' && profile.destroyed !== true && profile.blink?.status === 'known') {
    samples = profile.blink.effectiveSamples;
    const rows = profile.blink.stages;
    if (!Array.isArray(rows) || rows.some(row => !Number.isFinite(row.effectiveSamples) || row.effectiveSamples < 0)) return null;
    clears = rows.filter(row => ['magnetic', 'rail-tether'].includes(row.skill) &&
      ['gather', 'volley', 'recover', 'projectiles'].includes(row.stage)).reduce((sum, row) => sum + row.effectiveSamples, 0);
    source = 'core-magnetic-blink-timing';
  } else if (profile?.source === 'observed-magnetic-responses') {
    samples = profile.magnetizedSamples; clears = profile.blinkClears; source = profile.source;
  } else return null;
  if (![samples, clears].every(Number.isFinite) || samples < tuning.minimumSamples || clears < tuning.minimumSamples || clears > samples) return null;
  const reliability = clears / samples;
  if (reliability < tuning.minimumDirectionRatio) return null;
  const strength = Math.min(1, clears / tuning.sampleScale);
  return { reliability, effectiveSamples: clears, opportunities: samples, source,
    score: reliability * tuning.reliabilityWeight + strength * tuning.sampleWeight - penalty };
}
export function blinkBaitWindow(state, tuning = BLINK_BAIT_TUNING) {
  if (!state || !state.clockDomain || ![state.now, state.lastUsedAt, state.cooldownMs].every(Number.isFinite) ||
    state.cooldownMs <= 0 || state.now < state.lastUsedAt) return null;
  const deadline = state.lastUsedAt + Math.min(tuning.blinkWindow, state.cooldownMs);
  return { at: state.lastUsedAt, deadline, remainingMs: Math.max(0, deadline - state.now),
    clockDomain: state.clockDomain, isBlinking: state.isBlinking === true };
}

// Adapter-only orchestration; no actor, action, cooldown, warning or damage writes.
// Extra adapter contract:
// blinkBaitProfile() -> scene.bossCore.playerProfile() unchanged; null/unknown blocks.
// Alternatively, provide separately observed completed magnetic-response weights.
// blinkState() -> {clockDomain, now, lastUsedAt, cooldownMs, isBlinking}, all on
// the actual Blink ability's clock, never encounter-time minus scene-time.
// castState(skill, nativeCastId) -> {known, status:'active'|'complete'|'cancel',
// active, dangerous}; include already released crates/phantoms, not just caster.
// canBlinkSetup()/canBlinkSpring() must preserve ALL native candidate gates.
// cast/advance must support 'magnetic' and 'slaughter' with native castIds.
// Both requests have target=null; core requestSkill must omit target for them.
// The parent owns a single global active ploy and interval; allowStart=false
// prevents this child starting while another ploy holds the shared budget.
export default class BlinkBait {
  constructor(adapter, { tuning = BLINK_BAIT_TUNING, emit = () => {} } = {}) {
    this.a = adapter; this.t = tuning; this.emit = emit;
    this.current = null; this.serial = 0; this.phase = null; this.nextAt = Infinity;
    this.last = typeof adapter?.now === 'function' ? adapter.now() : 0;
    this.failures = 0; this.consecutiveBreaks = 0; this.history = [];
    this.destroyed = false; this.blockedReason = null;
  }
  missing() { return REQUIRED.filter(key => typeof this.a?.[key] !== 'function'); }
  event(kind, data) { this.emit(kind, { at: this.a.now(), ployId: 'blink-bait', ...data }); }
  blocked(reason) { this.blockedReason = reason; return { eligible: false, reason }; }
  candidate() {
    const missing = this.missing();
    if (missing.length) return this.blocked(`missing-adapter:${missing.join(',')}`);
    if (this.destroyed || this.a.inactive() || this.a.paused()) return this.blocked('inactive-or-paused');
    if (!this.t.intervals[this.phase]) return this.blocked('phase-disallows-ploy');
    if (this.current) return this.blocked('already-active');
    if (this.a.now() < this.nextAt) return this.blocked('interval');
    if (this.consecutiveBreaks >= 2) return this.blocked('two-consecutive-cracks');
    if (this.a.region() !== 'cargo') return this.blocked('outside-cargo');
    const choice = blinkBaitScore(this.a.blinkBaitProfile(), this.failures * this.t.failurePenalty, this.t);
    if (!choice || choice.score < this.t.minimumScore) return this.blocked('no-reliable-blink-profile');
    if (!blinkBaitWindow(this.a.blinkState(), this.t)) return this.blocked('missing-native-blink-clock');
    if (!this.a.canSelect() || !this.a.canBlinkSetup()) return this.blocked('native-setup-unavailable');
    this.blockedReason = null; return { eligible: true, ...choice };
  }
  awaitingBlink() { return !!(this.current && this.current.stage !== 'spring' && this.current.magnetized && this.current.blinkAt === null); }
  ownsSelection() { return this.current !== null; }
  tick() {
    if (this.destroyed) return;
    const missing = this.missing();
    if (missing.length) { this.blockedReason = `missing-adapter:${missing.join(',')}`; if (this.current) this.end('aborted', this.blockedReason); return; }
    const now = this.a.now(), dt = Math.max(0, now - this.last); this.last = now;
    this.failures *= 2 ** (-dt / this.t.halfLife);
    const q = this.current;
    if (q?.hit && (q.finished || this.a.inactive())) { this.end('hit', 'native-cast-complete'); return; }
    const phase = this.a.phase();
    if (phase !== this.phase) {
      this.phase = phase; this.nextAt = this.t.intervals[phase] ? now + this.t.intervals[phase] : Infinity;
      if (q) { this.end('aborted', 'phase-changed'); return; }
    }
    if (this.a.inactive()) {
      if (q) this.end('aborted', 'inactive');
      else if (this.t.intervals[phase]) this.nextAt = now + this.t.intervals[phase];
      return;
    }
    if (this.a.paused() || !q) return;
    if (this.a.region() !== 'cargo') { this.end('aborted', 'region-changed'); return; }
    if (q.pendingSetupCancel) { this.end('aborted', 'magnetic-clear-cancelled'); return; }
    if (q.finished) { this.end(q.hit ? 'hit' : 'evaded', 'native-cast-complete'); return; }
    if (now - q.at >= this.t.sequenceTimeout) { this.end('aborted', 'sequence-timeout'); return; }
    const skill = q.stage === 'spring' ? 'slaughter' : 'magnetic';
    const state = this.a.castState(skill, q.stage === 'spring' ? q.castId : q.setupCastId);
    if (!state?.known || typeof state.active !== 'boolean' || typeof state.dangerous !== 'boolean') {
      this.blockedReason = 'missing-authoritative-cast-state'; this.end('aborted', this.blockedReason); return;
    }
    if (state.status === 'cancel') {
      // Native Arsenal's old log lacks an ID. Only the adapter's accepted-cast
      // ledger can prove ownership; never infer it from the castless event alone.
      const emp = q.stage === 'spring' && state.castId === q.castId && state.reason === 'console-emp';
      this.end(q.stage === 'spring' && q.hit ? 'hit' : emp ? 'countered' : 'aborted', emp ? 'console-emp' : 'native-cast-cancelled'); return;
    }
    if (q.stage === 'spring') {
      if (state.status === 'complete' && !state.active && !state.dangerous) this.end(q.hit ? 'hit' : 'evaded', 'native-cast-complete');
      return;
    }
    if (state.status === 'complete') q.setupEnded = true;
    if (q.blinkAt !== null) {
      const window = blinkBaitWindow(this.a.blinkState(), this.t);
      if (!window || window.clockDomain !== q.blinkClock || window.at !== q.blinkAt) {
        this.end('aborted', 'blink-clock-or-use-changed'); return;
      }
      if (window.remainingMs <= 0) { this.end('aborted', 'blink-window-expired'); return; }
    } else if (q.setupEnded && !state.active && !state.dangerous && !q.magnetized) {
      this.end('evaded', 'blink-preserved');
    }
  }
  select(delta, { allowStart = true } = {}) {
    this.tick();
    if (this.destroyed || this.missing().length || this.a.inactive() || this.a.paused()) return null;
    const q = this.current;
    if (q) {
      if (q.stage !== 'waiting' || !q.setupEnded) return null;
      const state = this.a.castState('magnetic', q.setupCastId);
      if (!state?.known || state.active || state.dangerous || !this.a.canSelect()) { this.blockedReason = 'awaiting-native-threat-slots'; return null; }
      if (!this.a.canBlinkSpring()) { this.end('aborted', 'native-spring-unavailable'); return null; }
      const window = blinkBaitWindow(this.a.blinkState(), this.t);
      if (!window || window.remainingMs <= 0 || window.at !== q.blinkAt || window.clockDomain !== q.blinkClock) { this.end('aborted', 'blink-window-expired'); return null; }
      const target = null;
      const cast = this.a.cast('slaughter', target, q.sequenceId);
      if (!cast?.accepted || !castId(cast.castId)) { this.end('aborted', cast?.reason ?? 'untracked-or-rejected-spring'); return cast?.accepted ? this.a.advance('slaughter', delta) : null; }
      q.stage = 'spring'; q.castId = cast.castId; q.hit = false; q.target = cast.lockedTarget ?? target;
      this.blockedReason = null;
      this.event('ploy-spring', { sequenceId: q.sequenceId, skill: 'slaughter', castId: q.castId, target: q.target,
        warningMs: cast.warningMs, mode: cast.mode, targetMode: 'native-per-strike-lock', blinkRemainingMs: window.remainingMs, blinkClockDomain: window.clockDomain });
      return this.a.advance('slaughter', delta);
    }
    if (!allowStart) { this.blockedReason = 'parent-budget-held'; return null; }
    const choice = this.candidate(); if (!choice.eligible) return null;
    const target = null, sequenceId = `blink-bait-${++this.serial}`;
    const cast = this.a.cast('magnetic', target, sequenceId);
    if (!cast?.accepted) { this.blockedReason = cast?.reason ?? 'native-setup-rejected'; return null; }
    if (!castId(cast.castId)) { this.blockedReason = 'untracked-setup-cast'; return this.a.advance('magnetic', delta); }
    this.current = { sequenceId, at: this.a.now(), stage: 'setup', setupCastId: cast.castId, setupEnded: false,
      magnetized: false, nativeAtMagnetize: null, nativeClockAtMagnetize: null, lastBlinkAtMagnetize: null, blinkAt: null,
      blinkClock: null, castId: null, hit: false, finished: false, score: choice.score, mode: cast.mode };
    this.nextAt = this.a.now() + this.t.intervals[this.phase]; this.blockedReason = null;
    this.event('ploy-start', { sequenceId, region: 'cargo', setupSkill: 'magnetic', setupCastId: cast.castId,
      score: choice.score, effectiveSamples: choice.effectiveSamples, reliability: choice.reliability, mode: cast.mode });
    return this.a.advance('magnetic', delta);
  }
  observe(kind, data = {}) {
    const q = this.current; if (!q || this.destroyed || data.previewData === true) return;
    // Death may cancel the caster synchronously after the final actual damage log.
    if (kind === 'player-hit' && q.stage === 'spring' && data.castId === q.castId && Number.isFinite(data.amount) && data.amount > 0) { q.hit = true; return; }
    if (q.stage === 'spring' && q.hit && this.a.inactive()) { q.finished = true; return; }
    if (this.a.inactive() || this.a.phase() !== this.phase || this.a.region() !== 'cargo') { this.end('aborted', 'inactive-region-or-phase'); return; }
    if (this.a.paused()) return;
    // A generic cancellation clear may only be upgraded by its owned terminal.
    if (q.pendingSetupCancel && !(kind === 'magnetic-ended' && data.castId === q.setupCastId)) return;
    if (kind === 'environment-energy-hit' || kind === 'turret-energy-hit' && data.removed > 0) { this.end(q.stage === 'spring' && q.hit ? 'hit' : 'countered', 'environment-counter'); return; }
    if (q.stage !== 'spring' && kind === 'parry-success') { this.end('countered', 'setup-parried'); return; }
    if (q.stage !== 'spring' && data.castId === q.setupCastId) {
      if (kind === 'magnetic-magnetized') {
        const state = this.a.blinkState(), window = blinkBaitWindow(state, this.t);
        if (!window) { this.end('aborted', 'missing-native-blink-clock'); return; }
        if (!q.magnetized && q.blinkAt === null) {
          q.magnetized = true; q.nativeAtMagnetize = state.now; q.nativeClockAtMagnetize = state.clockDomain; q.lastBlinkAtMagnetize = state.lastUsedAt;
        }
      }
      if (kind === 'magnetic-demagnetized' && q.magnetized) {
        if (data.reason === 'blink') {
          const state = this.a.blinkState(), window = blinkBaitWindow(state, this.t);
          if (!window || window.clockDomain !== q.nativeClockAtMagnetize || !window.isBlinking || window.remainingMs <= 0 || window.at <= q.lastBlinkAtMagnetize || window.at < q.nativeAtMagnetize) {
            this.end('aborted', 'unproven-blink-clear'); return;
          }
          q.magnetized = false; q.blinkAt = window.at; q.blinkClock = window.clockDomain; q.stage = 'waiting';
          this.event('assist-line', { id: 'A-S-2', lineId: 'A-S-2', reason: 'actual-blink-clear', params: {} });
        } else if (data.reason === 'timeout') this.end('evaded', 'blink-preserved');
        else if (data.reason === 'cancel') {
          // Core sends this before magnetic-ended's actual cancellation detail.
          // Keep it only until the next tick; an absent terminal is an abort.
          q.magnetized = false; q.pendingSetupCancel = true;
        } else this.end('aborted', 'magnetic-clear-cancelled');
      }
      if (kind === 'magnetic-ended') {
        const emp = ['cancel', 'stunned'].includes(data.reason) && data.detail === 'console-emp';
        if (emp) this.end('countered', 'console-emp');
        else if (q.pendingSetupCancel) this.end('aborted', 'magnetic-clear-cancelled');
        else if (data.reason === 'complete') q.setupEnded = true;
        else this.end('aborted', 'magnetic-cancelled');
      }
    }
    if (q.stage === 'spring' && data.castId === q.castId) {
      if (kind === 'arsenal-ended' && data.attack === 'slaughter') q.finished = true;
      if (kind === 'arsenal-cancelled' && data.attack === 'slaughter') {
        if (data.reason === 'console-emp') { this.end(q.hit ? 'hit' : 'countered', 'console-emp'); return; }
        if (data.reason === 'complete' || q.hit) q.finished = true;
        else this.end('aborted', data.reason ?? 'spring-cancelled');
      }
    }
  }
  end(result, reason) {
    const q = this.current; if (!q) return; this.current = null;
    if (result === 'evaded' || result === 'countered') { this.failures++; this.consecutiveBreaks++; }
    else if (result === 'hit') this.consecutiveBreaks = 0;
    const row = { sequenceId: q.sequenceId, result, reason, setupCastId: q.setupCastId, castId: q.castId,
      mode: q.mode, failureWeight: this.failures, consecutiveBreaks: this.consecutiveBreaks };
    this.history.push({ at: this.a.now(), ...row }); if (this.history.length > this.t.maxHistory) this.history.shift();
    this.event('ploy-result', row);
  }
  snapshot() { return { phase: this.phase, nextAt: this.nextAt, blockedReason: this.blockedReason,
    awaitingBlink: this.awaitingBlink(), failures: this.failures, consecutiveBreaks: this.consecutiveBreaks,
    current: this.current ? { ...this.current } : null, history: this.history.slice() }; }
  destroy() { if (this.destroyed) return; this.end('aborted', 'shutdown'); this.destroyed = true; }
}
