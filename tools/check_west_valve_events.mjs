import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import Valve,{WEST_VALVE_TUNING as VT} from '../src/Systems/full-port/FullPortWestValves.js';
import {westValveData} from '../src/Systems/full-port/WestValveData.js';
import Steam,{OVERPRESSURE_TUNING as T} from '../src/Systems/full-port/FullPortOverpressure.js';
import Damage from '../src/Systems/full-port/FullPortDamage.js';
import Time from '../src/Systems/full-port/FullPortTime.js';
// Fixed rules data from map-art9171d9; no peer worktree or mutable map required.
// This proves coordinate translation/lifecycle, not formal terrain or traversal.
const formal={valves:[
 {id:'V1',kind:'branch',x:7350,feet:7808,w:140,h:140,groupId:'N1'},
 {id:'V2',kind:'branch',x:6800,feet:7808,w:140,h:140,groupId:'N2'},
 {id:'V3',kind:'branch',x:8050,feet:7040,w:140,h:140,groupId:'N3'},
 {id:'V4',kind:'main',x:10320,feet:7040,w:140,h:140}],
 ventGroups:[['N1',8200,7808],['N2',4600,7808],['N3',8500,7040]].map(([id,x,feet],i)=>({id,valveId:'V'+(i+1),vents:[0,1,2].map(n=>({id:id+'-'+(n+1),x:x+n*300-56,y:feet-32,w:112,h:32,feet}))}))};
const rows=[];
function check(name,fn){try{fn();rows.push({name,status:'PASS'});console.log('PASS '+name);}catch(error){rows.push({name,status:'FAIL',message:error.message});throw error;}}
function display(){let p;return p=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(o,k){return k in o?o[k]:(...args)=>{o[k+'Args']=args;return p;};}});}
const body=(x=5000,y=7808)=>({x:x-17,y:y-70,width:34,height:70,bottom:y,center:{x,y:y-35}});
function valveFixture(){
 const events=[],s={events:new EventEmitter(),time:{now:0},boss:{body:{x:1000,y:100,width:20,height:20}},arena:{allRects:[],solidRects:[],unlockReturn(){}},encounter:{clock:0,energy:{routeInteractionsLocked:false},log(){},environmentHit(){return true;}}};
 const clock=new Time(s,{install:false});clock.worldDelta=1;
 const groups=[0,1,2].map(i=>({id:'g'+i,vents:[0,1,2].map(j=>({id:`g${i}-${j}`,x:100+i*100+j*20,y:100,width:20,height:20,direction:1}))}));
 const valves=groups.map((g,i)=>({id:'v'+i,type:'branch',x:i*100,y:0,width:20,height:20,groupId:g.id}));
 const core=new Valve(s,{valves,groups,temporary:true});s.westValves=core;
 for(const name of ['valve-closing','valve-close','valve-open'])s.events.on(name,data=>events.push({name,...data}));
 let serial=0;const open=()=>{for(let i=0;i<3;i++)core.dashHit({dashId:'d'+(++serial),geometry:{type:'rect',rect:[0,0,20,20]}});};
 const tick=ms=>{clock.worldDelta=ms;clock.worldNow+=ms;core.update();};
 const real=ms=>{for(let left=ms;left>0;left-=20){clock.advance(0,Math.min(left,20));core.update();}};
 return {s,clock,core,events,open,tick,real};
}
function steamFixture(Class=Steam){
 const events=[],floor=[2900,7808,5000,64],groups=[{id:'N',vents:[4560,4800,5040].map((x,i)=>({id:'N-'+(i+1),x,y:7760,width:48,height:48,direction:1}))}];
 const s={events:new EventEmitter(),clocks:{worldNow:20000,worldDelta:50},player:{body:body()},boss:display(),bossTraversal:{fx:display()},playerController:{blinkAbility:{isBlinking:false}},arena:{allRects:[floor]},layout:{lifts:[]},add:{graphics:display,text:display,sprite:display,image:display},westValves:{temporary:false,bossGroups:()=>groups}};
 const e={clock:20000,nextAttack:0,visible:true,damage:new Damage(),canBossAttack(){return this.visible;},log(){},sound(){},say(){},hurt(source,args){return this.damage.take(args,this.clock);}};
 const owner={e,scene:s,skills:{fields:[]},barrier:{},airspace:{occupied:()=>false}},skill=new Class(owner);
 for(const name of ['vent-warning','vent-erupt','vent-end','vent-burst'])s.events.on(name,data=>events.push({name,...data}));
 const tick=(ms=50)=>{e.clock+=ms;s.clocks.worldNow=e.clock;s.clocks.worldDelta=ms;skill.tick();skill.update();};
 const advance=ms=>{for(let left=ms;left>0;left-=50)tick(Math.min(50,left));};
 return {s,e,skill,groups,events,tick,advance};
}
check('formal centers/feet convert to exact impact rectangles without mutating peer data',()=>{
 const before=JSON.stringify(formal),d=westValveData({underWestValveStation:formal});
 assert.deepEqual(d.valves.map(v=>[v.id,v.type,v.x,v.y,v.width,v.height]),[['V1','branch',7280,7668,140,140],['V2','branch',6730,7668,140,140],['V3','branch',7980,6900,140,140],['V4','main',10250,6900,140,140]]);
 assert.equal(d.temporary,false);assert.equal(d.ruleBoundsTemporary,true);assert.equal(JSON.stringify(formal),before);
});
check('art rectangles remain112x32; friendly bounds stay180x500 and flagged temporary',()=>{
 const d=westValveData({underWestValveStation:formal});assert.equal(d.groups.length,3);
 for(const g of d.groups){assert.equal(g.vents.length,3);for(const v of g.vents){assert.equal(v.artRect.width,112);assert.equal(v.artRect.height,32);assert.equal(v.width,180);assert.equal(v.height,500);assert(v.ruleBoundsTemporary);assert.equal(v.mouthX,v.artRect.x+56);assert.equal(v.mouthY,v.artRect.y);}}
});

