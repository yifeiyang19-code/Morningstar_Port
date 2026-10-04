import {CUNNING_TUNING, directionScore} from './CunningTuning.js';
import FullPortCunning from './FullPortCunning.js';
import BlinkBait from './BlinkBait.js';
import CutRetreatController from './CutRetreat.js';

const PLOYS = ['shaft-herding', 'blink-bait', 'cut-retreat'];
const REGION_PLOY = Object.freeze({west: 'shaft-herding', cargo: 'blink-bait', bridge: 'cut-retreat'});
const COMMON = ['now', 'phase', 'region', 'inactive', 'paused'];
const FIRST_METHODS = ['geometry', 'profile', 'canSetup', 'canSpring', 'cast', 'advance'];

/** Unified budget above the existing controllers. Skill legality remains in the adapter. */
export default class PloyScheduler {
  constructor(adapter, {tuning = CUNNING_TUNING, emit = () => {}} = {}) {
    this.a = adapter ?? {};
    this.t = {...CUNNING_TUNING, ...tuning, intervals: {...CUNNING_TUNING.intervals, ...tuning.intervals}};
    this.emit = emit;
    this.phase = null;
    this.nextAt = Infinity;
    this.active = null;
    this.selecting = null;
    this.destroyed = false;
    this.history = [];
    this.serial = 0;
    this.acceptedInSelection = false;
    this.blockedReason = null;
    this.coreError = null;
    this.children = {
      'shaft-herding': new FullPortCunning(this._facade('shaft-herding'), {tuning: this.t, emit: (kind, data) => this._event('shaft-herding', kind, data)}),
      'blink-bait': new BlinkBait(this._facade('blink-bait'), {tuning: {...this.t, blinkWindow: this.t.blinkWindow ?? 6500}, emit: (kind, data) => this._event('blink-bait', kind, data)}),
      'cut-retreat': new CutRetreatController(this._facade('cut-retreat'), {tuning: this.t, emit: (kind, data) => this._event('cut-retreat', kind, data)})
    };
  }

  _read(method, ...args) {
    try { return typeof this.a[method] === 'function' ? this.a[method](...args) : undefined; }
    catch (error) { this.coreError = String(error?.message ?? error); return undefined; }
  }
  _state() {
    if (COMMON.some(method => typeof this.a[method] !== 'function')) return null;
    const state = {now: this._read('now'), phase: this._read('phase'), region: this._read('region'), inactive: this._read('inactive'), paused: this._read('paused')};
    return Number.isFinite(state.now) && typeof state.inactive === 'boolean' && typeof state.paused === 'boolean' ? state : null;
  }
  _permission(owner) {
    const state = this._state();
    return !this.destroyed && this.selecting === owner && !!state && !state.paused && !state.inactive && !!this.t.intervals[state.phase] &&
      (this.active === owner || !this.active && state.now >= this.nextAt && REGION_PLOY[state.region] === owner);
  }
  _accepted(owner, cast) {
    if (cast?.accepted !== true) return;
    this.acceptedInSelection = true;
    if (!this.active) {
      // Consumes even an accepted cast whose acknowledgement cannot form a ploy.
      this.nextAt = this._read('now') + this.t.intervals[this.phase];
      this.active = owner;
    }
  }
  _facade(owner) {
    const facade = Object.create(this.a);
    // Constructor safety; absent core methods remain absent for child validation.
    facade.now = () => this._read('now');
    for (const method of ['cast', 'castSkill']) if (typeof this.a[method] === 'function') {
      facade[method] = (...args) => {
        if (!this._permission(owner)) return {accepted: false, reason: 'shared-ploy-budget'};
        const cast = this._read(method, ...args);
        this._accepted(owner, cast);
        return cast;
      };
    }
    if (typeof this.a.advance === 'function') facade.advance = (...args) => this.destroyed ? false : this._read('advance', ...args);
    if (typeof this.a.canStartSkill === 'function') facade.canStartSkill = (...args) => this._permission(owner) && this._read('canStartSkill', ...args) === true;
    return facade;
  }
  _event(owner, kind, data = {}) {
    const row = {...data, ployId: owner, at: Number.isFinite(data.at) ? data.at : this._read('now')};
    if (kind === 'ploy-start') this.active = owner;
    if (kind === 'ploy-result') {
      this.history.push({...row});
      if (this.history.length > this.t.maxHistory) this.history.shift();
      if (this.active === owner) this.active = null;
    }
    this.emit(kind, row);
  }
  _syncOwner() {
    const owners = PLOYS.filter(owner => !!this.children[owner].current);
    this.active = owners[0] ?? null;
    // The cast gate prevents this. Refuse externally introduced simultaneous state.
    for (const owner of owners.slice(1)) this._abort(owner, 'shared-active-conflict');
  }
  _abort(owner, reason) {
    const child = this.children[owner];
    if (owner === 'cut-retreat') child._end('aborted', reason);
    else child.end('aborted', reason);
  }
  _firstBlocked(child) {
    if (child.current) return null;
    if (this._read('now') < child.nextAt) return 'first-interval';
    const choice = directionScore(this._read('profile'), child.failures * this.t.failurePenalty, this.t);
    if (!choice || choice.score < this.t.minimumScore) return 'no-reliable-direction-profile';
    if (child.consecutiveBreaks >= 2 && choice.direction === child.lastBrokenDirection) return 'same-direction-twice-broken';
    if (this._read('canSetup', choice.direction) !== true) return 'native-setup-unavailable';
    return 'first-cast-not-started';
  }

