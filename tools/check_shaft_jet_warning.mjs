import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import ShaftJetWarningEffects, { shaftJetWarningPhase, shaftJetWarningFloors, shaftJetWarningOrigin, shaftJetWarningRecolor, SHAFT_JET_WARNING_VARIANTS } from '../src/Systems/vfx/ShaftJetWarningEffects.js';
import ShaftJetSteamPresentation from '../src/Systems/vfx/ShaftJetSteamPresentation.js';
import { SHAFT_JET_TUNING } from '../src/Systems/full-port/FullPortShaftJet.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

// This is a presentation fixture. Formal-map player input and screenshots are
// checked separately; passing these assertions is not gameplay/art approval.
const ID = 'skill.shaft-jet', SCALE = 25 / 12, ROOT = 'assets/vfx/skills/shaft-jet', NOZZLE = 'generated-nozzle-warning-static';
const manifest = validatePackage(JSON.parse(readFileSync(new URL('../' + ROOT + '/manifest.json', import.meta.url), 'utf8')));
const sheets = new Map(manifest.sheets.map(s => [sheetKey(ID, s.id), s]));
// Exact runtime warning scope: old pressure-base-grate is archived; only the
// generated warning mouth is used. Steam/hot/cold states remain opt-in.
const WARNING_SHEETS = [NOZZLE, 'pressure-base-ripple', 'pressure-front-line',
  'pressure-graphic-edge-left', 'pressure-graphic-arrow-up', 'pressure-graphic-edge-dashed',
  'pressure-graphic-corner-top-left', 'pressure-steam-front', 'pressure-steam-leak', 'pressure-steam-fragments'];
const warningKeys = new Set(WARNING_SHEETS.map(id => sheetKey(ID, id)));
const variants = new Map(Object.keys(SHAFT_JET_WARNING_VARIANTS).map(id => [id, packageKey(ID) + ':variant:' + id]));
const textureSpecs = new Map([...sheets, ...Object.entries(SHAFT_JET_WARNING_VARIANTS).map(([id, definition]) => [variants.get(id), manifest.sheets.find(s => s.id === definition.sheet)])]);
const near = (a, b, label = '') => assert(Math.abs(a - b) < 1e-6, `${label}: ${a} != ${b}`);
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
// Follow the imported producer: legacy bottomOffset=40; current floor-top event omits it.
const ORIGIN_OFFSET = SHAFT_JET_TUNING.bottomOffset ?? 0;
assert([0, 40].includes(ORIGIN_OFFSET), 'Unexpected producer origin offset needs an explicit fixture review');
console.log('NOTE: origin fixture effective bottomOffset=' + ORIGIN_OFFSET + ', fieldPresent=' + Object.hasOwn(SHAFT_JET_TUNING, 'bottomOffset'));
const column = (id = 'a', patch = {}) => ({ id, x: 5000, width: 180, bottomY: 4000, topY: 2500, ...patch });
let passed = 0;
const failed = [];
globalThis.Phaser = { BlendModes: { ADD: 'add', MULTIPLY: 'multiply' } };

