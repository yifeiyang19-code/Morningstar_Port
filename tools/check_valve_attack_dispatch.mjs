import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {notifyBossAttack} from '../src/Systems/full-port/RepairAttackGeometry.js';
import FullPortOverpressure,{OVERPRESSURE_TUNING as T,overpressurePlacement} from '../src/Systems/full-port/FullPortOverpressure.js';
import FullPortAnchorSweep from '../src/Systems/full-port/FullPortAnchorSweep.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import FullPortWestValves from '../src/Systems/full-port/FullPortWestValves.js';

let passed=0;
function check(name,fn){try{fn();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}}
function display(){let p;return p=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(o,k){return k in o?o[k]:(...args)=>{o[k+'Args']=args;return p;};}});}
const body=(x=5000,y=7808)=>({x:x-17,y:y-70,width:34,height:70,left:x-17,right:x+17,top:y-70,bottom:y,center:{x,y:y-35},setVelocity(){}});
const group=(id,x,direction=1)=>({id,vents:Array.from({length:3},(_,i)=>({id:`${id}-${i}`,x:x+i*240,y:7760,direction,width:48,height:48}))});
function fixture(){
 const groups=[group('west',4560),group('far',6500)],bursts=[],repair=[],valves=[],floor=[2900,7808,5000,64],s={player:{body:body()},boss:display(),bossTraversal:{fx:display()},playerController:{blinkAbility:{isBlinking:false}},arena:{allRects:[floor]},layout:{lifts:[]},add:{graphics:display,text:display,sprite:display,image:display},events:new EventEmitter(),clocks:{worldDelta:50},
  repairSquad:{bossHit(p){repair.push(p);}},westValves:{bossGroups:()=>groups,bossHit(p){valves.push(p);}}};
 const e={clock:20000,nextAttack:0,visible:true,damage:new FullPortDamage(),canBossAttack(){return this.visible;},log(){},sound(){},say(){},hurt(source,args){return this.damage.take(args,this.clock);}};
 const owner={e,scene:s,skills:{fields:[]},barrier:{},airspace:{occupied:()=>false}},skill=new FullPortOverpressure(owner);
 s.events.on('vent-burst',p=>bursts.push(p));
 const tick=(ms=50)=>{e.clock+=ms;s.clocks.worldDelta=ms;skill.tick();skill.update();};
 const advance=ms=>{for(let n=0;n<ms;n+=50)tick(Math.min(50,ms-n));};
 return {groups,bursts,repair,valves,floor,s,e,owner,skill,tick,advance};
}

