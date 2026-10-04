/** Pure EMPTY engine-heat requests from the core4d State data contract.
 * core93 fixes Facilities immediate press/drain events to add thermal.offsetMs once;
 * Application advance events already have that offset and must not receive it again.
 * State/Application/approved zones retain exactly the core4d blobs. The old core4d
 * immediate Facilities path was wrong; prior pure State/Application checks did not prove it.
 * No subscriptions, material loading, state updates or geometry/timing fallback.
 * worldOffsetMs must be copied explicitly from FullPortThermalApplication.offsetMs.
 * State snapshots retain local worldMs; incoming core93 events are already absolute.
 * Optional engineControlSnapshot is copied from the matching real Facilities node,
 * including its interaction box and actual up/down image positions, never recomputed.
 */
const ZONES = ['P', 'S1', 'S2', 'S3', 'S4'];
const PHASES = ['idle', 'warning', 'heating', 'hot', 'cooling'];
const EVENTS = ['engine-start-attempt', 'engine-heat-phase', 'engine-heat-end', 'engine-boss-dissipation'];
const finite = Number.isFinite;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const identity = value => typeof value === 'string' && value.length > 0 || finite(value);
const cycle = value => Number.isInteger(value) && value >= 0;
const result = () => ({requests: [], diagnostics: []});
function copy(value, ancestors = new Set()) {
  if (value === null || ['string', 'boolean'].includes(typeof value) || finite(value)) return value;
  if (!record(value) && !Array.isArray(value)) throw new TypeError('Only plain finite copied data is accepted.');
  if (ancestors.has(value)) throw new TypeError('Cyclic data is not a copied snapshot.');
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null)
    throw new TypeError('Display and state instances are not copied snapshot data.');
  const next = new Set(ancestors); next.add(value);
  if (Array.isArray(value)) return value.map(child => copy(child, next));
  return Object.fromEntries(Object.entries(value).filter(([,child]) => child !== undefined)
    .map(([key,child]) => [key,copy(child,next)]));
}
function diagnose(out, event, code, missing, message) {
  out.diagnostics.push({event,code,missing,message}); return false;
}
function requireData(out, event, checks) {
  const missing = checks.filter(([,valid]) => !valid).map(([path]) => path);
  return !missing.length || diagnose(out,event,'missing-data',missing,
    'Supply actual public copied core data; no coordinates, phase or clock are inferred.');
}
function put(out, event, slot, operation, worldMs, target, data) {
  out.requests.push({event,slot,operation,clockDomain:'worldMs',clockMs:worldMs,
    materialReady:false,target:copy(target),data:copy(data)});
}
function selectedControl(out, event, control, controlId, source) {
  if (!requireData(out,event,[['context.engineControlSnapshot',record(source)],
    ['context.engineControlSnapshot.kind',source?.kind === control],
    ['payload.controlId',controlId === (control === 'start' ? 'I1' : 'I2')],
    ['context.engineControlSnapshot.id',typeof source?.id === 'string' && source.id.length > 0],
    ...['x','y'].map(key => ['context.engineControlSnapshot.'+key,finite(source?.[key])]),
    ...['width','height'].map(key => ['context.engineControlSnapshot.'+key,finite(source?.[key]) && source[key] > 0]),
    ...['up','down'].map(key => ['context.engineControlSnapshot.'+key,
      record(source?.[key]) && finite(source[key].x) && finite(source[key].y)]),
    ['context.engineControlSnapshot.placeholder',source?.placeholder !== true]])) return null;
  const {kind,id,x,y,width,height,up,down} = source;
  return {kind,id,x,y,width,height,up:{x:up.x,y:up.y},down:{x:down.x,y:down.y}};
}
function selectedSnapshot(out, event, source, worldOffsetMs) {
  if (!requireData(out,event,[['snapshot',record(source)],['snapshot.enabled',typeof source?.enabled === 'boolean'],
    ['snapshot.worldMs',finite(source?.worldMs) && source.worldMs >= 0],['snapshot.cycleId',cycle(source?.cycleId)],
    ['worldOffsetMs',finite(worldOffsetMs)]])) return null;
  // Validate copied data first, even when disabled; never accept a live model.
  const snap = copy(source), worldMs = snap.worldMs + worldOffsetMs;
  if (!finite(worldMs) || worldMs < 0) {
    diagnose(out,event,'missing-data',['snapshot.worldMs + worldOffsetMs'],'The actual world offset must produce a finite nonnegative world timestamp.'); return null;
  }
  if (!snap.enabled) return {enabled:false,cycleId:snap.cycleId,worldMs};
  if (!requireData(out,event,[['snapshot.phase',PHASES.includes(snap.phase)],
    ['snapshot.elapsedMs',finite(snap.elapsedMs) && snap.elapsedMs >= 0],
    ['snapshot.remainingMs',finite(snap.remainingMs) && snap.remainingMs >= 0],
    ['snapshot.ringAngle',finite(snap.ringAngle)],['snapshot.ringSpeed',finite(snap.ringSpeed) && snap.ringSpeed >= 0],
    ['snapshot.zones',Array.isArray(snap.zones) && snap.zones.length === 5 &&
      new Set(snap.zones.map(z => z?.id)).size === 5 && ZONES.every(id => snap.zones.some(z => z?.id === id))]])) return null;
  const zones = [];
  for (const z of snap.zones) {
    const frontExpected = z.id === 'S2' && ['heating','hot'].includes(snap.phase);
    if (!requireData(out,event,[['zones.'+z.id+'.boxes',Array.isArray(z.boxes) && z.boxes.length > 0 &&
      z.boxes.every(b => Array.isArray(b) && b.length === 4 && b.every(finite) && b[2] > 0 && b[3] > 0) &&
      (z.id !== 'S2' || z.boxes.length === 1)],
      ['zones.'+z.id+'.temperature',finite(z.temperature) && z.temperature >= 0 && z.temperature <= 1],
      ['zones.'+z.id+'.phase',['cold','warning','heating','hot','cooling'].includes(z.phase)],
      ['zones.'+z.id+'.frontY',frontExpected ? finite(z.frontY) : z.frontY === undefined]])) return null;
    zones.push({id:z.id,boxes:z.boxes,temperature:z.temperature,phase:z.phase,
      ...(frontExpected ? {frontY:z.frontY} : {})});
  }
  return {enabled:true,cycleId:snap.cycleId,worldMs,phase:snap.phase,elapsedMs:snap.elapsedMs,
    remainingMs:snap.remainingMs,ringAngle:snap.ringAngle,ringSpeed:snap.ringSpeed,zones};
}
function handleError(out,event,error) {
  out.requests.length = 0;
  diagnose(out,event,'non-data-input',['plain finite copied data'],error.message); return out;
}