function fixture(options = {}) {
  const events = new EventEmitter(), loadEvents = new EventEmitter(), cache = new Map([[packageKey(ID), structuredClone(options.manifest ?? manifest)]]);
  const log = { sprites: [], loads: [], ignored: [], forbidden: [] };
  const forbid = name => (...args) => { log.forbidden.push({ name, args }); throw Error('Forbidden presentation operation: ' + name); };
  const solids = freeze(options.solids || [[4500, 2750, 1000, 60], [4500, 3300, 1000, 60], [4500, 4000, 1000, 60]]);
  const scene = {
    events, encounter: { clock: 1000 }, inspection: false, overviewOpen: false, exporting: false,
    sys: { isPaused: () => false, isActive: () => true },
    cameras: { main: { zoom: .48, worldView: options.worldView ?? { x: 3500, y: 1500, width: 4000, height: 3000 } } },
    arena: { solidRects: solids, platformRects: freeze([[4400, 3100, 1200, 40]]) },
    cache: { json: { exists: key => cache.has(key), get: key => cache.get(key) }, audio: { exists: () => false } },
    textures: { exists: key => sheets.has(key) },
    load: { spritesheet(key, file, grid) { log.loads.push({ key, file, grid }); }, json: forbid('load.json'), once(key, fn) { assert.equal(key, 'complete', 'Cached loading only subscribes the actual Loader complete event'); loadEvents.once(key, fn); }, audio: forbid('load.audio') },
    uiCamera: { ignore: sprite => log.ignored.push(sprite) },
    add: {
      sprite(x, y, key, frame = 0) {
        assert(textureSpecs.has(key), 'Only approved pressure-warning textures may render');
        const sprite = { x, y, key, frame, active: true, visible: true, alpha: 1, depth: 0, rotation: 0,
          originX: .5, originY: .5, scaleX: 1, scaleY: 1, flipX: false, crop: null, tint: null, tintFill: false, destroyCalls: 0,
          setTexture(key, frame = 0) { assert(textureSpecs.has(key)); this.key = key; this.frame = frame; return this; },
          setPosition(x, y) { assert([x, y].every(Number.isFinite)); this.x = x; this.y = y; return this; },
          setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; },
          setScale(x, y = x) { near(x, SCALE, 'native X'); near(y, SCALE, 'native Y'); this.scaleX = x; this.scaleY = y; return this; },
          setFlipX(value) { this.flipX = value; return this; },
          setVisible(value) { this.visible = value; return this; },
          setAlpha(value) { assert(Number.isFinite(value) && value >= 0 && value <= 1); this.alpha = value; return this; },
          setFrame(value) { assert(Number.isInteger(value) && value >= 0 && value < textureSpecs.get(this.key).frameCount); this.frame = value; return this; },
          setDepth(value) { this.depth = value; return this; },
          setTint(value) { this.tint = value; this.tintFill = false; return this; },
          setTintFill(value) { this.tint = value; this.tintFill = true; return this; },
          clearTint() { this.tint = null; this.tintFill = false; return this; },
          setCrop(x, y, width, height) { this.crop = x === undefined ? null : { x, y, width, height }; return this; },
          setBlendMode(value) { assert.equal(value, 'normal'); return this; },
          setDisplaySize: forbid('sprite.setDisplaySize'), setSize: forbid('sprite.setSize'), setRotation: forbid('sprite.setRotation'), play: forbid('sprite.play'),
          destroy() { assert(this.active, 'Owned sprites must not be destroyed twice'); this.active = false; this.visible = false; this.destroyCalls++; }
        };
        log.sprites.push(sprite); return sprite;
      },
      graphics: forbid('add.graphics'), particles: forbid('add.particles'), image: forbid('add.image'), rectangle: forbid('add.rectangle')
    },
    tweens: { add: forbid('tweens.add') }, time: { addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') },
    get physics() { return forbid('scene.physics')(); }, get player() { return forbid('scene.player')(); }, get facilities() { return forbid('scene.facilities')(); }
  };
  const assets = new VfxAssetPackage(scene, ID), driver = new ShaftJetWarningEffects(scene, { assets, review: options.review === true, variants });
  return { scene, assets, driver, events, log, solids,
    warning(columns = [column()], patch = {}) { const data = freeze({ castId: 'cast-a', warningMs: 1800, columns, ...patch }); events.emit('shaft-jet-warning', data); return data; },
    at(now) { scene.encounter.clock = now; events.emit('postupdate'); },
    sprites(id) { return driver.ownedSprites.filter(s => s.active && s.visible && (!id || textureSpecs.get(s.key)?.id === id)); },
    cleanup() { driver.destroy(); }
  };
}
function check(name, fn) {
  let f;
  try { f = fixture(); fn(f); assert.deepEqual(f.log.forbidden, []); passed++; console.log('PASS: ' + name); }
  catch (error) { failed.push(name); console.error('FAIL: ' + name + '\n' + error.stack); }
  finally { f?.cleanup(); }
}
function snapshot(f) {
  return f.driver.ownedSprites.map(s => ({ key: s.key, frame: s.frame, active: s.active, visible: s.visible,
    x: s.x, y: s.y, originX: s.originX, originY: s.originY, flipX: s.flipX, alpha: s.alpha,
    tint: s.tint, tintFill: s.tintFill, crop: s.crop && { ...s.crop }, depth: s.depth }));
}
function nativeBounds(s) {
  const spec = textureSpecs.get(s.key), c = s.crop ?? { x: 0, y: 0, width: spec.frameWidth, height: spec.frameHeight };
  assert([c.x, c.y, c.width, c.height].every(Number.isFinite));
  assert(c.x >= -1e-6 && c.y >= -1e-6 && c.width > 0 && c.height > 0, 'Positive crop within native texture');
  assert(c.x + c.width <= spec.frameWidth + 1e-6 && c.y + c.height <= spec.frameHeight + 1e-6, 'Crop does not read outside a frame');
  near(s.scaleX, SCALE); near(s.scaleY, SCALE);
  const x = s.flipX ? spec.frameWidth - c.x - c.width : c.x;
  const left = s.x + (x - s.originX * spec.frameWidth) * SCALE;
  const top = s.y + (c.y - s.originY * spec.frameHeight) * SCALE;
  return { left, right: left + c.width * SCALE, top, bottom: top + c.height * SCALE, ...c };
}

