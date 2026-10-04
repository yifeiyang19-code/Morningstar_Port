import assert from 'node:assert/strict';
import InputBuffer from '../src/Systems/InputBuffer.js';
import PlayerAnimationStateMachine from '../src/Systems/PlayerAnimationStateMachine.js';
import DirectionalDash from '../src/PlayerAbilities/DirectionalDash.js';
import BlinkAbility from '../src/PlayerAbilities/BlinkAbility.js';
import PlayerController from '../src/Controllers/PlayerController.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';

let passed = 0;
const check = (name, run) => { run(); console.log(`PASS ${name}`); passed++; };
globalThis.Phaser = {Math: {
  Clamp: (n, min, max) => Math.max(min, Math.min(max, n)),
  Linear: (a, b, t) => a + (b - a) * t,
  Distance: {Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1)}
}};

function fixture() {
  const timers = [], tweens = [];
  const scene = {
    clocks: {uiNow: 10000, worldNow: 1000},
    time: {now: 99999, delayedCall(ms, fn) {timers.push({ms, fn});}},
    registry: {get() {return {};}}, anims: {exists() {return false;}},
    tweens: {killTweensOf() {}, add(tween) {tweens.push(tween);}},
    map: {widthInPixels: 32768, heightInPixels: 8192},
    input: {activePointer: {positionToCamera() {return {x: 700, y: 700};}}},
    cameras: {main: {}}, playerInvulnerableUntil: 0
  };
  const player = {
    x: 500, y: 500, active: true,
    body: {allowGravity: true, reset(x, y) {player.x = x; player.y = y;}},
    setVelocity() {return this;}, setPosition(x, y) {this.x = x; this.y = y; return this;}
  };
  return {scene, player, timers, tweens};
}

