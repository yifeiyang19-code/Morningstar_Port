import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import FullPortBridgeRepair,{missingBridgeIntervals} from '../src/Systems/full-port/FullPortBridgeRepair.js';
import {bridgeTarget,cutBridge} from '../src/Systems/full-port/FullPortBridgeCut.js';
import dockList,{DOCK_REPAIR_SEGMENTS} from '../src/Systems/full-port/regions/dock.repair.js';
import {resolveDockRepairList} from '../src/Systems/full-port/regions/dock.repair.compat.js';
import * as bridgeModule from '../src/Systems/full-port/regions/bridge.repair.js';

const bridgeList=bridgeModule.default;
// Exercise the retained real legacy builder separately from the formal default.
// Only import URLs and private export visibility change in this test-only module.
const dockUrl=new URL('../src/Systems/full-port/regions/dock.js',import.meta.url);
const legacySource=readFileSync(dockUrl,'utf8').replace(/(from\s*['"])(\.{1,2}\/[^'"]+)(['"])/g,
 (all,a,relative,b)=>a+new URL(relative,dockUrl).href+b)+'\nexport {buildDockLegacy};\n';
const legacyDock=await import('data:text/javascript;base64,'+Buffer.from(legacySource).toString('base64'));
const legacyDockData=()=>{const ctx=createLayoutContext();legacyDock.buildDockLegacy(ctx);return ctx.d;};
let passed=0;
const check=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
function setup(prepareData){
 const events=[],s={art:{invalidate(){}},platformBodies:{},player:{body:{center:{x:14000,y:420}}},events:{emit:(type,data)=>events.push({type,...data})},encounter:{clock:0},repairSquad:{registerProvider(region,provider){this[region]=provider;}}};
 const a=s.arena=new FullPortArena(s);
 prepareData?.(a.data);
 a.createTiledMapOrAdapter();s.layout=a.data;
 a.createStaticRect=(name,x,y,w,h,group,options)=>({options,body:{enable:true,x,y,width:w,height:h},destroy(){this.body.enable=false;}});
 for(const r of [...a.data.solids,...a.data.platforms].filter(r=>!r.requiresB))a.bindings.set(r.id,a.createStaticRect(r.name,r.x,r.y,r.w,r.h));
 s.bridgeRepair=new FullPortBridgeRepair(s);return {s,a,events,bridge:s.bridgeRepair};
}
const remaining=(a,id)=>a.data.platforms.filter(r=>(r.fractureRoot??r.id)===id).reduce((n,r)=>n+r.w,0);
const actor=(left,top,width=34,height=70)=>({active:true,body:{enable:true,left,right:left+width,top,bottom:top+height,center:{x:left+width/2,y:top+height/2}}});
const polygon=(left,right,y=480,h=80)=>[[left,y-120],[right,y-120],[right,y+h],[left,y+h]];

