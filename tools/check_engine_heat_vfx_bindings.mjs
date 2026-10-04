import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mapEngineHeatVfxSnapshot,mapEngineHeatVfxEvent} from '../src/Systems/vfx/EngineHeatVfxBindings.js';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const CORE='93a4e5791a4d7464e3021ee57222cf78563b6a62';
const STATE_CONTRACT='4d1453c6588807996001c3bb427d0670cba278cc';
const paths=['docs/FullPort-engine-heat-interface.md','src/Systems/full-port/FullPortEngineHeatState.js',
  'src/Systems/full-port/FullPortThermalApplication.js','src/Systems/full-port/FullPortEngineAirflow.js',
  'src/Systems/full-port/FullPortEnergy.js','src/Systems/full-port/FullPortFacilities.js','tools/fixtures/engine-five-zone-approved.json',
  'src/Systems/full-port/FullPortTime.js'];
const git=args=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8'});
assert.equal(git(['rev-parse',CORE+'^{commit}']).trim(),CORE);
const sources=Object.fromEntries(paths.map(path=>[path,git(['show',CORE+':'+path])]));
const sha256=text=>createHash('sha256').update(text).digest('hex');
const provenance={coreCommit:CORE,sha256:Object.fromEntries(Object.entries(sources).map(([path,text])=>[path,sha256(text)]))};
const native=async path=>{assert.doesNotMatch(sources[path],/^\s*import\b/m);return import('data:text/javascript;base64,'+Buffer.from(sources[path]).toString('base64'));};
const {default:EngineState}=await native(paths[1]);
const {default:ThermalApplication}=await native(paths[2]);
const fixture=JSON.parse(sources[paths[6]]),clone=structuredClone;
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
let passed=0;const outputs=[];
const test=(name,fn)=>{try{fn();passed++;console.log('PASS '+name);}catch(error){error.message=name+': '+error.message;throw error;}};
const make=options=>new EngineState({...fixture,...options});
const start=()=>{const m=make();assert(m.press('start',{controlId:'I1'}));assert(m.press('safety',{controlId:'I2'}));m.drainEvents();return m;};
function snap(source,offset=0){const data=freeze(clone(source)),before=JSON.stringify(data);const out=mapEngineHeatVfxSnapshot(data,{worldOffsetMs:offset});assert.equal(JSON.stringify(data),before);outputs.push(out);return out;}
function event(row,source,offset=0){const p=freeze(clone(row)),c=freeze({engineSnapshot:source?clone(source):undefined,worldOffsetMs:offset});const before=JSON.stringify({p,c});const out=mapEngineHeatVfxEvent(row.kind,p,c);assert.equal(JSON.stringify({p,c}),before);outputs.push(out);return out;}
const bad=(out,code='missing-data')=>{assert.equal(out.requests.length,0);assert(out.diagnostics.some(d=>d.code===code));};
const clean=out=>{assert.deepEqual(out.diagnostics,[]);return out.requests;};
const zone=(out,id)=>out.requests.find(r=>r.target.zoneId===id);
const global={temperatureAt:()=>0,cuts:()=>[]};

