import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CURRENT = '97496a0085c314d492014fa9a3b04daa69e77583';
const LEGACY = '516af26c92827c730d63315b736d331f57bc10f7';
const SKILL = 'src/Systems/full-port/FullPortShaftJet.js';
const SHARED = 'src/Systems/full-port/regions/shared.js';
const WARNING = 'src/Systems/vfx/ShaftJetWarningEffects.js';
const gitFile = (sha, path) => execFileSync('git', ['show', sha + ':' + path], { cwd: ROOT, encoding: 'utf8' });
const dataUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const sha256 = source => createHash('sha256').update(source).digest('hex');
let repairCalls = 0;
globalThis.__shaftOriginRepairGuard = () => { repairCalls++; throw new Error('Geometry-only test must not notify a repair attack'); };

async function loadProducer(sha) {
  const sharedSource = gitFile(sha, SHARED), sharedUrl = dataUrl(sharedSource);
  const original = gitFile(sha, SKILL);
  let source = original.replace(/^import \{ REGIONS, FLOORS \} from .*;$/m,
    `import { REGIONS, FLOORS } from '${sharedUrl}';`);
  assert.notEqual(source, original, 'Resolve the actual fixed shared data import');
  source = source.replace(/^import \{ notifyBossAttack \} from .*;$/m,
    'const notifyBossAttack = globalThis.__shaftOriginRepairGuard;');
  const module = await import(dataUrl(source));
  return { sha, module, shared: await import(sharedUrl), sourceHash: sha256(original), sharedHash: sha256(sharedSource) };
}
const originalWarning = readFileSync(resolve(ROOT, WARNING), 'utf8');
async function loadOrigin(producer, tuning = producer.module.SHAFT_JET_TUNING) {
  const producerUrl = dataUrl('export const SHAFT_JET_TUNING=Object.freeze(' + JSON.stringify(tuning) + ');');
  const assetsUrl = pathToFileURL(resolve(ROOT, 'src/Systems/vfx/VfxAssetPackage.js')).href;
  let source = originalWarning.replace("from './VfxAssetPackage.js'", `from '${assetsUrl}'`);
  source = source.replace("from '../full-port/FullPortShaftJet.js'", `from '${producerUrl}'`);
  assert.notEqual(source, originalWarning);
  return (await import(dataUrl(source))).shaftJetWarningOrigin;
}
function actualColumns(producer, floor, count = 3) {
  // Execute the owner's unedited makeColumns method. No constructor, Scene,
  // physics, damage, visual objects, or skill events are created by this test.
  const skill = Object.create(producer.module.default.prototype);
  skill.s = { player: { body: { center: { x: 1200 }, bottom: producer.shared.FLOORS[floor] } } };
  return skill.makeColumns('fixed-' + floor, count);
}
const current = await loadProducer(CURRENT), legacy = await loadProducer(LEGACY);
assert.equal(Object.hasOwn(current.module.SHAFT_JET_TUNING, 'bottomOffset'), false);
assert.equal(legacy.module.SHAFT_JET_TUNING.bottomOffset, 40);
const currentOrigin = await loadOrigin(current), legacyOrigin = await loadOrigin(legacy);
const explicitZeroOrigin = await loadOrigin(current, { ...current.module.SHAFT_JET_TUNING, bottomOffset: 0 });
let passed = 0;
for (const floor of ['1F', '5F']) {
  const columns = actualColumns(current, floor);
  assert.equal(columns.length, 3);
  const points = columns.map(c => ({ x: c.x, y: c.bottomY }));
  for (const column of columns) {
    assert.equal(column.frontY, column.bottomY);
    assert.deepEqual(currentOrigin(column, points), { x: column.x, y: column.bottomY });
    assert.deepEqual(explicitZeroOrigin(column, points), { x: column.x, y: column.bottomY });
    assert.equal(currentOrigin(column, [{ x: column.x, y: column.bottomY - 40 }]), null);
    assert.equal(currentOrigin(column, [{ x: column.x, y: column.bottomY - 1024 }]), null);
    assert.equal(currentOrigin(column, [{ x: column.x + 0.001, y: column.bottomY }]), null);
    assert.equal(currentOrigin(column, []), null);
    passed++;
  }
  const oldColumns = actualColumns(legacy, floor);
  const oldPoints = oldColumns.map(c => ({ x: c.x, y: c.bottomY - legacy.module.SHAFT_JET_TUNING.bottomOffset }));
  for (const column of oldColumns) {
    assert.deepEqual(legacyOrigin(column, oldPoints), { x: column.x, y: column.bottomY - 40 });
    assert.equal(legacyOrigin(column, [{ x: column.x, y: column.bottomY - 42 }]), null);
    assert.equal(legacyOrigin(column, [{ x: column.x, y: column.bottomY + 1 }]), null);
    passed++;
  }
}
for (const origin of [currentOrigin, explicitZeroOrigin, legacyOrigin]) {
  assert.equal(origin(null, []), null);
  assert.equal(origin({ x: NaN, bottomY: 6272 }, []), null);
  assert.equal(origin({ x: 1200, bottomY: Infinity }, []), null);
  passed++;
}
// Also exercise the actual owner's start() and capture its real warning payload.
// Only the host/input/display are test fixtures; no guard or skill method is replaced.
function emittedWarning(producer) {
  const events = new EventEmitter(), warnings = [];
  const label = {
    setOrigin() { return this; }, setDepth() { return this; }, setVisible() { return this; },
    setPosition() { return this; }, setText() { return this; }, destroy() {}
  };
  const scene = {
    events, add: { text: () => label },
    player: { body: { center: { x: 2000, y: 4190 }, top: 4154, bottom: 4224 } },
    boss: { body: { setVelocity() {} }, play() {} }, bossTraversal: { fx: { clear() {} } },
    facilities: { beams: [], turrets: [] }
  };
  const e = { clock: producer.module.SHAFT_JET_TUNING.initialDelay, canBossAttack: () => true, log() {}, sound() {}, say() {} };
  const skill = new producer.module.default({ scene, e, skills: { action: null, beams: [] } });
  events.on('shaft-jet-warning', payload => warnings.push(payload));
  assert.equal(skill.start(), true);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].columns.length, producer.module.SHAFT_JET_TUNING.count);
  const payload = structuredClone(warnings[0]);
  events.removeAllListeners(); // Dispose only the isolated test host; lifecycle is tested elsewhere.
  return payload;
}
const currentWarning = emittedWarning(current), legacyWarning = emittedWarning(legacy);
for (const column of currentWarning.columns) {
  assert.equal(column.bottomY, current.shared.FLOORS['1F']);
  const points = [{ x: column.x, y: 5248 }, { x: column.x, y: 4224 }, { x: column.x, y: 6272 }];
  assert.deepEqual(currentOrigin(column, points), { x: column.x, y: 5248 });
  assert.deepEqual(explicitZeroOrigin(column, points), { x: column.x, y: 5248 });
  assert.equal(currentOrigin({ ...column, bottomY: 5288 }, points), null);
  assert.equal(currentOrigin(column, points.slice(1)), null);
  assert.equal(currentOrigin(column, [{ x: column.x + 1, y: 5248 }]), null);
  passed++;
}
for (const column of legacyWarning.columns) {
  assert.equal(column.bottomY, legacy.shared.FLOORS['1F'] + 40);
  assert.deepEqual(legacyOrigin(column, [{ x: column.x, y: 5248 }]), { x: column.x, y: 5248 });
  passed++;
}
const point = [{ x: 2000, y: 5248 }];
assert.deepEqual(currentOrigin({ x: 2000, bottomY: 5249 }, point), { x: 2000, y: 5248 });
assert.equal(currentOrigin({ x: 2000, bottomY: 5249.001 }, point), null); passed++;
assert.deepEqual(legacyOrigin({ x: 2000, bottomY: 5289 }, point), { x: 2000, y: 5248 });
assert.equal(legacyOrigin({ x: 2000, bottomY: 5289.001 }, point), null); passed++;
assert.equal(repairCalls, 0);
delete globalThis.__shaftOriginRepairGuard;
console.log(JSON.stringify({
  status: 'PASS-PURE-PRODUCER-GEOMETRY', passed, failed: 0,
  current: { sha: current.sha, sourceHash: current.sourceHash, sharedHash: current.sharedHash, offsetField: 'absent' },
  legacy: { sha: legacy.sha, sourceHash: legacy.sourceHash, sharedHash: legacy.sharedHash, offsetField: 40 },
  warningSourceHash: sha256(originalWarning),
  actualWarningBottomYs: { current: currentWarning.columns.map(c => c.bottomY), legacy: legacyWarning.columns.map(c => c.bottomY) },
  scope: 'Actual fixed makeColumns and start()/warning emission in a mock host plus current VFX origin under producer tuning; synthetic surface points. No Phaser.Scene, physics, actual terrain collision, browser or visual acceptance.'
}, null, 2));
