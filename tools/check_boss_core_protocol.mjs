import assert from 'node:assert/strict';
import NativeCunningAdapter from '../src/Systems/boss-ai/NativeCunningAdapter.js';

// Protocol fixtures only. No actual boss-core cast, browser operation or live acceptance is claimed.
let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + '\n' + error.stack); }
}
function fixture({reply, profile, actionFields} = {}) {
  const calls = [], legacy = [], memoryReads = [];
  const e = {clock: 93000, nextAttack: 1200, stunUntil: 1000, result: null,
    energy: {phase: 'primary', canAttack: true, remaining: 0.5, max: 1},
    learning: {memory: {score(key) { memoryReads.push(key); return 999; }}}};
  const p = e.pressure = {
    action: null, nextScare: 42000, nextGravity: 24000, meleeSafeUntil: 0,
    start(kind) {legacy.push(kind); throw new Error('Core request may not fall through to legacy start.');},
    shaftJet: {action: null, readyAt: 78000, inRegion: () => true, start() {legacy.push('shaftJet'); throw new Error('Forbidden fallback.');}},
    magnetic: {action: null, readyAt: 82000}, arsenal: {action: null, ready: {slaughter: 81000}},
    skills: {fields: []}, barrier: {barrier: null}, airspace: {occupied: () => false}, overpressure: {occupied: () => false},
    rush: {get action() { return p.action; }}, busy: () => false, clearLine: () => true
  };
  const observed = profile ?? {destroyed: false, escape: {status: 'known', preferred: 'left', effectiveSamples: 4.5,
    directions: {left: {count: 30, effectiveSamples: 3.25, share: 0.7}, right: {count: 400, effectiveSamples: 1.25, share: 0.3}}}};
  const core = {
    observed, ownerToken: 'actual-core-instance',
    requestSkill(request) {
      assert.equal(this, core, 'requestSkill must remain bound to the installed core instance');
      calls.push(request);
      if (reply && !reply.accepted) return {...reply, requestId: request.requestId};
      const action = {id: request.skill + '-native-id', castId: request.skill + '-native-id', at: 92500,
        warningMs: request.skill === 'scare' ? 800 : request.skill === 'shaftJet' ? 1437 : request.skill === 'slaughter' ? 1600 : undefined, ...actionFields};
      if (request.skill === 'scare') p.action = {...action, kind: 'scare'};
      else if (request.skill === 'slaughter') p.arsenal.action = {...action, kind: 'slaughter'};
      else p[request.skill].action = {...action, kind: request.skill};
      return reply ?? {accepted: true, skill: request.skill, castId: action.id, worldMs: 93000,
        target: request.target ? {...request.target} : null, requestId: request.requestId};
    },
    playerProfile() {
      assert.equal(this, core, 'playerProfile must remain bound to the installed core instance');
      return observed;
    }
  };
  const scene = {encounter: e, bossCore: core, inspection: false, overviewOpen: false, exporting: false,
    player: {body: {center: {x: 1600, y: 6100}, bottom: 6272}},
    boss: {body: {center: {x: 1200, y: 6100}, bottom: 6272}},
    layout: {regions: [{id: 'west', bounds: [0, 0, 32768, 8192]}]},
    facilities: {beams: [], shots: [], turrets: []}};
  const adapter = new NativeCunningAdapter(scene);
  return {e, p, core, scene, adapter, calls, legacy, memoryReads, observed};
}
const feetTarget = f => ({x: f.adapter.geometry().playerX, y: f.adapter.geometry().playerY});