/** Polling is event:null; never calls model.snapshot/update or computes heat. */
export function mapEngineHeatVfxSnapshot(snapshot,{worldOffsetMs} = {}) {
  const out = result();
  try {
    const s = selectedSnapshot(out,null,snapshot,worldOffsetMs); if (!s) return out;
    if (!s.enabled) {
      put(out,null,'engine.heat.scope','clear',s.worldMs,{kind:'engine-heat-scope'},
        {reason:'disabled',cleanupScope:'engine-only'}); return out;
    }
    for (const z of s.zones) put(out,null,'engine.heat.zone','update',s.worldMs,
      {kind:'engine-heat-zone',cycleId:s.cycleId,zoneId:z.id,boxes:z.boxes},
      {temperature:z.temperature,phase:z.phase,globalPhase:s.phase,elapsedMs:s.elapsedMs,
        remainingMs:s.remainingMs,frontY:z.frontY,locationContractReady:true});
    // Angle/speed are public actual values. No ring origin is exposed by State.
    put(out,null,'engine.heat.ring','update',s.worldMs,{kind:'engine-ring',cycleId:s.cycleId},
      {ringAngle:s.ringAngle,ringSpeed:s.ringSpeed,locationContractReady:false});
  } catch (error) { return handleError(out,null,error); }
  return out;
}

/** name + copied Facilities payload (kind has been removed by its real emit).
 * engineSnapshot + actual worldOffsetMs are required only for phase coordinates.
 * Earlier phase event time is preserved even when the current snapshot has advanced.
 * engineControlSnapshot is optional for start-attempt,required to resolve its location.
 */
