import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mapUtilityVfxEvent, mapRepairVfxSnapshot} from '../src/Systems/vfx/PortUtilityVfxBindings.js';

// Real core data shapes, including disjoint BR-07 gaps separated by intact deck.
// No browser or art is loaded: this suite verifies preparation, not live rendering.
const clone = value => structuredClone(value);
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const polygons = [[[10, 0], [30, 0], [30, 120], [10, 120]],
  [[210, 0], [250, 0], [250, 120], [210, 120]]];
const repair = {
  activated: true, active: true, destroyed: false, state: 'working', reason: null, worldMs: 1000,
  current: {region: 'bridge', segmentId: 'BR-07', durationMs: 20000, elapsedMs: 5000, progress: .25,
    bounds: [10, 0, 240, 120], job: {id: 'BR-07:2', region: 'bridge', segmentId: 'BR-07',
      bounds: [10, 0, 240, 120], polygons}}, queued: {dock: [], bridge: []}, completed: 0, terrainRevision: 2
};
const repairEvent = {source: 'core', worldMs: 1000, region: 'bridge', segmentId: 'BR-07',
  durationMs: 20000, bounds: [10, 0, 240, 120]};
const valve = {id: 'V1', type: 'branch', x: 4020, y: 7010, width: 150, height: 170,
  groupId: 'N1', steps: 2, open: false, everOpened: false, openUntil: 0, remainingMs: 0, nextDecayAt: 26000};
const vent = {x: 4200, y: 6990, width: 600, height: 96, mouthX: 4200, mouthY: 7038, direction: 1};
const valves = {temporary: true, destroyed: false, worldMs: 1450, valves: [valve],
  groups: [{id: 'N1', vents: [vent, {...vent, y: 7290, mouthY: 7338}], owner: 'player',
    active: true, burstUntil: 1700, fogUntil: 3700}], stairsUnlocked: false, stairPending: false,
  turretId: null, turretMultiplier: 1};
const consoleSnapshot = {consoleId: 'under-east-console', isOpen: true, open: true,
  power: 0, capacity: 100, online: true, offline: false, worldScale: .2,
  worldMs: 1000, uiMs: 5000, phase: 'NORMAL', rage: false, previewData: false,
  selectedRegion: 'cargo', pending: null, functionStates: {
    '1': {key: 1, enabled: false, status: 'pending', reason: 'busy', remainingMs: 0},
    '2': {key: 2, enabled: false, status: 'power', reason: 'power', remainingMs: 0}
  }};
const consoleEvent = {consoleId: consoleSnapshot.consoleId, source: 'core', previewData: false,
  worldMs: 1000, uiMs: 5000};
const outputs = [];
let cases = 0;
function test(name, run) { try { run(); cases++; } catch (error) { error.message = `${name}: ${error.message}`; throw error; } }
function event(name, payload, context = {}) {
  const frozenPayload = freeze(clone(payload)), frozenContext = freeze(clone(context));
  const before = JSON.stringify({frozenPayload, frozenContext});
  const out = mapUtilityVfxEvent(name, frozenPayload, frozenContext);
  assert.equal(JSON.stringify({frozenPayload, frozenContext}), before, 'inputs stay byte-equivalent');
  outputs.push(out); return out;
}
function diagnosed(out, code, path) {
  assert.equal(out.requests.length, 0);
  assert(out.diagnostics.some(d => d.code === code && (!path || d.missing.includes(path))));
}
function snapshot(value) {
  const input = freeze(clone(value)), before = JSON.stringify(input);
  const out = mapRepairVfxSnapshot(input);
  assert.equal(JSON.stringify(input), before); outputs.push(out); return out;
}

