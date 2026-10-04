import {CUNNING_TUNING, directionScore} from './CunningTuning.js';
import FullPortCunning from './FullPortCunning.js';
import BlinkBait from './BlinkBait.js';
import CutRetreatController from './CutRetreat.js';
import NeatGapController from './NeatGap.js';
import FacilityAmbushController from './FacilityAmbush.js';
import FakeRecoveryController from './FakeRecovery.js';

// Stable priority only breaks equal actual scores. Missing future interfaces stay blocked.
const PLOYS = ['shaft-herding', 'blink-bait', 'cut-retreat', 'neat-gap', 'facility-ambush', 'fake-recovery'];
const OPTIONAL_METHODS = Object.freeze({
  'neat-gap': ['readNeatGapContext', 'readNeatGapProof', 'isCastCleared', 'canStartSkill', 'castSkill'],
  'facility-ambush': ['readFacilityAmbushContext', 'readFacilityAmbushProof', 'readFacilityWaitProof', 'isCastCleared', 'canStartSkill', 'castSkill'],
  'fake-recovery': ['readFakeRecoveryContext', 'readPressureReleaseProtocol', 'isCastCleared', 'canStartSkill', 'castSkill', 'canRequestFakeRecovery', 'requestFakeRecovery', 'readFakeRecoveryPresentation', 'finishFakeRecovery']
});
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
    this.evaluating = null;
    this.inSelection = false;
    this.mutating = false;
    this.activeConsumed = false;
    this.candidates = {};
    this.destroyed = false;
    this.history = [];
    this.serial = 0;
    this.acceptedInSelection = false;
    this.blockedReason = null;
    this.coreError = null;
    this.children = {
      'shaft-herding': new FullPortCunning(this._facade('shaft-herding'), {tuning: this.t, emit: (kind, data) => this._event('shaft-herding', kind, data)}),
      'blink-bait': new BlinkBait(this._facade('blink-bait'), {tuning: {...this.t, blinkWindow: this.t.blinkWindow ?? 6500}, emit: (kind, data) => this._event('blink-bait', kind, data)}),
      'cut-retreat': new CutRetreatController(this._facade('cut-retreat'), {tuning: this.t, emit: (kind, data) => this._event('cut-retreat', kind, data)}),
      'neat-gap': new NeatGapController(this._facade('neat-gap'), {tuning: this.t, emit: (kind, data) => this._event('neat-gap', kind, data)}),
      'facility-ambush': new FacilityAmbushController(this._facade('facility-ambush'), {tuning: this.t, emit: (kind, data) => this._event('facility-ambush', kind, data)}),
      'fake-recovery': new FakeRecoveryController(this._facade('fake-recovery'), {tuning: this.t, emit: (kind, data) => this._event('fake-recovery', kind, data)})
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
    return !this.destroyed && !this.mutating && !this.acceptedInSelection && this.selecting === owner && !!state && !state.paused && !state.inactive && !!this.t.intervals[state.phase] &&
      (this.active === owner || !this.active && state.now >= this.nextAt);
  }
  _candidatePermission(owner) {
    const state = this._state();
    return !this.destroyed && this.evaluating === owner && !!state && !state.paused && !state.inactive &&
      !!this.t.intervals[state.phase] && !this.active && state.now >= this.nextAt;
  }
  _consume(owner) {
    if (this.activeConsumed) return;
    this.nextAt = this._read('now') + this.t.intervals[this.phase];
    this.active = owner;
    this.activeConsumed = true;
  }
  _accepted(owner, cast) {
    if (cast?.accepted !== true) return;
    this.acceptedInSelection = true;
    // Consumes even an accepted cast whose acknowledgement cannot form a ploy.
    this._consume(owner);
  }
  _facade(owner) {
    const facade = Object.create(this.a);
    // Constructor safety; absent core methods remain absent for child validation.
    facade.now = () => this._read('now');
    for (const method of ['cast', 'castSkill']) if (typeof this.a[method] === 'function') {
      facade[method] = (...args) => {
        if (!this._permission(owner)) return {accepted: false, reason: 'shared-ploy-budget'};
        this.mutating = true;
        let cast;
        try { cast = this._read(method, ...args); }
        finally { this.mutating = false; }
        this._accepted(owner, cast);
        return cast;
      };
    }
    if (typeof this.a.advance === 'function') facade.advance = (...args) => this.destroyed ? false : this._read('advance', ...args);
    if (typeof this.a.canStartSkill === 'function') facade.canStartSkill = (...args) => (this._permission(owner) || this._candidatePermission(owner)) && this._read('canStartSkill', ...args) === true;
    if (typeof this.a.canRequestFakeRecovery === 'function') facade.canRequestFakeRecovery = (...args) => this._permission(owner) && this.active === owner && this._read('canRequestFakeRecovery', ...args) === true;
    if (typeof this.a.requestFakeRecovery === 'function') facade.requestFakeRecovery = (...args) => {
      if (!this._permission(owner) || this.active !== owner) return {accepted: false, reason: 'shared-ploy-budget'};
      this.mutating = true;
      try { return this._read('requestFakeRecovery', ...args); }
      finally { this.mutating = false; }
    };
    return facade;
  }
  _event(owner, kind, data = {}) {
    // A synchronous host shutdown during the native request cannot resurrect a child.
    if (kind === 'ploy-start' && this.destroyed) { this._abort(owner, 'shutdown'); return; }
    const row = {...data, ployId: owner, at: Number.isFinite(data.at) ? data.at : this._read('now')};
    if (kind === 'ploy-start') {
      if (data.frequencyConsumed === true) this._consume(owner);
      this.active = owner;
    }
    if (kind === 'ploy-result') {
      this.history.push({...row});
      if (this.history.length > this.t.maxHistory) this.history.shift();
      if (this.active === owner) this.active = null;
    }
    this.emit(kind, row);
  }
  _syncOwner() {
    const owners = PLOYS.filter(owner => !!this.children[owner].current);
    const nextOwner = owners[0] ?? null;
    if (nextOwner !== this.active) this.activeConsumed = nextOwner ? this.children[nextOwner].current.frequencyConsumed === true : false;
    this.active = nextOwner;
    if (!nextOwner) this.activeConsumed = false;
    // The cast gate prevents this. Refuse externally introduced simultaneous state.
    for (const owner of owners.slice(1)) this._abort(owner, 'shared-active-conflict');
  }
  _abort(owner, reason) {
    const child = this.children[owner];
    if (typeof child._end === 'function') child._end('aborted', reason);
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

  _candidate(owner) {
    const child = this.children[owner];
    if (owner === 'shaft-herding') {
      if (this._read('region') !== 'west') return {eligible: false, reason: 'outside-west'};
      const missing = FIRST_METHODS.filter(method => typeof this.a[method] !== 'function');
      if (missing.length) return {eligible: false, reason: `missing-adapter:${missing.join(',')}`};
      const reason = this._firstBlocked(child);
      if (reason !== 'first-cast-not-started') return {eligible: false, reason};
      return {eligible: true, ...directionScore(this._read('profile'), child.failures * this.t.failurePenalty, this.t)};
    }
    if (OPTIONAL_METHODS[owner]?.some(method => typeof this.a[method] !== 'function')) return {eligible: false, reason: `${owner}-interface-unavailable`};
    return child.candidate();
  }
  _choose() {
    let choice = null;
    this.candidates = {};
    for (const owner of PLOYS) {
      this.evaluating = owner;
      let candidate;
      try { candidate = this._candidate(owner); }
      finally { this.evaluating = null; }
      const valid = candidate?.eligible === true && Number.isFinite(candidate.score);
      this.candidates[owner] = valid ? {eligible: true, score: candidate.score} : {eligible: false, reason: candidate?.reason ?? 'candidate-unavailable'};
      if (valid && (!choice || candidate.score > choice.score)) choice = {owner, score: candidate.score};
    }
    return choice?.owner ?? null;
  }
  _blocked(child, owner) {
    return owner === 'shaft-herding' ? this._firstBlocked(child) : child.blockedReason ?? child.blocked ?? null;
  }

  tick() {
    if (this.destroyed) return;
    const state = this._state();
    if (!state) {
      this.blockedReason = 'shared-adapter-unavailable';
      if (this.active) this._abort(this.active, this.blockedReason);
      this._syncOwner();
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
      // These paths only inspect/clear state; update() may create a presentation.
      this.children['neat-gap']._advance(state.now);
      this.children['neat-gap']._live();
      const facility = this.children['facility-ambush'];
      facility._advance(state.now);
      // A confirmed operation may physically cross regions toward its real exit.
      // Its current destination/escape proof, not the region label, owns validity.
      if (facility.current && !facility.current.useCastId && facility.current.region !== state.region) facility._end(facility.current.hit ? 'hit' : 'aborted', 'region-changed');
      facility.update();
      this.children['fake-recovery']._advance(state.now);
      this.children['fake-recovery']._live();
    } finally { this.selecting = savedSelecting; }
    this._syncOwner();
    this.blockedReason = state.inactive ? 'inactive' : !this.t.intervals[this.phase] ? 'phase-disallows-ploy' : null;
  }

  select(delta) {
    // One native selectAttack call is the mutation window. Re-entry cannot open another.
    if (this.inSelection) return null;
    this.inSelection = true;
    this.acceptedInSelection = false;
    try { return this._select(delta); }
    finally { this.selecting = null; this.evaluating = null; this.inSelection = false; this._syncOwner(); }
  }
  _select(delta) {
    this.tick();
    const state = this._state();
    if (this.destroyed || !state || state.paused || state.inactive || !this.t.intervals[this.phase]) return null;
    if (!this.active && state.now < this.nextAt) { this.blockedReason = 'shared-interval'; return null; }
    const owner = this.active ?? this._choose();
    if (!owner) {
      const fallback = REGION_PLOY[state.region];
      this.blockedReason = fallback ? this.candidates[fallback]?.reason ?? 'candidate-unavailable' : 'no-ploy-for-region';
      return null;
    }
    this.selecting = owner;
    let result = null;
    const child = this.children[owner];
    if (owner === 'shaft-herding') result = child.select(delta);
    else if (owner === 'blink-bait') result = child.select(delta, {allowStart: !this.active});
    else if (owner === 'facility-ambush') {
      if (!child.current) child.start({sequenceId: `${owner}-${++this.serial}`, frequencyGranted: true});
      if (child.current) {
        const attempted = child.update({frequencyGranted: !this.activeConsumed && state.now >= this.nextAt, allowCast: true});
        result = attempted.started || attempted.castAccepted ? true : null;
      }
    }
    else if (child.current) result = child.update() ? true : null;
    else {
      const attempted = child.start({sequenceId: `${owner}-${++this.serial}`, frequencyGranted: true});
      result = attempted.started || attempted.consumed ? true : null;
    }
    this.blockedReason = this._blocked(child, owner);
    // An accepted untracked cast suppresses a second native cast in this callback.
    return this.acceptedInSelection && result === null ? true : result;
  }

  observe(kind, data = {}) {
    if (this.destroyed || data.previewData === true || this._read('paused') !== false || !this.active) return;
    this.children[this.active].observe(kind, data);
    this._syncOwner();
  }
  ownsSelection() { return !this.destroyed && !!this.active && !!this.children[this.active].current; }
  awaitingFacility() { return !this.destroyed && this.active === 'facility-ambush' && this.children['facility-ambush'].awaitingFacility(); }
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
      current: this.current, awaitingBlink: this.awaitingBlink(), awaitingFacility: this.awaitingFacility(), ownsSelection: this.ownsSelection(),
      activeConsumed: this.activeConsumed, candidates: Object.fromEntries(Object.entries(this.candidates).map(([owner, row]) => [owner, {...row}])),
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