export function mapEngineHeatVfxEvent(name,payload = {},context = {}) {
  const out = result();
  try {
    if (!EVENTS.includes(name)) {
      diagnose(out,name,'unmapped-event',[],'No fixed engine-heat event contract for this name.'); return out;
    }
    if (!requireData(out,name,[['payload',record(payload)],['context',record(context)]])) return out;
    const p = copy(payload), c = copy(context);
    if (p.previewData === true || p.source === 'preview') {
      diagnose(out,name,'not-core-event',['payload.source / previewData'],'Preview data cannot locate formal engine slots.'); return out;
    }
    if (!requireData(out,name,[['payload.cycleId',cycle(p.cycleId)],['payload.worldMs',finite(p.worldMs) && p.worldMs >= 0],
      ['payload.kind',p.kind === undefined || p.kind === name]])) return out;
    const at = {kind:'engine-cycle',cycleId:p.cycleId};
    if (name === 'engine-heat-end') {
      if (requireData(out,name,[['payload.reason',typeof p.reason === 'string' && p.reason.length > 0]]))
        put(out,name,'engine.heat.cycle','clear',p.worldMs,at,{reason:p.reason,cleanupScope:'this-engine-cycle'});
    } else if (name === 'engine-start-attempt') {
      if (requireData(out,name,[['payload.controlId',identity(p.controlId)],['payload.control',['start','safety'].includes(p.control)],
        ['payload.accepted',typeof p.accepted === 'boolean'],['payload.reason',p.reason === null || typeof p.reason === 'string' && p.reason.length > 0]])) {
        const hasNode = Object.hasOwn(context,'engineControlSnapshot');
        const node = hasNode ? selectedControl(out,name,p.control,p.controlId,c.engineControlSnapshot) : null;
        if (hasNode && !node) return out;
        put(out,name,'engine.control-feedback','start',p.worldMs,
          {kind:'engine-control',cycleId:p.cycleId,controlId:p.controlId,...(node ? {controlNode:node} : {})},
          {control:p.control,accepted:p.accepted,reason:p.reason,locationContractReady:!!node});
      }
    } else if (name === 'engine-heat-phase') {
      if (!requireData(out,name,[['payload.phase',PHASES.includes(p.phase)]])) return out;
      const s = selectedSnapshot(out,name,c.engineSnapshot,c.worldOffsetMs); if (!s) return out;
      if (!s.enabled || s.cycleId !== p.cycleId || p.worldMs > s.worldMs) {
        diagnose(out,name,'snapshot-mismatch',['context.engineSnapshot.cycleId / enabled / worldMs'],
          'Phase geometry must be the same real engine cycle, though its current phase/time may be later.'); return out;
      }
      put(out,name,'engine.heat.phase','update',p.worldMs,
        {kind:'engine-heat-zones',cycleId:p.cycleId,zones:s.zones.map(z => ({id:z.id,boxes:z.boxes}))},
        {phase:p.phase,snapshotPhase:s.phase,snapshotWorldMs:s.worldMs,
          zones:s.zones.map(({id,temperature,phase,frontY}) => ({id,temperature,phase,frontY})),locationContractReady:true});
    } else {
      if (requireData(out,name,[['payload.objectId',identity(p.objectId)],['payload.zoneId',['P','S2','S3'].includes(p.zoneId)],
        ...['intervalMs','addedRate'].map(key => ['payload.'+key,finite(p[key]) && p[key] > 0]),
        ...['totalRate','remainderMs'].map(key => ['payload.'+key,finite(p[key]) && p[key] >= 0])]))
        put(out,name,'engine.heat.dissipation','start',p.worldMs,
          {kind:'engine-object',cycleId:p.cycleId,objectId:p.objectId,zoneId:p.zoneId},
          {intervalMs:p.intervalMs,addedRate:p.addedRate,totalRate:p.totalRate,remainderMs:p.remainderMs,locationContractReady:false});
    }
  } catch (error) { return handleError(out,name,error); }
  return out;
}