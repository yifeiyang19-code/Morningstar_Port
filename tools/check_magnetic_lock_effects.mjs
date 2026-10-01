import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import MagneticLockEffects, { lockRay, lockProgress } from '../src/Systems/vfx/MagneticLockEffects.js';
import { selectApprovedMagneticAssets } from '../src/Systems/vfx/MagneticEffects.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

const ID = 'skill.rail-tether', SCALE = 25 / 12;
const BODY = 'lock-line-body', FIELD = 'lock-line-field', PULSE = 'lock-line-pulse', FLASH = 'lock-line-flash';
const IDS = [BODY, FIELD, PULSE, FLASH], ROOT = 'assets/vfx/skills/rail-tether/';
const deliveredManifest = JSON.parse(readFileSync(new URL('../' + ROOT + 'manifest.json', import.meta.url)));
const deliveredIntegration = JSON.parse(readFileSync(new URL('../' + ROOT + 'integration.json', import.meta.url)));
const formalAvailable = IDS.every(id => deliveredManifest.sheets.some(s => s.id === id)) && !!deliveredIntegration.lockLine;
const clone = value => structuredClone(value);
const near = (actual, expected, label = '') => assert(Math.abs(actual - expected) < 1e-7, label + ': ' + actual + ' != ' + expected);
const baseContract = {
  status: 'user-approved', authorization: '已授权交给核心接入', assets: IDS,
  visualMotion: { whiteFlashMs: 50, pulseCountPerLine: 2 }
};
// The synthetic package tests the player independently while the approved asset commit is in transit.
const synthetic = {
  schemaVersion: 1, packageId: ID, kind: 'skill', status: 'user-approved',
  authorizedForCoreIntegration: true, authorization: '已授权交给核心接入',
  sheets: IDS.map((id, i) => ({ id, file: id + '.png', frameWidth: i === 2 ? 36 : 120, frameHeight: 36,
    columns: i === 0 || i === 1 ? 4 : 1, rows: i === 1 ? 2 : 1, frameCount: [4, 8, 1, 1][i],
    margin: 0, spacing: 0, scale: { numerator: 25, denominator: 12 },
    pivot: { x: i === 2 ? 18 : 60, y: 18 }, mirrorX: false, alphaMode: i === 1 || i === 2 ? 'blended' : 'binary',
    blendMode: 'normal', layerRole: 'warning', stretch: 'none', palette: null })),
  animations: IDS.map((id, i) => ({ id, sheet: id, frames: Array.from({ length: [4, 8, 1, 1][i] }, (_, n) => n),
    durationsMs: Array([4, 8, 1, 1][i]).fill([100, 80, 50, 50][i]), loop: i < 2, holdLast: i === 2, markers: [] })),
  frameData: Object.fromEntries(IDS.map((id, i) => [id, Array.from({ length: [4, 8, 1, 1][i] }, (_, frame) => ({
    frame, bounds: { x: 0, y: 0, width: i === 2 ? 36 : 120, height: 36 }, sockets: {}, contacts: []
  }))])),
  audio: [], sources: []
};
const manifest = formalAvailable ? {
  ...clone(deliveredManifest), sheets: deliveredManifest.sheets.filter(s => IDS.includes(s.id)),
  animations: deliveredManifest.animations.filter(a => IDS.includes(a.id)),
  frameData: Object.fromEntries(IDS.map(id => [id, deliveredManifest.frameData[id]])), audio: []
} : synthetic;
const contract = formalAvailable ? deliveredIntegration.lockLine : baseContract;
let passed = 0, pending = 0;
const failed = [];

