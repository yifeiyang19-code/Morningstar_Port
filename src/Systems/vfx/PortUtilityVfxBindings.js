/**
 * Preparation only: pure mappings of boss-core utility data to EMPTY VFX slots.
 * No scene subscription, display objects, materials, collision or gameplay writes.
 * Every request has materialReady:false; a future renderer must wait for approved
 * native material and its placement/scale contract. Footprints are NOT image sizes.
 *
 * mapUtilityVfxEvent(name, payload, context) accepts copied, read-only data:
 *   context.repairSnapshot = FullPortRepairSquad.snapshot()
 *   context.valveState     = FullPortWestValves.state(payload.valveId), OR
 *   context.valveSnapshot  = FullPortWestValves.snapshot()
 *   context.consoleSnapshot = FullPortConsoleRules.snapshot()
 *   context.consoleEffectsSnapshot = FullPortConsoleEffects.snapshot() (portal pass)
 * Utility event data contract: boss-core dfa88c4829abf382e83cd23fad065cee1f78cef6.
 * Capture snapshots synchronously in the real event listener (especially repair
 * completion, before core clears current). No clocks/state methods are called here.
 * mapRepairVfxSnapshot(snapshot) lets the future renderer refresh real progress,
 * waiting/rage state and polygons without inventing a progress event.
 *
 * Based on boss-core 47d60a2: valve-closing is not emitted. The old hostile
 * vent-burst lacks per-nozzle timing/front/end data and cannot drive this adapter.
 */

const REPAIR_EVENTS = new Set(['repair-activate', 'repair-segment-start',
  'repair-segment-done', 'repair-interrupted', 'repair-idle']);
const VALVE_EVENTS = new Set(['valve-turn', 'valve-open', 'valve-close', 'valve-decay']);
const CONSOLE_EVENTS = new Set(['console-open', 'console-close', 'console-region',
  'console-key-begin', 'console-key-progress', 'console-key-fire',
  'console-key-reject', 'console-key-cancel', 'console-power']);
const CONSOLE_WORLD_EVENTS = new Set(['console-orbital-lock', 'console-orbital-strike',
  'console-orbital-hit', 'console-orbital-end', 'console-platform-create', 'console-platform-end',
  'console-heat-start', 'console-heat-end', 'console-portal-open', 'console-portal-pass',
  'console-portal-close', 'decoy-start', 'decoy-revealed', 'decoy-end']);
const KEYS = new Set([1, 2, 3, 4, 5, 6, 'orbital', 'platform']);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => (typeof value === 'string' && value.length > 0) || Number.isFinite(value);
const finite = Number.isFinite;
const result = () => ({requests: [], diagnostics: []});

