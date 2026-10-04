import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortDockRepair from '../src/Systems/full-port/FullPortDockRepair.js';
import FullPortRepairSquad,{REPAIR_TUNING} from '../src/Systems/full-port/FullPortRepairSquad.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import {DOCK_REPAIR_SEGMENTS} from '../src/Systems/full-port/regions/dock.repair.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const copy=value=>JSON.parse(JSON.stringify(value));
const actor=(x,feet,width=34,height=70)=>({active:true,body:{enable:true,x:x-width/2,y:feet-height,width,height,center:{x,y:feet-height/2},bottom:feet}});
function fixture({segments=copy(DOCK_REPAIR_SEGMENTS),legacy=false,state='damaged',paint=false}={}){
 const events=new EventEmitter(),rows=[],created=[],base={id:20,name:'Existing dock structure',x:12180,y:6272,w:8540,h:48,region:'dock'};
 const spec={version:3,designApproved:true,state,terminal:{x:16900,y:6272,activation:{x:16780,y:6152,w:240,h:120}}};
 if(!legacy)spec.repairSegments=segments;else spec.repair={targets:[{id:'old-26-target'}]};
 const data={width:32768,height:8192,ship:{dockGreybox:spec},platforms:[base],solids:[{id:21,x:12100,y:4096,w:80,h:1756}],stairs:[{id:22,x1:15160,y1:6120,x2:15740,y2:5880}],art:[{...base,kind:'deck',layer:11}],crates:[]};
 const messages=[],sourceBefore=copy(data),scene={ready:true,events,layout:data,time:{now:0},player:actor(16900,6272),boss:actor(17200,6272,325,325),platformBodies:{id:'one-way-group'},facilities:{interactables:[]},
  children:{list:[]},textures:{exists:()=>false,get:()=>null},encounter:{clock:0,energy:{routeInteractionsLocked:false},log(){},say(message){messages.push(message);},nearby(){return true;}}};
 const arena={data,bindings:new Map(),rectBindings:new Map(),platformRects:[],solidRects:[[12100,4096,80,1756]],allRects:[],syncs:0,
  createStaticRect(name,x,y,w,h,group,options){const object={name,body:{x,y,width:w,height:h,enable:true},active:true,destroy(){this.active=false;this.body.enable=false;}};created.push({name,x,y,w,h,group,options,object});return object;},
  sync(){this.allRects=[...this.solidRects,...this.platformRects];this.syncs++;}};
 const rect=[base.x,base.y,base.w,base.h];arena.platformRects.push(rect);arena.rectBindings.set(base.id,rect);arena.bindings.set(base.id,{body:{enable:true}});arena.sync();scene.arena=arena;
 const invalidations=[],art={d:data,invalidate(){invalidations.push(true);}};scene.art=art;
 let paintEvidence;
 if(paint){
  const context={save(){},restore(){},setTransform(){},clearRect(){},translate(){}};
  const texture={context,refreshes:0,refresh(){this.refreshes++;}},sprite={x:14336,y:4096,active:true},entry={key:'dock-chunk-front',sprite},renders=[];
  art.chunks=new Map([['dock-chunk-front',entry]]);art.chunkSize=2048;art.overviewTexture='overview';art.bounds=o=>({x:o.x,y:o.y,w:o.w,h:o.h});art.render=(_c,view,layer)=>renders.push({view,layer});
  scene.textures={exists:key=>key==='dock-chunk-front',get:key=>key==='dock-chunk-front'?texture:null};paintEvidence={texture,sprite,entry,renders};
 }
 const clock=new FullPortTime(scene,{install:false}),squad=new FullPortRepairSquad(scene);scene.repairSquad=squad;
 const legacyProvider={jobs:()=>[],apply:()=>true};if(legacy)squad.registerProvider('dock',legacyProvider);
 const repair=new FullPortDockRepair(scene);scene.dockRepair=repair;
 for(const name of ['repair-activate','repair-segment-start','repair-segment-done','repair-interrupted','repair-idle','terrain-changed'])events.on(name,payload=>rows.push({name,...payload}));
 const tick=ms=>{clock.worldNow+=ms;scene.encounter.clock=clock.worldNow;squad.update();};
 const start=()=>{assert(repair.activate());tick(1);};
 const terminal=()=>{
  const visual=()=>({visible:true,setVisible(value){this.visible=value;return this;}});
  const node={kind:'dockRepair',id:'T · 修复小队（等待核心）',x:16855,y:6172,width:90,height:100,up:visual(),down:visual(),lamp:{setTint(value){this.tint=value;return this;}},label:{text:'waiting',setText(value){this.text=value;return this;}}};
  scene.facilities.interactables.push(node);scene.dockProduction={repair:'waiting-core',repairMechanismImplemented:false};scene.player.body.blocked={down:true};return node;
 };
 return {scene,arena,data,spec,clock,squad,repair,rows,created,base,sourceBefore,tick,start,legacyProvider,invalidations,paintEvidence,messages,terminal};
}

