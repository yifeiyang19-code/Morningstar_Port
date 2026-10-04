import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import PhantomInteractionPreview, { PHANTOM_INTERACTION_PACKAGE as ID, PHANTOM_INTERACTION_EVENTS as EVENTS,
  PHANTOM_INTERACTION_DEPTHS as DEPTHS, phantomTerrainCrop, phantomCropRegistration } from '../src/Systems/vfx/PhantomInteractionPreview.js';
import { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), BASE = resolve(ROOT, 'assets/vfx/skills/slaughter/interaction');
const manifest = JSON.parse(readFileSync(resolve(BASE, 'manifest.json'), 'utf8'));
const processing = JSON.parse(readFileSync(resolve(BASE, 'source/processing.json'), 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
const protectedPaths = ['src/Systems/vfx/SpeedPreviewPresentation.js', 'src/Systems/vfx/SpeedEventPresentation.js', 'src/Scenes/FullPortScene.js',
  'src/Systems/full-port/FullPortArsenal.js', 'assets/vfx/skills/scare/manifest.json', 'assets/vfx/skills/slaughter/manifest.json',
  'assets/vfx/skills/slaughter/interaction/manifest.json'];
const protectedHashes = protectedPaths.map(file => digest(readFileSync(resolve(ROOT, file))));
let passed = 0; const failures = [];
const check = (name, fn) => { try { fn(); passed++; console.log('PASS: ' + name); } catch (error) { failures.push(name); console.error('FAIL: ' + name + '\n' + error.stack); } };
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

// Decode the actual RGBA PNGs with Node's built-in zlib. No CDN, canvas mock,
// browser, image re-encoding or game renderer participates in asset assertions.
function png(file) {
  const b = readFileSync(file); assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  let width, height, depth, color, interlace; const compressed = [];
  for (let p = 8; p < b.length;) {
    const length = b.readUInt32BE(p), type = b.toString('ascii', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + length);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; color = data[9]; interlace = data[12]; }
    if (type === 'IDAT') compressed.push(data); p += length + 12;
  }
  assert.equal(depth, 8); assert.equal(color, 6); assert.equal(interlace, 0);
  const raw = inflateSync(Buffer.concat(compressed)), stride = width * 4, pixels = Buffer.alloc(stride * height);
  assert.equal(raw.length, (stride + 1) * height);
  const paeth = (a, b, c) => { const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c); return da <= db && da <= dc ? a : db <= dc ? b : c; };
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1), filter = raw[row]; assert(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? pixels[y * stride + x - 4] : 0, above = y ? pixels[(y - 1) * stride + x] : 0,
        upperLeft = x >= 4 && y ? pixels[(y - 1) * stride + x - 4] : 0;
      pixels[y * stride + x] = (raw[row + 1 + x] + [0, left, above, Math.floor((left + above) / 2), paeth(left, above, upperLeft)][filter]) & 255;
    }
  }
  return { width, height, pixels, bytes: b };
}
function frame(image, sheet, index) {
  const x = index % sheet.columns * sheet.frameWidth, y = Math.floor(index / sheet.columns) * sheet.frameHeight;
  const rgba = Buffer.alloc(sheet.frameWidth * sheet.frameHeight * 4);
  for (let row = 0; row < sheet.frameHeight; row++) image.pixels.copy(rgba, row * sheet.frameWidth * 4,
    ((y + row) * image.width + x) * 4, ((y + row) * image.width + x + sheet.frameWidth) * 4);
  return rgba;
}
class Sprite {
  constructor(x, y, key, frame) { Object.assign(this, { x, y, texture: { key }, frame: { name: frame }, active: true, visible: true,
    originX: 0, originY: 0, scaleX: 1, scaleY: 1, flipX: false, depth: 0, rotation: 0, destroyed: 0 }); }
  setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; } setDepth(v) { this.depth = v; return this; }
  setOrigin(x, y) { this.originX = x; this.originY = y; return this; } setPosition(x, y) { this.x = x; this.y = y; return this; }
  setFlipX(v) { this.flipX = v; return this; } setFrame(v) { this.frame.name = v; return this; }
  setVisible(v) { this.visible = v; return this; } setCrop(...crop) { this.crop = crop; return this; }
  destroy() { this.destroyed++; this.active = this.visible = false; }
}
function fixture(options = {}) {
  const cache = new Map(), loaded = [], images = [], engineEvents = new EventEmitter(), data = structuredClone(options.manifest ?? manifest);
  if (!options.missing) cache.set(packageKey(ID), data);
  const action = Object.freeze({ kind: 'slaughter', castId: 'immutable-core-cast', released: true, done: false, hp: 2000 });
  const s = { events: new EventEmitter(), clocks: { worldNow: 0, worldPaused: false, worldScale: 1 },
    encounter: { clock: 0, result: null, pressure: { arsenal: { action } } }, inspection: false, overviewOpen: false, exporting: false,
    cache: { json: { exists: key => cache.has(key), get: key => cache.get(key) } }, textures: { exists: key => !options.missingTextures?.includes(key) },
    uiCamera: { ignore: sprite => images.push(sprite) }, add: { sprite: (x, y, key, frame) => new Sprite(x, y, key, frame) },
    load: { once: (...args) => engineEvents.once(...args), json: (...args) => loaded.push(['json', ...args]), spritesheet: (...args) => loaded.push(['spritesheet', ...args]) } };
  const v = new PhantomInteractionPreview(s, { search: '?speedPreview=1', ...options });
  const tick = time => { s.clocks.worldNow = s.encounter.clock = time; v.update(time); };
  return { s, v, tick, data, loaded, images, engineEvents, action };
}
const release = (index = 0, facing = 1, castId = 'test', worldMs = 0) => ({ castId, index, unit: index % 2 ? 'green' : 'purple', worldMs,
  facing, spawnX: facing > 0 ? -500 : 5000, spawnY: 500, endX: facing > 0 ? 5000 : -500, x: 9999, y: 8888, speed: 2100 });