function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function context(id = 'cast-a') { return { id, crates: new Map(), objects: [] }; }
function fixture() {
  const cache = new Map(), textures = new Set(), log = { sprites: [], loads: [], forbidden: [], ignored: [] };
  const forbid = name => (...args) => { log.forbidden.push({ name, args }); throw Error('Forbidden operation: ' + name); };
  const sheets = new Map(manifest.sheets.map(s => [sheetKey(ID, s.id), s]));
  const scene = {
    encounter: { clock: 1000 }, player: { body: { center: { x: -99999, y: 88888 } } },
    cache: { json: { exists: key => cache.has(key), add: (key, value) => cache.set(key, value), get: key => cache.get(key) },
      audio: { exists: () => false } },
    textures: { exists: key => textures.has(key) },
    load: { spritesheet(key, path, config) { log.loads.push({ key, path, config }); textures.add(key); },
      audio: forbid('load.audio'), json: forbid('load.json'), once: forbid('load.once') },
    uiCamera: { ignore: sprite => log.ignored.push(sprite) },
    add: {
      sprite(x, y, key, frame) {
        const sprite = { x, y, key, frame, active: true, visible: true, alpha: 1, depth: 0, rotation: 0,
          originX: .5, originY: .5, scaleX: 1, scaleY: 1, crop: null, destroyCalls: 0, textureChanges: [],
          setScale(a, b = a) { this.scaleX = a; this.scaleY = b; return this; },
          setOrigin(a, b = a) { this.originX = a; this.originY = b; return this; },
          setPosition(a, b) { this.x = a; this.y = b; return this; },
          setDepth(a) { this.depth = a; return this; },
          setFrame(a) { this.frame = a; return this; },
          setVisible(a) { this.visible = a; return this; },
          setAlpha(a) { assert(Number.isFinite(a) && a >= 0 && a <= 1); this.alpha = a; return this; },
          setRotation(a) { assert(Number.isFinite(a)); this.rotation = a; return this; },
          setTexture(a, b = 0) { assert(sheets.has(a), 'Only the approved sheet keys may be used'); this.key = a; this.frame = b; this.textureChanges.push(a); return this; },
          setCrop(x, y, width, height) { this.crop = x === undefined ? null : { x, y, width, height }; return this; },
          setFlipX: forbid('sprite.setFlipX'), setTint: forbid('sprite.setTint'), setBlendMode: forbid('sprite.setBlendMode'),
          play: forbid('sprite.play'),
          destroy() { this.active = false; this.visible = false; this.destroyCalls++; }
        };
        log.sprites.push(sprite); return sprite;
      },
      graphics: forbid('add.graphics'), particles: forbid('add.particles'), image: forbid('add.image')
    },
    tweens: { add: forbid('tweens.add') }, time: { addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') },
    sound: { add: forbid('sound.add'), play: forbid('sound.play') }
  };
  cache.set(packageKey(ID), validatePackage(clone(manifest)));
  VfxAssetPackage.preload(scene, ID, ROOT.replace(/\/$/, ''));
  const assets = new VfxAssetPackage(scene, ID), c = context(), driver = new MagneticLockEffects(scene, assets, clone(contract));
  return {
    scene, assets, driver, c, log,
    crate(id = 'crate-a', patch = {}, target = c) {
      const value = { crateId: id, mode: 'lock', x: 4000, y: 5000, targetX: 4640, targetY: 5000, lockAt: 1000, lockMs: 600, ...patch };
      target.crates.set(id, value); return value;
    },
    lock(crate, target = c) { driver.play('lock', { castId: target.id, crateId: crate.crateId }, target); return driver.records.get(target.id)?.get(crate.crateId); },
    at(now, target = c) { scene.encounter.clock = now; driver.update(target, now); },
    purple(target = c) {
      const sprite = { active: true, key: 'approved-purple-cargo', destroyCalls: 0, destroy() { this.active = false; this.destroyCalls++; } };
      target.objects.push(sprite); return sprite;
    },
    fire(crate, target = c, patch = {}) {
      const ray = lockRay(crate); crate.mode = 'shot'; driver.onCrateMode(crate, target);
      driver.play('fire', { castId: target.id, crateId: crate.crateId, x: crate.x, y: crate.y, dx: ray.dx, dy: ray.dy, ...patch }, target);
      return driver.records.get(target.id)?.get(crate.crateId);
    },
    cleanup() { driver.destroy(); }
  };
}
function check(name, fn) {
  let f;
  try { f = fixture(); fn(f); assert.deepEqual(f.log.forbidden, []); passed++; console.log('PASS: ' + name); }
  catch (error) { failed.push({ name, error }); console.error('FAIL: ' + name + '\n' + (error.stack || error)); }
  finally { f?.cleanup(); }
}
function visualState(f) {
  return f.log.sprites.map(s => ({ active: s.active, visible: s.visible, key: s.key, x: s.x, y: s.y,
    alpha: s.alpha, frame: s.frame, rotation: s.rotation, crop: s.crop && { ...s.crop },
    originX: s.originX, originY: s.originY, scaleX: s.scaleX, scaleY: s.scaleY, depth: s.depth }));
}
function coverage(f, sprites, ray, id) {
  const sheet = f.assets.sheets.get(id), spans = [];
  for (const sprite of sprites) {
    assert(sprite.active && sprite.visible);
    near(sprite.scaleX, SCALE); near(sprite.scaleY, SCALE); near(sprite.rotation, ray.rotation);
    near(sprite.originX, sheet.pivot.x / sheet.frameWidth); near(sprite.originY, sheet.pivot.y / sheet.frameHeight);
    const crop = sprite.crop ?? { x: 0, y: 0, width: sheet.frameWidth, height: sheet.frameHeight };
    assert(crop.width > 0 && crop.width <= sheet.frameWidth + 1e-8); near(crop.height, sheet.frameHeight);
    const projection = (sprite.x - ray.x) * ray.dx + (sprite.y - ray.y) * ray.dy;
    near((sprite.x - ray.x) * -ray.dy + (sprite.y - ray.y) * ray.dx, 0, 'Axis offset');
    const start = projection + (crop.x - sprite.originX * sheet.frameWidth) * SCALE;
    spans.push([start, start + crop.width * SCALE]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  near(spans[0][0], 0, 'First tile begins at the actual crate centre');
  for (let i = 1; i < spans.length; i++) near(spans[i][0], spans[i - 1][1], 'No tile gap or overshoot');
  near(spans.at(-1)[1], ray.length, 'Final native crop ends at the actual target');
}
function pulseBounds(f, sprites, ray) {
  const sheet = f.assets.sheets.get(PULSE);
  for (const sprite of sprites) {
    assert(sprite.active && sprite.visible); near(sprite.scaleX, SCALE); near(sprite.scaleY, SCALE);
    const crop = sprite.crop;
    assert(crop.x >= 0 && crop.width >= 0 && crop.x + crop.width <= sheet.frameWidth + 1e-8);
    const distance = (sprite.x - ray.x) * ray.dx + (sprite.y - ray.y) * ray.dy;
    const first = distance + (crop.x - sheet.pivot.x) * SCALE, last = first + crop.width * SCALE;
    assert(first >= -1e-7 && last <= ray.length + 1e-7, 'Pulses are clipped at both endpoints');
  }
}

check('pure lock geometry follows the authoritative target in both directions, diagonally and nearly vertically', () => {
  for (const [x, y, tx, ty, length, dx, dy] of [[10, 20, 650, 20, 640, 1, 0], [650, 20, 10, 20, 640, -1, 0],
    [10, 20, 310, 420, 500, .6, .8], [5, 700, 5, 100, 600, 0, -1], [50, 70, 51, 770, Math.hypot(1, 700), 1 / Math.hypot(1, 700), 700 / Math.hypot(1, 700)]]) {
    const crate = freeze({ x, y, targetX: tx, targetY: ty }), before = JSON.stringify(crate), ray = lockRay(crate);
    near(ray.x, x); near(ray.y, y); near(ray.length, length); near(ray.dx, dx); near(ray.dy, dy);
    near(ray.targetX, tx); near(ray.targetY, ty); near(Math.cos(ray.rotation), dx); near(Math.sin(ray.rotation), dy);
    assert.equal(JSON.stringify(crate), before);
  }
});
check('missing, nonfinite and zero-length targets cannot create an invalid ray', () => {
  for (const crate of [null, {}, { x: 1, y: 2, targetX: NaN, targetY: 4 }, { x: Infinity, y: 2, targetX: 3, targetY: 4 },
    { x: 1, y: 2, targetX: 1, targetY: 2 }]) assert.equal(lockRay(crate), null);
});
check('400ms and 600ms progress uses real lockAt and lockMs, clamps and never changes the core data', () => {
  for (const lockMs of [400, 600]) {
    const crate = freeze({ lockAt: 1000, lockMs }), before = JSON.stringify(crate);
    for (const [now, expected] of [[900, 0], [1000, 0], [1000 + lockMs / 4, .25], [1000 + lockMs / 2, .5], [1000 + lockMs, 1], [3000, 1]])
      near(lockProgress(crate, now), expected);
    assert.equal(JSON.stringify(crate), before);
  }
  for (const crate of [null, {}, { lockAt: 1000, lockMs: 0 }, { lockAt: NaN, lockMs: 400 }]) assert.equal(lockProgress(crate, 1200), 0);
});
check('real asset loader uses complete four-sheet native frames, exact scale and a held static pulse', f => {
  assert(f.assets instanceof VfxAssetPackage); assert.equal(f.log.loads.length, 4);
  assert.deepEqual(f.log.loads.map(o => o.key).sort(), IDS.map(id => sheetKey(ID, id)).sort());
  for (const id of IDS) {
    const sheet = f.assets.sheets.get(id); assert.equal(sheet.frameWidth, id === PULSE ? 36 : 120); assert.equal(sheet.frameHeight, 36);
    assert.deepEqual(sheet.scale, { numerator: 25, denominator: 12 }); assert.equal(sheet.stretch, 'none');
    assert.equal(sheet.blendMode, 'normal'); assert(!sheet.file.includes('draft/') && !sheet.file.includes('source/'));
  }
  assert.deepEqual(f.assets.animations.get(BODY).durationsMs, [100, 100, 100, 100]);
  assert.deepEqual(f.assets.animations.get(FIELD).durationsMs, Array(8).fill(80));
  assert.deepEqual(f.assets.animations.get(FLASH).durationsMs, [50]);
  assert.equal(f.assets.animations.get(PULSE).holdLast, true);
});
check('readiness refuses missing authorization, a changed flash duration and each missing sheet or animation', f => {
  assert.equal(f.driver.ready, true);
  for (const patch of [{ status: 'implemented-awaiting-review' }, { authorization: false },
    { assets: IDS.slice(0, 3) }, { visualMotion: { whiteFlashMs: 60 } }]) {
    const d = new MagneticLockEffects(f.scene, f.assets, { ...clone(contract), ...patch });
    assert.equal(d.ready, false); const row = f.crate(); d.play('lock', { crateId: row.crateId }, f.c); d.update(f.c, 1100);
    assert.equal(d.records.size, 0); d.destroy();
  }
  for (const id of IDS) for (const map of ['sheets', 'animations']) {
    const assets = new VfxAssetPackage(f.scene, ID); assets[map].delete(id);
    const d = new MagneticLockEffects(f.scene, assets, clone(contract)); assert.equal(d.ready, false); d.destroy();
  }
});
if (formalAvailable) {
  check('formal package and outer scope authorize exactly the four delivered warning sheets and omit unapproved additions', () => {
    assert.equal(deliveredManifest.status, 'user-approved'); assert.equal(deliveredManifest.authorizedForCoreIntegration, true);
    assert.equal(deliveredIntegration.lockLine.status, 'user-approved'); assert.equal(deliveredIntegration.lockLine.authorization, '已授权交给核心接入');
    assert(IDS.every(id => deliveredIntegration.scope.includes(id)));
    const selected = selectApprovedMagneticAssets(deliveredManifest, deliveredIntegration);
    assert.deepEqual(selected.sheets.filter(s => IDS.includes(s.id)).map(s => s.id).sort(), [...IDS].sort());
    const omitted = selectApprovedMagneticAssets(deliveredManifest, { ...deliveredIntegration, scope: deliveredIntegration.scope.filter(id => !IDS.includes(id)) });
    assert(!omitted.sheets.some(s => IDS.includes(s.id)));
    const bad = clone(deliveredManifest); bad.authorizedForCoreIntegration = false;
    assert.throws(() => selectApprovedMagneticAssets(bad, deliveredIntegration), /authoriz/i);
    const notApproved = { ...deliveredIntegration, status: 'implemented-awaiting-review' };
    assert.throws(() => selectApprovedMagneticAssets(deliveredManifest, notApproved), /authoriz/i);
    const fieldOnly = selectApprovedMagneticAssets(deliveredManifest, { ...deliveredIntegration, scope: ['magnetic-field'] });
    assert.deepEqual(fieldOnly.sheets.map(s => s.id), ['magnetic-field']);
    for (const patch of [{ status: 'implemented-awaiting-review' }, { authorization: false }, { assets: IDS.slice(0, 3) }]) {
      const denied = selectApprovedMagneticAssets(deliveredManifest, {
        ...deliveredIntegration, lockLine: { ...deliveredIntegration.lockLine, ...patch }
      });
      assert(!denied.sheets.some(s => IDS.includes(s.id)), 'A broad package scope cannot override the warning authorization');
    }
    for (const id of IDS) {
      assert.throws(() => selectApprovedMagneticAssets(deliveredManifest, {
        ...deliveredIntegration, scope: deliveredIntegration.scope.filter(value => value !== id)
      }), /incomplete/i, 'A partial warning scope cannot load a broken warning');
      for (const list of ['sheets', 'animations']) {
        const missing = clone(deliveredManifest); missing[list] = missing[list].filter(value => value.id !== id);
        assert.throws(() => selectApprovedMagneticAssets(missing, deliveredIntegration), /missing/i);
      }
    }
    const forged = clone(deliveredManifest), broad = clone(deliveredIntegration);
    forged.sheets.push({ ...clone(forged.sheets.find(s => s.id === BODY)), id: 'unapproved-warning', file: 'draft/unapproved-warning.png' });
    forged.animations.push({ ...clone(forged.animations.find(a => a.id === BODY)), id: 'unapproved-warning', sheet: 'unapproved-warning' });
    forged.frameData['unapproved-warning'] = clone(forged.frameData[BODY]);
    forged.audio.push({ id: 'unapproved-sound', file: 'draft/unapproved-sound.wav', gain: 1 });
    broad.scope.push('unapproved-warning');
    const before = JSON.stringify({ forged, broad }), safe = selectApprovedMagneticAssets(forged, broad);
    assert(!safe.sheets.some(s => s.id === 'unapproved-warning')); assert.deepEqual(safe.audio, []);
    assert.equal(JSON.stringify({ forged, broad }), before);
  });
} else {
  pending++; console.log('PENDING: formal approved four-sheet asset commit has not arrived; player checks use an explicit synthetic delivery-contract fixture.');
}
for (const [name, patch] of [['right', { targetX: 4640, targetY: 5000 }], ['left', { targetX: 3360, targetY: 5000 }],
  ['diagonal', { targetX: 4300, targetY: 5400 }], ['near vertical', { targetX: 4001, targetY: 5700 }]]) {
  check(name + ' warning repeats native tiles and crops the final segment without stretching or double mirroring', f => {
    const crate = f.crate(name, patch), ray = lockRay(crate), record = f.lock(crate);
    coverage(f, record.body, ray, BODY); coverage(f, record.field, ray, FIELD); pulseBounds(f, record.pulses, ray);
    assert.equal(record.body.length, Math.ceil(ray.length / 250)); assert.equal(record.field.length, record.body.length);
    assert.equal(record.pulses.length, 2); assert(f.log.sprites.every(s => f.c.objects.includes(s) && f.log.ignored.includes(s)));
    assert(record.field.every(s => s.depth < record.body[0].depth)); assert(record.body.every(s => s.depth < 452));
  });
}
check('a ray shorter than one pulse or tile still ends exactly at its target and clips both moving packets', f => {
  const crate = f.crate('short', { targetX: 4020, targetY: 5000 }), record = f.lock(crate);
  for (const now of [1000, 1050, 1300, 1599]) {
    f.at(now); const ray = lockRay(crate); coverage(f, record.body, ray, BODY); coverage(f, record.field, ray, FIELD);
    pulseBounds(f, record.pulses, ray); assert.equal(record.body.length, 1); assert.equal(record.field.length, 1);
  }
});
check('shortening destroys surplus tiles and growing reuses surviving tiles without hidden stale objects', f => {
  const crate = f.crate('resize', { targetX: 5350 }), record = f.lock(crate), firstBody = record.body[0], firstField = record.field[0];
  const original = [...record.body.slice(1), ...record.field.slice(1)];
  crate.targetX = 4090; f.at(1100); assert.equal(record.body.length, 1); assert.equal(record.field.length, 1);
  assert(original.every(s => !s.active && s.destroyCalls === 1 && !f.c.objects.includes(s)));
  crate.targetX = 5010; f.at(1120); assert.equal(record.body.length, 5); assert.equal(record.field.length, 5);
  assert.equal(record.body[0], firstBody); assert.equal(record.field[0], firstField);
  coverage(f, record.body, lockRay(crate), BODY); coverage(f, record.field, lockRay(crate), FIELD);
  assert.equal(f.c.objects.length, 12);
});
check('frozen authoritative target data is read-only and changing the player location never changes a lock ray', f => {
  const crate = freeze(f.crate('immutable', { targetX: 4750, targetY: 4700 })), before = JSON.stringify(crate), record = f.lock(crate);
  f.scene.player.body.center = { x: 99999, y: -99999 }; f.at(1160);
  assert.equal(JSON.stringify(crate), before); near(record.ray.targetX, 4750); near(record.ray.targetY, 4700);
  coverage(f, record.body, lockRay(crate), BODY);
});
check('600ms and 400ms locks animate distinct real progress without automatically firing or delaying the skill', f => {
  const a = f.crate('fast', { lockMs: 400 }), b = f.crate('slow', { lockMs: 600 });
  const ea = f.lock(a), eb = f.lock(b); f.at(1200);
  assert(ea.pulses[0].x > eb.pulses[0].x); assert.equal(ea.body[0].frame, 2); assert.equal(eb.body[0].frame, 2);
  for (const now of [1399, 1400, 1600, 1800]) { f.at(now); assert.equal(ea.phase, 'lock'); assert.equal(eb.phase, 'lock'); }
  assert.equal(a.mode, 'lock'); assert.equal(b.mode, 'lock'); assert(!f.log.sprites.some(s => s.key === sheetKey(ID, FLASH)));
});
check('approved final 200ms field acceleration and fade preserve an opaque readable warning axis', f => {
  const crate = f.crate('fade', { lockMs: 600 }), record = f.lock(crate);
  f.at(1399); assert(record.field.every(s => s.alpha === 1)); assert.equal(record.field[0].frame, 4);
  f.at(1500); record.field.forEach(s => near(s.alpha, .675)); assert.equal(record.field[0].frame, 0);
  f.at(1600); record.field.forEach(s => near(s.alpha, .35));
  assert(record.body.every(s => s.alpha === 1 && s.visible)); assert(record.pulses.every(s => s.visible));
});
check('a frozen encounter clock keeps tile poses, pulse poses, alpha and animation exactly unchanged', f => {
  const crate = f.crate('pause'), record = f.lock(crate); f.at(1333);
  const before = visualState(f), original = [...record.body, ...record.field, ...record.pulses];
  for (let i = 0; i < 80; i++) f.driver.update(f.c, f.scene.encounter.clock);
  assert.deepEqual(visualState(f), before); assert.equal(f.log.sprites.length, original.length);
  f.at(1350); assert.notDeepEqual(visualState(f), before);
});
check('fire reuses the body pool for exactly 50ms, clears magnetic packets and never clears purple cargo', f => {
  const purple = f.purple(), crate = f.crate('fire'), record = f.lock(crate), body = [...record.body], field = [...record.field], pulses = [...record.pulses];
  const count = f.log.sprites.length; f.scene.encounter.clock = 1250; f.fire(crate);
  assert.equal(record.phase, 'flash'); assert.equal(f.log.sprites.length, count); assert.deepEqual(record.body, body);
  assert(field.concat(pulses).every(s => !s.active && s.destroyCalls === 1));
  assert(body.every(s => s.key === sheetKey(ID, FLASH) && s.depth > 454 && s.alpha === 1));
  f.at(1299); assert(body.every(s => s.active && s.visible)); assert(purple.active);
  f.at(1300); assert(body.every(s => !s.active && s.destroyCalls === 1)); assert.equal(f.driver.hasActive(f.c), false);
  assert.deepEqual(f.c.objects, [purple]); assert.equal(purple.destroyCalls, 0);
});
check('the fired flash snapshots authoritative origin and normalized direction and cannot follow a shot afterwards', f => {
  const crate = f.crate('snapshot'), record = f.lock(crate), oldLength = record.ray.length;
  f.scene.encounter.clock = 1250; f.fire(crate, f.c, { x: 4200, y: 5100, dx: 3, dy: 4 });
  near(record.ray.x, 4200); near(record.ray.y, 5100); near(record.ray.length, oldLength); near(record.ray.dx, .6); near(record.ray.dy, .8);
  const before = visualState(f); crate.x = 9000; crate.y = 100; crate.targetX = -9000; crate.targetY = -100;
  f.at(1270); assert.deepEqual(visualState(f), before); coverage(f, record.body, record.ray, FLASH);
});
for (const reason of ['complete', 'cancel', 'stunned']) {
  check('end(' + reason + ') clears only unfired warnings while a fired short flash may complete independently', f => {
    const purple = f.purple(), a = f.crate('unfired'), b = f.crate('fired', { y: 5200, targetY: 5200 });
    const ea = f.lock(a), eb = f.lock(b), old = [...ea.body, ...ea.field, ...ea.pulses];
    f.scene.encounter.clock = 1230; f.fire(b); f.driver.play('end', { reason }, f.c);
    assert(old.every(s => !s.active && s.destroyCalls === 1)); assert.equal(f.driver.records.get(f.c.id)?.has(a.crateId), false);
    assert.equal(f.driver.records.get(f.c.id)?.get(b.crateId), eb); a.mode = 'return'; f.at(1279); assert(eb.body.every(s => s.active));
    f.at(1280); assert.equal(f.driver.records.has(f.c.id), false); assert(purple.active); assert.deepEqual(f.c.objects, [purple]);
  });
}
check('non-lock states never create orange lines and actual target loss removes only the corresponding warning', f => {
  for (const mode of ['gather', 'array', 'shot', 'home-windup', 'home', 'reflect', 'return', 'drop']) {
    const crate = f.crate(mode, { mode }); f.lock(crate);
  }
  assert.equal(f.driver.records.size, 0); assert.equal(f.log.sprites.length, 0);
  const a = f.crate('lost'), b = f.crate('other'), ea = f.lock(a), eb = f.lock(b);
  a.targetX = NaN; f.at(1100); assert.equal(f.driver.records.get(f.c.id)?.has(a.crateId), false);
  assert([...ea.body, ...ea.field, ...ea.pulses].every(s => !s.active)); assert(eb.body.every(s => s.active));
});
check('a snapshot transition to shot preserves the event handoff then clears a stale warning if fire never arrives', f => {
  const a = f.crate('handoff'), record = f.lock(a);
  a.mode = 'shot'; f.driver.onCrateMode(a, f.c); assert.equal(f.driver.records.get(f.c.id)?.get(a.crateId), record);
  f.at(1100); assert.equal(f.driver.records.size, 0); assert(!f.log.sprites.some(s => s.key === sheetKey(ID, FLASH)));
});
check('per-crate removal leaves another warning and lets an already-fired independent flash finish', f => {
  const a = f.crate('removed'), b = f.crate('active'), ea = f.lock(a), eb = f.lock(b);
  f.driver.onCrateRemoved(a, f.c); f.c.crates.delete(a.crateId);
  assert(!f.driver.records.get(f.c.id)?.has(a.crateId)); assert(eb.body.every(s => s.active));
  assert([...ea.body, ...ea.field, ...ea.pulses].every(s => !s.active));
  f.scene.encounter.clock = 1250; f.fire(b); f.driver.onCrateRemoved(b, f.c); f.c.crates.delete(b.crateId);
  f.at(1299); assert(eb.body.every(s => s.active)); f.at(1300); assert.equal(f.driver.records.size, 0);
});
check('clear on one cast cannot destroy another cast warning or flash and never owns its purple sprites', f => {
  const other = context('cast-b'), pa = f.purple(), pb = f.purple(other);
  const a = f.crate('a'), b = f.crate('b', { y: 5200, targetY: 5200 }, other), ea = f.lock(a), eb = f.lock(b, other);
  f.scene.encounter.clock = 1250; f.fire(b, other); f.driver.clear(f.c); f.driver.clear(f.c);
  assert.equal(f.driver.records.has(f.c.id), false); assert(eb.body.every(s => s.active)); assert(pa.active && pb.active);
  assert([...ea.body, ...ea.field, ...ea.pulses].every(s => !s.active));
  f.driver.clear(other); assert.equal(f.driver.records.size, 0); assert.deepEqual(f.c.objects, [pa]); assert.deepEqual(other.objects, [pb]);
});
check('R or scene exit destroys all owned warning pools once, clears all registries and is idempotent', f => {
  const other = context('cast-b'), pa = f.purple(), pb = f.purple(other);
  const a = f.crate('a'), b = f.crate('b', { y: 5200, targetY: 5200 }, other); f.lock(a); f.lock(b, other);
  f.scene.encounter.clock = 1250; f.fire(b, other); f.driver.destroy(); f.driver.destroy();
  assert.equal(f.driver.records.size, 0); assert(f.log.sprites.every(s => !s.active && s.destroyCalls === 1));
  assert.deepEqual(f.c.objects, [pa]); assert.deepEqual(other.objects, [pb]); assert(pa.active && pb.active);
  f.driver.play('lock', { crateId: a.crateId }, f.c); f.driver.update(f.c, 1300); assert.equal(f.driver.records.size, 0);
});
check('six concurrent 2400-world locks use the approved 132-object bound and flash reuses sixty body sprites', f => {
  const crates = Array.from({ length: 6 }, (_, i) => f.crate('box-' + i, { y: 5000 + i * 100, targetX: 6400, targetY: 5000 + i * 100 }));
  const records = crates.map(c => f.lock(c)); assert.equal(f.log.sprites.length, 132); assert.equal(f.c.objects.length, 132);
  assert(records.every(r => r.body.length === 10 && r.field.length === 10 && r.pulses.length === 2));
  f.scene.encounter.clock = 1250; crates.forEach(c => f.fire(c));
  assert.equal(f.log.sprites.length, 132); assert.equal(f.c.objects.length, 60); assert(records.every(r => r.field.length === 0 && r.pulses.length === 0));
  f.at(1300); assert.equal(f.c.objects.length, 0); assert.equal(f.driver.records.size, 0);
  assert(f.log.sprites.every(s => !s.active && s.destroyCalls === 1));
});
check('duplicate lock/fire notifications neither allocate new pools nor restart a fired flash deadline', f => {
  const crate = f.crate(), record = f.lock(crate), count = f.log.sprites.length;
  f.lock(crate); assert.equal(f.log.sprites.length, count); f.scene.encounter.clock = 1250; f.fire(crate);
  f.scene.encounter.clock = 1280; f.driver.play('fire', { crateId: crate.crateId, x: crate.x, y: crate.y, dx: 1, dy: 0 }, f.c);
  assert.equal(record.fireAt, 1250); f.at(1300); assert.equal(f.driver.records.size, 0);
});

console.log('Magnetic lock checks: ' + passed + ' passed, ' + failed.length + ' failed, ' + pending + ' formal-package checks pending.');
if (failed.length) process.exitCode = 1;
