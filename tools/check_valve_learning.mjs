import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortWestValves from '../src/Systems/full-port/FullPortWestValves.js';
import FullPortLearning,{LEARNING_TUNING} from '../src/Systems/full-port/FullPortLearning.js';
import FullPortPursuit from '../src/Systems/full-port/FullPortPursuit.js';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import {FireControlStudy} from '../src/Systems/port-mechanisms/FireControl.js';

let checks=0;
const check=(name,run)=>{try{run();checks++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function display(){
 const o={text:'',animation:null};for(const name of ['setDepth','setOrigin','setPosition','setVisible','setAlpha','setFlipX','setScale','setTintFill','setBlendMode','setFrame'])o[name]=()=>o;
 o.setText=text=>{o.text=text;return o;};o.play=animation=>{o.animation=animation;return o;};o.clear=()=>o;o.destroy=()=>{};return o;
}
function fixture(){
 const logs=[];let visible=true;
 const body={x:950,y:600,width:100,height:400,center:{x:1000,y:800},bottom:1000,top:600,velocity:{x:0,y:0},setVelocity(x,y){this.velocity={x,y};}};
 const boss=Object.assign(display(),{body,x:1000,y:800,active:true});boss.setVelocity=(x,y)=>{body.setVelocity(x,y);return boss;};
 const s={events:new EventEmitter(),inspection:false,clocks:{worldNow:0,worldDelta:1,worldPaused:false},time:{now:0},add:{graphics:display,text:display,sprite:display},boss,
  player:{x:1500,body:{x:1483,y:930,width:34,height:70,center:{x:1500,y:965},bottom:1000}},arena:{allRects:[[0,1000,4000,30]],solidRects:[],unlockReturn(){}},playerController:{},crateSprites:[]};
 const e={scene:s,clock:0,result:null,energy:{phase:'primary',routeInteractionsLocked:false},nextAttack:0,stunUntil:0,action:null,demolition:null,log:(kind,data)=>logs.push({kind,...data}),say(){},environmentHit:()=>true,canBossAttack:()=>visible};s.encounter=e;
 const valves=[0,1,2].map(i=>({id:`branch-${i}`,type:'branch',x:1000+i*1200,y:760,width:40,height:80,groupId:`group-${i}`}));valves.push({id:'main',type:'main',x:3800,y:760,width:40,height:80});
 const groups=[0,1,2].map(i=>({id:`group-${i}`,vents:[0,1,2].map(j=>({x:i*1200+j*100,y:2000,width:80,height:100}))}));
 const core=s.westValves=new FullPortWestValves(s,{valves,groups,temporary:true});
 const learning=e.learning=new FullPortLearning(e);const pursuit=s.bossTraversal=new FullPortPursuit(s);
 const f=Object.assign(Object.create(FullPortFacilities.prototype),{s,e,nextHijack:18000,defenseRegion:[0,0,4000,2000],turrets:[],playerTurret:{boostLeases(){},startAutomatic:()=>false}});s.facilities=f;
 const time=ms=>{e.clock=ms;s.clocks.worldNow=ms;s.clocks.worldDelta=1;};
 const hit=(castId='hit',id='branch-0')=>{const v=core.valves.get(id);return core.bossHit({source:'boss',castId,attackId:'impact',geometry:{type:'rect',rect:[v.x,v.y,v.width,v.height]}});};
 const learnHits=(count=3)=>{for(let n=0;n<count;n++)hit(`real-${n}`);learning.recordValveEvents();};
 const main=()=>{const v=core.valves.get('main');for(let n=0;n<3;n++)core.dashHit({dashId:`main-${n}`,geometry:{type:'rect',rect:[v.x,v.y,v.width,v.height]}});};
 return {s,e,core,learning,pursuit,f,logs,time,hit,learnHits,main,visible:value=>visible=value};
}
function pressureFixture(f){
 let selected=0;
 const p=Object.assign(Object.create(FullPortPressure.prototype),{e:f.e,scene:f.s,rotation:0,action:null,nextScare:Infinity,nextGravity:Infinity,meleeSafeUntil:0});
 const module=()=>({readyAt:0,action:null,choose:()=>false,start:()=>false,update:()=>false,occupied:()=>false,hasDangerousFlights:()=>false});
 for(const name of ['magnetic','shaftJet','anchorSweep','airspace','fracture','overpressure','prediction','barrier'])p[name]=module();
 p.prediction.projectile=null;p.barrier.barrier=null;p.skills={ready:{scavenger:Infinity},fields:[],action:null,choose:()=>false};p.support={ready:{drones:Infinity,suppression:Infinity},action:null,bombs:[],bullets:[],choose:()=>false};
 p.arsenal={ready:{slaughter:Infinity,missiles:Infinity},action:null};p.rush={};p.magnetic.choose=()=>true;p.magnetic.start=()=>{selected++;return true;};p.magnetic.update=()=>true;p.clearLine=()=>true;f.e.pressure=p;
 return {p,selected:()=>selected};
}

check('real learning consumes only actual valve impacts, once per cast, not warnings or Dash',()=>{
 const f=fixture();f.s.events.emit('rush-warning',{castId:'warning',x:1020,y:800});f.learning.recordValveEvents();assert.deepEqual(f.learning.memory.snapshot(),{});
 f.core.dashHit({dashId:'dash',geometry:{type:'rect',rect:[1000,760,40,80]}});f.learning.recordValveEvents();assert.deepEqual(f.learning.memory.snapshot(),{});
 assert.equal(f.hit('actual'),1);assert.equal(f.hit('actual'),0);f.learning.recordValveEvents();const snapshot=f.learning.memory.snapshot();assert.deepEqual(Object.keys(snapshot).sort(),['valve:boss-hit','valve:boss-hit:branch-0']);assert.equal(snapshot['valve:boss-hit'].count,1);assert.equal(snapshot['valve:boss-hit:branch-0'].count,1);
 const evidence=f.logs.filter(row=>row.kind==='learning-evidence');assert.equal(evidence.length,2);assert(evidence.every(row=>row.castId==='actual'&&row.attackId==='impact'));f.learning.recordValveEvents();assert.equal(f.logs.filter(row=>row.kind==='learning-evidence').length,2);
});
check('actual P6 memory decays by half in 60 world seconds, retaining counts',()=>{
 const f=fixture();f.learnHits();assert.equal(f.learning.memory.score('valve:boss-hit:branch-0'),3);f.time(60000);f.learning.advance();close(f.learning.memory.score('valve:boss-hit:branch-0'),1.5);assert.equal(f.learning.memory.snapshot()['valve:boss-hit:branch-0'].count,3);
 f.time(120000);f.learning.advance();close(f.learning.memory.score('valve:boss-hit:branch-0'),.75);
});
check('avoidance is local to actually hit valves and stays zero at untouched or distant points',()=>{
 const f=fixture();f.learnHits();close(f.learning.valveAvoidanceAt({x:1020,y:800}),LEARNING_TUNING.valvePositionPenalty);assert.equal(f.learning.valveAvoidanceAt({x:2220,y:800}),0);assert.equal(f.learning.valveAvoidanceAt({x:4000,y:4000}),0);
 f.time(60000);close(f.learning.valveAvoidanceAt({x:1020,y:800}),LEARNING_TUNING.valvePositionPenalty*.5);
});
check('real Pursuit attackPosition moves away from learned valve while keeping a valid standing site',()=>{
 const f=fixture(),before=f.pursuit.attackPosition();assert(before);assert.equal(before.x,1020);assert(f.pursuit.standingAt(before));f.learnHits();const after=f.pursuit.attackPosition();assert(after);assert(f.pursuit.standingAt(after));assert(f.pursuit.nearPlayer(after));assert(Math.hypot(after.x-1020,after.y-800)>Math.hypot(before.x-1020,before.y-800));assert.equal(after.x,1980);
 // If every other surface is unavailable, the learned site remains a legal fallback.
 f.s.arena.allRects=[[950,1000,150,30]];const only=f.pursuit.attackPosition();assert(only);assert(f.pursuit.standingAt(only));
});
check('real Pressure delays 800ms near strong valve evidence, with >=8s spacing and later attacks',()=>{
 const f=fixture();f.learnHits();const {p,selected}=pressureFixture(f);assert.equal(p.updateAction(16),false);assert.equal(f.e.nextAttack,800);assert.equal(selected(),0);
 f.time(799);assert.equal(p.updateAction(16),false);assert.equal(selected(),0);f.time(800);assert.equal(p.updateAction(16),true);assert.equal(selected(),1);
 f.time(8000);assert.equal(p.updateAction(16),true);assert.equal(selected(),2);f.time(8001);assert.equal(p.updateAction(16),false);assert.equal(f.e.nextAttack,8801);f.time(8801);assert.equal(p.updateAction(16),true);assert.equal(selected(),3);
 assert.equal(f.logs.filter(row=>row.kind==='learning-valve-avoidance').length,2);
});
check('main open accelerates legal Facilities hijack timing without bypassing visibility or active attacks',()=>{
 const f=fixture();const t={id:'target',x:1500,roof:1000,model:new FireControlStudy()};f.f.turrets=[t];f.e.pressure={action:null,arsenal:{action:null}};f.main();assert(f.core.state('main').open);
 f.visible(false);assert.equal(f.f.updateBoss(),false);assert.equal(f.f.nextHijack,1000);assert.equal(t.model.state,'off');f.time(1000);assert.equal(f.f.updateBoss(),false);assert.equal(t.model.state,'off');
 f.visible(true);f.e.pressure.action={kind:'busy'};assert.equal(f.f.updateBoss(),false);assert.equal(t.model.state,'off');f.e.pressure.action=null;assert.equal(f.f.updateBoss(),true);assert.equal(t.model.state,'linking');assert.equal(f.f.nextHijack,10000);
 f.visible(false);assert.equal(f.f.updateBoss(),false);assert.equal(t.model.owner,null);assert.notEqual(t.model.state,'linking');
});
check('main automatic aim ray enters real Pursuit evasion only across a clear full-body segment',()=>{
 const f=fixture();f.main();f.f.turrets=[{automatic:true,automaticRay:{hitBoss:true,unit:[1,0]}}];let segments=0;const clear=f.pursuit.planner.clearSegment;f.pursuit.planner.clearSegment=(a,b)=>{segments++;return clear(a,b);};
 f.pursuit.update(16);assert.equal(segments,1);assert.equal(f.pursuit.cue.text,'规避火线');assert.equal(f.s.boss.body.velocity.y,-420);assert.equal(f.s.boss.body.velocity.x,0);
 f.s.arena.solidRects=[[950,450,100,120],[950,1040,100,100]];f.pursuit.update(16);assert.equal(segments,3);assert.equal(f.pursuit.cue.text,'追踪');assert.notEqual(f.s.boss.body.velocity.x,0);
});
check('main closes automatic-ray preference; unrelated unchanged valve supplies no avoidance delay',()=>{
 const f=fixture();f.main();f.f.turrets=[{automatic:true,automaticRay:{hitBoss:true,unit:[1,0]}}];f.pursuit.update(16);assert.equal(f.pursuit.cue.text,'规避火线');f.time(40000);f.core.update();assert(!f.core.state('main').open);f.pursuit.update(16);assert.equal(f.pursuit.cue.text,'追踪');const {p,selected}=pressureFixture(f);assert.equal(p.updateAction(16),true);assert.equal(selected(),1);assert.equal(f.logs.filter(row=>row.kind==='learning-valve-avoidance').length,0);
});
console.log(`PASS valve learning integration (${checks} checks)`);
