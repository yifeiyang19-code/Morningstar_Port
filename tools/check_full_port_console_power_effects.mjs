import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortConsolePowerEffects from '../src/Systems/full-port/FullPortConsolePowerEffects.js';
import FullPortConsoleRules,{CONSOLE_TUNING} from '../src/Systems/full-port/FullPortConsoleRules.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import FullPortPlayerTurret,{AUTO_TURRET} from '../src/Systems/full-port/FullPortPlayerTurret.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import FullPortEnergy from '../src/Systems/full-port/FullPortEnergy.js';
import FullPortSupport from '../src/Systems/full-port/FullPortSupport.js';
import FullPortAirspace from '../src/Systems/full-port/FullPortAirspace.js';
import PortMechanisms from '../src/Systems/PortMechanisms.js';
import {FireControlStudy} from '../src/Systems/port-mechanisms/FireControl.js';
import {G_POWER_SECONDS,LIFT_SPEED,LIFT_DOOR_SECONDS,advanceLift} from '../src/Systems/full-port/LiftMotion.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const visual=()=>({destroyed:false,destroy(){this.destroyed=true;},setVisible(){return this;},setText(){return this;},clear(){return this;}});
const turret=(id,x,roof=800)=>({id,x,roof,model:new FireControlStudy(),powerUntil:0,playerUntil:0,label:visual()});
const lift=(id,requiresG=false)=>({id,requiresG,ys:[1200,4400,7808],y:1200,target:null,phase:'idle',door:0,passenger:false,jetDriven:false,awaitingChoice:false,moving:false});

function fixture(){
 const logs=[],rows=[],gates=[],calls=[],events=new EventEmitter();
 const body={enable:true,x:30463,y:7738,width:34,height:70,center:{x:30480,y:7773},bottom:7808,setVelocityX(){}};
 const boss={body:{center:{x:1000,y:800}},setVelocity(){return this;},play(){return this;}};
 const scene={events,time:{now:0},boss,player:{body},layout:{underEastControlRoom:{console:{id:'live-console',x:30480,y:7808}}},
  arena:{platformRects:[],setGateOpen(gate,open){gates.push({gate,open});},sync(){calls.push('sync');}},bossTraversal:{cancelApproach(reason){calls.push(['approach',reason]);}},
  consoleDecoy:{playerHit(source,context){calls.push(['decoy',source,context]);}}};
 const clock=new FullPortTime(scene,{install:false});
 const encounter=Object.assign(Object.create(FullPortEncounter.prototype),{scene,clock:0,result:null,hits:0,energy:new FullPortEnergy(),action:{kind:'active'},demolition:{kind:'active'},stunUntil:0,nextAttack:0,
  log(kind,data={}){logs.push({kind,...data});},sound(key){calls.push(['sound',key]);},learning:{recordWeaponHit(source,context){calls.push(['learning',source,context]);}},
  pressure:{cancel(reason){calls.push(['cancel',reason]);}}});scene.encounter=encounter;
 const facilities=Object.assign(Object.create(FullPortFacilities.prototype),{s:scene,e:encounter,d:{chuteGate:{id:'G',x:200,y:300,w:120,h:400}},gDone:false,gRemaining:0,
  turrets:[turret('far',4000),turret('nearest',1200),turret('other',1800)],lifts:[lift('cargo'),lift('crown',true)],
  shuttle:{active:false,values:[500,600,700,24],body:{body:{enable:false}},sprite:{setAlpha(value){this.alpha=value;return this;}}},cancelLink:PortMechanisms.prototype.cancelLink});
 const shots=[];
 const playerTurret=Object.assign(Object.create(FullPortPlayerTurret.prototype),{f:facilities,s:scene,e:encounter,active:null,bullets:[],effects:[],line:visual(),dot:visual(),
  aim(){return {origin:[0,0],unit:[1,0]};},shoot(t,ray,firepower=1){shots.push({id:t.id,firepower});}});
 facilities.playerTurret=playerTurret;scene.facilities=facilities;
 const rules=new FullPortConsoleRules(scene),effects=new FullPortConsolePowerEffects(scene,rules);effects.register();scene.consoleRules=rules;
 for(const name of ['console-key-fire','console-key-reject','console-power'])events.on(name,data=>rows.push({name,data}));
 const world=ms=>{clock.worldNow+=ms;encounter.clock=clock.worldNow;rules.update();};
 const real=ms=>{for(let left=ms;left>0;left-=Math.min(left,20)){clock.advance(0,Math.min(left,20));encounter.clock=clock.worldNow;rules.update();}};
 return {scene,clock,e:encounter,f:facilities,rules,effects,logs,rows,gates,calls,shots,world,real};
}

