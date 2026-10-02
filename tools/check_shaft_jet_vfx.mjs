import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import ShaftJetPresentation, { shaftJetGeometry } from '../src/Systems/vfx/ShaftJetPresentation.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

const ID = 'common.steam', SCALE = 25 / 12;
const ids = ['steam-front', 'steam-body', 'steam-base', 'steam-core', 'steam-smoke', 'steam-warning'];
const sizes = [[96, 96, 8, 48, 12], [96, 96, 8, 48, 48], [96, 96, 8, 48, 84],
  [96, 96, 8, 48, 48], [48, 48, 6, 24, 24], [24, 96, 4, 12, 48]];
const synthetic = {
  schemaVersion: 1, packageId: ID, kind: 'common',
  sheets: ids.map((id, i) => ({ id, file: id + '.png', frameWidth: sizes[i][0], frameHeight: sizes[i][1],
    columns: sizes[i][2], rows: 1, frameCount: sizes[i][2], margin: 0, spacing: 0,
    pivot: { x: sizes[i][3], y: sizes[i][4] }, scale: { numerator: 25, denominator: 12 },
    blendMode: id === 'steam-core' ? 'add' : 'normal', mirrorX: false })),
  animations: ids.map((id, i) => ({ id, sheet: id, frames: Array.from({ length: sizes[i][2] }, (_, frame) => frame),
    durationsMs: Array(sizes[i][2]).fill(65), loop: true, holdLast: false })),
  frameData: Object.fromEntries(ids.map((id, i) => [id, Array.from({ length: sizes[i][2] }, (_, frame) => ({
    frame, bounds: { x: 0, y: 0, width: sizes[i][0], height: sizes[i][1] }, sockets: {}, contacts: []
  }))])), audio: [], sources: []
};
const file = new URL('../assets/vfx/common/steam/manifest.json', import.meta.url);
const manifest = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : synthetic;
validatePackage(manifest);
globalThis.Phaser = { BlendModes: { ADD: 'add', MULTIPLY: 'multiply' } };
let passed = 0;
const failures = [];
const near = (actual, expected, label = '') => assert(Math.abs(actual - expected) < 1e-7, `${label}: ${actual} != ${expected}`);

