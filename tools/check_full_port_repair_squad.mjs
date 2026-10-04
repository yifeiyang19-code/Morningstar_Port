import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortRepairSquad,{REPAIR_TUNING,repairIntersectsGeometry,repairGeometryVisible} from '../src/Systems/full-port/FullPortRepairSquad.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const equal=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const job=(id,region='dock',bounds=[100,0,100,100],extra={})=>({id,region,bounds,necessary:true,destroyed:true,nativeGap:false,...extra});
function fixture(){
 const rows=[],applied=[],jobs={dock:[],bridge:[]},busy={dock:false,bridge:false},ok={dock:true,bridge:true};
 const scene={events:new EventEmitter(),time:{now:0},player:{body:{center:{x:0,y:0}}},encounter:{clock:0,energy:{routeInteractionsLocked:false},log(){}},arena:{allRects:[],solidRects:[]}};
 const clock=new FullPortTime(scene,{install:false}),squad=new FullPortRepairSquad(scene);scene.repairSquad=squad;
 for(const region of ['dock','bridge'])squad.registerProvider(region,{jobs:()=>jobs[region],occupied:()=>busy[region],apply:target=>{applied.push(target.id);return ok[region];}});
 for(const name of ['repair-activate','repair-segment-start','repair-segment-done','repair-interrupted','repair-idle','terrain-changed'])scene.events.on(name,data=>rows.push({name,...data}));
 const tick=ms=>{clock.worldNow+=ms;clock.uiNow+=ms;squad.update();};
 const real=ms=>{for(let left=ms;left>0;){const step=Math.min(20,left);clock.advance(0,step);squad.update();left-=step;}};
 const start=()=>{squad.activate();tick(1);};
 return {scene,clock,squad,rows,applied,jobs,busy,ok,tick,real,start};
}

