import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { inflateSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import ShaftJetPresentation, { shaftJetGeometry, shaftJetSections, shaftJetConnections } from '../src/Systems/vfx/ShaftJetPresentation.js';
import VfxAssetPackage, { animationSample, packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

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
    frame, bounds: { x: 0, y: 0, width: sizes[i][0], height: sizes[i][1] }, sockets: ['steam-front', 'steam-base'].includes(id) ? { bodyJoin: { x: 48, y: 68 } } : {}, contacts: []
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
function readRgbaPng(file) {
  const bytes = readFileSync(file), chunks = []; let header;
  assert(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'PNG signature');
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    assert(offset + length + 12 <= bytes.length, 'PNG chunk is complete');
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') header = data;
    if (type === 'IDAT') chunks.push(data);
    offset += length + 12;
    if (type === 'IEND') break;
  }
  assert(header && chunks.length, 'PNG has header and pixels');
  assert.equal(header[8], 8, 'Steam PNG is eight bits per channel');
  assert.equal(header[9], 6, 'Steam PNG stores actual RGBA transparency');
  assert.equal(header[10], 0); assert.equal(header[11], 0); assert.equal(header[12], 0, 'Steam PNG is noninterlaced');
  const width = header.readUInt32BE(0), height = header.readUInt32BE(4), stride = width * 4;
  const raw = inflateSync(Buffer.concat(chunks)), rgba = new Uint8Array(stride * height);
  assert.equal(raw.length, (stride + 1) * height, 'PNG decompression contains every scanline');
  const paeth = (left, up, upperLeft) => {
    const p = left + up - upperLeft, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - upperLeft);
    return a <= b && a <= c ? left : b <= c ? up : upperLeft;
  };
  for (let y = 0; y < height; y++) {
    const source = y * (stride + 1), filter = raw[source]; assert(filter <= 4, 'Supported PNG scanline filter');
    for (let byte = 0; byte < stride; byte++) {
      const at = y * stride + byte, left = byte >= 4 ? rgba[at - 4] : 0;
      const up = y ? rgba[at - stride] : 0, upperLeft = y && byte >= 4 ? rgba[at - stride - 4] : 0;
      const predictor = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? up : filter === 3 ? Math.floor((left + up) / 2) : paeth(left, up, upperLeft);
      rgba[at] = (raw[source + 1 + byte] + predictor) & 255;
    }
  }
  return { width, height, pixel(x, y) { return [...rgba.subarray((y * width + x) * 4, (y * width + x + 1) * 4)]; }, alpha(x, y) {
    assert(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height, 'Alpha sample is inside the true PNG');
    return rgba[(y * width + x) * 4 + 3];
  } };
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
function connectionSpans(f, g) {
  const record = [...f.driver.records.values()].find(record => record.geometry === g);
  assert(record, 'Geometry belongs to a real current presentation record');
  const age = Math.max(0, f.scene.encounter.clock - record.releasedAt);
  const joinY = id => {
    const sprite = f.sprites(id)[0], frame = sprite?.frame ?? animationSample(f.assets.animations.get(id), age).frame;
    const data = f.assets.manifest.frameData[id].find(data => data.frame === frame), join = data?.sockets?.bodyJoin;
    assert(join && Number.isFinite(join.x) && Number.isFinite(join.y), id + ': actual selected frame supplies its bodyJoin');
    return join.y;
  };
  const current = id => {
    const frame = animationSample(f.assets.animations.get(id), age).frame;
    return f.assets.manifest.frameData[id].find(data => data.frame === frame).sockets;
  };
  const front = f.assets.sheets.get('steam-front'), base = f.assets.sheets.get('steam-base');
  const connection = shaftJetConnections(g, front, base, f.assets.sheets.get('steam-body'),
    { front: current('steam-front'), base: current('steam-base'), body: current('steam-body') });
  const headSpan = (connection.frontJoinY - front.pivot.y) * SCALE;
  const baseSpan = (base.pivot.y - connection.baseJoinY) * SCALE;
  assert(headSpan > 0 && baseSpan > 0, 'Both metadata-based native end spans are positive');
  return { ...connection, headSpan, baseSpan, totalSpan: headSpan + baseSpan };
}
function sections(f, g) { return connectionSpans(f, g).sections; }

function regionCoverage(f, id, rect) {
  assert(rect && [rect.left, rect.right, rect.top, rect.bottom].every(Number.isFinite), id + ': explicit finite section');
  assert(rect.right > rect.left && rect.bottom >= rect.top, id + ': nonnegative section');
  const sprites = f.sprites(id);
  if (rect.top === rect.bottom) { assert.equal(sprites.length, 0, id + ': empty section owns no objects'); return []; }
  assert(sprites.length > 0, id + ': nonempty section owns artwork');
  const boxes = sprites.map(sprite => bounds(f, sprite));
  near(Math.min(...boxes.map(b => b.top)), rect.top, id + ': first native crop starts at its own section');
  near(Math.max(...boxes.map(b => b.bottom)), rect.bottom, id + ': last native crop ends at its own section');
  near(Math.min(...boxes.map(b => b.left)), rect.left, id + ': actual width left');
  near(Math.max(...boxes.map(b => b.right)), rect.right, id + ': actual width right');
  let area = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    assert(b.left >= rect.left - 1e-7 && b.right <= rect.right + 1e-7 && b.top >= rect.top - 1e-7 && b.bottom <= rect.bottom + 1e-7,
      id + ': no crop crosses its independent section');
    area += (b.right - b.left) * (b.bottom - b.top);
    for (let j = 0; j < i; j++) {
      const a = boxes[j], overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left), overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      assert(overlapX < 1e-7 || overlapY < 1e-7, id + ': native repeated tiles do not overlap');
    }
  }
  near(area, (rect.right - rect.left) * (rect.bottom - rect.top), id + ': no missing segment inside section');
  return boxes;
}
function coverage(f, id, g) {
  // Body no longer sits underneath either opaque cap. The complete column is checked as a union below.
  return regionCoverage(f, id, sections(f, g).body);
}
function partitionCoverage(f, g) {
  const part = sections(f, g);
  for (const rect of Object.values(part)) {
    assert(rect && [rect.left, rect.right, rect.top, rect.bottom].every(Number.isFinite));
    assert(rect.bottom >= rect.top, 'All cap/body intervals are nonnegative');
    near(rect.left, g.left); near(rect.right, g.right);
  }
  near(part.front.top, g.frontY, 'No part extends ahead of the authoritative front');
  near(part.front.bottom, part.body.top, 'Upper cap and body meet');
  near(part.body.bottom, part.base.top, 'Body and lower cap meet');
  near(part.base.bottom, g.bottom, 'Lower cap remains registered to the actual source');
  const members = [];
  for (const [id, rect] of [['steam-front', part.front], ['steam-body', part.body], ['steam-base', part.base], ['steam-core', part.body]]) {
    const boxes = regionCoverage(f, id, rect), sprites = f.sprites(id);
    for (let i = 0; i < boxes.length; i++) members.push({ id, box: boxes[i], sprite: sprites[i] });
  }
  let columnArea = 0;
  for (let i = 0; i < members.length; i++) {
    const a = members[i];
    if (a.id !== 'steam-core') columnArea += (a.box.right - a.box.left) * (a.box.bottom - a.box.top);
    for (let j = 0; j < i; j++) {
      const b = members[j], overlapX = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left),
        overlapY = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (overlapX <= 1e-7 || overlapY <= 1e-7) continue;
      const pairedCore = new Set([a.id, b.id]).size === 2 && [a.id, b.id].every(id => ['steam-body', 'steam-core'].includes(id));
      assert(pairedCore, `${a.id}/${b.id}: opaque cap/body/core sections must never overlap`);
      for (const key of ['left', 'right', 'top', 'bottom']) near(a.box[key], b.box[key], 'Only exactly paired body/core tiles may overlap');
      assert.equal(a.sprite.frame, b.sprite.frame, 'Paired body/core frames remain aligned');
      assert([a.sprite.blend, b.sprite.blend].includes('add') && [a.sprite.blend, b.sprite.blend].includes('normal'));
    }
  }
  near(columnArea, g.width * (g.bottom - g.frontY), 'Front + body + base jointly cover the original complete column without gaps or duplicated area');
  return part;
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
    coverage(f, 'steam-body', g); coverage(f, 'steam-core', g); partitionCoverage(f, g);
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
check('eight animation phases across two heights and three widths have disjoint cap/body/core sections', f => {
  const animation = f.assets.animations.get('steam-body');
  assert.equal(animation.frames.length, 8, 'All eight phases are required');
  for (const height of [750, 1500]) for (const width of [120, 200, 270]) {
    let age = 0;
    for (let phase = 0; phase < 8; phase++) {
      f.driver.clear(); f.at(1800 + age + animation.durationsMs[phase] / 2);
      f.jet({ top: 4000 - height, frontY: 4000 - height, width });
      const g = f.driver.records.get('jet-a').geometry, part = partitionCoverage(f, g);
      const joins = connectionSpans(f, g);
      near(part.front.bottom - part.front.top, joins.headSpan, 'Upper native span ends at the selected frame bodyJoin');
      near(part.base.bottom - part.base.top, joins.baseSpan, 'Lower native span begins at the selected frame bodyJoin');
      for (const id of ['steam-front', 'steam-body', 'steam-base', 'steam-core'])
        assert(f.sprites(id).every(sprite => sprite.frame === f.assets.animations.get(id).frames[phase]), id + ': each actual animation phase is exercised');
      age += animation.durationsMs[phase];
    }
  }
});
check('short rising fronts keep a source cap, nonnegative disjoint intervals and no premature middle body', f => {
  const animation = f.assets.animations.get('steam-body');
  for (const height of [750, 1500]) for (const distance of [20, 50, 100, 149, 150, 151, 200, 349, 350, 351]) {
    let age = 0;
    for (let phase = 0; phase < 8; phase++) {
      f.driver.clear(); f.at(1800 + age + animation.durationsMs[phase] / 2);
      f.jet({ top: 4000 - height, frontY: 4000 - distance, width: 200 });
      const g = f.driver.records.get('jet-a').geometry, part = partitionCoverage(f, g);
      assert(f.sprites('steam-base').length > 0, 'A native cropped lower cap is present even at the start');
      const joins = connectionSpans(f, g);
      if (distance <= joins.totalSpan + 1e-7) {
        near(part.body.top, part.body.bottom, 'Insufficient separation allocates no middle body');
        assert.equal(f.sprites('steam-body').length, 0); assert.equal(f.sprites('steam-core').length, 0);
        near((part.front.bottom - part.front.top) / (part.base.bottom - part.base.top), joins.headSpan / joins.baseSpan,
          'Short native crops preserve the actual metadata span ratio');
        near(part.front.bottom - part.front.top + part.base.bottom - part.base.top, distance, 'Short cap crops jointly cover actual travel');
      } else {
        near(part.body.bottom - part.body.top, distance - joins.totalSpan, 'Middle body begins only after both metadata spans fit');
        assert(f.sprites('steam-body').length > 0 && f.sprites('steam-core').length > 0);
      }
      assert(f.driver.ownedSprites.every(sprite => sprite.crop.width > 0 && sprite.crop.height > 0));
      age += animation.durationsMs[phase];
    }
  }
});
check('all eight real PNG phases have a visible head/base connection and continuous central body alpha', f => {
  const base = new URL('../assets/vfx/common/steam/', import.meta.url);
  for (const id of ['steam-front', 'steam-base', 'steam-body']) {
    const sheet = f.assets.sheets.get(id), png = readRgbaPng(new URL(sheet.file, base));
    near(png.width, sheet.frameWidth * sheet.columns); near(png.height, sheet.frameHeight * sheet.rows);
    const animation = f.assets.animations.get(id); assert.equal(animation.frames.length, 8);
    for (const frame of animation.frames) {
      const frameX = (frame % sheet.columns) * sheet.frameWidth, frameY = Math.floor(frame / sheet.columns) * sheet.frameHeight;
      const metadata = f.assets.manifest.frameData[id].find(data => data.frame === frame), join = metadata.sockets.bodyJoin;
      if (id === 'steam-body') {
        for (let y = 0; y < sheet.frameHeight; y++) for (let x = 44; x <= 51; x++)
          assert(png.alpha(frameX + x, frameY + y) >= 128, `${id} frame ${frame} row ${y} x ${x}: central body has no transparent cut`);
      } else {
        assert(join && Number.isInteger(join.y), id + ': actual frame has integral source-pixel connection');
        const row = join.y - (id === 'steam-front' ? 1 : 0);
        for (let x = 44; x <= 51; x++)
          assert(png.alpha(frameX + x, frameY + row) >= 128, `${id} frame ${frame} bodyJoin row ${row} x ${x}: connection actually contains steam`);
      }
    }
  }
});
check('every real cap trunk is registered to the actual body row for both heights and all eight phases', f => {
  for (const height of [750, 1500]) for (let frame = 0; frame < 8; frame++) {
    f.driver.clear(); f.at(1800 + frame * 80 + 40); f.jet({ top: 4000 - height, frontY: 4000 - height });
    const g = f.driver.records.get('jet-a').geometry, joins = connectionSpans(f, g);
    const points = id => f.assets.manifest.frameData[id].find(p => p.frame === frame).sockets;
    const body = f.sprites('steam-body').sort((a, b) => bounds(f, a).top - bounds(f, b).top);
    near(body[0].crop.y, 0, 'Every height starts at original body source row zero');
    const axisWorld = (sprite, sourceX) => sprite.x + (sourceX - 48) * SCALE;
    const headAxis = axisWorld(f.sprites('steam-front').find(p => p.crop.width > 70), points('steam-front')['flow-' + joins.headRow].x);
    const bodyTopAxis = axisWorld(body[0], points('steam-body')['flow-0'].x);
    near(headAxis, bodyTopAxis, 'Real bright trunk connects at the upper seam');
    const last = body.at(-1), actualLastRow = Math.ceil(last.crop.y + last.crop.height - 1e-7) - 1;
    assert.equal(actualLastRow, joins.endRow, 'Bottom alignment samples the real final cropped body row');
    const baseAxis = axisWorld(f.sprites('steam-base').find(p => p.crop.width > 70), points('steam-base')['flow-' + joins.baseRow].x);
    near(baseAxis, axisWorld(last, points('steam-body')['flow-' + actualLastRow].x), 'Real bright trunk connects at the lower seam');
  }
});
check('connection metadata comes from the nearest real luminous trunk rather than the transparent frame center', f => {
  const base = new URL('../assets/vfx/common/steam/', import.meta.url);
  for (const id of ['steam-front', 'steam-body', 'steam-base']) {
    const sheet = f.assets.sheets.get(id), png = readRgbaPng(new URL(sheet.file, base));
    for (let frame = 0; frame < 8; frame++) for (let row = 0; row < 96; row++) {
      const points = f.assets.manifest.frameData[id].find(data => data.frame === frame).sockets;
      const runs = []; let last;
      for (let x = 36; x < 60; x++) {
        const [r, g, b, a] = png.pixel(frame % 4 * 96 + x, Math.floor(frame / 4) * 96 + row);
        if (r >= 216 && g >= 220 && a >= 192) {
          if (last === undefined || x > last + 1) runs.push([x]); else runs.at(-1).push(x);
          last = x;
        }
      }
      if (!runs.length) continue;
      runs.sort((a, b) => Math.abs((a[0] + a.at(-1) + 1) / 2 - 48) - Math.abs((b[0] + b.at(-1) + 1) / 2 - 48) || b.length - a.length);
      near(points['flow-' + row].x, (runs[0][0] + runs[0].at(-1) + 1) / 2, 'Socket matches actual bright core in PNG');
    }
  }
});