test('repair actual disjoint polygons, never bounding box', () => {
  const out = event('repair-segment-start', repairEvent, {repairSnapshot: repair});
  assert.equal(out.diagnostics.length, 0);
  assert.deepEqual(out.requests[0].target.polygons, polygons);
  assert.equal(out.requests[0].target.jobId, 'BR-07:2');
  assert(!Object.hasOwn(out.requests[0].target, 'bounds'));
  assert.equal(out.requests[0].data.progress, .25);
  assert.equal(out.requests[0].clockDomain, 'worldMs');
  assert.equal(out.requests[0].clockMs, 1000);
});
test('repair output cannot change source or another call', () => {
  const input = freeze(clone(repair));
  const a = mapUtilityVfxEvent('repair-segment-start', freeze(clone(repairEvent)), {repairSnapshot: input});
  a.requests[0].target.polygons[0][0][0] = -10000;
  const b = mapUtilityVfxEvent('repair-segment-start', repairEvent, {repairSnapshot: input});
  assert.equal(input.current.job.polygons[0][0][0], 10);
  assert.deepEqual(b.requests[0].target.polygons, polygons);
});
test('repair no polygon => diagnose, never bbox fallback', () => {
  const missing = clone(repair); delete missing.current.job.polygons;
  diagnosed(event('repair-segment-start', repairEvent, {repairSnapshot: missing}), 'missing-data', 'current.job.polygons');
});
test('repair degenerate polygon => diagnose', () => {
  const missing = clone(repair); missing.current.job.polygons = [[[1, 1], [2, 2], [3, 3]]];
  diagnosed(event('repair-segment-start', repairEvent, {repairSnapshot: missing}), 'missing-data', 'current.job.polygons');
});
test('repair another segment is not accepted', () => {
  diagnosed(event('repair-segment-start', {...repairEvent, segmentId: 'BR-08'}, {repairSnapshot: repair}), 'snapshot-mismatch');
});
test('true interrupt only resets display of already zeroed core progress', () => {
  const reset = clone(repair); reset.current.elapsedMs = 0; reset.current.progress = 0;
  const out = event('repair-interrupted', {...repairEvent, reason: 'boss-hit', attackSource: 'boss', castId: 'cast-8'}, {repairSnapshot: reset});
  assert.equal(out.requests[0].operation, 'reset');
  assert.equal(out.requests[0].data.progress, 0);
  assert.equal(out.requests[0].data.interruption.castId, 'cast-8');
  assert.deepEqual(out.requests[0].target.polygons, polygons);
  assert.equal(repair.current.elapsedMs, 5000);
});
test('interrupt with nonzero real progress cannot invent reset', () => {
  diagnosed(event('repair-interrupted', {...repairEvent, reason: 'boss-hit'}, {repairSnapshot: repair}), 'snapshot-mismatch');
});
test('completion captured synchronously keeps actual footprint', () => {
  const done = clone(repair); done.current.elapsedMs = 20000; done.current.progress = 1;
  const out = event('repair-segment-done', repairEvent, {repairSnapshot: done});
  assert.deepEqual(out.requests.map(r => r.operation), ['clear', 'start']);
  assert.deepEqual(out.requests[1].target.polygons, polygons);
});
test('late completion clears display but declines unlocated completion artwork', () => {
  const out = event('repair-segment-done', repairEvent, {repairSnapshot: {...repair, current: null}});
  assert.equal(out.requests.length, 1); assert.equal(out.requests[0].operation, 'clear');
  assert.equal(out.requests[0].slot, 'repair.construction');
  assert(out.diagnostics.some(d => d.missing.includes('context.repairSnapshot.current.job.polygons')));
  assert(!JSON.stringify(out.requests).includes('bounds'));
});
test('repair idle clears all construction display', () => {
  const out = event('repair-idle', {source: 'core', worldMs: 1000, reason: 'empty'}, {repairSnapshot: {...repair, current: null}});
  assert.equal(out.requests[0].operation, 'clear');
  assert.equal(out.requests[0].target.kind, 'repair-scope');
});
test('repair polling preserves paused/waiting true state without synthetic event', () => {
  for (const [state, reason] of [['paused', 'rage'], ['waiting', 'occupied']]) {
    const value = {...repair, state, reason}; const out = snapshot(value);
    assert.equal(out.requests[0].event, null); assert.equal(out.requests[0].data.state, state);
    assert.equal(out.requests[0].data.reason, reason); assert.equal(out.requests[0].data.progress, .25);
    assert.deepEqual(snapshot(value), out, 'frozen world time produces identical requests');
  }
});
test('repair recut cycle has distinct display identity', () => {
  const newer = clone(repair); newer.current.job.id = 'BR-07:3';
  assert.notEqual(snapshot(repair).requests[0].target.jobId, snapshot(newer).requests[0].target.jobId);
});
test('repair destroy snapshot clears display without restoring geometry', () => {
  const out = snapshot({...repair, destroyed: true, current: null, state: 'destroyed'});
  assert.equal(out.requests[0].operation, 'clear'); assert.equal(out.requests[0].target.kind, 'repair-scope');
});
test('repair preview is rejected', () => {
  diagnosed(event('repair-segment-start', {...repairEvent, source: 'preview'}, {repairSnapshot: repair}), 'not-core-event');
});

