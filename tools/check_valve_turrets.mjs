import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import FullPortPlayerTurret,{AUTO_TURRET,PLAYER_TURRET} from '../src/Systems/full-port/FullPortPlayerTurret.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import FullPortEnergy from '../src/Systems/full-port/FullPortEnergy.js';
import {FireControlStudy} from '../src/Systems/port-mechanisms/FireControl.js';

let checks=0;
const check=(name,run)=>{try{run();checks++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-10,`${a} != ${b}`);
function visual(){
 const v={destroyed:false,destroy(){this.destroyed=true;}};
 for(const method of ['setOrigin','setScale','setDepth','setVisible','setTint','setRotation','setPosition','setSize','setAlpha','play'])v[method]=()=>v;
 return v;
}
function turret(id,x=0,roof=1000){return {id,x,roof,scale:1,dir:1,angle:0,powerUntil:0,playerUntil:0,model:new FireControlStudy(),console:{},label:{setText(){}}};}
function fixture(turrets=[turret('A')]){
 let boosted=false;const logs=[],hurt=[],sounds=[],pointer={x:1700,y:800,down:false,leftButtonDown(){return this.down;}};
 const e=Object.create(FullPortEncounter.prototype);
 Object.assign(e,{clock:0,result:null,energy:new FullPortEnergy(),log:(kind,data)=>logs.push({kind,...data}),say(){},sound:key=>sounds.push(key),nearby:()=>true,hurt:(source,data)=>hurt.push({source,...data})});
 const s={encounter:e,inspection:false,controlsLocked:false,events:new EventEmitter(),consoleRules:{power:100},
  add:{tileSprite:visual,image:visual,sprite:visual},player:{body:{x:0,y:700,width:34,height:70,allowGravity:true,setVelocity(){}}},
  boss:{active:true,body:{x:1600,y:700,width:200,height:200,center:{x:1700,y:800}}},arena:{allRects:[]},
  playerController:{directionalDash:{interrupt(){}},blinkAbility:{isBlinking:false,interrupt(){}}},
  input:{activePointer:pointer},cameras:{main:{getWorldPoint:(x,y)=>({x,y})}},westValves:{turretMultiplier:()=>boosted?1.5:1}};
 e.scene=s;
 const f=Object.create(FullPortFacilities.prototype);Object.assign(f,{s,e,turrets,playerLift:null,prompt:''});s.facilities=f;
 const c=f.playerTurret=new FullPortPlayerTurret(f);
 const boost=on=>{boosted=on;};
 const tick=(ms,step=10)=>{for(let elapsed=0;elapsed<ms;){const delta=Math.min(step,ms-elapsed);elapsed+=delta;e.clock+=delta;c.update(delta/1000);}};
 return {s,e,f,c,turrets,logs,hurt,sounds,pointer,boost,tick};
}

check('auto baseline is 8s/.5 firepower and manual baseline 14s/counter 8s',()=>{
 assert.equal(AUTO_TURRET.durationMs,8000);assert.equal(AUTO_TURRET.firepower,.5);assert.equal(PLAYER_TURRET.nativeMs,14000);assert.equal(PLAYER_TURRET.counterMs,8000);
});
check('real Facilities selects nearest eligible turret by Boss position excluding occupied/linking/ammo',()=>{
 const bossOwned=turret('hijacked',1700,800);bossOwned.model.owner='boss';
 const running=turret('running',1690,800);running.model.owner='player';running.playerUntil=1000;running.powerUntil=1000;
 const linking=turret('linking',1680,800);linking.model.state='linking';
 const ammo=turret('ammo',1670,800);ammo.model.remaining=1;
 const farther=turret('far',0,1000),nearest=turret('near',1400,800),f=fixture([bossOwned,running,linking,ammo,farther,nearest]);
 assert.equal(f.f.startValveTurret(),'near');assert.equal(nearest.automatic,true);assert.equal(farther.model.owner,null);assert.equal(linking.model.state,'linking');assert.equal(nearest.playerUntil,8000);
});
check('real startAutomatic grants 12s at 1.5 once, without per-frame duration multiplication',()=>{
 const f=fixture();f.boost(true);assert(f.c.startAutomatic(f.turrets[0]));const t=f.turrets[0];assert.equal(t.playerUntil,12000);assert.equal(t.powerUntil,12000);assert(t.valveLeaseBoosted);
 for(let i=0;i<200;i++){f.e.clock+=10;f.c.boostLeases();}assert.equal(t.playerUntil,12000);assert.equal(t.powerUntil,12000);assert(!f.c.startAutomatic(t));
});
check('existing finite leases receive 1.5 of remaining time only once',()=>{
 const f=fixture(),t=f.turrets[0];assert(f.c.startAutomatic(t));f.e.clock=2000;f.boost(true);f.c.boostLeases();assert.equal(t.playerUntil,11000);assert.equal(t.powerUntil,11000);
 f.e.clock=3000;f.c.boostLeases();assert.equal(t.playerUntil,11000);assert.equal(t.powerUntil,11000);
});
check('closing main restores firepower while already granted extra duration remains',()=>{
 const f=fixture(),t=f.turrets[0];f.boost(true);f.c.startAutomatic(t);f.e.clock=1000;f.boost(false);f.f.endValveBoost(t.id);
 assert.equal(t.playerUntil,12000);assert.equal(t.powerUntil,12000);assert.equal(t.valveLeaseBoosted,false);close(f.e.turretHit({facility:t.id,firepower:.5}),.00015);assert.equal(f.e.energy.drainMultiplier,1);
});
check('new counter-hijack supply gets 12s and is not boosted again',()=>{
 const f=fixture(),t=f.turrets[0];t.model.owner='boss';f.e.clock=500;f.boost(true);f.c.adopt(t);assert.equal(t.playerUntil,12500);assert.equal(t.model.owner,'player');assert.equal(t.model.phase,'manual');
 f.e.clock=1500;f.c.boostLeases();assert.equal(t.playerUntil,12500);
});
check('new native manual supply gets 21s and retains its lease through exit/re-entry',()=>{
 const f=fixture(),t=f.turrets[0];t.powerUntil=Infinity;t.model.nativePower=true;f.boost(true);assert(f.c.interact(t));assert.equal(t.powerUntil,21000);assert.equal(t.playerUntil,21000);assert.equal(t.model.phase,'manual');
 f.e.clock=2000;f.c.boostLeases();f.c.interact(t);assert.equal(f.c.active,null);f.e.clock=3000;f.c.interact(t);assert.equal(t.playerUntil,21000);assert.equal(f.c.active,t);
});
check('new manual/counter/automatic leases regain normal durations after main closes',()=>{
 for(const mode of ['manual','counter','automatic']){
  const f=fixture(),t=f.turrets[0];f.boost(true);f.boost(false);f.e.clock=1000;
  if(mode==='manual'){t.powerUntil=Infinity;t.model.nativePower=true;f.c.interact(t);}
  if(mode==='counter')f.c.adopt(t);
  if(mode==='automatic')f.c.startAutomatic(t);
  assert.equal(t.playerUntil,1000+(mode==='manual'?14000:8000));
 }
});
check('actual auto shots carry .5 firepower into Encounter and Energy at .75 with boost',()=>{
 const f=fixture(),t=f.turrets[0];f.boost(true);f.c.startAutomatic(t);f.tick(400);
 assert(f.c.fired>0);assert(f.c.hits>0);assert.equal(f.e.energy.turretHits,f.c.hits);
 const hits=f.logs.filter(row=>row.kind==='turret-energy-hit');assert.equal(hits.length,f.c.hits);for(const hit of hits){close(hit.firepower,.5);close(hit.multiplier,.75);close(hit.removed,.000225);}
 close(1-f.e.energy.remaining,f.c.hits*.000225);assert.equal(f.e.energy.environmentHits,0);assert.equal(f.e.energy.drainMultiplier,1);
});
check('actual auto shots after main closes apply baseline .5 without environmental acceleration',()=>{
 const f=fixture(),t=f.turrets[0];f.boost(true);f.c.startAutomatic(t);f.boost(false);f.f.endValveBoost(t.id);f.tick(400);
 const hits=f.logs.filter(row=>row.kind==='turret-energy-hit');assert(hits.length>0);for(const hit of hits){close(hit.multiplier,.5);close(hit.removed,.00015);}assert.equal(t.playerUntil,12000);assert.equal(f.e.energy.drainMultiplier,1);
});
check('paused zero delta cannot create auto bullets or move in-flight bullets',()=>{
 const f=fixture(),t=f.turrets[0];f.boost(true);f.c.startAutomatic(t);for(let i=0;i<10;i++)f.c.update(0);assert.equal(f.c.fired,0);assert.equal(f.c.bullets.length,0);
 f.tick(10);assert.equal(f.c.fired,1);const bullet=f.c.bullets[0],origin=[...bullet.origin],travel=bullet.travel;assert(bullet);for(let i=0;i<10;i++)f.c.update(0);assert.deepEqual(bullet.origin,origin);assert.equal(bullet.travel,travel);assert.equal(f.c.fired,1);
});
check('without eligible turret main buff still boosts existing leases and leaves console power intact',()=>{
 const t=turret('running');t.model.owner='player';t.model.state='friendly';t.playerUntil=8000;t.powerUntil=8000;
 const f=fixture([t]);f.boost(true);assert.equal(f.f.startValveTurret(),null);assert.equal(f.s.consoleRules.power,100);assert.equal(t.playerUntil,12000);assert.equal(f.s.westValves.turretMultiplier(),1.5);assert.equal(t.automatic,undefined);
});
check('Boss-owned finite ammo lease gets +50% exactly once, not each frame',()=>{
 const f=fixture(),t=f.turrets[0];t.model.owner='boss';t.model.state='hijacked';t.model.remaining=6;f.boost(true);f.c.boostLeases();assert.equal(t.model.remaining,9);
 t.model.remaining=8;for(let i=0;i<10;i++)f.c.boostLeases();assert.equal(t.model.remaining,8);f.boost(false);f.f.endValveBoost(t.id);assert.equal(t.model.remaining,8);
});
check('real Facilities.targetHit scales Boss projectile and laser damage, then restores normal damage',()=>{
 const f=fixture();f.boost(true);const shot={id:'boss-gun',owner:'boss',origin:[-20,735],unit:[1,0]};assert.equal(f.f.targetHit(shot,100),20);assert.equal(f.hurt.at(-1).source,'炮台炮弹');assert.equal(f.hurt.at(-1).amount,225);
 assert.equal(f.f.targetHit({...shot,laser:true},100),20);assert.equal(f.hurt.at(-1).amount,375);f.boost(false);f.f.targetHit(shot,100);assert.equal(f.hurt.at(-1).amount,150);f.f.targetHit({...shot,laser:true},100);assert.equal(f.hurt.at(-1).amount,250);
});
check('Boss target hit respects miss/blink while friendly Facilities ray uses real boosted energy',()=>{
 const f=fixture();f.boost(true);assert.equal(f.f.targetHit({owner:'boss',origin:[-20,0],unit:[1,0]},100),null);assert.equal(f.hurt.length,0);f.s.playerController.blinkAbility.isBlinking=true;f.f.targetHit({owner:'boss',origin:[-20,735],unit:[1,0]},100);assert.equal(f.hurt.length,0);
 const before=f.e.energy.remaining;assert.equal(f.f.targetHit({id:'friendly',owner:'player',origin:[1500,800],unit:[1,0]},200),100);close(before-f.e.energy.remaining,.00045);assert.equal(f.e.energy.drainMultiplier,1);
});
check('real Energy clamps boosted last shot and transitions, rejecting invalid multipliers',()=>{
 const energy=new FullPortEnergy();energy.remaining=.0001;close(energy.turretHit(.75),.0001);assert.equal(energy.remaining,0);assert.equal(energy.phase,'transition');assert.equal(energy.turretHit(1.5),0);assert.equal(energy.environmentHits,0);
 for(const invalid of [0,-1,NaN,Infinity])assert.throws(()=>new FullPortEnergy().turretHit(invalid),TypeError);
});
check('automatic fire shares manual behavior through transition and berserk without a catch-up burst',()=>{
 const f=fixture();f.boost(true);f.c.startAutomatic(f.turrets[0]);f.e.energy.phase='transition';f.tick(3000);
 assert.equal(f.c.fired,31);assert.equal(f.e.energy.remaining,1);assert.equal(f.e.energy.environmentHits,0);
 f.e.energy.phase='berserk';f.tick(200);assert.equal(f.c.fired,33);assert.equal(f.turrets[0].playerUntil,12000);
});
console.log(`PASS valve turret integration (${checks} checks)`);
