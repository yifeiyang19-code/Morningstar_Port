import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SHAFT_JET_COLUMN_SCALE, validateShaftJetColumnContract, shaftJetColumnLayout,
  shaftJetColumnScrollPhase, shaftJetColumnUV
} from '../src/Systems/vfx/ShaftJetColumnGeometry.js';

// Synthetic delivery data, deliberately different from the old 60/384 joins.
// This verifies preparation only; no PNG, scene or material receives permission.
const SCALE = 25 / 12;
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
};
const contract = freeze({
  authorizedForCoreIntegration: true,
  body: { id: 'test-column-loop', frameWidth: 72, frameHeight: 216,
    stretch: 'vertical-column', scroll: { unit: 'source-px-per-second', speed: 216 } },
  head: { frameWidth: 156, frameHeight: 108, stretch: 'none',
    pivot: { x: 78, y: 12 }, join: { x: 78, y: 36 } },
  root: { frameWidth: 288, frameHeight: 144, stretch: 'none',
    pivot: { x: 144, y: 112 }, join: { x: 144, y: 88 } }
});
const column = freeze({ id: 'fixture', x: 5000, topY: 1000, bottomY: 2000, frontY: 1600 });
const near = (actual, expected, label = '') => assert(Math.abs(actual - expected) < 1e-9,
  label + ': ' + actual + ' differs from ' + expected);
let passed = 0;
function check(name, fn) {
  fn(); passed++; console.log('PASS ' + name);
}
function changed(mutator) { const input = structuredClone(contract); mutator(input); return input; }

