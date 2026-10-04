import {BATTLE_TEXT_CATALOG, renderBattleText} from './BattleTextCatalog.js';

// These names are contracts for confirmed core events, not inferred from movement counts.
// Missing integrations remain dormant until an authoritative event supplies real data.
export const BATTLE_TEXT_EXPLICIT_TRIGGERS = Object.freeze({
  'player-escape-repeat': {boss: 'B-H-1', minCount: 3, direction: true},
  'player-facility-repeat': {boss: 'B-H-2', minCount: 2, place: true},
  'player-blink-second-shot-habit': {boss: 'B-H-3'},
  'player-parry-rate-high': {boss: 'B-H-4'},
  'player-hidden-long': {boss: 'B-H-5'},
  'escape-habit-exploited': {assist: 'A-H-1', minCount: 2, direction: true},
  'facility-habit-exploited': {assist: 'A-H-2', minCount: 2, place: true},
  'parry-timing-targeted': {assist: 'A-H-3'},
  'blink-ready-after-bait': {assist: 'A-T-4'},
  'valve-nearby-unopened': {assist: 'A-F-1'},
  'valve-closing': {assist: 'A-F-2'},
  'valve-main-opened': {assist: 'A-F-3'},
  'pulse-pad-five-cells': {assist: 'A-F-4'},
  'emp-imminent': {assist: 'A-F-5'},
  'console-power-full': {assist: 'A-F-6'},
  'repair-section-complete': {assist: 'A-F-7'},
  'bridge-span-cut': {assist: 'A-F-8'},
  'turret-hijacked': {boss: 'B-F-1', assist: 'A-F-9'},
  'player-control-room-entered': {boss: 'B-F-2'},
  'repair-squad-interrupted': {boss: 'B-F-3'},
  'portal-opened': {boss: 'B-F-5'},
  'reflected-crate-boss-hit': {boss: 'B-E-2'},
  'orbital-cannon-boss-hit': {boss: 'B-E-4'},
  'emp-boss-recovered': {boss: 'B-E-5'},
  'valve-steam-boss-hit': {boss: 'B-E-6'},
  'berserk-route-interaction-blocked': {assist: 'A-P-3'}
});

const normalizePhase = phase => ({1: 'I', 2: 'II', 3: 'III', 4: 'berserk', I: 'I', II: 'II', III: 'III', berserk: 'berserk'})[phase] ?? null;
const phaseRank = {I: 1, II: 2, III: 3, berserk: 4};
const positive = value => Number.isFinite(value) && value > 0;
const validCast = value => typeof value === 'string' && value.length > 0 || Number.isFinite(value);
const ratio = (value, max) => Number.isFinite(value) && value >= 0 && positive(max) && value <= max ? value / max : null;

/** Pure trigger decisions. Clock scheduling and text display stay in BattleTextQueue. */
export class BattleTextTriggers {
  constructor({readState, getPhase = () => null, emit = () => {}} = {}) {
    if (typeof readState !== 'function') throw new TypeError('Battle text triggers require a read-only state accessor.');
    this.readState = readState;
    this.getPhase = getPhase;
    this.emit = emit;
    this.destroyed = false;
    this.reset();
  }

  reset() {
    this.started = false;
    this.finished = false;
    this.phase = null;
    this.wasInspection = true;
    this.lowHp = null;
    this.lowEnergy = null;
    this.burnCasts = new Set();
    this.magnetizedCasts = new Set();
  }

  _state() { return this.readState() ?? {}; }
  _eligible(state = this._state()) { return !this.destroyed && !this.finished && state.inspection === false && !state.result; }

  _line(id, params = {}, reason, extra = {}) {
    // Enforce the delivered catalogue even if a future caller misconfigures a mapping.
    const line = BATTLE_TEXT_CATALOG[id];
    if (!line || !renderBattleText(id, 'zh', params)) return false;
    this.emit(line.flow === 'boss' ? 'boss-line' : 'assist-line', {id, lineId: id, reason, params: {...params}, ...extra});
    return true;
  }

