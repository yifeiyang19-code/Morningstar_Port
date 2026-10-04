import assert from 'node:assert/strict';
import NativeBlinkBaitAdapter from '../src/Systems/boss-ai/NativeBlinkBaitAdapter.js';
import NativeCunningAdapter from '../src/Systems/boss-ai/NativeCunningAdapter.js';
import BlinkBait from '../src/Systems/boss-ai/BlinkBait.js';

// Pure native-contract fixtures. They do not replace actual player input or
// acceptance of FullPort magnetic/phantom geometry, animation or balance.
let passed = 0, failed = 0;
function check(name, test) {
  try { test(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`); }
}
const body = x => ({ center: { x, y: 1000 }, bottom: 1035, top: 965, width: 34, height: 70 });
function profile() {
  return { worldMs: 20000, halfLifeMs: 60000, source: 'observed-events', destroyed: false,
    blink: { status: 'known', effectiveSamples: 6, stages: [
      { skill: 'magnetic', stage: 'volley', effectiveSamples: 6 }] } };
}
function fixture() {
  const f = { calls: [], logs: [], advances: [], serial: 0, line: true, magneticEligible: true,
    accepted: true, nativeVisible: true, profile: profile(), busyOverride: null, actionless: false };
  const scene = f.scene = { player: { body: body(700) }, boss: { body: body(400) },
    layout: { regions: [{ id: 'cargo', bounds: [0, 0, 2000, 2000] }] },
    time: { now: 90000 }, facilities: { beams: [], shots: [], turrets: [] },
    playerController: { blinkAbility: { config: { blinkCooldown: 6500 }, lastBlinkTime: -99999, isBlinking: false } } };
  const e = f.e = scene.encounter = { clock: 20000, stunUntil: 0, nextAttack: 0, parryGraceUntil: 0,
    energy: { canAttack: true }, canBossAttack: () => f.nativeVisible,
    learning: { memory: { score: () => 1000 } } };
  const p = f.p = e.pressure = {
    skills: { fields: [] }, barrier: { barrier: null }, airspace: { occupied: () => false },
    overpressure: { occupied: () => false }, shaftJet: { inRegion: () => false },
    meleeSafeUntil: 0, clearLine: () => f.line,
    magnetic: { action: null, flights: [], magnetized: null, pending: null,
      choose: () => f.magneticEligible,
      update: delta => { f.advances.push({ skill: 'magnetic', delta }); return true; } },
    arsenal: { action: null, ready: { slaughter: 0 },
      update: delta => { f.advances.push({ skill: 'slaughter', delta }); return true; } }
  };
  p.busy = () => f.busyOverride ?? !!(p.magnetic.action || p.arsenal.action ||
    p.magnetic.flights.some(row => ['shot', 'home', 'home-windup', 'reflect'].includes(row.phase)));
  const core = f.core = scene.bossCore = {
    playerProfile: () => f.profile, getBossCombatPhase: () => 'II',
    requestSkill(request) {
      f.calls.push({ ...request });
      if (!f.accepted) return { accepted: false, reason: 'core-native-guard' };
      const id = `${request.skill === 'magnetic' ? 'magnetic' : 'arsenal-slaughter'}-${++f.serial}`;
      const action = request.skill === 'magnetic' ? { id, at: e.clock, entries: [] } :
        { kind: 'slaughter', castId: id, at: e.clock, strikes: [] };
      if (!f.actionless) {
        if (request.skill === 'magnetic') p.magnetic.action = action;
        else p.arsenal.action = action;
      }
      e.log(request.skill === 'magnetic' ? 'magnetic-warning' : 'arsenal-warning',
        { castId: id, ...(request.skill === 'slaughter' ? { attack: 'slaughter' } : {}) });
      return { accepted: true, castId: f.invalidId ? null : id };
    }
  };
  f.adapter = new NativeBlinkBaitAdapter(scene);
  e.log = (kind, data = {}) => {
    f.logs.push({ kind, ...data }); f.adapter.observe(kind, data); f.controller?.observe(kind, data);
  };
  return f;
}
function cast(f, skill) {
  const result = f.adapter.cast(skill, null, `fixture-${f.serial + 1}`);
  assert.equal(result.accepted, true); return result;
}
function endMagnetic(f, id, reason = 'complete') {
  f.p.magnetic.action = null;
  f.e.log('magnetic-ended', { castId: id, reason });
}
function endSlaughter(f, reason = 'complete') {
  const a = f.p.arsenal.action;
  f.e.log('arsenal-cancelled', { attack: 'slaughter', reason });
  f.p.arsenal.action = null;
  if (reason === 'complete') f.e.log('arsenal-ended', { attack: 'slaughter' });
  return a;
}

check('adapter extends native first-ploy bridge and returns raw core profile unchanged', () => {
  const f = fixture(); assert.ok(f.adapter instanceof NativeCunningAdapter);
  assert.equal(f.adapter.blinkBaitProfile(), f.profile);
  f.profile.blink.status = 'unknown'; assert.equal(f.adapter.blinkBaitProfile().blink.status, 'unknown');
  delete f.core.playerProfile; assert.equal(f.adapter.blinkBaitProfile(), null);
});
check('core snapshot is never replaced with native memory or synthetic Blink counts', () => {
  const f = fixture(); f.profile = null;
  assert.equal(f.adapter.blinkBaitProfile(), null);
  f.controller = new BlinkBait(f.adapter); f.controller.tick(); f.e.clock = f.controller.nextAt;
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 0);
  assert.equal(f.controller.blockedReason, 'no-reliable-blink-profile');
});
check('old Blink clock reads actual scene time and ability cooldown without encounter subtraction', () => {
  const f = fixture(); const blink = f.scene.playerController.blinkAbility;
  blink.lastBlinkTime = 88000; blink.config.blinkCooldown = 6200; blink.isBlinking = true;
  assert.deepEqual(f.adapter.blinkState(), { clockDomain: 'scene.time.now', now: 90000,
    lastUsedAt: 88000, cooldownMs: 6200, isBlinking: true });
  f.e.clock = 123; assert.equal(f.adapter.blinkState().now, 90000);
});
check('core world-clock Blink migration reads real worldNow and pause forbids requests', () => {
  const f = fixture(); f.scene.clocks = { worldNow: 24000, worldPaused: false };
  f.scene.playerController.blinkAbility.lastBlinkTime = 23000;
  assert.equal(f.adapter.blinkState().clockDomain, 'scene.clocks.worldNow');
  assert.equal(f.adapter.blinkState().now, 24000);
  f.scene.clocks.worldPaused = true;
  assert.equal(f.adapter.canBlinkSetup(), false); assert.equal(f.adapter.canBlinkSpring(), false);
  assert.equal(f.adapter.cast('magnetic', null, 'paused').accepted, false); assert.equal(f.calls.length, 0);
});
check('missing or nonfinite true Blink state explicitly blocks', () => {
  for (const invalid of ['ability', 'clock', 'last', 'cooldown']) {
    const f = fixture(), blink = f.scene.playerController.blinkAbility;
    if (invalid === 'ability') delete f.scene.playerController.blinkAbility;
    if (invalid === 'clock') f.scene.time.now = NaN;
    if (invalid === 'last') blink.lastBlinkTime = Infinity;
    if (invalid === 'cooldown') blink.config.blinkCooldown = 0;
    assert.equal(f.adapter.blinkState(), null, invalid);
  }
});
check('real attackCandidates decides eligibility instead of fallback range assumptions', () => {
  const f = fixture(); let setup = false, spring = false, queried = 0;
  f.p.attackCandidates = delta => { assert.equal(delta, 0); queried++; return [
    ['magnetic', () => setup], ['slaughter', () => spring] ]; };
  assert.equal(f.adapter.canBlinkSetup(), false); assert.equal(f.adapter.canBlinkSpring(), false);
  setup = spring = true; assert.equal(f.adapter.canBlinkSetup(), true); assert.equal(f.adapter.canBlinkSpring(), true);
  assert.equal(queried, 4);
  f.p.attackCandidates = () => []; assert.equal(f.adapter.canBlinkSetup(), false);
});
for (const lock of ['inspection', 'result', 'nonattack', 'overview', 'export', 'stun', 'nextAttack',
  'parryGrace', 'view', 'busy', 'fields', 'barrier', 'mines', 'overpressure', 'beam', 'shot', 'turret', 'linking']) {
  check(`native ${lock} lock forbids setup and spring`, () => {
    const f = fixture(), s = f.scene, e = f.e, p = f.p;
    if (lock === 'inspection') s.inspection = true;
    if (lock === 'result') e.result = 'dead';
    if (lock === 'nonattack') e.energy.canAttack = false;
    if (lock === 'overview') s.overviewOpen = true;
    if (lock === 'export') s.exporting = true;
    if (lock === 'stun') e.stunUntil = e.clock + 1;
    if (lock === 'nextAttack') e.nextAttack = e.clock + 1;
    if (lock === 'parryGrace') e.parryGraceUntil = e.clock + 1;
    if (lock === 'view') f.nativeVisible = false;
    if (lock === 'busy') f.busyOverride = true;
    if (lock === 'fields') p.skills.fields.push({});
    if (lock === 'barrier') p.barrier.barrier = {};
    if (lock === 'mines') p.airspace.occupied = () => true;
    if (lock === 'overpressure') p.overpressure.occupied = () => true;
    if (lock === 'beam') s.facilities.beams.push({});
    if (lock === 'shot') s.facilities.shots.push({});
    if (lock === 'turret') s.facilities.turrets.push({ model: { owner: 'boss', state: 'normal' } });
    if (lock === 'linking') s.facilities.turrets.push({ model: { owner: 'player', state: 'linking' } });
    assert.equal(f.adapter.canBlinkSetup(), false); assert.equal(f.adapter.canBlinkSpring(), false);
    assert.equal(f.adapter.cast('magnetic', null, 'blocked').accepted, false); assert.equal(f.calls.length, 0);
  });
}
check('fallback keeps native magnetic choose and slaughter cooldown/gravity/range/line gates', () => {
  for (const lock of ['magnetic-choose', 'cooldown', 'gravity', 'range', 'line', 'region']) {
    const f = fixture();
    if (lock === 'magnetic-choose') f.magneticEligible = false;
    if (lock === 'cooldown') f.p.arsenal.ready.slaughter = f.e.clock + 1;
    if (lock === 'gravity') f.p.meleeSafeUntil = f.e.clock + 1;
    if (lock === 'range') f.scene.player.body.center.x = 1200;
    if (lock === 'line') f.line = false;
    if (lock === 'region') f.scene.layout.regions[0].id = 'west';
    assert.equal(lock === 'magnetic-choose' ? f.adapter.canBlinkSetup() : f.adapter.canBlinkSpring(), false, lock);
  }
});
check('missing core refuses both native skills and never calls direct start', () => {
  const f = fixture(); f.adapter.core = null;
  f.p.magnetic.start = f.p.arsenal.start = () => assert.fail('unguarded native start');
  for (const skill of ['magnetic', 'slaughter']) {
    assert.equal(f.adapter.cast(skill, null, 'missing').reason, 'missing-core-request');
  }
  assert.equal(f.calls.length, 0);
});
check('requestSkill receives no target field, even when controller passes null', () => {
  for (const skill of ['magnetic', 'slaughter']) {
    const f = fixture(); f.core.castBossSkill = () => assert.fail('legacy bridge must not override real request');
    const result = cast(f, skill);
    assert.deepEqual(Object.keys(f.calls[0]).sort(), ['requestId', 'skill']);
    assert.equal(f.calls[0].skill, skill); assert.equal(result.lockedTarget, null);
    assert.equal(result.mode, 'core-guarded-native'); assert.equal(result.actionAt, f.e.clock);
    if (skill === 'slaughter') assert.equal(result.warningMs, 1600);
    assert.equal(f.adapter.castState(skill, result.castId).status, 'active');
  }
});
check('specified target is rejected, final core rejection is authoritative, accepted ID is required', () => {
  const f = fixture(); assert.equal(f.adapter.cast('slaughter', { x: 1, y: 2 }, 'target').reason, 'target-unsupported');
  assert.equal(f.calls.length, 0); f.accepted = false;
  assert.equal(f.adapter.cast('magnetic', null, 'reject').reason, 'core-native-guard');
  assert.equal(f.adapter.casts.size, 0);
  f.accepted = true; f.invalidId = true;
  const r = cast(f, 'magnetic'); assert.equal(r.mode, 'untracked-core-native'); assert.equal(f.adapter.casts.size, 0);
});
check('advance delegates original native skills and never clears actions or rewrites cooldown', () => {
  const f = fixture(); const r = cast(f, 'magnetic'), a = f.p.magnetic.action;
  const ready = f.p.arsenal.ready.slaughter, next = f.e.nextAttack;
  assert.equal(f.adapter.advance('magnetic', 17), true); assert.equal(f.adapter.advance('slaughter', 19), true);
  assert.deepEqual(f.advances, [{ skill: 'magnetic', delta: 17 }, { skill: 'slaughter', delta: 19 }]);
  assert.equal(f.p.magnetic.action, a); assert.equal(a.id, r.castId);
  assert.equal(f.p.arsenal.ready.slaughter, ready); assert.equal(f.e.nextAttack, next);
});
check('action disappearance without authoritative end is unknown, never complete', () => {
  for (const skill of ['magnetic', 'slaughter']) {
    const f = fixture(), r = cast(f, skill);
    if (skill === 'magnetic') f.p.magnetic.action = null; else f.p.arsenal.action = null;
    const state = f.adapter.castState(skill, r.castId);
    assert.equal(state.known, false); assert.equal(state.status, 'unknown'); assert.equal(state.active, false);
  }
});
check('magnetic exact-ID end remains dangerous until every released crate really clears', () => {
  for (const phase of ['shot', 'home', 'home-windup', 'reflect']) {
    const f = fixture(), r = cast(f, 'magnetic');
    f.p.magnetic.flights = [{ id: r.castId, phase }, { id: 'foreign', phase: 'drop' }];
    endMagnetic(f, r.castId);
    const state = f.adapter.castState('magnetic', r.castId);
    assert.equal(state.status, 'complete'); assert.equal(state.active, false); assert.equal(state.dangerous, true, phase);
    assert.equal(f.adapter.canBlinkSpring(), false);
    f.p.magnetic.flights[0].phase = 'drop';
    assert.equal(f.adapter.castState('magnetic', r.castId).dangerous, false);
    assert.equal(f.adapter.canBlinkSpring(), true);
  }
});
check('true magnetized ID is ongoing setup danger; foreign end never completes owned cast', () => {
  const f = fixture(), r = cast(f, 'magnetic');
  f.e.log('magnetic-ended', { castId: 'foreign', reason: 'complete' });
  assert.equal(f.adapter.castState('magnetic', r.castId).status, 'active');
  endMagnetic(f, r.castId); f.p.magnetic.magnetized = { id: r.castId };
  assert.equal(f.adapter.castState('magnetic', r.castId).dangerous, true);
  f.p.magnetic.magnetized = { id: 'foreign' };
  assert.equal(f.adapter.castState('magnetic', r.castId).dangerous, false);
});
check('missing hazard inventory cannot certify magnetic or slaughter completion', () => {
  const f = fixture(), r = cast(f, 'magnetic'); endMagnetic(f, r.castId); delete f.p.magnetic.flights;
  assert.equal(f.adapter.castState('magnetic', r.castId).known, false);
  const g = fixture(), q = cast(g, 'slaughter'); delete g.p.arsenal.action.strikes; endSlaughter(g);
  assert.equal(g.adapter.castState('slaughter', q.castId).known, false);
});
check('old castless complete-cancel plus immediate ended associates accepted native actor', () => {
  const f = fixture(), r = cast(f, 'slaughter'); endSlaughter(f);
  assert.deepEqual(f.adapter.castState('slaughter', r.castId), { known: true, status: 'complete', active: false,
    dangerous: false, castId: r.castId, reason: 'complete' });
});
check('old castless cancel and view-stop only associate unique real actor and retain released danger', () => {
  for (const kind of ['arsenal-cancelled', 'arsenal-view-stopped']) {
    const f = fixture(), r = cast(f, 'slaughter'), a = f.p.arsenal.action;
    const strike = { released: true, done: false, mech: { active: true }, slash: { active: true } };
    a.strikes.push(strike);
    f.e.log(kind, { attack: 'slaughter', reason: 'environment hit' });
    assert.equal(f.adapter.castState('slaughter', r.castId).status, 'cancel');
    f.p.arsenal.action = null; f.busyOverride = false;
    assert.equal(f.adapter.castState('slaughter', r.castId).dangerous, true); assert.equal(f.adapter.canSelect(), false);
    strike.done = true;
    assert.equal(f.adapter.castState('slaughter', r.castId).dangerous, false); assert.equal(f.adapter.canSelect(), true);
  }
});
check('native view-stopped actor can later finish while preserving exact actor association', () => {
  const f = fixture(), r = cast(f, 'slaughter');
  f.e.log('arsenal-view-stopped', { attack: 'slaughter', reason: 'boss outside combat view' });
  assert.equal(f.adapter.castState('slaughter', r.castId).status, 'cancel');
  endSlaughter(f); assert.equal(f.adapter.castState('slaughter', r.castId).status, 'complete');
});
check('castless ended after action vanished without linked cancel stays unknown', () => {
  const f = fixture(), r = cast(f, 'slaughter'); f.p.arsenal.action = null;
  f.e.log('arsenal-ended', { attack: 'slaughter' });
  assert.equal(f.adapter.castState('slaughter', r.castId).status, 'unknown');
  assert.equal(f.adapter.castState('slaughter', r.castId).known, false);
});
check('wrong explicit arsenal cast does not terminate or invalidate the owned live cast', () => {
  const f = fixture(), r = cast(f, 'slaughter');
  for (const kind of ['arsenal-ended', 'arsenal-cancelled']) f.e.log(kind, { attack: 'slaughter', castId: 'foreign', reason: 'complete' });
  assert.equal(f.adapter.castState('slaughter', r.castId).known, true);
  assert.equal(f.adapter.castState('slaughter', r.castId).status, 'active');
});
check('unexpected replacement actor makes castless terminal ambiguous and never repairs it', () => {
  const f = fixture(), r = cast(f, 'slaughter');
  f.p.arsenal.action = { kind: 'slaughter', castId: 'unowned', strikes: [] };
  f.e.log('arsenal-warning', { attack: 'slaughter', castId: 'unowned' });
  f.e.log('arsenal-cancelled', { attack: 'slaughter', reason: 'complete' });
  f.e.log('arsenal-ended', { attack: 'slaughter', castId: r.castId });
  assert.equal(f.adapter.castState('slaughter', r.castId).status, 'unknown');
});
check('accepted response without matching current action cannot establish known cast state', () => {
  const f = fixture(); f.actionless = true; const r = cast(f, 'slaughter');
  f.e.log('arsenal-ended', { attack: 'slaughter', castId: r.castId });
  assert.equal(f.adapter.castState('slaughter', r.castId).known, false);
});
check('recent castless result cannot cross a new warning, actor or frame boundary', () => {
  for (const interruption of ['warning', 'actor', 'clock']) {
    const f = fixture(), r = cast(f, 'slaughter');
    f.e.log('arsenal-cancelled', { attack: 'slaughter', reason: 'complete' }); f.p.arsenal.action = null;
    const row = f.adapter.casts.get(f.adapter.key('slaughter', r.castId));
    if (interruption === 'warning') f.e.log('arsenal-warning', { attack: 'missiles', castId: 'missiles-2' });
    if (interruption === 'actor') f.p.arsenal.action = { kind: 'missiles', castId: 'missiles-2' };
    if (interruption === 'clock') f.e.clock++;
    // Detect association separately from the already proven terminal status.
    row.reason = 'sentinel'; f.e.log('arsenal-ended', { attack: 'slaughter' });
    assert.equal(row.reason, 'sentinel', interruption);
  }
});
check('hard native cleanup removes released danger only when real sprites are inactive', () => {
  const f = fixture(), r = cast(f, 'slaughter'), a = f.p.arsenal.action;
  const strike = { released: true, done: false, mech: { active: true }, slash: { active: true } };
  a.strikes.push(strike); endSlaughter(f, 'retry');
  assert.equal(f.adapter.castState('slaughter', r.castId).dangerous, true);
  strike.mech.active = strike.slash.active = false;
  assert.equal(f.adapter.castState('slaughter', r.castId).dangerous, false);
});
check('shared observer order runs full real-ID magnetic and old castless phantom sequence', () => {
  const f = fixture(); f.scene.clocks = { worldNow: 20000, worldPaused: false };
  f.scene.playerController.blinkAbility.lastBlinkTime = 0;
  f.controller = new BlinkBait(f.adapter); f.controller.tick();
  f.e.clock = f.controller.nextAt; f.scene.clocks.worldNow = f.e.clock;
  assert.equal(f.controller.select(16), true); const setup = f.controller.current.setupCastId;
  f.p.magnetic.magnetized = { id: setup };
  f.e.log('magnetic-magnetized', { castId: setup }); assert.equal(f.controller.awaitingBlink(), true);
  f.scene.clocks.worldNow += 200;
  const blink = f.scene.playerController.blinkAbility; blink.lastBlinkTime = f.scene.clocks.worldNow; blink.isBlinking = true;
  f.p.magnetic.magnetized = null;
  f.e.log('magnetic-demagnetized', { castId: setup, reason: 'blink' });
  f.p.magnetic.flights.push({ id: setup, phase: 'home' }); endMagnetic(f, setup);
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
  f.p.magnetic.flights.length = 0;
  assert.equal(f.controller.select(16), true); assert.equal(f.calls[1].skill, 'slaughter');
  endSlaughter(f); f.controller.tick();
  assert.equal(f.controller.history.at(-1).result, 'evaded'); assert.equal(f.controller.history.length, 1);
  assert.equal(f.calls.some(request => 'target' in request), false);
});
check('controller cannot count an unproven castless terminal as a player crack', () => {
  const f = fixture(); f.controller = new BlinkBait(f.adapter); f.controller.tick(); f.e.clock = f.controller.nextAt;
  assert.equal(f.controller.select(16), true); const setup = f.controller.current.setupCastId;
  f.e.log('magnetic-magnetized', { castId: setup });
  const blink = f.scene.playerController.blinkAbility;
  f.scene.time.now += 200; blink.lastBlinkTime = f.scene.time.now; blink.isBlinking = true;
  f.e.log('magnetic-demagnetized', { castId: setup, reason: 'blink' }); endMagnetic(f, setup);
  assert.equal(f.controller.select(16), true); const spring = f.controller.current.castId;
  f.p.arsenal.action = null; f.e.log('arsenal-ended', { attack: 'slaughter' });
  assert.equal(f.adapter.castState('slaughter', spring).known, false);
  f.controller.tick(); assert.equal(f.controller.history.at(-1).result, 'aborted');
  assert.equal(f.controller.failures, 0); assert.equal(f.controller.consecutiveBreaks, 0);
});
check('destroy is idempotent and clears only adapter state, leaving native danger and logs untouched', () => {
  const f = fixture(), r = cast(f, 'magnetic'), actor = f.p.magnetic.action;
  const log = f.e.log, ready = f.p.arsenal.ready.slaughter;
  f.p.magnetic.flights.push({ id: r.castId, phase: 'shot' });
  f.adapter.destroy(); f.adapter.destroy();
  assert.equal(f.adapter.casts.size, 0); assert.equal(f.adapter.canSelect(), false);
  assert.equal(f.adapter.castState('magnetic', r.castId).known, false);
  assert.equal(f.p.magnetic.action, actor); assert.equal(f.p.magnetic.flights.length, 1);
  assert.equal(f.e.log, log); assert.equal(f.p.arsenal.ready.slaughter, ready);
});
console.log(`${passed} passed, ${failed} failed; pure fixtures only, real native integration and player input acceptance remain required.`);
if (failed) process.exitCode = 1;
