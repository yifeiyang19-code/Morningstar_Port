import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import VfxAssetPackage, { validatePackage, packageKey, sheetKey } from '../src/Systems/vfx/VfxAssetPackage.js';
import ShaftJetSteamPresentation, {
  SHAFT_JET_STEAM_SPEC, shaftSteamGeometry, shaftSteamUV, shaftSteamPulse, shaftSteamField
} from '../src/Systems/vfx/ShaftJetSteamPresentation.js';
import { shaftJetWarningOrigin } from '../src/Systems/vfx/ShaftJetWarningEffects.js';
import { SHAFT_JET_TUNING } from '../src/Systems/full-port/FullPortShaftJet.js';

// Read-only contract/material + deterministic actual-adapter checks.
// These do NOT certify the new core's bottomY events, new-core real play,
// dynamic appearance, or a main merge. Browser/visual evidence is separate.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'assets/vfx/skills/shaft-jet', ID = 'skill.shaft-jet';
const MATERIAL_RELEASE = 'bc258751c73952a5099fbd6a55c1ba0359af8a19';
const DATA_RELEASE = '3a81cb78dd36c72c5590e495de7c64a13cbd3fc6';
const file = path => readFileSync(resolve(ROOT, path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const gitFile = (ref, path) => execFileSync('git', ['show', ref + ':' + path], { cwd: ROOT, maxBuffer: 32 * 1024 * 1024 });
const canonicalHash = data => hash(JSON.stringify(data));
const manifest = validatePackage(JSON.parse(file(BASE + '/manifest.json')));
const contract = JSON.parse(file(BASE + '/continuous-uv-contract.json'));
const approved = validatePackage(JSON.parse(gitFile(MATERIAL_RELEASE, BASE + '/manifest.json')));
const sheets = new Map(manifest.sheets.map(s => [s.id, s]));
const animations = new Map(manifest.animations.map(a => [a.id, a]));
const S = contract.scale.numerator / contract.scale.denominator;
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const mod = (a, b) => ((a % b) + b) % b;
const near = (a, b, name = '') => assert(Math.abs(a - b) < 1e-7, name + ': ' + a + ' != ' + b);
const protectedPaths = [
  BASE + '/manifest.json', BASE + '/continuous-uv-contract.json', ...manifest.sheets.map(s => BASE + '/' + s.file),
  'src/Systems/vfx/ShaftJetSteamPresentation.js', 'src/Systems/vfx/ShaftJetWarningEffects.js',
  'src/Systems/vfx/VfxAssetPackage.js', 'src/Scenes/FullPortScene.js', 'src/Systems/full-port/FullPortShaftJet.js'
];
const before = new Map(protectedPaths.map(path => [path, hash(file(path))]));
const completeHashes = Object.fromEntries(manifest.sheets.map(s => [s.file, hash(file(BASE + '/' + s.file))]));
let passed = 0; const failures = [];
function check(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (error) { failures.push(name); console.error('FAIL ' + name + '\n' + error.stack); }
}
function png(bytes) {
  assert(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  let ihdr; const parts = [];
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    assert(offset + length + 12 <= bytes.length);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') ihdr = data;
    if (type === 'IDAT') parts.push(data);
    offset += length + 12; if (type === 'IEND') break;
  }
  assert(ihdr && parts.length); assert.equal(ihdr[8], 8); assert.equal(ihdr[9], 6, 'Original RGBA PNG');
  assert.deepEqual([...ihdr.subarray(10)], [0, 0, 0]);
  const width = ihdr.readUInt32BE(0), height = ihdr.readUInt32BE(4), stride = width * 4;
  const raw = inflateSync(Buffer.concat(parts)), pixels = new Uint8ClampedArray(width * height * 4);
  assert.equal(raw.length, (stride + 1) * height);
  const paeth = (a, b, c) => { const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c); return da <= db && da <= dc ? a : db <= dc ? b : c; };
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1), filter = raw[start]; assert(filter >= 0 && filter <= 4);
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? pixels[y * stride + x - 4] : 0, b = y ? pixels[(y - 1) * stride + x] : 0;
      const c = y && x >= 4 ? pixels[(y - 1) * stride + x - 4] : 0;
      pixels[y * stride + x] = (raw[start + x + 1] + [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter]) & 255;
    }
  }
  return { width, height, pixels };
}
const images = new Map(), pixelFrames = new Map();
for (const sheet of manifest.sheets) {
  const image = png(file(BASE + '/' + sheet.file)); images.set(sheet.id, image);
  const frames = [];
  for (let frame = 0; frame < sheet.frameCount; frame++) {
    const data = new Uint8ClampedArray(sheet.frameWidth * sheet.frameHeight * 4);
    const x = frame % sheet.columns * sheet.frameWidth, y = Math.floor(frame / sheet.columns) * sheet.frameHeight;
    for (let row = 0; row < sheet.frameHeight; row++)
      data.set(image.pixels.subarray(((y + row) * image.width + x) * 4, ((y + row) * image.width + x + sheet.frameWidth) * 4), row * sheet.frameWidth * 4);
    frames.push(data);
  }
  pixelFrames.set(sheet.id, frames);
}
const contractParts = [...contract.body.layers, contract.head, contract.root, contract.floor, ...Object.values(contract.nozzle).filter(v => v && typeof v === 'object')];