  _phase(next) {
    next = normalizePhase(next);
    if (!next || next === this.phase) return false;
    const previous = this.phase;
    if (previous && phaseRank[next] <= phaseRank[previous]) return false;
    this.phase = next;
    if (!previous) return false;
    if (next === 'II' && previous === 'I') {
      this._line('B-P2-1', {}, 'phase-II');
      this._line('A-P-1', {}, 'phase-II');
    } else if (next === 'III' && (previous === 'I' || previous === 'II')) {
      this._line('B-P3-1', {}, 'phase-III');
    } else if (next === 'berserk' && previous !== 'berserk') {
      // Alternatives are supplied to the scheduler for a nonrepeating random choice.
      this.emit('boss-line', {ids: ['B-P4-1', 'B-P4-2'], reason: 'berserk', params: {}});
      this._line('A-P-2', {}, 'berserk');
    }
    return true;
  }

  _health(hp, maxHp) {
    const fraction = ratio(hp, maxHp);
    if (fraction === null) return;
    const low = fraction <= .25;
    if (low && this.lowHp === false) this._line('A-T-3', {}, 'player-hp-low');
    this.lowHp = low;
  }

  _energy(remaining, max, phase) {
    if (phase !== 'primary') { this.lowEnergy = null; return; }
    const fraction = ratio(remaining, max);
    if (fraction === null) return;
    const low = fraction <= .10;
    if (low && this.lowEnergy === false) {
      this._line('B-L-3', {}, 'boss-energy-low');
      this._line('A-P-4', {}, 'boss-energy-low');
    }
    this.lowEnergy = low;
  }

  update() {
    if (this.destroyed) return this.snapshot();
    const state = this._state();
    if (state.result) { this.finished = true; return this.snapshot(); }
    const phase = normalizePhase(this.getPhase());
    if (state.inspection !== false) {
      // Consume inspection changes as a baseline, without producing combat evidence.
      this.wasInspection = true;
      if (phase) this.phase = phase;
      this.lowHp = ratio(state.hp, state.maxHp) === null ? null : state.hp / state.maxHp <= .25;
      this.lowEnergy = state.energy?.phase === 'primary' && ratio(state.energy.remaining, state.energy.max) !== null ? state.energy.remaining / state.energy.max <= .10 : null;
      return this.snapshot();
    }
    if (!this._eligible(state)) return this.snapshot();
    if (!this.started) {
      // Entering battle means leaving inspection with the live encounter able to attack.
      if (state.energy?.canAttack !== true) return this.snapshot();
      this.started = true;
      this.phase = phase;
      this._line('B-P1-1', {}, 'battle-start');
    } else if (!this.wasInspection) this._phase(phase);
    else if (phase) this.phase = phase;
    if (this.wasInspection) {
      this.lowHp = ratio(state.hp, state.maxHp) === null ? null : state.hp / state.maxHp <= .25;
      this.lowEnergy = state.energy?.phase === 'primary' && ratio(state.energy.remaining, state.energy.max) !== null ? state.energy.remaining / state.energy.max <= .10 : null;
    } else {
      this._health(state.hp, state.maxHp);
      this._energy(state.energy?.remaining, state.energy?.max, state.energy?.phase);
    }
    this.wasInspection = false;
    return this.snapshot();
  }

  observe(event = {}) {
    if (this.destroyed) return false;
    const kind = event.kind;
    if (kind === 'victory' || kind === 'defeat') {
      // B-L-2 and B-L-4 are story lines excluded by the current project rules.
      if (this._state().inspection === false) this.finished = true;
      return false;
    }
    this.update();
    if (!this._eligible() || !this.started) return false;
    const state = this._state();
    if (kind === 'player-hit') {
      if (!positive(event.amount) || ratio(event.hp, event.maxHp ?? state.maxHp) === null) return false;
      this._health(event.hp, event.maxHp ?? state.maxHp);
      return true;
    }
    if (kind === 'energy-phase') {
      const next = event.to ?? event.phase;
      if (next === 'berserk') this._phase(next);
      return true;
    }
    if (kind === 'environment-energy-hit') return this._line('B-E-1', {}, kind);
    if (kind === 'turret-energy-hit') {
      if (!positive(event.removed)) return false;
      const n = event.params?.n ?? event.n;
      const shown = positive(n) ? this._line('B-E-3', {n}, kind) : this._line('B-E-1', {}, kind);
      this._energy(event.remaining, state.energy?.max, state.energy?.phase);
      return shown;
    }
    if (kind === 'magnetic-magnetized') {
      if (!validCast(event.castId) || this.magnetizedCasts.has(event.castId)) return false;
      this.magnetizedCasts.add(event.castId);
      return this._line('A-T-1', {}, kind);
    }
    if (kind === 'magnetic-demagnetized') { this.magnetizedCasts.delete(event.castId); return false; }
    return this.confirmed(kind, event);
  }