check('explicit legacy dock retains temporary26 schema and bridge uses formal25 schema',()=>{
 const resolved=resolveDockRepairList(legacyDockData());assert(resolved.temporary);assert(!bridgeModule.temporary);
 const dock=resolved.entries;assert.equal(dock.length,26);
 for(const [order,r] of dock.entries()){assert.deepEqual(Object.keys(r).sort(),['id','native','order','rect','seconds']);assert.equal(r.order,order);assert.equal(r.seconds,15);assert.equal(r.native,false);assert(r.rect.every(Number.isFinite));}
 assert(Array.isArray(bridgeList));assert.equal(bridgeList.length,25);
 assert.equal(bridgeList.filter(r=>!r.native).length,20);assert.equal(bridgeList.filter(r=>r.native).length,5);
 assert.equal(new Set(bridgeList.map(r=>r.id)).size,25);
 for(const [order,r] of bridgeList.entries()){assert.deepEqual(Object.keys(r).sort(),['id','native','order','rect','seconds']);assert.equal(r.order,order);assert.equal(r.seconds,r.native?0:20);assert(r.rect.every(Number.isFinite));assert(r.rect[2]>0&&r.rect[3]>0);}
});
check('current formal layout contains the six author rows and no legacy jobs',()=>{
 const {s}=setup(),resolved=resolveDockRepairList(s.layout);
 assert.equal(s.layout.ship.dockGreybox.version,3);
 assert.equal(resolved.temporary,false);assert.deepEqual(resolved.entries,DOCK_REPAIR_SEGMENTS);
 assert.equal(s.layout.ship.dockGreybox.repair,undefined,'Formal layout must not carry legacy jobs');
 assert.equal(resolved.entries.length,6);
});
check('formal dock default stays the six approved four-field rows without core dependencies',()=>{
 assert.doesNotMatch(readFileSync(new URL('../src/Systems/full-port/regions/dock.repair.js',import.meta.url),'utf8'),/\bimport\s/,'Official list must remain data-only for branches without core repair modules');
 assert.equal(dockList,DOCK_REPAIR_SEGMENTS);
 assert.deepEqual(dockList,[
  {id:'dock-long',rect:[15740,5880,640,48],order:1,seconds:8},
  {id:'dock-r1',rect:[16680,5208,200,48],order:2,seconds:4},
  {id:'dock-r3',rect:[16024,5120,160,48],order:3,seconds:4},
  {id:'dock-r2',rect:[16480,5104,200,48],order:4,seconds:4},
  {id:'dock-r4',rect:[15320,4740,320,48],order:5,seconds:6},
  {id:'dock-r5',rect:[15640,4620,160,48],order:6,seconds:4}
 ]);
 for(const row of dockList)assert.deepEqual(Object.keys(row).sort(),['id','order','rect','seconds']);
});
check('explicit formal dock source keeps omitted native and wins over old targets',()=>{
 const targets=legacyDockData().ship.dockGreybox.repair.targets;
 const result=resolveDockRepairList({ship:{dockGreybox:{repairSegments:DOCK_REPAIR_SEGMENTS,repair:{targets}}}});
 assert.equal(result.temporary,false);assert.deepEqual(result.entries,DOCK_REPAIR_SEGMENTS);assert.equal(result.entries.length,6);
 assert(result.entries.every(row=>row.native===undefined),'Approved four-field entries are not silently rejected or rewritten');
});
check('formal dock native=false remains usable and explicit native=true is never repaired',()=>{
 const missing={id:'missing-native',rect:[100,200,50,30],order:1,seconds:15};
 const allowed={...missing,id:'explicit-false',order:2,native:false};
 const rejected={...missing,id:'explicit-true',order:0,native:true};
 const result=resolveDockRepairList({ship:{dockGreybox:{repairSegments:[rejected,allowed,missing]}}});
 assert.deepEqual(result.entries.map(row=>row.id),['missing-native','explicit-false']);assert.equal(result.temporary,false);
});
check('empty formal dock source is authoritative and absent sources never infer geometry or default six',()=>{
 const targets=legacyDockData().ship.dockGreybox.repair.targets;
 assert.equal(targets.length,26);
 assert.deepEqual(resolveDockRepairList({ship:{dockGreybox:{repairSegments:[],repair:{targets}}}}),{entries:[],temporary:false});
 for(const data of [{},{ship:{}},{ship:{dockGreybox:{version:3,approved:false}}},{ship:{dockGreybox:{repair:{targets:[]}}}},
  {platforms:[{id:'dock-long',x:15740,y:5880,w:640,h:48}],ship:{dockGreybox:{approved:true}}}]){
  assert.deepEqual(resolveDockRepairList(data),{entries:[],temporary:false});
 }
});
check('dock resolver sorts cloned formal rows and leaves official and temporary source data untouched',()=>{
 const source=[...DOCK_REPAIR_SEGMENTS].reverse(),original=structuredClone(source);
 const result=resolveDockRepairList({ship:{dockGreybox:{repairSegments:source}}});
 assert.deepEqual(result.entries.map(r=>r.order),[1,2,3,4,5,6]);assert.deepEqual(source,original);
 assert.notEqual(result.entries,source);
 for(const row of result.entries){const input=source.find(r=>r.id===row.id);assert.notEqual(row,input);assert.notEqual(row.rect,input.rect);}
 result.entries[0].rect[0]=-999;result.entries[0].id='modified';result.entries.push({id:'test-only'});
 assert.deepEqual(source,original);assert.deepEqual(DOCK_REPAIR_SEGMENTS,[...original].reverse());
 const legacyData=legacyDockData(),legacy=legacyData.ship.dockGreybox.repair.targets,legacyOriginal=structuredClone(legacy);
 const temporary=resolveDockRepairList(legacyData);assert(temporary.temporary);assert.equal(temporary.entries.length,26);
 temporary.entries[0].rect[0]=-999;temporary.entries[0].id='modified';assert.deepEqual(legacy,legacyOriginal);
});
check('formal repair segments cover exactly the six existing bridge spans',()=>{
 const {a}=setup(),spans=[[3232,5184,128],[5510,8470,320],[12960,17140,480],[17500,21140,288],[21500,25596,128],[25956,29376,128]];
 const used=[];
 for(const [left,right,y] of spans){
  assert(a.data.platforms.some(r=>r.breakable&&r.x===left&&r.x+r.w===right&&r.y===y&&r.h===80));
  const segments=bridgeList.filter(r=>!r.native&&r.rect[1]===y&&r.rect[0]>=left&&r.rect[0]+r.rect[2]<=right).sort((a,b)=>a.rect[0]-b.rect[0]);
  assert(segments.length);let x=left;
  for(const r of segments){assert.equal(r.rect[0],x);assert.equal(r.rect[3],80);x+=r.rect[2];used.push(r.id);}
  assert.equal(x,right);
 }
 assert.equal(used.length,20);assert.equal(new Set(used).size,20);
 assert.deepEqual(bridgeList.filter(r=>r.native).map(r=>r.rect),[[5184,128,326,272],[8470,320,4490,240],[17140,288,360,272],[21140,128,360,240],[25596,128,360,80]]);
});
check('intact roots and all five original native gaps never enter the queue',()=>{
 const {s,bridge}=setup();assert.equal(bridge.jobs().length,0);
 for(const r of bridgeList.filter(r=>r.native))assert.equal(bridgeTarget(s,r.rect[0]+r.rect[2]/2,r.rect[1]),null);
});
check('only a truly cut interval queues with formal identity and terrain revision',()=>{
 const {s,bridge,events}=setup(),t=bridgeTarget(s,14300,480);cutBridge(s,t,14200,14500);
 const jobs=bridge.jobs();assert.equal(jobs.length,1);const j=jobs[0];
 assert.equal(j.segmentId,'BR-07');assert.equal(j.cycleKey,'BR-07');assert.equal(j.order,8);
 assert.equal(j.left,14200);assert.equal(j.right,14500);assert.equal(j.durationMs,20000);assert.equal(j.temporary,false);
 assert.deepEqual(j.gaps,[{rootId:t.rootId,left:14200,right:14500}]);assert.deepEqual(j.bounds,[14200,360,300,200]);assert.deepEqual(j.polygons,[polygon(14200,14500)]);
 assert.equal(events[0].type,'terrain-changed');assert.equal(events[0].reason,'cut');assert.equal(events[0].region,'bridge');assert.equal(events[0].version,1);
});
check('restoration returns exact original deck/truss/physics with one-way collision',()=>{
 const {s,a,bridge}=setup(),t=bridgeTarget(s,14300,480),original=t.rect[2];cutBridge(s,t,14200,14500);
 assert(bridge.restore(bridge.jobs()[0]));assert.equal(remaining(a,t.rootId),original);assert(bridgeTarget(s,14300,480));
 assert(a.data.art.some(r=>r.kind==='trussRun'&&r.x===14200&&r.w===300));
 const restored=a.data.platforms.find(r=>r.fractureRoot===t.rootId&&r.x===14200);
 assert.equal(restored.y,480);assert.equal(restored.h,80);assert.equal(restored.w,300);
 assert(a.bindings.has(restored.id));assert.deepEqual(a.bindings.get(restored.id).options,{kind:'platform',oneWay:true});
 assert(a.platformRects.includes(a.rectBindings.get(restored.id)));assert.equal(bridge.jobs().length,0);
});
check('a fully destroyed old root restores one formal segment at a time without entering native gaps',()=>{
 const {s,a,bridge}=setup(),t=bridgeTarget(s,18000,288),before=t.rect[2];cutBridge(s,t,t.rect[0]-1000,t.rect[0]+before+1000);
 assert.equal(remaining(a,t.rootId),0);assert.deepEqual(bridge.jobs().map(j=>j.segmentId),['BR-10','BR-11','BR-12','BR-13']);
 let restored=0;
 for(const id of ['BR-10','BR-11','BR-12','BR-13']){
  const j=bridge.jobs()[0];assert.equal(j.segmentId,id);assert.equal(j.right-j.left,910);assert(bridge.restore(j));restored+=910;
  assert.equal(remaining(a,t.rootId),restored);assert(bridgeTarget(s,(j.left+j.right)/2,288));
  if(bridge.jobs().length)assert.equal(bridgeTarget(s,(bridge.jobs()[0].left+bridge.jobs()[0].right)/2,288),null);
 }
 assert.equal(restored,before);assert.equal(bridge.jobs().length,0);assert.equal(bridgeTarget(s,17300,288),null);assert.equal(bridgeTarget(s,21300,288),null);
});
check('separate formal segments retain their own jobs and repair cycles',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14000,480);cutBridge(s,t,13800,14000);cutBridge(s,t,16300,16500);
 assert.deepEqual(bridge.jobs().map(j=>j.segmentId),['BR-06','BR-09']);
 const first=bridge.jobs()[0],second=bridge.jobs()[1];assert.equal(first.left,13800);assert.equal(second.left,16300);assert.notEqual(second.id,first.id);
 assert(bridge.restore(first));assert.equal(bridge.jobs()[0].id,second.id);assert(bridge.restore(second));assert.equal(bridge.jobs().length,0);
});
check('additional same-segment cuts keep job identity and stale jobs cannot repair a new cycle',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14300,480);cutBridge(s,t,14200,14300);const initial=bridge.jobs()[0];s.repairSquad.current={job:initial};
 cutBridge(s,t,14300,14500);cutBridge(s,t,14800,14900);
 const enlarged=bridge.jobs()[0];assert.equal(enlarged.id,initial.id);assert.equal(enlarged.cycleKey,initial.cycleKey);assert.equal(enlarged.gaps.length,2);
 assert(bridge.restore(initial));assert.equal(bridge.jobs().length,0);assert(bridgeTarget(s,14400,480));assert(bridgeTarget(s,14850,480));
 cutBridge(s,t,14200,14300);const again=bridge.jobs()[0];assert.notEqual(again.id,initial.id);assert.equal(again.cycleKey,initial.cycleKey);assert.equal(again.left,14200);
 assert.equal(bridge.restore(initial),false);assert.equal(bridgeTarget(s,14250,480),null);assert.equal(bridge.jobs()[0].id,again.id);assert(bridge.restore(again));
});
check('a formal segment clips restoration and native=true explicitly refuses repair',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14000,480);
 bridge.segments=[{id:'approved-subsegment',rect:[13900,480,200,80],order:0,seconds:20,native:false},{id:'native-gap',rect:[14200,480,300,80],order:1,seconds:0,native:true}];
 cutBridge(s,t,13800,14500);assert.equal(bridge.jobs().length,1);const j=bridge.jobs()[0];assert.equal(j.left,13900);assert.equal(j.right,14100);
 assert.equal(bridge.restore({...j,segmentId:'native-gap',cycleKey:'native-gap',id:'native-gap:0'}),false);
 assert.equal(bridge.restore({...j,nativeGap:true}),false);assert(bridge.restore(j));
 assert.equal(bridgeTarget(s,13850,480),null);assert(bridgeTarget(s,14000,480));assert.equal(bridgeTarget(s,14300,480),null);assert.equal(bridge.jobs().length,0);
});
check('bridge metadata, unrelated roots and unrelated solids survive restoration',()=>{
 const {s,a,bridge}=setup(),t=bridgeTarget(s,5700,320),other=bridgeTarget(s,14000,480),solids=JSON.stringify(a.solidRects);cutBridge(s,t,5600,5800);
 assert(bridge.restore(bridge.jobs()[0]));const r=a.data.platforms.find(r=>r.x===5600&&r.fractureRoot===t.rootId);
 assert.equal(r.bridgeSpanKey,'cargo-hover-east');assert.equal(r.bridgeOriginalStartState,'blast');assert(a.bindings.has(other.row.id));assert.equal(JSON.stringify(a.solidRects),solids);
});
check('missing intervals merge overlap and never infer areas outside original bounds',()=>{
 assert.deepEqual(missingBridgeIntervals(10,30,[{x:0,w:15},{x:12,w:8},{x:25,w:20}]),[[20,25]]);assert.deepEqual(missingBridgeIntervals(10,30,[]),[[10,30]]);
});
check('restored bridge immediately refreshes presentation cache before a same-frame re-cut',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,5700,320);let cache=0,seenLive=false;s.art.bridgeCargo={restored(){cache++;seenLive=!!bridgeTarget(s,5700,320);}};
 cutBridge(s,t,5600,5800);assert(bridge.restore(bridge.jobs()[0]));assert.equal(cache,1);assert(seenLive);
 cutBridge(s,t,5600,5800);assert.equal(bridgeTarget(s,5700,320),null);assert.equal(bridge.jobs().length,1);
});
check('player movement cannot swap an in-progress segment job to another gap',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14000,480);cutBridge(s,t,13800,14000);cutBridge(s,t,16300,16500);
 const job=bridge.jobs()[0];s.repairSquad.current={job};s.player.body.center.x=16400;
 const same=bridge.jobs().find(j=>j.id===job.id);assert(same);assert.equal(same.segmentId,'BR-06');assert.equal(same.left,13800);assert.deepEqual(same.gaps,job.gaps);
});
check('two separated cuts in one segment create one20-second job with separate worksite polygons',()=>{
 const {s,a,bridge}=setup(),t=bridgeTarget(s,14300,480);cutBridge(s,t,14200,14300);cutBridge(s,t,14800,14900);
 const jobs=bridge.jobs();assert.equal(jobs.length,1);const j=jobs[0];assert.equal(j.durationMs,20000);assert.equal(j.segmentId,'BR-07');
 assert.deepEqual(j.gaps,[{rootId:t.rootId,left:14200,right:14300},{rootId:t.rootId,left:14800,right:14900}]);
 assert.deepEqual(j.bounds,[14200,360,700,200]);assert.deepEqual(j.polygons,[polygon(14200,14300),polygon(14800,14900)]);
 const intact=bridgeTarget(s,14500,480);assert(intact);const intactBody=a.bindings.get(intact.row.id);
 assert(bridge.restore(j));assert.equal(a.bindings.get(intact.row.id),intactBody);assert.equal(bridge.jobs().length,0);
});
check('one segment spanning two legacy roots still has one job and restores both roots once',()=>{
 const {s,a,bridge}=setup(d=>{
  const original=d.platforms.find(r=>r.breakable&&r.x===12960),deck=d.art.find(r=>r.id===original.id),truss=d.art.find(r=>r.kind==='trussRun'&&r.x===original.x&&r.y===original.y+86),seam=14600;
  d.platforms=d.platforms.filter(r=>r!==original);d.art=d.art.filter(r=>r!==deck&&r!==truss);
  for(const [suffix,left,right] of [['west',original.x,seam],['east',seam,original.x+original.w]]){
   const row={...original,id:`legacy-${suffix}`,x:left,w:right-left};d.platforms.push(row);
   d.art.push({...deck,id:row.id,x:left,w:row.w},{...truss,id:`${row.id}-truss`,x:left,w:row.w});
  }
 });
 const west=bridgeTarget(s,14300,480),east=bridgeTarget(s,14850,480),westWidth=west.rect[2],eastWidth=east.rect[2];assert.notEqual(west.rootId,east.rootId);
 cutBridge(s,west,14200,14600);cutBridge(s,east,14600,14900);
 const jobs=bridge.jobs();assert.equal(jobs.length,1);const j=jobs[0];assert.equal(j.segmentId,'BR-07');assert.equal(j.cycleKey,'BR-07');assert.equal(j.durationMs,20000);
 assert.deepEqual(j.gaps,[{rootId:west.rootId,left:14200,right:14600},{rootId:east.rootId,left:14600,right:14900}]);assert.equal(j.rootId,west.rootId);
 assert(bridge.restore(j));assert.equal(remaining(a,west.rootId),westWidth);assert.equal(remaining(a,east.rootId),eastWidth);assert.equal(bridge.jobs().length,0);
 assert(bridgeTarget(s,14599,480));assert(bridgeTarget(s,14600,480));assert.equal(bridge.restore(j),false);
});
check('construction height does not enlarge restored collision or occupancy',()=>{
 const {s,a,bridge}=setup(),t=bridgeTarget(s,14300,480);cutBridge(s,t,14200,14500);const j=bridge.jobs()[0];assert.deepEqual(j.bounds,[14200,360,300,200]);
 s.player=actor(14300,380);assert.equal(bridge.occupied(j),false);
 s.player=actor(14300,450);assert.equal(bridge.occupied(j),true);
 s.player=actor(14300,560);assert.equal(bridge.occupied(j),false);
 s.player=actor(14300,410);assert.equal(bridge.occupied(j),false);
 assert(bridge.restore(j));const r=a.data.platforms.find(r=>r.fractureRoot===t.rootId&&r.x===14200);
 assert.deepEqual(a.rectBindings.get(r.id),[14200,480,300,80]);assert.equal(a.bindings.get(r.id).body.y,480);assert.equal(a.bindings.get(r.id).body.height,80);
});
check('occupancy checks real individual gaps instead of their combined envelope',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14300,480);cutBridge(s,t,14200,14300);cutBridge(s,t,14800,14900);const j=bridge.jobs()[0];
 s.player=actor(14500,480);assert.equal(bridge.occupied(j),false);
 s.player=actor(14220,480);assert.equal(bridge.occupied(j),true);
 s.player=actor(14500,480);s.boss=actor(14820,480);assert.equal(bridge.occupied(j),true);
 s.boss.active=false;assert.equal(bridge.occupied(j),false);s.boss.active=true;s.boss.body.enable=false;assert.equal(bridge.occupied(j),false);
});
check('a cut crossing a formal boundary queues two jobs even within one old root',()=>{
 const {s,bridge}=setup(),t=bridgeTarget(s,14000,480);cutBridge(s,t,13800,14200);const jobs=bridge.jobs();assert.equal(jobs.length,2);
 assert.deepEqual(jobs.map(j=>[j.segmentId,j.left,j.right,j.durationMs]),[['BR-06',13800,14005,20000],['BR-07',14005,14200,20000]]);
 assert(bridge.restore(jobs[0]));assert(bridgeTarget(s,13900,480));assert.equal(bridgeTarget(s,14100,480),null);assert.equal(bridge.jobs()[0].id,jobs[1].id);
 assert(bridge.restore(jobs[1]));assert.equal(bridge.jobs().length,0);
});
check('unlisted outer bridge roots cannot create jobs or grow the six approved spans',()=>{
 const {s,bridge}=setup(),left=bridgeTarget(s,500,128),right=bridgeTarget(s,31000,128);
 cutBridge(s,left,400,700);cutBridge(s,right,30900,31200);assert.equal(bridge.jobs().length,0);
 assert.equal(bridgeTarget(s,500,128),null);assert.equal(bridgeTarget(s,31000,128),null);
 assert.equal(bridge.restore({segmentId:'unlisted',cycleKey:'unlisted',id:'unlisted:0'}),false);
});
check('roof, below-deck and partly overlapping vertical rows cannot become bridge repair jobs',()=>{
 const {s,a,bridge}=setup(d=>{
  for(const [id,y] of [['fixture-roof',360],['fixture-below',560],['fixture-partial-above',440],['fixture-partial-below',520]])d.platforms.push({id,name:'Vertical exclusion fixture',x:14200,y,w:300,h:80,breakable:true});
 });
 for(const id of ['fixture-roof','fixture-below','fixture-partial-above','fixture-partial-below']){
  const row=a.data.platforms.find(r=>r.id===id);assert.equal(cutBridge(s,{rootId:id,row,rect:[row.x,row.y,row.w,row.h]},row.x,row.x+row.w),300);
 }
 assert.equal(bridge.jobs().length,0);
 for(const id of ['fixture-roof','fixture-below','fixture-partial-above','fixture-partial-below'])assert.equal(remaining(a,id),0);
 assert(bridgeTarget(s,14300,480));
});
console.log(`PASS bridge repair: ${passed} checks`);