check('registers only keys 1–3 once and preserves unrelated commands',()=>{
 const f=fixture(),effect={fire:()=>true};f.rules.registerEffect(4,effect);f.effects.register();assert.equal(f.rules.effects.size,4);
 assert.deepEqual([...f.rules.effects.keys()],[1,2,3,4]);assert.equal(f.rules.effects.get(4),effect);
});
check('nearest available turret is selected using the actual Boss position',()=>{
 const f=fixture(),original=[...f.f.turrets];f.rules.open();assert(f.rules.fire(1));assert.equal(f.rules.power,80);
 assert.equal(f.f.turrets[1].model.owner,'player');assert(f.f.turrets[1].automatic);assert.deepEqual(f.f.turrets,original);
 assert.deepEqual(f.rows.at(-1).data.params,{turretId:'nearest',durationMs:AUTO_TURRET.durationMs});
});
check('hijacked, linking, owned and ammunition-busy turrets are skipped',()=>{
 for(const blocked of [t=>t.model.owner='boss',t=>t.model.state='linking',t=>t.model.owner='player',t=>t.model.remaining=6]){
  const f=fixture();blocked(f.f.turrets[1]);f.rules.open();assert(f.rules.fire(1));assert.equal(f.rows.at(-1).data.params.turretId,'other');
 }
});
check('an active turret does not impose a console-wide cooldown on a second idle device',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(1));assert(f.rules.fire(1));assert.equal(f.rules.power,60);
 assert.deepEqual(f.rows.filter(row=>row.name==='console-key-fire').map(row=>row.data.params.turretId),['nearest','other']);
});
check('automatic fire reuses native eight-second lease and half-power shots',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(1));f.f.playerTurret.update(.001);assert.deepEqual(f.shots,[{id:'nearest',firepower:.5}]);
 assert.equal(f.f.turrets[1].playerUntil,8000);f.world(7999);assert.equal(f.f.turrets[1].model.owner,'player');
 f.world(1);f.f.playerTurret.update(0);assert.equal(f.f.turrets[1].model.owner,null);assert(!f.f.turrets[1].automatic);
});
check('read-only availability never boosts, sorts, starts or extends device leases',()=>{
 const f=fixture();f.scene.westValves={turretMultiplier:()=>2};const t=f.f.turrets[0];t.model.owner='player';t.playerUntil=t.powerUntil=5000;t.valveLeaseBoosted=false;
 const state=JSON.stringify(f.f.turrets);for(let n=0;n<20;n++){f.rules.snapshot();f.effects.update();}
 assert.equal(JSON.stringify(f.f.turrets),state);assert.equal(f.calls.length,0);assert.equal(f.logs.length,0);
});
check('a naturally expired automatic lease can reuse the nearest turret without a console cooldown',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(1));const t=f.f.turrets[1];assert.equal(t.model.remaining,Infinity);
 f.world(8000);f.f.playerTurret.update(0);assert.equal(t.model.remaining,0);assert.equal(t.model.owner,null);assert(f.rules.availability(1).enabled);
 assert(f.rules.fire(1));assert.equal(f.rules.power,60);assert.equal(t.playerUntil,16000);assert.equal(t.model.owner,'player');assert.equal(f.rows.filter(row=>row.name==='console-key-fire').at(-1).data.params.turretId,t.id);
});
check('finishing a finite hijacked ammunition lease also clears its busy marker',()=>{
 const f=fixture(),t=f.f.turrets[1];t.model.owner='boss';t.model.state='hijacked';t.model.remaining=6;t.model.finish();
 assert.equal(t.model.remaining,0);assert.equal(t.model.owner,null);assert.equal(t.model.phase,'idle');assert(f.rules.availability(1).enabled);
});
check('existing valve boost is reported as the real device lease without a second duration rule',()=>{
 const f=fixture();f.scene.westValves={turretMultiplier:()=>2};f.rules.open();assert(f.rules.fire(1));
 assert.equal(f.rows.at(-1).data.params.durationMs,16000);assert.equal(f.f.turrets[1].playerUntil,16000);
});
check('turret busy countdown reads the remaining world lease, including bullet time and pause',()=>{
 const f=fixture();for(const t of f.f.turrets){t.model.owner='player';t.playerUntil=t.powerUntil=8000;}
 f.rules.open();f.real(1000);near(f.rules.availability(1).remainingMs,7800);
 f.scene.overviewOpen=true;f.real(1000);near(f.effects.turretState().remainingMs,7800);near(f.rules.availability(1).remainingMs,7800);assert(!f.rules.availability(1).enabled);f.scene.overviewOpen=false;f.clock.advance(0,0);near(f.rules.availability(1).remainingMs,7800);
 f.world(7800);assert.equal(f.rules.availability(1).remainingMs,0);assert(!f.rules.availability(1).enabled);
 for(const t of f.f.turrets)t.model.finish();assert(f.rules.availability(1).enabled);
});
check('rejected turret start neither consumes power nor emits successful fire',()=>{
 const f=fixture();f.f.startValveTurret=()=>null;f.rules.open();assert(!f.rules.fire(1));assert.equal(f.rules.power,100);assert(!f.rows.some(row=>row.name==='console-key-fire'));
});
check('EMP uses native interrupt and exactly one environment hit, without direct energy damage',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(2));assert.equal(f.rules.power,30);assert.equal(f.e.stunUntil,3000);assert.equal(f.e.nextAttack,3400);
 assert.equal(f.e.action,null);assert.equal(f.e.demolition,null);assert.equal(f.e.hits,1);assert.equal(f.e.energy.environmentHits,1);assert.equal(f.e.energy.remaining,1);
 assert.deepEqual(f.rows.at(-1).data.params,{stunMs:3000});assert.equal(f.logs.filter(row=>row.kind==='environment-energy-hit').length,1);
 const hit=f.logs.find(row=>row.kind==='environment-energy-hit');assert.equal(hit.source,'console-emp');assert.equal(hit.playerAttack,true);assert.equal(hit.consoleId,'live-console');
 assert(f.calls.some(row=>Array.isArray(row)&&row[0]==='decoy'&&row[1]==='console-emp'&&row[2].playerAttack));
});
check('berserk retains weapons and halves EMP stun without enabling route effects',()=>{
 const f=fixture();f.e.energy.phase='berserk';f.rules.open();assert(f.rules.availability(1).enabled);assert(f.rules.fire(2));
 assert.equal(f.e.stunUntil,1500);assert.equal(f.rows.at(-1).data.params.stunMs,1500);assert.equal(f.rules.availability(3).status,'rage');assert(!f.rules.fire(3));
});
check('EMP cannot extend any existing stun lease and has no extra cooldown when it expires',()=>{
 const f=fixture();f.e.stunUntil=1700;f.rules.open();assert(!f.rules.fire(2));assert.equal(f.rules.power,100);assert.equal(f.e.stunUntil,1700);
 f.real(1000);near(f.rules.availability(2).remainingMs,1500);f.world(1500);assert(f.rules.availability(2).enabled);
 assert(f.rules.fire(2));assert.equal(f.e.stunUntil,4700);
});
check('EMP never resets right-tower charge, powered turrets or player state',()=>{
 const f=fixture(),t=f.f.turrets[0];t.model.owner='boss';t.model.state='hijacked';t.model.remaining=4;t.powerUntil=12000;
 f.scene.towerCharge={progress:5,platforms:[{charged:true}]};f.scene.player.hp=850;const before=JSON.stringify({turret:t,tower:f.scene.towerCharge,player:f.scene.player});
 f.rules.open();assert(f.rules.fire(2));assert.equal(JSON.stringify({turret:t,tower:f.scene.towerCharge,player:f.scene.player}),before);
});
check('EMP interruption preserves released support bombs and bullets',()=>{
 const f=fixture(),bomb={id:'released',sprite:visual()},bullet={id:'released',sprite:visual()},lock=visual();
 const support=Object.assign(Object.create(FullPortSupport.prototype),{s:f.scene,e:f.e,action:{id:'casting',kind:'drones',locks:[{sprite:lock}]},bombs:[bomb],bullets:[bullet],effects:[],casts:new Set(['released']),fx:visual(),label:visual()});
 f.e.damage={clearCast(){throw Error('released cast incorrectly cleared');}};f.e.pressure.cancel=reason=>support.cancel(reason);
 f.rules.open();assert(f.rules.fire(2));assert.equal(support.action,null);assert(lock.destroyed);assert.deepEqual(support.bombs,[bomb]);assert.deepEqual(support.bullets,[bullet]);assert(!bomb.sprite.destroyed&&!bullet.sprite.destroyed);
});
check('EMP preserves already placed revealed, armed and triggered airspace mines',()=>{
 const f=fixture(),mines=['revealed','armed','triggered'].map(stage=>({stage,sprite:visual(),label:visual()}));
 const air=Object.assign(Object.create(FullPortAirspace.prototype),{s:f.scene,e:f.e,action:{kind:'casting'},mines:[...mines],effects:[],cast:{id:'released'},draw(){},remove(m){m.sprite.destroy();this.mines.splice(this.mines.indexOf(m),1);}});
 f.e.pressure.cancel=reason=>air.cancel(reason);f.rules.open();assert(f.rules.fire(2));assert.equal(air.action,null);assert.deepEqual(air.mines,mines);assert(mines.every(m=>!m.sprite.destroyed));
});
check('EMP cannot act during inspection, defeat or a noncombat energy phase',()=>{
 for(const alter of [f=>f.scene.inspection=true,f=>f.e.result='defeat',f=>f.e.energy.phase='scan']){
  const f=fixture();f.rules.open();alter(f);assert(!f.rules.fire(2));assert.equal(f.rules.power,100);assert.equal(f.e.hits,0);assert.equal(f.e.stunUntil,0);
 }
});
check('default power activates only the three approved native routes for 15 battery',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(3));assert.equal(f.rules.power,85);assert(f.f.gDone);assert.equal(f.f.gRemaining,G_POWER_SECONDS);
 assert(f.f.shuttle.active);assert(f.f.shuttle.body.body.enable);assert(f.scene.arena.platformRects.includes(f.f.shuttle.values));
 assert(f.f.lifts.every(l=>l.target===2&&l.phase==='calling'));assert.deepEqual(f.rows.at(-1).data.params,{routes:['g','lifts','shuttle'],durationMs:G_POWER_SECONDS*1000});
});
check('subset route selection is canonical and duplicate routes never overcharge',()=>{
 const f=fixture(),routes=['shuttle','g','g'];f.rules.open();assert(f.rules.fire(3,{routes}));assert.equal(f.rules.power,90);
 assert.deepEqual(routes,['shuttle','g','g']);assert.deepEqual(f.rows.at(-1).data.params,{routes:['g','shuttle'],durationMs:G_POWER_SECONDS*1000});
 assert(f.f.lifts.every(l=>l.target===null));
});
check('unconfirmed stabilize, empty, unknown or malformed routes cannot act or consume battery',()=>{
 for(const params of [{routes:['stabilize']},{routes:['g','stabilize']},{routes:[]},{routes:['train']},{routes:null},{routes:'g'},{holdMs:4500},null,[]]){
  const f=fixture();assert(!f.effects.powerPort(params));f.rules.open();if(params!==null)assert(!f.rules.fire(3,params));
  assert.equal(f.rules.power,100);assert(!f.f.gDone&&!f.f.shuttle.active);assert(f.f.lifts.every(l=>l.target===null));
 }
});
check('tap commands reject unconfirmed hold parameters without altering native values',()=>{
 const f=fixture();f.rules.open();for(const key of [1,2])assert(!f.rules.fire(key,{holdMs:4500}));
 assert.equal(f.rules.power,100);assert.equal(f.e.stunUntil,0);assert(f.f.turrets.every(t=>!t.automatic));
});
check('G power counts down on its existing world duration and cannot be extended while active',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(3,{routes:['g']}));assert.equal(f.rules.power,95);
 f.world(5000);f.f.updatePower(5);assert.equal(f.rules.availability(3,{routes:['g']}).remainingMs,85000);
 assert(!f.rules.fire(3,{routes:['g']}));assert.equal(f.f.gRemaining,85);assert.equal(f.rules.power,95);
 f.world(85000);f.f.updatePower(85);assert(!f.f.gDone);assert(f.rules.availability(3,{routes:['g']}).enabled);
});
check('a requested busy route rejects the whole batch without starting other routes',()=>{
 const f=fixture();f.f.lifts[0].phase='calling';f.f.lifts[0].target=1;f.rules.open();assert(!f.rules.fire(3));
 assert.equal(f.rules.power,100);assert(!f.f.gDone&&!f.f.shuttle.active);assert.equal(f.f.lifts[0].target,1);assert.equal(f.f.lifts[1].target,null);
});
check('every native busy lift phase or occupant prevents a reset',()=>{
 const cases=[...['call-closing','calling','closing','riding','opening','unloading','sealing'].map(phase=>l=>l.phase=phase),l=>l.passenger=true,l=>l.jetDriven=true,l=>l.awaitingChoice=true];
 for(const alter of cases){const f=fixture();f.f.gDone=true;f.f.gRemaining=75;const l=f.f.lifts[0];l.target=1;alter(l);const before=structuredClone(l);
  f.rules.open();assert(!f.rules.fire(3,{routes:['lifts']}));assert.deepEqual(l,before);assert.equal(f.rules.power,100);
 }
});
check('lift busy time is measured from native travel speed and door progress',()=>{
 const f=fixture(),l=f.f.lifts[0];f.f.gDone=true;l.phase='call-closing';l.door=.5;l.target=1;
 near(f.rules.availability(3,{routes:['lifts']}).remainingMs,(4400-1200)/LIFT_SPEED*1000+1.5*LIFT_DOOR_SECONDS*1000);
 l.phase='opening';l.y=4400;l.door=.25;near(f.rules.availability(3,{routes:['lifts']}).remainingMs,.75*LIFT_DOOR_SECONDS*1000);
});
check('lift-only selection refuses an unpowered required lift without silently activating G',()=>{
 const f=fixture();f.rules.open();assert(!f.rules.fire(3,{routes:['lifts']}));assert.equal(f.rules.power,100);assert(!f.f.gDone);assert(f.f.lifts.every(l=>l.target===null));
});
check('remote lift calls choose the original stop nearest the actual player feet',()=>{
 const f=fixture();f.f.gDone=true;const original=f.f.lifts.map(l=>[...l.ys]);f.rules.open();f.scene.player.body.bottom=4600;
 // Panel proximity was already established; feet now represent the actual live caller.
 assert(f.rules.fire(3,{routes:['lifts']}));assert.equal(f.rules.power,95);assert(f.f.lifts.every(l=>l.target===1&&l.y===1200));
 assert.deepEqual(f.f.lifts.map(l=>l.ys),original);for(const l of f.f.lifts){advanceLift(l,(4400-1200)/LIFT_SPEED);advanceLift(l,LIFT_DOOR_SECONDS);assert.equal(l.y,4400);assert.equal(l.phase,'open');}
});
check('destroyed shuttle restores its original body and original collision data once',()=>{
 const f=fixture(),a=f.f.shuttle,values=a.values,body=a.body;f.rules.open();assert(f.rules.fire(3,{routes:['shuttle']}));
 assert.equal(f.rules.power,95);assert.equal(a.body,body);assert.equal(a.values,values);assert.equal(a.sprite.alpha,1);assert.equal(f.scene.arena.platformRects.filter(r=>r===values).length,1);
 const syncs=f.calls.filter(row=>row==='sync').length;assert(!f.rules.fire(3,{routes:['shuttle']}));assert.equal(f.calls.filter(row=>row==='sync').length,syncs);assert.equal(f.rules.power,95);
});
check('missing shuttle body or sprite prevents partial G/lift effects',()=>{
 for(const breakShuttle of [a=>delete a.body,a=>delete a.sprite]){const f=fixture();breakShuttle(f.f.shuttle);f.rules.open();assert(!f.rules.fire(3));assert(!f.f.gDone);assert(f.f.lifts.every(l=>l.target===null));assert.equal(f.rules.power,100);}
});
check('insufficient power and offline console never run native device commands',()=>{
 const f=fixture();f.rules.open();f.rules.power=14;assert(!f.rules.fire(3));assert(!f.f.gDone);f.rules.power=100;f.rules.setOffline(1000);assert(!f.rules.fire(1));assert(!f.rules.fire(2));assert(!f.rules.fire(3));
 assert.equal(f.e.hits,0);assert(f.f.turrets.every(t=>!t.automatic));assert.equal(f.rules.power,100);
});
check('successful effects publish exactly one shared key-fire event with both clocks',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(3,{routes:['g']}));const rows=f.rows.filter(row=>row.name==='console-key-fire');assert.equal(rows.length,1);
 const {data}=rows[0];assert.equal(data.key,3);assert.equal(data.cost,5);assert.equal(data.consoleId,'live-console');assert.equal(data.source,'core');assert.equal(data.previewData,false);assert.equal(data.worldMs,0);assert.equal(data.uiMs,0);
 assert.deepEqual(data.params,{routes:['g'],durationMs:90000});assert.equal(f.logs.filter(row=>row.kind==='console-key-fire').length,1);
});
check('effect disposal leaves active devices and replacement registrations intact',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(1));assert(f.rules.fire(3,{routes:['g']}));const replacement={fire:()=>true};f.rules.registerEffect(1,replacement);f.rules.registerEffect(4,replacement);
 f.effects.destroy();f.effects.destroy();assert.equal(f.rules.effects.get(1),replacement);assert.equal(f.rules.effects.get(4),replacement);assert(!f.rules.effects.has(2)&&!f.rules.effects.has(3));
 assert.equal(f.f.turrets[1].playerUntil,8000);assert(f.f.gDone);assert.equal(f.f.gRemaining,90);assert(!f.effects.startTurret({}));
});
check('shutdown unregisters cleanly without a second timer or cooldown reset',()=>{
 const f=fixture();f.rules.open();assert(f.rules.fire(2));f.scene.events.emit('shutdown');assert(f.effects.destroyed);assert(f.rules.destroyed);
 assert.equal(f.e.stunUntil,3000);assert.equal(f.scene.events.listenerCount('shutdown'),0);assert.equal(f.rules.effects.size,0);
});
assert.equal(CONSOLE_TUNING.emp.stunMs,3000);assert.equal(CONSOLE_TUNING.emp.rageFactor,.5);
console.log(`PASS ${passed} console power effect checks`);
