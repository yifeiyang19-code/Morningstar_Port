import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortWestValves,{WEST_VALVE_TUNING} from '../src/Systems/full-port/FullPortWestValves.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const rect=(x=0)=>({type:'rect',rect:[x,0,20,20]});
function fixture(){
 const rows=[],environment=[],turrets=[],ends=[];let stairs=0,envAllowed=true,startId='turret-2';
 const scene={events:new EventEmitter(),time:{now:0},player:{body:{x:0,y:0,width:20,height:20}},boss:{body:{x:0,y:100,width:20,height:20,center:{x:10,y:110}}},arena:{allRects:[],solidRects:[],unlockReturn(){stairs++;}},encounter:{clock:0,energy:{routeInteractionsLocked:false},log(){},environmentHit(source,data){environment.push({source,...data});return envAllowed;},hurt(){throw new Error('Player-owned vents must never hurt player');}},facilities:{startValveTurret(){turrets.push('start');return startId;},endValveBoost(id){ends.push(id);}}};
 const clock=new FullPortTime(scene,{install:false});clock.worldDelta=1;
 const groups=[0,1,2].map(i=>({id:`g${i}`,vents:[0,1,2].map(j=>({id:`vent${i}-${j}`,x:i*100+j*30,y:100,width:20,height:20,direction:j%2?-1:1}))}));
 const valves=[0,1,2].map(i=>({id:`b${i}`,type:'branch',x:i*100,y:0,width:20,height:20,groupId:`g${i}`}));valves.push({id:'main',type:'main',x:300,y:0,width:20,height:20});
 const core=new FullPortWestValves(scene,{valves,groups,temporary:true});scene.westValves=core;
 for(const name of ['valve-turn','valve-open','valve-close','valve-decay','vent-burst','vent-hit-boss','turret-boost-start','turret-boost-end','west-stair-open'])scene.events.on(name,data=>rows.push({name,...data}));
 const tick=ms=>{clock.worldDelta=ms;clock.worldNow+=ms;core.update();};
 const real=ms=>{for(let left=ms;left>0;){const amount=Math.min(left,20);clock.advance(0,amount);core.update();left-=amount;}};
 let serial=0;const dash=(x=0,id=`dash-${++serial}`,geometry=rect(x))=>core.dashHit({dashId:id,geometry});
 const open=(x=0)=>{for(let n=0;n<3;n++)dash(x);};
 return {scene,clock,core,rows,environment,turrets,ends,tick,real,dash,open,stairs:()=>stairs,allowEnvironment:ok=>envAllowed=ok,startId:id=>startId=id};
}
check('recommended tuning is frozen and includes all world-clock values',()=>{
 assert.deepEqual(WEST_VALVE_TUNING,{steps:3,holdMs:20000,decayMs:5000,openMs:40000,closingWarningMs:5000,burstPeriodMs:3000,burstMs:1000,environmentGapMs:6000,fogMs:2000,turretMultiplier:1.5});assert(Object.isFrozen(WEST_VALVE_TUNING));
});
check('Dash turns one step and the same Dash cannot repeat even after time or closing',()=>{
 const f=fixture();assert.equal(f.dash(0,'a'),1);assert.equal(f.dash(0,'a'),0);f.tick(1000);assert.equal(f.dash(0,'a'),0);assert.equal(f.core.state('b0').steps,1);f.open();f.tick(40000);f.dash(0,'a');assert.equal(f.core.state('b0').steps,0);
});
check('Boss actual cast turns once per valve, not once per attack in the cast',()=>{
 const f=fixture(),hit={source:'boss',castId:'rush-1',attackId:'segment-1',geometry:rect()};assert.equal(f.core.bossHit(hit),1);assert.equal(f.core.bossHit({...hit,attackId:'segment-2'}),0);assert.equal(f.core.bossHit({...hit,geometry:rect(100)}),1);
 assert.equal(f.core.bossHit({...hit,source:'player',castId:'bad'}),0);assert.equal(f.core.state('b0').steps,1);assert.equal(f.core.state('b1').steps,1);
});
check('no geometry, no source id, or missed footprint never adds steps',()=>{
 const f=fixture();assert.equal(f.core.dashHit({dashId:'a'}),0);assert.equal(f.core.dashHit({geometry:rect()}),0);assert.equal(f.dash(0,'a',rect(1000)),0);assert.equal(f.core.state('b0').steps,0);
});
check('capsule, polygon and half-circle use real shared intersection',()=>{
 const f=fixture();assert.equal(f.dash(0,'capsule',{type:'line',x1:-20,y1:10,x2:30,y2:10,radius:1}),1);
 assert.equal(f.dash(0,'poly',{type:'polygon',points:[[15,5],[25,5],[25,15],[15,15]]}),1);
 assert.equal(f.dash(0,'back',{type:'circle',x:30,y:10,radius:50,halfPlane:{x:30,y:10,nx:1,ny:0}}),0);
 assert.equal(f.dash(0,'front',{type:'circle',x:30,y:10,radius:50,halfPlane:{x:30,y:10,nx:-1,ny:0}}),1);assert(f.core.state('b0').open);
});
check('occluded Boss hit is rejected, passing geometry without occlusion is accepted',()=>{
 const f=fixture();f.scene.arena.solidRects=[[-10,0,5,20]];const g={type:'rect',rect:[0,0,20,20],occlusion:{origin:[-30,10],rows:'solid'}};
 assert.equal(f.core.bossHit({source:'boss',castId:'blocked',geometry:g}),0);delete g.occlusion;assert.equal(f.core.bossHit({source:'boss',castId:'through',geometry:g}),1);
});
check('3 steps open exactly 40 world seconds; opened valve does not refresh or overfill',()=>{
 const f=fixture();f.open();assert(f.core.status('b0').open);assert.equal(f.core.state('b0').steps,3);f.tick(39999);f.dash();assert.equal(f.core.state('b0').remainingMs,1);f.tick(1);assert.equal(f.core.state('b0').open,false);assert.equal(f.core.state('b0').steps,0);f.open();assert(f.core.state('b0').open);
});
check('partial steps hold 20 seconds then decay each 5 seconds, latest impulse restarts hold',()=>{
 const f=fixture();f.dash();f.dash();f.tick(20000);assert.equal(f.core.state('b0').steps,2);f.tick(4999);assert.equal(f.core.state('b0').steps,2);f.tick(1);assert.equal(f.core.state('b0').steps,1);f.dash();f.tick(24999);assert.equal(f.core.state('b0').steps,2);f.tick(1);assert.equal(f.core.state('b0').steps,1);f.tick(5000);assert.equal(f.core.state('b0').steps,0);
});
check('large world gap clears all partial steps without underflow',()=>{
 const f=fixture();f.dash();f.dash();f.tick(100000);assert.equal(f.core.state('b0').steps,0);assert.equal(f.rows.filter(r=>r.name==='valve-decay').length,2);
});
check('opening branch immediately excludes its group; closing returns it; all open leaves none',()=>{
 const f=fixture();assert.equal(f.core.bossGroups().length,3);f.open();assert.deepEqual(f.core.bossGroups().map(g=>g.id),['g1','g2']);f.open(100);f.open(200);assert.deepEqual(f.core.bossGroups(),[]);f.tick(40000);assert.equal(f.core.bossGroups().length,3);
});
check('valve-open observers see ownership already changed and can cancel Boss vents immediately',()=>{
 const f=fixture();let observed=null;f.scene.events.on('valve-open',row=>{if(row.valveId==='b0')observed=f.core.bossGroups().map(g=>g.id);});f.open();assert.deepEqual(observed,['g1','g2']);
});
check('group output preserves direction and returns copies',()=>{
 const f=fixture(),groups=f.core.bossGroups();assert.equal(groups[0].vents[1].direction,-1);groups[0].vents[0].x=999;assert.equal(f.core.bossGroups()[0].vents[0].x,0);f.core.snapshot().valves[0].steps=9;assert.equal(f.core.state('b0').steps,0);
});
check('player vents use 1-second bursts every 3 seconds with 2-second visual fog',()=>{
 const f=fixture();f.open();const g=()=>f.core.snapshot().groups[0];assert(g().active);assert.equal(g().burstUntil,1000);assert.equal(g().fogUntil,3000);f.tick(999);assert(g().active);f.tick(1);assert(!g().active);f.tick(1999);assert.equal(f.rows.filter(r=>r.name==='vent-burst').length,1);f.tick(1);assert(g().active);assert.equal(f.rows.filter(r=>r.name==='vent-burst').length,2);
});
check('vents do not harm player, actual Boss overlap adds environment hit once per group per 6 seconds',()=>{
 const f=fixture();f.open();f.tick(1);assert.equal(f.environment.length,1);assert.equal(f.environment[0].source,'west-valve-steam');f.tick(500);assert.equal(f.environment.length,1);f.tick(2499);assert.equal(f.environment.length,1);f.tick(3001);assert.equal(f.environment.length,2);assert.equal(f.rows.filter(r=>r.name==='vent-hit-boss').length,2);
});
check('Boss outside footprint or disabled body cannot be hit, and moved Boss is not retroactively hit',()=>{
 const f=fixture();f.scene.boss.body.x=1000;f.open();f.tick(1);assert.equal(f.environment.length,0);f.scene.boss.body.x=0;f.tick(2000);assert.equal(f.environment.length,0);f.scene.boss.body.enable=false;f.tick(999);assert.equal(f.environment.length,0);f.scene.boss.body.enable=true;f.tick(1);assert.equal(f.environment.length,1);
});
check('each group has independent 6-second environment protection',()=>{
 const f=fixture();f.scene.boss.body.width=200;f.open();f.open(100);f.tick(1);assert.equal(f.environment.length,2);assert.deepEqual(f.environment.map(e=>e.groupId),['g0','g1']);
});
check('rejected environment hit does not consume group protection or emit success',()=>{
 const f=fixture();f.allowEnvironment(false);f.open();f.tick(1);assert.equal(f.rows.filter(r=>r.name==='vent-hit-boss').length,0);f.allowEnvironment(true);f.tick(1);assert.equal(f.rows.filter(r=>r.name==='vent-hit-boss').length,1);
});
check('main opens one turret, gives shared damage/duration multiplier and ends exactly once',()=>{
 const f=fixture();f.open(300);assert.deepEqual(f.turrets,['start']);assert.equal(f.core.turretMultiplier(),1.5);assert.equal(8*f.core.turretMultiplier(),12);assert.equal(.03*f.core.turretMultiplier(),.045);f.dash(300);assert.equal(f.turrets.length,1);f.tick(40000);assert.equal(f.core.turretMultiplier(),1);assert.deepEqual(f.ends,['turret-2']);f.tick(1);assert.equal(f.ends.length,1);
});
check('main buff remains available when no auto turret is eligible',()=>{
 const f=fixture();f.startId(null);f.open(300);assert.equal(f.core.turretMultiplier(),1.5);assert.equal(f.core.snapshot().turretId,null);f.tick(40000);assert.equal(f.core.turretMultiplier(),1);
});
check('three branches ever opened permanently unlock stairs even if not simultaneously open',()=>{
 const f=fixture();f.open();f.tick(40000);f.open(100);f.tick(40000);assert.equal(f.stairs(),0);f.open(200);assert.equal(f.stairs(),1);assert(f.core.snapshot().stairsUnlocked);f.tick(40000);assert.equal(f.stairs(),1);assert(f.core.state('b0').everOpened);
});
check('rage allows valves and weapons; first stair completion defers until rage ends',()=>{
 const f=fixture();f.scene.encounter.energy.routeInteractionsLocked=true;f.open();f.open(100);f.open(200);f.open(300);assert.equal(f.core.turretMultiplier(),1.5);assert.equal(f.stairs(),0);assert(f.core.snapshot().stairPending);f.tick(40000);assert.equal(f.stairs(),0);f.scene.encounter.energy.routeInteractionsLocked=false;f.tick(1);assert.equal(f.stairs(),1);assert(!f.core.snapshot().stairPending);
});
check('world pause freezes decay/open/burst and refuses Dash or Boss impulses',()=>{
 const f=fixture();f.open();f.dash(100);f.clock.pause('test');f.real(100000);assert.equal(f.core.state('b0').remainingMs,40000);assert.equal(f.core.state('b1').steps,1);assert.equal(f.dash(100),0);assert.equal(f.core.bossHit({source:'boss',castId:'a',geometry:rect(100)}),0);assert.equal(f.environment.length,0);f.clock.resume('test');f.real(20);assert.equal(f.core.state('b0').remainingMs,39980);
});
check('bullet time uses .20 world speed for valve and burst deadlines',()=>{
 const f=fixture();f.open();f.clock.setBulletTime(true);f.real(199980);assert(f.core.state('b0').open);f.real(20);assert(!f.core.state('b0').open);
});
check('zero world delta prevents duplicate hits and scheduled environment work',()=>{
 const f=fixture();f.open();f.clock.worldDelta=0;assert.equal(f.dash(100),0);f.core.update();assert.equal(f.environment.length,0);f.tick(1);assert.equal(f.environment.length,1);f.core.update();assert.equal(f.environment.length,1);
});
check('learning observations only contain actual Boss valve impulses and main opening',()=>{
 const f=fixture();f.dash();assert.deepEqual(f.core.drainLearningEvents(),[]);const hit={source:'boss',castId:'rush',attackId:'one',geometry:rect()};f.core.bossHit(hit);f.core.bossHit(hit);f.core.bossHit({...hit,castId:'miss',geometry:rect(1000)});
 const rows=f.core.drainLearningEvents();assert.deepEqual(rows.map(r=>r.key),['valve:boss-hit','valve:boss-hit:b0']);assert.equal(rows[0].context.castId,'rush');assert.equal(rows[0].worldMs,0);assert.deepEqual(f.core.drainLearningEvents(),[]);f.open(300);assert.equal(f.core.drainLearningEvents()[0].key,'valve:main-open');
});
check('event contract preserves source and order with world time and geometry',()=>{
 const f=fixture();f.open();const names=f.rows.map(r=>r.name);assert.deepEqual(names.slice(0,5),['valve-turn','valve-turn','valve-turn','valve-open','vent-burst']);assert.equal(f.rows[0].source,'dash');assert.equal(f.rows[4].owner,'player');assert.equal(f.rows[4].vents.length,3);assert(f.rows.every(r=>r.worldMs===0&&r.temporary===true));
 f.tick(40000);assert.equal(f.rows.at(-1).name,'valve-close');assert.equal(f.rows.at(-1).type,'branch');
});
check('invalid data rejects silently inconsistent duplicate groups and footprints',()=>{
 const f=fixture();assert.throws(()=>new FullPortWestValves(f.scene,{groups:[{id:'g',vents:[{x:0,y:0,width:NaN,height:5}]}]}),TypeError);
 assert.throws(()=>new FullPortWestValves(f.scene,{valves:[{id:'a',type:'branch',x:0,y:0,width:5,height:5,groupId:'missing'}]}),TypeError);
});
check('shutdown cleans listener, owned groups and boost; repeated destroy is harmless',()=>{
 const f=fixture();f.open();f.open(300);assert.equal(f.scene.events.listenerCount('shutdown'),1);f.scene.events.emit('shutdown');assert.equal(f.scene.events.listenerCount('shutdown'),0);assert.equal(f.core.turretMultiplier(),1);assert.deepEqual(f.core.bossGroups(),[]);assert.deepEqual(f.ends,['turret-2']);f.core.destroy();assert.equal(f.ends.length,1);assert.equal(f.dash(),0);assert.deepEqual(f.core.drainLearningEvents(),[]);
});
console.log(`PASS west valve rules (${passed} checks)`);
