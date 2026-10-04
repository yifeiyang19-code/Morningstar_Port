import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import Facilities,{formalEngineHeatOptions} from '../src/Systems/full-port/FullPortFacilities.js';
import Engine from '../src/Systems/full-port/FullPortEngineHeatState.js';
import Application from '../src/Systems/full-port/FullPortThermalApplication.js';
import Airflow from '../src/Systems/full-port/FullPortEngineAirflow.js';
import Energy from '../src/Systems/full-port/FullPortEnergy.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import PlayerMovement from '../src/PlayerAbilities/PlayerMovement.js';
import {EngineHeatStudy} from '../src/Systems/port-mechanisms/EngineHeat.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
const source=readFileSync(new URL('../src/Systems/full-port/FullPortFacilities.js',import.meta.url),'utf8');
const data=JSON.parse(readFileSync(new URL('./fixtures/engine-five-zone-approved.json',import.meta.url),'utf8'));
const clone=v=>JSON.parse(JSON.stringify(v)),near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const room={x:17780,y:6336,w:2940,h:1472};
const layout=()=>({ship:{dockGreybox:{version:3,room:{...room}}}});
const P={x:19000,y:7500},S1={x:14000,y:7500},S2={x:16000,y:5500},S3={x:13000,y:5000},OUT={x:21000,y:6000};
const actor=point=>{const body={...point,width:34,height:70,enable:true,velocity:{x:100,y:100},acceleration:{x:0,y:0},gravity:{x:0,y:0},allowGravity:true,blocked:{down:false},touching:{down:false},position:{...point},prevFrame:{...point}};return {active:true,body,setVelocityX(x){body.velocity.x=x;},setVelocityY(y){body.velocity.y=y;},setFlipX(){},play(){}};};
let count=0;
const check=(name,run)=>{try{run();count++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
function fixture({player=P,boss=P,hot=true,clock=false,worldStart=0}={}){
 const s={events:new EventEmitter(),ready:true,layout:layout(),player:actor(player),boss:actor(boss),inspection:false,overviewOpen:false,exporting:false,gameOver:false,playerThermalSlow:1,bossTraversal:{},
  playerController:{blinkAbility:{lastBlinkTime:-99999,isBlinking:false},directionalDash:{isDashing:false}},consoleEffects:{environment:{heat:null,destroyed:false}},time:{now:0},physics:{world:{gravity:{y:900},update(){}},disableUpdate(){}}};
 s.boss.body.allowGravity=false;
 const logs=[],hurts=[],hits=[],energy=new Energy();
 const e={clock:0,result:null,energy,pressure:{action:null},stunUntil:0,log:(kind,data)=>logs.push({kind,...data}),say(){},sound(){},hurt:(source,options)=>{hurts.push({source,...options});return options.amount;},environmentHit:(source,context)=>{hits.push({source,...context});energy.environmentHit();return true;}};s.encounter=e;
 s.clocks=clock?new FullPortTime(s):{worldNow:worldStart,worldDelta:0,worldPaused:false};e.clock=worldStart;
 const heat=new Engine(formalEngineHeatOptions(s.layout));if(hot){heat.press('start');heat.press('safety');heat.update(22000);heat.drainEvents();}
 const f=Object.create(Facilities.prototype);Object.assign(f,{s,e,d:s.layout,heat,heatOptions:formalEngineHeatOptions(s.layout),units:new Set([{actor:s.player,character:true},{actor:s.boss,character:true}]),exposure:new Map(),ring:{},engineLabel:{setText(value){this.text=value;}}});f.installFormalThermal();
 return {s,e,f,logs,hurts,hits,energy};
}
function advance(row,ms,{pre=true}={}){row.s.clocks.worldNow+=ms;row.s.clocks.worldDelta=ms;row.e.clock+=ms;if(pre)row.s.events.emit('preupdate',row.s.clocks.worldNow,ms);return row.f.updateHeat(ms/1000);}
function move(actor,point,{reset=false}={}){const b=actor.body;b.prevFrame={x:reset?point.x:b.x,y:reset?point.y:b.y};b.x=point.x;b.y=point.y;b.position={...point};}
function globalHeat(row,q=.9){const start=row.s.clocks.worldNow-8000;row.s.consoleEffects.environment.heat={tier:'test-current-recipe',peak:q,riseMs:8000,holdMs:10000,coolMs:10000,startedAt:start,endsAt:start+28000};}
const bossLedger=row=>row.f.thermal.snapshot().records.find(r=>r.id==='boss');

check('production uses formal pure owners while preserving separate legacy seconds path',()=>{
 const row=fixture();assert(row.f.heat instanceof Engine);assert(row.f.thermal instanceof Application);assert(row.f.thermalAirflow instanceof Airflow);row.f.destroyFormalThermal();
 assert.match(source,/new EngineHeatStudy\(\)/);assert.match(Facilities.prototype.updateHeat.toString(),/this\.heat\.update\(dt\)/);
 const consume=Facilities.prototype.consumeThermalEvents.toString(),engine=consume.slice(consume.indexOf("event.kind==='engine-boss-dissipation'"),consume.indexOf("event.kind==='global-heat-environment-hit'"));
 assert.match(engine,/addHeatDrainBonus\(event\.addedRate\)/);assert(!engine.includes('environmentHit'),'engine must not also pay global environment cadence');
 assert(!Facilities.prototype.updateFormalHeat.toString().includes('energy.update'),'Encounter remains the unique energy clock owner');
});
check('only the exact approved v3 room enables formal engine',()=>{
 assert(formalEngineHeatOptions(layout()));const old=layout();old.ship.dockGreybox.version=2;assert.equal(formalEngineHeatOptions(old),null);
 for(const key of ['x','y','w','h']){const shifted=layout();shifted.ship.dockGreybox.room[key]++;assert.equal(formalEngineHeatOptions(shifted),null);}
});
check('explicit five zones override fallback without mutating map data',()=>{
 const map=layout();map.dockHeatZones=clone(data.zones);map.dockHeatZones[0].boxes[0][0]+=10;const before=clone(map),options=formalEngineHeatOptions(map);assert.equal(options.zones[0].boxes[0][0],17790);options.zones[0].boxes[0][0]++;assert.deepEqual(map,before);
});
check('explicit empty, null, incomplete or malformed zones never silently fallback',()=>{
 for(const value of [undefined,null,[],data.zones.slice(0,4),{zones:[]},data.zones.map(z=>({...z,boxes:[[0,0,-1,2]]}))]){const map=layout();map.dockHeatZones=value;assert.throws(()=>formalEngineHeatOptions(map),/explicit metadata was not replaced/);assert.throws(()=>new Facilities({layout:map,encounter:{},art:{parts:{}}}),/explicit metadata was not replaced/);}
});
check('legacy seconds model and proxy interactions remain separate',()=>{
 const r=fixture({hot:false}),f=r.f;f.destroyFormalThermal();f.thermal=null;f.heat=new EngineHeatStudy();f.heatGeometry={formal:true,bounds:room};r.s.consoleEffects.temperatureAt=()=>0;
 f.interact({kind:'safety'});assert(f.heat.safetyPressed);f.interact({kind:'start'});assert.equal(f.heat.phase,'heating');f.updateHeat(14);assert.equal(f.heat.phase,'hot');f.updateHeat(4);assert.equal(f.heat.phase,'cooling');f.updateHeat(16);assert.equal(f.heat.phase,'idle');
});
check('real I1 then I2 press contract rejects safety first and emits attempts once',()=>{
 const r=fixture({hot:false});r.f.interact({kind:'safety'});assert(!r.f.heat.safetyPressed);r.f.interact({kind:'start'});assert(r.f.heat.startPressed);assert.equal(r.f.heat.phase,'idle');r.f.interact({kind:'safety'});assert.equal(r.f.heat.phase,'warning');
 assert.deepEqual(r.logs.filter(e=>e.kind==='engine-start-attempt').map(e=>[e.controlId,e.accepted]),[['I2',false],['I1',true],['I2',true]]);assert.equal(r.logs.filter(e=>e.kind==='engine-button').length,2);assert.equal(r.energy.remaining,1);
});
check('world seconds convert to milliseconds exactly once through warning/heating/hold/cool',()=>{
 const r=fixture({hot:false});r.f.interact({kind:'start'});r.f.interact({kind:'safety'});advance(r,1999);assert.equal(r.f.heat.phase,'warning');advance(r,1);assert.equal(r.f.heat.phase,'heating');advance(r,20000);assert.equal(r.f.heat.phase,'hot');advance(r,4000);assert.equal(r.f.heat.phase,'cooling');advance(r,39999);assert.equal(r.f.heat.phase,'cooling');advance(r,1);assert.equal(r.f.heat.phase,'idle');assert.equal(r.f.heat.worldMs,66000);assert.equal(r.f.heat.snapshot().ledgers.length,0);
});
check('nonzero-origin direct press and advanced thermal events share one world timeline',()=>{
 for(const origin of [0,5000]){
  const r=fixture({hot:false,worldStart:origin}),seen=[];for(const kind of ['engine-start-attempt','engine-heat-phase'])r.s.events.on(kind,event=>seen.push({kind,...event}));
  r.f.interact({kind:'safety'});r.f.interact({kind:'start'});r.f.interact({kind:'safety'});
  const attempts=r.logs.filter(event=>event.kind==='engine-start-attempt'),warning=r.logs.find(event=>event.kind==='engine-heat-phase'&&event.phase==='warning');
  assert.deepEqual(attempts.map(event=>[event.controlId,event.accepted,event.worldMs]),[['I2',false,origin],['I1',true,origin],['I2',true,origin]]);assert.equal(warning.worldMs,origin);
  advance(r,2000);assert.equal(r.logs.find(event=>event.kind==='engine-heat-phase'&&event.phase==='heating').worldMs,origin+2000);
  r.f.interact({kind:'safety'});const rejected=r.logs.filter(event=>event.kind==='engine-start-attempt').at(-1);assert(!rejected.accepted);assert.equal(rejected.worldMs,origin+2000);
  assert.deepEqual(seen,r.logs.filter(event=>['engine-start-attempt','engine-heat-phase'].includes(event.kind)));assert.equal(r.f.thermal.offsetMs,origin);assert.equal(r.f.heat.worldMs,2000);r.f.destroyFormalThermal();
 }
});
check('engine dominant P yields one dot stream and only additive engine bonuses',()=>{
 const r=fixture();globalHeat(r,.7);advance(r,3000);assert.equal(r.hurts.length,12);near(r.hurts.reduce((s,h)=>s+h.amount,0),150);assert(r.hurts.every(h=>h.dot));assert.equal(r.hits.length,0);near(r.energy.heatDrainBonus,.04);assert.equal(r.energy.remaining,1);assert.equal(r.f.heat.snapshot().ledgers.length,0);assert.equal(r.logs.filter(e=>e.kind==='engine-boss-dissipation').length,2);
});
check('global dominant S3 yields one global hit and no secondary engine payment',()=>{
 const r=fixture({player:S3,boss:S3});globalHeat(r);advance(r,3000);assert.equal(r.hurts.length,12);assert.equal(r.hits.length,1);assert.equal(r.hits[0].interval,3);assert.equal(r.hits[0].source,'全港高温');near(r.energy.heatDrainBonus,0);assert.equal(r.energy.environmentHits,1);near(r.energy.drainMultiplier,1.025);
});
check('dominant S1 preserves no-damage rule and pauses shared boss carry',()=>{
 const r=fixture();advance(r,1000);move(r.s.boss,S1,{reset:true});move(r.s.player,S1,{reset:true});globalHeat(r,.7);const before=r.hurts.length;advance(r,2000);assert.equal(r.hurts.length,before);assert.equal(r.hits.length,0);near(bossLedger(r).remainderMs,1000);move(r.s.boss,P,{reset:true});advance(r,500);near(r.energy.heatDrainBonus,.02);
});
check('engine bonus does not backdate energy or change sixty second berserk',()=>{
 const r=fixture();r.energy.update(1500);const remaining=r.energy.remaining;advance(r,1500);assert.equal(r.energy.remaining,remaining);r.energy.update(100);near(r.energy.remaining,remaining-100/720000*1.02);r.energy.phase='berserk';r.energy.phaseElapsed=123;const bonus=r.energy.heatDrainBonus;advance(r,1500);near(r.energy.heatDrainBonus,bonus);assert.equal(r.energy.phaseElapsed,123);assert.equal(r.energy.berserkMs,60000);
});
check('shorter destination interval immediately settles retained world milliseconds',()=>{
 const r=fixture({boss:S3,player:OUT});advance(r,4500);near(bossLedger(r).remainderMs,4500);move(r.s.boss,P,{reset:true});advance(r,0);near(r.energy.heatDrainBonus,.06);near(bossLedger(r).remainderMs,0);
});
check('actual Blink marker prevents interpolation through hot intermediate terrain',()=>{
 const r=fixture({player:{x:16000,y:7500},boss:OUT});advance(r,100);move(r.s.player,{x:21000,y:7500});r.s.playerController.blinkAbility.lastBlinkTime=r.s.clocks.worldNow;r.s.playerController.blinkAbility.isBlinking=true;advance(r,1000);assert.equal(r.hurts.length,0);
});
check('active Blink remains discrete when Arcade body sync occurs one frame after its marker',()=>{
 const r=fixture({player:{x:16000,y:7500},boss:OUT});advance(r,20);r.s.playerController.blinkAbility.lastBlinkTime=r.s.clocks.worldNow;r.s.playerController.blinkAbility.isBlinking=true;advance(r,20);move(r.s.player,{x:21000,y:7500});advance(r,50);assert.equal(r.hurts.length,0);assert.equal(r.f.thermal.snapshot().records.find(e=>e.id==='player').remainderMs,0);
});
check('actual portal pass prevents interpolation through engine footprint',()=>{
 const r=fixture({player:{x:16000,y:7500},boss:OUT});advance(r,100);move(r.s.player,{x:21000,y:7500});r.s.events.emit('console-portal-pass',{from:'west',to:'east'});advance(r,1000);assert.equal(r.hurts.length,0);
});
check('scene.place prevFrame reset prevents teleport path sampling for Boss',()=>{
 const r=fixture({player:OUT,boss:{x:16000,y:7500}});advance(r,100);move(r.s.boss,{x:21000,y:7500},{reset:true});advance(r,3000);near(r.energy.heatDrainBonus,0);assert.equal(r.hits.length,0);
});
check('disabled/re-enabled lift passenger cannot damage across its relocation',()=>{
 const r=fixture({player:{x:16000,y:7500},boss:OUT});advance(r,100);r.s.player.body.enable=false;move(r.s.player,P);advance(r,1000);assert.equal(r.hurts.length,0);move(r.s.player,{x:21000,y:7500});r.s.player.body.enable=true;advance(r,1000);assert.equal(r.hurts.length,0);
});
check('inspection advances machine but clears combat carry and position history',()=>{
 const r=fixture();advance(r,1500);near(r.energy.heatDrainBonus,.02);r.s.inspection=true;move(r.s.player,OUT);advance(r,1000);assert.equal(r.f.heat.worldMs,24500);assert.equal(r.f.thermal.snapshot().records.length,0);near(r.energy.heatDrainBonus,.02);r.s.inspection=false;move(r.s.player,P);advance(r,250);assert.equal(r.hurts.at(-1).amount,12.5);assert.equal(r.f.thermal.snapshot().totalBonuses[0].amount,.02);
});
check('M and explicit world pause freeze machine, carry and combat, clearing airflow only',()=>{
 const r=fixture({player:S2,boss:S2});advance(r,1000);const before=clone(r.f.thermal.snapshot());r.s.overviewOpen=true;r.s.clocks.worldPaused=true;r.s.events.emit('preupdate',999,1000);r.f.updateHeat(1);assert.deepEqual(r.f.thermal.snapshot(),before);assert.equal(r.s.player.body.acceleration.y,0);assert.equal(r.s.boss.body.acceleration.y,0);assert.equal(r.s.playerThermalSlow,1);
});
check('clock preupdate runs thermal sampling before the actual Arcade update callback',()=>{
 const r=fixture({player:S2,boss:S2,clock:true});let physics=0;r.s.physics.world.update=()=>{physics++;assert.equal(r.s.player.body.acceleration.y,-120);assert.equal(r.s.boss.body.acceleration.y,-120);};
 r.s.clocks.setBulletTime(true);r.s.events.emit('preupdate',50,50);near(r.s.clocks.worldDelta,10);r.s.events.emit('update',50,50);assert.equal(physics,1);r.f.updateHeat(r.s.clocks.worldDelta/1000);assert.equal(r.f.heat.worldMs,22010);near(r.s.player.body.gravity.y,0);assert.equal(r.s.boss.body.allowGravity,false);r.s.clocks.destroy();
});
check('Dash, Blink, lift, grounded and disabled player clear only owned airflow',()=>{
 for(const mode of ['dash','blink','lift','grounded','disabled']){const r=fixture({player:S2,boss:OUT});r.f.prepareThermalAirflow();assert.equal(r.s.player.body.acceleration.y,-120);
  if(mode==='dash')r.s.playerController.directionalDash.isDashing=true;if(mode==='blink')r.s.playerController.blinkAbility.isBlinking=true;if(mode==='lift')r.f.playerLift={};if(mode==='grounded')r.s.player.body.blocked.down=true;if(mode==='disabled')r.s.player.body.enable=false;
  const velocity={...r.s.player.body.velocity},gravity={...r.s.player.body.gravity};r.f.prepareThermalAirflow();assert.equal(r.s.player.body.acceleration.y,0);assert.deepEqual(r.s.player.body.velocity,velocity);assert.deepEqual(r.s.player.body.gravity,gravity);
 }
});
check('native Boss held casts, blue approach and stun never gain airflow displacement',()=>{
 for(const mode of ['pressure','action','demolition','approach','stun','magnetic','arsenal','shaftJet','rush']){const r=fixture({player:OUT,boss:S2});r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,-120);
  if(mode==='pressure')r.e.pressure.action={};if(mode==='action')r.e.action={};if(mode==='demolition')r.e.demolition={};if(mode==='approach')r.s.bossTraversal.approach={};if(mode==='stun')r.e.stunUntil=1;
  if(['magnetic','arsenal','shaftJet','rush'].includes(mode))r.e.pressure[mode]={action:{}};
  const velocity={...r.s.boss.body.velocity};r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,0);assert.deepEqual(r.s.boss.body.velocity,velocity);
 }
});
check('real pressure.busy covers magnetic, anchor and shaft ownership before physics',()=>{
 for(const name of ['magnetic','anchorSweep','shaftJet']){const r=fixture({player:OUT,boss:S2});r.e.pressure[name]={action:{}};r.e.pressure.busy=()=>!!r.e.pressure[name].action;r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,0);r.e.pressure[name].action=null;r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,-120);}
});
check('true Boss ground support prevents airflow despite false flying-body down flags',()=>{
 const r=fixture({player:OUT,boss:S2});r.s.bossTraversal.hasGroundSupport=()=>true;r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,0);const result=advance(r,10);assert.equal(result.samples.find(s=>s.role==='boss').upwardAcceleration,0);r.s.bossTraversal.hasGroundSupport=()=>false;r.f.prepareThermalAirflow();assert.equal(r.s.boss.body.acceleration.y,-120);
});
check('S2 airflow remains engine-local when global heat wins arbitration',()=>{
 const r=fixture({player:S2,boss:S2});r.s.inspection=true;advance(r,27000);r.s.inspection=false;globalHeat(r,.9);const result=advance(r,10);assert.equal(r.s.boss.body.acceleration.y,-120);assert.equal(result.samples[0].source,'global');assert.equal(result.samples[0].upwardAcceleration,120);
});
check('removed actor/body releases owner and missing ledger does not keep exposure',()=>{
 const r=fixture({player:S2,boss:S2});advance(r,1000);r.f.units.delete([...r.f.units].find(u=>u.actor===r.s.boss));advance(r,1);assert.equal(r.s.boss.body.acceleration.y,0);assert(!bossLedger(r));
});
check('actual PlayerMovement plus formal Facilities applies P90 percent once',()=>{
 const r=fixture();r.s.anims={exists:()=>false};r.s.keyA={isDown:false};r.s.keyD={isDown:true};r.s.inputState={jumpPressed:false};r.s.maxJumps=2;r.s.jumpCount=0;r.s.gravityMovementLockUntil=0;r.s.gravityDebuffUntil=0;r.e.statuses={movementMultiplier:.5};r.s.player.body.blocked.down=false;r.s.player.body.velocity.y=42;
 const movement=new PlayerMovement(r.s,r.s.player,{runSpeed:800,jumpPower:-600,doubleJumpPower:-600,maxFallSpeed:1200},()=>{});movement.update(0,16);assert.equal(r.s.player.body.velocity.x,400);
 advance(r,16);near(r.s.playerThermalSlow,.1);near(r.s.player.body.velocity.x,40);assert.notEqual(r.s.player.body.velocity.x,4);assert.equal(r.s.player.body.velocity.y,42);near(r.s.boss.body.velocity.x,10);near(r.s.boss.body.velocity.y,10);
});
check('expired real global recipe is sampled for final frame but never extended',()=>{
 const r=fixture({player:OUT,boss:OUT});const h={peak:.9,riseMs:1000,holdMs:1000,coolMs:1000,startedAt:-2800,endsAt:200};r.s.consoleEffects.environment.heat=h;advance(r,50);r.s.consoleEffects.environment.heat=null;advance(r,200);near(r.s.playerThermalSlow,1);assert.equal(r.f.thermalGlobalRecipe.endsAt,200);advance(r,10);assert.equal(r.f.thermalGlobalRecipe,null);assert.equal(r.s.consoleEffects.environment.heat,null);
});
check('R/shutdown disposal unregisters handlers and respects an external acceleration owner',()=>{
 const r=fixture({player:S2,boss:S2});r.f.prepareThermalAirflow();r.s.player.body.acceleration.y=-500;r.f.destroyFormalThermal();assert.equal(r.s.player.body.acceleration.y,-500);assert.equal(r.s.boss.body.acceleration.y,0);assert.equal(r.s.events.listenerCount('preupdate'),0);assert.equal(r.s.events.listenerCount('console-portal-pass'),0);assert.equal(r.f.thermal.snapshot().totalBonuses.length,0);r.f.destroyFormalThermal();
});
function wholeFacilities(row){
 const f=row.f;row.s.facilities=f;f.playerTurret={active:false,update(){}};f.cables={clear(){}};f.turrets=[];f.lifts=[];
 for(const name of ['updateControls','updateLifts','updateCranes','updateShuttle','updateCrates','updateTurrets','draw'])f[name]=()=>{};
 return kind=>{f.interaction=()=>({kind});FullPortEncounter.prototype.dropCargo.call({scene:row.s});};
}
check('actual Encounter E entry syncs I2 at worldNow and whole Facilities tick never double advances',()=>{
 const r=fixture({hot:false,clock:true,player:OUT,boss:OUT}),press=wholeFacilities(r);
 const tick=()=>{r.s.events.emit('preupdate',r.s.clocks.uiNow+50,50);r.e.clock=r.s.clocks.worldNow;};
 tick();press('start');r.f.update(r.s.clocks.worldDelta);assert.equal(r.f.heat.worldMs,50);assert.equal(r.logs.find(e=>e.kind==='engine-start-attempt').worldMs,50);
 tick();press('safety');r.f.update(r.s.clocks.worldDelta);assert.equal(r.f.heat.startedAt,100);assert.equal(r.f.heat.worldMs,100);assert.equal(r.logs.filter(e=>e.kind==='engine-start-attempt').at(-1).worldMs,100);
 for(let i=0;i<1319;i++){tick();r.f.update(r.s.clocks.worldDelta);}assert.equal(r.f.heat.elapsedMs,65950);assert.equal(r.f.heat.phase,'cooling');press('start');assert.equal(r.logs.filter(e=>e.kind==='engine-start-attempt').at(-1).accepted,false);
 tick();r.f.update(r.s.clocks.worldDelta);assert.equal(r.f.heat.worldMs,66100);assert.equal(r.f.heat.phase,'idle');press('start');assert.equal(r.logs.filter(e=>e.kind==='engine-start-attempt').at(-1).accepted,true);r.s.clocks.destroy();
});
check('same-tick real E entry only syncs state; final Facilities applies movement once',()=>{
 const r=fixture({clock:true}),press=wholeFacilities(r);r.s.anims={exists:()=>false};r.s.keyA={isDown:false};r.s.keyD={isDown:true};r.s.inputState={jumpPressed:false};r.s.maxJumps=2;r.s.jumpCount=0;r.e.statuses={movementMultiplier:.5};
 r.s.events.emit('preupdate',50,50);r.e.clock=r.s.clocks.worldNow;
 const movement=new PlayerMovement(r.s,r.s.player,{runSpeed:800,jumpPower:-600,doubleJumpPower:-600,maxFallSpeed:1200},()=>{});movement.update(50,50);assert.equal(r.s.player.body.velocity.x,400);
 press('start');press('safety');assert.equal(r.s.player.body.velocity.x,400);assert.equal(r.f.heat.worldMs,22050);r.f.update(r.s.clocks.worldDelta);near(r.s.player.body.velocity.x,40);assert.equal(r.f.heat.worldMs,22050);
 press('start');r.f.update(r.s.clocks.worldDelta);near(r.s.player.body.velocity.x,40);assert.notEqual(r.s.player.body.velocity.x,4);r.s.clocks.destroy();
});
check('actual Energy transition/scan/retreat retain player ambient slowdown only, once per world tick',()=>{
 for(const [phase,time] of [['transition',720000],['scan',783000],['retreat',790000]]){
  const r=fixture({player:P,boss:S2});r.energy.update(time);assert.equal(r.energy.phase,phase);assert.equal(r.energy.canAttack,false);
  const energyBefore=r.energy.elapsed,remaining=r.energy.remaining,bossVelocity={...r.s.boss.body.velocity};
  advance(r,16);near(r.s.player.body.velocity.x,10);near(r.s.playerThermalSlow,.1);assert.equal(r.f.heat.worldMs,22016);
  r.f.interact({kind:'start'});near(r.s.playerThermalSlow,.1);r.f.updateHeat(.016);near(r.s.player.body.velocity.x,10);
  assert.deepEqual(r.s.boss.body.velocity,bossVelocity);assert.equal(r.s.boss.body.acceleration.y,0);assert.equal(r.f.thermalAirflow.owners.size,0);
  assert.equal(r.f.thermal.snapshot().records.length,0);assert.equal(r.f.heat.snapshot().ledgers.length,0);assert.equal(r.hurts.length,0);assert.equal(r.hits.length,0);
  assert.equal(r.energy.elapsed,energyBefore);assert.equal(r.energy.remaining,remaining);near(r.energy.heatDrainBonus,0);assert.equal(r.energy.environmentHits,0);
 }
});
check('nonattack energy phases sample current global heat for player without paying global environment hits',()=>{
 for(const [phase,time] of [['transition',720000],['scan',783000],['retreat',790000]]){
  const r=fixture({player:OUT,boss:S2});r.energy.update(time);assert.equal(r.energy.phase,phase);globalHeat(r,.7);
  advance(r,16);near(r.s.player.body.velocity.x,37);near(r.s.playerThermalSlow,.37);assert.equal(r.f.thermal.snapshot().records.length,0);
  assert.equal(r.hurts.length,0);assert.equal(r.hits.length,0);assert.equal(r.energy.environmentHits,0);near(r.energy.heatDrainBonus,0);
 }
});
check('phase slowdown excludes inspection, defeat, result and pause while keeping explicit inspection machinery mode',()=>{
 for(const mode of ['inspection','gameOver','result','pause']){
  const r=fixture({player:P,boss:S2});r.energy.update(720000);r.s.playerThermalSlow=.3;
  if(mode==='inspection')r.s.inspection=true;if(mode==='gameOver')r.s.gameOver=true;if(mode==='result')r.e.result='defeat';if(mode==='pause')r.s.clocks.worldPaused=true;
  advance(r,16);near(r.s.player.body.velocity.x,100);near(r.s.playerThermalSlow,1);assert.equal(r.f.thermalAirflow.owners.size,0);
  assert.equal(r.f.thermal.snapshot().records.length,0);assert.equal(r.hurts.length,0);assert.equal(r.hits.length,0);
  if(mode==='inspection')assert.equal(r.f.heat.worldMs,22016);if(mode==='pause')assert.equal(r.f.heat.worldMs,22000);
 }
});
console.log(`PASS formal thermal Facilities ${count} checks`);