test('valve location comes only from actual state, payload fake location ignored', () => {
  const out = event('valve-turn', {valveId: 'V1', steps: 2, source: 'dash', worldMs: 1000,
    temporary: true, x: -9999, y: -9999}, {valveState: valve});
  assert.deepEqual(out.requests[0].target.footprint, {x: 4020, y: 7010, width: 150, height: 170});
  assert.equal(out.requests[0].data.turnDirection, 'forward');
});
test('valve cannot borrow payload location when state missing', () => {
  diagnosed(event('valve-turn', {valveId: 'V1', steps: 2, source: 'dash', worldMs: 1000, x: 4020, y: 7010}), 'missing-data', 'context.valveState / valveSnapshot.valves');
});
test('valve accepts supplied real snapshot and reverses decay', () => {
  const out = event('valve-decay', {valveId: 'V1', steps: 2, worldMs: 1000}, {valveSnapshot: valves});
  assert.equal(out.requests[0].data.turnDirection, 'reverse');
});
test('valve missing actual coordinate fails', () => {
  const incomplete = clone(valve); delete incomplete.x;
  diagnosed(event('valve-open', {valveId: 'V1', type: 'branch', worldMs: 1000}, {valveState: incomplete}), 'missing-data', 'valveState.x');
});
test('valve mismatch cannot overwrite steps', () => {
  diagnosed(event('valve-turn', {valveId: 'V1', steps: 3, source: 'boss-skill', worldMs: 1000}, {valveState: valve}), 'snapshot-mismatch');
});
test('missing closing event is not manufactured', () => {
  diagnosed(event('valve-closing', {valveId: 'V1', remainingMs: 5000, worldMs: 1000}, {valveState: valve}), 'unmapped-event');
});

test('player vent reads actual caught-up burst/fog deadlines', () => {
  const out = event('vent-burst', {groupId: 'N1', owner: 'player', vents: valves.groups[0].vents,
    worldMs: 1450, temporary: true}, {valveSnapshot: valves});
  assert.equal(out.requests.length, 4, 'two actual nozzles, each with two empty material slots');
  for (const r of out.requests) {
    if (r.slot === 'vent.player.burst') assert.equal(r.data.untilWorldMs, 1700);
    else { assert.equal(r.data.fromWorldMs, 1700); assert.equal(r.data.untilWorldMs, 3700); }
    assert.equal(r.clockDomain, 'worldMs'); assert.equal(r.clockMs, 1450);
  }
  assert.equal(out.requests[0].target.mouth.y, 7038);
});
test('expired burst does not restart, fog still follows snapshot deadline', () => {
  const later = clone(valves); later.worldMs = 2000; later.groups[0].active = false;
  const out = event('vent-burst', {groupId: 'N1', owner: 'player', worldMs: 1450}, {valveSnapshot: later});
  assert.equal(out.requests.length, 2); assert(out.requests.every(r => r.slot === 'vent.player.fog'));
  assert(out.requests.every(r => r.data.untilWorldMs === 3700));
});
test('no true nozzle mouth means no invented center', () => {
  const incomplete = clone(valves); delete incomplete.groups[0].vents[0].mouthX;
  diagnosed(event('vent-burst', {groupId: 'N1', owner: 'player', worldMs: 1450}, {valveSnapshot: incomplete}), 'missing-data', 'group.vents');
});
test('player vent missing lifetime cannot use tuning defaults', () => {
  const incomplete = clone(valves); delete incomplete.groups[0].fogUntil;
  diagnosed(event('vent-burst', {groupId: 'N1', owner: 'player', worldMs: 1450}, {valveSnapshot: incomplete}), 'missing-data', 'group.fogUntil');
});
test('closed/reowned group cannot become player steam', () => {
  const changed = clone(valves); changed.groups[0].owner = 'boss';
  diagnosed(event('vent-burst', {groupId: 'N1', owner: 'player', worldMs: 1450}, {valveSnapshot: changed}), 'snapshot-mismatch');
});
test('old Boss event refuses to simulate simultaneous three-nozzle fire', () => {
  const out = event('vent-burst', {groupId: 'N1', owner: 'boss', vents: [vent, vent, vent]}, {valveSnapshot: valves});
  diagnosed(out, 'incomplete-boss-vent-contract');
  assert(out.diagnostics[0].missing.includes('public per-nozzle fireAt/stopAt'));
});
test('actual boss contact point is preserved with world clock', () => {
  const out = event('vent-hit-boss', {groupId: 'N1', x: 4510, y: 7012, worldMs: 1600});
  assert.deepEqual(out.requests[0].target, {kind: 'point', groupId: 'N1', x: 4510, y: 7012});
  assert.equal(out.requests[0].clockDomain, 'worldMs');
});