check('the formal package is approved/authorized and excludes rejected rectangle sheets', () => {
  assert.equal(manifest.status, 'user-approved'); assert.equal(manifest.authorizedForCoreIntegration, true);
  assert.equal(manifest.authorization, '已授权交给核心接入');
  assert.equal(manifest.sheets.length, 22); assert.equal(manifest.sheets.reduce((n, s) => n + s.frameCount, 0), 116);
  const pressureSheets = manifest.sheets.filter(s => s.id.startsWith('pressure-'));
  assert.equal(pressureSheets.length, 10); assert.equal(pressureSheets.reduce((n, s) => n + s.frameCount, 0), 33);
  for (const s of pressureSheets) {
    assert.match(s.id, /^pressure-/); assert.equal(s.stretch, 'none');
    assert.deepEqual(s.scale, { numerator: 25, denominator: 12 }); assert.equal(s.blendMode, 'normal');
    assert(!/draft|source|flat|rectangle|solid|steam-warning/.test(s.file), 'No historical rejected or unapproved source loaded');
    const png = readFileSync(new URL('../' + ROOT + '/' + s.file, import.meta.url));
    assert(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
    assert.equal(png.readUInt32BE(16), s.frameWidth * s.columns); assert.equal(png.readUInt32BE(20), s.frameHeight * s.rows);
  }
});
check('cached default preload queues only the ten used warning sheets,without eruption/hot/cold/archive metal', f => {
  f.scene.textures.exists = () => false;
  ShaftJetWarningEffects.preload(f.scene);
  assertWarningLoads(f.log.loads);
});

function assertWarningLoads(loads) {
  assert.equal(loads.length, 10); assert.deepEqual(new Set(loads.map(v => v.key)), warningKeys);
  for (const entry of loads) {
    const sheet = sheets.get(entry.key); assert(sheet); assert.equal(entry.file, ROOT + '/' + sheet.file);
    assert.deepEqual(entry.grid, {frameWidth:sheet.frameWidth,frameHeight:sheet.frameHeight,startFrame:0,endFrame:sheet.frameCount-1});
    assert(!/eruption-|generated-nozzle-(?:cool-)?static|pressure-base-grate/.test(entry.file), 'Default warning cannot load disabled steam states or archived metal');
  }
}
function loadingFixture(cached = false) {
  const json = new Map(cached ? [[packageKey(ID), manifest]] : []), textures = new Set();
  const loads = [], jsonLoads = [], load = new EventEmitter();
  load.spritesheet = (key, file, grid) => {assert(!loads.some(v => v.key === key), 'One native sheet request per Loader batch');loads.push({key,file,grid});};
  load.json = (key, file) => {assert(!jsonLoads.some(v => v.key === key), 'One manifest request per Loader batch');jsonLoads.push({key,file});};
  load.audio = () => {throw Error('This package has no audio requests');};
  const scene = {load, textures:{exists:key=>textures.has(key)},cache:{json:{exists:key=>json.has(key),get:key=>json.get(key)},audio:{exists:()=>false}}};
  return {scene,loads,jsonLoads,load,textures,
    deliver(){json.set(packageKey(ID),manifest);load.emit('filecomplete-json-'+packageKey(ID),packageKey(ID),'json',manifest);},
    complete(){for(const entry of loads)textures.add(entry.key);load.emit('complete');}
  };
}
check('cold default preload validates JSON then queues exactly the same ten authorized warning textures', () => {
  const f = loadingFixture(); ShaftJetWarningEffects.preload(f.scene);
  assert.equal(f.loads.length,0); assert.deepEqual(f.jsonLoads,[{key:packageKey(ID),file:ROOT+'/manifest.json'}]);
  f.deliver();assertWarningLoads(f.loads);assert.equal(f.load.listenerCount('filecomplete-json-'+packageKey(ID)),0);f.complete();
  assert.equal(f.load.listenerCount('complete'),0);
});
check('cold default plus explicit Steam opt-in shares one manifest and expands to22 native sheets without duplicate requests', () => {
  const f = loadingFixture(); ShaftJetWarningEffects.preload(f.scene); ShaftJetSteamPresentation.preload(f.scene);
  assert.equal(f.jsonLoads.length,1); assert.equal(f.loads.length,0);f.deliver();
  assert.equal(f.loads.length,22);assert.deepEqual(new Set(f.loads.map(v=>v.key)),new Set(sheets.keys()));
  assert.deepEqual(new Set(f.loads.slice(0,10).map(v=>v.key)),warningKeys);
  ShaftJetWarningEffects.preload(f.scene);ShaftJetSteamPresentation.preload(f.scene);assert.equal(f.loads.length,22);
  f.complete();ShaftJetWarningEffects.preload(f.scene);ShaftJetSteamPresentation.preload(f.scene);assert.equal(f.loads.length,22);
});
check('cached default expands to22 only after explicit Steam opt-in and loaded textures are never requeued', () => {
  const f = loadingFixture(true);ShaftJetWarningEffects.preload(f.scene);assertWarningLoads(f.loads);
  f.complete();ShaftJetSteamPresentation.preload(f.scene);assert.equal(f.jsonLoads.length,0);assert.equal(f.loads.length,22);
  assert.deepEqual(new Set(f.loads.map(v=>v.key)),new Set(sheets.keys()));f.complete();
  ShaftJetWarningEffects.preload(f.scene);ShaftJetSteamPresentation.preload(f.scene);assert.equal(f.loads.length,22);
});
check('three heights and mixed widths render with native scale and valid tail crops', f => {
  f.warning([column('short', { x: 4500, width: 180, topY: 3250 }), column('mid', { x: 5000, width: 200, topY: 2875 }), column('tall', { x: 5500, width: 180, topY: 2500 })]);
  f.at(1720);
  assert(f.sprites().length > 0, 'Warning events must create approved art');
  for (const s of f.sprites()) { nativeBounds(s); assert(f.log.ignored.includes(s), 'World effects are excluded from the UI camera'); }
  assert(f.sprites().some(s => { const spec = textureSpecs.get(s.key); return s.crop && (s.crop.width < spec.frameWidth || s.crop.height < spec.frameHeight); }), 'Variable dimensions use real partial frame crops');
});
check('right-hand edge, dashed edge and top corner mirror their asymmetric pivots', f => {
  f.warning(); f.at(1720);
  for (const id of ['pressure-graphic-edge-left', 'pressure-graphic-edge-dashed', 'pressure-graphic-corner-top-left']) {
    const spec = f.assets.sheets.get(id), all = f.sprites(id);
    assert(all.some(s => s.flipX), id + ' has a mirrored right counterpart');
    assert(all.some(s => !s.flipX), id + ' has a left counterpart');
    for (const s of all) {
      near(s.originX, (s.flipX ? spec.frameWidth - spec.pivot.x : spec.pivot.x) / spec.frameWidth, id + ' mirrored registration');
      near(s.originY, spec.pivot.y / spec.frameHeight, id + ' fixed Y registration'); nativeBounds(s);
    }
  }
});

function record(f, id = 'a', cast = 'cast-a') {
  return [...f.driver.records.values()].find(r => r.castId === cast && r.columnId === id);
}
function spec(f, name, id = 'a', cast = 'cast-a') {
  const r = record(f, id, cast); assert(r, 'Independent column record exists');
  return f.driver.specifications(r, f.scene.encounter.clock, null).filter(s => s.key === name || s.key.startsWith(name + ':'));
}
check('real warning duration drives the rise, heat stages, exact final top and bounded inset', f => {
  f.warning();
  const c = record(f).column;let previousAlpha=-1,previousHeat=-1;
  for (const [age, expectedHeat] of [[0, 0], [400, 1], [800, 2], [1200, 3], [1600, 3]]) {
    f.at(1000 + age);
    const nozzle=spec(f,'grate-0')[0];assert.equal(nozzle.frame,0,'Static nozzle uses authored single frame');
    assert(nozzle.alpha>=previousAlpha,'Nozzle brightness grows with real warning progress');if(expectedHeat>previousHeat)assert(nozzle.alpha>previousAlpha);
    previousAlpha=nozzle.alpha;previousHeat=expectedHeat;
    const front = spec(f, 'front-0')[0];
    if (age === 0) near(front.rect.top, c.bottomY, 'Entry front begins at bottom');
    if (age === 1600) near(front.rect.top, c.topY, 'Reached top at the start of the final 200ms');
  }
  for (const age of [0, 800, 1599, 1600, 1679, 1680, 1700, 1799, 1800, 3000]) {
    const phase = shaftJetWarningPhase(age, 1800);
    assert(phase.insetPx >= 0 && phase.insetPx <= 4, 'Maximum inward movement is four source/canvas pixels');
    assert.equal(phase.flash, age >= 1600 && age < 1680, 'Flash lasts only the first 80ms of the existing final window');
  }
  f.at(2800);
  assert.equal(f.driver.records.size,0,'Real warning deadline removes visual metal even if erupt delivery was missed');
  assert.equal(f.driver.ownedSprites.length,0,'Expired warning has no residual lid and never prolongs core timing');
});
check('shorter actual countdown changes pressure phase without adding warning time', f => {
  f.warning([column('slow', { x: 4500 })]);
  f.warning([column('fast', { x: 5500 })], { castId: 'cast-b', warningMs: 1000 });
  f.at(1500);
  const slow=spec(f,'grate-0','slow')[0],fast=spec(f,'grate-0','fast','cast-b')[0];assert.equal(slow.frame,0);assert.equal(fast.frame,0);
  assert(fast.alpha>slow.alpha,'Shorter true countdown heats its same static nozzle faster');
  f.at(1800); near(spec(f, 'front-0', 'fast', 'cast-b')[0].rect.top, 2500);
  assert(spec(f, 'front-0', 'slow')[0].rect.top > 2500, 'The longer warning continues its own real ramp');
});
check('the final white flash recolors original sparse artwork without filling the column', f => {
  f.warning(); f.at(2600);
  const line = f.sprites('pressure-front-line')[0];
  assert.equal(line.key, variants.get('front-flash')); assert.equal(line.tint, null); assert(line.alpha <= .78);
  assert(f.sprites('pressure-graphic-edge-left').every(s => s.key === variants.get('edge-flash') && s.tint === null));
  for (const s of f.sprites()) assert(textureSpecs.has(s.key), 'Only recolored original sparse textures may render');
  f.at(2680);
  assert.notEqual(f.sprites('pressure-front-line')[0].key, variants.get('front-flash'), 'White flash clears at 80ms');
});
check('pressure front width uses contiguous cropped native tiles, never scale to fit', f => {
  for (const width of [180, 200, 315]) {
    f.warning([column('a', { width })]); f.at(2500);
    const spans = f.sprites('pressure-front-line').map(nativeBounds).sort((a, b) => a.left - b.left);
    assert(spans.length > 0); near(spans[0].left, 5000 - width / 2);
    for (let i = 1; i < spans.length; i++) near(spans[i - 1].right, spans[i].left, 'Native line tiles do not gap or overlap');
    near(spans.at(-1).right, 5000 + width / 2);
  }
});
check('floor patches use current intersected top faces, with duplicates/bounds rejected and six-point limit', f => {
  const c = column(), rectangles = freeze([
    [4900, 3900, 200, 30], [4950, 3900, 300, 30], // One physical level, not two overlapping copies.
    [4800, 3500, 400, 60], [4800, 3200, 400, 60], [4800, 2900, 400, 60],
    [4800, 2800, 400, 60], [4800, 2700, 400, 60], [4800, 2600, 400, 60],
    [5200, 3000, 100, 60], [4800, 2400, 400, 60], [4800, 4100, 400, 60],
    [4800, 3000, -1, 60], [NaN, 3000, 400, 60]
  ]);
  const before = structuredClone(rectangles), points = shaftJetWarningFloors(c, rectangles);
  assert.equal(points.length, 6); assert.equal(new Set(points.map(p => p.y)).size, 6);
  assert.equal(points[0].y, 3900, 'Nearest actual bottom surface anchors the pressure base');
  assert(points.every(p => p.x >= p.left && p.x <= p.right && p.y >= c.topY && p.y <= c.bottomY));
  assert.deepEqual(rectangles, before, 'Read-only surface inspection never mutates collision data');
  assert.deepEqual(shaftJetWarningFloors(c, [[6000, 3000, 400, 60]]), [], 'No invented grate when there is no intersected floor');
  assert.deepEqual(shaftJetWarningFloors(c, [{ x: 4910, y: 3200, width: 90, height: 40 }]).map(p => p.y), [3200]);
});
check('weak leakage only appears after the pressure front reaches an actual floor', f => {
  f.warning(); f.at(1000);
  assert.equal(f.sprites('pressure-steam-leak').length, 0);
  f.at(1800);
  const leaks = f.sprites('pressure-steam-leak');
  assert.equal(leaks.length, 1, 'Only the reached intermediate floor emits weak leakage');
  near(leaks[0].y, 3300);
  const grate = spec(f, 'grate-0')[0];
  assert.equal(f.sprites(NOZZLE).length,1,'Only the starting lid; reached floors emit fog without metal');
  near(grate.x,5000,'Starting metal stays locked; only crossing vapor may animate');
  assert(f.solids.every(Object.isFrozen)); assert(f.solids.every(row => [2750, 3300, 4000].includes(row[1])));
});
check('current terrain changes refresh visual patches without editing collision or retaining removed-floor leakage', f => {
  f.warning(); f.at(2500);
  assert(f.sprites('pressure-steam-leak').some(s => s.y === 3300));
  f.scene.arena.solidRects = freeze([[4500, 2750, 1000, 60], [4500, 4000, 1000, 60]]);
  f.at(2520);
  assert(f.sprites('pressure-steam-leak').every(s => s.y !== 3300), 'Removed actual floor loses its corresponding visual emitter');
});
check('erupt clears only the named column while end cleans the entire matching group', f => {
  f.warning([column('a', { x: 4500 }), column('b', { x: 5000 }), column('c', { x: 5500 })]);
  f.warning([column('other', { x: 6100 })], { castId: 'cast-b' }); f.at(2000);
  const aSprites = [...record(f, 'a').sprites.values()], otherSprites = [...record(f, 'other', 'cast-b').sprites.values()];
  f.events.emit('shaft-jet-erupt', { castId: 'cast-a', columnId: 'a', riseSpeed: 3000 });
  assert(!record(f, 'a')); assert(record(f, 'b') && record(f, 'c'));
  assert(aSprites.every(s => !s.active && s.destroyCalls === 1));
  f.events.emit('shaft-jet-end', { castId: 'cast-a', reason: 'complete' });
  assert(!record(f, 'b') && !record(f, 'c')); assert(record(f, 'other', 'cast-b'));
  assert(otherSprites.every(s => s.active), 'Another cast retains its own warning objects');
  f.events.emit('shaft-jet-end', { castId: 'cast-b', reason: 'cancel' });
  assert.equal(f.driver.ownedSprites.length, 0); assert.equal(f.driver.records.size, 0);
  assert(f.log.sprites.every(s => !s.active));
});
check('duplicate delivery replaces one cast safely and does not mutate authoritative payloads', f => {
  const payload = f.warning([column('a')]), before = structuredClone(payload);
  f.at(2000); const old = [...f.driver.ownedSprites];
  f.events.emit('shaft-jet-warning', payload);
  assert.equal(f.driver.records.size, 1); assert(old.every(s => !s.active && s.destroyCalls === 1));
  assert.deepEqual(payload, before); assert(f.driver.ownedSprites.every(s => !old.includes(s)));
});
check('invalid dimensions, duplicate IDs and over-four delivery cannot create unbounded columns', f => {
  f.warning([column('bad', { width: 0 }), column('bad2', { topY: 5000 }), column('ok'), column('ok')]);
  assert.equal(f.driver.records.size, 1); assert(record(f, 'ok'));
  f.warning(Array.from({ length: 8 }, (_, i) => column('c' + i, { x: 4000 + i * 300 })));
  assert.equal(f.driver.records.size, 4);
  const before = snapshot(f); f.events.emit('shaft-jet-warning', { castId: 'invalid', warningMs: NaN, columns: [column()] });
  assert.deepEqual(snapshot(f), before, 'Bad timing does not replace live effects');
});
check('four columns stay within six fragment patches/column, 72 internal clusters and 512 owned objects', f => {
  f.scene.arena.solidRects = freeze(Array.from({ length: 12 }, (_, i) => [3500, 4000 - i * 150, 4000, 50]));
  f.warning(Array.from({ length: 4 }, (_, i) => column('c' + i, { x: 4100 + i * 500, topY: 2200, width: 200 })));
  for (const age of [0, 400, 800, 1200, 1600, 1700, 1799]) {
    f.at(1000 + age);
    const fragments = f.sprites('pressure-steam-fragments'); assert(fragments.length <= 24);
    assert(fragments.length * 3 <= 72, 'Each authored patch contains no more than three internal fragment clusters');
    assert(f.driver.ownedSprites.length <= 512);
    for (const r of f.driver.records.values()) {
      assert([...r.sprites.keys()].filter(k => k.startsWith('grate-')).length <= 1);
      assert([...r.sprites.keys()].filter(k => k.startsWith('fragments-')).length <= 6);
    }
  }
});
check('object-budget culling retains critical boundary/front art on extreme-height input', f => {
  f.scene.cameras.main.worldView = { x: 0, y: 0, width: 20000, height: 100000 };
  f.scene.arena.solidRects = freeze([[0, 99999, 20000, 50]]);
  f.warning(Array.from({ length: 4 }, (_, i) => column('c' + i, { x: 1000 + i * 1000, topY: 0, bottomY: 99999 })));
  f.at(2600);
  assert(f.driver.ownedSprites.length <= 512);
  assert(f.sprites('pressure-front-line').length > 0, 'Pressure front remains visible under object pressure');
  assert(f.sprites('pressure-graphic-corner-top-left').length > 0, 'Critical top boundary remains visible');
});
check('view culling removes offscreen art and restores it at the same authoritative phase', f => {
  f.warning(); f.at(2000); const old = [...f.driver.ownedSprites];
  f.scene.cameras.main.worldView = { x: 100000, y: 100000, width: 4000, height: 2000 }; f.at(2100);
  assert.equal(f.driver.ownedSprites.length, 0); assert(old.every(s => !s.active)); assert.equal(f.driver.records.size, 1);
  f.scene.cameras.main.worldView = { x: 3500, y: 1500, width: 4000, height: 3000 }; f.at(2200);
  assert(f.driver.ownedSprites.length > 0); assert.equal(spec(f, 'grate-0')[0].frame, 0);
});
check('M overview, exporting and scene pause freeze every owned visual transform/frame', f => {
  f.warning(); f.at(2000);
  for (const flag of ['overviewOpen', 'exporting', 'scenePaused']) {
    const before = snapshot(f);
    if (flag === 'scenePaused') f.scene.sys.isPaused = () => true; else f.scene[flag] = true;
    f.at(f.scene.encounter.clock + 100);
    assert.deepEqual(snapshot(f), before, flag + ' freezes presentation');
    if (flag === 'scenePaused') f.scene.sys.isPaused = () => false; else f.scene[flag] = false;
    f.at(f.scene.encounter.clock);
  }
});
check('R clock rollback and shutdown clear all objects and only owned listeners', f => {
  const external = () => {}; f.events.on('postupdate', external);
  f.warning(); f.at(2200); const old = [...f.driver.ownedSprites]; f.at(0);
  assert.equal(f.driver.records.size, 0); assert(old.every(s => !s.active && s.destroyCalls === 1));
  f.warning(); const second = [...f.driver.ownedSprites]; f.events.emit('shutdown');
  assert.equal(f.driver.ownedSprites.length, 0); assert(second.every(s => !s.active && s.destroyCalls === 1));
  assert(f.events.listeners('postupdate').includes(external));
  assert.equal(f.events.listenerCount('shaft-jet-warning'), 0); assert.equal(f.events.listenerCount('shaft-jet-erupt'), 0); assert.equal(f.events.listenerCount('shaft-jet-end'), 0);
  f.driver.destroy(); assert(second.every(s => s.destroyCalls === 1), 'Shutdown/destroy remain idempotent');
});
check('inspection and encounter result clear production warnings without spawning gameplay objects', f => {
  f.warning(); f.scene.inspection = true; f.at(1500); assert.equal(f.driver.ownedSprites.length, 0);
  f.scene.inspection = false; f.warning(); f.scene.encounter.result = 'victory'; f.at(1600); assert.equal(f.driver.ownedSprites.length, 0);
  f.warning(); assert.equal(f.driver.records.size, 0, 'Finished encounter cannot acquire new pressure warnings');
});

check('actual one-way and solid top faces are included through arena.allRects, without collider writes', f => {
  f.scene.arena.allRects = freeze([...f.scene.arena.solidRects, ...f.scene.arena.platformRects]);
  f.warning(); f.at(2500);
  assert.equal(f.sprites(NOZZLE).length,1,'Only the initial lid is metal');
  assert(f.sprites(NOZZLE).every(s=>s.y===4000),'Traversed one-way platform receives vapor and never a second lid');
  assert(f.sprites('pressure-steam-leak').some(s => s.y === 3100));
  assert(Object.isFrozen(f.scene.arena.platformRects));
  assert.deepEqual(f.scene.arena.platformRects, [[4400, 3100, 1200, 40]]);
});
check('terrain-free columns have no floating starting lid or invented weak-leak source', f => {
  f.scene.arena.allRects = []; f.scene.arena.solidRects = [];
  f.warning(); f.at(2700);
  assert.equal(f.sprites(NOZZLE).length,0);
  assert.equal(f.sprites('pressure-base-ripple').length,0);
  assert.equal(f.sprites('pressure-steam-leak').length, 0);
  assert(f.sprites('pressure-graphic-edge-left').length > 0);
});
check('unapproved delivery cannot enter production merely by having all ten sheet names', () => {
  const unapproved = structuredClone(manifest); unapproved.authorizedForCoreIntegration = false;
  const f = fixture({ manifest: unapproved });
  try { f.warning(); f.at(2700); assert.equal(f.driver.ownedSprites.length, 0); assert.equal(f.driver.records.size, 0); }
  finally { f.cleanup(); }
});
check('disabled patch limits and a missing camera rectangle remain finite and empty/safe', f => {
  assert.deepEqual(shaftJetWarningFloors(column(), f.solids, 0), []);
  assert.deepEqual(shaftJetWarningFloors(column(), f.solids, NaN), []);
  f.scene.cameras.main.worldView = null;
  f.warning(); f.at(2400);
  assert(f.driver.ownedSprites.length > 0 && f.driver.ownedSprites.length <= 512);
  for (const s of f.sprites()) nativeBounds(s);
});
check('explicit review presentation may render in inspection, but cancel still cleans every object', () => {
  const f = fixture({ review: true });
  try {
    f.scene.inspection = true; f.warning(); f.at(2300); assert(f.driver.ownedSprites.length > 0);
    f.events.emit('shaft-jet-end', { castId: 'cast-a', reason: 'cancel' });
    assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
  } finally { f.cleanup(); }
});
function rgbaPng(id) {
  const s = manifest.sheets.find(s => s.id === id), bytes = readFileSync(new URL('../' + ROOT + '/' + s.file, import.meta.url));
  const compressed = []; let header;
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(at), kind = bytes.toString('ascii', at + 4, at + 8), data = bytes.subarray(at + 8, at + 8 + length);
    if (kind === 'IHDR') header = data; if (kind === 'IDAT') compressed.push(data);
    at += length + 12; if (kind === 'IEND') break;
  }
  assert.equal(header[8], 8); assert.equal(header[9], 6, 'Actual approved PNG stores RGBA'); assert.equal(header[12], 0);
  const width = header.readUInt32BE(0), height = header.readUInt32BE(4), stride = width * 4;
  const raw = inflateSync(Buffer.concat(compressed)), rgba = new Uint8ClampedArray(stride * height);
  const paeth = (a, b, c) => { const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c); return da <= db && da <= dc ? a : db <= dc ? b : c; };
  assert.equal(raw.length, (stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const offset = y * (stride + 1), filter = raw[offset]; assert(filter >= 0 && filter <= 4);
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x, a = x >= 4 ? rgba[at - 4] : 0, b = y ? rgba[at - stride] : 0, c = y && x >= 4 ? rgba[at - stride - 4] : 0;
      const prediction = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c);
      rgba[at] = (raw[offset + 1 + x] + prediction) & 255;
    }
  }
  return { width, height, rgba };
}
check('RGBA palette variants keep exact authored alpha and transparency, rather than flattening multi-color art', () => {
  for (const [id, definition] of Object.entries(SHAFT_JET_WARNING_VARIANTS)) {
    const input = rgbaPng(definition.sheet), before = new Uint8ClampedArray(input.rgba), recolored = shaftJetWarningRecolor(input.rgba, definition.palette);
    assert.deepEqual(input.rgba, before, 'Recolor never writes the approved source pixels');
    assert.equal(recolored.length, input.rgba.length);
    const colors = new Set();
    for (let i = 0; i < recolored.length; i += 4) {
      assert.equal(recolored[i + 3], before[i + 3], id + ' preserves every alpha byte');
      if (!before[i + 3]) { assert.deepEqual(recolored.subarray(i, i + 4), before.subarray(i, i + 4)); continue; }
      const hex = recolored[i] * 65536 + recolored[i + 1] * 256 + recolored[i + 2];
      assert(definition.palette.includes(hex), id + ' visible colors remain in the approved preview palette'); colors.add(hex);
    }
    if (id === 'edge-hot' || id === 'edge-danger') assert(colors.size >= 2, id + ' keeps its multi-color authored shade structure');
  }
  const sample = new Uint8ClampedArray([254, 246, 229, 128, 247, 67, 32, 192, 9, 8, 7, 0]);
  assert.deepEqual([...shaftJetWarningRecolor(sample, [0xfff4e0, 0xff4c20])], [255, 244, 224, 128, 255, 76, 32, 192, 9, 8, 7, 0], 'Known near-white/red pixels choose the nearest shade while transparent hidden RGB stays exact');
});
check('production creates and reuses nine original-alpha canvas variants without editing or reloading PNGs', f => {
  const savedDocument = globalThis.document, cached = new Map(), built = [];
  const originals = new Map(manifest.sheets.map(s => [sheetKey(ID, s.id), rgbaPng(s.id)]));
  const sourceBefore = new Map([...originals].map(([key, source]) => [key, new Uint8ClampedArray(source.rgba)]));
  globalThis.document = { createElement(tag) {
    assert.equal(tag, 'canvas');
    const canvas = { width: 0, height: 0, pixels: null };
    const context = { source: null,
      drawImage(source, x, y) { assert.equal(x, 0); assert.equal(y, 0); this.source = source; },
      getImageData(x, y, width, height) {
        assert.equal(x, 0); assert.equal(y, 0); assert.equal(width, this.source.width); assert.equal(height, this.source.height);
        return { data: new Uint8ClampedArray(this.source.rgba) };
      },
      putImageData(image, x, y) { assert.equal(x, 0); assert.equal(y, 0); canvas.pixels = new Uint8ClampedArray(image.data); }
    };
    canvas.getContext = () => context; return canvas;
  } };
  f.scene.textures = {
    exists: key => originals.has(key) || cached.has(key),
    get: key => ({ getSourceImage: () => originals.get(key) }),
    addCanvas(key, canvas) {
      assert(!cached.has(key), 'No duplicate canvas texture creation'); cached.set(key, canvas); built.push(key);
      return { add(frame, source, x, y, width, height) { assert.deepEqual([frame, source, x, y, width, height], [0, 0, 0, 0, canvas.width, canvas.height]); } };
    }
  };
  const host = { s: f.scene, assets: f.assets };
  try {
    const first = ShaftJetWarningEffects.prototype.prepareVariants.call(host);
    assert.equal(first.size, 9); assert.equal(built.length, 9);
    for (const [id, definition] of Object.entries(SHAFT_JET_WARNING_VARIANTS)) {
      const source = originals.get(sheetKey(ID, definition.sheet)), canvas = cached.get(first.get(id));
      assert.equal(canvas.width, source.width); assert.equal(canvas.height, source.height);
      assert.deepEqual(canvas.pixels, shaftJetWarningRecolor(source.rgba, definition.palette));
      assert.deepEqual(source.rgba, sourceBefore.get(sheetKey(ID, definition.sheet)));
    }
    const second = ShaftJetWarningEffects.prototype.prepareVariants.call(host);
    assert.deepEqual([...second], [...first]); assert.equal(built.length, 9, 'Second skill/scene instance reuses the cache');
    assert.equal(f.log.loads.length, 0, 'Derived palettes do not load alternative or unapproved material');
  } finally { if (savedDocument === undefined) delete globalThis.document; else globalThis.document = savedDocument; }
});