  shaftBurn(event = {}) {
    this.update();
    if (!this._eligible() || !this.started || !validCast(event.castId)) return false;
    if (event.state === 'end') { this.burnCasts.delete(event.castId); return false; }
    if (event.state !== 'start' || !positive(event.durationMs) || this.burnCasts.has(event.castId)) return false;
    this.burnCasts.add(event.castId);
    return this._line('A-T-2', {}, 'shaft-jet-burn');
  }

  /** Only confirmed, purpose-specific evidence belongs here; no learning-score fallback. */
  confirmed(kind, event = {}) {
    if (!this._eligible() || !this.started) return false;
    const mapping = BATTLE_TEXT_EXPLICIT_TRIGGERS[kind];
    if (!mapping) return false;
    const params = {...event.params};
    for (const key of ['n', 'dir', 'place']) if (params[key] === undefined && event[key] !== undefined) params[key] = event[key];
    if (mapping.minCount && (!positive(params.n) || params.n < mapping.minCount)) return false;
    if (mapping.direction && !['left', 'right', '左', '右'].includes(params.dir)) return false;
    if (mapping.place && !params.place) return false;
    if (kind === 'turret-hijacked' && !positive(params.n)) {
      // The useful safety reminder needs no fabricated turret number.
      return this._line(mapping.assist, params, kind);
    }
    let shown = false;
    if (mapping.boss) shown = this._line(mapping.boss, params, kind) || shown;
    if (mapping.assist) shown = this._line(mapping.assist, params, kind) || shown;
    return shown;
  }

  snapshot() { return {started: this.started, finished: this.finished, phase: this.phase, lowHp: this.lowHp, lowEnergy: this.lowEnergy}; }
  destroy() { if (this.destroyed) return; this.reset(); this.destroyed = true; }
}

/** Installs listeners only. The root adapter remains the sole wrapper of e.log. */
export function installBattleTextTriggers(scene, {getPhase, coreAdapter = null} = {}) {
  const events = scene.events;
  let encounter = scene.encounter, destroyed = false;
  const readState = () => {
    const e = scene.encounter;
    return {inspection: scene.inspection, result: e?.result, hp: e?.hp, maxHp: e?.maxHp, energy: e?.energy};
  };
  const triggers = new BattleTextTriggers({readState,
    getPhase: getPhase ?? (() => coreAdapter?.getBossCombatPhase?.() ?? scene.cunning?.adapter?.phase?.()),
    emit: (type, event) => events?.emit?.(type, event)
  });
  const subscriptions = [];
  const bind = (type, fn) => { if (events?.on) { events.on(type, fn); subscriptions.push([type, fn]); } };
  const api = {
    triggers,
    update() {
      if (destroyed) return triggers.snapshot();
      if (encounter !== scene.encounter) { encounter = scene.encounter; triggers.reset(); }
      return triggers.update();
    },
    reset() { encounter = scene.encounter; triggers.reset(); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const [type, fn] of subscriptions) events.off?.(type, fn);
      subscriptions.length = 0;
      triggers.destroy();
    }
  };
  bind('boss-ai-observation', event => { api.update(); triggers.observe(event); });
  bind('shaft-jet-burn', event => { api.update(); triggers.shaftBurn(event); });
  bind('boss-ai-confirmed-trigger', event => {
    if (event?.confirmed !== true) return;
    api.update();
    triggers.confirmed(event.kind, event);
  });
  for (const kind of Object.keys(BATTLE_TEXT_EXPLICIT_TRIGGERS)) bind(kind, event => {
    api.update();
    triggers.confirmed(kind, event);
  });
  bind('update', api.update);
  bind('battle-retry', api.reset);
  bind('boss-ai-reset', api.reset);
  bind('shutdown', api.destroy);
  bind('destroy', api.destroy);
  return api;
}