check('tuning gives 15/20 world seconds and recommended 120-unit worksite height',()=>{
 assert.deepEqual(REPAIR_TUNING,{dockMs:15000,bridgeMs:20000,worksiteHeight:120});assert(Object.isFrozen(REPAIR_TUNING));
});
check('only explicit dock/bridge providers can register',()=>{
 const f=fixture();assert.equal(f.squad.providers.size,2);assert.throws(()=>f.squad.registerProvider('cargo',{jobs:()=>[],apply:()=>true}),TypeError);
 assert.throws(()=>f.squad.registerProvider('dock',{jobs:[]}),TypeError);
});
check('activation is permanent and idempotent without pending work',()=>{
 const f=fixture();assert(f.squad.activate());assert(!f.squad.activate());f.tick(1);assert(f.squad.snapshot().active);assert.equal(f.squad.state,'idle');
 for(let i=0;i<5;i++)f.tick(1000);assert.equal(f.rows.filter(r=>r.name==='repair-activate').length,1);assert.equal(f.rows.filter(r=>r.name==='repair-idle').length,1);
});
check('inactive system never applies or starts queued work',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.tick(50000);assert.equal(f.applied.length,0);assert.equal(f.squad.current,null);assert.equal(f.rows.length,0);
});
check('dock priority and original provider order precede all bridge jobs',()=>{
 const f=fixture();f.jobs.dock=[job('b'),job('a')];f.jobs.bridge=[job('near','bridge',[0,0,1,1])];f.start();assert.equal(f.squad.current.job.id,'b');
 f.tick(15000);f.tick(1);assert.equal(f.squad.current.job.id,'a');f.tick(15000);f.tick(1);assert.equal(f.squad.current.job.id,'near');
});
check('started bridge completes before returning to newly offered ship work',()=>{
 const f=fixture();f.jobs.bridge=[job('bridge','bridge')];f.start();f.tick(9000);f.jobs.dock=[job('dock')];f.tick(10000);
 assert.equal(f.squad.current.job.id,'bridge');assert.equal(f.applied.length,0);f.tick(1000);assert.deepEqual(f.applied,['bridge']);f.tick(1);assert.equal(f.squad.current.job.id,'dock');
});
check('continuing same-key cut expands live geometry without restarting or preempting',()=>{
 const f=fixture();let applied=null;f.squad.registerProvider('bridge',{jobs:()=>f.jobs.bridge,apply:job=>{applied=job;return true;}});
 f.jobs.bridge=[job('bridge','bridge',[100,0,80,100],{left:100,right:180,durationMs:20000})];f.start();f.tick(6000);
 f.jobs.bridge=[job('bridge','bridge',[100,0,700,100],{left:100,right:800,durationMs:500})];f.jobs.dock=[job('urgent-dock')];f.tick(1);
 assert.equal(f.squad.current.job.id,'bridge');assert.deepEqual(f.squad.current.job.bounds,[100,0,700,100]);equal(f.squad.current.elapsedMs,6001);assert.equal(f.squad.current.durationMs,20000);
 f.tick(13998);assert.equal(applied,null);f.tick(1);assert.deepEqual(applied.bounds,[100,0,700,100]);assert.equal(applied.right,800);f.tick(1);assert.equal(f.squad.current.job.id,'urgent-dock');
});
check('nearest destroyed bridge boundary is selected independently of input order',()=>{
 const f=fixture();f.jobs.bridge=[job('far','bridge',[1000,0,100,100]),job('near','bridge',[20,0,100,100])];f.start();assert.equal(f.squad.current.job.id,'near');
});
check('dock takes exactly 15000 and bridge exactly 20000 world ms after start',()=>{
 for(const [region,duration] of [['dock',15000],['bridge',20000]]){
  const f=fixture();f.jobs[region]=[job(region,region)];f.start();f.tick(duration-1);assert.equal(f.applied.length,0);f.tick(1);assert.deepEqual(f.applied,[region]);
 }
});
check('new segments cannot borrow pre-start or completed-segment time',()=>{
 const f=fixture();f.jobs.dock=[job('a'),job('b')];f.start();f.tick(999999);assert.deepEqual(f.applied,['a']);f.tick(999999);assert.equal(f.squad.current.elapsedMs,0);assert.deepEqual(f.applied,['a']);
});
check('bullet time stretches 15 world seconds to 75 real seconds',()=>{
 const f=fixture();f.jobs.dock=[job('slow')];f.start();f.clock.setBulletTime(true);f.real(74980);assert.equal(f.applied.length,0);f.real(20);assert.deepEqual(f.applied,['slow']);equal(f.clock.worldScale,.2);
});
check('rage pauses progress and discards paused elapsed time without catch-up',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.tick(4000);f.scene.encounter.energy.routeInteractionsLocked=true;f.tick(100000);equal(f.squad.current.elapsedMs,4000);
 f.scene.encounter.energy.routeInteractionsLocked=false;f.tick(10999);assert.equal(f.applied.length,0);f.tick(1);assert.deepEqual(f.applied,['a']);
});
check('occupied worksite pauses rather than resetting accumulated work',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.tick(3000);f.busy.dock=true;f.tick(100000);assert.equal(f.squad.state,'waiting');equal(f.squad.current.elapsedMs,3000);
 f.busy.dock=false;f.tick(12000);assert.deepEqual(f.applied,['a']);
});
check('world pause and zero delta prevent starting, applying or accumulating',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.squad.activate();f.squad.update();assert.equal(f.squad.current,null);f.clock.worldPaused=true;f.tick(100000);assert.equal(f.squad.current,null);
 f.clock.worldPaused=false;f.tick(1);f.tick(14999);f.clock.worldPaused=true;f.tick(100000);assert.equal(f.applied.length,0);f.clock.worldPaused=false;f.squad.update();assert.equal(f.applied.length,0);f.tick(1);assert.deepEqual(f.applied,['a']);
});
check('overview/export/end state cannot complete a repair',()=>{
 for(const flag of ['overviewOpen','exporting','gameOver']){
  const f=fixture();f.jobs.dock=[job('a')];f.start();f.scene[flag]=true;f.tick(20000);assert.equal(f.applied.length,0);f.scene[flag]=false;f.tick(15000);assert.deepEqual(f.applied,['a']);
 }
});
check('invalid, unnecessary, intact and native-gap jobs are never used',()=>{
 const f=fixture();f.jobs.dock=[job('unnecessary','dock',[0,0,100,100],{necessary:false}),job('bad','dock',[NaN,0,100,100]),job('other','cargo')];
 f.jobs.bridge=[job('intact','bridge',[0,0,100,100],{destroyed:false}),job('native','bridge',[0,0,100,100],{nativeGap:true})];f.start();assert.equal(f.squad.current,null);assert.equal(f.applied.length,0);
});
check('authorized temporary job is preserved without being inferred from all geometry',()=>{
 const f=fixture();f.jobs.dock=[job('temporary','dock',[0,0,100,100],{temporary:true})];f.start();assert.equal(f.squad.current.job.temporary,true);
});
check('persistent completed job is applied once even while provider still lists it',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.tick(15000);for(let i=0;i<10;i++)f.tick(20000);assert.deepEqual(f.applied,['a']);assert.equal(f.squad.completed,1);assert(f.squad.activated);
});
check('a segment removed then cut again automatically requeues without activation',()=>{
 const f=fixture();f.jobs.bridge=[job('a','bridge')];f.start();f.tick(20000);f.jobs.bridge=[];f.tick(1);f.jobs.bridge=[job('a','bridge')];f.tick(1);assert.equal(f.squad.current.job.id,'a');f.tick(20000);assert.deepEqual(f.applied,['a','a']);assert.equal(f.rows.filter(r=>r.name==='repair-activate').length,1);
});
check('new generation id requeues even if destruction occurs between consecutive frames',()=>{
 const f=fixture();f.jobs.bridge=[job('a:1','bridge')];f.start();f.tick(20000);f.jobs.bridge=[job('a:2','bridge')];f.tick(1);assert.equal(f.squad.current.job.id,'a:2');f.tick(20000);assert.deepEqual(f.applied,['a:1','a:2']);
});
check('Boss hit uses actual intersecting footprint and restarts full duration',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.tick(10000);
 assert(!f.squad.bossHit({source:'boss',geometry:{type:'circle',x:0,y:0,radius:90}}));equal(f.squad.current.elapsedMs,10000);
 assert(f.squad.bossHit({source:'boss',castId:'attack-1',attackId:'rush',geometry:{type:'rect',rect:[90,0,20,40]}}));equal(f.squad.current.elapsedMs,0);
 const event=f.rows.at(-1);assert.equal(event.name,'repair-interrupted');assert.equal(event.source,'core');assert.equal(event.attackSource,'boss');assert.equal(event.castId,'attack-1');assert.equal(event.attackId,'rush');assert.equal(event.reason,'boss-hit');
 f.tick(14999);assert.equal(f.applied.length,0);f.tick(1);assert.deepEqual(f.applied,['a']);
});
check('continuous true hits reset each positive-world frame without completing',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();for(let i=0;i<30;i++){f.tick(1000);assert(f.squad.bossHit({geometry:{type:'line',x1:0,y1:50,x2:400,y2:50,radius:0}}));}
 assert.equal(f.applied.length,0);equal(f.squad.current.elapsedMs,0);
});
check('hit cannot affect inactive, idle or world-paused work',()=>{
 const f=fixture(),shape={geometry:{type:'rect',rect:[0,0,400,400]}};assert(!f.squad.bossHit(shape));f.squad.activate();f.tick(1);assert(!f.squad.bossHit(shape));
 f.jobs.dock=[job('a')];f.tick(1);f.clock.worldPaused=true;assert(!f.squad.bossHit(shape));assert(!f.rows.some(row=>row.name==='repair-interrupted'));
});
check('apply failure retains progress, emits no fake done and retries once per positive frame',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.ok.dock=false;f.start();f.tick(15000);equal(f.squad.current.elapsedMs,15000);assert.equal(f.squad.state,'idle');assert.equal(f.squad.reason,'unavailable');
 f.squad.update();assert.equal(f.applied.length,1);f.tick(1);assert.equal(f.applied.length,2);assert.equal(f.rows.filter(r=>r.name==='repair-idle').length,1);assert(!f.rows.some(r=>r.name==='repair-segment-done'||r.name==='terrain-changed'));
 f.ok.dock=true;f.tick(1);assert.equal(f.applied.length,3);assert.equal(f.rows.filter(r=>r.name==='repair-segment-done').length,1);
});
check('throwing provider remains recoverable and does not fake successful work',()=>{
 const f=fixture();let throwing=true;f.squad.registerProvider('dock',{jobs:()=>{if(throwing)throw Error('pending data');return [job('a')];},apply:()=>true});f.start();assert.equal(f.squad.reason,'unavailable');throwing=false;f.tick(1);assert.equal(f.squad.current.job.id,'a');f.tick(15000);assert.equal(f.squad.completed,1);
});
check('provider removal prevents an already-running stale apply',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.squad.providers.delete('dock');f.tick(15000);assert.equal(f.applied.length,0);
});
check('done emits synchronized terrain version, region and bounds only after actual apply',()=>{
 const f=fixture();f.scene.terrainRevision=7;f.jobs.dock=[job('a')];f.start();f.tick(15000);const terrain=f.rows.at(-1);
 assert.equal(terrain.name,'terrain-changed');assert.equal(terrain.version,8);assert.equal(f.scene.terrainRevision,8);assert.equal(terrain.region,'dock');assert.equal(terrain.segmentId,'a');assert.equal(terrain.reason,'repair');assert.deepEqual(terrain.bounds,[100,0,100,100]);
 assert.deepEqual(f.rows.map(row=>row.name),['repair-activate','repair-segment-start','repair-segment-done','terrain-changed']);assert(f.rows.every(row=>row.source==='core'&&Number.isFinite(row.worldMs)));
});
check('snapshot exposes current geometry, elapsed, queue and permanent activation',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.tick(3000);const snap=f.squad.snapshot();assert(snap.activated&&snap.active);equal(snap.current.progress,.2);equal(snap.current.elapsedMs,3000);assert.equal(snap.current.durationMs,15000);assert.deepEqual(snap.current.bounds,[100,0,100,100]);
 snap.current.bounds[0]=9999;assert.equal(f.squad.current.job.bounds[0],100);
});
check('provider duration and stable public segment id override internal generation keys',()=>{
 const f=fixture();f.jobs.bridge=[job('auth-root:cycle-2','bridge',[100,0,100,100],{segmentId:'auth-root',durationMs:12345})];f.start();
 assert.equal(f.squad.snapshot().current.segmentId,'auth-root');assert.equal(f.squad.current.durationMs,12345);assert.equal(f.rows.at(-1).segmentId,'auth-root');
 f.tick(12344);assert.equal(f.applied.length,0);f.tick(1);assert.equal(f.rows.at(-1).segmentId,'auth-root');
});
check('invalid custom duration falls back to region tuning',()=>{
 for(const durationMs of [0,-1,NaN,Infinity]){const f=fixture();f.jobs.dock=[job('a','dock',[100,0,100,100],{durationMs})];f.start();assert.equal(f.squad.current.durationMs,15000);}
});
check('clock helper falls back to encounter world clock rather than real UI time',()=>{
 const scene={time:{now:90000},encounter:{clock:123},events:new EventEmitter()},squad=new FullPortRepairSquad(scene);assert.equal(squad.snapshot().worldMs,123);squad.destroy();
});
check('shutdown clears listeners, providers and jobs and stays idempotent',()=>{
 const f=fixture();f.jobs.dock=[job('a')];f.start();f.scene.events.emit('shutdown');assert(f.squad.destroyed);assert.equal(f.squad.current,null);assert.equal(f.squad.providers.size,0);assert.equal(f.scene.events.listenerCount('shutdown'),0);
 const count=f.rows.length;f.squad.destroy();f.tick(100000);assert(!f.squad.activate());assert.equal(f.rows.length,count);assert.equal(f.applied.length,0);
});

