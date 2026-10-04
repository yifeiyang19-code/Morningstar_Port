import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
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
// Fixed source is read through Git only; no core file is copied or subscribed.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORE = 'dfa88c4829abf382e83cd23fad065cee1f78cef6';
const readCore = path => execFileSync('git', ['show', CORE + ':' + path], {cwd: ROOT, encoding: 'utf8'});
const contractPaths = ['docs/FullPort-console-interface.md',
  'src/Systems/full-port/FullPortConsoleRules.js', 'src/Systems/full-port/FullPortConsoleSkyEffects.js',
  'src/Systems/full-port/FullPortConsoleEnvironmentEffects.js', 'src/Systems/full-port/FullPortConsoleDecoy.js'];
const fixedContract = Object.fromEntries(contractPaths.map(path => [path, readCore(path)]));
const coreSources = Object.fromEntries(Object.entries(fixedContract).map(([path, text]) =>
  [path, createHash('sha256').update(text).digest('hex')]));
const heatData = {tier: 'medium', peak: .7, riseMs: 8000, holdMs: 6000, coolMs: 10000, durationMs: 24000};
const gateData = {gateId: 'configured-console-gate', endpoints: {west: {x: 6400, y: 6272}, east: {x: 31900, y: 4224}},
  durationMs: 30000, placeholder: false, remainingMs: 29000, reentryRemainingMs: 0};
const spatialContext = {consoleEffectsSnapshot: {gate: gateData}};
const worldEvents = {
  'console-orbital-lock': {commandId: 'orbital-1', target: {x: 12000, y: 3200}, radius: 300, warningMs: 1500},
  'console-orbital-strike': {commandId: 'orbital-1', target: {x: 12000, y: 3200}, radius: 300, hitBoss: true},
  'console-orbital-hit': {commandId: 'orbital-1', x: 12040, y: 5085.5, removedEnergy: 200},
  'console-orbital-end': {commandId: 'orbital-1', reason: 'complete'},
  'console-platform-create': {platformId: 'platform-1', from: {x: 100, y: 200}, to: {x: 800, y: 220}, durationMs: 60000, clipped: true},
  'console-platform-end': {platformId: 'platform-1', reason: 'expired'},
  'console-heat-start': heatData,
  'console-heat-end': {...heatData, reason: 'complete'},
  'console-portal-open': {gateId: gateData.gateId, endpoints: gateData.endpoints, durationMs: 30000, placeholder: false},
  'console-portal-pass': {gateId: gateData.gateId, from: 'west', to: 'east', x: 31900, y: 4224},
  'console-portal-close': {gateId: gateData.gateId, endpoints: gateData.endpoints, durationMs: 30000, placeholder: false, reason: 'complete'},
  'decoy-start': {decoyId: 'decoy-1', target: {x: 10040, y: 5248}, durationMs: 6000, until: 7000},
  'decoy-revealed': {decoyId: 'decoy-1', target: {x: 10040, y: 5248}, reason: 'player-hit', learned: false, weaponSource: 'turret-hit'},
  'decoy-end': {decoyId: 'decoy-1', target: {x: 10040, y: 5248}, reason: 'revealed'}
};
const world = (name, patch = {}, context = spatialContext) => event(name, {...consoleEvent, ...worldEvents[name], ...patch}, context);