function fixture(options = {}) {
  const log = { sprites: [], forbidden: [], ignored: [] }, events = new EventEmitter();
  const forbid = name => () => { log.forbidden.push(name); throw new Error('Forbidden: ' + name); };
  const unchangedPhysics = Object.freeze({ floorBodies: 11, collisionEnabled: true, playerCanCrossFloor: false, liftCanCrossFloor: false });
  const scene = {
    encounter: { clock: 1000 }, overviewOpen: false, exporting: false, inspection: false,
    events, sys: { isPaused: () => false }, cameras: { main: { worldView: null } },
    cache: { json: { get: key => key === packageKey(ID) ? structuredClone(manifest) : null } },
    uiCamera: { ignore: sprite => log.ignored.push(sprite) },
    add: {
      sprite(x, y, key, frame) {
        const sprite = { x, y, key, frame, active: true, visible: true, alpha: 1, scaleX: 1, scaleY: 1,
          originX: .5, originY: .5, depth: 0, crop: null, blend: 'normal', destroyCalls: 0,
          setScale(a, b = a) { near(a, SCALE, 'native scale X'); near(b, SCALE, 'native scale Y'); this.scaleX = a; this.scaleY = b; return this; },
          setPosition(x, y) { assert(Number.isFinite(x) && Number.isFinite(y)); this.x = x; this.y = y; return this; },
          setOrigin(x, y) { this.originX = x; this.originY = y; return this; },
          setFrame(frame) { assert(Number.isInteger(frame)); this.frame = frame; return this; },
          setDepth(depth) { this.depth = depth; return this; },
          setVisible(visible) { this.visible = visible; return this; },
          setAlpha(alpha) { assert(Number.isFinite(alpha) && alpha >= 0 && alpha <= 1); this.alpha = alpha; return this; },
          setBlendMode(blend) { this.blend = blend; return this; },
          setCrop(x, y, width, height) { assert([x, y, width, height].every(Number.isFinite)); this.crop = { x, y, width, height }; return this; },
          setDisplaySize: forbid('sprite.setDisplaySize'), setSize: forbid('sprite.setSize'), play: forbid('sprite.play'),
          destroy() { assert(this.active, 'No duplicate sprite destroy'); this.active = false; this.destroyCalls++; }
        }; log.sprites.push(sprite); return sprite;
      },
      graphics: forbid('add.graphics'), particles: forbid('add.particles')
    },
    tweens: { add: forbid('tweens.add') }, time: { addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') },
    get physics() { forbid('scene.physics')(); }, get facilities() { forbid('scene.facilities')(); },
    get player() { forbid('scene.player')(); }, get floors() { forbid('scene.floors')(); }
  };
  const assets = new VfxAssetPackage(scene, ID), driver = new ShaftJetPresentation(scene, { assets, ...options });
  return {
    scene, assets, driver, events, log, unchangedPhysics,
    warning(patch = {}) {
      driver.play('shaft-jet.warning', { castId: 'jet-a', x: 5000, width: 200, top: 2500, bottom: 4000,
        at: 1000, warningMs: 800, ...patch });
    },
    jet(patch = {}) {
      driver.play('shaft-jet.state', { castId: 'jet-a', stage: 'rise', x: 5000, width: 200,
        top: 2500, bottom: 4000, frontY: 3250, warningAt: 1000, releasedAt: 1800, ...patch });
    },
    at(now) { scene.encounter.clock = now; events.emit('postupdate'); },
    sprites(id) { return driver.ownedSprites.filter(sprite => sprite.key === sheetKey(ID, id)); },
    cleanup() { driver.destroy(); }
  };
}
function check(name, fn) {
  let f;
  try { f = fixture(); fn(f); assert.deepEqual(f.log.forbidden, []); passed++; console.log('PASS: ' + name); }
  catch (error) { failures.push(name); console.error('FAIL: ' + name + '\n' + error.stack); }
  finally { f?.cleanup(); }
}
function snapshot(f) {
  return f.driver.ownedSprites.map(s => ({ key: s.key, x: s.x, y: s.y, frame: s.frame, visible: s.visible,
    alpha: s.alpha, crop: { ...s.crop }, scaleX: s.scaleX, scaleY: s.scaleY, depth: s.depth }));
}
function bounds(f, sprite) {
  const sheet = f.assets.sheets.get(sprite.key.slice((`vfx-package:${ID}:`).length));
  const { crop } = sprite;
  assert(crop.x >= -1e-7 && crop.y >= -1e-7 && crop.width > 0 && crop.height > 0);
  assert(crop.x + crop.width <= sheet.frameWidth + 1e-7 && crop.y + crop.height <= sheet.frameHeight + 1e-7);
  near(sprite.scaleX, SCALE); near(sprite.scaleY, SCALE);
  const left = sprite.x + (crop.x - sheet.pivot.x) * SCALE, top = sprite.y + (crop.y - sheet.pivot.y) * SCALE;
  return { left, top, right: left + crop.width * SCALE, bottom: top + crop.height * SCALE };
}
function coverage(f, id, g) {
  const sprites = f.sprites(id); assert(sprites.length > 0);
  const boxes = sprites.map(sprite => bounds(f, sprite));
  near(Math.min(...boxes.map(b => b.top)), g.frontY, 'column reaches only actual front');
  near(Math.max(...boxes.map(b => b.bottom)), g.bottom, 'column begins at core bottom');
  near(Math.min(...boxes.map(b => b.left)), g.left, 'actual width left');
  near(Math.max(...boxes.map(b => b.right)), g.right, 'actual width right');
  let area = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]; assert(b.left >= g.left - 1e-7 && b.right <= g.right + 1e-7 && b.top >= g.frontY - 1e-7 && b.bottom <= g.bottom + 1e-7);
    area += (b.right - b.left) * (b.bottom - b.top);
    for (let j = 0; j < i; j++) {
      const a = boxes[j], overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left), overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      assert(overlapX < 1e-7 || overlapY < 1e-7, 'Native repeated body tiles do not overlap');
    }
  }
  near(area, g.width * (g.bottom - g.frontY), 'No gap from bottom to actual front');
}