const target=job('shape','dock',[100,100,100,100]);
check('rectangles intersect by edges and full containment, not center only',()=>{
 assert(repairIntersectsGeometry(target,{type:'rect',rect:[95,110,10,10]}));assert(repairIntersectsGeometry(target,{type:'rect',rect:[0,0,400,400]}));assert(!repairIntersectsGeometry(target,{type:'rect',rect:[0,0,90,90]}));
});
check('circle recognizes an off-center footprint edge and excludes diagonal false positives',()=>{
 assert(repairIntersectsGeometry(target,{type:'circle',x:80,y:150,radius:21}));assert(!repairIntersectsGeometry(target,{type:'circle',x:80,y:80,radius:25}));
});
check('thin lines and radius capsules recognize passing edges and near misses',()=>{
 assert(repairIntersectsGeometry(target,{type:'line',x1:0,y1:120,x2:300,y2:120,radius:0}));assert(repairIntersectsGeometry(target,{type:'line',x1:0,y1:95,x2:300,y2:95,radius:6}));
 assert(!repairIntersectsGeometry(target,{type:'line',x1:0,y1:90,x2:300,y2:90,radius:6}));
});
check('polygon footprint and attack support edge crossings and concave shapes',()=>{
 const shape={region:'dock',id:'poly',polygons:[[[100,100],[200,100],[200,120],[120,120],[120,200],[100,200]]]};
 assert(repairIntersectsGeometry(shape,{type:'polygon',points:[[90,150],[110,140],[110,160]]}));assert(!repairIntersectsGeometry(shape,{type:'circle',x:160,y:160,radius:10}));
});
check('multiple polygons do not fill their empty bounding-box gap',()=>{
 const shape={polygons:[[[0,0],[10,0],[10,10],[0,10]],[[100,0],[110,0],[110,10],[100,10]]]};
 assert(!repairIntersectsGeometry(shape,{type:'circle',x:50,y:5,radius:10}));assert(repairIntersectsGeometry(shape,{type:'circle',x:100,y:5,radius:1}));
});
check('anchor circle half-plane clips before radius tests and handles rotated axis',()=>{
 const g={type:'circle',x:0,y:0,radius:100,halfPlane:{x:0,y:0,nx:1,ny:0}};
 assert(!repairIntersectsGeometry(job('back','dock',[-50,-10,20,20]),g));assert(repairIntersectsGeometry(job('front','dock',[20,-10,20,20]),g));
 g.halfPlane={x:0,y:0,nx:0,ny:-1};assert(!repairIntersectsGeometry(job('below','dock',[10,10,10,10]),g));assert(repairIntersectsGeometry(job('above','dock',[10,-20,10,10]),g));
});
check('malformed shapes do not produce false interruption geometry',()=>{
 for(const g of [null,{type:'circle',x:NaN,y:0,radius:10},{type:'circle',x:0,y:0,radius:-1},{type:'line',x1:0,y1:0,x2:10,y2:10,radius:-1},{type:'polygon',points:[[0,0]]}])assert(!repairIntersectsGeometry(target,g));
});
check('blast occlusion uses nearest actual hit and only the requested terrain rows',()=>{
 const footprint=job('blast','dock',[100,-10,20,20]),g={type:'circle',x:0,y:0,radius:200,occlusion:{origin:[0,0],rows:'solid'}},wall=[50,-20,10,40],scene={arena:{solidRects:[wall],allRects:[]}};
 assert(!repairGeometryVisible(footprint,g,scene));g.occlusion.rows='all';assert(repairGeometryVisible(footprint,g,scene));scene.arena.allRects=[wall];assert(!repairGeometryVisible(footprint,g,scene));
 scene.arena.allRects=[[50,20,10,40]];assert(repairGeometryVisible(footprint,g,scene));
});
check('blocked blast does not reset work while the same visible blast does',()=>{
 const f=fixture();f.jobs.dock=[job('a','dock',[100,-10,20,20])];f.start();f.tick(3000);const shape={source:'boss',geometry:{type:'circle',x:0,y:0,radius:200,occlusion:{origin:[0,0],rows:'solid'}}};
 f.scene.arena.solidRects=[[50,-20,10,40]];assert(!f.squad.bossHit(shape));equal(f.squad.current.elapsedMs,3000);
 f.scene.arena.solidRects=[];assert(f.squad.bossHit(shape));equal(f.squad.current.elapsedMs,0);
});
console.log(`PASS ${passed} repair squad checks`);