test('new14 event names and common identity are checked against immutable dfa88 core source contract', () => {
  assert.equal(execFileSync('git', ['rev-parse', CORE + '^{commit}'], {cwd: ROOT, encoding: 'utf8'}).trim(), CORE);
  assert.equal(Object.keys(worldEvents).length, 14);
  const source = Object.entries(fixedContract).filter(([path]) => path.endsWith('.js')).map(([,text]) => text).join('\n');
  for (const name of Object.keys(worldEvents)) {
    assert(fixedContract[contractPaths[0]].includes('`' + name + '`'), name + ' documented');
    assert(source.includes("this.rules.emit('" + name + "'"), name + ' emitted by real effect code');
  }
  const rules = fixedContract[contractPaths[1]];
  assert(rules.includes("consoleId:this.consoleId,source:'core',previewData:false"));
  assert(rules.includes('worldMs:worldNow(this.s),uiMs:uiNow(this.s)'));
  const environment = fixedContract[contractPaths[3]];
  assert(environment.includes('placeholder=config==null'));
  assert(environment.includes('x:point.x,y:point.y'));
  assert(fixedContract[contractPaths[4]].includes('bottom:a.target.y'));
  console.log('Fixed utility contract: ' + JSON.stringify({coreCommit: CORE, sha256: coreSources}));
});
for (const name of Object.keys(worldEvents)) test('real world event maps without an open panel: ' + name, () => {
  const out = world(name);
  assert.equal(out.diagnostics.length, 0); assert(out.requests.length > 0);
  for (const r of out.requests) {
    assert.equal(r.event, name); assert.equal(r.clockDomain, 'worldMs'); assert.equal(r.clockMs, 1000);
    assert.equal(r.data.uiMs, 5000); assert.equal(r.data.source, 'core'); assert.equal(r.data.previewData, false);
    assert.equal(r.target.consoleId, consoleEvent.consoleId); assert.equal(r.materialReady, false);
  }
});

