import assert from 'node:assert/strict';
import BlinkBait, { BLINK_BAIT_TUNING as T, blinkBaitScore, blinkBaitWindow } from '../src/Systems/boss-ai/BlinkBait.js';

// Pure adapter fixtures: no false learning is fed into the game, and this is
// not actual player acceptance of the native magnetic/phantom presentation.
let passed = 0, failed = 0;
function check(name, test) {
  try { test(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`); }
}
function coreProfile(magnetic = 6, other = 0) {
  return { source: 'observed-events', destroyed: false, worldMs: 0, halfLifeMs: 60000,
    blink: { status: 'known', effectiveSamples: magnetic + other, stages: [
      { skill: 'magnetic', stage: 'volley', effectiveSamples: magnetic },
      { skill: 'none', stage: 'idle', effectiveSamples: other }] } };
}
function fixture(phase = 'II') {
  const f = { world: 0, native: 100000, phase, region: 'cargo', inactive: false, paused: false,
    canSelect: true, canSetup: true, canSpring: true, accepted: true, tracked: true,
    profile: coreProfile(), blink: { clockDomain: 'scene.time.now', lastUsedAt: -99999, cooldownMs: 6500, isBlinking: false },
    calls: [], advances: [], events: [], states: new Map() };
  f.adapter = {
    now: () => f.world, phase: () => f.phase, region: () => f.region,
    inactive: () => f.inactive, paused: () => f.paused, canSelect: () => f.canSelect,
    blinkBaitProfile: () => f.profile, blinkState: () => ({ now: f.native, ...f.blink }),
    canBlinkSetup: () => f.canSetup, canBlinkSpring: () => f.canSpring,
    cast(skill, target, sequenceId) {
      f.calls.push({ skill, target, sequenceId });
      if (!f.accepted) return { accepted: false, reason: 'skill-unavailable' };
      const id = f.tracked ? `native-${skill}-${f.calls.length}` : null;
      if (id) f.states.set(id, { known: true, status: 'active', active: true, dangerous: true });
      return { accepted: true, castId: id, warningMs: skill === 'slaughter' ? 1600 : 800,
        lockedTarget: null, mode: 'boss-core-native-selection' };
    },
    advance(skill, delta) { f.advances.push({ skill, delta }); return true; },
    castState: (skill, id) => f.states.get(id) ?? { known: false }
  };
  f.controller = new BlinkBait(f.adapter, { emit: (kind, data) => f.events.push({ kind, ...data }) });
  f.tick = (world = 0, native = world) => { f.world += world; f.native += native; f.controller.tick(); };
  return f;
}
function start(f) {
  f.tick(); f.world = f.controller.nextAt;
  assert.equal(f.controller.select(16), true); assert.equal(f.controller.current.stage, 'setup');
  assert.equal(f.calls.at(-1).skill, 'magnetic'); assert.equal(f.calls.at(-1).target, null);
  return f.controller.current;
}
function magnetize(f) {
  f.controller.observe('magnetic-magnetized', { castId: f.controller.current.setupCastId });
  assert.equal(f.controller.awaitingBlink(), true);
}
function blinkClear(f) {
  f.native += 200; f.blink.lastUsedAt = f.native; f.blink.isBlinking = true;
  f.controller.observe('magnetic-demagnetized', { castId: f.controller.current.setupCastId, reason: 'blink' });
  assert.equal(f.controller.current.stage, 'waiting'); assert.equal(f.controller.awaitingBlink(), false);
}
function finishSetup(f, dangerous = false) {
  const q = f.controller.current;
  f.states.set(q.setupCastId, { known: true, status: 'complete', active: false, dangerous });
  f.controller.observe('magnetic-ended', { castId: q.setupCastId, reason: 'complete' });
}
function spring(f) {
  start(f); magnetize(f); blinkClear(f); finishSetup(f);
  assert.equal(f.controller.select(16), true); assert.equal(f.controller.current.stage, 'spring');
  return f.controller.current;
}
function finishSpring(f, hit = false) {
  const q = f.controller.current;
  if (hit) f.controller.observe('player-hit', { castId: q.castId, amount: 90, source: 'Slaughter' });
  f.states.set(q.castId, { known: true, status: 'complete', active: false, dangerous: false });
  f.tick(); return f.controller.history.at(-1);
}

check('real core Blink stage samples are used with their actual denominator', () => {
  const profile = coreProfile(6, 2), score = blinkBaitScore(profile);
  assert.equal(score.effectiveSamples, 6); assert.equal(score.opportunities, 8);
  assert.equal(score.reliability, .75); assert.equal(score.source, 'core-magnetic-blink-timing');
  assert.equal(blinkBaitScore(profile, .2).score, score.score - .2);
});
check('unknown, destroyed and raw blinkUses profiles never fabricate reliability', () => {
  for (const profile of [null, { blinkUses: 8 }, { source: 'observed-events', blink: { status: 'unknown' } },
    { ...coreProfile(), destroyed: true }, { ...coreProfile(), source: 'default' }]) assert.equal(blinkBaitScore(profile), null);
});
check('timing evidence requires enough actual magnetic samples and directional-strength threshold', () => {
  assert.equal(blinkBaitScore(coreProfile(T.minimumSamples - .001)), null);
  assert.equal(blinkBaitScore(coreProfile(3, 3)), null);
  const invalid = coreProfile(); invalid.blink.stages[0].effectiveSamples = Infinity;
  assert.equal(blinkBaitScore(invalid), null);
  const unknownStage = coreProfile(); unknownStage.blink.stages[0].stage = 'unknown';
  assert.equal(blinkBaitScore(unknownStage), null);
});
check('separately observed completed response episodes retain their true opportunity denominator', () => {
  const score = blinkBaitScore({ source: 'observed-magnetic-responses', magnetizedSamples: 8, blinkClears: 6 });
  assert.equal(score.reliability, .75); assert.equal(score.effectiveSamples, 6);
  assert.equal(blinkBaitScore({ source: 'observed-magnetic-responses', magnetizedSamples: 3, blinkClears: 4 }), null);
});
check('stage I and nonattack phases never start magnetic bait', () => {
  for (const phase of ['I', null]) {
    const f = fixture(phase); f.tick(1000000); assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 0);
  }
});
for (const phase of ['II', 'III', 'berserk']) check(`${phase} uses full first and successive intervals`, () => {
  const f = fixture(phase); f.tick(); f.tick(T.intervals[phase] - 1);
  assert.equal(f.controller.select(16), null); f.tick(1); assert.equal(f.controller.select(16), true);
  const at = f.world; assert.equal(f.controller.nextAt, at + T.intervals[phase]);
  f.controller.end('aborted', 'fixture'); f.tick(T.intervals[phase] - 1);
  assert.equal(f.controller.select(16), null); f.tick(1); assert.equal(f.controller.select(16), true);
});
check('missing adapter capabilities explicitly block and do not launch a skill', () => {
  const f = fixture(); delete f.adapter.castState; f.tick(100000);
  assert.equal(f.controller.select(16), null); assert.match(f.controller.blockedReason, /missing-adapter:castState/);
  assert.equal(f.calls.length, 0);
});
check('shared parent budget can hold this child without consuming an interval or cast', () => {
  const f = fixture(); f.tick(); f.world = f.controller.nextAt; const due = f.controller.nextAt;
  assert.equal(f.controller.select(16, { allowStart: false }), null);
  assert.equal(f.controller.blockedReason, 'parent-budget-held'); assert.equal(f.controller.nextAt, due);
  assert.equal(f.calls.length, 0);
});
check('missing true profile and native setup gates return to single attacks', () => {
  for (const mode of ['profile', 'shared', 'setup', 'region']) {
    const f = fixture(); f.tick(); f.world = f.controller.nextAt;
    if (mode === 'profile') f.profile = null;
    if (mode === 'shared') f.canSelect = false;
    if (mode === 'setup') f.canSetup = false;
    if (mode === 'region') f.region = 'west';
    assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 0); assert.ok(f.controller.blockedReason);
  }
});
check('setup may begin while Blink cools down; core remains the eligibility authority', () => {
  const f = fixture(); f.blink.lastUsedAt = f.native - 100; start(f);
  assert.equal(f.calls.length, 1); assert.equal(f.controller.current.stage, 'setup');
});
check('no spring follows a magnetic hit or arbitrary Blink without matching actual clear', () => {
  const f = fixture(); const q = start(f);
  f.controller.observe('player-hit', { castId: q.setupCastId, amount: 120 });
  f.native += 200; f.blink.lastUsedAt = f.native; f.blink.isBlinking = true;
  f.controller.observe('learning-evidence', { action: 'blink' });
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
});
check('wrong magnetic cast cannot establish magnetization or release the waiting spring', () => {
  const f = fixture(); start(f);
  f.controller.observe('magnetic-magnetized', { castId: 'other' });
  f.controller.observe('magnetic-demagnetized', { castId: 'other', reason: 'blink' });
  assert.equal(f.controller.awaitingBlink(), false); assert.equal(f.controller.current.stage, 'setup');
  assert.equal(f.controller.select(16), null);
});
check('a claimed clear without a fresh successful native Blink is aborted', () => {
  for (const mode of ['unchanged', 'not-blinking', 'pre-magnetize', 'wrong-domain', 'domain-changed']) {
    const f = fixture(); const q = start(f); magnetize(f);
    if (mode !== 'unchanged') { f.native += 200; f.blink.lastUsedAt = f.native; f.blink.isBlinking = true; }
    if (mode === 'not-blinking') f.blink.isBlinking = false;
    if (mode === 'pre-magnetize') f.blink.lastUsedAt = q.nativeAtMagnetize - 1;
    if (mode === 'wrong-domain') f.blink.clockDomain = null;
    if (mode === 'domain-changed') f.blink.clockDomain = 'new-world-clock';
    f.controller.observe('magnetic-demagnetized', { castId: q.setupCastId, reason: 'blink' });
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
check('cooldown reminder is absent at setup and magnetization, including when Blink is ready', () => {
  for (const cooling of [false, true]) {
    const f = fixture();
    if (cooling) f.blink.lastUsedAt = f.native - 100;
    start(f); assert.equal(f.events.filter(row => row.kind === 'assist-line').length, 0);
    magnetize(f); assert.equal(f.events.filter(row => row.kind === 'assist-line').length, 0);
  }
});
check('cooldown reminder requires the same-cast actual Blink clear and emits exactly once', () => {
  const f = fixture(); const q = start(f); magnetize(f);
  f.controller.observe('magnetic-demagnetized', { castId: 'foreign', reason: 'blink' });
  assert.equal(f.events.filter(row => row.kind === 'assist-line').length, 0);
  blinkClear(f);
  const lines = () => f.events.filter(row => row.kind === 'assist-line');
  assert.equal(lines().length, 1);
  assert.deepEqual(lines()[0], { kind: 'assist-line', at: f.world, ployId: 'blink-bait',
    id: 'A-S-2', lineId: 'A-S-2', reason: 'actual-blink-clear', params: {} });
  assert.equal(q.stage, 'waiting');
  f.controller.observe('magnetic-demagnetized', { castId: q.setupCastId, reason: 'blink' });
  f.controller.observe('magnetic-magnetized', { castId: q.setupCastId });
  f.controller.observe('magnetic-demagnetized', { castId: q.setupCastId, reason: 'blink' });
  assert.equal(lines().length, 1);
});
check('false or expired clear never emits a cooldown reminder', () => {
  for (const mode of ['no-magnetization', 'unchanged-use', 'not-blinking', 'expired', 'clock-changed']) {
    const f = fixture(); const q = start(f);
    if (mode !== 'no-magnetization') magnetize(f);
    if (mode !== 'unchanged-use') { f.native += 200; f.blink.lastUsedAt = f.native; f.blink.isBlinking = true; }
    if (mode === 'not-blinking') f.blink.isBlinking = false;
    if (mode === 'expired') f.native += 6500;
    if (mode === 'clock-changed') f.blink.clockDomain = 'another-clock';
    f.controller.observe('magnetic-demagnetized', { castId: q.setupCastId, reason: 'blink' });
    assert.equal(f.events.filter(row => row.kind === 'assist-line').length, 0, mode);
  }
});
check('full matching magnetize and Blink clear starts only native untargeted slaughter', () => {
  const f = fixture(); const q = spring(f), event = f.events.find(e => e.kind === 'ploy-spring');
  assert.equal(f.calls.length, 2); assert.equal(f.calls[1].skill, 'slaughter'); assert.equal(f.calls[1].target, null);
  assert.equal(q.castId, 'native-slaughter-2'); assert.equal(event.warningMs, 1600);
  assert.equal(event.target, null); assert.equal(event.targetMode, 'native-per-strike-lock');
  assert.equal(event.blinkRemainingMs, 6500); assert.equal(event.blinkClockDomain, 'scene.time.now');
});
check('magnetic caster end does not release still-dangerous crates', () => {
  const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f, true);
  assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
  f.states.get(f.controller.current.setupCastId).dangerous = false;
  assert.equal(f.controller.select(16), true); assert.equal(f.calls.length, 2);
});
check('shared direct-slot or persistent danger gate forbids the spring', () => {
  const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
  f.canSelect = false; assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
  assert.equal(f.controller.blockedReason, 'awaiting-native-threat-slots');
});
check('slaughter cooldown, gravity protection, range and line gates cannot be bypassed', () => {
  for (const reason of ['cooldown', 'gravity-protection', 'range', 'view-or-line']) {
    const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
    f.canSpring = false; assert.equal(f.controller.select(16), null, reason);
    assert.equal(f.calls.length, 1); assert.equal(f.controller.history.at(-1).result, 'aborted');
    assert.equal(f.controller.failures, 0);
  }
});
check('exact native 6500ms deadline cannot launch slaughter', () => {
  const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
  f.native = f.blink.lastUsedAt + 6500; assert.equal(f.controller.select(16), null);
  assert.equal(f.controller.history.at(-1).reason, 'blink-window-expired'); assert.equal(f.calls.length, 1);
});
check('native Blink time and world time are never subtracted from each other', () => {
  const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
  f.tick(300, 6500); assert.equal(f.controller.history.at(-1).reason, 'blink-window-expired');
  assert.equal(f.calls.length, 1);
});
check('shorter real cooldown is the upper bound even if 6500ms have not elapsed', () => {
  const f = fixture(); f.blink.cooldownMs = 2000; start(f); magnetize(f); blinkClear(f); finishSetup(f);
  f.native += 2000; assert.equal(f.controller.select(16), null); assert.equal(f.calls.length, 1);
  assert.equal(blinkBaitWindow({ now: 1000, lastUsedAt: 900, cooldownMs: 2000, clockDomain: 'native' }).remainingMs, 1900);
});
check('new Blink identity or changed clock domain cannot extend the original bait window', () => {
  for (const mode of ['identity', 'clock']) {
    const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
    if (mode === 'identity') { f.native += 50; f.blink.lastUsedAt = f.native; }
    else f.blink.clockDomain = 'world-after-migration';
    f.tick(); assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.calls.length, 1);
  }
});
check('magnetization expiry without Blink is a crack; ordinary cancellation is not', () => {
  for (const reason of ['timeout', 'cancel']) {
    const f = fixture(); const q = start(f); magnetize(f);
    f.controller.observe('magnetic-demagnetized', { castId: q.setupCastId, reason });
    if (reason === 'cancel') f.tick(); // Only a later same-cast terminal can identify EMP.
    assert.equal(f.controller.history.at(-1).result, reason === 'timeout' ? 'evaded' : 'aborted');
    assert.equal(f.controller.failures, reason === 'timeout' ? 1 : 0);
  }
});
check('all magnetic damage may miss while native released crates continue normally', () => {
  const f = fixture(); start(f); finishSetup(f, true); f.tick(); assert.ok(f.controller.current);
  f.states.get(f.controller.current.setupCastId).dangerous = false; f.tick();
  assert.equal(f.controller.history.at(-1).result, 'evaded'); assert.equal(f.controller.history.at(-1).reason, 'blink-preserved');
});
check('actual slaughter damage alone produces hit; wrong cast and presentation cannot', () => {
  const f = fixture(); const q = spring(f);
  f.controller.observe('player-hit', { castId: 'other', amount: 300 });
  f.controller.observe('player-hit', { castId: q.castId, amount: 0 });
  f.controller.observe('player-hit', { castId: q.castId, amount: Infinity });
  f.controller.observe('phantom-hit', { castId: q.castId, amount: 90 });
  assert.equal(q.hit, false); assert.equal(finishSpring(f, true).result, 'hit');
  assert.equal(f.controller.failures, 0);
});
check('one parried slash never ends the normal six-slash native sequence', () => {
  const f = fixture(); const q = spring(f);
  f.controller.observe('arsenal-projectile-parried', { castId: q.castId, attack: 'Slaughter' });
  f.controller.observe('parry-success', { phantom: true });
  assert.ok(f.controller.current); assert.equal(finishSpring(f, true).result, 'hit');
});
check('complete spring miss is correlated by authoritative cast state, not castless old logs', () => {
  const f = fixture(); spring(f);
  f.controller.observe('arsenal-ended', { attack: 'slaughter' }); f.tick(); assert.ok(f.controller.current);
  assert.equal(finishSpring(f).result, 'evaded'); assert.equal(f.controller.history.length, 1);
});
check('wrong result cast cannot complete or cancel the current slaughter', () => {
  const f = fixture(); spring(f);
  f.controller.observe('arsenal-ended', { castId: 'other', attack: 'slaughter' });
  f.controller.observe('arsenal-cancelled', { castId: 'other', attack: 'slaughter', reason: 'complete' });
  f.tick(); assert.ok(f.controller.current); assert.equal(f.controller.history.length, 0);
});
check('a cancel or missing authoritative state aborts without inventing a dodge', () => {
  for (const mode of ['cancel', 'unknown']) {
    const f = fixture(); const q = spring(f);
    f.states.set(q.castId, mode === 'cancel' ? { known: true, status: 'cancel', active: false, dangerous: false } : { known: false });
    f.tick(); assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
check('actual environment hit or setup Parry counters once; zero turret removal does not', () => {
  for (const kind of ['environment-energy-hit', 'turret-energy-hit', 'parry-success']) {
    const f = fixture(); start(f); f.controller.observe('turret-energy-hit', { removed: 0 }); assert.ok(f.controller.current);
    f.controller.observe(kind, { removed: .0003 }); f.controller.observe(kind, { removed: .0003 });
    assert.equal(f.controller.history.length, 1); assert.equal(f.controller.history[0].result, 'countered');
  }
});
check('phase, region and inspection cancellation never teach a crack', () => {
  for (const mode of ['phase', 'region', 'inactive']) {
    const f = fixture(); start(f); magnetize(f);
    if (mode === 'phase') f.phase = null;
    if (mode === 'region') f.region = 'west';
    if (mode === 'inactive') f.inactive = true;
    f.controller.observe('magnetic-demagnetized', { castId: f.controller.current.setupCastId, reason: 'timeout' });
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
check('real fatal final damage remains hit after synchronous caster cancellation', () => {
  const f = fixture(); const q = spring(f);
  f.controller.observe('player-hit', { castId: q.castId, amount: 90 }); f.inactive = true;
  f.controller.observe('arsenal-cancelled', { castId: q.castId, attack: 'slaughter', reason: 'complete' });
  f.tick(); assert.equal(f.controller.history.at(-1).result, 'hit');
});
check('world pause preserves a bait and expired native cooldown is rechecked on resume', () => {
  const f = fixture(); start(f); magnetize(f); blinkClear(f); finishSetup(f);
  f.paused = true; const at = f.controller.nextAt; f.native += 7000; f.tick(0, 0);
  assert.ok(f.controller.current); assert.equal(f.controller.nextAt, at);
  f.paused = false; f.tick(0, 0); assert.equal(f.controller.history.at(-1).reason, 'blink-window-expired');
});
check('timeout and destroy release only controller state, never cancel native dangerous crates', () => {
  for (const mode of ['timeout', 'destroy']) {
    const f = fixture(); const q = start(f); const state = f.states.get(q.setupCastId);
    if (mode === 'timeout') f.tick(T.sequenceTimeout); else { f.controller.destroy(); f.controller.destroy(); }
    assert.equal(f.controller.current, null); assert.equal(f.controller.failures, 0);
    assert.equal(f.states.get(q.setupCastId), state); assert.equal(state.active, true); assert.equal(state.dangerous, true);
    assert.equal(f.controller.history.length, 1);
  }
});
check('failure penalty follows 60-world-second decay and two cracks yield to other ploys', () => {
  const f = fixture(); start(f); f.controller.end('evaded', 'fixture');
  f.tick(T.halfLife); assert.equal(f.controller.failures, .5);
  start(f); f.controller.end('countered', 'fixture'); f.tick(T.intervals.II);
  assert.equal(f.controller.select(16), null); assert.equal(f.controller.blockedReason, 'two-consecutive-cracks');
  assert.equal(f.calls.length, 2);
});
check('rejected and untracked casts do not fabricate an active ploy or mutate adapter data', () => {
  for (const mode of ['rejected', 'untracked']) {
    const f = fixture(); f.tick(); f.world = f.controller.nextAt;
    const profile = JSON.stringify(f.profile), blink = JSON.stringify(f.blink);
    if (mode === 'rejected') f.accepted = false; else f.tracked = false;
    assert.equal(f.controller.select(16), mode === 'rejected' ? null : true);
    assert.equal(f.controller.current, null); assert.equal(f.events.length, 0);
    assert.equal(JSON.stringify(f.profile), profile); assert.equal(JSON.stringify(f.blink), blink);
    assert.equal(f.controller.blockedReason, mode === 'rejected' ? 'skill-unavailable' : 'untracked-setup-cast');
  }
});

check('same-cast magnetic clear then real EMP terminal counters once without claiming Blink use', () => {
  for (const reason of ['cancel', 'stunned']) {
    const f = fixture(), q = start(f), nextAt = f.controller.nextAt; magnetize(f);
    const blinkBefore = JSON.stringify(f.blink);
    f.controller.observe('magnetic-demagnetized', {castId: q.setupCastId, reason: 'cancel'});
    assert.equal(f.controller.current, q); assert.equal(q.pendingSetupCancel, true);
    assert.equal(f.controller.history.length, 0); assert.equal(f.controller.failures, 0);
    const terminal = {castId: q.setupCastId, reason, detail: 'console-emp'};
    f.controller.observe('magnetic-ended', terminal);
    f.controller.observe('environment-energy-hit', {source: 'console-emp'}); f.tick();
    assert.equal(f.controller.history.length, 1); assert.equal(f.controller.history[0].result, 'countered');
    assert.equal(f.controller.history[0].reason, 'console-emp'); assert.equal(f.controller.failures, 1);
    assert.equal(f.controller.consecutiveBreaks, 1); assert.equal(f.controller.nextAt, nextAt);
    assert.equal(JSON.stringify(f.blink), blinkBefore); assert.equal(q.blinkAt, null);
    assert.equal(f.events.filter(event => event.kind === 'assist-line').length, 0); assert.equal(f.calls.length, 1);
    assert.equal(Object.hasOwn(terminal, 'amount'), false); assert.equal(Object.hasOwn(terminal, 'removed'), false);
  }
});
check('magnetic EMP interrupt is a counter before magnetization and after a real Blink clear', () => {
  for (const stage of ['setup', 'waiting']) {
    const f = fixture(), q = start(f);
    if (stage === 'waiting') { magnetize(f); blinkClear(f); }
    f.controller.observe('magnetic-ended', {castId: q.setupCastId, reason: 'cancel', detail: 'console-emp'});
    assert.equal(f.controller.history.at(-1).result, 'countered', stage);
    assert.equal(f.controller.failures, 1, stage); assert.equal(f.calls.length, 1, stage);
    assert.equal(f.events.filter(event => event.kind === 'assist-line').length, stage === 'waiting' ? 1 : 0);
  }
});
check('foreign castless and preview magnetic EMP events cannot settle an owned setup', () => {
  const f = fixture(), q = start(f); magnetize(f);
  for (const fields of [{castId: 'foreign'}, {}, {castId: q.setupCastId, previewData: true}]) {
    f.controller.observe('magnetic-demagnetized', {...fields, reason: 'cancel'});
    f.controller.observe('magnetic-ended', {...fields, reason: 'cancel', detail: 'console-emp'});
  }
  f.controller.observe('environment-energy-hit', {source: 'console-emp', previewData: true});
  assert.equal(f.controller.current, q); assert.equal(q.magnetized, true); assert.equal(q.pendingSetupCancel, undefined);
  assert.equal(f.controller.history.length, 0); assert.equal(f.controller.failures, 0);
  assert.equal(f.events.filter(event => event.kind === 'assist-line').length, 0);
});
check('clear cancellation without a terminal aborts on next tick and cannot be revived by a late EMP', () => {
  const f = fixture(), q = start(f), nextAt = f.controller.nextAt; magnetize(f);
  f.controller.observe('magnetic-demagnetized', {castId: q.setupCastId, reason: 'cancel'});
  assert.equal(f.controller.current, q); f.tick();
  assert.equal(f.controller.current, null); assert.equal(f.controller.history.at(-1).result, 'aborted');
  assert.equal(f.controller.failures, 0); assert.equal(f.controller.consecutiveBreaks, 0);
  f.controller.observe('magnetic-ended', {castId: q.setupCastId, reason: 'cancel', detail: 'console-emp'});
  assert.equal(f.controller.history.length, 1); assert.equal(f.controller.nextAt, nextAt);
  assert.equal(f.events.filter(event => event.kind === 'assist-line').length, 0);
});
check('pending clear cannot borrow a foreign missing or preview EMP terminal', () => {
  for (const mode of ['foreign', 'missing', 'preview']) {
    const f = fixture(), q = start(f); magnetize(f);
    f.controller.observe('magnetic-demagnetized', {castId: q.setupCastId, reason: 'cancel'});
    const fields = mode === 'foreign' ? {castId: 'foreign'} : mode === 'missing' ? {} : {castId: q.setupCastId, previewData: true};
    f.controller.observe('magnetic-ended', {...fields, reason: 'cancel', detail: 'console-emp'});
    assert.equal(f.controller.current, q, mode); f.tick();
    assert.equal(f.controller.history.at(-1).result, 'aborted', mode); assert.equal(f.controller.failures, 0, mode);
  }
});
check('non-EMP or normal-complete magnetic terminal after a clear remains an abort', () => {
  for (const terminal of [
    {reason: 'cancel', detail: 'environment hit'}, {reason: 'stunned', detail: 'phase-changed'},
    {reason: 'cancel'}, {reason: 'complete', detail: 'console-emp'}
  ]) {
    const f = fixture(), q = start(f); magnetize(f);
    f.controller.observe('magnetic-demagnetized', {castId: q.setupCastId, reason: 'cancel'});
    f.controller.observe('magnetic-ended', {castId: q.setupCastId, ...terminal});
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
    assert.equal(f.events.filter(event => event.kind === 'assist-line').length, 0);
  }
});
check('owned phantom EMP cancellation counters once and keeps the native danger ledger untouched', () => {
  const f = fixture(), q = spring(f), state = f.states.get(q.castId);
  f.controller.observe('arsenal-cancelled', {attack: 'slaughter', castId: q.castId, reason: 'console-emp'});
  f.controller.observe('environment-energy-hit', {source: 'console-emp'}); f.tick();
  assert.equal(f.controller.history.length, 1); assert.equal(f.controller.history[0].result, 'countered');
  assert.equal(f.controller.failures, 1); assert.equal(f.controller.consecutiveBreaks, 1);
  assert.equal(f.states.get(q.castId), state); assert.equal(state.active, true); assert.equal(state.dangerous, true);
});
check('foreign castless preview and other-attack phantom EMP events are not cast ownership evidence', () => {
  const f = fixture(), q = spring(f);
  for (const event of [
    {attack: 'slaughter', castId: 'foreign', reason: 'console-emp'},
    {attack: 'slaughter', reason: 'console-emp'},
    {attack: 'slaughter', castId: q.castId, reason: 'console-emp', previewData: true},
    {attack: 'rockets', castId: q.castId, reason: 'console-emp'}
  ]) f.controller.observe('arsenal-cancelled', event);
  f.tick(); assert.equal(f.controller.current, q); assert.equal(f.controller.history.length, 0);
  assert.equal(f.controller.failures, 0);
});
check('castless old phantom cancellation counts EMP only through a known exact accepted-cast ledger', () => {
  const f = fixture(), q = spring(f);
  f.controller.observe('arsenal-cancelled', {attack: 'slaughter', reason: 'console-emp'});
  assert.equal(f.controller.current, q); assert.equal(f.controller.history.length, 0);
  const terminal = {known: true, status: 'cancel', active: false, dangerous: true, castId: q.castId, reason: 'console-emp'};
  f.states.set(q.castId, terminal); f.tick();
  assert.equal(f.controller.history.at(-1).result, 'countered'); assert.equal(f.controller.failures, 1);
  assert.equal(f.states.get(q.castId), terminal); assert.equal(terminal.dangerous, true);
});
check('unknown wrong-ID or unspecified-reason cancel ledgers cannot fabricate a phantom EMP counter', () => {
  for (const fields of [{known: false}, {castId: 'foreign'}, {castId: null}, {reason: null}, {reason: 'environment hit'}]) {
    const f = fixture(), q = spring(f);
    f.states.set(q.castId, {known: true, status: 'cancel', active: false, dangerous: false,
      castId: q.castId, reason: 'console-emp', ...fields}); f.tick();
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
    assert.equal(f.controller.consecutiveBreaks, 0);
  }
});
check('actual positive phantom damage wins over direct EMP, ledger EMP and the immediate environment log', () => {
  for (const mode of ['direct', 'ledger', 'ledger-environment']) {
    const f = fixture(), q = spring(f);
    f.controller.observe('player-hit', {castId: q.castId, amount: 90});
    if (mode === 'direct') f.controller.observe('arsenal-cancelled', {attack: 'slaughter', castId: q.castId, reason: 'console-emp'});
    else {
      f.controller.observe('arsenal-cancelled', {attack: 'slaughter', reason: 'console-emp'});
      f.states.set(q.castId, {known: true, status: 'cancel', active: false, dangerous: false, castId: q.castId, reason: 'console-emp'});
    }
    if (mode !== 'ledger') f.controller.observe('environment-energy-hit', {source: 'console-emp'});
    f.tick(); assert.equal(f.controller.history.length, 1, mode); assert.equal(f.controller.history[0].result, 'hit', mode);
    assert.equal(f.controller.failures, 0, mode); assert.equal(f.controller.consecutiveBreaks, 0, mode);
  }
});
check('zero foreign and preview phantom damage cannot defeat a real owned EMP cancellation', () => {
  const f = fixture(), q = spring(f);
  for (const event of [{castId: q.castId, amount: 0}, {castId: q.castId, amount: NaN},
    {castId: q.castId, amount: Infinity}, {castId: 'foreign', amount: 90},
    {castId: q.castId, amount: 90, previewData: true}]) f.controller.observe('player-hit', event);
  assert.equal(q.hit, false);
  f.controller.observe('arsenal-cancelled', {attack: 'slaughter', castId: q.castId, reason: 'console-emp'});
  assert.equal(f.controller.history.at(-1).result, 'countered'); assert.equal(f.controller.failures, 1);
});
check('ordinary phantom cancellation remains aborted with no learned EMP break', () => {
  for (const reason of ['environment hit', 'region-changed', 'phase-changed']) {
    const f = fixture(), q = spring(f);
    f.controller.observe('arsenal-cancelled', {attack: 'slaughter', castId: q.castId, reason});
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
    assert.equal(f.controller.consecutiveBreaks, 0);
  }
});
check('pending generic clear with no owned terminal remains an abort despite unrelated result logs', () => {
  for (const event of [
    {kind: 'environment-energy-hit', data: {source: 'console-emp'}},
    {kind: 'turret-energy-hit', data: {removed: .0003}},
    {kind: 'parry-success', data: {}}
  ]) {
    const f = fixture(), q = start(f); magnetize(f);
    f.controller.observe('magnetic-demagnetized', {castId: q.setupCastId, reason: 'cancel'});
    f.controller.observe(event.kind, event.data); assert.equal(f.controller.current, q);
    assert.equal(f.controller.history.length, 0); f.tick();
    assert.equal(f.controller.history.at(-1).result, 'aborted'); assert.equal(f.controller.failures, 0);
  }
});
console.log(`${passed} passed, ${failed} failed; pure fixtures only, native integration and actual input acceptance remain required.`);
if (failed) process.exitCode = 1;
