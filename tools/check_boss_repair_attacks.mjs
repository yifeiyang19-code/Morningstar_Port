import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortRush from '../src/Systems/full-port/FullPortRush.js';
import FullPortArsenal from '../src/Systems/full-port/FullPortArsenal.js';
import FullPortAnchorSweep,{ANCHOR_TUNING,anchorArcHits} from '../src/Systems/full-port/FullPortAnchorSweep.js';
import FullPortMagnetic from '../src/Systems/full-port/FullPortMagnetic.js';
import FullPortSkills from '../src/Systems/full-port/FullPortSkills.js';
import FullPortSupport from '../src/Systems/full-port/FullPortSupport.js';
import FullPortPrediction from '../src/Systems/full-port/FullPortPrediction.js';
import FullPortShaftJet from '../src/Systems/full-port/FullPortShaftJet.js';
import FullPortOverpressure from '../src/Systems/full-port/FullPortOverpressure.js';
import FullPortAirspace from '../src/Systems/full-port/FullPortAirspace.js';
import PortMechanisms from '../src/Systems/PortMechanisms.js';
import {repairBoxSweep} from '../src/Systems/full-port/RepairAttackGeometry.js';
import {repairIntersectsGeometry,repairGeometryVisible} from '../src/Systems/full-port/FullPortRepairSquad.js';

let passed=0;
function check(name,fn){try{fn();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}}
function display(key='test'){let p;return p=new Proxy({active:true,texture:{key},destroy(){this.active=false;}},{get(o,k){return k in o?o[k]:(...args)=>{if(k==='setPosition'){o.x=args[0];o.y=args[1];}return p;};}});}
function body(x,y,w=34,h=70){return {x,y,width:w,height:h,center:{x:x+w/2,y:y+h/2},velocity:{x:0,y:0},get left(){return this.x;},get top(){return this.y;},get right(){return this.x+this.width;},get bottom(){return this.y+this.height;},setVelocity(){},setVelocityX(){},setVelocityY(){},updateFromGameObject(){this.x=this.actor.x;this.y=this.actor.y;this.center={x:this.x+this.width/2,y:this.y+this.height/2};}};}
function fixture(){
 const notices=[],valveNotices=[],s={clocks:{worldDelta:16},events:new EventEmitter(),inspection:false,repairSquad:{bossHit(row){notices.push(row);}},westValves:{bossHit(row){valveNotices.push(row);},bossGroups:()=>[{id:'steam',vents:[]}]},arena:{solidRects:[],allRects:[],sync(){this.allRects=[...this.solidRects];}},layout:{stairs:[],lifts:[]},crateSprites:[],cameras:{main:{width:1920,height:1080,zoom:.48}},
  player:{body:body(10000,7000),texture:{key:'player'},frame:{name:0}},playerController:{blinkAbility:{isBlinking:false},directionalDash:{isDashing:false}},
  bossTraversal:{fx:display(),cue:display(),hasGroundSupport:()=>false,planner:{clearAt:()=>true}},facilities:{lifts:[],beams:[],turrets:[],damageTerrain(){}},
  add:{graphics:display,text:display,sprite:(x,y,key)=>display(key).setPosition(x,y),image:display},anims:{exists:()=>true},tweens:{add(){}},scavengerPresentation:{}};
 s.boss=Object.assign(display(),{x:1000,y:800,body:body(1000,800,100,200)});s.boss.body.actor=s.boss;
 const e={clock:20000,stunUntil:0,parryStart:-Infinity,parryUntil:0,nextAttack:0,canBossAttack:()=>true,log(){},say(){},sound(){},hurt(){return 0;},damage:{clearCast(){}},parrySuccess(){},statuses:{applyBurn(){},applySlow(){}}};
 const owner={scene:s,e,action:null,fx:display(),label:display(),clearLine:()=>true,arsenal:{sprite:display}};
 return {s,e,owner,notices,valveNotices};
}
const intersects=(g,bounds)=>repairIntersectsGeometry({bounds},g);
const only=q=>{assert.equal(q.notices.length,1);assert.deepEqual(q.valveNotices,q.notices,'same actual attack dispatches to both systems');assert.equal(q.notices[0].source,'boss');assert(q.notices[0].castId);assert(q.notices[0].attackId);return q.notices[0].geometry;};
function crate(q,x=1300,y=600){const b={id:'cargo',x,y,w:80,h:80,hp:3,loose:true,values:[x,y,80,80],sprite:display(),obj:display()};b.obj.body={enable:true,updateFromGameObject(){}};q.s.crateSprites.push(b);return b;}