test('all new world events require both clocks and explicit console/core/nonpreview identity', () => {
  for (const name of Object.keys(worldEvents)) {
    for (const field of ['consoleId', 'worldMs', 'uiMs']) {
      const payload = {...consoleEvent, ...worldEvents[name]}; delete payload[field];
      diagnosed(event(name, payload, spatialContext), 'missing-data', 'payload.' + field);
    }
    for (const patch of [{source: 'preview'}, {previewData: true}, {previewData: undefined}])
      diagnosed(world(name, patch), 'not-core-event');
  }
});
test('world materials do not depend on closed/offline/rage/pending UI snapshot or manufacture key-fire', () => {
  const closed = {...consoleSnapshot, open: false, isOpen: false, offline: true, rage: true};
  for (const name of Object.keys(worldEvents)) {
    const out = world(name, {}, {...spatialContext, consoleSnapshot: closed});
    assert.equal(out.diagnostics.length, 0); assert.deepEqual(out, world(name));
    assert(out.requests.every(r => r.event === name && !r.slot.startsWith('console.ui')));
  }
});
test('orbital clicked target and independent actual Boss-center contact are preserved without beam endpoints', () => {
  const lock = world('console-orbital-lock').requests[0];
  assert.deepEqual(lock.target.point, {x: 12000, y: 3200}); assert.equal(lock.target.radius, 300);
  assert.equal(lock.data.warningMs, 1500); assert(!Object.hasOwn(lock.target, 'bottomY')); assert(!Object.hasOwn(lock.target, 'topY'));
  const hit = world('console-orbital-hit').requests[0];
  assert.equal(hit.target.x, 12040); assert.equal(hit.target.y, 5085.5); assert.equal(hit.data.pointMeaning, 'boss-center');
  assert.equal(hit.data.removedEnergy, 200); assert.notEqual(hit.target.y, lock.target.point.y);
});
test('same-frame orbital strike/hit/end complete clears warning but cannot instantly clear one-shot slots', () => {
  const strike = world('console-orbital-strike'), hit = world('console-orbital-hit'), end = world('console-orbital-end');
  assert.deepEqual(strike.requests.map(r => [r.slot, r.operation]), [['console.orbital.warning', 'clear'], ['console.orbital.strike', 'start']]);
  const transients = [...strike.requests, ...hit.requests].filter(r => r.operation === 'start');
  assert.deepEqual(transients.map(r => r.slot), ['console.orbital.strike', 'console.orbital.hit']);
  assert.equal(end.requests.length, 1); assert.equal(end.requests[0].slot, 'console.orbital.warning');
  assert.equal(end.requests[0].data.cleanupScope, 'persistent-warning');
  for (const r of transients) {
    assert(r.data.oneShot); assert.equal(r.data.lifetimeOwner, 'approved-material'); assert.equal(r.data.lifetimeContractReady, false);
    assert(!Object.hasOwn(r.data, 'durationMs') && !Object.hasOwn(r.data, 'life'), 'No guessed finite art duration');
    assert(!end.requests.some(clear => clear.slot === r.slot));
  }
});
test('orbital cancellation/shutdown clear every command slot by ID without requiring the cleared target', () => {
  for (const reason of ['cancel', 'shutdown', 'encounter']) {
    const out = event('console-orbital-end', {...consoleEvent, commandId: 'orbital-1', reason});
    assert.equal(out.requests[0].operation, 'clear'); assert.equal(out.requests[0].slot, 'console.orbital.command');
    assert.equal(out.requests[0].target.commandId, 'orbital-1'); assert.equal(out.requests[0].data.cleanupScope, 'all-command-slots');
    assert(!Object.hasOwn(out.requests[0].target, 'point'));
  }
});
test('platform uses actual already clipped line and clears by actual ID without re-clipping geometry', () => {
  const r = world('console-platform-create').requests[0];
  assert.deepEqual(r.target.from, worldEvents['console-platform-create'].from); assert.deepEqual(r.target.to, worldEvents['console-platform-create'].to);
  assert.equal(r.data.clipped, true); assert.equal(r.data.durationMs, 60000);
  const clear = world('console-platform-end').requests[0]; assert.equal(clear.operation, 'clear');
  assert.deepEqual(clear.target, {kind: 'platform', consoleId: consoleEvent.consoleId, platformId: 'platform-1'});
});
test('heat retains real full phase data as port scope rather than inventing a floor or local plume', () => {
  for (const name of ['console-heat-start', 'console-heat-end']) {
    const r = world(name).requests[0]; assert.equal(r.target.kind, 'port-heat-scope'); assert(!Object.hasOwn(r.target, 'x'));
    for (const [key, value] of Object.entries(heatData)) assert.equal(r.data[key], value);
  }
  diagnosed(world('console-heat-start', {durationMs: 999}), 'inconsistent-data');
});
test('portal-open accepts only explicit configured feet and rejects placeholder or missing proof', () => {
  const r = world('console-portal-open').requests[0]; assert.deepEqual(r.target.endpoints, gateData.endpoints);
  assert.equal(r.data.pointMeaning, 'feet'); assert.equal(r.data.placeholder, false);
  diagnosed(world('console-portal-open', {placeholder: true}), 'placeholder-location');
  diagnosed(world('console-portal-open', {placeholder: undefined}), 'missing-data', 'payload.placeholder');
});
test('portal-pass requires synchronous actual gate state; a core-only pass cannot prove nonplaceholder', () => {
  diagnosed(world('console-portal-pass', {}, {}), 'missing-data', 'context.consoleEffectsSnapshot.gate');
  diagnosed(world('console-portal-pass', {}, {consoleEffectsSnapshot: {gate: null}}), 'missing-data');
  diagnosed(world('console-portal-pass', {}, {consoleEffectsSnapshot: {gate: {...gateData, placeholder: true}}}), 'placeholder-location');
  diagnosed(world('console-portal-pass', {}, {consoleEffectsSnapshot: {gate: {...gateData, placeholder: undefined}}}), 'missing-data', 'gate.placeholder');
});
test('portal-pass strictly verifies gate ID and destination feet in both directions without center adjustment', () => {
  const r = world('console-portal-pass').requests[0]; assert.deepEqual(r.target.toFoot, gateData.endpoints.east);
  const reverse = world('console-portal-pass', {from: 'east', to: 'west', ...gateData.endpoints.west}).requests[0];
  assert.deepEqual(reverse.target.toFoot, gateData.endpoints.west); assert.deepEqual(reverse.target.fromFoot, gateData.endpoints.east);
  for (const patch of [{x: 31899}, {y: 4223}, {y: 4189}, {gateId: 'other-gate'}])
    diagnosed(world('console-portal-pass', patch), 'snapshot-mismatch');
  diagnosed(world('console-portal-pass', {from: 'east', to: 'east'}), 'missing-data');
});
test('resolved gate background data and all feet are copied independently from frozen source and another mapping', () => {
  const first = world('console-portal-pass');
  assert.deepEqual(first.requests[0].data.resolvedGate, gateData);
  first.requests[0].target.toFoot.y = -9999; first.requests[0].data.resolvedGate.endpoints.west.x = -9999;
  first.requests[0].data.resolvedGate.remainingMs = -1;
  const second = world('console-portal-pass'); assert.deepEqual(second.requests[0].data.resolvedGate, gateData);
  assert.deepEqual(second.requests[0].target.toFoot, gateData.endpoints.east); assert.equal(gateData.remainingMs, 29000);
});
test('portal-close always allows identity-only cleanup including placeholder gates but never reuses endpoints', () => {
  for (const patch of [{}, {placeholder: true}, {placeholder: true, endpoints: gateData.endpoints}]) {
    const out = event('console-portal-close', {...consoleEvent, gateId: gateData.gateId, reason: 'cancel', ...patch});
    assert.equal(out.diagnostics.length, 0); assert.equal(out.requests[0].operation, 'clear');
    assert.equal(out.requests[0].target.kind, 'portal'); assert(!Object.hasOwn(out.requests[0].target, 'endpoints'));
    assert(!Object.hasOwn(out.requests[0].data, 'endpoints')); assert.equal(out.requests[0].data.cleanupScope, 'gate-slots');
  }
});
test('decoy uses true feet and absolute core until without a guessed player-height offset or new timer', () => {
  const r = world('decoy-start', {until: 6123}).requests[0];
  assert.deepEqual(r.target.point, {x: 10040, y: 5248}); assert.equal(r.data.pointMeaning, 'feet');
  assert.equal(r.data.durationMs, 6000); assert.equal(r.data.untilWorldMs, 6123, 'Copy actual until,do not add duration to event clock');
  assert(!Object.hasOwn(r.target, 'body'));
});
test('decoy reveal keeps true learned/weapon source and same-frame end does not delete its one-shot', () => {
  const reveal = world('decoy-revealed').requests[0]; assert.equal(reveal.data.learned, false); assert.equal(reveal.data.weaponSource, 'turret-hit');
  assert.equal(reveal.slot, 'console.decoy.reveal'); assert(reveal.data.oneShot);
  const end = world('decoy-end').requests[0]; assert.equal(end.slot, 'console.decoy.body'); assert.equal(end.data.cleanupScope, 'persistent-body');
  assert.notEqual(end.slot, reveal.slot);
  const learned = world('decoy-revealed', {reason: 'arrived-empty', learned: true, weaponSource: undefined}).requests[0];
  assert.equal(learned.data.learned, true); assert(!Object.hasOwn(learned.data, 'weaponSource'));
});
test('decoy cancelled/shutdown cleanup never requires an active target or leaves a reveal slot', () => {
  for (const reason of ['cancel', 'shutdown', 'encounter-ended']) {
    const out = event('decoy-end', {...consoleEvent, decoyId: 'decoy-1', reason});
    assert.equal(out.requests[0].slot, 'console.decoy.command'); assert.equal(out.requests[0].operation, 'clear');
    assert.equal(out.requests[0].data.cleanupScope, 'all-decoy-slots'); assert(!Object.hasOwn(out.requests[0].target, 'point'));
  }
});
test('every world event missing required payload data diagnoses once instead of inventing a successful operation', () => {
  const required = { 'console-orbital-lock': 'radius', 'console-orbital-strike': 'hitBoss', 'console-orbital-hit': 'removedEnergy',
    'console-orbital-end': 'reason', 'console-platform-create': 'to', 'console-platform-end': 'platformId',
    'console-heat-start': 'holdMs', 'console-heat-end': 'reason', 'console-portal-open': 'endpoints',
    'console-portal-pass': 'to', 'console-portal-close': 'reason', 'decoy-start': 'until', 'decoy-revealed': 'learned', 'decoy-end': 'decoyId' };
  for (const [name, field] of Object.entries(required)) {
    const out = world(name, {[field]: undefined}); diagnosed(out, 'missing-data'); assert.equal(out.diagnostics.length, 1);
  }
});
test('world mapped data rejects display objects and cyclic resolved gate data without partial requests', () => {
  class DisplayObject {}
  diagnosed(mapUtilityVfxEvent('console-orbital-lock', {...consoleEvent, ...worldEvents['console-orbital-lock'],
    target: Object.assign(new DisplayObject(), {x: 1, y: 2})}), 'non-data-input');
  const gate = clone(gateData); gate.extra = gate;
  diagnosed(mapUtilityVfxEvent('console-portal-pass', {...consoleEvent, ...worldEvents['console-portal-pass']},
    {consoleEffectsSnapshot: {gate}}), 'non-data-input');
});
test('unresolved generic key fire stays separate;14 world mappings add no subscriptions or scene/core imports', () => {
  const generic = event('console-key-fire', {...consoleEvent, key: 2, cost: 70, params: {stunMs: 3000}}, {consoleSnapshot});
  assert.equal(generic.requests.find(r => r.clockDomain === 'worldMs').data.locationContractReady, false);
  assert(generic.requests.every(r => !r.slot.startsWith('console.orbital')));
  const source = fs.readFileSync(new URL('../src/Systems/vfx/PortUtilityVfxBindings.js', import.meta.url), 'utf8');
  assert(!/\.events\.(?:on|once|emit)\s*\(/.test(source)); assert(!/\.registerEffect\s*\(/.test(source));
  assert(!/\.snapshot\s*\(\s*\)/.test(source.replace(/\/\*[^]*?\*\//g, '')));
  for (const [path, text] of Object.entries(fixedContract)) assert.equal(readCore(path), text, 'No fixed source changes');
});

// Additional UI-only cancel contract. Original77 checks above/below remain intact.
const pendingCancel = {key: 6, mode: 'tap', reason: 'manual'};
const cancel = (patch = {}, state = consoleSnapshot) => event('console-key-cancel',
  {...consoleEvent, ...pendingCancel, ...patch}, {consoleSnapshot: state});
test('cancel contract is pinned to actual dfa88 source: pending clears before the only cancel emit', () => {
  const rules = fixedContract[contractPaths[1]], docs = fixedContract[contractPaths[0]];
  const begin = rules.indexOf("cancelPending(reason='manual'){"), end = rules.indexOf(' fire(value,params={}){', begin);
  assert(begin >= 0 && end > begin); const body = rules.slice(begin, end);
  assert(body.includes('if(this.destroyed||!this.pending)return false;'));
  assert(body.indexOf('this.pending=null;') < body.indexOf("this.emit('console-key-cancel'"));
  assert(body.includes("this.emit('console-key-cancel',{key,mode,reason:String(reason)})"));
  assert(!body.includes('this.close(') && !body.includes('this.power=') && !body.includes('this.effects.'));
  assert(docs.includes('`console-key-cancel`') && docs.includes('成功fire后已没有待操作'));
});
test('real canceled target uses an independent UI clear slot and exact event clocks', () => {
  const out = cancel(); assert.equal(out.diagnostics.length, 0); assert.equal(out.requests.length, 1);
  const r = out.requests[0]; assert.equal(r.slot, 'console.ui-pending'); assert.equal(r.operation, 'clear');
  assert.equal(r.clockDomain, 'uiMs'); assert.equal(r.clockMs, consoleEvent.uiMs);
  assert.deepEqual(r.target, {kind: 'console-pending', consoleId: consoleEvent.consoleId, key: 6});
  assert.deepEqual(r.data, {key: 6, mode: 'tap', reason: 'manual', worldMs: consoleEvent.worldMs,
    cleanupScope: 'pending-target-only'}); assert.equal(r.materialReady, false);
});
test('cancel accepts every actual numeric/special key with both original pending modes', () => {
  for (const key of [1, 2, 3, 4, 5, 6, 'orbital', 'platform']) for (const mode of ['tap', 'hold']) {
    const out = cancel({key, mode}); assert.equal(out.diagnostics.length, 0);
    assert.equal(out.requests[0].target.key, key); assert.equal(out.requests[0].data.mode, mode);
  }
});
test('cancel preserves documented targeting, region and close reasons without a private enum', () => {
  for (const reason of ['zoom', 'pan', 'resize', 'target-rejected', 'region', 'manual', 'hit', 'offline', 'custom', '']) {
    const out = cancel({reason}); assert.equal(out.diagnostics.length, 0); assert.equal(out.requests[0].data.reason, reason);
  }
});
test('post-cancel pending:null is accepted rather than requiring the removed target snapshot', () => {
  const out = cancel({}, {...consoleSnapshot, pending: null, functionStates: {}});
  assert.equal(out.diagnostics.length, 0); assert.equal(out.requests.length, 1);
});
test('closed or offline panel does not suppress independent pending cleanup or clear the panel', () => {
  const closed = {...consoleSnapshot, isOpen: false, open: false, online: false, offline: true, rage: true};
  for (const reason of ['manual', 'hit', 'offline']) {
    const out = cancel({reason}, closed); assert.equal(out.diagnostics.length, 0);
    assert.deepEqual(out.requests.map(r => [r.slot, r.operation]), [['console.ui-pending', 'clear']]);
  }
});
test('cancel never clears the panel, issued command, power or any of the14 world effect slots', () => {
  const outputsBefore = Object.fromEntries(Object.keys(worldEvents).map(name => [name, world(name)]));
  const out = cancel(); assert.equal(out.requests.length, 1);
  assert(out.requests.every(r => r.slot === 'console.ui-pending' && r.clockDomain === 'uiMs'));
  assert(!Object.hasOwn(out.requests[0].data, 'power') && !Object.hasOwn(out.requests[0].data, 'params'));
  for (const name of Object.keys(worldEvents)) assert.deepEqual(world(name), outputsBefore[name]);
});
test('cancel requires both event clocks, console identity and every dedicated cancel field', () => {
  for (const field of ['worldMs', 'uiMs', 'consoleId', 'key', 'mode', 'reason']) {
    const payload = {...consoleEvent, ...pendingCancel}; delete payload[field];
    diagnosed(event('console-key-cancel', payload, {consoleSnapshot}), 'missing-data', 'payload.' + field);
  }
});
test('preview or non-core cancel cannot clear a formal pending target', () => {
  for (const patch of [{source: 'preview'}, {source: undefined}, {previewData: true}])
    diagnosed(cancel(patch), 'not-core-event');
  diagnosed(cancel({previewData: undefined}), 'missing-data', 'payload.previewData');
  diagnosed(cancel({}, {...consoleSnapshot, previewData: true}), 'missing-data', 'consoleSnapshot.previewData');
  diagnosed(cancel({}, {...consoleSnapshot, previewData: undefined}), 'missing-data', 'consoleSnapshot.previewData');
});
test('cancel rejects invalid key/mode/reason and nonfinite clocks instead of guessing cleanup', () => {
  for (const key of [null, '6', 0, 7, 'unknown']) diagnosed(cancel({key}), 'missing-data', 'payload.key');
  for (const mode of [null, '', 'drag']) diagnosed(cancel({mode}), 'missing-data', 'payload.mode');
  for (const reason of [null, 42, {}]) diagnosed(cancel({reason}), 'missing-data', 'payload.reason');
  for (const key of ['worldMs', 'uiMs']) diagnosed(cancel({[key]: Infinity}), 'missing-data', 'payload.' + key);
});
test('another console or a still-live/new pending target cannot satisfy a cleared cancel snapshot', () => {
  diagnosed(cancel({}, {...consoleSnapshot, consoleId: 'another-console'}), 'snapshot-mismatch');
  for (const pending of [undefined, {key: 6, mode: 'tap'}, {key: 'orbital', mode: 'hold'}])
    diagnosed(cancel({}, {...consoleSnapshot, pending}), 'missing-data', 'consoleSnapshot.pending');
  diagnosed(event('console-key-cancel', {...consoleEvent, ...pendingCancel}), 'missing-data', 'context.consoleSnapshot');
});
test('cancel mapping remains fresh copied data and neither mutates nor invokes core/state objects', () => {
  const first = cancel(); first.requests[0].target.key = 'changed'; first.requests[0].data.reason = 'changed';
  const second = cancel(); assert.equal(second.requests[0].target.key, 6); assert.equal(second.requests[0].data.reason, 'manual');
  const source = fs.readFileSync(new URL('../src/Systems/vfx/PortUtilityVfxBindings.js', import.meta.url), 'utf8');
  assert(!/\.cancelPending\s*\(|\.close\s*\(|\.fire\s*\(/.test(source));
  assert(!/\.events\.(?:on|once|emit)\s*\(/.test(source));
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
console.log(`PASS utility VFX preparation: ${cases} checks; actual polygons/readonly/reset, valve positions, player deadlines/Boss diagnostics, UI/world clocks, empty Stage A,14 formal world events/resolved feet/placeholder rejection/scoped cleanup, UI-only pending cancel, all materialReady:false. No live integration or visual acceptance claimed.`);