  tick() {
    if (this.destroyed) return;
    const state = this._state();
    if (!state) {
      this.blockedReason = 'shared-adapter-unavailable';
      if (this.active) this._abort(this.active, this.blockedReason);
      return;
    }
    // All times are world-clock values; the root must freeze that clock on pause.
    // Never tick child state, failure decay or phase budgets while world is paused.
    if (state.paused) { this.blockedReason = 'world-paused'; return; }
    if (state.phase !== this.phase) {
      this.phase = state.phase;
      this.nextAt = this.t.intervals[state.phase] ? state.now + this.t.intervals[state.phase] : Infinity;
    }
    if (state.inactive && this.t.intervals[this.phase]) this.nextAt = state.now + this.t.intervals[this.phase];
    const savedSelecting = this.selecting;
    this.selecting = null;
    try {
      this.children['shaft-herding'].tick();
      this.children['blink-bait'].tick();
      // Cut's update may otherwise cast its spring; its facade gate is closed here.
      this.children['cut-retreat'].update();
    } finally { this.selecting = savedSelecting; }
    this._syncOwner();
    this.blockedReason = state.inactive ? 'inactive' : !this.t.intervals[this.phase] ? 'phase-disallows-ploy' : null;
  }

  select(delta) {
    this.tick();
    const state = this._state();
    if (this.destroyed || !state || state.paused || state.inactive || !this.t.intervals[this.phase]) return null;
    const owner = this.active ?? REGION_PLOY[state.region];
    if (!owner) { this.blockedReason = 'no-ploy-for-region'; return null; }
    if (!this.active && state.now < this.nextAt) { this.blockedReason = 'shared-interval'; return null; }
    this.selecting = owner;
    this.acceptedInSelection = false;
    let result = null;
    try {
      const child = this.children[owner];
      if (owner === 'shaft-herding') {
        const missing = FIRST_METHODS.filter(method => typeof this.a[method] !== 'function');
        if (missing.length) { this.blockedReason = `missing-adapter:${missing.join(',')}`; return null; }
        result = child.select(delta);
      }
      else if (owner === 'blink-bait') result = child.select(delta, {allowStart: !this.active});
      else if (child.current) result = child.update() ? true : null;
      else {
        const attempted = child.start({sequenceId: `cut-retreat-${++this.serial}`, frequencyGranted: true});
        result = attempted.started || attempted.consumed ? true : null;
      }
      this.blockedReason = owner === 'cut-retreat' ? child.blocked : owner === 'shaft-herding' ? this._firstBlocked(child) : child.blockedReason ?? null;
    } finally { this.selecting = null; this._syncOwner(); }
    // A single accepted but untracked cast still suppresses a second cast this frame.
    return this.acceptedInSelection && result === null ? true : result;
  }

  observe(kind, data = {}) {
    if (this.destroyed || this._read('paused') !== false || !this.active) return;
    this.children[this.active].observe(kind, data);
    this._syncOwner();
  }
  ownsSelection() { return !this.destroyed && !!this.active && !!this.children[this.active].current; }
  awaitingBlink() { return !this.destroyed && this.active === 'blink-bait' && this.children['blink-bait'].awaitingBlink(); }
  get current() {
    const current = this.active && this.children[this.active].current;
    return current ? {...current, ployId: this.active} : null;
  }
  snapshot() {
    const children = Object.fromEntries(PLOYS.map(owner => [owner, this.children[owner].snapshot()]));
    const visibleOwner = this.active ?? REGION_PLOY[this._read('region')];
    const visible = visibleOwner && children[visibleOwner];
    return {phase: this.phase, nextAt: this.nextAt, blockedReason: this.blockedReason, coreError: this.coreError,
      current: this.current, awaitingBlink: this.awaitingBlink(), ownsSelection: this.ownsSelection(),
      failures: visible?.failures ?? 0, consecutiveBreaks: visible?.consecutiveBreaks ?? 0,
      memories: Object.fromEntries(PLOYS.map(owner => [owner, {failures: children[owner].failures, consecutiveBreaks: children[owner].consecutiveBreaks}])),
      children, history: this.history.map(row => ({...row})), historyaggregate: this.history.map(row => ({...row}))};
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.selecting = null;
    for (const owner of PLOYS) this.children[owner].destroy();
    this.active = null;
  }
}

export {PloyScheduler};