function diagnostic(out, event, code, missing, message) {
  out.diagnostics.push({event, code, missing, message});
  return false;
}
function requireData(out, event, checks) {
  const missing = checks.filter(([, ok]) => !ok).map(([path]) => path);
  return !missing.length || diagnostic(out, event, 'missing-data', missing,
    'Supply actual core payload/snapshot data; no fallback position, clock or timing is inferred.');
}
function copyData(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (finite(value)) return value;
  if (!record(value) && !Array.isArray(value)) throw new TypeError('Only plain finite data is accepted.');
  if (ancestors.has(value)) throw new TypeError('Cyclic input is not plain snapshot data.');
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null)
    throw new TypeError('Snapshot values must be plain data, not scene/display objects.');
  const next = new Set(ancestors); next.add(value);
  if (Array.isArray(value)) return value.map(entry => copyData(entry, next));
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)
    .map(([key, entry]) => [key, copyData(entry, next)]));
}
function request(out, event, slot, operation, clockDomain, clockMs, target, data) {
  out.requests.push({slot, event, operation, clockDomain, clockMs,
    materialReady: false, target: copyData(target), data: copyData(data)});
}
function coreEvent(out, event, payload, domain) {
  if (payload.source !== 'core' || payload.previewData === true)
    return diagnostic(out, event, 'not-core-event', ['payload.source / payload.previewData'],
      'Preview notifications cannot drive formal utility VFX.');
  return requireData(out, event, [[`payload.${domain}`, finite(payload[domain])]]);
}
function polygonValid(poly) {
  if (!Array.isArray(poly) || poly.length < 3 ||
    poly.some(point => !Array.isArray(point) || point.length !== 2 || !point.every(finite))) return false;
  let area = 0;
  for (let index = 0; index < poly.length; index++) {
    const a = poly[index], b = poly[(index + 1) % poly.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area !== 0;
}
function repairCurrent(out, event, snapshot, payload) {
  const current = snapshot?.current;
  if (!requireData(out, event, [
    ['context.repairSnapshot.worldMs', finite(snapshot?.worldMs)],
    ['context.repairSnapshot.current', record(current)],
    ['current.job.id', id(current?.job?.id)],
    ['current.job.polygons', Array.isArray(current?.job?.polygons) &&
      current.job.polygons.length > 0 && current.job.polygons.every(polygonValid)],
    ['current.region', ['dock', 'bridge'].includes(current?.region)],
    ['current.segmentId', id(current?.segmentId)],
    ['current.durationMs', finite(current?.durationMs) && current.durationMs > 0],
    ['current.elapsedMs', finite(current?.elapsedMs) && current.elapsedMs >= 0 &&
      current.elapsedMs <= current.durationMs],
    ['current.progress', finite(current?.progress) && current.progress >= 0 && current.progress <= 1]
  ])) return null;
  if (snapshot.destroyed === true || (payload && (payload.region !== current.region ||
    payload.segmentId !== current.segmentId || payload.durationMs !== current.durationMs))) {
    diagnostic(out, event, 'snapshot-mismatch', ['context.repairSnapshot.current'],
      'The event must use the same live repair job and duration, captured before current is cleared.');
    return null;
  }
  return current;
}
function repairTarget(current) {
  return {kind: 'repair-polygons', region: current.region, segmentId: current.segmentId,
    jobId: current.job.id, polygons: current.job.polygons};
}
function repairData(snapshot, current) {
  return {state: snapshot.state, reason: snapshot.reason, snapshotWorldMs: snapshot.worldMs,
    elapsedMs: current.elapsedMs, durationMs: current.durationMs, progress: current.progress};
}
function mapRepair(out, event, payload, context) {
  if (!coreEvent(out, event, payload, 'worldMs')) return;
  const snapshot = context.repairSnapshot;
  if (!requireData(out, event, [['context.repairSnapshot', record(snapshot)]])) return;
  if (event === 'repair-idle') {
    request(out, event, 'repair.construction', 'clear', 'worldMs', payload.worldMs,
      {kind: 'repair-scope'}, {reason: payload.reason});
    return;
  }
  if (event === 'repair-activate') {
    if (!requireData(out, event, [['repairSnapshot.activated', snapshot.activated === true]])) return;
    request(out, event, 'repair.activation', 'start', 'worldMs', payload.worldMs,
      {kind: 'repair-scope'}, {activationSource: payload.activationSource});
    return;
  }
  if (event === 'repair-segment-done' && snapshot.current == null) {
    if (requireData(out, event, [['payload.region', ['dock', 'bridge'].includes(payload.region)],
      ['payload.segmentId', id(payload.segmentId)]])) {
      request(out, event, 'repair.construction', 'clear', 'worldMs', payload.worldMs,
        {kind: 'repair-segment', region: payload.region, segmentId: payload.segmentId}, {});
      diagnostic(out, event, 'missing-data', ['context.repairSnapshot.current.job.polygons'],
        'Completion artwork is empty: capture the actual job synchronously; the event bbox is not a footprint.');
    }
    return;
  }
  const current = repairCurrent(out, event, snapshot, payload);
  if (!current) return;
  if (event === 'repair-interrupted' && (current.elapsedMs !== 0 || current.progress !== 0)) {
    diagnostic(out, event, 'snapshot-mismatch', ['current.elapsedMs', 'current.progress'],
      'A real repair interruption has already reset core progress; this adapter must not reset gameplay.');
    return;
  }
  const operation = event === 'repair-interrupted' ? 'reset' :
    event === 'repair-segment-done' ? 'clear' : 'start';
  request(out, event, 'repair.construction', operation, 'worldMs', payload.worldMs,
    repairTarget(current), {...repairData(snapshot, current),
      interruption: event === 'repair-interrupted' ? {reason: payload.reason, attackSource: payload.attackSource,
        castId: payload.castId, attackId: payload.attackId} : undefined});
  if (event === 'repair-segment-done')
    request(out, event, 'repair.completion', 'start', 'worldMs', payload.worldMs,
      repairTarget(current), repairData(snapshot, current));
}

/** Refresh only true snapshot state; event:null identifies polling, not a new core event. */
export function mapRepairVfxSnapshot(snapshot) {
  const out = result();
  try {
    if (!requireData(out, null, [['snapshot.worldMs', finite(snapshot?.worldMs)]])) return out;
    if (snapshot.destroyed === true || snapshot.current == null) {
      request(out, null, 'repair.construction', 'clear', 'worldMs', snapshot.worldMs,
        {kind: 'repair-scope'}, {state: snapshot.state, reason: snapshot.reason});
      return out;
    }
    const current = repairCurrent(out, null, snapshot);
    if (current) request(out, null, 'repair.construction', 'update', 'worldMs', snapshot.worldMs,
      repairTarget(current), repairData(snapshot, current));
  } catch (error) {
    out.requests.length = 0;
    diagnostic(out, null, 'non-data-input', ['plain finite snapshot values'], error.message);
  }
  return out;
}

function mapValve(out, event, payload, context) {
  const state = context.valveState ?? context.valveSnapshot?.valves?.find(v => v.id === payload.valveId);
  if (!requireData(out, event, [
    ['payload.worldMs', finite(payload.worldMs)], ['payload.valveId', id(payload.valveId)],
    ['payload.steps', !['valve-turn', 'valve-decay'].includes(event) || Number.isInteger(payload.steps)],
    ['payload.type', !['valve-open', 'valve-close'].includes(event) || ['branch', 'main'].includes(payload.type)],
    ['payload.source', event !== 'valve-turn' || ['dash', 'boss-skill'].includes(payload.source)],
    ['context.valveState / valveSnapshot.valves', record(state)],
    ['valveState.x', finite(state?.x)], ['valveState.y', finite(state?.y)],
    ['valveState.width', finite(state?.width) && state.width > 0],
    ['valveState.height', finite(state?.height) && state.height > 0],
    ['valveState.steps', Number.isInteger(state?.steps) && state.steps >= 0],
    ['valveState.open', typeof state?.open === 'boolean'],
    ['valveState.type', ['branch', 'main'].includes(state?.type)],
    ['valveState.openUntil', finite(state?.openUntil)],
    ['valveState.remainingMs', finite(state?.remainingMs) && state.remainingMs >= 0]
  ])) return;
  if (state.id !== payload.valveId || context.valveSnapshot?.destroyed === true ||
    (event === 'valve-open' && !state.open) || (event === 'valve-close' && state.open) ||
    (Object.hasOwn(payload, 'steps') && payload.steps !== state.steps) ||
    (Object.hasOwn(payload, 'type') && payload.type !== state.type)) {
    diagnostic(out, event, 'snapshot-mismatch', ['context.valveState'],
      'Use state() for this valve at the real event; payload coordinates are never a fallback.');
    return;
  }
  request(out, event, 'valve.presentation', 'update', 'worldMs', payload.worldMs,
    {kind: 'valve-footprint', valveId: state.id,
      footprint: {x: state.x, y: state.y, width: state.width, height: state.height}},
    {type: state.type, groupId: state.groupId, steps: state.steps, open: state.open,
      openUntil: state.openUntil, remainingMs: state.remainingMs, nextDecayAt: state.nextDecayAt,
      turnDirection: event === 'valve-turn' ? 'forward' :
        ['valve-decay', 'valve-close'].includes(event) ? 'reverse' : null,
      impactSource: event === 'valve-turn' ? payload.source : undefined, temporary: payload.temporary});
}
function ventValid(vent) {
  return record(vent) && [vent.x, vent.y, vent.width, vent.height, vent.mouthX, vent.mouthY].every(finite) &&
    vent.width > 0 && vent.height > 0 && (vent.direction === 1 || vent.direction === -1);
}
function ventTarget(groupId, index, vent) {
  return {kind: 'vent-footprint', groupId, index,
    footprint: {x: vent.x, y: vent.y, width: vent.width, height: vent.height},
    mouth: {x: vent.mouthX, y: vent.mouthY}, direction: vent.direction};
}
function mapVentBurst(out, event, payload, context) {
  if (payload.owner === 'boss') {
    diagnostic(out, event, 'incomplete-boss-vent-contract',
      ['payload.worldMs', 'public per-nozzle fireAt/stopAt', 'public real front/cells', 'public cast end/cleanup'],
      'Old hostile vent-burst only marks the first nozzle. It cannot imply simultaneous group emission or invent later nozzle timing.');
    return;
  }
  const snapshot = context.valveSnapshot;
  const group = snapshot?.groups?.find(row => row.id === payload.groupId);
  if (!requireData(out, event, [
    ['payload.owner', payload.owner === 'player'], ['payload.worldMs', finite(payload.worldMs)],
    ['payload.groupId', id(payload.groupId)],
    ['context.valveSnapshot.worldMs', finite(snapshot?.worldMs)],
    ['valveSnapshot.groups[groupId]', record(group)],
    ['group.vents', Array.isArray(group?.vents) && group.vents.length > 0 && group.vents.every(ventValid)],
    ['group.active', typeof group?.active === 'boolean'],
    ['group.burstUntil', finite(group?.burstUntil)],
    ['group.fogUntil', finite(group?.fogUntil) && group.fogUntil >= group.burstUntil]
  ])) return;
  if (snapshot.destroyed === true || group.owner !== 'player') {
    diagnostic(out, event, 'snapshot-mismatch', ['group.owner'],
      'Supply the actual player-owned group snapshot at this burst; ownership is not inferred.');
    return;
  }
  // Deadlines come from core: a caught-up update may emit after the true start.
  // Never derive a one-second burst or two-second fog from event.worldMs.
  group.vents.forEach((vent, index) => {
    const target = ventTarget(group.id, index, vent);
    if (group.active && snapshot.worldMs < group.burstUntil)
      request(out, event, 'vent.player.burst', 'start', 'worldMs', payload.worldMs, target,
        {owner: group.owner, untilWorldMs: group.burstUntil, snapshotWorldMs: snapshot.worldMs});
    if (snapshot.worldMs < group.fogUntil)
      request(out, event, 'vent.player.fog', 'start', 'worldMs', payload.worldMs, target,
        {owner: group.owner, fromWorldMs: group.burstUntil, untilWorldMs: group.fogUntil,
          snapshotWorldMs: snapshot.worldMs});
  });
}
function mapConsole(out, event, payload, context) {
  if (!coreEvent(out, event, payload, 'uiMs')) return;
  const snapshot = context.consoleSnapshot;
  if (!requireData(out, event, [
    ['payload.consoleId', id(payload.consoleId)],
    ['context.consoleSnapshot', record(snapshot)],
    ['payload.previewData', payload.previewData === false],
    ['consoleSnapshot.previewData', snapshot?.previewData === false]
  ])) return;
  if (snapshot.consoleId !== payload.consoleId) {
    diagnostic(out, event, 'snapshot-mismatch', ['consoleSnapshot.consoleId'], 'Use the actual console snapshot.');
    return;
  }
  if (event === 'console-key-cancel') {
    // Core clears pending before emitting. The panel may already be closed when
    // copied data is mapped; only the canceled target owns this cleanup.
    if (!requireData(out, event, [['payload.worldMs', finite(payload.worldMs)],
      ['payload.key', KEYS.has(payload.key)], ['payload.mode', ['tap', 'hold'].includes(payload.mode)],
      ['payload.reason', typeof payload.reason === 'string'],
      ['consoleSnapshot.pending', snapshot.pending === null]])) return;
    request(out, event, 'console.ui-pending', 'clear', 'uiMs', payload.uiMs,
      {kind: 'console-pending', consoleId: payload.consoleId, key: payload.key},
      {key: payload.key, mode: payload.mode, reason: payload.reason, worldMs: payload.worldMs,
        cleanupScope: 'pending-target-only'});
    return;
  }
  const target = {kind: 'console-ui', consoleId: payload.consoleId};
  let data, operation = 'update';
  switch (event) {
    case 'console-open':
    case 'console-close':
      if (!requireData(out, event, [['payload.reason', ['manual', 'hit', 'offline'].includes(payload.reason)]])) return;
      operation = event === 'console-open' ? 'start' : 'clear'; data = {reason: payload.reason}; break;
    case 'console-region':
      if (!requireData(out, event, [['payload.from', id(payload.from)], ['payload.to', id(payload.to)]])) return;
      data = {from: payload.from, to: payload.to}; break;
    case 'console-power':
      if (!requireData(out, event, [['payload.power', finite(payload.power)]])) return;
      data = {power: payload.power, capacity: snapshot.capacity}; break;
    case 'console-key-reject':
      if (!requireData(out, event, [
        ['payload.key', payload.key === null || id(payload.key)],
        ['payload.reason', ['power', 'rage', 'busy', 'offline'].includes(payload.reason)]
      ])) return;
      data = {key: payload.key, reason: payload.reason}; break;
    case 'console-key-begin':
    case 'console-key-progress':
      if (!requireData(out, event, [['payload.key', KEYS.has(payload.key)],
        ['consoleSnapshot.pending', snapshot.pending?.key === payload.key],
        ['payload.mode', event !== 'console-key-begin' || ['tap', 'hold'].includes(payload.mode)],
        ['payload.progress', event !== 'console-key-progress' || Object.hasOwn(payload, 'progress')]])) return;
      data = event === 'console-key-begin' ? {key: payload.key, mode: payload.mode} :
        {key: payload.key, progress: payload.progress}; break;
    case 'console-key-fire': {
      const state = snapshot.functionStates?.[payload.key];
      if (!requireData(out, event, [['payload.key', KEYS.has(payload.key)],
        ['payload.cost', finite(payload.cost)], ['payload.params', record(payload.params)],
        ['payload.worldMs', finite(payload.worldMs)],
        ['consoleSnapshot.functionStates[key]', record(state) && state.key === payload.key]])) return;
      if (!['ready', 'power', 'busy'].includes(state.status)) {
        diagnostic(out, event, 'unregistered-console-function', ['registered core effect'],
          'No registered function is proven by this snapshot (pending/offline/rage). Do not fabricate successful UI or world effects.');
        return;
      }
      // A real fire can consume the last power or enter cooldown. Do not require
      // post-fire enabled:true and accidentally suppress a successful command.
      data = {key: payload.key, cost: payload.cost, params: payload.params};
      request(out, event, 'console.world-command', 'start', 'worldMs', payload.worldMs,
        {kind: 'unresolved-command-location', consoleId: payload.consoleId, key: payload.key,
          params: payload.params}, {locationContractReady: false});
      operation = 'start'; break;
    }
  }
  request(out, event, 'console.ui-feedback', operation, 'uiMs', payload.uiMs, target, data);
}

function pointValid(point) { return record(point) && finite(point.x) && finite(point.y); }
function endpointsValid(points) { return record(points) && pointValid(points.west) && pointValid(points.east); }
function consoleWorldHeader(out, event, payload) {
  if (payload.source !== 'core' || payload.previewData !== false)
    return diagnostic(out, event, 'not-core-event', ['payload.source / payload.previewData'],
      'World slots require explicit formal core identity, never preview or unspecified data.');
  return requireData(out, event, [['payload.consoleId', id(payload.consoleId)],
    ['payload.worldMs', finite(payload.worldMs)], ['payload.uiMs', finite(payload.uiMs)]]);
}
function mapConsoleWorld(out, event, payload, context) {
  if (!consoleWorldHeader(out, event, payload)) return;
  const target = (kind, data = {}) => ({kind, consoleId: payload.consoleId, ...data});
  const put = (slot, operation, at, data = {}) => request(out, event, slot, operation,
    'worldMs', payload.worldMs, at, {source: payload.source, previewData: payload.previewData,
      uiMs: payload.uiMs, ...data});
  // One-shot slots await a finite approved animation contract, never a guessed duration.
  const oneShot = {oneShot: true, lifetimeOwner: 'approved-material', lifetimeContractReady: false};
  const reasonValid = () => requireData(out, event, [['payload.reason', typeof payload.reason === 'string' && payload.reason.length > 0]]);
  if (event.startsWith('console-orbital-')) {
    if (!requireData(out, event, [['payload.commandId', id(payload.commandId)]])) return;
    const command = target('orbital-command', {commandId: payload.commandId});
    if (event === 'console-orbital-end') {
      if (!reasonValid()) return;
      const complete = payload.reason === 'complete';
      put(complete ? 'console.orbital.warning' : 'console.orbital.command', 'clear', command,
        {reason: payload.reason, cleanupScope: complete ? 'persistent-warning' : 'all-command-slots'});
      return;
    }
    if (event === 'console-orbital-hit') {
      if (!requireData(out, event, [['payload.x', finite(payload.x)], ['payload.y', finite(payload.y)],
        ['payload.removedEnergy', finite(payload.removedEnergy) && payload.removedEnergy >= 0]])) return;
      put('console.orbital.hit', 'start', target('point', {commandId: payload.commandId, x: payload.x, y: payload.y}),
        {...oneShot, pointMeaning: 'boss-center', removedEnergy: payload.removedEnergy, locationContractReady: true});
      return;
    }
    if (!requireData(out, event, [['payload.target', pointValid(payload.target)],
      ['payload.radius', finite(payload.radius) && payload.radius > 0],
      ['payload.warningMs', event !== 'console-orbital-lock' || finite(payload.warningMs) && payload.warningMs > 0],
      ['payload.hitBoss', event !== 'console-orbital-strike' || typeof payload.hitBoss === 'boolean']])) return;
    // The clicked target is not a floor socket or a lower/upper beam endpoint.
    const at = target('orbital-target', {commandId: payload.commandId, point: payload.target, radius: payload.radius});
    if (event === 'console-orbital-lock') put('console.orbital.warning', 'start', at,
      {warningMs: payload.warningMs, locationContractReady: true});
    else {
      put('console.orbital.warning', 'clear', command, {reason: 'strike', cleanupScope: 'persistent-warning'});
      put('console.orbital.strike', 'start', at, {...oneShot, hitBoss: payload.hitBoss, locationContractReady: true});
    }
    return;
  }
  if (event.startsWith('console-platform-')) {
    if (!requireData(out, event, [['payload.platformId', id(payload.platformId)]])) return;
    if (event === 'console-platform-end') {
      if (reasonValid()) put('console.platform', 'clear', target('platform', {platformId: payload.platformId}), {reason: payload.reason});
    } else if (requireData(out, event, [['payload.from', pointValid(payload.from)], ['payload.to', pointValid(payload.to)],
      ['payload.durationMs', finite(payload.durationMs) && payload.durationMs > 0], ['payload.clipped', typeof payload.clipped === 'boolean']]))
      put('console.platform', 'start', target('platform-line', {platformId: payload.platformId, from: payload.from, to: payload.to}),
        {durationMs: payload.durationMs, clipped: payload.clipped, locationContractReady: true});
    return;
  }
  if (event.startsWith('console-heat-')) {
    if (!requireData(out, event, [['payload.tier', ['low', 'medium', 'high'].includes(payload.tier)],
      ['payload.peak', finite(payload.peak) && payload.peak >= 0],
      ...['riseMs', 'holdMs', 'coolMs'].map(key => ['payload.' + key, finite(payload[key]) && payload[key] >= 0]),
      ['payload.durationMs', finite(payload.durationMs) && payload.durationMs > 0]])) return;
    if (payload.riseMs + payload.holdMs + payload.coolMs !== payload.durationMs) {
      diagnostic(out, event, 'inconsistent-data', ['payload.durationMs'], 'Preserve the actual core phase durations; no timing is repaired or inferred.'); return;
    }
    if (event === 'console-heat-end' && !reasonValid()) return;
    put('console.heat', event === 'console-heat-start' ? 'start' : 'clear', target('port-heat-scope'),
      {tier: payload.tier, peak: payload.peak, riseMs: payload.riseMs, holdMs: payload.holdMs,
        coolMs: payload.coolMs, durationMs: payload.durationMs, reason: payload.reason});
    return;
  }
  if (event.startsWith('console-portal-')) {
    if (!requireData(out, event, [['payload.gateId', id(payload.gateId)]])) return;
    if (event === 'console-portal-close') {
      // Even placeholder/cancel notifications can clear by identity, without using fallback coordinates.
      if (reasonValid()) put('console.portal', 'clear', target('portal', {gateId: payload.gateId}),
        {reason: payload.reason, placeholder: payload.placeholder, cleanupScope: 'gate-slots'});
      return;
    }
    if (event === 'console-portal-open') {
      if (!requireData(out, event, [['payload.placeholder', typeof payload.placeholder === 'boolean']])) return;
      if (payload.placeholder) {
        diagnostic(out, event, 'placeholder-location', ['payload.endpoints'], 'Placeholder portal feet cannot locate formal VFX.'); return;
      }
      if (!requireData(out, event, [['payload.endpoints', endpointsValid(payload.endpoints)],
        ['payload.durationMs', finite(payload.durationMs) && payload.durationMs > 0]])) return;
      put('console.portal', 'start', target('portal-feet', {gateId: payload.gateId, endpoints: payload.endpoints}),
        {durationMs: payload.durationMs, placeholder: false, pointMeaning: 'feet', locationContractReady: true});
      return;
    }
    if (!requireData(out, event, [['payload.from / to', ['west', 'east'].includes(payload.from) &&
      ['west', 'east'].includes(payload.to) && payload.from !== payload.to],
      ['payload.x', finite(payload.x)], ['payload.y', finite(payload.y)],
      ['context.consoleEffectsSnapshot.gate', record(context.consoleEffectsSnapshot?.gate)]])) return;
    const gate = context.consoleEffectsSnapshot.gate;
    if (gate.placeholder === true) {
      diagnostic(out, event, 'placeholder-location', ['context.consoleEffectsSnapshot.gate.endpoints'],
        'A core pass can use tuning fallback feet; its actual gate snapshot must prove configured endpoints.'); return;
    }
    if (!requireData(out, event, [['gate.placeholder', gate.placeholder === false], ['gate.gateId', id(gate.gateId)],
      ['gate.endpoints', endpointsValid(gate.endpoints)]])) return;
    const destination = gate.endpoints[payload.to];
    if (gate.gateId !== payload.gateId || destination.x !== payload.x || destination.y !== payload.y) {
      diagnostic(out, event, 'snapshot-mismatch', ['context.consoleEffectsSnapshot.gate / destination feet'],
        'Pass VFX uses the same real gate and destination feet, never the player center or another gate.'); return;
    }
    put('console.portal.pass', 'start', target('portal-pass-feet', {gateId: payload.gateId,
      from: payload.from, to: payload.to, fromFoot: gate.endpoints[payload.from], toFoot: destination}),
      {...oneShot, resolvedGate: gate, pointMeaning: 'feet', locationContractReady: true});
    return;
  }
  if (!requireData(out, event, [['payload.decoyId', id(payload.decoyId)]])) return;
  if (event === 'decoy-end') {
    if (!reasonValid()) return;
    const complete = ['expired', 'revealed'].includes(payload.reason);
    put(complete ? 'console.decoy.body' : 'console.decoy.command', 'clear', target('decoy', {decoyId: payload.decoyId}),
      {reason: payload.reason, cleanupScope: complete ? 'persistent-body' : 'all-decoy-slots'});
    return;
  }
  if (!requireData(out, event, [['payload.target', pointValid(payload.target)]])) return;
  const at = target('decoy-feet', {decoyId: payload.decoyId, point: payload.target});
  if (event === 'decoy-start') {
    if (requireData(out, event, [['payload.durationMs', finite(payload.durationMs) && payload.durationMs > 0],
      ['payload.until', finite(payload.until)]])) put('console.decoy.body', 'start', at,
      {durationMs: payload.durationMs, untilWorldMs: payload.until, pointMeaning: 'feet', locationContractReady: true});
  } else if (reasonValid() && requireData(out, event, [['payload.learned', typeof payload.learned === 'boolean']]))
    put('console.decoy.reveal', 'start', at, {...oneShot, reason: payload.reason, learned: payload.learned,
      weaponSource: payload.weaponSource, pointMeaning: 'feet', locationContractReady: true});
}

/** Returns fresh plain requests/diagnostics; never plays a slot or modifies input. */
export function mapUtilityVfxEvent(event, payload = {}, context = {}) {
  const out = result();
  if (!record(payload) || !record(context)) {
    diagnostic(out, event, 'missing-data', ['plain payload', 'plain context'], 'Supply explicit read-only core data.');
    return out;
  }
  try {
    if (REPAIR_EVENTS.has(event)) mapRepair(out, event, payload, context);
    else if (VALVE_EVENTS.has(event)) mapValve(out, event, payload, context);
    else if (event === 'vent-burst') mapVentBurst(out, event, payload, context);
    else if (event === 'vent-hit-boss') {
      if (requireData(out, event, [['payload.worldMs', finite(payload.worldMs)],
        ['payload.groupId', id(payload.groupId)], ['payload.x', finite(payload.x)], ['payload.y', finite(payload.y)]]))
        request(out, event, 'vent.boss-contact', 'start', 'worldMs', payload.worldMs,
          {kind: 'point', groupId: payload.groupId, x: payload.x, y: payload.y}, {});
    } else if (CONSOLE_WORLD_EVENTS.has(event)) mapConsoleWorld(out, event, payload, context);
    else if (CONSOLE_EVENTS.has(event)) mapConsole(out, event, payload, context);
    else diagnostic(out, event, 'unmapped-event', [], event === 'valve-closing' ?
      'boss-core does not emit valve-closing yet; no reverse countdown event is manufactured.' :
      'No preparation mapping or confirmed spatial contract exists for this event.');
  } catch (error) {
    out.requests.length = 0;
    diagnostic(out, event, 'non-data-input', ['plain finite snapshot values'], error.message);
  }
  return out;
}



