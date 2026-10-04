import BossLearningMemory from '../BossLearningMemory.js';

export const LEARNING_TUNING = Object.freeze({ halfLife: 60000, cell: 320, maxEntries: 256, actionGap: 5000,
 valveAvoidRadius:600,valveEvidence:3,valvePositionPenalty:1400,valveDelayMs:800,valveDelayGapMs:8000,valveHijackFirstMs:1000,valveHijackGapMs:9000 });

// Observes completed motion, never input keys, queued commands or ability targets.
export default class FullPortLearning {
  constructor(encounter) {
    this.e = encounter;
    this.memory = new BossLearningMemory((kind, data) => this.log(kind, data));
    this.patterns = new Map();
    this.routes = new Map();
    this.history = [];
    this.pending = null;
    this.previous = null;
    this.last = encounter.clock || 0;
    this.events = 0;
  }
  log(kind, data) { this.e.log?.(kind, data); }
  position() {
    const b = this.e.scene.player.body;
    return { x: b.center.x, y: b.center.y };
  }
  excluded() { const s = this.e.scene; return !!(s.inspection || s.playerLiftInvulnerable || this.e.result); }
  visible() {
    const s = this.e.scene;
    if (s.canBossAttack && !s.canBossAttack()) return false;
    const origin = s.boss?.body?.center;
    if (!origin) return true; // Small rule fixtures may omit the rendering actor.
    const target = this.position(), dx = target.x - origin.x, dy = target.y - origin.y;
    return !(s.arena?.allRects || []).some(([x, y, w, h]) => {
      let entry = 0, exit = 1;
      for (const [start, delta, low, high] of [[origin.x, dx, x, x + w], [origin.y, dy, y, y + h]]) {
        if (Math.abs(delta) < 1e-9) { if (start <= low || start >= high) return false; }
        else {
          const a = (low - start) / delta, b = (high - start) / delta;
          entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
          if (entry >= exit) return false;
        }
      }
      return exit > 0.001 && entry < 0.999;
    });
  }
  advance() {
    const now = this.e.clock;
    const factor = 2 ** (-Math.max(0, now - this.last) / LEARNING_TUNING.halfLife);
    this.last = now;
    this.memory.advance(now);
    for (const [key, row] of this.patterns) {
      for (const v of row.values()) { v.weight *= factor; v.sumX *= factor; v.sumY *= factor; }
      if ([...row.values()].every(v => v.weight < 0.01)) this.patterns.delete(key);
    }
    for (const [key, v] of this.routes) {
      v.score *= factor;
      if (v.score < 0.01) this.routes.delete(key);
    }
    for (const [key, v] of this.memory.entries) if (v.score < 0.01) this.memory.entries.delete(key);
    for (const map of [this.patterns, this.routes, this.memory.entries]) {
      while (map.size > LEARNING_TUNING.maxEntries) map.delete(map.keys().next().value);
    }
  }
  finish(point) {
    const a = this.pending;
    this.pending = null;
    if (!a || a.context.length !== 2) return;
    const key = a.context.join('|');
    let row = this.patterns.get(key);
    if (!row) this.patterns.set(key, row = new Map());
    let v = row.get(a.kind);
    if (!v) row.set(a.kind, v = { weight: 0, count: 0, sumX: 0, sumY: 0 });
    const dx = point.x - a.x, dy = point.y - a.y;
    v.weight++; v.count++; v.sumX += dx; v.sumY += dy;
    this.log('learning-transition', { context: a.context, action: a.kind, dx, dy, samples: v.count });
  }
  recordAction(kind, point = {}) {
    if (this.excluded() || !this.visible()) return false;
    this.advance();
    const p = { ...this.position(), ...point };
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    this.finish(p);
    if (this.history.length && this.e.clock - this.history.at(-1).at > LEARNING_TUNING.actionGap) this.history = [];
    const context = this.history.slice(-2).map(a => a.kind);
    this.pending = { kind, x: p.x, y: p.y, at: this.e.clock, context };
    this.history.push({ kind, at: this.e.clock });
    this.history = this.history.slice(-2);
    this.events++;
    this.memory.observe(`action:${kind}`, this.e.clock, { action: kind, x: p.x, y: p.y });
    return true;
  }
  receivedHit(source, context = {}) {
    if (context.dot) return false; // A continuous hazard is not a new response episode every tick.
    const recorded = this.recordAction('hurt');
    if (recorded) this.log('learning-received-hit', { source, ...context });
    return recorded;
  }
  failedParry(skill, context = {}) {
    // Explicit guard-break evidence is an exception to counting only parryable attacks.
    if (this.e.scene.inspection || this.e.scene.playerLiftInvulnerable) return false;
    this.advance();
    this.memory.observe(`parry-failure:${skill}`, this.e.clock, { skill, ...context });
    this.log('learning-parry-failure', { skill, ...context });
    return true;
  }
  recordWeaponHit(source, context = {}) {
    if (this.excluded()) return;
    this.advance();
    this.memory.observe(`weapon:${source}`, this.e.clock, { source, ...context, inference: 'received weapon damage only' });
  }
  recordRailOutcome(outcome, context = {}) {
    if (this.excluded()) return;
    this.advance();
    this.memory.observe(`rail:${outcome}`, this.e.clock, { outcome, ...context });
  }
  recordValveEvents(){
    for(const row of this.e.scene.westValves?.drainLearningEvents()??[]){
      if(this.excluded())continue;
      this.memory.observe(row.key,row.worldMs,row.context);
    }
  }
  valveAvoidanceAt(point){
    this.advance();
    let penalty=0;
    for(const v of this.e.scene.westValves?.valves.values()??[]){
      const score=this.memory.score(`valve:boss-hit:${v.id}`);
      const distance=Math.hypot(point.x-v.x-v.width/2,point.y-v.y-v.height/2);
      penalty=Math.max(penalty,Math.max(0,1-distance/LEARNING_TUNING.valveAvoidRadius)*Math.min(1,score/LEARNING_TUNING.valveEvidence)*LEARNING_TUNING.valvePositionPenalty);
    }
    return penalty;
  }
  railTetherProfile() {
    this.advance();
    const prediction = this.predict(), reflected = this.memory.score('rail:reflect'), hit = this.memory.score('rail:hit');
    const left = this.memory.score('action:dash-left') + this.memory.score('action:move-left');
    const right = this.memory.score('action:dash-right') + this.memory.score('action:move-right');
    const strength = Math.min(1, Math.max((prediction?.effectiveSamples ?? 0) / 8, Math.max(left, right) / 6, (reflected + hit) / 6));
    const directional = Math.max(left, right) >= 2.5 && Math.max(left, right) / Math.max(.001, left + right) >= .65;
    return { strength, count: strength ? Math.round(4 + 2 * strength) : 5,
      reflectRate: reflected + hit >= 2 ? reflected / (reflected + hit) : 0,
      blinkUses: this.memory.score('rail:blink'),
      prediction: prediction?.effectiveSamples >= 2.5 && prediction.confidence >= .6 ? prediction : directional ? { dx: left > right ? -380 : 380, dy: 0, source: 'observed-direction' } : null };
  }
  tick() {
    this.advance();
    this.recordValveEvents();
    const s = this.e.scene, p = this.position(), controller = s.playerController || {};
    const dash = !!controller.directionalDash?.isDashing;
    const blink = !!controller.blinkAbility?.isBlinking;
    const jump = s.jumpCount || 0;
    const current = { ...p, dash, blink, jump, at: this.e.clock };
    const old = this.previous;
    this.previous = current;
    if (this.excluded() || !this.visible()) { this.previous = null; this.pending = null; this.history = []; return; }
    if (!old) return;
    const dt = this.e.clock - old.at, dx = p.x - old.x, dy = p.y - old.y;
    // Discontinuous inspector/region positioning must never become evidence.
    const discontinuity = Math.hypot(dx, dy) > Math.max(160, Math.min(dt, 100) * 4);
    if ((discontinuity && !dash && !blink && !old.dash && !old.blink) || dt > 1000) {
      this.pending = null; this.history = []; return;
    }
    if (blink && !old.blink) {
      this.recordAction('blink', old);
    } else if (dash && !old.dash) {
      const direction = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      this.recordAction(`dash-${direction}`, old);
    } else if (!dash && !blink && jump > old.jump) {
      this.recordAction(jump > 1 ? 'jump2' : 'jump1', old);
    } else if (!dash && !blink && !old.dash && !old.blink && jump === 0 && Math.abs(dx) > 0.5) {
      const kind = dx < 0 ? 'move-left' : 'move-right';
      if (!this.pending || this.pending.kind !== kind) this.recordAction(kind, old);
    }
    if (this.pending) {
      const kind = this.pending.kind;
      // Rendering can run faster than Arcade physics: unchanged position on a
      // render frame is not an action boundary while physical velocity persists.
      const vx = s.player.body.velocity?.x;
      const stationary = Math.abs(dx) <= 0.5 && (!Number.isFinite(vx) || Math.abs(vx) <= 1);
      if (kind.startsWith('move-')) {
        if (stationary) this.pending.stoppedAt ??= this.e.clock;
        else this.pending.stoppedAt = null;
      }
      const done = (kind.startsWith('dash-') && !dash) || (kind === 'blink' && !blink)
        || (kind.startsWith('jump') && jump === 0)
        || (kind.startsWith('move-') && this.pending.stoppedAt != null && this.e.clock - this.pending.stoppedAt >= 100)
        || (kind === 'hurt' && this.e.clock - this.pending.at > 500);
      if (done) this.finish(p);
    }
    // Blink is observed as an action, but does not establish a traversable route.
    if (blink || old.blink || discontinuity) return;
    const cellKey = q => `${Math.floor(q.x / LEARNING_TUNING.cell)}:${Math.floor(q.y / LEARNING_TUNING.cell)}`;
    const key = cellKey(p);
    if (cellKey(old) !== key) {
      const v = this.routes.get(key) || { x: p.x, y: p.y, score: 0, visits: 0 };
      v.x = p.x; v.y = p.y; v.score++; v.visits++;
      this.routes.set(key, v);
      this.memory.observe(`route:${key}`, this.e.clock, { x: p.x, y: p.y, observation: 'physical cell crossing' });
    }
  }
  predict() {
    this.advance();
    if (this.history.length < 2 || this.e.clock - this.history.at(-1).at > LEARNING_TUNING.actionGap) return null;
    const context = this.history.map(a => a.kind), row = this.patterns.get(context.join('|'));
    if (!row?.size) return null;
    const entries = [...row];
    const [action, best] = entries.sort((a, b) => b[1].weight - a[1].weight)[0];
    const total = entries.reduce((n, [, v]) => n + v.weight, 0);
    if (total < 0.05) return null;
    return { action, confidence: best.weight / total, samples: entries.reduce((n, [, v]) => n + v.count, 0),
      effectiveSamples: total, dx: best.sumX / best.weight, dy: best.sumY / best.weight, context };
  }
  routeCandidates() {
    this.advance();
    return [...this.routes].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.score - a.score);
  }
  snapshot() {
    return { events: this.events, memory: this.memory.snapshot(), prediction: this.predict(), routes: this.routeCandidates(),
      context: this.history.map(a => a.kind), patternContexts: this.patterns.size, halfLife: LEARNING_TUNING.halfLife };
  }
}