const hit = (index = 0, at = 100, castId = 'test') => ({ castId, index, unit: index % 2 ? 'green' : 'purple', worldMs: at, x: 245.5, y: 678.25, amount: 150 });
const terrain = (at = 100, box = [100, 200, 300, 80], index = 0, castId = 'test') => ({ castId, index, unit: index % 2 ? 'green' : 'purple', worldMs: at,
  x: box[0], y: box[1] + box[3] / 2, terrain: [...box] });
const seed = (f, index = 0, facing = 1, castId = 'test', at = 0) => { assert(f.v.enqueue('phantom-release', release(index, facing, castId, at))); f.tick(at); };
const snapshot = v => v.ownedSprites.map(s => ({ x: s.x, y: s.y, frame: s.frame.name, depth: s.depth, flipX: s.flipX, crop: s.crop,
  originX: s.originX, originY: s.originY, scaleX: s.scaleX, scaleY: s.scaleY, visible: s.visible, active: s.active }));

check('real package identity and candidate preview permission remain explicit', () => {
  validatePackage(manifest); assert.equal(manifest.packageId, ID); assert.equal(manifest.deliveryStage, 'animation-candidate');
  assert.equal(manifest.authorizedForCoreIntegration, false); assert.equal(manifest.review.runtimePreviewAuthorized, true);
  assert.equal(manifest.review.dynamicVisualApproved, false); assert.equal(manifest.sheets.length, 6);
  assert.equal(manifest.sheets.reduce((sum, s) => sum + s.frameCount, 0), 48); assert.equal(manifest.rasterBudget.independentParticleEmitters, 0);
});
check('all actual PNG bytes, grids, RGBA frames and nonempty bounds match the delivered hashes', () => {
  for (const sheet of manifest.sheets) {
    const image = png(resolve(BASE, sheet.file)); assert.equal(digest(image.bytes), sheet.pngSha256);
    assert.equal(image.width, sheet.frameWidth * sheet.columns); assert.equal(image.height, sheet.frameHeight * sheet.rows);
    assert.equal(sheet.scale.numerator, 25); assert.equal(sheet.scale.denominator, 12);
    for (let i = 0; i < sheet.frameCount; i++) {
      const rgba = frame(image, sheet, i); assert.equal(digest(rgba), sheet.frameRgbaSha256[i]);
      const xs = [], ys = [], alphas = new Set();
      for (let p = 0; p < rgba.length; p += 4) { alphas.add(rgba[p + 3]); if (rgba[p + 3]) { xs.push(p / 4 % sheet.frameWidth); ys.push(Math.floor(p / 4 / sheet.frameWidth)); } }
      assert(xs.length > 0); const b = manifest.frameData[sheet.id][i].bounds;
      assert.deepEqual(b, { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs) + 1, height: Math.max(...ys) - Math.min(...ys) + 1 });
      assert([...alphas].every(a => sheet.alphaLevels.includes(a))); assert.deepEqual(manifest.frameData[sheet.id][i].contacts, []);
    }
  }
});
check('processing source hashes and unchanged magnetic sparks provenance remain verifiable', () => {
  for (const sheet of processing.sheets) for (const source of sheet.source) assert.equal(digest(readFileSync(resolve(BASE, source.file))), source.sha256);
  const original = png(resolve(BASE, 'source/departure-sparks.png')), padded = png(resolve(BASE, 'terrain-sparks.png'));
  const sheet = manifest.sheets.find(s => s.id === 'terrain-sparks');
  for (let i = 0; i < 8; i++) {
    const out = frame(padded, sheet, i), expected = Buffer.alloc(sheet.frameWidth * sheet.frameHeight * 4);
    for (let row = 0; row < 24; row++) original.pixels.copy(expected, ((row + 12) * sheet.frameWidth + 36) * 4,
      (row * original.width + i * 24) * 4, (row * original.width + i * 24 + 24) * 4);
    assert.deepEqual(out, expected);
  }
});
check('normal URLs neither load nor construct candidate contact assets', () => {
  const f = fixture({ search: '?scene=rework' }); assert.equal(f.v.ready, false); assert.equal(f.v.enabled, false);
  assert.equal(PhantomInteractionPreview.preload(f.s, { search: '?scene=rework' }), false); assert.equal(f.loaded.length, 0);
  for (const event of [...EVENTS, 'postupdate', 'shutdown']) assert.equal(f.s.events.listenerCount(event), 0);
  assert.equal(f.v.play('phantom-hit', hit()), false); f.v.destroy();
});
check('cache and authorization gaps stay empty without breaking old fixtures', () => {
  for (const options of [{ missing: true }, { missingTextures: [sheetKey(ID, 'parry-sparks')] },
    { manifest: { ...manifest, authorizedForCoreIntegration: true } },
    { manifest: { ...manifest, review: { ...manifest.review, runtimePreviewAuthorized: false } } },
    { manifest: { ...manifest, review: { ...manifest.review, dynamicVisualApproved: true } } }]) {
    const f = fixture(options); assert.equal(f.v.ready, false); assert.equal(f.v.ownedSprites.length, 0);
    assert.equal(f.v.enqueue('phantom-release', release()), false); f.tick(100); f.v.clear(); f.v.destroy(); f.v.destroy();
  }
});
check('static preload uses namespaced local files and gates cached or newly delivered JSON', () => {
  const f = fixture({ missingTextures: manifest.sheets.map(s => sheetKey(ID, s.id)) });
  assert(PhantomInteractionPreview.preload(f.s, { search: '?speedPreview=1' })); assert.equal(f.loaded.length, 6);
  for (const [type, key, path, config] of f.loaded) { assert.equal(type, 'spritesheet'); assert(key.startsWith(packageKey(ID) + ':'));
    assert(path.startsWith('assets/vfx/skills/slaughter/interaction/')); assert.equal(config.startFrame, 0); assert.equal(config.endFrame, 7); }
  f.v.destroy(); const g = fixture({ missing: true, missingTextures: manifest.sheets.map(s => sheetKey(ID, s.id)) });
  assert(PhantomInteractionPreview.preload(g.s, { search: '?speedPreview=1' })); assert.equal(g.loaded.length, 1);
  g.engineEvents.emit('filecomplete-json-' + packageKey(ID), packageKey(ID), 'json', structuredClone(manifest)); assert.equal(g.loaded.length, 7); g.v.destroy();
  const denied = fixture({ missing: true, missingTextures: manifest.sheets.map(s => sheetKey(ID, s.id)) });
  PhantomInteractionPreview.preload(denied.s, { search: '?speedPreview=1' });
  denied.engineEvents.emit('filecomplete-json-' + packageKey(ID), packageKey(ID), 'json', { ...manifest, authorizedForCoreIntegration: true });
  assert.equal(denied.loaded.length, 1); denied.v.destroy();
});
check('parent owns event and postupdate subscriptions; only shutdown is internally bound', () => {
  const f = fixture(); assert(f.v.ready); for (const name of [...EVENTS, 'postupdate']) assert.equal(f.s.events.listenerCount(name), 0);
  assert.equal(f.s.events.listenerCount('shutdown'), 1); assert.deepEqual(f.v.sprites, f.v.ownedSprites); f.v.destroy();
});
check('authoritative release alone does not preplay terrain, hit or parry art', () => {
  const f = fixture(); seed(f); assert.equal(f.v.ownedSprites.length, 0); f.tick(1000); assert.equal(f.v.ownedSprites.length, 0);
  assert.equal(f.v.presentationState().releaseCount, 1); f.v.destroy();
});
check('contact inputs are copied and rendered only during update at their actual world timestamp', () => {
  const f = fixture(); seed(f); const data = hit(), expected = structuredClone(data); assert(f.v.play('phantom-hit', data)); data.x = -999; data.worldMs = 0;
  assert.equal(f.v.ownedSprites.length, 0); f.tick(99); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.presentationState().queuedEvents, 1);
  f.tick(100); const s = f.v.ownedSprites[0]; near(s.x, expected.x); near(s.y, expected.y); assert.equal(s.frame.name, 0);
  assert.equal(s.phantomInteractionSource.bornAt, expected.worldMs); f.v.destroy();
});
check('contacts without their release, mismatched unit or invalid payload remain empty', () => {
  const f = fixture(); f.v.enqueue('phantom-hit', hit()); f.tick(100); assert.equal(f.v.ownedSprites.length, 0);
  seed(f, 2, 1, 'other', 100); f.v.enqueue('phantom-hit', { ...hit(2, 100, 'other'), unit: 'green' }); f.tick(100); assert.equal(f.v.ownedSprites.length, 0);
  for (const [name, data] of [['phantom-release', { ...release(), facing: 0 }], ['phantom-hit', { ...hit(), amount: 0 }],
    ['phantom-hit', { ...hit(), x: NaN }], ['phantom-hit', { ...hit(), index: -1 }], ['phantom-pass-terrain', { ...terrain(), terrain: [0, 0, 0, 8] }]])
    assert.equal(f.v.enqueue(name, data), false);
  assert(f.v.presentationState().diagnostics.length >= 2); f.v.destroy();
});
check('purple and green hit selection and left direction follow the same-strike release, never the Boss', () => {
  const f = fixture(); seed(f, 1, -1); f.v.enqueue('phantom-hit', hit(1)); f.tick(100);
  const s = f.v.ownedSprites[0]; assert.equal(s.phantomInteractionSource.sheetId, 'hit-slash-green'); assert(s.flipX);
  near(s.x, hit(1).x); near(s.y, hit(1).y); near(s.scaleX, 25 / 12); near(s.scaleY, 25 / 12); f.v.destroy();
});
check('mirror registration also works for a deliberately noncentral pivot', () => {
  const m = structuredClone(manifest); m.sheets.find(s => s.id === 'hit-slash-green').pivot.x = 30;
  const f = fixture({ manifest: m }); seed(f, 1, -1); f.v.enqueue('phantom-hit', hit(1)); f.tick(100);
  const s = f.v.ownedSprites[0]; near(s.originX, (96 - 30) / 96); near(s.originY, .5); near(s.x, hit(1).x); assert(s.flipX); f.v.destroy();
});
check('true terrain intersection stays fixed and its native decal is clipped inside the real rectangle', () => {
  const f = fixture(); seed(f); const data = terrain(); f.v.enqueue('phantom-pass-terrain', data); f.tick(100);
  assert.equal(f.v.ownedSprites.length, 2); const cut = f.v.ownedSprites.find(s => s.phantomInteractionSource.role.startsWith('terrain-cut'));
  const sheet = manifest.sheets.find(s => s.id === 'terrain-cut-purple'); near(cut.x, data.x); near(cut.y, data.y);
  const [x, y, w, h] = cut.crop, scale = 25 / 12;
  assert(data.x + (x - sheet.pivot.x) * scale >= data.terrain[0] - 1e-6);
  assert(data.x + (x + w - sheet.pivot.x) * scale <= data.terrain[0] + data.terrain[2] + 1e-6);
  assert(data.y + (y - sheet.pivot.y) * scale >= data.terrain[1] - 1e-6);
  assert(data.y + (y + h - sheet.pivot.y) * scale <= data.terrain[1] + data.terrain[3] + 1e-6);
  assert(!f.v.ownedSprites.find(s => s.phantomInteractionSource.role === 'terrain-sparks').crop); f.v.destroy();
});
check('left-facing crops reflect source coordinates without changing scale, point or terrain', () => {
  const f = fixture(); seed(f, 0, -1); const data = { ...terrain(), x: 400 };
  f.v.enqueue('phantom-pass-terrain', data); f.tick(100); const cut = f.v.ownedSprites.find(s => s.phantomInteractionSource.role.startsWith('terrain-cut'));
  const sheet = manifest.sheets.find(s => s.id === 'terrain-cut-purple'), [x, y, w, h] = Object.values(f.v.presentationState().interactions[0].sheets[0].crop), scale = 25 / 12;
  assert(cut.flipX); near(cut.x, 400); near(cut.scaleX, scale); near(cut.scaleY, scale);
  assert(data.x + (sheet.pivot.x - x - w) * scale >= 100 - 1e-6); assert(data.x + (sheet.pivot.x - x) * scale <= 400 + 1e-6);
  const asymmetric = { ...sheet, pivot: { x: 77, y: 17 } };
  assert.deepEqual(phantomTerrainCrop(asymmetric, 100, 240, 1, [100, 200, 20, 80]), { x: 77, y: 0, width: 9, height: 36 }); f.v.destroy();
});
check('actual Phaser 3.80.1 crop UVs and WebGL geometry retain the native contact when mirrored', () => {
  const cached = process.env.PHASER_TEST_FILE || resolve(process.env.LOCALAPPDATA, 'Temp/morningstar-phaser-3.80.1.js');
  const engine = readFileSync(cached, 'utf8'); assert(engine.includes('VERSION:"3.80.1"'));
  assert.equal(digest(engine), '62081f6a1b51d040473f919ffedef9009953c20833518e146da5a8d1c9405ea8');
  // Execute the configured engine's own Frame.setCropUVs and the actual WebGL
  // batchSprite crop/flip geometry prefix; no browser or guessed crop mock.
  const at = engine.indexOf('setCropUVs:function('), start = at + 'setCropUVs:'.length, brace = engine.indexOf('{', start);
  let nesting = 1, end = brace + 1; while (nesting && end < engine.length) { if (engine[end] === '{') nesting++; if (engine[end] === '}') nesting--; end++; }
  const nativeCropUVs = new Function('n', 'return ' + engine.slice(start, end))((value, lo, hi) => Math.max(lo, Math.min(hi, value)));
  const marker = 'batchSprite:function(t,e,i){this.manager.set(this,t);', batch = engine.indexOf(marker);
  const bodyStart = batch + 'batchSprite:function(t,e,i){'.length, bodyEnd = engine.indexOf('var A=t.x,C=t.y;', bodyStart);
  assert(batch > 0 && bodyEnd > bodyStart);
  const nativeGeometry = new Function('t', 'e', 'i', engine.slice(bodyStart, bodyEnd) + 'return {T,w,v,g,S,E,h,u,c,d};');
  for (const pivotX of [96, 77]) for (const facing of [1, -1]) for (const bounds of [[100, 200, 20, 80], [70, 220, 90, 40]]) {
    const sheet = { frameWidth: 192, frameHeight: 48, scale: { numerator: 25, denominator: 12 }, pivot: { x: pivotX, y: 24 } };
    const native = phantomTerrainCrop(sheet, 100, 240, facing, bounds); assert(native);
    const registration = phantomCropRegistration(sheet, native, facing);
    const frame = { cutX: 384, cutY: 48, cutWidth: 192, cutHeight: 48, realWidth: 192, realHeight: 48,
      x: 0, y: 0, data: { trim: false }, source: { width: 768, height: 96 }, customPivot: false,
      setCropUVs: nativeCropUVs, updateCropUVs(crop, flipX, flipY) { return this.setCropUVs(crop, crop.x, crop.y, crop.width, crop.height, flipX, flipY); } };
    const crop = {}; frame.setCropUVs(crop, registration.crop.x, registration.crop.y, registration.crop.width, registration.crop.height, facing < 0, false);
    const sprite = { x: 100, y: 240, frame, isCropped: true, _crop: crop, flipX: facing < 0, flipY: false,
      displayOriginX: registration.origin.x * sheet.frameWidth, displayOriginY: registration.origin.y * sheet.frameHeight };
    const geometry = nativeGeometry.call({ manager: { set() {} } }, sprite);
    const scale = 25 / 12, x0 = sprite.x + geometry.T * geometry.S * scale, x1 = sprite.x + (geometry.T + geometry.v) * geometry.S * scale;
    const y0 = sprite.y + geometry.w * scale, y1 = sprite.y + (geometry.w + geometry.g) * scale;
    assert.equal(crop.cx - frame.cutX, native.x); assert.equal(crop.cy - frame.cutY, native.y);
    assert(Math.min(x0, x1) >= bounds[0] - 1e-6 && Math.max(x0, x1) <= bounds[0] + bounds[2] + 1e-6);
    assert(Math.min(y0, y1) >= bounds[1] - 1e-6 && Math.max(y0, y1) <= bounds[1] + bounds[3] + 1e-6);
    const registeredX = x0 + (sheet.pivot.x - native.x) / native.width * (x1 - x0);
    const registeredY = y0 + (sheet.pivot.y - native.y) / native.height * (y1 - y0);
    near(registeredX, 100); near(registeredY, 240);
  }
});
check('mirrored runtime decals use compensated crop/origin without moving the actual event position', () => {
  const f = fixture(); seed(f, 0, -1); const data = { ...terrain(), x: 400 }; f.v.enqueue('phantom-pass-terrain', data); f.tick(100);
  const cut = f.v.ownedSprites.find(s => s.phantomInteractionSource.role.startsWith('terrain-cut'));
  const sheet = manifest.sheets.find(s => s.id === 'terrain-cut-purple'), native = phantomTerrainCrop(sheet, data.x, data.y, -1, data.terrain);
  const expected = phantomCropRegistration(sheet, native, -1);
  assert.deepEqual(cut.crop, [expected.crop.x, expected.crop.y, expected.crop.width, expected.crop.height]);
  near(cut.originX, expected.origin.x); near(cut.originY, expected.origin.y); near(cut.x, data.x); near(cut.y, data.y);
  f.tick(150); near(cut.originX, expected.origin.x); assert.equal(cut.frame.name, 2); f.v.destroy();
});
check('outside terrain points are rejected; subpixel-thin objects may keep sparks without inventing a wider decal', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-pass-terrain', { ...terrain(), x: -1 }); f.tick(100); assert.equal(f.v.ownedSprites.length, 0);
  const thin = terrain(101, [500, 300, 200, .1]); f.v.enqueue('phantom-pass-terrain', thin); f.tick(101);
  assert.equal(f.v.ownedSprites.length, 1); assert.equal(f.v.ownedSprites[0].phantomInteractionSource.role, 'terrain-sparks'); f.v.destroy();
});
check('layers preserve surface below actor and contacts below warning', () => {
  assert(DEPTHS.surface < DEPTHS.actor && DEPTHS.actor < DEPTHS.contact && DEPTHS.contact < DEPTHS.warning);
  const f = fixture(); seed(f); f.v.enqueue('phantom-pass-terrain', terrain()); f.v.enqueue('phantom-parried', hit()); f.tick(100);
  assert.equal(f.v.ownedSprites.find(s => s.phantomInteractionSource.role.startsWith('terrain-cut')).depth, DEPTHS.surface);
  assert(f.v.ownedSprites.filter(s => !s.phantomInteractionSource.role.startsWith('terrain-cut')).every(s => s.depth === DEPTHS.contact));
  assert.equal(f.images.length, f.v.ownedSprites.length); f.v.destroy();
  const bad = fixture({ depths: { contact: DEPTHS.warning + 1 } }); assert.equal(bad.v.ready, false); bad.v.destroy();
});
check('nonuniform frame boundaries are sampled from world time and all one-shots end without holding', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-hit', hit()); f.tick(100); assert.equal(f.v.ownedSprites[0].frame.name, 0);
  for (const [age, frame] of [[24, 0], [25, 1], [49, 1], [50, 2], [82, 2], [83, 3], [340, 7]]) {
    f.tick(100 + age); assert.equal(f.v.ownedSprites[0].frame.name, frame);
  }
  f.tick(441); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.records.size, 0); f.v.destroy();
});
check('terrain sparks and cut independently finish at 240ms and 382ms', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-pass-terrain', terrain()); f.tick(100); f.tick(340);
  assert.equal(f.v.ownedSprites.length, 1); assert(f.v.ownedSprites[0].phantomInteractionSource.role.startsWith('terrain-cut'));
  f.tick(482); assert.equal(f.v.ownedSprites.length, 0); f.v.destroy();
});
check('M, world pause and export freeze owned frames; UI time and wall time cannot advance visuals', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-hit', hit()); f.tick(125); const before = snapshot(f.v);
  for (const flag of ['overviewOpen', 'exporting']) { f.s[flag] = true; f.s.clocks.uiNow = 10000; f.v.update(5000); assert.deepEqual(snapshot(f.v), before); f.s[flag] = false; }
  f.s.clocks.worldPaused = true; f.v.update(10000); assert.deepEqual(snapshot(f.v), before); assert.equal(f.v.lastClock, 125);
  f.s.clocks.worldPaused = false; f.tick(150); assert.equal(f.v.ownedSprites[0].frame.name, 2); f.v.destroy();
});
check('console world slow clock changes only sample time and never production parameters', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-parried', hit()); f.tick(100); f.s.clocks.worldScale = .2;
  f.s.clocks.uiNow = 500; f.tick(120); assert.equal(f.v.ownedSprites[0].frame.name, 1);
  f.s.clocks.uiNow = 1000; f.tick(140); assert.equal(f.v.ownedSprites[0].frame.name, 2); assert.equal(f.s.encounter.pressure.arsenal.action, f.action); f.v.destroy();
});
check('actual event identity deduplicates repeated deliveries but distinct terrain targets remain distinct', () => {
  const f = fixture(); seed(f); const data = terrain(); f.v.enqueue('phantom-pass-terrain', data); f.v.enqueue('phantom-pass-terrain', data);
  f.v.enqueue('phantom-pass-terrain', terrain(100, [500, 200, 300, 80])); f.v.enqueue('phantom-hit', hit()); f.v.enqueue('phantom-hit', hit()); f.tick(100);
  assert.equal(f.v.records.size, 3); assert.equal(f.v.ownedSprites.length, 5); f.v.destroy();
});
check('late expired interactions do not resurrect and future observations stay queued until world time reaches them', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-hit', hit()); f.tick(1000); assert.equal(f.v.ownedSprites.length, 0);
  f.v.enqueue('phantom-hit', hit()); f.tick(1001); assert.equal(f.v.ownedSprites.length, 0);
  seed(f, 1, -1, 'future', 1001); f.v.enqueue('phantom-parried', hit(1, 1200, 'future')); f.tick(1199); assert.equal(f.v.ownedSprites.length, 0);
  f.tick(1200); assert.equal(f.v.ownedSprites.length, 1); assert.equal(f.v.ownedSprites[0].frame.name, 0); f.v.destroy();
});
check('twelve-sprite budget omits excess terrain and evicts terrain before fresh hit or parry', () => {
  const f = fixture(); seed(f);
  for (let i = 0; i < 7; i++) f.v.enqueue('phantom-pass-terrain', terrain(100, [100 + i * 400, 200, 300, 80]));
  f.tick(100); assert.equal(f.v.ownedSprites.length, 12); assert.equal(f.v.metrics.omittedTerrain, 1);
  f.v.enqueue('phantom-hit', hit()); f.v.enqueue('phantom-parried', hit()); f.tick(100);
  assert.equal(f.v.ownedSprites.length, 12); assert.equal(f.v.metrics.evicted, 1);
  assert(f.v.ownedSprites.some(s => s.phantomInteractionSource.role === 'hit-slash-purple'));
  assert(f.v.ownedSprites.some(s => s.phantomInteractionSource.role === 'parry-sparks'));
  assert.equal(f.v.presentationState().independentParticleEmitters, 0); assert(f.v.metrics.maxOwned <= 12); f.v.destroy();
});
check('even all-contact bursts keep the newest real contact visible while respecting the hard cap', () => {
  const f = fixture({ maxSprites: 99 });
  for (let i = 0; i < 13; i++) { seed(f, i); f.v.enqueue('phantom-hit', hit(i)); }
  f.tick(100); assert.equal(f.v.maxSprites, 12); assert.equal(f.v.ownedSprites.length, 12);
  assert(f.v.ownedSprites.some(s => s.phantomInteractionSource.index === 12)); assert(!f.v.ownedSprites.some(s => s.phantomInteractionSource.index === 0)); f.v.destroy();
});
check('single-strike removal and whole-cast cancellation clear owned art while paused and reject stale replay', () => {
  const f = fixture(); seed(f); seed(f, 1); f.v.enqueue('phantom-hit', hit()); f.v.enqueue('phantom-hit', hit(1)); f.tick(100);
  const old = [...f.v.ownedSprites]; f.s.overviewOpen = true; f.v.remove('test', 0); assert.equal(f.v.ownedSprites.length, 1);
  assert.equal(f.v.enqueue('phantom-release', release()), false); f.v.clearCast('test'); assert.equal(f.v.ownedSprites.length, 0);
  assert.equal(f.v.enqueue('phantom-release', release(2)), false); assert(old.every(s => !s.active)); assert.equal(f.v.queue.length, 0); assert.equal(f.v.releases.size, 0); f.v.destroy();
});
check('clear, R teardown and shutdown are idempotent and leave no sprites or listeners', () => {
  const f = fixture(); seed(f); f.v.enqueue('phantom-hit', hit()); f.tick(100); const old = [...f.v.ownedSprites];
  f.v.clear('restart'); f.v.clear('restart'); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.releases.size, 0); assert.equal(f.v.queue.length, 0);
  f.s.events.emit('shutdown'); f.v.destroy(); assert(f.v.dead); assert(!f.v.ready); assert.equal(f.s.events.listenerCount('shutdown'), 0);
  assert(old.every(s => s.destroyed === 1)); assert.equal(f.v.enqueue('phantom-release', release(0, 1, 'next')), false);
  const next = fixture(); assert(next.v.ready); assert.equal(next.v.ownedSprites.length, 0); assert.equal(next.v.releases.size, 0); next.v.destroy();
});
check('clock rollback, inspection and completed combat clean without canceling the production action', () => {
  for (const cause of ['rollback', 'inspection', 'result']) {
    const f = fixture(); seed(f); f.v.enqueue('phantom-hit', hit()); f.tick(100);
    if (cause === 'rollback') f.tick(99); else { if (cause === 'inspection') f.s.inspection = true; else f.s.encounter.result = 'won'; f.tick(100); }
    assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.s.encounter.pressure.arsenal.action, f.action); assert(f.action.released && !f.action.done); f.v.destroy();
  }
});
check('preview reads actual events only and leaves all approved sources, rules and asset contracts untouched', () => {
  protectedPaths.forEach((file, index) => assert.equal(digest(readFileSync(resolve(ROOT, file))), protectedHashes[index], file));
  const source = readFileSync(resolve(ROOT, 'src/Systems/vfx/PhantomInteractionPreview.js'), 'utf8');
  assert(!/https?:\/\/|setTimeout|setInterval|\.anims\.play|\.physics|\.add\.graphics|\.setVelocity|\.damage\(/.test(source));
  const f = fixture(); seed(f); f.v.enqueue('phantom-hit', Object.freeze(hit())); f.v.enqueue('phantom-parried', Object.freeze(hit())); f.tick(100);
  assert.equal(f.s.encounter.pressure.arsenal.action, f.action); assert(f.action.released && !f.action.done && f.action.hp === 2000); f.v.destroy();
});
console.log(`Phantom interaction preview: ${passed} PASS, ${failures.length} FAIL (pure asset/contract/clock tests; not browser or visual approval)`);
if (failures.length) process.exitCode = 1;