check('input expires after 130 real ms even with only 26 world ms', () => {
  const {scene} = fixture(), buffer = new InputBuffer(scene);
  buffer.push('jump');
  scene.clocks.uiNow += 129; scene.clocks.worldNow += 25.8;
  assert.equal(buffer.has('jump'), true);
  scene.clocks.uiNow += 1; scene.clocks.worldNow += .2;
  assert.equal(buffer.consume('jump'), null);
});
check('a long physical pause cannot become a double tap in slow motion', () => {
  const {scene, player} = fixture(), dash = new DirectionalDash(scene, player, config, () => {});
  let attempts = 0; dash.tryDash = () => {attempts++;};
  scene.inputState = {dashTap: {A: true}};
  dash.checkDoubleTap({isDown: true}, 'A', -1, 0, 'horizontal');
  scene.clocks.uiNow += 1000; scene.clocks.worldNow += 200;
  dash.checkDoubleTap({isDown: true}, 'A', -1, 0, 'horizontal');
  assert.equal(attempts, 0);
  scene.clocks.uiNow += 180; scene.clocks.worldNow += 36;
  dash.checkDoubleTap({isDown: true}, 'A', -1, 0, 'horizontal');
  assert.equal(attempts, 1);
});
check('all confirmed Dash cooldowns unlock at800 world ms,with unchanged duration', () => {
  assert.deepEqual([config.dashCooldownHorizontal, config.dashCooldownUp, config.dashCooldownDown], [800, 800, 800]);
  for (const [type, dx, dy] of [['horizontal', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
    const {scene, player, tweens} = fixture(), dash = new DirectionalDash(scene, player, config, () => {});
    dash.findSafeDashTarget = () => ({x: 820, y: 500});
    dash.lastDash[type] = 1000;
    scene.clocks.uiNow += 4000; scene.clocks.worldNow += 799;
    assert.equal(dash.tryDash(dx, dy, type), false, `${type} is not ready at799 world ms`);
    scene.clocks.worldNow += 1;
    assert.equal(dash.tryDash(dx, dy, type), true, `${type} is ready at800 world ms`);
    assert.equal(dash.lastDash[type], 1800);
    assert.equal(tweens[0].duration, Math.max(45, Math.round(config.dashDuration * (1 - config.dashImmediateRatio))));
    tweens[0].onComplete(); assert.equal(dash.isDashing, false);
  }
});
check('dash gravity lock and afterimage cadence use the same world clock', () => {
  const {scene, player, tweens} = fixture(), dash = new DirectionalDash(scene, player, config, () => {});
  dash.findSafeDashTarget = () => ({x: 820, y: 500});
  scene.gravityMovementLockUntil = 1100;
  assert.equal(dash.tryDash(1, 0, 'horizontal'), false);
  scene.clocks.worldNow = 1100;
  let sampledTime; scene.playerGhostTrail = {update(time) {sampledTime = time;}};
  assert.equal(dash.tryDash(1, 0, 'horizontal'), true);
  tweens[0].onUpdate(); assert.equal(sampledTime, 1100);
});
check('Blink keeps its 6500 world ms cooldown and 220 world ms immunity', () => {
  const {scene, player, timers} = fixture(), blink = new BlinkAbility(scene, player, config, () => {});
  blink.findSafeBlinkPoint = (x, y) => ({x, y});
  blink.lastBlinkTime = 1000;
  scene.clocks.uiNow += 32000; scene.clocks.worldNow = 7499;
  assert.equal(blink.tryBlink(), false);
  scene.clocks.worldNow = 7500;
  assert.equal(blink.tryBlink(), true);
  assert.equal(blink.lastBlinkTime, 7500);
  assert.equal(scene.playerInvulnerableUntil, 7720);
  // This Timer is scaled by the scene's central runtime, not by the ability.
  assert.equal(timers[0].ms, 120);
  timers[0].fn(); assert.equal(blink.isBlinking, false);
});
check('action locks last world time; pending input still expires in real time', () => {
  const {scene, player} = fixture(), fsm = new PlayerAnimationStateMachine(scene, player);
  fsm.requestAction('hurt', {lockMs: 180}); fsm.bufferAction('jump');
  scene.clocks.uiNow += 899; scene.clocks.worldNow += 179.8;
  assert.equal(fsm.isActionLocked(), true);
  scene.clocks.uiNow += 1; scene.clocks.worldNow = 1180;
  assert.equal(fsm.isActionLocked(), false);
  assert.equal(fsm.consumeBufferedAction('jump'), null);
});
check('controller world dispatch does not leak a real timestamp into movement', () => {
  const {scene, player} = fixture(), controller = new PlayerController(scene), seen = [];
  controller.player = player;
  controller.sampleInput = () => {};
  controller.updateRootScars = () => {};
  controller.directionalDash = {isDashing: false, update() {}};
  controller.movement = {refreshJumpBurst() {}, update(time, delta) {seen.push(['movement', time, delta]);}};
  controller.ghostTrail = {update(time) {seen.push(['ghost', time]);}};
  controller.update(scene.time.now, 3.334);
  assert.deepEqual(seen, [['ghost', 1000], ['movement', 1000, 3.334]]);
});
check('legacy iframe compatibility uses world time after 20% slow motion', () => {
  const {scene} = fixture(), controller = new PlayerController(scene);
  scene.playerInvulnerableUntil = 1220; scene.playerIframeStartedAt = 1000;
  scene.clocks.uiNow += 1000; scene.clocks.worldNow = 1200;
  assert.equal(controller.damagePlayer(100), false);
});
check('unchanged legacy scenes retain their normal scene clock', () => {
  const {scene, player} = fixture(); delete scene.clocks;
  scene.time.now = 50;
  const fsm = new PlayerAnimationStateMachine(scene, player);
  const buffer = new InputBuffer(scene);
  fsm.requestAction('hurt', {lockMs: 180}); buffer.push('jump');
  scene.time.now = 180; assert.equal(buffer.consume('jump'), null);
  assert.equal(fsm.isActionLocked(), true);
  scene.time.now = 230; assert.equal(fsm.isActionLocked(), false);
});

console.log(`PASS player clocks: ${passed} scenarios`);
