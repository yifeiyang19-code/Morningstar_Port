import assert from 'node:assert/strict';
import FullPortLearning from '../src/Systems/full-port/FullPortLearning.js';

let count = 0;
function check(name, test) { test(); count++; console.log(`PASS ${name}`); }
function fixture() {
  const logs = [], scene = { player: { body: { center: { x: 100, y: 100 } } }, jumpCount: 0,
    playerController: { directionalDash: { isDashing: false }, blinkAbility: { isBlinking: false } } };
  const e = { scene, clock: 0, log: (kind, data) => logs.push({ kind, ...data }) };
  const learning = new FullPortLearning(e);
  const tick = (x = scene.player.body.center.x, y = scene.player.body.center.y, ms = 16) => {
    e.clock += ms; Object.assign(scene.player.body.center, { x, y }); learning.tick();
  };
  return { e, scene, learning, logs, tick };
}
function sample(f, action = 'jump2', dx = 30, dy = -100) {
  const l = f.learning;
  l.recordAction('hurt', { x: 100, y: 100 });
  l.recordAction('dash-left', { x: 100, y: 100 });
  l.recordAction(action, { x: 100, y: 100 });
  l.finish({ x: 100 + dx, y: 100 + dy });
}
function context(f) { f.learning.recordAction('hurt'); f.learning.recordAction('dash-left'); }
check('no data produces no prediction', () => assert.equal(fixture().learning.predict(), null));
check('repeated completed actions predict actual conditional displacement', () => {
  const f = fixture(); sample(f); sample(f, 'jump2', 50, -120); context(f);
  const p = f.learning.predict();
  assert.equal(p.action, 'jump2'); assert.equal(p.samples, 2); assert.equal(p.confidence, 1);
  assert.equal(p.dx, 40); assert.equal(p.dy, -110);
});
check('mixed outcomes retain uncertainty and incomplete target adds no sample', () => {
  const f = fixture(); sample(f); sample(f, 'blink', 300, 0); context(f);
  assert.equal(f.learning.predict().confidence, 0.5);
  assert.equal(f.learning.predict().samples, 2);
  f.learning.recordAction('jump2');
  assert.equal(f.learning.patterns.get('hurt|dash-left').get('jump2').count, 1);
});
check('old evidence decays at 60 second half life without confidence fabrication', () => {
  const f = fixture(); sample(f); sample(f); context(f);
  f.e.clock = 60000; f.learning.advance();
  const row = f.learning.patterns.get('hurt|dash-left').get('jump2');
  assert.equal(row.weight, 1); assert.equal(row.sumX / row.weight, 30);
  assert.equal(f.learning.predict(), null, 'stale action context is not a fresh opportunity');
  context(f); assert.equal(f.learning.predict().confidence, 1);
});
check('held movement and flight only emit state transitions', () => {
  const f = fixture(); f.tick(); for (let x = 105; x <= 200; x += 5) f.tick(x);
  assert.equal(f.learning.events, 1);
  f.scene.jumpCount = 1; f.tick(205, 95); f.tick(210, 85); f.tick(215, 70);
  f.scene.jumpCount = 2; f.tick(220, 50); f.tick(225, 20);
  assert.deepEqual(f.logs.filter(v => v.kind === 'learning-evidence').map(v => v.action), ['move-right', 'jump1', 'jump2']);
});
check('144 Hz render frames between 60 Hz physics steps preserve one full movement episode', () => {
  const f = fixture();
  f.learning.recordAction('hurt'); f.learning.recordAction('jump1');
  f.tick(); f.scene.player.body.velocity = { x: 380, y: 0 };
  for (let i = 1; i <= 60; i++) {
    f.tick(100 + i * 6, 100, 7);
    f.tick(100 + i * 6, 100, 7);
    if (i % 3 === 0) f.tick(100 + i * 6, 100, 7);
  }
  assert.equal(f.learning.events, 3, 'two context events plus exactly one move');
  assert.equal(f.learning.pending.kind, 'move-right');
  f.scene.player.body.velocity.x = 0;
  for (let i = 0; i < 10; i++) f.tick(460, 100, 7);
  assert.ok(f.learning.pending, 'short stationary gap does not end an episode');
  for (let i = 0; i < 10; i++) f.tick(460, 100, 7);
  assert.equal(f.learning.pending, null);
  const learned = f.learning.patterns.get('hurt|jump1').get('move-right');
  assert.equal(learned.count, 1);
  assert.ok(Math.abs(learned.sumX / learned.weight - 360) < 0.001, 'full traveled distance, not one physics step');
  assert.equal(f.learning.events, 3);
});
check('routes count crossings rather than stationary frames', () => {
  const f = fixture(); f.tick(300); f.tick(330); for (let i = 0; i < 60; i++) f.tick(330);
  assert.equal(f.learning.routeCandidates()[0].visits, 1);
  f.tick(300); f.tick(330);
  assert.equal(f.learning.routeCandidates().find(v => v.key === '1:0').visits, 2);
});
check('inspection, lift and unexplained teleports never teach routes or actions', () => {
  const f = fixture(); f.tick(); f.tick(10000); assert.equal(f.learning.events, 0);
  f.scene.inspection = true; f.tick(10300); f.scene.inspection = false; f.tick(10400);
  f.scene.playerLiftInvulnerable = true; f.tick(10400, 600); f.scene.playerLiftInvulnerable = false; f.tick(10400, 620);
  assert.deepEqual(f.learning.routeCandidates(), []); assert.equal(f.learning.events, 0);
});
check('dash direction uses actual motion and blink does not invent traversed cells', () => {
  const f = fixture(); f.tick(500); f.scene.playerController.directionalDash.isDashing = true; f.tick(450);
  f.tick(400); f.scene.playerController.directionalDash.isDashing = false; f.tick(350);
  assert.equal(f.learning.history[0].kind, 'dash-left');
  f.scene.playerController.blinkAbility.isBlinking = true; f.tick(4000);
  f.scene.playerController.blinkAbility.isBlinking = false; f.tick(4000);
  assert.equal(f.learning.history.at(-1).kind, 'blink'); assert.deepEqual(f.learning.routeCandidates(), []);
});
check('real hit episodes share memory while DOT ticks do not multiply action patterns', () => {
  const f = fixture(); f.learning.receivedHit('missile'); f.learning.receivedHit('field', { dot: true });
  f.learning.recordWeaponHit('cargo', { amount: 10 });
  assert.equal(f.learning.events, 1); assert.equal(f.learning.memory.score('weapon:cargo'), 1);
});
check('memory maps remain bounded and obsolete evidence is evicted', () => {
  const f = fixture();
  for (let i = 0; i < 1000; i++) f.learning.recordWeaponHit(`source-${i}`);
  f.learning.advance(); assert.ok(f.learning.memory.entries.size <= 256);
  f.e.clock += 60000 * 20; f.learning.advance(); assert.equal(f.learning.memory.entries.size, 0);
});
check('walls and offscreen movement hide new evidence but retain learned samples and actual weapon hits', () => {
  const f = fixture(); sample(f); context(f);
  f.scene.boss = { body: { center: { x: 0, y: 100 } } };
  f.scene.arena = { allRects: [[50, 0, 20, 500]] };
  const before = f.learning.events;
  f.tick(100); f.tick(200); f.tick(330);
  assert.equal(f.learning.events, before); assert.equal(f.learning.pending, null);
  assert.deepEqual(f.learning.history, []); assert.deepEqual(f.learning.routeCandidates(), []);
  assert.equal(f.learning.patterns.get('hurt|dash-left').get('jump2').count, 1);
  assert.equal(f.learning.receivedHit('hidden'), false);
  f.learning.recordWeaponHit('cargo'); assert.equal(f.learning.memory.score('weapon:cargo'), 1);
  f.scene.arena.allRects = []; f.scene.canBossAttack = () => false;
  f.tick(400); f.tick(500); assert.equal(f.learning.events, before);
  f.scene.canBossAttack = () => true; f.tick(510); f.tick(520);
  assert.equal(f.learning.events, before + 1);
});
console.log(`PASS FullPortLearning ${count} scenarios`);
check('anchor guard break records failed parry once as explicit evidence, including lethal hit',()=>{
 const f=fixture();f.e.result='defeat';
 assert(f.learning.failedParry('anchorSweep',{castId:'anchor-1',reason:'guard-break'}));
 assert.equal(f.learning.memory.entries.get('parry-failure:anchorSweep').count,1);
 assert.equal(f.logs.filter(x=>x.kind==='learning-parry-failure').length,1);
 f.scene.inspection=true;assert.equal(f.learning.failedParry('anchorSweep'),false);
 assert.equal(f.learning.memory.entries.get('parry-failure:anchorSweep').count,1);
});
