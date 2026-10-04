import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import ShaftJetRuntimePresentation from '../src/Systems/vfx/ShaftJetRuntimePresentation.js';
import { shaftJetFront, SHAFT_JET_TUNING } from '../src/Systems/full-port/FullPortShaftJet.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

// This checks the real v2 event/state bridge using delivered pixels. Formal-map
// player input and screenshots remain a separate, required live check.
const ID = 'common.steam', SCALE = 25 / 12;
const manifest = validatePackage(JSON.parse(readFileSync(new URL('../assets/vfx/common/steam/manifest.json', import.meta.url), 'utf8')));
const nativeSheets = new Map(manifest.sheets.map(s => [sheetKey(ID, s.id), s]));
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const near = (a, b, message = '') => assert(Math.abs(a - b) < 1e-6, `${message}: ${a} != ${b}`);
const makeColumns = n => Array.from({ length: n }, (_, i) => ({ id: 'column-' + i, x: 4200 + i * 375, width: 180,
  bottomY: 4000, topY: 4000 - [750, 1125, 1500, 2100][i], frontY: 4000, stage: 'warning' }));
let passed = 0;
const failed = [];
globalThis.Phaser = { BlendModes: { ADD: 'add', MULTIPLY: 'multiply' } };

function fixture(options = {}) {
  const events = new EventEmitter(), log = { sprites: [], forbidden: [], ignored: [] };
  const forbid = name => (...args) => { log.forbidden.push({ name, args }); throw Error('Forbidden presentation operation: ' + name); };
  let state = null;
  const scene = {
    encounter: { clock: 1000 }, events, overviewOpen: false, exporting: false, inspection: false,
    sys: { isPaused: () => false }, cameras: { main: { worldView: options.worldView ?? { x: 3000, y: 1850, width: 4000, height: 2250 } } },
    cache: { json: { exists: key => key === packageKey(ID), get: key => key === packageKey(ID) ? structuredClone(manifest) : null }, audio: { exists: () => false } },
    textures: { exists: key => nativeSheets.has(key) },
    uiCamera: { ignore: sprite => log.ignored.push(sprite) },
    add: {
      sprite(x, y, key, frame = 0) {
        assert(nativeSheets.has(key), 'Runtime uses delivered common.steam textures');
        const s = { x, y, key, frame, active: true, visible: true, alpha: 1, originX: .5, originY: .5, scaleX: 1, scaleY: 1, depth: 0, crop: null, blend: 'normal', destroyCalls: 0,
          setPosition(x, y) { assert([x, y].every(Number.isFinite)); this.x = x; this.y = y; return this; },
          setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; },
          setScale(x, y = x) { near(x, SCALE, 'Native X'); near(y, SCALE, 'Native Y'); this.scaleX = x; this.scaleY = y; return this; },
          setFrame(frame) { assert(Number.isInteger(frame) && frame >= 0 && frame < nativeSheets.get(this.key).frameCount); this.frame = frame; return this; },
          setVisible(value) { this.visible = value; return this; }, setDepth(value) { this.depth = value; return this; },
          setAlpha(value) { assert(Number.isFinite(value) && value >= 0 && value <= 1); this.alpha = value; return this; },
          setBlendMode(value) { this.blend = value; return this; },
          setCrop(x, y, width, height) { assert([x, y, width, height].every(Number.isFinite)); this.crop = { x, y, width, height }; return this; },
          setDisplaySize: forbid('sprite.setDisplaySize'), setSize: forbid('sprite.setSize'), setRotation: forbid('sprite.setRotation'), play: forbid('sprite.play'),
          destroy() { assert(this.active, 'No duplicate owned-object destruction'); this.active = false; this.visible = false; this.destroyCalls++; }
        }; log.sprites.push(s); return s;
      },
      graphics: forbid('add.graphics'), particles: forbid('add.particles'), rectangle: forbid('add.rectangle')
    },
    time: { addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') }, tweens: { add: forbid('tweens.add') },
    get physics() { return forbid('scene.physics')(); }, get player() { return forbid('scene.player')(); },
    get facilities() { return forbid('scene.facilities')(); }, get arena() { return forbid('scene.arena')(); }
  };
  const assets = new VfxAssetPackage(scene, ID), driver = new ShaftJetRuntimePresentation(scene, {
    assets, stateReader: options.eventOnly ? false : () => state, fadeMs: 400, sustainMs: 1200
  });
  const setState = value => { state = value === null ? null : freeze(structuredClone(value)); };
  return { scene, events, log, assets, driver,
    get state() { return state; }, setState,
    group(n = 3, castId = 'cast-a') {
      const columns = makeColumns(n); setState({ castId, stage: 'warning', at: scene.encounter.clock, warningMs: 1800, columns });
      events.emit('shaft-jet-warning', freeze({ castId, columns: columns.map(({ id, x, width, topY, bottomY }) => ({ id, x, width, topY, bottomY })), warningMs: 1800 }));
      return columns;
    },
    active() {
      const next = structuredClone(state); next.stage = 'active'; next.releasedAt = scene.encounter.clock;
      for (const c of next.columns) { c.stage = 'rise'; c.topAt = scene.encounter.clock + 100; }
      setState(next);
      for (const c of state.columns) events.emit('shaft-jet-erupt', { castId: state.castId, columnId: c.id, riseSpeed: 1 });
    },
    front(id, frontY) {
      const next = structuredClone(state), c = next.columns.find(c => c.id === id); c.frontY = frontY; setState(next);
      events.emit('shaft-jet-front', freeze({ castId: state.castId, columnId: id, frontY }));
    },
    holding(id) {
      const next = structuredClone(state), c = next.columns.find(c => c.id === id); c.frontY = c.topY; c.stage = 'sustain'; c.topAt = scene.encounter.clock; setState(next);
      events.emit('shaft-jet-sustain', { castId: state.castId, columnId: id, durationMs: 1200 });
    },
    at(now) { scene.encounter.clock = now; events.emit('postupdate'); },
    record(id, castId = 'cast-a') { return [...driver.records.values()].find(r => r.castId === castId && r.columnId === id); },
    sprites(id, columnId) { const record = columnId === undefined ? null : [...driver.records.values()].find(r => r.columnId === columnId);
      return (record ? [...record.sprites.values()] : driver.ownedSprites).filter(s => s.active && s.visible && (!id || s.key === sheetKey(ID, id))); },
    cleanup() { driver.destroy(); }
  };
}
function check(name, fn) {
  let f;
  try { f = fixture(); fn(f); assert.deepEqual(f.log.forbidden, []); passed++; console.log('PASS: ' + name); }
  catch (error) { failed.push(name); console.error('FAIL: ' + name + '\n' + error.stack); }
  finally { f?.cleanup(); }
}
function bounds(s) {
  const sheet = nativeSheets.get(s.key), c = s.crop;
  assert(c && [c.x, c.y, c.width, c.height].every(Number.isFinite) && c.x >= -1e-6 && c.y >= -1e-6 && c.width > 0 && c.height > 0);
  assert(c.x + c.width <= sheet.frameWidth + 1e-6 && c.y + c.height <= sheet.frameHeight + 1e-6);
  near(s.scaleX, SCALE); near(s.scaleY, SCALE);
  near(s.originX, sheet.pivot.x / sheet.frameWidth); near(s.originY, sheet.pivot.y / sheet.frameHeight);
  const left = s.x + (c.x - sheet.pivot.x) * SCALE, top = s.y + (c.y - sheet.pivot.y) * SCALE;
  return { left, right: left + c.width * SCALE, top, bottom: top + c.height * SCALE };
}
function visuals(f) { return f.driver.ownedSprites.map(s => ({ key: s.key, x: s.x, y: s.y, frame: s.frame, alpha: s.alpha, crop: { ...s.crop }, depth: s.depth, active: s.active, visible: s.visible })); }
function columnCoverage(f, id) {
  const record = f.record(id), g = record.geometry, members = [];
  assert(record && g.frontY < g.bottom);
  for (const type of ['steam-front', 'steam-body', 'steam-base']) {
    const sprites = f.sprites(type, id); assert(sprites.length, `${id}: ${type} is visible`);
    for (const s of sprites) members.push({ type, s, b: bounds(s) });
  }
  near(Math.min(...members.map(m => m.b.top)), g.frontY, 'Real tip starts at authoritative front');
  near(Math.max(...members.map(m => m.b.bottom)), g.bottom, 'Real base ends at authoritative source');
  let area = 0;
  for (let i = 0; i < members.length; i++) {
    const a = members[i]; area += (a.b.right - a.b.left) * (a.b.bottom - a.b.top);
    assert(a.b.left >= g.left - 1e-6 && a.b.right <= g.right + 1e-6 && a.b.top >= g.frontY - 1e-6 && a.b.bottom <= g.bottom + 1e-6);
    for (let j = 0; j < i; j++) {
      const b = members[j];
      assert(Math.min(a.b.right, b.b.right) - Math.max(a.b.left, b.b.left) <= 1e-6 || Math.min(a.b.bottom, b.b.bottom) - Math.max(a.b.top, b.b.top) <= 1e-6, 'Native front/body/base sections do not overlap');
    }
  }
  near(area, g.width * (g.bottom - g.frontY), 'Native front/body/base cover the reached column without holes');
  const core = f.sprites('steam-core', id), body = f.sprites('steam-body', id);
  assert.equal(core.length, body.length, 'Each body tile has one aligned additive core');
  for (let i = 0; i < body.length; i++) { assert.equal(body[i].frame, core[i].frame); assert.deepEqual(bounds(body[i]), bounds(core[i])); }
}

