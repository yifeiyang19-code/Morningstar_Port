import NativeCunningAdapter from './NativeCunningAdapter.js';
import { PHANTOM_TUNING } from '../full-port/FullPortArsenal.js';

const supported = skill => skill === 'magnetic' || skill === 'slaughter';
const identity = action => action?.castId ?? action?.id ?? null;
const validId = value => typeof value === 'string' && value.length > 0;
const dangerousCrate = flight => ['shot', 'home', 'home-windup', 'reflect'].includes(flight.phase);

// Read-only native bridge. Root forwards encounter logs here before forwarding
// them to BlinkBait. It owns no input, actors, effects, skill clocks or cooldowns.
export default class NativeBlinkBaitAdapter extends NativeCunningAdapter {
  constructor(scene, options = {}) {
    super(scene, options); this.casts = new Map(); this.pending = null;
    this.lastArsenalTerminal = null; this.dead = false;
  }
  blinkBaitProfile() { return this.core?.playerProfile?.() ?? null; }
  blinkState() {
    const blink = this.s.playerController?.blinkAbility;
    const world = this.s.clocks?.worldNow, now = world ?? this.s.time?.now;
    const cooldownMs = blink?.config?.blinkCooldown ?? this.s.playerController?.config?.blinkCooldown;
    if (!blink || ![now, blink.lastBlinkTime, cooldownMs].every(Number.isFinite) || cooldownMs <= 0) return null;
    return { clockDomain: world == null ? 'scene.time.now' : 'scene.clocks.worldNow', now,
      lastUsedAt: blink.lastBlinkTime, cooldownMs, isBlinking: blink.isBlinking === true };
  }
  action(skill) { return skill === 'magnetic' ? this.p.magnetic?.action : this.p.arsenal?.action?.kind === 'slaughter' ? this.p.arsenal.action : null; }
  key(skill, id) { return `${skill}:${id}`; }
  releasedSlashes(row) {
    const actor = this.p.arsenal?.action, strikes = row?.action?.strikes;
    if (!Array.isArray(strikes)) return false;
    return strikes.some(strike => strike.released && !strike.done && !strike.skipped &&
      (actor === row.action || strike.mech?.active === true || strike.slash?.active === true));
  }
  canSelect() {
    return !this.dead && !this.s.clocks?.worldPaused && super.canSelect() &&
      ![...this.casts.values()].some(row => row.skill === 'slaughter' && this.releasedSlashes(row));
  }
  nativeEligible(skill) {
    if (typeof this.p.attackCandidates === 'function') {
      const candidate = this.p.attackCandidates(0).find(row => row[0] === skill);
      return !!(candidate && typeof candidate[1] === 'function' && candidate[1]());
    }
    if (skill === 'magnetic') return !!this.p.magnetic?.choose?.();
    const g = this.geometry();
    return !this.p.arsenal?.action && Number.isFinite(this.p.arsenal?.ready?.slaughter) &&
      this.now() >= this.p.arsenal.ready.slaughter && this.now() >= (this.p.meleeSafeUntil ?? 0) &&
      g.distance < 800 && !!this.p.clearLine?.(this.s.boss.body.center, this.s.player.body.center);
  }
  canBlinkSetup() { return !!this.core?.requestSkill && this.canSelect() && this.region() === 'cargo' && this.nativeEligible('magnetic'); }
  canBlinkSpring() { return !!this.core?.requestSkill && this.canSelect() && this.region() === 'cargo' && this.nativeEligible('slaughter'); }
  cast(skill, target, sequenceId, intent) {
    if (!supported(skill)) return super.cast(skill, target, sequenceId, intent ?? 'shaft-herding');
    if (target != null) return { accepted: false, reason: 'target-unsupported' };
    if (!this.core?.requestSkill) return { accepted: false, reason: 'missing-core-request' };
    if (!(skill === 'magnetic' ? this.canBlinkSetup() : this.canBlinkSpring())) return { accepted: false, reason: 'native-skill-unavailable' };
    this.pending = { skill, warnings: [] };
    let response, pending;
    try { response = this.core.requestSkill({ skill, requestId: `${sequenceId}-${skill}` }); }
    finally { pending = this.pending; this.pending = null; }
    if (!response?.accepted) return response;
    const id = response.castId, action = this.action(skill);
    if (!validId(id)) return { ...response, lockedTarget: null, mode: 'untracked-core-native' };
    const old = this.casts.get(this.key(skill, id));
    const matching = !!action && identity(action) === id;
    const row = { skill, castId: id, action: matching ? action : null, status: 'active',
      known: matching, ambiguous: !!old && old.action !== action,
      acceptedAt: this.now(), warningSeen: pending?.warnings?.some(data => data.castId === id) ?? false };
    if (row.ambiguous) row.known = false;
    this.casts.set(this.key(skill, id), row);
    // Keep a small result ledger, without dropping an unresolved active identity.
    for (const [key, value] of this.casts) {
      if (this.casts.size <= 64) break;
      if (value !== row && value.status !== 'active' && !this.castState(value.skill, value.castId).dangerous) this.casts.delete(key);
    }
    return { ...response, actionAt: action?.at ?? this.now(), lockedTarget: null,
      warningMs: skill === 'slaughter' ? PHANTOM_TUNING.warning : response.warningMs,
      mode: 'core-guarded-native' };
  }
  advance(skill, delta) {
    if (skill === 'magnetic') return this.p.magnetic.update(delta);
    if (skill === 'slaughter') return this.p.arsenal.update(delta);
    return super.advance(skill, delta);
  }
  terminal(row, reason) {
    row.status = reason === 'complete' ? 'complete' : 'cancel';
    row.reason = reason; row.terminalAt = this.now();
    // A terminal event cannot repair an earlier ambiguous actor association.
    row.known = !!row.action && !row.ambiguous;
    if (row.skill === 'slaughter') this.lastArsenalTerminal = { row, at: this.now() };
  }
  resolveArsenal(kind, data) {
    if (validId(data.castId)) return this.casts.get(this.key('slaughter', data.castId)) ?? null;
    const actor = this.action('slaughter');
    const candidates = [...this.casts.values()].filter(row => row.skill === 'slaughter' &&
      row.known && !row.ambiguous && row.action === actor && identity(actor) === row.castId);
    if (candidates.length === 1) return candidates[0];
    const recent = this.lastArsenalTerminal;
    if (kind === 'arsenal-ended' && !this.p.arsenal?.action && recent?.at === this.now() && recent.row.known && !recent.row.ambiguous && recent.row.status === 'complete') return recent.row;
    return null;
  }
  observe(kind, data = {}) {
    if (this.dead) return;
    if (kind === 'magnetic-warning' || kind === 'arsenal-warning') {
      const skill = kind === 'magnetic-warning' ? 'magnetic' : data.attack;
      if (kind === 'arsenal-warning') this.lastArsenalTerminal = null;
      if (!supported(skill)) return;
      if (this.pending?.skill === skill) this.pending.warnings.push({ ...data });
      const actor = this.action(skill);
      for (const row of this.casts.values()) if (row.skill === skill && row.status === 'active' &&
        (row.castId !== data.castId || row.action !== actor)) { row.ambiguous = true; row.known = false; }
      return;
    }
    if (kind === 'magnetic-ended') {
      const row = this.casts.get(this.key('magnetic', data.castId));
      if (row) this.terminal(row, data.reason); return;
    }
    if ((kind === 'arsenal-ended' || kind === 'arsenal-cancelled' || kind === 'arsenal-view-stopped') && data.attack === 'slaughter') {
      // An explicit foreign cast must not invalidate our unrelated owned cast.
      if (validId(data.castId) && !this.casts.has(this.key('slaughter', data.castId))) return;
      const row = this.resolveArsenal(kind, data);
      if (row) this.terminal(row, kind === 'arsenal-ended' ? 'complete' : data.reason);
      else for (const value of this.casts.values()) if (value.skill === 'slaughter' && value.status === 'active') {
        value.ambiguous = true; value.known = false;
      }
    }
  }
  castState(skill, id) {
    const row = this.casts.get(this.key(skill, id));
    if (!row || !supported(skill) || this.dead) return { known: false, status: 'unknown', active: false, dangerous: false };
    const actor = this.action(skill), active = actor === row.action && identity(actor) === id;
    let dangerous, evidenceAvailable = true;
    if (skill === 'magnetic') {
      const flights = this.p.magnetic?.flights;
      evidenceAvailable = Array.isArray(flights);
      dangerous = !!(flights?.some(flight => flight.id === id && dangerousCrate(flight)) || this.p.magnetic?.magnetized?.id === id);
    } else {
      evidenceAvailable = Array.isArray(row.action?.strikes);
      dangerous = this.releasedSlashes(row);
    }
    const known = row.known && !row.ambiguous && evidenceAvailable && (row.status !== 'active' || active);
    return { known, status: known ? row.status : 'unknown', active, dangerous: !!dangerous,
      castId: id, reason: row.reason ?? null };
  }
  destroy() { if (this.dead) return; this.dead = true; this.casts.clear(); this.pending = null; this.lastArsenalTerminal = null; super.destroy(); }
}