// Load the full fixed production class without its scene/art imports. Only import
// declarations are replaced. Real State/Application/worldNow/globalHeatSource are
// retained data-URL dependencies; no constructor,Phaser,DOM or Scene is executed.
const dataUrl=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const facilitiesImports=sources[paths[5]].match(/^import[^\n]*(?:\n|$)/gm);
assert.equal(facilitiesImports.length,22);
const pureImports=`import {worldNow} from '${dataUrl(sources[paths[7]])}';
import FullPortEngineHeatState from '${dataUrl(sources[paths[1]])}';
import FullPortThermalApplication,{globalHeatScope,globalHeatSource} from '${dataUrl(sources[paths[2]])}';
import FullPortEngineAirflow from '${dataUrl(sources[paths[3]])}';
`;
const loadFacilities=async text=>{
  const body=text.replace(/^import[^\n]*(?:\n|$)/gm,'');assert.doesNotMatch(body,/^\s*import\b/m);
  return (await import(dataUrl(pureImports+body))).default;
};
const Facilities=await loadFacilities(sources[paths[5]]);
const previousFacilitySource=git(['show',STATE_CONTRACT+':'+paths[5]]);
const PreviousFacilities=await loadFacilities(previousFacilitySource);
const {worldNow}=await native(paths[7]);
const {globalHeatScope}=await native(paths[2]);
const {default:Airflow}=await native(paths[3]);
function facilityData(Class=Facilities,origin=5000) {
  const seen=[],logs=[],labels=[],sound=[],say=[],displayCalls=[];
  const f=Object.create(Class.prototype);
  const s={clocks:{worldNow:origin,worldPaused:false},time:{now:900000},ready:true,
    inspection:false,overviewOpen:false,exporting:false,gameOver:false,
    playerController:{blinkAbility:{lastBlinkTime:0}},
    events:{emit(kind,data){assert(!Object.hasOwn(data,'kind'));
      seen.push({kind,payload:clone(data),snapshot:f.heat.snapshot(),offset:f.thermal.offsetMs});}},
    add(){throw new Error('No scene display construction is permitted in this data fixture.');}};
  const e={result:null,energy:{canAttack:true,addHeatDrainBonus(){throw new Error('Empty actors cannot drain energy.');}},
    log:(kind,data)=>logs.push({kind,...clone(data)}),sound:key=>sound.push(key),say:text=>say.push(text),
    hurt(){throw new Error('Empty actors cannot receive gameplay damage.');},
    environmentHit(){throw new Error('Empty actors cannot emit gameplay hits.');}};
  const heat=make();
  Object.assign(f,{s,e,heat,thermal:new ThermalApplication(heat,{worldMs:worldNow(s)}),
    units:new Set(),thermalUnits:new Map(),thermalSequence:0,thermalRelocated:new Set(),thermalBlinkAt:0,
    thermalScope:globalHeatScope({width:32768,height:8192,underground:[]}),thermalGlobalRecipe:null,
    thermalAirflow:new Airflow(),ring:{},engineLabel:{setText:text=>labels.push(text)},
    renderer:{sprite:(part,x,y,scale,depth)=>{const row={part,x,y,scale,depth};displayCalls.push(row);return row;}},
    label:(x,y,text,size)=>({x,y,text,size}),interactables:[]});
  return {f,s,e,seen,logs,labels,sound,say,displayCalls};
}
function forwardRequest(row,control) {
  const context={engineSnapshot:row.snapshot,worldOffsetMs:row.offset,
    ...(control ? {engineControlSnapshot:control} : {})};
  const payload=freeze(clone(row.payload)),copied=freeze(clone(context)),before=JSON.stringify({payload,copied});
  const out=mapEngineHeatVfxEvent(row.kind,payload,copied);outputs.push(out);
  assert.equal(JSON.stringify({payload,copied}),before);return out;
}


test('fixed4d native pure State/Application and approved five-zone fixture are loaded without copying runtime',()=>{
  assert.equal(fixture.version,3);assert.deepEqual(fixture.zones.map(z=>z.id),['P','S1','S2','S3','S4']);
  const m=make();assert(m instanceof EngineState);assert(m.enabled);
  const facility=sources[paths[5]],match=facility.match(/const approvedEngineZones=(\[[^\n]+\]);/);assert(match);
  assert.deepEqual(fixture.zones,JSON.parse(match[1]),'Confirmed fixture and actual formal fallback envelopes match');
  assert(facility.includes('const {kind,...data}=event'));assert(facility.includes('emit?.(kind,data)'));
  assert(sources[paths[2]].includes('worldMs:e.worldMs+this.offsetMs'));
  console.log('Fixed engine VFX provenance: '+JSON.stringify(provenance));
});