check('existing real-PNG socket and eight-phase partition regression checks remain intact', () => {
  const result = spawnSync(process.execPath, [new URL('./check_shaft_jet_vfx.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + '\n' + result.stderr);
  assert.match(result.stdout, /0 FAIL/);
});
check('v2 warning only stores group geometry; the approved pressure warning is not drawn twice', f => {
  f.group(); f.at(1700);
  assert.equal(f.sprites('steam-warning').length, 0);
  assert.equal(f.sprites('steam-body').length, 0); assert.equal(f.sprites('steam-front').length, 0);
});
check('2/3/4 different-height groups release visible native steam on the actual front events', f => {
  for (const n of [2, 3, 4]) {
    f.driver.clear(); f.group(n); f.active();
    for (const c of f.state.columns) f.front(c.id, c.topY);
    f.at(f.scene.encounter.clock + 40);
    assert.equal(f.driver.records.size, n);
    for (const c of f.state.columns) { near(f.record(c.id).geometry.frontY, c.frontY); columnCoverage(f, c.id); }
    assert.equal(f.sprites('steam-warning').length, 0);
    assert(f.driver.ownedSprites.every(s => f.log.ignored.includes(s)));
  }
});
check('geometry remains at the latest authoritative front, never extrapolating a separate speed/90ms clock', () => {
  const f = fixture({ eventOnly: true });
  try {
    f.group(2); f.active(); f.front('column-0', 3670); f.front('column-1', 3240);
    const before = f.driver.ownedSprites.filter(s => s.key === sheetKey(ID, 'steam-body')).length;
    f.at(60000);
    near(f.record('column-0').geometry.frontY, 3670); near(f.record('column-1').geometry.frontY, 3240);
    assert(before > 0, 'Actual front event reveals the corresponding steam body');
    assert.equal(f.sprites('steam-warning').length, 0);
  } finally { f.cleanup(); }
});
check('missing front does not manufacture a full-height column on erupt', () => {
  const f = fixture({ eventOnly: true });
  try { f.group(3); f.active(); f.at(99999); assert.equal(f.sprites('steam-body').length, 0); assert.equal(f.sprites('steam-front').length, 0); }
  finally { f.cleanup(); }
});
check('runtime samples the core snapshot after missed events and never writes source state', f => {
  f.group(3); const next = structuredClone(f.state); next.stage = 'active'; next.releasedAt = 2800;
  for (const c of next.columns) { c.stage = 'rise'; c.frontY = c.bottomY - 250; c.topAt = 3000; }
  f.setState(next); const before = structuredClone(f.state); f.at(2840);
  assert.equal(f.driver.records.size, 3);
  for (const c of f.state.columns) near(f.record(c.id).geometry.frontY, c.frontY);
  assert.deepEqual(f.state, before, 'Presentation is read-only even if it rebuilds from authoritative snapshots');
});
check('body/core/front animation advances on battle time while geometry stays on the true front', f => {
  f.group(2); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  f.at(1040); const before = f.sprites('steam-body', 'column-0')[0].frame;
  f.at(1160); assert.notEqual(f.sprites('steam-body', 'column-0')[0].frame, before);
  for (const c of f.state.columns) { near(f.record(c.id).geometry.frontY, c.topY); columnCoverage(f, c.id); }
});

check('sustain locks every endpoint until the core reports fade; no free-fall or visual expiry', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.holding(c.id);
  f.at(60000); assert.equal(f.driver.records.size, 3);
  for (const c of f.state.columns) { near(f.record(c.id).geometry.frontY, c.topY); columnCoverage(f, c.id); }
});
check('fade follows actual top timestamp and sustain duration, reaching zero at the core fade endpoint', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.holding(c.id);
  const fading = structuredClone(f.state); for (const c of fading.columns) c.stage = 'fade'; f.setState(fading);
  f.at(2200); assert(f.sprites('steam-body').every(s => s.alpha === 1));
  f.at(2400); assert(f.sprites('steam-body').every(s => s.alpha === .5));
  f.at(2599); assert(f.sprites('steam-body').length > 0);
  f.at(2600); assert.equal(f.driver.ownedSprites.length, 0, 'No extra legacy 750ms tail after the 400ms core fade');
  const done = structuredClone(f.state); done.stage = 'recover'; for (const c of done.columns) c.stage = 'done'; f.setState(done); f.at(2601);
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
  f.setState(null); f.events.emit('shaft-jet-end', { castId: 'cast-a', reason: 'complete' });
  assert.equal(f.driver.groups.size, 0);
});
check('per-column sustain duration changes only that column fade rather than adding a group timer', f => {
  f.group(2); f.active(); for (const c of f.state.columns) f.holding(c.id);
  f.events.emit('shaft-jet-sustain', { castId: 'cast-a', columnId: 'column-0', durationMs: 800 });
  const next = structuredClone(f.state); for (const c of next.columns) c.stage = 'fade'; f.setState(next); f.at(2000);
  assert(f.sprites('steam-body', 'column-0').every(s => s.alpha === .5));
  assert(f.sprites('steam-body', 'column-1').every(s => s.alpha === 1));
});
check('complete and cancel immediately clear their cast and cannot leave residual caps/body/fade objects', f => {
  for (const reason of ['complete', 'cancel']) {
    f.group(4); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
    const owned = [...f.driver.ownedSprites]; assert(owned.length > 0);
    f.setState(null); f.events.emit('shaft-jet-end', { castId: 'cast-a', reason });
    assert.equal(f.driver.records.size, 0); assert.equal(f.driver.groups.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
    assert(owned.every(s => !s.active && s.destroyCalls === 1)); f.at(f.scene.encounter.clock + 1);
    assert.equal(f.driver.ownedSprites.length, 0, 'State reconciliation does not resurrect an ended cast');
  }
});
check('one column done clears its own sprites while siblings remain rendered at their actual front', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  const previous = [...f.record('column-0').sprites.values()], next = structuredClone(f.state); next.columns[0].stage = 'done'; f.setState(next); f.at(1050);
  assert(!f.record('column-0')); assert(previous.every(s => !s.active));
  assert(f.record('column-1') && f.record('column-2')); columnCoverage(f, 'column-1'); columnCoverage(f, 'column-2');
});
check('M overview/export/scene pause freeze animated frames, real-front updates and fade together', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.front(c.id, c.bottomY - 500); f.at(1040);
  for (const flag of ['overviewOpen', 'exporting', 'scenePaused']) {
    const before = visuals(f), old = f.record('column-0').geometry.frontY;
    if (flag === 'scenePaused') f.scene.sys.isPaused = () => true; else f.scene[flag] = true;
    f.front('column-0', old - 20); f.at(f.scene.encounter.clock + 100);
    assert.deepEqual(visuals(f), before); near(f.record('column-0').geometry.frontY, old);
    if (flag === 'scenePaused') f.scene.sys.isPaused = () => false; else f.scene[flag] = false;
    f.at(f.scene.encounter.clock); near(f.record('column-0').geometry.frontY, old - 20, 'Resume uses the real snapshot rather than a local catch-up simulation');
  }
  for (const c of f.state.columns) f.holding(c.id);
  const next = structuredClone(f.state); for (const c of next.columns) c.stage = 'fade'; f.setState(next);
  f.at(f.scene.encounter.clock + 1200); const before = visuals(f); f.scene.overviewOpen = true;
  f.at(f.scene.encounter.clock + 100); assert.deepEqual(visuals(f), before);
});
check('R rollback and shutdown clean both runtime group state and owned objects/listeners', f => {
  f.group(4); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  const owned = [...f.driver.ownedSprites]; f.setState(null); f.at(0);
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.groups.size, 0); assert(owned.every(s => !s.active));
  f.group(2); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  const second = [...f.driver.ownedSprites], external = () => {}; f.events.on('shaft-jet-front', external); f.events.emit('shutdown');
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.groups.size, 0); assert.equal(f.driver.ownedSprites.length, 0);
  assert(second.every(s => !s.active && s.destroyCalls === 1));
  for (const event of ['shaft-jet-warning', 'shaft-jet-erupt', 'shaft-jet-sustain', 'shaft-jet-end', 'postupdate']) assert.equal(f.events.listenerCount(event), 0);
  assert.deepEqual(f.events.listeners('shaft-jet-front'), [external]); f.driver.destroy(); assert(second.every(s => s.destroyCalls === 1));
});
check('four tall columns retain continuous visible native bodies within the object budget', f => {
  f.group(4); f.active(); const maximum = structuredClone(f.state);
  for (const c of maximum.columns) { c.topY = 1200; c.frontY = 1200; c.stage = 'sustain'; c.topAt = 1000; }
  f.setState(maximum); f.at(1040);
  assert(f.driver.ownedSprites.length > 0 && f.driver.ownedSprites.length <= 320);
  for (const c of f.state.columns) {
    near(f.record(c.id).geometry.frontY, 1200);
    const body = f.sprites('steam-body', c.id).map(bounds).sort((a, b) => a.top - b.top);
    assert(body.length > 0 && f.sprites('steam-base', c.id).length > 0, 'Every column has a visible body/base inside the formal camera');
    for (let i = 1; i < body.length; i++) near(body[i - 1].bottom, body[i].top, 'Visible native body segments have no culling/budget gaps');
    assert.equal(f.sprites('steam-front', c.id).length, 0, 'A genuinely offscreen cap is culled, not clamped to the screen edge');
  }
  f.scene.cameras.main.worldView = { x: 3000, y: 850, width: 4000, height: 3400 }; f.at(1080);
  for (const c of f.state.columns) columnCoverage(f, c.id);
  assert(f.driver.ownedSprites.length <= 320);
});
check('view culling removes offscreen sprites without changing the authoritative geometry or losing group members', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY); f.at(1040);
  const prior = [...f.driver.ownedSprites]; f.scene.cameras.main.worldView = { x: 100000, y: 100000, width: 4000, height: 2250 }; f.at(1080);
  assert.equal(f.driver.ownedSprites.length, 0); assert(prior.every(s => !s.active)); assert.equal(f.driver.records.size, 3);
  f.scene.cameras.main.worldView = { x: 3000, y: 1850, width: 4000, height: 2250 }; f.at(1120);
  for (const c of f.state.columns) { near(f.record(c.id).geometry.frontY, c.topY); columnCoverage(f, c.id); }
});
check('malformed or unrelated v2 events cannot allocate objects or replace a valid group', f => {
  for (const data of [{}, { castId: 'bad', warningMs: NaN, columns: makeColumns(2) }, { castId: 'bad', warningMs: 1800, columns: [{ id: 'a', x: NaN, width: 180, topY: 1, bottomY: 2 }] }]) f.events.emit('shaft-jet-warning', data);
  assert.equal(f.driver.records.size, 0);
  f.group(3); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY); const before = visuals(f);
  f.events.emit('shaft-jet-front', { castId: 'other', columnId: 'column-0', frontY: 2000 });
  f.events.emit('shaft-jet-front', { castId: 'cast-a', columnId: 'column-0', frontY: NaN });
  f.events.emit('shaft-jet-end', { castId: 'other', reason: 'cancel' }); assert.deepEqual(visuals(f), before);
});
check('the shared core ballistic front is copied exactly into every height at each actual sample', f => {
  f.group(4); f.active();
  for (const elapsed of [0, 16, 33, 50, SHAFT_JET_TUNING.riseMs - 1, SHAFT_JET_TUNING.riseMs]) {
    f.scene.encounter.clock = 1000 + elapsed;
    for (const c of f.state.columns) {
      const trueFront = shaftJetFront(c, elapsed);
      f.front(c.id, trueFront); near(f.record(c.id).geometry.frontY, trueFront, 'Renderer sees the exact collision front');
      if (elapsed === 0) assert.equal(f.sprites('steam-body', c.id).length, 0, 'Release does not instantly reveal the full column');
      else columnCoverage(f, c.id);
    }
    f.at(1000 + elapsed);
  }
});
check('an end event stays clean even when one stale authoritative snapshot arrives afterward', f => {
  f.group(3); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  const stale = structuredClone(f.state); f.events.emit('shaft-jet-end', { castId: 'cast-a', reason: 'complete' });
  f.setState(stale); f.at(1100);
  assert.equal(f.driver.records.size, 0); assert.equal(f.driver.groups.size, 0); assert.equal(f.driver.ownedSprites.length, 0, 'Ended cast is not replayed by late state reconciliation');
  f.group(2, 'cast-b'); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY); f.at(1140);
  assert.equal(f.driver.records.size, 2, 'A genuine new cast still plays normally');
});
check('R resets ended-cast guards so the new scene can reuse the first serial ID', f => {
  f.group(2); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY);
  f.events.emit('shaft-jet-end', { castId: 'cast-a', reason: 'cancel' }); f.setState(null); f.at(0);
  f.group(2); f.active(); for (const c of f.state.columns) f.front(c.id, c.topY); f.at(40);
  assert.equal(f.driver.records.size, 2); assert(f.driver.ownedSprites.length > 0);
});
console.log(`\n${passed} PASS, ${failed.length} FAIL`);
if (failed.length) process.exitCode = 1;