check('delivered continuous contract matches3a81cb78 and does not claim runtime visual approval', () => {
  const original = JSON.parse(gitFile(DATA_RELEASE, BASE + '/continuous-uv-contract.json'));
  assert.deepEqual(contract, original); assert.equal(canonicalHash(contract), canonicalHash(original));
  assert.equal(contract.packageId, ID); assert.equal(contract.manifest, 'manifest.json');
  assert.equal(contract.authorizedForCoreIntegration, true); assert.equal(contract.runtimeVisualApproved, false);
  assert.equal(contract.status, 'implemented-awaiting-review');
});
check('all22 runtime PNG SHA256 and complete manifest semantics match the approved material release', () => {
  assert.deepEqual(manifest, approved); assert.equal(canonicalHash(manifest), canonicalHash(approved));
  assert.equal(manifest.sheets.length, 22); assert.equal(manifest.sheets.reduce((sum, s) => sum + s.frameCount, 0), 116);
  assert.equal(manifest.authorizedForCoreIntegration, true);
  for (const sheet of manifest.sheets)
    assert.equal(completeHashes[sheet.file], hash(gitFile(MATERIAL_RELEASE, BASE + '/' + sheet.file)), sheet.file + ' full hash');
});
check('every handed component hashes and grid/pivot declarations resolve to actual approved PNGs', () => {
  assert.equal(contractParts.length, 8);
  for (const part of contractParts) {
    const actual = sheets.get(part.id); assert(actual, part.id);
    for (const key of ['file', 'frameWidth', 'frameHeight', 'frameCount', 'pivot', 'stretch'])
      assert.deepEqual(actual[key], part[key], part.id + ' ' + key);
    assert.match(part.pngSha256, /^[0-9a-f]{64}$/); assert.equal(part.pngSha256, completeHashes[part.file]);
  }
  for (const sheet of manifest.sheets) {
    const image = images.get(sheet.id); assert.equal(image.width, sheet.frameWidth * sheet.columns);
    assert.equal(image.height, sheet.frameHeight * sheet.rows); assert.deepEqual(sheet.scale, contract.scale);
  }
});
check('exact25/12 native scale and384 source-row period retain two independent source-pixel speeds', () => {
  assert.deepEqual(contract.scale, { numerator: 25, denominator: 12 }); near(S, SHAFT_JET_STEAM_SPEC.scale);
  assert.equal(contract.body.texturePeriodSourcePx, 384); assert.equal(SHAFT_JET_STEAM_SPEC.period, 384);
  assert.equal(contract.body.carrier, 'one-continuous-full-height-UV-surface-per-layer');
  assert.equal(contract.body.sampling, 'nearest'); assert.equal(contract.body.stretch, 'none');
  assert.deepEqual(contract.body.layers.map(l => [l.id, l.scroll.unit, l.scroll.speed]),
    [['eruption-outer-pulse', 'source-px-per-second', 410], ['eruption-core-pulse', 'source-px-per-second', 1550]]);
  assert.equal(contract.body.layers[0].scroll.speed, SHAFT_JET_STEAM_SPEC.outerSpeed);
  assert.equal(contract.body.layers[1].scroll.speed, SHAFT_JET_STEAM_SPEC.coreSpeed);
  assert.notEqual(contract.body.layers[0].scroll.speed, contract.body.layers[1].scroll.speed);
  for (const layer of contract.body.layers) {
    assert.equal(layer.frameHeight, 384); assert.equal(layer.stretch, 'none');
    assert(sheets.has(layer.fadeId)); assert.equal(sheets.get(layer.fadeId).frameHeight, 384);
  }
});
check('70ms pulse is common to the whole column and50ms fade tables stay native', () => {
  assert.equal(contract.body.pulseFrameMs, 70); assert.equal(contract.body.fadeFrameMs, 50);
  assert.equal(contract.body.independentPulsePerTile, false); assert.equal(SHAFT_JET_STEAM_SPEC.pulseMs, 70);
  for (const layer of contract.body.layers) {
    assert(animations.get(layer.id).durationsMs.every(ms => ms === contract.body.pulseFrameMs));
    assert(animations.get(layer.fadeId).durationsMs.every(ms => ms === contract.body.fadeFrameMs));
  }
  for (const age of [0, 69, 70, 139, 490, 559, 560, 1200])
    assert.equal(shaftSteamPulse(age), Math.floor(age / contract.body.pulseFrameMs) % 8);
});
check('all8 pulse phases retain seamless first/last RGBA rows and original same-UV mask separation', () => {
  let overlap = 0;
  for (let frame = 0; frame < 8; frame++) {
    for (const layer of contract.body.layers) {
      const pixels = pixelFrames.get(layer.id)[frame], stride = layer.frameWidth * 4;
      assert.deepEqual(pixels.subarray(0, stride), pixels.subarray((384 - 1) * stride, 384 * stride), layer.id + ':' + frame);
    }
    const outer = pixelFrames.get(contract.body.layers[0].id)[frame], core = pixelFrames.get(contract.body.layers[1].id)[frame];
    for (let i = 3; i < outer.length; i += 4) if (outer[i] && core[i]) overlap++;
  }
  assert.equal(overlap, contract.checks.originalMaskOverlap); assert.equal(overlap, 0);
  assert.equal(contract.checks.firstLastRowsRgbaEqual, true); assert.equal(contract.checks.approvedRuntimePixelsModified, false);
  // Different scrolling speeds can overlap masks dynamically; zero overlap is NOT a runtime claim.
});
check('head/root/nozzle joins alias actual per-frame source sockets and convert112.5world units exactly', () => {
  assert.equal(contract.joins.unit, 'native-source-pixels'); assert.equal(contract.joins.headAt, 'frontY');
  assert.deepEqual(contract.head.join, { x: 90, y: 60 });
  near((contract.head.join.y - contract.head.pivot.y) * S,
    contract.joins.headBodyStartWorldOffset.numerator / contract.joins.headBodyStartWorldOffset.denominator);
  for (const frame of manifest.frameData[contract.head.id]) {
    assert.deepEqual(frame.sockets.front, contract.head.pivot); assert.deepEqual(frame.sockets.bodyStart, contract.head.join);
  }
  for (const frame of manifest.frameData[contract.root.id]) assert.deepEqual(frame.sockets.outlet, contract.root.join);
  assert.deepEqual(contract.root.join, contract.root.pivot); assert.equal(contract.joins.rootJoinIsExistingOutlet, true);
  for (const part of Object.values(contract.nozzle).filter(v => v && typeof v === 'object'))
    for (const frame of manifest.frameData[part.id]) assert.deepEqual(frame.sockets.outlet, part.pivot);
  for (const frame of manifest.frameData[contract.floor.id]) assert.deepEqual(frame.sockets.flowCenter, contract.floor.pivot);
});
check('front/body registration always uses delivered head joins,not a floor or invented connector', () => {
  for (const frontY of [4000, 3833, 3333, 2700, 500]) {
    const column = freeze({ x: 5000, width: 180, topY: 500, bottomY: 4000, frontY });
    const beforeColumn = structuredClone(column), g = shaftSteamGeometry(column);
    near(g.headTop + contract.head.pivot.y * S, frontY);
    near(g.headTop + contract.head.join.y * S, g.bodyStart);
    near(g.bodyStart - frontY, 112.5); assert.deepEqual(column, beforeColumn);
  }
  assert.deepEqual(contract.joins.headOverlapRows, [60, 96]); assert.deepEqual(contract.joins.headFadeRows, [80, 96]);
  assert.deepEqual(contract.joins.rootBlendRows, [0, 24]);
});
check('actual UV helper matches handed native-world formula at different heights and cast ages', () => {
  for (const layer of contract.body.layers)
    for (const origin of [0, 4000, 7040])
      for (const worldY of [origin, origin - 1, origin + S / 2, origin - 999, origin + 4000])
        for (const age of [0, 1, 16, 70, 90, 555, 1200, 2500]) {
          const expected = mod(Math.floor((worldY - origin) / S) + Math.floor(layer.scroll.speed * age / 1000), 384);
          assert.equal(shaftSteamUV(worldY, origin, age, layer.scroll.speed), expected);
        }
  assert.deepEqual(contract.body.noResetAt, ['front', 'crossed-floors', 'camera', 'crops']);
  assert.match(contract.body.origin, /bottomY.*starting slab top/);
});
check('positive UV phase moves raster details upward,and inner/outer speeds differ without scaling units', () => {
  for (const layer of contract.body.layers) {
    const origin = 4000, start = origin + 100.5 * S, sourceSteps = layer.scroll.speed;
    const shiftedUp = start - sourceSteps * S;
    assert.equal(shaftSteamUV(start, origin, 0, layer.scroll.speed), shaftSteamUV(shiftedUp, origin, 1000, layer.scroll.speed));
  }
  assert.equal(shaftSteamUV(4000, 4000, 1000, 1550), 14);
  assert.equal(shaftSteamUV(4000, 4000, 1000, 410), 26);
});
check('real RGBA field sampling wraps arbitrary heights and crops without restarting its source phase', () => {
  for (const layer of contract.body.layers) {
    const source = pixelFrames.get(layer.id)[3], stride = layer.frameWidth * 4;
    const full = shaftSteamField({ source, width: 120, period: 384, height: 1100, sourceY: 370, revealOffsetPx: 20 });
    for (const [start, height] of [[0, 77], [17, 333], [385, 200], [800, 300]]) {
      const cut = shaftSteamField({ source, width: 120, period: 384, height, sourceY: 370 + start, revealOffsetPx: 20 + start });
      assert.deepEqual(cut, full.subarray(start * stride, (start + height) * stride));
    }
    for (const row of [0, 13, 14, 383, 384, 385, 1099]) {
      const nativeRow = (370 + row) % 384;
      assert.deepEqual(full.subarray(row * stride, (row + 1) * stride), source.subarray(nativeRow * stride, (nativeRow + 1) * stride));
    }
  }
});
check('twenty native front-reveal rows retain the delivered discrete alpha caps independently of height', () => {
  const spec = contract.joins.bodyFrontRevealAlpha;
  assert.deepEqual(spec, { rows: 20, stepRows: 4, levels: [0, 64, 128, 192, 240] });
  for (const layer of contract.body.layers) {
    const source = pixelFrames.get(layer.id)[0], stride = 120 * 4;
    const field = shaftSteamField({ source, width: 120, period: 384, height: 40, sourceY: 50, revealOffsetPx: 0 });
    for (let row = 0; row < 40; row++) {
      const cap = row < spec.rows ? spec.levels[Math.floor(row / spec.stepRows)] : 255;
      for (let x = 0; x < 120; x++) {
        const src = ((50 + row) % 384 * 120 + x) * 4, dst = (row * 120 + x) * 4;
        assert.deepEqual(field.subarray(dst, dst + 3), source.subarray(src, src + 3));
        assert.equal(field[dst + 3], Math.min(source[src + 3], cap));
      }
    }
  }
});