check('multiple floors,platforms and crate tops never create metal beyond one locked starting lid per column',f=>{
  f.scene.arena.allRects=freeze([[4500,4000,2000,60],[4500,3400,2000,60],[4500,2800,2000,60],
    [4800,3700,200,176],[4900,3200,200,224],[4400,3100,1200,40]]);
  f.warning([column('a',{x:5000}),column('b',{x:5500})]);
  for(const now of [1000,1800,2500,2700]) {
    f.at(now);const grates=f.sprites(NOZZLE);assert.equal(grates.length,2);
    assert(grates.every(s=>s.y===4000));for(const r of f.driver.records.values())assert.equal([...r.sprites.keys()].filter(k=>k.startsWith('grate-')).length,1);
    assert(f.sprites('pressure-steam-leak').every(s=>s.y!==4000),'Crossing fog is separate from the initial lid');
  }
});
check('repeated casts,view round trips,end/cancel/R/inspection/shutdown leave no extra starting lids',f=>{
  for(const reason of ['complete','cancel']) {
    f.warning([column('a'),column('b',{x:5500})]);f.at(f.scene.encounter.clock+10);
    const old=[...f.driver.ownedSprites];f.warning([column('a'),column('b',{x:5500})]);assert(old.every(s=>!s.active));assert.equal(f.sprites(NOZZLE).length,2);
    f.scene.cameras.main.worldView={x:100000,y:100000,width:4000,height:2000};f.at(f.scene.encounter.clock+10);assert.equal(f.driver.ownedSprites.length,0);
    f.scene.cameras.main.worldView={x:3500,y:1500,width:4000,height:3000};f.at(f.scene.encounter.clock+10);assert.equal(f.sprites(NOZZLE).length,2);
    const live=[...f.driver.ownedSprites];f.events.emit('shaft-jet-end',{castId:'cast-a',reason});assert.equal(f.driver.ownedSprites.length,0);assert(live.every(s=>!s.active&&s.destroyCalls===1));
  }
  f.warning();f.at(f.scene.encounter.clock+10);f.at(0);assert.equal(f.sprites(NOZZLE).length,0);assert.equal(f.driver.records.size,0);
  f.warning();f.scene.inspection=true;f.at(10);assert.equal(f.driver.ownedSprites.length,0);
  f.scene.inspection=false;f.warning();const live=[...f.driver.ownedSprites];f.events.emit('shutdown');assert.equal(f.driver.ownedSprites.length,0);assert(live.every(s=>!s.active&&s.destroyCalls===1));assert(f.log.sprites.every(s=>!s.active));
});