check('automatically reads the scene-owned core without creating another instance', () => {
  const f = fixture();
  assert.equal(f.adapter.core, f.scene.bossCore);
  f.adapter.cast('scare', feetTarget(f), 'ploy-1');
  assert.equal(f.calls.length, 1); assert.equal(f.legacy.length, 0);
});
check('encounter bossAPI is the fallback only when scene bossCore is absent', () => {
  const f = fixture(); delete f.scene.bossCore; f.e.bossAPI = f.core;
  const adapter = new NativeCunningAdapter(f.scene);
  assert.equal(adapter.core, f.core);
  assert.equal(adapter.cast('shaftJet', feetTarget(f), 'ploy-2').accepted, true);
});
check('an explicit core adapter takes priority over both installed aliases', () => {
  const f = fixture(), supplied = {requestSkill() {assert.equal(this, supplied); return {accepted: false, reason: 'fixture-core'};}};
  const adapter = new NativeCunningAdapter(f.scene, {coreAdapter: supplied});
  assert.equal(adapter.core, supplied);
  assert.equal(adapter.cast('scare', feetTarget(f), 'ploy-3').reason, 'fixture-core');
  assert.equal(f.calls.length, 0); assert.equal(f.legacy.length, 0);
});
check('requests carry a per-step sequence association and preserve method binding', () => {
  const f = fixture();
  const setup = f.adapter.cast('scare', feetTarget(f), 'ploy-4');
  const spring = f.adapter.cast('shaftJet', feetTarget(f), 'ploy-4');
  assert.equal(f.calls[0].requestId, 'ploy-4-scare');
  assert.equal(f.calls[1].requestId, 'ploy-4-shaftJet');
  assert.equal(setup.requestId, f.calls[0].requestId);
  assert.equal(spring.requestId, f.calls[1].requestId);
});
check('scare aims with world X and player feet Y rather than sprite or body centre', () => {
  const f = fixture(), target = feetTarget(f), frozen = Object.freeze({...target});
  f.adapter.cast('scare', frozen, 'ploy-5');
  assert.deepEqual(f.calls[0].target, {x: 1600, y: 6272});
  assert.notEqual(f.calls[0].target.y, f.scene.player.body.center.y);
  assert.deepEqual(frozen, target);
});
check('shaftJet aims with the same real feet coordinate and does not rewrite its columns', () => {
  const f = fixture(), target = feetTarget(f), before = JSON.stringify(target);
  f.p.shaftJet.columns = Object.freeze([{x: 50, width: 180}]);
  f.adapter.cast('shaftJet', target, 'ploy-6');
  assert.deepEqual(f.calls[0].target, {x: 1600, y: 6272});
  assert.equal(JSON.stringify(target), before);
  assert.equal(f.p.shaftJet.columns[0].x, 50);
});
check('magnetic and slaughter omit unsupported target keys even if the caller has a point', () => {
  const f = fixture();
  f.adapter.cast('magnetic', feetTarget(f), 'ploy-7');
  const slaughter = f.adapter.cast('slaughter', feetTarget(f), 'ploy-7');
  for (const request of f.calls) assert.equal(Object.hasOwn(request, 'target'), false);
  assert.equal(slaughter.warningMs, 1600);
  assert.equal(slaughter.actionAt, 92500);
  assert.equal(slaughter.lockedTarget, null);
});
check('core rejection preserves its reason and never bypasses guards through native start', () => {
  for (const reason of ['busy', 'rest', 'view-or-position', 'invalid-target', 'target-unsupported', 'skill-unavailable']) {
    const f = fixture({reply: {accepted: false, reason, remainingMs: 1500}});
    const response = f.adapter.cast('shaftJet', feetTarget(f), 'ploy-8');
    assert.equal(response.accepted, false); assert.equal(response.reason, reason);
    assert.equal(response.remainingMs, 1500); assert.equal(f.legacy.length, 0);
    assert.equal(f.p.shaftJet.action, null);
  }
});
check('known core direction scores use effective samples rather than raw counts or local memories', () => {
  const f = fixture(), before = JSON.stringify(f.observed);
  const actual = f.adapter.profile();
  assert.deepEqual(actual, {left: 3.25, right: 1.25, source: 'core-observed-threats'});
  assert.equal(JSON.stringify(f.observed), before);
  assert.equal(f.memoryReads.length, 0);
  actual.left = 99;
  assert.equal(f.observed.escape.directions.left.effectiveSamples, 3.25);
});
check('unknown core directions do not fall back to older high local memory scores', () => {
  const f = fixture({profile: {destroyed: false, escape: {status: 'unknown', preferred: null, directions: {}}}});
  assert.deepEqual(f.adapter.profile(), {left: 0, right: 0, source: 'core-unknown'});
  assert.equal(f.memoryReads.length, 0);
});
check('missing core profile data remains unknown without substituting local direction evidence', () => {
  const f = fixture();
  f.core.playerProfile = function () { assert.equal(this, f.core); return null; };
  assert.deepEqual(f.adapter.profile(), {left: 0, right: 0, source: 'core-unknown'});
  assert.equal(f.memoryReads.length, 0);
});
check('destroyed profiles cannot contribute stale directions or local substitute evidence', () => {
  const f = fixture(); f.observed.destroyed = true;
  assert.deepEqual(f.adapter.profile(), {left: 0, right: 0, source: 'core-unknown'});
  assert.equal(f.memoryReads.length, 0);
});
check('accepted warning and action start metadata are read from the actual core-created action', () => {
  const f = fixture();
  const response = f.adapter.cast('shaftJet', feetTarget(f), 'ploy-12');
  assert.equal(response.castId, 'shaftJet-native-id');
  assert.equal(response.actionAt, f.p.shaftJet.action.at);
  assert.equal(response.warningMs, f.p.shaftJet.action.warningMs);
  assert.notEqual(response.actionAt, f.e.clock);
  assert.equal(response.mode, 'core-guarded-request');
});
check('aim base metadata comes from the core response and is not claimed as a locked point', () => {
  const approvedBase = {x: 1500, y: 5248};
  const f = fixture({reply: {accepted: true, castId: 'core-accepted', target: approvedBase}});
  const response = f.adapter.cast('shaftJet', feetTarget(f), 'ploy-13');
  assert.deepEqual(response.aimBase, approvedBase);
  assert.notDeepEqual(response.aimBase, f.calls[0].target);
  assert.equal(response.lockedTarget, null);
});
check('scare reports its actual velocity-predicted lock separately from the requested feet base', () => {
  const f = fixture({actionFields: {targetX: 1960, targetY: 6144}});
  const response = f.adapter.cast('scare', feetTarget(f), 'ploy-14');
  assert.deepEqual(response.aimBase, {x: 1600, y: 6272});
  assert.deepEqual(response.lockedTarget, {x: 1960, y: 6144});
  assert.notDeepEqual(response.lockedTarget, response.aimBase);
  assert.equal(f.p.action.targetX, 1960); assert.equal(f.p.action.targetY, 6144);
});
check('shaftJet reports the real clipped column-group centre and floor origin rather than requested base', () => {
  const columns = [
    {id: 'jet-a', x: 90, bottomY: 7040, topY: 2944, width: 180},
    {id: 'jet-b', x: 465, bottomY: 7040, topY: 4992, width: 180},
    {id: 'jet-c', x: 840, bottomY: 7040, topY: 3968, width: 180}
  ];
  const f = fixture({actionFields: {columns}});
  const base = {x: 40, y: 6272}, before = JSON.stringify(columns);
  const response = f.adapter.cast('shaftJet', base, 'ploy-15');
  assert.deepEqual(response.aimBase, base);
  assert.deepEqual(response.lockedTarget, {x: 465, y: 7040});
  assert.notDeepEqual(response.lockedTarget, response.aimBase);
  assert.deepEqual(response.lockedColumns, columns);
  assert.notEqual(response.lockedColumns, columns);
  for (let i = 0; i < columns.length; i++) assert.notEqual(response.lockedColumns[i], columns[i]);
  response.lockedColumns[0].x = 9999;
  assert.equal(JSON.stringify(columns), before);
});
check('missing actual lock data does not pretend that an accepted aim base was locked', () => {
  for (const skill of ['scare', 'shaftJet']) {
    const f = fixture();
    const response = f.adapter.cast(skill, feetTarget(f), 'ploy-16');
    assert.deepEqual(response.aimBase, feetTarget(f));
    assert.equal(response.lockedTarget, null);
  }
});
check('nonfinite actual rush coordinates remain an unknown lock even with a valid accepted base', () => {
  for (const actionFields of [{targetX: NaN, targetY: 6272}, {targetX: 1600, targetY: Infinity}, {targetX: 1600}]) {
    const f = fixture({actionFields});
    const response = f.adapter.cast('scare', feetTarget(f), 'ploy-17');
    assert.deepEqual(response.aimBase, feetTarget(f));
    assert.equal(response.lockedTarget, null);
  }
});
check('missing native warning metadata remains unknown instead of fabricating a warning duration', () => {
  const f = fixture();
  const response = f.adapter.cast('magnetic', feetTarget(f), 'ploy-14');
  assert.equal(response.warningMs, null);
});
check('protocol adaptation does not change shared cooldown, rest, or player and boss positions', () => {
  const f = fixture(), before = JSON.stringify({nextAttack: f.e.nextAttack, stunUntil: f.e.stunUntil,
    nextScare: f.p.nextScare, jetReady: f.p.shaftJet.readyAt, magneticReady: f.p.magnetic.readyAt,
    slaughterReady: f.p.arsenal.ready.slaughter, player: f.scene.player, boss: f.scene.boss});
  f.adapter.cast('scare', feetTarget(f), 'ploy-15');
  assert.equal(JSON.stringify({nextAttack: f.e.nextAttack, stunUntil: f.e.stunUntil,
    nextScare: f.p.nextScare, jetReady: f.p.shaftJet.readyAt, magneticReady: f.p.magnetic.readyAt,
    slaughterReady: f.p.arsenal.ready.slaughter, player: f.scene.player, boss: f.scene.boss}), before);
});
console.log('Boss core protocol fixture checks: ' + passed + ' passed, ' + failed + ' failed; not actual-core live acceptance.');
if (failed) process.exitCode = 1;