function fixture(bottomY = 4000) {
  const events = new EventEmitter(), textures = new Map(manifest.sheets.map(s => [sheetKey(ID, s.id), { native: true }]));
  const canvasFactory = (width, height) => {
    const canvas = { width, height, pixels: null };
    const context = { imageSmoothingEnabled: false,
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData(image) { canvas.pixels = new Uint8ClampedArray(image.data); } };
    canvas.getContext = () => context; return canvas;
  };
  const scene = { events, encounter: { clock: 1000 }, overviewOpen: false, exporting: false, inspection: false,
    sys: { isPaused: () => false }, cameras: { main: { worldView: null } }, uiCamera: { ignore() {} },
    cache: { json: { exists: k => k === packageKey(ID), get: k => k === packageKey(ID) ? manifest : null } },
    textures: { exists: key => textures.has(key), get: key => textures.get(key),
      addCanvas(key, canvas) { assert(!textures.has(key)); const texture = { canvas, refresh() {}, setSize() {}, add() {} }; textures.set(key, texture); return texture; },
      remove(key) { assert(textures.delete(key), 'No duplicated texture deletion'); } },
    add: { sprite(x, y, key, frame = 0) {
      assert(textures.has(key));
      return { x, y, key, frame, active: true, visible: true, alpha: 1,
        setPosition(x, y) { this.x = x; this.y = y; return this; },
        setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; },
        setScale(x, y = x) { near(x, S); near(y, S); this.scaleX = x; this.scaleY = y; return this; },
        setDepth(depth) { this.depth = depth; return this; }, setAlpha(alpha) { this.alpha = alpha; return this; },
        setFrame(frame) { this.frame = frame; return this; }, setVisible(visible) { this.visible = visible; return this; },
        setFlipX(flipX) { this.flipX = flipX; return this; },
        setTexture(key, frame) { assert(textures.has(key)); this.key = key; this.frame = frame; return this; },
        setCrop(x, y, width, height) { this.crop = { x, y, width, height }; return this; },
        destroy() { assert(this.active); this.active = false; this.visible = false; } };
    } } };
  scene.add.image = (...args) => scene.add.sprite(...args);
  for (const name of ['physics', 'facilities', 'player']) Object.defineProperty(scene, name, { get() { throw new Error('No gameplay access: ' + name); } });
  const driver = new ShaftJetSteamPresentation(scene, { stateReader: false, pixelFrames: new Map(pixelFrames), canvasFactory,
    floorReader: column => [4000, 3400, 2800, 2200, 1600, 1000].map(y => ({ x: column.x, y })) });
  assert(driver.ready); const castId = 'continuous-uv-contract-fixture';
  const columns = [2500, 1900, 1300].map((topY, i) => ({ id: 'col-' + i, x: 5000 + i * 375, width: 180, topY, bottomY }));
  events.emit('shaft-jet-warning', freeze({ castId, columns, warningMs: 1800 }));
  const tick = clock => { scene.encounter.clock = clock; events.emit('postupdate'); };
  const front = (columnId, frontY) => events.emit('shaft-jet-front', { castId, columnId, frontY });
  const release = () => { scene.encounter.clock = 2800; for (const c of columns) events.emit('shaft-jet-erupt', { castId, columnId: c.id, riseSpeed: 1 }); };
  const hold = () => { release(); for (const c of columns) {
    front(c.id, c.topY); events.emit('shaft-jet-sustain', { castId, columnId: c.id, durationMs: 1200 });
  } tick(2890); };
  return { scene, driver, events, textures, columns, castId, tick, front, release, hold };
}
function runtime(name, fn, bottomY = 4000) {
  check(name, () => { const f = fixture(bottomY); try { fn(f); } finally { f.driver.destroy(); } });
}
function snapshot(f) {
  return { data: f.driver.presentationState(), pixels: [...f.driver.records.values()].map(r =>
    [...r.fields].map(([layer, field]) => [layer, hash(field.canvas.pixels)])) };
}
function validateActualFields(f) {
  for (const record of f.driver.records.values()) {
    assert.equal(record.geometry.frontY, record.column.frontY);
    near(record.visual.rootY, 4000);
    for (const layer of contract.body.layers) {
      const kind = layer.id.includes('outer') ? 'outer' : 'core', metadata = record.visual.fields[kind], field = record.fields.get(kind);
      if (!metadata) continue;
      assert(field); assert.equal(metadata.textureId, layer.id); assert.equal(metadata.frame, record.visual.phase);
      near(metadata.originWorldY, 4000); near(metadata.bottom, Math.min(4000, f.scene.cameras.main.worldView
        ? f.scene.cameras.main.worldView.y + f.scene.cameras.main.worldView.height + 32 * S : 4000));
      const expected = mod(Math.floor((metadata.top - 4000) / S) + Math.floor(layer.scroll.speed * record.visual.ageMs / 1000), 384);
      assert.equal(metadata.sourceY, expected);
      const stride = 120 * 4, source = pixelFrames.get(metadata.textureId)[metadata.frame];
      for (const row of [24, 60, field.canvas.height - 1].filter(row => row >= 20 && row < field.canvas.height)) {
        const nativeRow = (metadata.sourceY + row) % 384;
        assert.deepEqual(field.canvas.pixels.subarray(row * stride, (row + 1) * stride),
          source.subarray(nativeRow * stride, (nativeRow + 1) * stride), 'Actual field copies delivered native RGBA');
      }
    }
  }
}
runtime('actual adapter new4000 event fixture places one mouth per column at the exact slab top', f => {
  f.hold(); validateActualFields(f);
  for (const record of f.driver.records.values()) {
    near(record.rootFloor.x, record.column.x); near(record.rootFloor.y, record.column.bottomY);
    near(record.visual.bodyStart - record.geometry.frontY, 112.5);
    const mouth = [...record.sprites.values()].filter(s => s.steamSource?.sheetId === contract.nozzle.hot.id);
    assert.equal(mouth.length, contract.nozzle.countPerColumn); near(mouth[0].x, record.column.x); near(mouth[0].y, 4000);
    near(mouth[0].originX, 48 / 96); near(mouth[0].originY, 32 / 48);
    const root = record.sprites.get('root-vapor'); near(root.x, record.column.x); near(root.y, 4000);
    assert.equal(root.steamSource.sheetId, contract.root.id);
  }
});
runtime('actual differently tall columns share pulse but retain independent continuous inner/outer UV', f => {
  f.hold(); f.tick(2960); validateActualFields(f);
  const phases = [...f.driver.records.values()].map(r => r.visual.phase); assert.equal(new Set(phases).size, 1);
  for (const record of f.driver.records.values()) {
    assert.equal(record.fields.size, 2);
    const core = record.visual.fields.core, outer = record.visual.fields.outer;
    assert.notEqual(core.sourceY, outer.sourceY); near(core.originWorldY, outer.originWorldY);
    assert.equal(record.fields.get('core').sprite.scaleY, S); assert.equal(record.fields.get('outer').sprite.scaleY, S);
  }
  f.scene.cameras.main.worldView = { x: 4800, y: 3000, width: 2000, height: 600 };
  f.tick(2960); validateActualFields(f);
  for (const r of f.driver.records.values()) {
    for (const layer of ['core', 'outer']) assert.equal(r.fields.get(layer).sprite.scaleY, S);
    assert.equal(r.visual.phase, phases[0], 'Camera crop cannot restart pulse');
  }
});
runtime('real front-crossing events trigger only steam once and never add a second mouth or metal grate', f => {
  f.release(); for (const c of f.columns) f.front(c.id, 3700); f.tick(2820);
  assert([...f.driver.records.values()].every(r => [...r.floors.values()].every(p => p.triggerCount === 0)));
  for (const c of f.columns) f.front(c.id, 3300); f.tick(2840);
  const beforeCrossing = [...f.driver.records.values()].map(r => [...r.floors.values()].find(p => p.y === 3400).triggeredAt);
  for (const clock of [2840, 2850, 2880]) f.tick(clock);
  for (const [i, record] of [...f.driver.records.values()].entries()) {
    const floor = [...record.floors.values()].find(p => p.y === 3400); assert.equal(floor.triggerCount, 1); assert.equal(floor.triggeredAt, beforeCrossing[i]);
    const sprites = [...record.sprites.values()];
    assert.equal(sprites.filter(s => s.steamSource?.sheetId === contract.nozzle.hot.id).length, 1);
    assert(sprites.some(s => s.steamSource?.sheetId === contract.floor.id && s.y === 3400));
    assert(!sprites.some(s => /grate/.test(s.steamSource?.sheetId || '')));
    assert(!record.floors.has(4000), 'Starting outlet is not another crossed slab');
  }
  assert.equal(contract.nozzle.countPerColumn, 1); assert.match(contract.floorRule, /never create upper nozzle or metal grate/);
});
check('old4040 event compatibility is explicitly separated from new4000 exact-origin payloads', () => {
  const points = [{ x: 5000, y: 4000 }, { x: 5000, y: 3400 }];
  const column = { x: 5000, width: 180, topY: 2000, bottomY: 4000 };
  assert.deepEqual(shaftJetWarningOrigin(column, points), { x: 5000, y: 4000 });
  assert.equal(shaftJetWarningOrigin(column, [points[1]]), null, 'No shifting outlet to an upper slab');
  const legacy = { ...column, bottomY: 4040 }, origin = shaftJetWarningOrigin(legacy, points);
  const bottomOffset = SHAFT_JET_TUNING.bottomOffset ?? 0;
  if (bottomOffset === 40) {
    assert.deepEqual(origin, { x: 5000, y: 4000 });
    assert.notEqual(origin.y, legacy.bottomY, 'Old event lies40world units below its corrected visual origin');
    assert.notEqual(shaftSteamUV(4000, legacy.bottomY, 0, 410), shaftSteamUV(4000, origin.y, 0, 410));
  } else if (bottomOffset === 0) assert.equal(origin, null, 'New zero-offset interface rejects old4040');
  else assert.fail('Unexpected core bottom offset; compatibility audit required');
  console.log('NOTE current imported core bottomOffset fieldPresent=' + Object.hasOwn(SHAFT_JET_TUNING, 'bottomOffset') +
    ', raw=' + SHAFT_JET_TUNING.bottomOffset + ', effective=' + bottomOffset +
    '; new bottomY=4000 tests are explicit Node event fixtures, not new-core real-play evidence.');
});
runtime('M freezes actual phase,UV,frames and pixels solely on the authoritative world clock', f => {
  f.hold(); f.scene.time = { now: 900000 }; const before = snapshot(f);
  f.scene.overviewOpen = true; f.scene.time.now += 999999; f.tick(2890); assert.deepEqual(snapshot(f), before);
  f.scene.overviewOpen = false; f.tick(2890); assert.deepEqual(snapshot(f), before);
  f.tick(2960); assert.notDeepEqual(snapshot(f), before);
});
runtime('cancel during M removes every body/head/floor/mouth and generated field texture', f => {
  f.hold(); assert(f.driver.ownedSprites.length > 0); f.scene.overviewOpen = true;
  f.events.emit('shaft-jet-end', { castId: f.castId, reason: 'cancel' });
  assert.equal(f.driver.ownedSprites.length, 0); assert.equal(f.driver.records.size, 0);
  assert.equal(f.driver.groups.size, 0); assert.equal(f.driver.cooling.size, 0);
  assert.equal(f.textures.size, manifest.sheets.length);
});
runtime('R clock rollback and shutdown leave no continuous surface,phase or event listener', f => {
  f.hold(); f.tick(0); assert.equal(f.driver.ownedSprites.length, 0); assert.equal(f.driver.groups.size, 0);
  assert.equal(f.textures.size, manifest.sheets.length);
  f.events.emit('shutdown'); assert(f.driver.dead); assert.equal(f.driver.listeners.length, 0);
  for (const name of ['warning', 'erupt', 'front', 'sustain', 'end']) assert.equal(f.events.listenerCount('shaft-jet-' + name), 0);
  assert.equal(f.events.listenerCount('postupdate'), 0);
});
check('inactive single-speed column candidates never enter the active manifest or scene/module imports', () => {
  assert.match(contract.inactiveAlternate, /no longer active/);
  assert(manifest.sheets.every(s => !s.file.includes('/') && !s.id.includes('eruption-column')));
  assert(!contractParts.some(p => /column\//.test(p.file) || p.stretch === 'vertical-column'));
  for (const path of ['src/Scenes/FullPortScene.js', 'src/Systems/vfx/ShaftJetSteamPresentation.js']) {
    const source = file(path).toString('utf8');
    assert(!/shaft-jet\/column|ShaftJetColumnGeometry/.test(source));
  }
});
check('all runtime code,contract and22 approved PNGs stay byte-identical during this read-only check', () => {
  for (const [path, expected] of before) assert.equal(hash(file(path)), expected, path + ' mutated during audit');
});
console.log(JSON.stringify({ scope: 'Material contract + pure actual-adapter tests only; no new-core browser or visual approval.',
  materialRelease: MATERIAL_RELEASE, dataRelease: DATA_RELEASE, manifestCanonicalSha256: canonicalHash(manifest),
  contractCanonicalSha256: canonicalHash(contract), pngSha256: completeHashes, passed, failed: failures.length }, null, 2));
if (failures.length) process.exitCode = 1;