check('origin uses only real initial floor within actual producer offset plus1 tolerance,and cannot relocate to a middle platform',()=>{
  const c=freeze(column('a',{bottomY:4000+ORIGIN_OFFSET})),nearPoint=freeze([{x:5000,y:4000}]),midPoint=freeze([{x:5000,y:3400}]);
  const saved=structuredClone(c);const snapped=shaftJetWarningOrigin(c,nearPoint);near(snapped.x,5000);near(snapped.y,4000);
  const tolerance=shaftJetWarningOrigin(c,freeze([{x:5000,y:3999}]));near(tolerance.x,5000);near(tolerance.y,3999);
  for(const points of [midPoint,freeze([{x:5000,y:3998}]),freeze([{x:5000,y:4050}]),freeze([{x:5050,y:4000}]),[]])
    assert.equal(shaftJetWarningOrigin(c,points),null,'No floating lid when no genuine origin surface matches');
  assert.deepEqual(c,saved);assert.deepEqual(nearPoint,[{x:5000,y:4000}]);
});
check('warning locks its one starting lid even when origin floor moves or only a middle platform is present',f=>{
  f.scene.arena.allRects=freeze([[4500,4000,1000,60],[4500,3300,1000,60]]);
  f.warning([column('a',{bottomY:4000+ORIGIN_OFFSET})]);f.at(1720);assert.equal(f.sprites(NOZZLE).length,1);near(f.sprites(NOZZLE)[0].y,4000);
  f.scene.arena.allRects=freeze([[4500,4010,1000,60],[4500,3300,1000,60]]);f.at(2300);
  near(f.sprites(NOZZLE)[0].y,4000,'Existing cast cannot move its lid to refreshed terrain');
  f.scene.arena.allRects=freeze([[4500,3300,1000,60]]);f.warning([column('a',{bottomY:4000+ORIGIN_OFFSET})]);f.at(3800);
  assert.equal(f.sprites(NOZZLE).length,0,'New cast with only a middle platform cannot invent a source lid');
  assert(f.sprites('pressure-steam-leak').some(v=>v.y===3300),'Middle platform still receives crossing vapor');
});