test('console UI uses UI clock during world slow time', () => {
  const out = event('console-open', {...consoleEvent, reason: 'manual'}, {consoleSnapshot});
  assert.equal(out.requests[0].clockDomain, 'uiMs'); assert.equal(out.requests[0].clockMs, 5000);
});
test('key-null rejection from opening console is legal', () => {
  const out = event('console-key-reject', {...consoleEvent, key: null, reason: 'offline'}, {consoleSnapshot});
  assert.equal(out.diagnostics.length, 0); assert.equal(out.requests[0].data.key, null);
  assert.equal(out.requests[0].data.reason, 'offline');
});
test('empty Stage A cannot fire, including offline/rage override states', () => {
  for (const status of ['pending', 'offline', 'rage']) {
    const state = clone(consoleSnapshot); state.functionStates['1'].status = status;
    diagnosed(event('console-key-fire', {...consoleEvent, key: 1, cost: 20, params: {}}, {consoleSnapshot: state}), 'unregistered-console-function');
  }
});
test('real success after last power consumed emits different UI/world clock requests', () => {
  const out = event('console-key-fire', {...consoleEvent, key: 2, cost: 70,
    params: {targetId: 'boss', points: [[100, 200]], durationMs: 3000}}, {consoleSnapshot});
  assert.equal(out.diagnostics.length, 0); assert.equal(out.requests.length, 2);
  const world = out.requests.find(r => r.clockDomain === 'worldMs');
  const ui = out.requests.find(r => r.clockDomain === 'uiMs');
  assert.equal(world.clockMs, 1000); assert.equal(ui.clockMs, 5000);
  assert.equal(world.target.kind, 'unresolved-command-location');
  assert(!Object.hasOwn(world.target, 'x')); assert.equal(world.data.locationContractReady, false);
  assert.equal(ui.data.params.durationMs, 3000);
});
test('console does not borrow world clock for missing UI clock', () => {
  const payload = clone(consoleEvent); delete payload.uiMs;
  diagnosed(event('console-open', payload, {consoleSnapshot}), 'missing-data', 'payload.uiMs');
});
test('world command does not borrow UI clock for missing world clock', () => {
  const payload = {...consoleEvent, key: 2, cost: 70, params: {}}; delete payload.worldMs;
  diagnosed(event('console-key-fire', payload, {consoleSnapshot}), 'missing-data', 'payload.worldMs');
});
test('raw console progress data is copied, never clamped or quantized', () => {
  const state = clone(consoleSnapshot); state.pending = {key: 2, mode: 'hold', progress: {angle: -725, points: [[3, 4]]}};
  const out = event('console-key-progress', {...consoleEvent, key: 2, progress: state.pending.progress}, {consoleSnapshot: state});
  assert.deepEqual(out.requests[0].data.progress, {angle: -725, points: [[3, 4]]});
  out.requests[0].data.progress.points[0][0] = 999;
  assert.equal(state.pending.progress.points[0][0], 3);
});
test('preview console cannot become formal fire', () => {
  diagnosed(event('console-key-fire', {...consoleEvent, previewData: true, key: 2, cost: 70, params: {}}, {consoleSnapshot}), 'not-core-event');
});
test('console close clears UI only, not unrelated world command', () => {
  const out = event('console-close', {...consoleEvent, reason: 'hit'}, {consoleSnapshot: {...consoleSnapshot, open: false, isOpen: false}});
  assert.equal(out.requests.length, 1); assert.equal(out.requests[0].operation, 'clear');
  assert.equal(out.requests[0].clockDomain, 'uiMs');
});
test('arbitrary scene/display objects are not treated as params', () => {
  class SceneObject {}
  const out = mapUtilityVfxEvent('console-key-fire', {...consoleEvent, key: 2, cost: 70, params: {actor: new SceneObject()}}, {consoleSnapshot});
  diagnosed(out, 'non-data-input');
});
test('unsupported utility event remains unbound', () => {
  diagnosed(event('turret-boost-start', {turretId: null, worldMs: 1000}), 'unmapped-event');
});