check('neutral dispatcher forwards unchanged geometry exactly once to both recipients',()=>{
 const calls=[],payload={source:'boss',castId:'cast',attackId:'ray',geometry:{type:'line',x1:0,y1:0,x2:100,y2:0,radius:5,occlusion:{origin:[0,0],rows:'solid'}}};
 const s={repairSquad:{bossHit(p){calls.push(['repair',p]);}},westValves:{bossHit(p){calls.push(['valve',p]);}}};notifyBossAttack(s,payload);
 assert.deepEqual(calls.map(c=>c[0]),['repair','valve']);assert(calls.every(c=>c[1]===payload));assert.doesNotThrow(()=>notifyBossAttack({},payload));
});
check('dispatcher tolerates either optional system while retaining existing timing',()=>{
 const payload={source:'boss',castId:'test',geometry:{type:'rect',rect:[0,0,10,10]}},calls=[];
 notifyBossAttack({westValves:{bossHit:p=>calls.push(p)},clocks:{worldDelta:0}},payload);assert.deepEqual(calls,[payload]);notifyBossAttack({repairSquad:{bossHit:p=>calls.push(p)}},payload);assert.equal(calls.length,2);
});
check('closed groups supply fixed real vents and nearest eligible group is selected',()=>{
 const q=fixture(),proof=overpressurePlacement(q.s);assert.equal(proof.groupId,'west');assert.deepEqual(proof.nozzles,q.groups[0].vents);assert(q.skill.start());
 assert.equal(q.skill.cast.groupId,'west');assert.deepEqual(q.skill.cast.vents,q.groups[0].vents);q.s.player.body=body(6000);assert.deepEqual(q.skill.cast.nozzles.map(n=>n.x),[4560,4800,5040]);
});
check('opened groups are absent from selection and three open groups disable cast',()=>{
 const q=fixture();q.groups.shift();assert.equal(overpressurePlacement(q.s).groupId,'far');q.groups.length=0;const ready=q.skill.readyAt;assert.equal(q.skill.choose(),false);assert.equal(q.skill.start(),false);assert.equal(q.skill.readyAt,ready);assert.equal(q.skill.cast,null);
});
check('missing or malformed valve data cannot create player-relative substitute vents',()=>{
 const q=fixture();delete q.s.westValves;assert.equal(overpressurePlacement(q.s),null);assert.equal(q.skill.start(),false);
 q.s.westValves={bossGroups:()=>[{id:'bad',vents:[{x:100,y:100,direction:1}]}]};assert.equal(q.skill.choose(),false);
});
check('valid leftward mouths preserve direction and actual source widths without mutation',()=>{
 const q=fixture();q.groups.splice(0,q.groups.length,group('left',4560,-1));const before=JSON.stringify(q.groups);assert(q.skill.start());assert(q.skill.cast.nozzles.every(n=>n.direction===-1));assert(q.skill.cast.nozzles.every(n=>n.width===48&&n.height===48));assert.equal(JSON.stringify(q.groups),before);q.advance(2300);assert(q.skill.cast.nozzles[0].cells.some(c=>c.x<4560));
});
check('explicit mouth origins differ from friendly footprint and events preserve both',()=>{
 const q=fixture();q.groups.splice(1);for(const v of q.groups[0].vents){v.mouthX=v.x+90;v.mouthY=7760;v.y=7308;v.width=180;v.height=500;}
 const data=JSON.stringify(q.groups);assert(q.skill.start());assert.deepEqual(q.skill.cast.nozzles.map(n=>[n.x,n.y]),[[4650,7760],[4890,7760],[5130,7760]]);q.advance(T.warning);assert.deepEqual(q.bursts[0].vents,q.groups[0].vents);assert.equal(q.bursts[0].vents[0].y,7308);assert.equal(q.bursts[0].vents[0].mouthY,7760);assert.equal(JSON.stringify(q.groups),data);
});
check('Boss burst event occurs once on first real release with exact group positions',()=>{
 const q=fixture();assert(q.skill.start());q.advance(T.warning-50);assert.equal(q.bursts.length,0);q.tick();assert.equal(q.bursts.length,1);assert.deepEqual(q.bursts[0],{groupId:'west',vents:q.groups[0].vents,owner:'boss'});
 assert.deepEqual(q.skill.cast.nozzles.map(n=>n.stage),['active','warning','warning']);q.advance(T.stagger);assert.deepEqual(q.skill.cast.nozzles.map(n=>n.stage),['active','active','warning']);q.advance(T.stagger);assert(q.skill.cast.nozzles.every(n=>n.stage==='active'));assert.equal(q.bursts.length,1);assert.equal(q.skill.action,null);
});
check('opening during warning cancels pending group without a burst or cooldown reset',()=>{
 const q=fixture();q.skill.start();const ready=q.skill.readyAt;q.groups.shift();q.tick();assert.equal(q.skill.cast,null);assert.equal(q.skill.action,null);assert.equal(q.bursts.length,0);assert.equal(q.skill.readyAt,ready);assert.equal(q.e.damage.hp,2000);
});
check('opening active group removes all hostile cells immediately without steam tail damage',()=>{
 const q=fixture();q.skill.start();q.s.player.body=body(4640);q.advance(2500);assert(q.e.damage.hp<2000);const before=q.e.damage.hp,cast=q.skill.cast,ready=q.skill.readyAt;q.groups.shift();q.tick();assert.equal(q.skill.cast,null);assert.equal(q.skill.action,null);assert.equal(cast.nozzles.length,0);q.advance(1000);assert.equal(q.e.damage.hp,before);assert.equal(q.skill.readyAt,ready);
});
check('opening a different group does not cancel the selected closed group',()=>{
 const q=fixture();q.skill.start();q.advance(2300);q.groups.pop();q.tick();assert(q.skill.cast);assert.equal(q.skill.cast.groupId,'west');assert(q.skill.cast.nozzles[0].cells.length>0);
});
check('steam can complete its valve through dispatcher before same-frame player damage',()=>{
 const q=fixture();q.skill.start();q.s.player.body=body(4640);q.s.westValves.bossHit=p=>{q.valves.push(p);q.groups.shift();};q.advance(1850);assert.equal(q.skill.cast,null);assert.equal(q.e.damage.hp,2000);assert(q.valves.length>0);assert.deepEqual(q.repair,q.valves);
});
check('world pause emits no repeated real steam attack notifications',()=>{
 const q=fixture();q.skill.start();q.advance(2300);assert(q.repair.length>0);const count=q.repair.length;q.s.clocks.worldDelta=0;q.skill.tick();q.skill.update();assert.equal(q.repair.length,count);assert.deepEqual(q.valves,q.repair);
});
check('real valve core deduplicates cast ids and removes an opened active Boss group',()=>{
 const q=fixture();q.s.clocks.worldNow=q.e.clock;q.s.encounter=q.e;
 const valves=q.groups.map((g,i)=>({id:`branch-${i}`,type:'branch',x:4800+i*200,y:7640,width:96,height:120,groupId:g.id}));
 const core=q.s.westValves=new FullPortWestValves(q.s,{valves,groups:q.groups});assert(q.skill.start());const geometry={type:'rect',rect:[4800,7640,96,120]};
 notifyBossAttack(q.s,{source:'boss',castId:'first',attackId:'segment1',geometry});notifyBossAttack(q.s,{source:'boss',castId:'first',attackId:'segment2',geometry});assert.equal(core.state('branch-0').steps,1);
 for(const castId of ['second','third'])notifyBossAttack(q.s,{source:'boss',castId,attackId:'actual',geometry});assert(core.state('branch-0').open);assert(!core.bossGroups().some(g=>g.id==='west'));q.skill.tick();assert.equal(q.skill.cast,null);assert.equal(q.e.damage.hp,2000);
});
check('Anchor remains unavailable throughout west underground and available in Dock',()=>{
 const q=fixture();q.s.boss.body=body(5000,7808);q.s.crateSprites=[];const a=new FullPortAnchorSweep(q.owner);for(const [x,y] of [[1950,7808],[5000,7808],[6500,7040]]){q.s.player.body=body(x,y);assert.equal(a.inRegion(),false);assert.equal(a.choose(),false);assert.equal(a.start(),false);}
 q.s.player.body=body(14500,6432);q.s.boss.body=body(14300,6432);assert.equal(a.inRegion(),true);assert.equal(a.choose(),true);
});
console.log(`PASS Valve attack dispatch and Boss overpressure: ${passed} checks`);