check('explicit old westValves provider wins; absent formal data retains old fixtures',()=>{
 const sentinel={temporary:true};assert.equal(westValveData({westValves:sentinel,underWestValveStation:formal}),sentinel);const d=westValveData({});assert(d.temporary);assert.equal(d.valves[0].id,'west-branch-1');assert.equal(d.groups[0].vents[0].mouthY,7760);
});
check('formal malformed coordinates/direction are refused',()=>{
 for(const edit of [d=>d.valves[0].w=0,d=>d.valves[0].feet=NaN,d=>d.ventGroups[0].vents[0].direction=0]){const d=structuredClone(formal);edit(d);assert.throws(()=>westValveData({underWestValveStation:d}),TypeError);}
});

check('closing emits once at35000worldms and leaves valve/player ownership open',()=>{
 const f=valveFixture();f.open();f.tick(34999);assert.equal(f.events.filter(r=>r.name==='valve-closing').length,0);f.tick(1);const row=f.events.find(r=>r.name==='valve-closing');assert.deepEqual(row,{name:'valve-closing',valveId:'v0',remainingMs:5000,worldMs:35000,temporary:true});assert(f.core.state('v0').open);assert(!f.core.bossGroups().some(g=>g.id==='g0'));f.tick(4999);assert.equal(f.events.filter(r=>r.name==='valve-closing').length,1);f.tick(1);assert(!f.core.state('v0').open);assert.equal(f.events.at(-1).name,'valve-close');assert.equal(VT.closingWarningMs,5000);
});
check('sparse update gives actual remaining time; deadline skip does not emit retroactiveclosing',()=>{
 const f=valveFixture();f.open();f.tick(37000);assert.equal(f.events.find(r=>r.name==='valve-closing').remainingMs,3000);const q=valveFixture();q.open();q.tick(50000);assert.equal(q.events.filter(r=>r.name==='valve-closing').length,0);assert(!q.core.state('v0').open);
});
check('closing flag resets on genuine reopening',()=>{
 const f=valveFixture();f.open();f.tick(35000);f.tick(5000);f.open();f.tick(35000);assert.equal(f.events.filter(r=>r.name==='valve-closing').length,2);
});
check('closing uses realTime/5 bulletclock and noevents during worldpause',()=>{
 const f=valveFixture();f.open();f.clock.setBulletTime(true);f.real(174980);assert.equal(f.events.filter(r=>r.name==='valve-closing').length,0);f.real(20);assert.equal(f.events.find(r=>r.name==='valve-closing').worldMs,35000);f.clock.pause('fixture');f.real(10000);assert.equal(f.events.filter(r=>r.name==='valve-closing').length,1);assert.equal(f.core.state('v0').remainingMs,5000);
});
check('three warnings publish fixed nozzleIDs/index/origins and real stagger deadlines',()=>{
 const f=steamFixture();assert(f.skill.start());const rows=f.events.filter(r=>r.name==='vent-warning');assert.equal(rows.length,3);assert.deepEqual(rows.map(r=>[r.ventId,r.index,r.x,r.y,r.warningMs,r.fireAt,r.stopAt]),[['N-1',0,4560,7760,1800,21800,25400],['N-2',1,4800,7760,2400,22400,26000],['N-3',2,5040,7760,3000,23000,26600]]);assert(rows.every(r=>r.castId==='overpressure-1'&&r.groupId==='N'&&r.direction===1&&r.owner==='boss'&&r.worldMs===20000&&r.temporary===false));assert.equal(f.events.filter(r=>r.name==='vent-burst').length,0);
});
check('releaseevents occur once per actual nozzle and legacyburst payload is unchanged',()=>{
 const f=steamFixture();f.skill.start();f.advance(T.warning-50);assert.equal(f.events.filter(r=>r.name==='vent-erupt').length,0);f.tick();assert.equal(f.events.filter(r=>r.name==='vent-erupt').length,1);f.advance(1200);const releases=f.events.filter(r=>r.name==='vent-erupt');assert.deepEqual(releases.map(r=>r.worldMs),[21800,22400,23000]);assert(releases.every(r=>r.durationMs===3600));const burst=f.events.filter(r=>r.name==='vent-burst');assert.equal(burst.length,1);assert.deepEqual(burst[0],{name:'vent-burst',groupId:'N',vents:f.groups[0].vents,owner:'boss'});f.s.clocks.worldDelta=0;f.skill.tick();assert.equal(f.events.filter(r=>r.name==='vent-erupt').length,3);
});
check('warning cancellation ends each nozzle once withoutfalse release',()=>{
 const f=steamFixture();f.skill.start();f.skill.cancel('interrupted');assert.equal(f.events.filter(r=>r.name==='vent-erupt').length,0);const ends=f.events.filter(r=>r.name==='vent-end');assert.equal(ends.length,3);assert(ends.every(r=>r.reason==='interrupted'&&r.worldMs===20000));f.skill.cancel('shutdown');assert.equal(f.events.filter(r=>r.name==='vent-end').length,3);
});
check('ordinarycancel keeps releasedtail duration/occupancy, then reportsoriginalreason',()=>{
 const f=steamFixture();f.skill.start();f.advance(2000);f.skill.cancel('region-left');assert.equal(f.events.filter(r=>r.name==='vent-end').length,2);assert.equal(f.skill.cast.nozzles.length,1);const endAt=f.skill.cast.nozzles[0].stopAt+T.range/T.speed*1000+100;f.advance(endAt-f.e.clock-50);assert(f.skill.cast);assert.equal(f.events.filter(r=>r.name==='vent-end').length,2);f.tick();assert.equal(f.skill.cast,null);const ends=f.events.filter(r=>r.name==='vent-end');assert.equal(ends.length,3);assert.equal(ends.at(-1).reason,'region-left');assert.equal(ends.at(-1).worldMs,endAt);
});
check('valveownershipchange ends activehostilecells immediately and publishesvalve-open',()=>{
 const f=steamFixture();f.skill.start();f.advance(2300);f.groups.length=0;f.tick();assert.equal(f.skill.cast,null);assert.equal(f.events.filter(r=>r.name==='vent-end').length,3);assert(f.events.filter(r=>r.name==='vent-end').every(r=>r.reason==='valve-open'));
});
check('naturalexpiry and shutdown emit oneend per mouth includingrealworldclock',()=>{
 const f=steamFixture();f.skill.start();f.advance(11000);const ends=f.events.filter(r=>r.name==='vent-end');assert.equal(ends.length,3);assert(ends.every(r=>r.reason==='complete'));assert.deepEqual(ends.map(r=>r.worldMs),[25400,26000,26600].map(stopAt=>Math.ceil((stopAt+T.range/T.speed*1000+100)/50)*50));const q=steamFixture();q.skill.start();q.advance(2400);q.skill.cancel('shutdown');assert.equal(q.events.filter(r=>r.name==='vent-end').length,3);assert(q.events.filter(r=>r.name==='vent-end').every(r=>r.reason==='shutdown'));
});

console.log('PASS '+rows.length+' west valve coordinate and public event checks');