check('exact diagonal sweep rejects empty AABB corners and preserves both endpoints',()=>{
 const g=repairBoxSweep([0,0,10,10],100,100);assert.equal(g.type,'polygon');assert(intersects(g,[49,49,2,2]));assert(intersects(g,[0,0,2,2]));assert(intersects(g,[109,109,1,1]));assert(!intersects(g,[0,100,2,2]));
 assert.deepEqual(repairBoxSweep([10,20,30,40],-100,0),{type:'rect',rect:[-90,20,130,40]});
});
check('rush notifies missed-player sweep, clips at wall and suppresses delta0',()=>{
 const q=fixture(),r=new FullPortRush(q.owner);q.owner.action={kind:'scare',castId:'rush',segment:1,count:3,stage:'rush',dx:1,dy:0,travel:0,trailAt:q.e.clock};q.s.arena.solidRects=[[1120,700,2,400]];
 r.dash(q.owner.action,0);assert.equal(q.notices.length,0);r.dash(q.owner.action,50);const g=only(q);assert(intersects(g,[1100,900,5,5]));assert(!intersects(g,[1121,900,5,5]));assert.equal(q.owner.action.stage,'turn');
});
check('missile notifications end at actual blocking wall without player contact',()=>{
 const q=fixture(),r=Object.assign(Object.create(FullPortArsenal.prototype),{s:q.s,e:q.e,objects:[],finish(){},fx:display()});q.s.arena.solidRects=[[140,-20,1,40]];
 let terrainCast;q.s.facilities.damageTerrain=(x,y,radius,castId)=>{terrainCast=castId;};
 const a={castId:'missile',kind:'missiles',viewStopped:true,angle:0,fired:1,missiles:[{index:1,x:100,y:0,angle:0,travel:0,sprite:display(),locked:true}]};r.action=a;r.updateMissiles(a,2000,.1);assert(q.notices.length>0);assert(q.notices.every(n=>n.geometry.x2<=140));assert(q.notices.every(n=>n.geometry.occlusion.rows==='solid'));assert(!q.notices.some(n=>intersects(n.geometry,[150,-2,2,4])));assert.equal(terrainCast,a.castId,'terrain impact retains the same valve deduplication source');
});
check('phantom warning and harmless tail are silent; active stroke pierces terrain',()=>{
 const q=fixture(),r=Object.assign(Object.create(FullPortArsenal.prototype),{s:q.s,e:q.e,objects:[],sprite:display,finish(){}});
 const a=r.action={kind:'slaughter',castId:'phantom',strikeCount:1,slashDir:1,strikes:[]};r.updateSlaughter(a,0);assert.equal(q.notices.length,0);
 q.e.clock+=1600;r.updateSlaughter(a,1600);const first=only(q);assert.equal(first.type,'rect');assert(!first.occlusion);
 q.e.clock+=5000;r.updateSlaughter(a,6600);const before=q.notices.length;q.e.clock+=100;r.updateSlaughter(a,6700);assert.equal(q.notices.length,before);
});
check('anchor notification matches exact rotated semicircle and excludes paused/endpoint phases',()=>{
 const q=fixture(),r=new FullPortAnchorSweep(q.owner);r.inRegion=()=>true;const a=r.action={id:'anchor',stage:'active',x:1000,y:1000,direction:-1,aimAngle:Math.PI/4,at:q.e.clock,firedAt:q.e.clock,directHit:true,endX:0,endY:0};
 r.update();const g=only(q);assert.equal(g.radius,1428);for(let x=-500;x<=2500;x+=100)for(let y=-500;y<=2500;y+=100){const rect=[x,y,25,40];assert.equal(intersects(g,rect),anchorArcHits(a,rect));}
 q.s.clocks.worldDelta=0;q.e.clock++;r.update();assert.equal(q.notices.length,1);q.s.clocks.worldDelta=16;q.e.clock+=ANCHOR_TUNING.active;r.update();assert.equal(q.notices.length,1);
});
check('anchor cargo emits only colliding flights and never visual-only or harmless drops',()=>{
 for(const harmless of [false,true]){const q=fixture(),r=new FullPortAnchorSweep(q.owner),b=crate(q);r.flights=[{id:'anchor-cargo',b,vx:850,vy:0,harmless,visualOnly:harmless,direction:1}];r.tick(0);assert.equal(q.notices.length,0);r.tick(10);assert.equal(q.notices.length>0,!harmless);}
});
check('magnetic shot/home sweeps are hostile; reflected and falling crates are excluded',()=>{
 for(const phase of ['shot','home','reflect','drop']){const q=fixture(),r=new FullPortMagnetic(q.owner),b=crate(q);r.flights=[{id:'magnetic',b,phase,vx:700,vy:0,travel:0,playerHit:true}];r.fall=()=>{};r.tick(0);assert.equal(q.notices.length,0);r.tick(10);assert.equal(q.notices.length>0,['shot','home'].includes(phase));if(q.notices.length)assert(!q.notices[0].geometry.occlusion);}
});
check('piercing only notifies real fired beam, not warning or visual recovery',()=>{
 const q=fixture(),r=new FullPortSkills(q.owner);r.action={kind:'piercing',id:'piercing',stage:'warning',lockAt:q.e.clock,shots:0,ray:{x:0,y:0,dx:1,dy:0,range:4400}};
 r.update();assert.equal(q.notices.length,0);q.e.clock+=900;r.update();const g=only(q);assert.equal(g.x2,4400);assert.equal(g.radius,24);assert(!g.occlusion);q.e.clock+=100;r.tick();assert.equal(q.notices.length,1);
});
check('scavenger reports actual impact even when player misses, then only reached contour',()=>{
 const q=fixture(),r=new FullPortSkills(q.owner),floor=[0,1000,2000,100];q.s.arena.allRects=[floor];
 r.action={kind:'scavenger',id:'scavenger',stage:'falling',releasedAt:q.e.clock-450,x:500,y:1000,fallTop:350,width:900,externalVfx:true};r.update();assert.deepEqual(only(q).rect,[350,910,300,102]);
 q.e.clock+=100;r.tick();const lines=q.notices.filter(n=>n.geometry.type==='line');assert.equal(lines.length,2);assert(lines.every(n=>Math.abs(n.geometry.x2-n.geometry.x1)<=150.000001));
 const count=q.notices.length;q.s.clocks.worldDelta=0;q.e.clock++;r.tick();assert.equal(q.notices.length,count);
});
check('support bomb actual blast retains cover occlusion; visual tail is silent',()=>{
 const q=fixture(),r=new FullPortSupport(q.owner);r.explode({id:'bomb',index:0,x:100,y:100});const g=only(q);assert.equal(g.type,'circle');assert.deepEqual(g.occlusion,{origin:[100,97],rows:'all'});r.tick(16);assert.equal(q.notices.length,1);
});
check('suppression bullet clips at wall and zero delta does not notify',()=>{
 const q=fixture(),r=new FullPortSupport(q.owner);q.s.arena.allRects=[[50,-50,1,100]];r.bullets=[{id:'bullet',index:0,x:0,y:0,dx:1,dy:0,travel:0,sprite:display()}];r.tick(0);assert.equal(q.notices.length,0);r.tick(50);const g=only(q);assert(g.x2<=50);assert.equal(g.occlusion.rows,'all');assert(!intersects(g,[60,-1,1,2]));
});
check('prediction affects permitted ghost only, not flight line or failed accuracy',()=>{
 for(const canHit of [false,true]){const q=fixture(),r=new FullPortPrediction(q.owner);r.projectile={id:'prediction',x:0,y:0,dx:1,dy:0,remaining:100,canHit,target:{x:100,y:0},sprite:display(),ghost:display()};r.tick(50);assert.equal(q.notices.length,0);r.tick(50);assert.equal(q.notices.length,canHit?1:0);if(canHit){assert.deepEqual(only(q).rect,[79,-39,42,78]);assert(!intersects(q.notices[0].geometry,[30,-1,2,2]));}}
});
check('prediction at caster position still reports the real endpoint footprint',()=>{
 const q=fixture(),r=new FullPortPrediction(q.owner);r.projectile={id:'zero-range-prediction',x:0,y:0,dx:0,dy:0,remaining:0,canHit:true,target:{x:0,y:0},sprite:display(),ghost:display()};r.tick(16);assert.deepEqual(only(q).rect,[-21,-39,42,78]);
});
check('shaft uses arrived front, ignores solid floors, excludes fade and pause',()=>{
 const q=fixture(),r=new FullPortShaftJet(q.owner);r.inRegion=()=>true;r.penetratingBusy=()=>false;const column={id:'column',x:500,width:180,bottomY:1000,topY:0,stage:'rise',topAt:q.e.clock+90};r.action={id:'shaft',stage:'active',at:q.e.clock,releasedAt:q.e.clock,columns:[column],lifts:new Set()};q.s.arena.allRects=[[0,500,1000,100]];
 r.update();assert.equal(q.notices.length,0);q.e.clock+=30;r.update();const g=only(q);assert.equal(g.rect[1],column.frontY);assert(!g.occlusion);assert(!intersects(g,[450,0,10,10]));assert(intersects(g,[450,900,10,10]));
 q.s.clocks.worldDelta=0;q.e.clock++;r.update();assert.equal(q.notices.length,1);q.s.clocks.worldDelta=16;q.e.clock=column.topAt+1200;r.update();assert.equal(column.stage,'fade');assert.equal(q.notices.length,1);
});
check('overpressure reports reached active cells only; future and departed steam never reset',()=>{
 const q=fixture(),r=new FullPortOverpressure(q.owner);r.inRegion=()=>true;r.flow=()=>{};r.draw=()=>{};
 r.cast={id:'steam',groupId:'steam',nextDamage:Infinity,nozzles:[{index:0,stage:'active',stopAt:q.e.clock+1000,cells:[{x:1,y:2,w:24,h:24,arrival:q.e.clock-1,distance:0},{x:100,y:2,w:24,h:24,arrival:q.e.clock+100,distance:24}]}]};r.tick();assert.deepEqual(only(q).rect,[1,2,24,24]);q.s.clocks.worldDelta=0;q.e.clock++;r.tick();assert.equal(q.notices.length,1);q.s.clocks.worldDelta=16;q.e.clock+=1100;r.tick();assert.equal(q.notices.length,1);
});
check('airspace trigger/warning is silent; actual fixed explosion retains cover metadata',()=>{
 const q=fixture(),r=new FullPortAirspace(q.owner);r.inRegion=()=>true;r.mines=[{id:'mine',index:0,x:100,y:100,stage:'triggered',explodeAt:q.e.clock+10,sprite:display(),label:display()}];r.tick();assert.equal(q.notices.length,0);q.e.clock+=10;r.tick();const g=only(q);assert.equal(g.radius,170);assert.deepEqual(g.occlusion,{origin:[100,100],rows:'all'});r.tick();assert.equal(q.notices.length,1);
});
check('Boss turrets notify piercing laser and wall-clipped shells; player ownership is silent',()=>{
 for(const owner of ['boss','player'])for(const laser of [false,true]){const q=fixture(),r=Object.assign(Object.create(PortMechanisms.prototype),{s:q.s,e:q.e,turrets:[],shots:[],beams:[]});q.s.arena.allRects=[[50,-50,1,100]];r.fire({id:'T',locked:{id:'T',origin:[0,0],unit:[1,0],laser}},{owner,laser,index:1});if(!laser)r.updateTurrets(.05);assert.equal(q.notices.length,owner==='boss'?1:0);if(owner==='boss'){const g=only(q);assert.equal(g.x2,laser?2600:50);assert.equal(!!g.occlusion,!laser);}}
});
check('LOS metadata prevents construction resets behind cover, piercing remains valid',()=>{
 const q=fixture();q.s.arena.allRects=q.s.arena.solidRects=[[50,-50,1,100]];const job={bounds:[80,-5,10,10]},g={type:'circle',x:0,y:0,radius:120,occlusion:{origin:[0,0],rows:'all'}};
 assert(intersects(g,job.bounds));assert.equal(repairGeometryVisible(job,g,q.s),false);delete g.occlusion;assert.equal(repairGeometryVisible(job,g,q.s),true);
});
check('optional repair bridge leaves standalone gameplay fixtures compatible',()=>{
 const q=fixture();delete q.s.repairSquad;const r=new FullPortSupport(q.owner);assert.doesNotThrow(()=>r.explode({id:'standalone',index:0,x:100,y:100}));
});
console.log(`PASS Boss repair attack notifications: ${passed} checks`);