check('geometry is pure and missing fronts are explicit; invalid bounds cannot render', () => {
  const source = Object.freeze({ x: 100, width: 200, top: -500, bottom: 500, frontY: -1000 });
  assert.deepEqual(shaftJetGeometry(source), { x: 100, width: 200, left: 0, right: 200, top: -500, bottom: 500, frontY: -500 });
  assert.equal(source.frontY, -1000);
  assert.equal(shaftJetGeometry({ ...source, frontY: undefined }).frontY, null);
  for (const patch of [{ x: NaN }, { width: 0 }, { width: -1 }, { top: 500 }, { bottom: Infinity }]) assert.equal(shaftJetGeometry({ ...source, ...patch }), null);
});
check('warning uses two fixed native edge textures over the whole column and no replacement fill', f => {
  f.warning(); assert.equal(f.driver.records.size, 1); assert.equal(f.sprites('steam-body').length, 0);
  const warning = f.sprites('steam-warning'); assert.equal(warning.length, 16);
  const left = warning.filter(s => s.x === 4900), right = warning.filter(s => s.x === 5100);
  assert.equal(left.length, 8); assert.equal(right.length, 8);
  for (const sprite of warning) { const b = bounds(f, sprite); near(b.right - b.left, 50, 'edge width remains fixed'); }
  f.at(1799); assert(warning.every(s => s.frame === 3));
});
check('two heights and narrow/wide columns repeat and crop native 200-world segments without stretching', f => {
  for (const height of [750, 1500]) for (const width of [120, 200, 270]) {
    f.driver.clear(); f.jet({ top: 4000 - height, frontY: 4000 - height, width });
    const g = f.driver.records.get('jet-a').geometry;
    coverage(f, 'steam-body', g); coverage(f, 'steam-core', g);
    assert(f.driver.ownedSprites.every(s => s.scaleX === SCALE && s.scaleY === SCALE));
  }
});
check('only the authoritative front reveals steam, regardless of how much time has elapsed', f => {
  f.at(1800); f.jet({ frontY: 3950 });
  let g = f.driver.records.get('jet-a').geometry; coverage(f, 'steam-body', g);
  f.at(9000); coverage(f, 'steam-body', g);
  f.jet({ frontY: 2800 }); g = f.driver.records.get('jet-a').geometry; coverage(f, 'steam-body', g);
  assert(f.sprites('steam-front').every(s => bounds(f, s).top >= 2800 - 1e-7));
});
check('missing frontY retains available warnings and cannot manufacture an instant full column', f => {
  f.warning(); f.events.emit('shaft-jet-fired', { castId: 'jet-a', x: 5000, width: 200 }); f.at(20000);
  assert.equal(f.sprites('steam-body').length, 0); assert.equal(f.sprites('steam-core').length, 0);
  assert.equal(f.sprites('steam-front').length, 0); assert(f.sprites('steam-warning').length > 0);
});
check('arriving at the endpoint remains locked until the core ends the cast', f => {
  f.at(1800); f.jet({ stage: 'hold', frontY: 2500, holdAt: 1800, holdMs: 500 });
  const front = f.sprites('steam-front'); assert(front.length > 0); near(front[0].y, 2500);
  f.at(12000); assert.equal(f.driver.records.size, 1); near(f.sprites('steam-front')[0].y, 2500);
  coverage(f, 'steam-body', f.driver.records.get('jet-a').geometry);
});
check('body/core eight-frame animation is aligned and emitted without physics or floor changes', f => {
  f.at(1800); f.jet(); f.at(1940);
  const body = f.sprites('steam-body'), core = f.sprites('steam-core');
  assert(body.length > 0 && body.length === core.length);
  assert(body.every((sprite, i) => sprite.frame === core[i].frame));
  assert(core.every(sprite => sprite.blend === 'add')); assert(body.every(sprite => sprite.blend === 'normal'));
  assert.deepEqual(f.unchangedPhysics, { floorBodies: 11, collisionEnabled: true, playerCanCrossFloor: false, liftCanCrossFloor: false });
});
check('M overview and capture export freeze animation, fade and incoming state updates', f => {
  f.at(1800); f.jet(); f.at(1900);
  for (const flag of ['overviewOpen', 'exporting']) {
    f.scene[flag] = true; const frozen = snapshot(f);
    for (let i = 0; i < 10; i++) f.events.emit('postupdate');
    f.jet({ frontY: 2600 }); assert.deepEqual(snapshot(f), frozen);
    f.scene[flag] = false;
  }
  f.events.emit('shaft-jet-ended', { castId: 'jet-a', reason: 'complete' }); f.scene.overviewOpen = true;
  const fade = snapshot(f); for (let i = 0; i < 10; i++) f.events.emit('postupdate');
  assert.deepEqual(snapshot(f), fade);
});
check('complete dissipates for 750 battle milliseconds; warning disappears immediately', f => {
  f.at(1800); f.jet(); f.events.emit('shaft-jet-ended', { castId: 'jet-a', reason: 'complete' });
  assert.equal(f.sprites('steam-warning').length, 0); assert(f.sprites('steam-body').length > 0);
  f.at(2175); assert(f.sprites('steam-body').every(s => s.alpha === .5));
  f.at(2549); assert.equal(f.driver.records.size, 1);
  f.at(2550); assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
});
check('cancel and exit reasons immediately clean every sprite belonging to their cast', f => {
  for (const reason of ['cancel', 'interrupted', 'exit', 'offscreen']) {
    f.jet(); const owned = [...f.driver.ownedSprites];
    f.events.emit('shaft-jet-ended', { castId: 'jet-a', reason });
    assert.equal(f.driver.records.size, 0); assert(owned.every(s => !s.active && s.destroyCalls === 1));
  }
});
check('battle clock rollback clears old state instead of replaying an earlier cast', f => {
  f.at(1800); f.jet(); const old = [...f.driver.ownedSprites]; f.at(0);
  assert.equal(f.driver.records.size, 0); assert(old.every(s => !s.active));
  f.warning({ castId: 'jet-new', at: 0 }); assert.equal(f.driver.records.size, 1); assert(f.driver.records.has('jet-new'));
});
check('R scene shutdown removes exactly owned listeners and all objects; destroy is idempotent', f => {
  let foreignCalls = 0; const foreign = () => foreignCalls++; f.events.on('shaft-jet-fired', foreign);
  f.at(1800); f.jet(); const owned = [...f.driver.ownedSprites];
  f.events.emit('shutdown'); assert(f.driver.dead); assert.equal(f.driver.records.size, 0);
  assert(owned.every(s => !s.active && s.destroyCalls === 1));
  for (const [event] of [['shaft-jet-warning'], ['shaft-jet-ended'], ['postupdate'], ['shutdown']]) assert.equal(f.events.listenerCount(event), 0);
  assert.equal(f.events.listenerCount('shaft-jet-fired'), 1); f.events.emit('shaft-jet-fired', {}); assert.equal(foreignCalls, 1);
  f.driver.destroy(); assert(owned.every(s => s.destroyCalls === 1));
});
check('inspection and completed encounters remove normal effects while review fixture remains explicit', f => {
  f.jet(); f.scene.inspection = true; f.at(1100); assert.equal(f.driver.records.size, 0);
  f.jet(); assert.equal(f.driver.records.size, 0);
  f.warning({ review: true }); f.jet({ frontY: 3000 }); assert.equal(f.driver.records.size, 1);
  f.scene.encounter.result = 'victory'; f.at(1300); assert.equal(f.driver.records.size, 1);
  f.driver.clear(); f.driver.review = true; f.warning(); f.jet(); assert.equal(f.driver.records.size, 1);
});
check('visible native segments follow camera culling without altering the authoritative front', f => {
  f.scene.cameras.main.worldView = { x: 4500, y: 3000, width: 1000, height: 800 };
  f.jet({ top: -2000, frontY: -2000, bottom: 7000 });
  assert.equal(f.driver.records.get('jet-a').geometry.frontY, -2000);
  assert.equal(f.sprites('steam-front').length, 0); assert.equal(f.sprites('steam-base').length, 0);
  const body = f.sprites('steam-body'); assert(body.length > 0 && body.length <= 7);
  assert(body.every(s => bounds(f, s).bottom > 2800 && bounds(f, s).top < 4000));
});
check('total live objects stay at or below 180 across many very tall simultaneous casts', f => {
  for (let i = 0; i < 10; i++) f.jet({ castId: 'jet-' + i, x: 5000 + i * 200, width: 400, top: -10000, frontY: -10000, bottom: 10000 });
  assert(f.driver.ownedSprites.length > 0 && f.driver.ownedSprites.length <= 180);
  assert.equal(f.log.sprites.filter(s => s.active).length, f.driver.ownedSprites.length);
  f.driver.clear(); assert.equal(f.log.sprites.filter(s => s.active).length, 0);
});
check('malformed events and data do not allocate artwork or modify another cast', f => {
  for (const data of [{}, { castId: 'bad', x: NaN, width: 200, top: 0, bottom: 1000 }, { castId: 'bad', x: 0, width: 0, top: 0, bottom: 1000 }]) f.driver.play('shaft-jet.state', data);
  assert.equal(f.driver.records.size, 0);
  f.jet(); const before = snapshot(f); f.driver.play('shaft-jet.ended', { castId: 'other', reason: 'cancel' });
  assert.deepEqual(snapshot(f), before);
});

console.log(`\n${passed} PASS, ${failures.length} FAIL; material contract: ${existsSync(file) ? 'delivered package' : 'synthetic fixture awaiting PNG package'}`);
if (failures.length) process.exitCode = 1;