check('actual warning deadline cleans every starting lid without erupt/end delivery and cannot revive it',f=>{
  f.warning([column('a'),column('b',{x:5500})]);f.at(2799);
  const owned=[...f.driver.ownedSprites];assert.equal(f.sprites(NOZZLE).length,2);
  f.at(2800);assert.equal(f.driver.records.size,0);assert.equal(f.driver.ownedSprites.length,0);assert(owned.every(v=>!v.active&&v.destroyCalls===1));
  f.at(3200);assert.equal(f.driver.ownedSprites.length,0,'Missed end cannot revive expired origin metal');
  f.warning([column('a'),column('b',{x:5500})]);assert.equal(f.sprites(NOZZLE).length,2,'A genuine new warning still acquires exactly its two lids');
  f.at(5000);assert.equal(f.driver.records.size,0);assert(f.log.sprites.every(v=>!v.active&&v.destroyCalls===1));
});


check('new warning mouth is native96x48,pivot48x32,and replaces all old visible metal textures',f=>{
  const sheet=manifest.sheets.find(v=>v.id===NOZZLE);assert(sheet);assert.equal(sheet.frameCount,1);assert.equal(sheet.frameWidth,96);assert.equal(sheet.frameHeight,48);
  assert.deepEqual(sheet.pivot,{x:48,y:32});assert.deepEqual(sheet.scale,{numerator:25,denominator:12});
  f.warning();f.at(2100);assert.equal(f.sprites(NOZZLE).length,1);
  assert.equal(f.sprites('pressure-base-grate').length,0);assert.equal(f.sprites('eruption-root-grate').length,0);assert.equal(f.sprites('eruption-floor-grate').length,0);
  const mouth=f.sprites(NOZZLE)[0];near(mouth.x,5000);near(mouth.y,4000);assert.equal(mouth.frame,0);nativeBounds(mouth);
});

console.log(`\n${passed} PASS, ${failed.length} FAIL`);
if (failed.length) process.exitCode = 1;