test('disabled real v2 snapshot clears only its engine scope with actual offset and no guessed geometry',()=>{
  const m=make({version:2}),out=snap(m.snapshot(),700);const r=clean(out)[0];assert.equal(r.operation,'clear');
  assert.equal(r.clockMs,700);assert.equal(r.slot,'engine.heat.scope');assert.equal(r.data.cleanupScope,'engine-only');
  assert(!Object.hasOwn(r.target,'boxes'));assert(!r.slot.startsWith('console'));
});
test('enabled real idle snapshot retains all seven actual boxes and no S2 front',()=>{
  const source=make().snapshot(),out=snap(source);assert.equal(clean(out).length,6);
  for(const z of source.zones){const r=zone(out,z.id);assert.deepEqual(r.target.boxes,z.boxes);assert.equal(r.data.temperature,z.temperature);assert.equal(r.data.phase,z.phase);assert(!Object.hasOwn(r.data,'frontY'));}
  assert.equal(source.zones.reduce((sum,z)=>sum+z.boxes.length,0),7);
});
test('I2-before-I1 actual rejection is data-only and does not manufacture heat warning or control position',()=>{
  const m=make();assert(!m.press('safety',{controlId:'I2'}));const row=m.drainEvents()[0],r=clean(event(row))[0];
  assert.equal(r.data.accepted,false);assert.equal(r.data.reason,'start-required');assert.equal(r.target.controlId,'I2');
  assert.equal(r.target.cycleId,0);assert.equal(r.data.locationContractReady,false);assert(!Object.hasOwn(r.target,'x'));
});
test('I1 actual accepted event is not an I2 warning and requires no console source/header',()=>{
  const m=make();assert(m.press('start',{controlId:'I1'}));const rows=m.drainEvents();assert.equal(rows.length,1);
  const r=clean(event(rows[0]))[0];assert(r.data.accepted);assert.equal(r.slot,'engine.control-feedback');assert.equal(r.data.reason,null);
  assert(!Object.hasOwn(rows[0],'source'));assert(!Object.hasOwn(rows[0],'uiMs'));
});
test('I2 actual safety event increments real cycle and emits distinct warning with true five-zone data',()=>{
  const m=make();m.press('start',{controlId:'I1'});m.drainEvents();m.press('safety',{controlId:'I2'});
  const rows=m.drainEvents();assert.equal(rows.length,2);assert(rows.every(r=>r.cycleId===1));
  const phase=clean(event(rows[1],m.snapshot()))[0];assert.equal(phase.data.phase,'warning');assert.equal(phase.clockMs,0);
  assert.deepEqual(phase.target.zones,fixture.zones.map(({id,boxes})=>({id,boxes})));
  assert(phase.data.zones.every(z=>z.temperature===0&&z.phase==='warning'));
});
test('real heating/hot S2 front is copied exactly,without reimplementing curve or moving other zone boxes',()=>{
  const m=start();for(const dt of [2000,5000,15000]){m.update(dt);const source=m.snapshot(),out=snap(source);
    clean(out);assert.deepEqual(zone(out,'S2').target.boxes,fixture.zones.find(z=>z.id==='S2').boxes);
    assert.equal(zone(out,'S2').data.frontY,source.zones.find(z=>z.id==='S2').frontY);
    for(const id of ['P','S1','S3','S4'])assert(!Object.hasOwn(zone(out,id).data,'frontY'));
  }
});
test('real ring angle/speed are copied without re-integration or a fabricated ring anchor',()=>{
  const m=start();m.update(12000);const source=m.snapshot(),r=clean(snap(source)).find(r=>r.slot==='engine.heat.ring');
  assert(source.ringSpeed>0);assert.equal(r.data.ringAngle,source.ringAngle);assert.equal(r.data.ringSpeed,source.ringSpeed);
  assert.equal(r.data.locationContractReady,false);assert(!Object.hasOwn(r.target,'x')&&!Object.hasOwn(r.target,'y'));
});
test('one native30000ms update emits earlier heating/hot/cooling times with a later cooling snapshot',()=>{
  const m=start(),rows=m.update(30000),source=m.snapshot();assert.equal(source.phase,'cooling');
  const phases=rows.filter(r=>r.kind==='engine-heat-phase');assert.deepEqual(phases.map(r=>r.worldMs),[2000,22000,26000]);
  for(const row of phases){const r=clean(event(row,source))[0];assert.equal(r.clockMs,row.worldMs);assert.equal(r.data.phase,row.phase);
    assert.equal(r.data.snapshotPhase,'cooling');assert.equal(r.data.snapshotWorldMs,30000);}
  assert(!Object.hasOwn(zone(snap(source),'S2').data,'frontY'));
});
test('native pure completion at66000ms clears only actual cycle; no real-time or live-play claim',()=>{
  const m=start(),rows=m.update(66000),source=m.snapshot(),end=rows.find(r=>r.kind==='engine-heat-end');assert(end);
  assert.equal(source.phase,'idle');assert.equal(source.cycles,1);assert.equal(end.worldMs,66000);
  const r=clean(event(end))[0];assert.equal(r.slot,'engine.heat.cycle');assert.equal(r.target.cycleId,1);
  assert.equal(r.data.cleanupScope,'this-engine-cycle');assert.equal(r.operation,'clear');
  assert(source.zones.every(z=>z.temperature===0));
});
test('end for an old cycle never clears a newly restarted cycle or console heat',()=>{
  const m=start(),end=m.update(66000).find(r=>r.kind==='engine-heat-end');m.press('start');m.press('safety');m.drainEvents();
  assert.equal(m.snapshot().cycleId,2);const r=clean(event(end,m.snapshot()))[0];assert.equal(r.target.cycleId,1);
  assert.notEqual(r.target.cycleId,m.snapshot().cycleId);assert(!r.slot.startsWith('console'));
});
test('actual ThermalApplication offset gives forwarded events and snapshot the same absolute world basis',()=>{
  const m=make(),app=new ThermalApplication(m,{worldMs:50000});assert.equal(app.offsetMs,50000);
  m.press('start',{controlId:'I1'});m.press('safety',{controlId:'I2'});
  const first=app.update(0,{actors:[],global}),source=m.snapshot();
  assert(first.events.every(r=>r.worldMs===50000));assert.equal(clean(snap(source,app.offsetMs))[0].clockMs,50000);
  for(const row of first.events)clean(event(row,source,app.offsetMs));
  const rows=app.update(30000,{actors:[],global}).events;assert.deepEqual(rows.map(r=>r.worldMs),[52000,72000,76000]);
  for(const row of rows){const r=clean(event(row,m.snapshot(),app.offsetMs))[0];assert.equal(r.clockMs,row.worldMs);assert.equal(r.data.snapshotWorldMs,80000);}
  assert.equal(clean(snap(m.snapshot(),app.offsetMs))[0].clockMs,80000);
});
test('actual Facilities forwarded payload may omit kind; eventName supplies the public kind',()=>{
  const m=start(),row=m.update(2000)[0],{kind,...payload}=row;
  const out=mapEngineHeatVfxEvent(kind,freeze(payload),freeze({engineSnapshot:m.snapshot(),worldOffsetMs:0}));outputs.push(out);
  assert.equal(clean(out)[0].clockMs,2000);assert.equal(out.requests[0].data.phase,'heating');
});
test('true State dissipation is unresolved object ID data,never an invented Boss point or energy write',()=>{
  const m=start();m.update(22000);const point={x:19000,y:7500};
  const rows=m.update(1500,{tracks:[{id:'boss',from:point,to:point}]}),row=rows.find(r=>r.kind==='engine-boss-dissipation');assert(row);
  const r=clean(event(row))[0];assert.equal(r.target.objectId,'boss');assert.equal(r.target.zoneId,'P');
  for(const key of ['intervalMs','addedRate','totalRate','remainderMs'])assert.equal(r.data[key],row[key]);
  assert.equal(r.data.locationContractReady,false);assert(!Object.hasOwn(r.target,'x'));assert(!Object.hasOwn(r.data,'powerDelta'));
});
test('paused native update preserves identical world geometry/phase/ring requests',()=>{
  const m=start();m.update(9000);const before=snap(m.snapshot(),1234);m.update(9000,{paused:true});
  assert.deepEqual(snap(m.snapshot(),1234),before);
});
test('all output zone boxes/current temperatures/ring data are fresh independent copies of frozen actual snapshots',()=>{
  const m=start();m.update(7000);const source=freeze(m.snapshot()),before=JSON.stringify(source),first=snap(source);
  first.requests[0].target.boxes[0][0]=-999;first.requests[0].data.temperature=-1;
  const second=snap(source);assert.equal(JSON.stringify(source),before);assert.deepEqual(second.requests[0].target.boxes,source.zones[0].boxes);
  assert.equal(second.requests[0].data.temperature,source.zones[0].temperature);
  const row={kind:'engine-heat-phase',cycleId:source.cycleId,worldMs:2000,phase:'heating'},a=event(row,source);
  a.requests[0].target.zones[0].boxes[0][0]=-999;assert.deepEqual(event(row,source).requests[0].target.zones[0].boxes,source.zones[0].boxes);
});
test('missing or invalid explicit offset/snapshot fields never fall back to UI or raw elapsed time',()=>{
  const source=make().snapshot();bad(mapEngineHeatVfxSnapshot(source));
  for(const value of [undefined,Infinity,NaN,'0'])bad(mapEngineHeatVfxSnapshot(source,{worldOffsetMs:value}));
  for(const field of ['enabled','worldMs','cycleId','phase','zones','ringAngle','ringSpeed','elapsedMs','remainingMs']){
    const missing=clone(source);delete missing[field];bad(mapEngineHeatVfxSnapshot(missing,{worldOffsetMs:0}));}
});
test('invalid five-zone sets/boxes/front are diagnosed without partial requests or geometry inference',()=>{
  const m=start();m.update(7000);const source=m.snapshot();
  for(const mutate of [s=>s.zones.pop(),s=>s.zones[1].id='P',s=>s.zones[0].boxes[0][2]=0,
    s=>delete s.zones[2].frontY,s=>s.zones[2].boxes.push([1,2,3,4]),s=>s.zones[0].frontY=123,s=>s.zones[0].temperature=2]){
    const value=clone(source);mutate(value);bad(mapEngineHeatVfxSnapshot(value,{worldOffsetMs:0}));}
});
test('phase rejects future/wrong-cycle/disabled geometry but accepts past different-phase events',()=>{
  const m=start();m.update(30000);const source=m.snapshot();
  for(const patch of [{cycleId:2},{worldMs:30001}])bad(event({kind:'engine-heat-phase',cycleId:1,worldMs:2000,phase:'heating',...patch},source),'snapshot-mismatch');
  bad(event({kind:'engine-heat-phase',cycleId:0,worldMs:0,phase:'warning'},make({version:2}).snapshot()),'snapshot-mismatch');
  bad(mapEngineHeatVfxEvent('engine-heat-phase',{cycleId:1,worldMs:2000,phase:'heating'}));
});
test('public events validate their own actual fields and decline console/global/player-DoT notifications',()=>{
  for(const name of ['console-heat-start','thermal-player-dot','global-heat-environment-hit'])bad(mapEngineHeatVfxEvent(name,{}),'unmapped-event');
  for(const field of ['cycleId','worldMs','reason']){const p={cycleId:1,worldMs:2,reason:'complete'};delete p[field];bad(mapEngineHeatVfxEvent('engine-heat-end',p));}
  bad(mapEngineHeatVfxEvent('engine-heat-end',{cycleId:1,worldMs:2,reason:'complete',kind:'console-heat-end'}));
  bad(mapEngineHeatVfxEvent('engine-heat-end',{cycleId:1,worldMs:2,reason:'complete',previewData:true}),'not-core-event');
});
test('live model/display instances/cyclic data are rejected rather than copied or called',()=>{
  bad(mapEngineHeatVfxSnapshot(make(),{worldOffsetMs:0}),'non-data-input');
  class Display{}const p={cycleId:1,worldMs:1,reason:'complete',extra:new Display()};bad(mapEngineHeatVfxEvent('engine-heat-end',p),'non-data-input');
  const s=make().snapshot();s.extra=s;bad(mapEngineHeatVfxSnapshot(s,{worldOffsetMs:0}),'non-data-input');
});
test('core93 State/Application/fixture are exact core4d blobs; old22 prove only their recorded pure paths',()=>{
  for(const path of [paths[1],paths[2],paths[6]]) {
    assert.equal(git(['rev-parse',CORE+':'+path]).trim(),git(['rev-parse',STATE_CONTRACT+':'+path]).trim());
    assert.equal(sources[path],git(['show',STATE_CONTRACT+':'+path]));
  }
  assert.notEqual(sources[paths[5]],previousFacilitySource);
  assert(sources[paths[0]].includes('仅按钮即时事件加一次 `offsetMs`'));
  assert.equal(Facilities.prototype.consumeThermalEvents.toString(),PreviousFacilities.prototype.consumeThermalEvents.toString());
  assert.equal(Facilities.prototype.emitThermalEvent.toString(),PreviousFacilities.prototype.emitThermalEvent.toString());
  assert.equal(Facilities.prototype.updateFormalHeat.toString(),PreviousFacilities.prototype.updateFormalHeat.toString());
});
test('real core93 Facilities methods use shared-world origin for immediate I2 rejection,I1/I2 and warning',()=>{
  for(const origin of [0,5000,50000]) {
    const r=facilityData(Facilities,origin);assert(r.f instanceof Facilities);assert.equal(r.f.units.size,0);
    assert.equal(worldNow(r.s),origin);assert.notEqual(worldNow(r.s),r.s.time.now);
    r.f.interact({kind:'safety'});r.f.interact({kind:'start'});r.f.interact({kind:'safety'});
    assert.deepEqual(r.seen.map(x=>[x.kind,x.payload.controlId,x.payload.accepted,x.payload.worldMs]),[
      ['engine-start-attempt','I2',false,origin],['engine-start-attempt','I1',true,origin],
      ['engine-start-attempt','I2',true,origin],['engine-heat-phase',undefined,undefined,origin]]);
    assert.equal(r.seen[0].payload.reason,'start-required');assert.equal(r.seen[3].payload.phase,'warning');
    assert.equal(r.f.heat.worldMs,0);assert.equal(r.f.thermal.offsetMs,origin);
    assert.deepEqual(r.seen.map(x=>({kind:x.kind,...x.payload})),r.logs.filter(x=>x.kind!=='engine-button'));
    for(const row of r.seen){const req=clean(forwardRequest(row))[0];assert.equal(req.clockMs,origin);assert.equal(req.materialReady,false);}
    assert.equal(clean(snap(r.f.heat.snapshot(),r.f.thermal.offsetMs))[0].clockMs,origin);
    assert.deepEqual(r.displayCalls,[]);assert.equal(r.f.thermal.records.size,0);
  }
});
test('real core93 updateFormalHeat advances +2000 once; busy press stays absolute and phase/snapshot mapping agrees',()=>{
  for(const origin of [5000,50000]) {
    const r=facilityData(Facilities,origin);r.f.interact({kind:'start'});r.f.interact({kind:'safety'});
    r.s.clocks.worldNow+=2000;const result=r.f.updateFormalHeat(2);
    assert.equal(result.advancedMs,2000);assert.equal(r.f.heat.worldMs,2000);assert.deepEqual(result.samples,[]);
    const phase=r.seen.find(x=>x.payload.phase==='heating');assert(phase);assert.equal(phase.payload.worldMs,origin+2000);
    const req=clean(forwardRequest(phase))[0];assert.equal(req.clockMs,origin+2000);assert.equal(req.data.snapshotWorldMs,origin+2000);
    assert.equal(clean(snap(r.f.heat.snapshot(),r.f.thermal.offsetMs))[0].clockMs,origin+2000);
    r.f.interact({kind:'safety'});const busy=r.seen.at(-1);assert.equal(busy.payload.accepted,false);
    assert.equal(busy.payload.worldMs,origin+2000);assert.equal(clean(forwardRequest(busy))[0].clockMs,origin+2000);
    const again=r.f.updateFormalHeat(123);assert.equal(again.advancedMs,0);assert.deepEqual(again.events,[]);
    assert.equal(r.f.heat.worldMs,2000);assert.equal(r.seen.filter(x=>x.payload.phase==='heating').length,1);
    assert.deepEqual(r.seen.map(x=>({kind:x.kind,...x.payload})),r.logs.filter(x=>x.kind!=='engine-button'));
    assert.deepEqual(r.displayCalls,[]);
  }
});
test('real core93 same-tick E first synchronizes advanced world before I2 starts its exact warning',()=>{
  const r=facilityData(Facilities,5000);r.f.interact({kind:'start'});r.s.clocks.worldNow=6234;
  r.f.interact({kind:'safety'});const warning=r.seen.find(x=>x.payload.phase==='warning');assert(warning);
  assert.equal(r.f.heat.worldMs,1234);assert.equal(warning.payload.worldMs,6234);
  assert.equal(clean(forwardRequest(warning))[0].data.snapshotWorldMs,6234);
  const unchanged=r.f.updateFormalHeat(1.234);assert.equal(unchanged.advancedMs,0);
  r.s.clocks.worldNow=8234;const next=r.f.updateFormalHeat(2);assert.equal(next.advancedMs,2000);
  const phase=r.seen.find(x=>x.payload.phase==='heating');assert.equal(phase.payload.worldMs,8234);
  assert.equal(clean(forwardRequest(phase))[0].clockMs,8234);
});
test('real core4d immediate Facilities defect is reproduced,not silently normalized or claimed proven by prior22',()=>{
  const r=facilityData(PreviousFacilities,5000);r.f.interact({kind:'safety'});r.f.interact({kind:'start'});r.f.interact({kind:'safety'});
  assert(r.seen.every(x=>x.payload.worldMs===0),'Old immediate path was model-relative despite shared origin5000');
  const warning=r.seen.find(x=>x.payload.phase==='warning');assert.equal(clean(forwardRequest(warning))[0].clockMs,0);
  assert.equal(clean(snap(r.f.heat.snapshot(),r.f.thermal.offsetMs))[0].clockMs,5000);
  r.s.clocks.worldNow=7000;r.f.updateFormalHeat(2);assert.equal(r.seen.find(x=>x.payload.phase==='heating').payload.worldMs,7000);
  r.f.interact({kind:'safety'});assert.equal(r.seen.at(-1).payload.worldMs,2000);
});
test('real core93 paused Methods emit no immediate event or progression; no display construction occurs',()=>{
  const r=facilityData(Facilities,5000);r.f.interact({kind:'start'});r.f.interact({kind:'safety'});
  const before=r.f.heat.snapshot(),events=r.seen.length;r.s.overviewOpen=true;r.s.clocks.worldPaused=true;
  r.s.time.now+=10000;r.f.interact({kind:'safety'});const frozen=r.f.updateFormalHeat(10);
  assert.equal(frozen.advancedMs,0);assert.deepEqual(r.f.heat.snapshot(),before);assert.equal(r.seen.length,events);
  assert.deepEqual(r.displayCalls,[]);assert.equal(r.f.thermal.records.size,0);
});
test('actual Facilities.node proves Chinese node IDs differ from event I1/I2; explicit copied node resolves only EMPTY slot',()=>{
  const r=facilityData(Facilities,5000);
  for(const [kind,id,x,controlId]of [['start','主机启动',18000,'I1'],['safety','保险确认',20600,'I2']]) {
    const n=r.f.node(kind,id,x,7808);assert.equal(n.kind,kind);assert.equal(n.id,id);assert.notEqual(n.id,controlId);
    assert.deepEqual([n.x,n.y,n.width,n.height],[x-45,7708,90,100]);assert.deepEqual([n.up.x,n.up.y],[x-45,7718]);
    // down is producer-copied actual image data at the separately recorded same
    // production image origin. createEngine/Scene/art construction is NOT run.
    const control=freeze({kind:n.kind,id:n.id,x:n.x,y:n.y,width:n.width,height:n.height,
      up:{x:n.up.x,y:n.up.y},down:{x:n.up.x,y:n.up.y}});
    r.f.interact(n);const row=r.seen.findLast(x=>x.kind==='engine-start-attempt'),req=clean(forwardRequest(row,control))[0];
    assert.equal(req.target.controlId,controlId);assert.deepEqual(req.target.controlNode,control);
    assert(req.data.locationContractReady);assert.equal(req.materialReady,false);assert.equal(req.clockMs,5000);
    assert.equal(clean(forwardRequest(row))[0].data.locationContractReady,false);
  }
  assert.equal(r.f.interactables.length,2);assert.equal(r.displayCalls.length,4);
  assert(r.displayCalls.every(p=>typeof p==='object'&&Object.getPrototypeOf(p)===Object.prototype));
});
test('explicit control snapshot copies separate artwork coordinates without recomputing or mutating producer data',()=>{
  const row={kind:'engine-start-attempt',cycleId:1,worldMs:5000,control:'start',controlId:'I1',accepted:true,reason:null};
  const node=freeze({kind:'start',id:'主机启动',x:17000,y:7400,width:91,height:102,up:{x:17008,y:7444},down:{x:17015,y:7457}});
  const context=freeze({engineControlSnapshot:node}),before=JSON.stringify(context);
  const out=mapEngineHeatVfxEvent(row.kind,freeze(row),context);outputs.push(out);const req=clean(out)[0];
  assert.deepEqual(req.target.controlNode,node);assert(req.data.locationContractReady);assert.equal(req.materialReady,false);
  req.target.controlNode.up.x=-999;assert.equal(JSON.stringify(context),before);
  assert.deepEqual(clean(mapEngineHeatVfxEvent(row.kind,row,context))[0].target.controlNode,node);
});
test('wrong control node/mismatched controlId/invalid explicit location is diagnosed instead of guessed',()=>{
  const p={cycleId:1,worldMs:5000,control:'safety',controlId:'I2',accepted:false,reason:'start-required'};
  const node={kind:'safety',id:'保险确认',x:20000,y:7700,width:90,height:100,up:{x:20000,y:7710},down:{x:20000,y:7710}};
  for(const value of [undefined,null,{...node,kind:'start'},{...node,id:''},{...node,x:NaN},
    {...node,width:0},{...node,up:null},{...node,down:{x:1}},{...node,placeholder:true}]) {
    const out=mapEngineHeatVfxEvent('engine-start-attempt',p,{engineControlSnapshot:value});
    assert.equal(out.requests.length,0);assert(out.diagnostics.length>0);
  }
  bad(mapEngineHeatVfxEvent('engine-start-attempt',{...p,controlId:'I1'},{engineControlSnapshot:node}));
  assert.equal(clean(mapEngineHeatVfxEvent('engine-start-attempt',p))[0].data.locationContractReady,false);
});
test('new module has no subscriptions/materials/model calls/curves/gameplay writes and every request remains EMPTY',()=>{
  for(const out of outputs)for(const r of out.requests){assert.equal(r.materialReady,false);assert.equal(r.clockDomain,'worldMs');assert(Number.isFinite(r.clockMs));
    const text=JSON.stringify(r);for(const key of ['texture','scaleX','scaleY','velocity','damage','collider','powerDelta'])assert(!text.includes('"'+key+'"'));}
  const source=readFileSync(resolve(ROOT,'src/Systems/vfx/EngineHeatVfxBindings.js'),'utf8').replace(/\/\*[^]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
  assert.doesNotMatch(source,/^\s*import\b/m);assert.doesNotMatch(source,/\b(?:Phaser|Date|performance|document|window|setTimeout|setInterval)\b/);
  assert.doesNotMatch(source,/\.\s*(?:emit|on|once|press|sample|snapshot|update|registerEffect|addHeatDrainBonus)\s*\(/);
  assert.doesNotMatch(source,/ENGINE_HEAT_RECOMMENDED_CURVES|Math\.sin|Math\.cos|Math\.PI/);
  for(const [path,text]of Object.entries(sources))assert.equal(git(['show',CORE+':'+path]),text);
});
console.log('Engine heat VFX preparation: '+passed+' PASS (original22 retained); fixed core '+CORE+'; original State contract '+STATE_CONTRACT+'; native State/Application + full Facilities prototype methods with empty actors/plain display-record fixture only,no constructor/Scene/browser,no66-second live-play or material approval claim.');