check('formal default data remains six four-field rows with the original trial seconds',()=>{
 assert.equal(DOCK_REPAIR_SEGMENTS.length,6);assert.deepEqual(DOCK_REPAIR_SEGMENTS.map(row=>Object.keys(row)),Array.from({length:6},()=>['id','rect','order','seconds']));
 assert.deepEqual(DOCK_REPAIR_SEGMENTS.map(row=>row.seconds),[8,4,4,4,6,4]);assert(DOCK_REPAIR_SEGMENTS.every(row=>row.rect[3]===48));
});
check('formal provider registers in the real squad without creating any early collisions',()=>{
 const f=fixture();assert.equal(f.squad.providers.get('dock'),f.repair.provider);assert.equal(f.repair.jobs().length,6);assert.equal(f.created.length,0);assert.deepEqual(f.data,f.sourceBefore);assert.equal(f.repair.snapshot().activated,false);
});
check('legacy-only map keeps its existing provider and never applies the new formal six',()=>{
 const f=fixture({legacy:true});assert.equal(f.squad.providers.get('dock'),f.legacyProvider);assert.equal(f.repair.formal,false);assert.equal(f.repair.jobs().length,0);assert(!f.repair.activate());f.repair.destroy();assert.equal(f.squad.providers.get('dock'),f.legacyProvider);
});
check('formal empty array stays authoritative even when old targets exist',()=>{
 const f=fixture({segments:[]});f.spec.repair={targets:[{id:'old'}]};assert(f.repair.formal);assert.equal(f.repair.jobs().length,0);assert(f.repair.activate());assert.equal(f.created.length,0);assert.equal(f.repair.snapshot().total,0);
});
check('new identities follow authored order and keep workspace separate from completed collision',()=>{
 const f=fixture(),jobs=f.repair.jobs();assert.deepEqual(jobs.map(job=>job.id),['dock-long','dock-r1','dock-r3','dock-r2','dock-r4','dock-r5']);
 for(const [index,job] of jobs.entries()){
  const row=DOCK_REPAIR_SEGMENTS[index];assert.deepEqual(job.rect,row.rect);assert.deepEqual(job.bounds,[row.rect[0],row.rect[1]-120,row.rect[2],row.rect[3]+120]);
  assert.equal(job.region,'dock');assert(job.necessary);assert(!job.nativeGap);assert(!job.temporary);assert.equal(job.durationMs,15000);assert.equal(job.authoredSeconds,row.seconds);
 }
});
check('native=true and invalid rows are excluded, native missing/false work and duplicates do not multiply jobs',()=>{
 const rows=[{...DOCK_REPAIR_SEGMENTS[0],native:false},copy(DOCK_REPAIR_SEGMENTS[1]),{id:'native-gap',rect:[1000,1000,200,48],order:0,native:true},
  {id:'bad',rect:[1,2,-3,48]},copy(DOCK_REPAIR_SEGMENTS[0])];
 const f=fixture({segments:rows});assert.deepEqual(f.repair.jobs().map(job=>job.id),['dock-long','dock-r1']);assert.equal(f.repair.snapshot().total,2);
});
check('T activation persists once without consuming console power or requiring reactivation',()=>{
 const f=fixture();f.scene.consoleRules={power:42};f.start();assert(!f.repair.activate());assert.equal(f.rows.filter(row=>row.name==='repair-activate').length,1);
 assert.equal(f.scene.consoleRules.power,42);assert(f.repair.snapshot().activated);f.tick(15000);assert.equal(f.repair.snapshot().completed,1);
});
check('actual T node interaction validates standing zone and activates once',()=>{
 const f=fixture(),node=f.terminal();assert(f.repair.interact(node));assert(f.squad.activated);assert(f.repair.interact(node));
 assert.equal(f.rows.filter(row=>row.name==='repair-activate').length,1);assert(f.messages.at(-1).includes('已激活'));
});
check('T rejects other nodes, airborne, wrong feet, out of zone, disabled body and outside proximity',()=>{
 for(const change of [f=>f.scene.player.body.blocked.down=false,f=>f.scene.player.body.bottom=6300,f=>f.scene.player.body.center.x=16600,
  f=>f.scene.player.body.center.y=6100,f=>f.scene.player.body.enable=false,f=>f.scene.encounter.nearby=()=>false]){
  const f=fixture(),node=f.terminal();change(f);assert(!f.repair.interact(node));assert(!f.squad.activated);
 }
 const f=fixture(),node=f.terminal();assert(!f.repair.interact({...node}));assert(!f.squad.activated);
});
check('T respects existing control owners, world pause, result, readiness and guard-break lock',()=>{
 for(const change of [s=>s.controlsLocked=true,s=>s.consoleControlsLocked=true,s=>s.craneControlsLocked=true,s=>s.facilities.playerLift={},s=>s.facilities.playerTurret={active:true},
  s=>s.clocks.worldPaused=true,s=>s.overviewOpen=true,s=>s.exporting=true,s=>s.ready=false,s=>s.gameOver=true,s=>s.encounter.result='victory',s=>s.encounter.guardBreakUntil=100]){
  const f=fixture(),node=f.terminal();change(f.scene);assert(!f.repair.interact(node));assert(!f.squad.activated);
 }
});
check('T rejects first activation in rage but reports persistent activation without reactivating',()=>{
 const f=fixture(),node=f.terminal();f.scene.encounter.energy.routeInteractionsLocked=true;assert(!f.repair.interact(node));assert(!f.squad.activated);
 f.scene.encounter.energy.routeInteractionsLocked=false;assert(f.repair.interact(node));f.scene.encounter.energy.routeInteractionsLocked=true;assert(f.repair.interact(node));assert.equal(f.rows.filter(row=>row.name==='repair-activate').length,1);
});
check('late terminal sync runs after map waiting label without moving or replacing the map node',()=>{
 const f=fixture();f.scene.events.emit('postupdate');const node=f.terminal(),geometry=copy({x:node.x,y:node.y,width:node.width,height:node.height});
 const mapWaiting=()=>node.label.setText('map waiting');f.scene.events.on('postupdate',mapWaiting);f.scene.events.emit('postupdate');assert.equal(node.label.text,'map waiting');
 f.scene.events.emit('postupdate');assert(node.label.text.includes('E 激活'));assert(f.scene.dockProduction.repairMechanismImplemented);assert.equal(f.scene.dockProduction.repair,'idle');
 assert(f.repair.interact(node));f.tick(1);f.scene.events.emit('postupdate');assert(node.label.text.includes('施工 dock-long'));assert.equal(node.up.visible,false);assert.equal(node.down.visible,true);assert.equal(node.lamp.tint,0x83ffbf);
 assert.deepEqual({x:node.x,y:node.y,width:node.width,height:node.height},geometry);f.repair.destroy();assert.equal(f.scene.events.listenerCount('postupdate'),1);f.scene.events.emit('postupdate');assert.equal(node.label.text,'map waiting');
});
check('no plate appears before 15 world seconds and finish registers exact one-way geometry atomically',()=>{
 const f=fixture();f.start();f.tick(14999);assert.equal(f.created.length,0);assert.equal(f.data.platforms.length,1);f.tick(1);
 assert.equal(f.created.length,1);const creation=f.created[0],row=f.data.platforms.find(row=>row.dockRepairId==='dock-long'),rect=f.arena.rectBindings.get(row.id);
 assert.deepEqual([creation.x,creation.y,creation.w,creation.h],DOCK_REPAIR_SEGMENTS[0].rect);assert.equal(creation.group,f.scene.platformBodies);assert.deepEqual(creation.options,{kind:'platform',oneWay:true});
 assert.equal(f.arena.bindings.get(row.id),creation.object);assert(f.arena.platformRects.includes(rect));assert(f.arena.allRects.includes(rect));assert.deepEqual(rect,DOCK_REPAIR_SEGMENTS[0].rect);
 assert(f.data.art.some(image=>image.id===row.id&&image.kind==='deck'));assert.equal(f.data.platforms.filter(row=>row.dockRepairId==='dock-long').length,1);
});
check('all six finish one at a time and preserve existing hull, stairs, G and the source data',()=>{
 const f=fixture();f.start();for(let i=0;i<6;i++){f.tick(15000);if(i<5)f.tick(1);}
 assert.equal(f.created.length,6);assert.equal(f.repair.snapshot().completed,6);assert.equal(f.repair.jobs().length,0);
 assert.deepEqual(f.data.solids,f.sourceBefore.solids);assert.deepEqual(f.data.stairs,f.sourceBefore.stairs);assert.deepEqual(f.base,f.sourceBefore.platforms[0]);assert.deepEqual(f.spec,f.sourceBefore.ship.dockGreybox);
 assert.deepEqual(f.rows.filter(row=>row.name==='repair-segment-done').map(row=>row.segmentId),DOCK_REPAIR_SEGMENTS.map(row=>row.id));
});
check('Dock pending prevents bridge from starting until all six have completed',()=>{
 const f=fixture(),bridge=[{id:'cut-bridge',region:'bridge',bounds:[1000,0,100,100],destroyed:true,nativeGap:false,durationMs:20000}],done=[];
 f.squad.registerProvider('bridge',{jobs:()=>bridge,apply:job=>{done.push(job.id);bridge.length=0;return true;}});f.start();
 for(let i=0;i<6;i++){assert.equal(f.squad.current.job.region,'dock');assert.equal(done.length,0);f.tick(15000);f.tick(1);}
 assert.equal(f.squad.current.job.region,'bridge');assert.equal(done.length,0);f.tick(20000);assert.deepEqual(done,['cut-bridge']);
});
check('completed collision occupancy pauses progress and never pushes or seals actors into a new plate',()=>{
 const f=fixture();f.start();f.tick(5000);const before=f.squad.current.elapsedMs;f.scene.player=actor(15800,5900);const actorBefore=copy(f.scene.player);
 assert(f.repair.occupied(f.repair.jobs()[0]));f.tick(30000);assert.equal(f.squad.current.elapsedMs,before);assert.equal(f.created.length,0);assert.deepEqual(f.scene.player,actorBefore);
 f.scene.player=actor(16900,6272);f.tick(10000);assert.equal(f.created.length,1);
});
check('standing exactly on final top does not count as buried, while Boss overlaps prevent completion',()=>{
 const f=fixture(),job=f.repair.jobs()[0];f.scene.player=actor(15800,5880);assert(!f.repair.occupied(job));
 f.scene.boss=actor(15800,5910,325,325);assert(f.repair.occupied(job));assert(!f.repair.restore(job));assert.equal(f.created.length,0);f.scene.boss.body.enable=false;assert(!f.repair.occupied(job));
});
check('real attack geometry hitting construction envelope resets the same 15s job',()=>{
 const f=fixture();f.start();f.tick(5000);
 assert(f.squad.bossHit({source:'boss',castId:'rush-1',attackId:'rush',geometry:{type:'line',x1:15000,y1:5800,x2:17000,y2:5800,radius:0}}));
 assert.equal(f.squad.current.elapsedMs,0);assert.equal(f.squad.current.durationMs,15000);f.tick(14999);assert.equal(f.created.length,0);f.tick(1);assert.equal(f.created.length,1);
 const interruption=f.rows.find(row=>row.name==='repair-interrupted');assert.equal(interruption.castId,'rush-1');assert.equal(interruption.attackSource,'boss');assert.equal(interruption.segmentId,'dock-long');
});
check('attack missing actual worksite does not interrupt',()=>{
 const f=fixture();f.start();f.tick(5000);assert(!f.squad.bossHit({geometry:{type:'line',x1:15000,y1:6272,x2:17000,y2:6272,radius:0}}));assert.equal(f.squad.current.elapsedMs,5000);
});
check('rage pauses construction and blocks new T activation without losing work',()=>{
 const f=fixture();f.scene.encounter.energy.routeInteractionsLocked=true;assert(!f.repair.activate());assert(!f.squad.activated);f.scene.encounter.energy.routeInteractionsLocked=false;f.start();f.tick(5000);
 f.scene.encounter.energy.routeInteractionsLocked=true;f.tick(20000);assert.equal(f.squad.current.elapsedMs,5000);assert.equal(f.created.length,0);assert.equal(f.repair.snapshot().state,'paused');
 f.scene.encounter.energy.routeInteractionsLocked=false;f.tick(10000);assert.equal(f.created.length,1);
});
check('shared world pause freezes construction and direct restore cannot bypass pause',()=>{
 const f=fixture();f.start();f.tick(5000);f.clock.worldPaused=true;f.tick(20000);assert.equal(f.squad.current.elapsedMs,5000);assert(!f.repair.restore(f.repair.jobs()[0]));assert.equal(f.created.length,0);
 f.clock.worldPaused=false;f.tick(10000);assert.equal(f.created.length,1);
});
check('untrusted altered, foreign or native job cannot create unauthored geometry',()=>{
 const f=fixture(),job=f.repair.jobs()[0];
 for(const altered of [{...job,id:'foreign'},{...job,region:'bridge'},{...job,nativeGap:true},{...job,necessary:false},{...job,rect:[0,0,100,48]}])assert(!f.repair.restore(altered));
 assert.equal(f.created.length,0);assert.deepEqual(f.data,f.sourceBefore);
});
check('repeated apply cannot duplicate an already completed plate',()=>{
 const f=fixture(),job=f.repair.jobs()[0];assert(f.repair.restore(job));assert(!f.repair.restore(job));assert.equal(f.created.length,1);assert.equal(f.repair.jobs().length,5);
});
check('intact static comparison gains no repair plates or inferred jobs',()=>{
 const f=fixture({state:'intact'});assert.equal(f.repair.jobs().length,0);assert.equal(f.created.length,0);assert.deepEqual(f.data,f.sourceBefore);
});
check('precompleted repaired comparison is recognized without duplicate bodies',()=>{
 const f=fixture();for(const job of f.repair.jobs())assert(f.repair.restore(job));f.repair.destroy();const next=new FullPortDockRepair(f.scene);
 assert.equal(next.jobs().length,0);assert.equal(next.snapshot().completed,6);assert.equal(f.created.length,6);
});
check('physics creation failure or disabled body leaves data arrays unmodified',()=>{
 for(const failed of [()=>null,()=>({body:{enable:false},destroy(){}})]){
  const f=fixture(),job=f.repair.jobs()[0];f.arena.createStaticRect=failed;assert(!f.repair.restore(job));assert.deepEqual(f.data,f.sourceBefore);assert.equal(f.arena.platformRects.length,1);
 }
});
check('renderer refresh keeps existing chunk entries, textures and sprites alive',()=>{
 const f=fixture({paint:true}),evidence=f.paintEvidence;f.start();f.tick(15000);
 assert.equal(f.scene.art.chunks.get('dock-chunk-front'),evidence.entry);assert.equal(evidence.entry.sprite,evidence.sprite);assert(evidence.sprite.active);assert.equal(evidence.texture.refreshes,1);
 assert.deepEqual(evidence.renders.map(row=>row.layer),['front']);assert.equal(f.repair.lastRepairRender.frontChunks,1);assert(f.repair.lastRepairRender.chunkEntriesStable);assert.equal(f.invalidations.length,0);
});
check('completion emits one terrain revision and keeps the real 15s duration in both core events',()=>{
 const f=fixture();f.start();f.tick(15000);
 assert.deepEqual(f.rows.map(row=>row.name),['repair-activate','repair-segment-start','repair-segment-done','terrain-changed']);assert.equal(f.scene.terrainRevision,1);
 const start=f.rows[1],done=f.rows[2],terrain=f.rows[3];assert.equal(start.durationMs,15000);assert.equal(done.durationMs,15000);assert.equal(terrain.reason,'repair');assert.equal(terrain.region,'dock');assert.equal(terrain.segmentId,'dock-long');
 assert(f.rows.every(row=>row.source==='core'&&Number.isFinite(row.worldMs)));
});
check('UI snapshot and returned jobs cannot mutate authored or current collision coordinates',()=>{
 const f=fixture();f.start();const snap=f.repair.snapshot(),jobs=f.repair.jobs();snap.pending[0].rect[0]=0;snap.current.job.rect[0]=0;jobs[0].rect[0]=0;
 assert.equal(f.repair.jobs()[0].rect[0],15740);assert.equal(f.squad.current.job.rect[0],15740);assert.deepEqual(f.spec,f.sourceBefore.ship.dockGreybox);
});
check('provider cleanup is idempotent and never removes a later owner or completed terrain',()=>{
 const f=fixture(),job=f.repair.jobs()[0];assert(f.repair.restore(job));const replacement={jobs:()=>[],apply:()=>true};f.squad.registerProvider('dock',replacement);
 f.repair.destroy();f.repair.destroy();assert.equal(f.squad.providers.get('dock'),replacement);assert.equal(f.created[0].object.body.enable,true);assert.equal(f.data.platforms.length,2);assert(!f.repair.activate());
});
check('shutdown removes provider and own listeners without generating new terrain',()=>{
 const f=fixture();f.start();f.scene.events.emit('shutdown');assert(f.repair.destroyed);assert.equal(f.squad.providers.size,0);assert.equal(f.scene.events.listenerCount('shutdown'),0);assert.equal(f.created.length,0);
});

console.log(`PASS ${passed} formal dock repair checks`);