check('a missing bodyJoin in any selected cap frame disables rendering instead of guessing a connection', f => {
  for (const id of ['steam-front', 'steam-base']) for (const data of f.assets.manifest.frameData[id]) {
    const assets = Object.create(f.assets); assets.manifest = structuredClone(f.assets.manifest);
    delete assets.manifest.frameData[id].find(frame => frame.frame === data.frame).sockets.bodyJoin;
    const driver = new ShaftJetPresentation(f.scene, { assets });
    try {
      assert.equal(driver.ready, false, `${id} frame ${data.frame}: no invisible assumed socket fallback`);
      driver.play('shaft-jet.state', { castId: 'missing-socket', x: 5000, width: 200, top: 2500, bottom: 4000, frontY: 3250 });
      assert.equal(driver.records.size, 0); assert.equal(driver.ownedSprites.length, 0);
    } finally { driver.destroy(); }
  }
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


function group(f, castId = 'group-a') {
  const columns = [{ columnId: 'short', x: 4500, height: 750 }, { columnId: 0, x: 5000, height: 1125 },
    { columnId: 'tall', x: 5500, height: 1500 }];
  for (const { height, ...column } of columns) f.warning({ castId, ...column, top: 4000 - height });
  return columns;
}
function columnFixture(f, record) {
  return { ...f, sprites(id) { return [...record.sprites.values()].filter(sprite => sprite.key === sheetKey(ID, id)); } };
}
function groupSnapshot(f) {
  return { records: [...f.driver.records.values()].map(record => ({ castId: record.castId, columnId: record.columnId,
    data: { ...record.data }, geometry: { ...record.geometry }, phase: record.phase, fadeAt: record.fadeAt })), sprites: snapshot(f) };
}

check('one cast retains three different-height warnings and releases each identified column without replacement', f => {
  const columns = group(f); assert.equal(f.driver.records.size, 3);
  for (const { height, ...column } of columns) {
    const record = f.driver.findRecord('group-a', column.columnId);
    assert(record); assert.equal(record.columnId, column.columnId); near(record.geometry.top, 4000 - height);
    assert([...record.sprites.values()].every(sprite => sprite.key === sheetKey(ID, 'steam-warning')));
  }
  f.at(1800);
  for (const { columnId, height } of columns) f.events.emit('shaft-jet-fired', { castId: 'group-a', columnId,
    frontY: 4000 - height, releasedAt: 1800 });
  assert.equal(f.driver.records.size, 3);
  for (const { columnId, height } of columns) {
    const record = f.driver.findRecord('group-a', columnId), scoped = columnFixture(f, record);
    near(record.geometry.frontY, 4000 - height); assert.equal(record.phase, 'jet');
    partitionCoverage(scoped, record.geometry);
  }
  assert(f.driver.ownedSprites.length <= 180); assert.equal(f.log.sprites.filter(sprite => sprite.active).length, f.driver.ownedSprites.length);
});
check('group columns preserve independent authoritative fronts through state updates and elapsed time', f => {
  group(f); f.at(1800);
  f.driver.play('shaft-jet.state', { castId: 'group-a', columnId: 'short', frontY: 3400, stage: 'rising' });
  f.driver.play('shaft-jet.state', { castId: 'group-a', columnId: 0, frontY: 3150, stage: 'rising' });
  f.driver.play('shaft-jet.state', { castId: 'group-a', columnId: 'tall', frontY: 2500, stage: 'holding' });
  const short = f.driver.findRecord('group-a', 'short'), middle = f.driver.findRecord('group-a', 0), tall = f.driver.findRecord('group-a', 'tall');
  const middleData = { ...middle.data }, tallData = { ...tall.data };
  f.driver.play('shaft-jet.state', { castId: 'group-a', columnId: 'short', frontY: 3250, stage: 'holding' });
  assert.deepEqual(middle.data, middleData); assert.deepEqual(tall.data, tallData); assert.equal(f.driver.records.size, 3);
  f.at(12000);
  near(short.geometry.frontY, 3250); near(middle.geometry.frontY, 3150); near(tall.geometry.frontY, 2500);
  for (const record of [short, middle, tall]) partitionCoverage(columnFixture(f, record), record.geometry);
});
check('column end is scoped to its cast and typed identifier; invalid columns never modify another member', f => {
  group(f); f.jet({ castId: 'group-b', columnId: 'short' });
  // Numeric 0 is valid and remains distinct from string "0".
  f.jet({ castId: 'group-a', columnId: '0', x: 5250 }); assert.equal(f.driver.records.size, 5);
  const before = groupSnapshot(f);
  for (const columnId of ['', null, {}, [], NaN, Infinity]) {
    f.driver.play('shaft-jet.state', { castId: 'group-a', columnId, x: 0, width: 200, top: 0, bottom: 500, frontY: 100 });
    f.driver.play('shaft-jet.ended', { castId: 'group-a', columnId, reason: 'cancel' });
  }
  f.events.emit('shaft-jet-ended', { castId: 'group-a', columnId: 'unknown', reason: 'cancel' });
  assert.deepEqual(groupSnapshot(f), before);
  const target = f.driver.findRecord('group-a', 0), removed = [...target.sprites.values()];
  f.events.emit('shaft-jet-ended', { castId: 'group-a', columnId: 0, reason: 'cancel' });
  assert.equal(f.driver.records.size, 4); assert.equal(f.driver.findRecord('group-a', 0), undefined);
  assert(f.driver.findRecord('group-a', '0')); assert(f.driver.findRecord('group-b', 'short'));
  assert(removed.every(sprite => !sprite.active && sprite.destroyCalls === 1));
});
check('cast-level cancel clears every grouped and legacy member and preserves a separate active cast', f => {
  group(f); f.jet({ castId: 'group-a' }); f.jet({ castId: 'group-b', columnId: 'short' });
  assert.equal(f.driver.records.size, 5);
  const targeted = [...f.driver.records.values()].filter(record => record.castId === 'group-a').flatMap(record => [...record.sprites.values()]);
  const survivor = f.driver.findRecord('group-b', 'short'), survivingSprites = [...survivor.sprites.values()];
  f.events.emit('shaft-jet-ended', { castId: 'group-a', reason: 'cancel' });
  assert.equal(f.driver.records.size, 1); assert.equal(f.driver.findRecord('group-b', 'short'), survivor);
  assert(targeted.every(sprite => !sprite.active && sprite.destroyCalls === 1));
  assert(survivingSprites.every(sprite => sprite.active));
  f.events.emit('shaft-jet-ended', { castId: 'group-b', reason: 'offscreen' });
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
});
check('group completion fades all members together and leaves no objects after 750 battle milliseconds', f => {
  const columns = group(f); f.at(1800);
  for (const { columnId, height } of columns) f.driver.play('shaft-jet.state', { castId: 'group-a', columnId, frontY: 4000 - height });
  f.events.emit('shaft-jet-ended', { castId: 'group-a', reason: 'complete' });
  assert.equal(f.driver.records.size, 3); assert.equal(f.sprites('steam-warning').length, 0);
  assert([...f.driver.records.values()].every(record => record.phase === 'fade' && record.fadeAt === 1800));
  f.at(2175); assert(f.sprites('steam-body').length > 0); assert(f.sprites('steam-body').every(sprite => sprite.alpha === .5));
  const remaining = [...f.driver.ownedSprites]; f.at(2550);
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
  assert(remaining.every(sprite => !sprite.active && sprite.destroyCalls === 1));
});
check('column completion followed by cast completion does not restart an already fading member', f => {
  group(f); f.at(1800); f.jet({ castId: 'group-a', columnId: 'short' }); f.jet({ castId: 'group-a', columnId: 'tall' });
  f.events.emit('shaft-jet-ended', { castId: 'group-a', columnId: 'short', reason: 'complete' });
  const short = f.driver.findRecord('group-a', 'short'); assert.equal(short.fadeAt, 1800);
  f.at(2000); f.events.emit('shaft-jet-ended', { castId: 'group-a', reason: 'complete' });
  assert.equal(short.fadeAt, 1800); assert.equal(f.driver.findRecord('group-a', 'tall').fadeAt, 2000);
  f.at(2550); assert.equal(f.driver.findRecord('group-a', 'short'), undefined); assert.equal(f.driver.records.size, 2);
  f.at(2750); assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
});
check('M overview and export freeze all grouped fronts and animation phases and preserve partial fades', f => {
  const columns = group(f); f.at(1800);
  for (const { columnId, height } of columns) f.driver.play('shaft-jet.state', { castId: 'group-a', columnId, frontY: 4000 - height / 2 });
  f.at(1900); f.events.emit('shaft-jet-ended', { castId: 'group-a', columnId: 'short', reason: 'complete' });
  for (const flag of ['overviewOpen', 'exporting']) {
    f.scene[flag] = true; const frozen = groupSnapshot(f);
    for (let i = 0; i < 10; i++) {
      f.events.emit('postupdate');
      for (const { columnId } of columns) f.driver.play('shaft-jet.state', { castId: 'group-a', columnId, frontY: 1000 });
      f.warning({ castId: 'group-a', columnId: 'new-column' });
    }
    assert.deepEqual(groupSnapshot(f), frozen); f.scene[flag] = false;
  }
  f.at(2275); const short = f.driver.findRecord('group-a', 'short'); assert(short);
  assert(columnFixture(f, short).sprites('steam-body').every(sprite => sprite.alpha === .5));
  f.at(2650); assert.equal(f.driver.findRecord('group-a', 'short'), undefined); assert.equal(f.driver.records.size, 2);
});
check('grouped state is cleared by battle rollback and R shutdown without deleting foreign listeners', f => {
  group(f); f.at(1800); f.jet({ castId: 'group-a', columnId: 'tall' });
  const stale = [...f.driver.ownedSprites]; f.at(0);
  assert.equal(f.driver.records.size, 0); assert(stale.every(sprite => !sprite.active && sprite.destroyCalls === 1));
  group(f, 'group-new'); assert.equal(f.driver.records.size, 3);
  let foreignCalls = 0; const foreign = () => foreignCalls++; f.events.on('shaft-jet-ended', foreign);
  const owned = [...f.driver.ownedSprites]; f.events.emit('shutdown');
  assert(f.driver.dead); assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
  assert(owned.every(sprite => !sprite.active && sprite.destroyCalls === 1));
  assert.equal(f.events.listenerCount('shaft-jet-ended'), 1); f.events.emit('shaft-jet-ended', { castId: 'group-new', reason: 'cancel' });
  assert.equal(foreignCalls, 1); f.driver.destroy(); assert(owned.every(sprite => sprite.destroyCalls === 1));
});

console.log(`\n${passed} PASS, ${failures.length} FAIL; material contract: ${existsSync(file) ? 'delivered package' : 'synthetic fixture awaiting PNG package'}`);
if (failures.length) process.exitCode = 1;
