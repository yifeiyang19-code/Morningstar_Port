import assert from 'node:assert/strict';
import PortMechanisms from '../src/Systems/PortMechanisms.js';
import {FireControlStudy} from '../src/Systems/port-mechanisms/FireControl.js';
import {EngineHeatStudy} from '../src/Systems/port-mechanisms/EngineHeat.js';
import {mechanismLayout,aimAt,gunPoint,gunPivot} from '../src/Systems/port-mechanisms/Layout.js';

// Test the actual runtime adapter, not a parallel demonstration implementation.
const label={setText(){}};
function unit(x,y,w=45,h=70){return {active:true,body:{x,y,width:w,height:h,center:{x:x+w/2,y:y+h/2},velocity:{x:100,y:0}},setVelocity(){return this;},play(){return this;}};}
function harness(){
 const p=Object.create(PortMechanisms.prototype),player=unit(8310,2950),boss=unit(9100,2440,117,175);
 p.s={player,boss,playerController:{blinkAbility:{isBlinking:false}},arena:{allRects:[]},bossTraversal:{cue:label,fx:{clear(){}}}};
 p.e={clock:5000,stunUntil:0,nextAttack:0,canBossAttack:()=>true,pressure:{action:null,arsenal:{action:null}},log(){},say(){},sound(){},nearby:()=>false,keyE:{isDown:false},damageBoss(n){this.bossDamage=(this.bossDamage||0)+n;},hurt(){this.playerHits=(this.playerHits||0)+1;}};
 p.turrets=mechanismLayout.towers.map(t=>({...t,dir:1,angle:0,model:new FireControlStudy(),label,console:{},powerUntil:0}));
 p.shots=[];p.beams=[];p.nextHijack=0;p.heat=new EngineHeatStudy();p.units=new Set();p.exposure=new Map();p.engineLabel=label;p.interactables=[];return p;
}
{
 const p=harness();assert.equal(p.updateBoss(),true);assert.equal(p.turrets[0].model.state,'linking');assert.equal(p.turrets[0].model.nativePower,false);
 p.e.canBossAttack=()=>false;assert.equal(p.updateBoss(),false);assert.equal(p.turrets[0].model.state,'off');
 p.e.canBossAttack=()=>true;p.nextHijack=0;p.e.nextAttack=0;p.s.player.body.center.x=7000;assert.equal(p.updateBoss(),false);
 p.s.player.body.center.x=8330;p.e.pressure.arsenal.action={kind:'missiles'};assert.equal(p.updateBoss(),false);
}
{
 const p=harness();p.s.arena.allRects=[[100,0,20,300]];p.s.boss=unit(200,10);
 const shot={origin:[0,40],unit:[1,0],laser:false,owner:'player',id:'A'};
 assert.equal(p.trace(shot),100);assert.equal(p.targetHit(shot,p.trace(shot)),null);
 shot.laser=true;assert.equal(p.trace(shot),2600);assert.equal(p.targetHit(shot,2600),200);assert.equal(p.e.bossDamage,1.5);
 shot.owner='boss';p.s.player=unit(50,10);p.targetHit(shot,100);assert.equal(p.e.playerHits,1);
 p.s.playerController.blinkAbility.isBlinking=true;p.targetHit(shot,100);assert.equal(p.e.playerHits,1);
}
{
 const p=harness();p.supplyOne();const powered=p.turrets.filter(t=>t.model.nativePower);assert.equal(powered.length,1);assert.equal(powered[0].powerUntil,Infinity,'charge waits for player instead of expiring during travel');
 p.interact({kind:'turret',turret:powered[0]});assert.equal(powered[0].powerUntil,p.e.clock+14000);assert.equal(powered[0].model.owner,'player');
}
{
 const p=harness(),t=p.turrets[0],m=t.model;
 m.nativePower=true;t.powerUntil=5050;t.external=true;m.owner='player';m.state='friendly';m.remaining=3;m.phase='recovery';m.timer=10;
 p.e.clock=5100;p.updateTurrets(.05);assert.equal(m.nativePower,false);assert.equal(m.owner,'player','countered external reserve survives native power expiry');
 t.external=false;m.nativePower=true;t.powerUntil=5150;p.e.clock=5200;p.updateTurrets(.05);assert.equal(m.owner,null,'locally powered firing ends when its lease expires');
}
{
 const p=harness(),m=p.turrets[0].model;
 m.hijack();m.update(2);assert.equal(m.owner,'boss');
 p.e.canBossAttack=()=>false;p.e.canBossSustainFire=()=>true;
 p.updateTurrets(.05);assert.equal(m.owner,'boss','Blue approach must not revoke an already activated turret');
 p.e.canBossSustainFire=()=>false;p.updateTurrets(.05);assert.equal(m.owner,null,'Leaving the combat view still stops active boss fire control');
}
{
 const p=harness(),player=unit(6400,2960),outside=unit(7400,2960);p.s.player=player;
 const drone=unit(6650,2900);let hits=0,misses=0,droneHits=0;p.registerUnit({actor:player,character:true,rate:1,damage:n=>hits+=n});p.registerUnit({actor:outside,character:false,rate:1,damage:n=>misses+=n});p.registerUnit({actor:drone,character:false,rate:1,damage:n=>droneHits+=n});
 p.heat.press('start');p.updateHeat(10);assert.equal(p.heat.phase,'idle');assert.equal(hits,0);
 p.heat.press('safety');for(let i=0;i<240;i++){player.body.velocity.x=100;p.updateHeat(.05);}
 assert.equal(player.body.velocity.x,70);assert.ok(hits>0);assert.equal(misses,0);assert.ok(droneHits>0);assert.equal(drone.body.velocity.x,100,'non-character unit takes heat damage without character slow');
 player.body.x=7400;player.body.velocity.x=100;p.updateHeat(.05);assert.equal(player.body.velocity.x,100);assert.equal(p.s.playerThermalSlow,1);
 for(let i=0;i<600;i++)p.updateHeat(.05);assert.equal(p.heat.phase,'idle');assert.equal(p.heat.startPressed,false);assert.equal(p.heat.safetyPressed,false);
}
{
 for(const t of mechanismLayout.towers)for(const dir of [-1,1]){
   const pivot=gunPivot(t,dir),muzzle=gunPoint(t,-85,dir);
   assert.ok(Math.abs(pivot[0]-t.x)>165);assert.ok(Math.abs(muzzle[0]-t.x)>165,'downward muzzle is outside the actual landing');
   let a={angle:60,dir};const target={x:t.x-dir*1000,y:t.roof-500};
   for(let i=0;i<100;i++)a=aimAt(t,a.angle,a.dir,target,.1);
   assert.equal(a.dir,-dir,'can turn to a target on the other side');
 }
}
console.log('PASS runtime: visible Defense-only hijack, busy-state exclusion, off-grid start, cover vs piercing hits, ownership and blink, external energy on power expiry, heat damage/slow boundaries and cooldown, downward muzzle clearance, facing changes.');