check('no implicit authorization or historical stretch:none body accepted', () => {
  assert.throws(() => validateShaftJetColumnContract(), /authorization/);
  for (const value of [false, undefined, 1, 'true'])
    assert.throws(() => validateShaftJetColumnContract({ ...contract, authorizedForCoreIntegration: value }), /authorization/);
  for (const value of ['none', 'vertical', undefined, true])
    assert.throws(() => validateShaftJetColumnContract(changed(c => c.body.stretch = value)), /vertical-column/);
});
check('scroll speed and units are explicit without old1550/410 defaults', () => {
  for (const unit of [undefined, 'world-px-per-second', 'pixels', '', null])
    assert.throws(() => validateShaftJetColumnContract(changed(c => c.body.scroll.unit = unit)), /scroll unit/);
  for (const speed of [undefined, null, NaN, Infinity, '216'])
    assert.throws(() => validateShaftJetColumnContract(changed(c => c.body.scroll.speed = speed)), /scroll.speed/);
  assert.throws(() => validateShaftJetColumnContract(changed(c => delete c.body.scroll)), /scroll unit/);
  near(shaftJetColumnScrollPhase(changed(c => c.body.scroll.speed = 0), 9000, 0), 0);
});
check('all frame dimensions,pivots and joins must come from explicit delivery data', () => {
  for (const part of ['body', 'head', 'root'])
    for (const field of ['frameWidth', 'frameHeight'])
      for (const value of [undefined, 0, -1, 2.5, NaN, Infinity])
        assert.throws(() => validateShaftJetColumnContract(changed(c => c[part][field] = value)), /integer/);
  for (const part of ['head', 'root']) {
    for (const field of ['pivot', 'join']) {
      assert.throws(() => validateShaftJetColumnContract(changed(c => delete c[part][field])), /explicit in-frame/);
      for (const point of [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: NaN, y: 1 }, { x: 0, y: Infinity },
        { x: 999, y: 1 }, { x: 1, y: 999 }])
        assert.throws(() => validateShaftJetColumnContract(changed(c => c[part][field] = point)), /explicit in-frame/);
    }
  }
});
check('root/head cannot stretch and cannot force a diagonal column with mismatched joins', () => {
  for (const part of ['head', 'root'])
    for (const value of ['vertical-column', undefined])
      assert.throws(() => validateShaftJetColumnContract(changed(c => c[part].stretch = value)), /must remain native/);
  assert.throws(() => validateShaftJetColumnContract(changed(c => c.root.join.x += 1)), /vertical centerline/);
});
check('contract normalization is detached and leaves frozen delivery data untouched', () => {
  const before = structuredClone(contract), result = validateShaftJetColumnContract(contract);
  assert.deepEqual(result, before); assert.notEqual(result, contract);
  result.body.scroll.speed = 99; result.head.join.y = 0; result.root.pivot.x = 0;
  assert.deepEqual(contract, before);
});
check('final body maps one period between delivered native head and root join points', () => {
  const layout = shaftJetColumnLayout(column, contract);
  near(SHAFT_JET_COLUMN_SCALE, SCALE);
  near(layout.body.top, 1050); near(layout.body.bottom, 1950); near(layout.body.height, 900);
  near(layout.body.width, 150); near(layout.body.left, 4925); near(layout.body.right, 5075);
  near(layout.body.scaleX, SCALE); near(layout.body.scaleY, 900 / 216);
  assert.notEqual(layout.body.scaleX, layout.body.scaleY, 'Only the authorized new body stretches');
  near(layout.root.x, column.x); near(layout.root.y, column.bottomY);
  near(layout.targetHead.y, column.topY); near(layout.targetHead.join.y, layout.body.top);
  near(layout.root.join.y, layout.body.bottom);
  near(shaftJetColumnUV(layout, contract, layout.body.top, 1000, 1000).unwrappedV, 0);
  near(shaftJetColumnUV(layout, contract, layout.body.bottom, 1000, 1000).unwrappedV, 1);
});
check('root/head stay25/12 while their delivered off-center joins register correctly', () => {
  const input = changed(c => { c.head.join.x += 12; c.root.join.x += 12; });
  const layout = shaftJetColumnLayout(column, input);
  for (const part of [layout.head, layout.root, layout.targetHead]) {
    near(part.scaleX, SCALE); near(part.scaleY, SCALE);
    near(part.x, column.x); near(part.join.x, 5025);
  }
  near(layout.body.x, 5025); near(layout.body.scaleX, SCALE);
});
check('90ms or other rise timing is never simulated: only the actual supplied front reveals', () => {
  const first = shaftJetColumnLayout(column, contract), next = shaftJetColumnLayout({ ...column, frontY: 1200 }, contract);
  assert.deepEqual(first.body, next.body, 'Reveal cannot resize/re-map the final stretched texture');
  near(first.head.y, 1600); near(first.visible.top, 1650); near(first.visible.bottom, 1950);
  near(next.head.y, 1200); near(next.visible.top, 1250);
  near(first.visible.vStart, 2 / 3); near(first.visible.vEnd, 1);
  assert.equal(shaftJetColumnLayout({ ...column, frontY: column.bottomY }, contract).visible, null);
  assert.deepEqual(shaftJetColumnLayout(column, contract), first, 'No advancing internal front');
});
check('camera cropping uses full-column fractions and never resets vertical or horizontal UV', () => {
  const original = shaftJetColumnLayout(column, contract);
  const crop = shaftJetColumnLayout(column, contract, { left: 5010, right: 5060, top: 1700, bottom: 1900 });
  assert.deepEqual(crop.body, original.body);
  near(crop.visible.width, 50); near(crop.visible.height, 200);
  near(crop.visible.uStart, 85 / 150); near(crop.visible.uEnd, 135 / 150);
  near(crop.visible.vStart, 650 / 900); near(crop.visible.vEnd, 850 / 900);
  for (const y of [1700, 1800, 1900])
    assert.deepEqual(shaftJetColumnUV(crop, contract, y, 1500, 1000),
      shaftJetColumnUV(original, contract, y, 1500, 1000));
  const moved = shaftJetColumnLayout(column, contract, { left: 4925, right: 5075, top: 1750, bottom: 1850 });
  assert.deepEqual(shaftJetColumnUV(moved, contract, 1800, 1500, 1000),
    shaftJetColumnUV(crop, contract, 1800, 1500, 1000));
});
check('different final heights keep fixed width,one normalized period and independent real front', () => {
  for (const totalHeight of [101, 500, 1000, 2000, 6000]) {
    const c = { ...column, bottomY: column.topY + totalHeight, frontY: column.topY };
    const layout = shaftJetColumnLayout(c, contract);
    near(layout.body.width, 150); near(layout.body.height, totalHeight - 100);
    near(layout.body.scaleY, (totalHeight - 100) / 216);
    for (const normalized of [0, .125, .5, .875, 1]) {
      const y = layout.body.top + normalized * layout.body.height;
      const uv = shaftJetColumnUV(layout, contract, y, 1000, 1000);
      near(uv.normalizedY, normalized); near(uv.unwrappedV, normalized);
    }
  }
});
check('short and zero-height columns allocate no body or invented connector', () => {
  for (const height of [0, 40, 100]) {
    const c = { ...column, bottomY: column.topY + height, frontY: column.topY };
    const layout = shaftJetColumnLayout(c, contract);
    near(layout.body.height, 0); assert.equal(layout.visible, null);
    assert.equal(shaftJetColumnUV(layout, contract, layout.body.top, 1500, 1000), null);
    near(layout.root.y, c.bottomY); near(layout.head.y, c.frontY);
    near(layout.head.scaleY, SCALE); near(layout.root.scaleY, SCALE);
    assert(Number.isFinite(layout.body.scaleY));
  }
});
check('world clock and release offset drive scroll with explicit source-pixel or cycle units', () => {
  const cycles = changed(c => c.body.scroll = { unit: 'cycles-per-second', speed: 1 });
  for (const [worldMs, expected] of [[1000, 0], [1125, .125], [1500, .5], [2000, 0], [2625, .625]]) {
    near(shaftJetColumnScrollPhase(contract, worldMs, 1000), expected);
    near(shaftJetColumnScrollPhase(cycles, worldMs, 1000), expected);
  }
  const layout = shaftJetColumnLayout(column, contract), uv = shaftJetColumnUV(layout, contract, 1275, 1500, 1000);
  near(uv.normalizedY, .25); near(uv.phase, .5); near(uv.v, .75); near(uv.sourceY, 162);
  near(shaftJetColumnScrollPhase(contract, 6500, 6000), .5, 'Cast offset rather than wall/global phase');
});
check('negative scroll and pre-release samples wrap into positive finite texture coordinates', () => {
  near(shaftJetColumnScrollPhase(contract, 750, 1000), .75);
  const reverse = changed(c => c.body.scroll = { unit: 'cycles-per-second', speed: -.75 });
  near(shaftJetColumnScrollPhase(reverse, 2000, 1000), .25);
  const layout = shaftJetColumnLayout(column, contract);
  for (const y of [layout.body.top - 1800, layout.body.top - 225, layout.body.bottom + 225]) {
    const uv = shaftJetColumnUV(layout, contract, y, 750, 1000);
    assert(uv.v >= 0 && uv.v < 1); assert(uv.sourceY >= 0 && uv.sourceY < 216);
  }
});
check('seam crossing retains an unwrapped interval for cropped single-texture rendering', () => {
  const layout = shaftJetColumnLayout({ ...column, frontY: 1000 }, contract);
  const top = shaftJetColumnUV(layout, contract, 1500, 1750, 1000);
  const bottom = shaftJetColumnUV(layout, contract, 1725, 1750, 1000);
  near(top.normalizedY, .5); near(bottom.normalizedY, .75);
  near(top.unwrappedV, 1.25); near(bottom.unwrappedV, 1.5);
  near(top.v, .25); near(bottom.v, .5);
  near(bottom.unwrappedV - top.unwrappedV, (1725 - 1500) / 900);
});
check('M freeze is achieved solely by the unchanged authoritative world time', () => {
  const layout = shaftJetColumnLayout(column, contract);
  const before = shaftJetColumnUV(layout, contract, 1800, 1500, 1000);
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(shaftJetColumnLayout(column, contract), layout);
    assert.deepEqual(shaftJetColumnUV(layout, contract, 1800, 1500, 1000), before);
  }
  const resumed = shaftJetColumnUV(layout, contract, 1800, 1625, 1000);
  near(resumed.phase - before.phase, .125);
});
check('culling and invalid coordinates cannot produce NaN or phantom visible body', () => {
  assert.equal(shaftJetColumnLayout(column, contract, { left: 6000, right: 6100, top: 1000, bottom: 2000 }).visible, null);
  assert.equal(shaftJetColumnLayout(column, contract, { left: 4900, right: 5100, top: 1200, bottom: 1500 }).visible, null);
  assert.throws(() => shaftJetColumnLayout(column, contract, { left: 1, right: 0, top: 0, bottom: 1 }), /ordered viewport/);
  assert.throws(() => shaftJetColumnLayout(column, contract, { left: 0, right: 1, top: NaN, bottom: 1 }), /finite viewport/);
  for (const field of ['x', 'topY', 'bottomY', 'frontY'])
    assert.throws(() => shaftJetColumnLayout({ ...column, [field]: NaN }, contract), /finite column/);
  assert.throws(() => shaftJetColumnLayout({ ...column, topY: 3000 }, contract), /topY/);
  near(shaftJetColumnLayout({ ...column, frontY: -1000 }, contract).frontY, column.topY);
  near(shaftJetColumnLayout({ ...column, frontY: 9000 }, contract).frontY, column.bottomY);
  assert.throws(() => shaftJetColumnUV({}, contract, 1000, 1000, 0), /full layout/);
  assert.throws(() => shaftJetColumnScrollPhase(contract, NaN, 0), /worldMs/);
  assert.throws(() => shaftJetColumnScrollPhase(contract, 0, Infinity), /releasedWorldMs/);
});
check('frozen event and delivery inputs survive layout,phase,UV and clipping unchanged', () => {
  const beforeColumn = structuredClone(column), beforeContract = structuredClone(contract);
  const view = freeze({ left: 4900, right: 5100, top: 1700, bottom: 1950 }), beforeView = structuredClone(view);
  const layout = shaftJetColumnLayout(column, contract, view);
  shaftJetColumnScrollPhase(contract, 1500, 1000); shaftJetColumnUV(layout, contract, 1800, 1500, 1000);
  assert.deepEqual(column, beforeColumn); assert.deepEqual(contract, beforeContract); assert.deepEqual(view, beforeView);
});
check('pure preparation has no retained display objects,scene imports,callbacks or timers', () => {
  const source = readFileSync(new URL('../src/Systems/vfx/ShaftJetColumnGeometry.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^import\s/m);
  assert.doesNotMatch(source, /\b(?:Phaser|document|window|setTimeout|setInterval|requestAnimationFrame)\b/);
  assert.doesNotMatch(source, /\b(?:new Map|new Set|new WeakMap|new WeakSet|events\.(?:on|emit)|\.add\.(?:sprite|image|graphics))\b/);
  const a = shaftJetColumnLayout(column, contract); shaftJetColumnLayout({ ...column, x: 10 }, contract);
  const b = shaftJetColumnLayout(column, contract);
  assert.deepEqual(a, b); assert.notEqual(a.body, b.body, 'No cached mutable object survives a cast/cancel');
});

console.log('PASS shaft-column geometry preparation: ' + passed + ' checks; no scene or material integration.');