test('repair malformed snapshot diagnoses without throwing or mutation', () => {
  diagnosed(mapRepairVfxSnapshot(null), 'missing-data', 'snapshot.worldMs');
  class SceneObject {}
  diagnosed(mapRepairVfxSnapshot({worldMs: 1000, current: null, state: new SceneObject()}), 'non-data-input');
});
test('valve close uses real zero state and reverse hint', () => {
  const closed = {...valve, steps: 0};
  const out = event('valve-close', {valveId: 'V1', type: 'branch', worldMs: 1000}, {valveState: closed});
  assert.equal(out.requests[0].data.steps, 0); assert.equal(out.requests[0].data.turnDirection, 'reverse');
});
test('valve open rejects mismatched closed state', () => {
  diagnosed(event('valve-open', {valveId: 'V1', type: 'branch', worldMs: 1000}, {valveState: valve}), 'snapshot-mismatch');
});
test('UI clock can advance while unchanged world clock stays frozen', () => {
  const first = event('console-open', {...consoleEvent, reason: 'manual'}, {consoleSnapshot});
  const second = event('console-region', {...consoleEvent, uiMs: 5400, from: 'cargo', to: 'dock'}, {consoleSnapshot: {...consoleSnapshot, uiMs: 5400}});
  assert.equal(first.requests[0].clockMs, 5000); assert.equal(second.requests[0].clockMs, 5400);
  assert.equal(consoleEvent.worldMs, 1000); assert.equal(consoleSnapshot.worldMs, 1000);
});
test('console incomplete reason produces explicit diagnostic', () => {
  diagnosed(event('console-open', consoleEvent, {consoleSnapshot}), 'missing-data', 'payload.reason');
});
test('all requests stay unapproved material slots with no auto scale or gameplay mutation', () => {
  for (const out of outputs) for (const request of out.requests) {
    assert.equal(request.materialReady, false);
    assert(['worldMs', 'uiMs'].includes(request.clockDomain)); assert(Number.isFinite(request.clockMs));
    const keys = [];
    const collect = value => { if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) { keys.push(key); collect(child); } };
    collect(request);
    for (const forbidden of ['scale', 'scaleX', 'scaleY', 'displayWidth', 'displayHeight', 'texture',
      'collision', 'collider', 'body', 'velocity', 'damage', 'powerDelta', 'restoreGeometry'])
      assert(!keys.includes(forbidden), `request must not invent ${forbidden}`);
  }
  const source = fs.readFileSync(new URL('../src/Systems/vfx/PortUtilityVfxBindings.js', import.meta.url), 'utf8');
  assert(!/^import\s/m.test(source), 'no scene/core dependency');
  assert(!/\b(?:Phaser|Date|performance|document|window|setTimeout|setInterval)\b/.test(source), 'no clocks/display/global runtime');
});
console.log(`PASS utility VFX preparation: ${cases} checks; actual polygons/readonly/reset, valve positions, player deadlines/Boss diagnostics, UI/world clocks, empty Stage A, all materialReady:false. No live integration or visual acceptance claimed.`);


