import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortConsoleRules,{CONSOLE_TUNING} from '../src/Systems/full-port/FullPortConsoleRules.js';
import FullPortConsoleEnvironmentEffects from '../src/Systems/full-port/FullPortConsoleEnvironmentEffects.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import {heatTuning} from '../src/Systems/port-mechanisms/EngineHeat.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const equal=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const bodyAt=(x,feet)=>({enable:true,x:x-17,y:feet-70,width:34,height:70,center:{x,y:feet-35},bottom:feet,velocity:{x:0,y:0},setVelocityX(value){this.velocity.x=value;}});
function fixture(config){
 const rows=[],places=[],events=new EventEmitter(),body=bodyAt(30480,7808),boss={active:true,body:bodyAt(24000,6272)};
 const layout={underEastControlRoom:{console:{id:'live-console',x:30480,y:7808}}};
 if(config!==undefined)layout.consolePortals=config;
 const scene={ready:true,inspection:false,events,time:{now:0},layout,player:{active:true,body},boss,facilities:{},controlsLocked:false,
  encounter:{clock:0,energy:{phase:'normal',routeInteractionsLocked:false},log(){}},
  playerController:{directionalDash:{interrupt(){}},blinkAbility:{interrupt(){}}},
  place(actor,x,feet){places.push({actor,x,y:feet});Object.assign(actor.body,bodyAt(x,feet));}};
 const clock=new FullPortTime(scene,{install:false}),rules=new FullPortConsoleRules(scene);scene.consoleRules=rules;
 const effects=new FullPortConsoleEnvironmentEffects(scene,rules).register();
 for(const name of ['console-heat-start','console-heat-end','console-portal-open','console-portal-pass','console-portal-close','console-key-fire','console-key-reject'])events.on(name,data=>rows.push({name,data}));
 const sync=()=>{scene.encounter.clock=clock.worldNow;rules.update();effects.update();};
 const world=ms=>{clock.worldNow+=ms;clock.uiNow+=ms;sync();};
 const real=ms=>{for(let left=ms;left>0;){const step=Math.min(left,20);clock.advance(0,step);sync();left-=step;}};
 const put=(x,feet)=>Object.assign(body,bodyAt(x,feet));
 const heat=params=>{assert(rules.open());assert(rules.fire(4,params));rules.close();};
 const gate=()=>{assert(rules.open());assert(rules.fire(5,{}));rules.close();};
 return {scene,clock,rules,effects,body,rows,places,world,real,put,heat,gate};
}

check('central tuning contains approved heat tiers and recommended gate timings',()=>{
 assert.deepEqual(CONSOLE_TUNING.portHeat.peaks,{low:.5,medium:.7,high:.9});
 assert.equal(CONSOLE_TUNING.portHeat.riseMs,8000);assert.equal(CONSOLE_TUNING.portHeat.holdMs,6000);assert.equal(CONSOLE_TUNING.portHeat.coolMs,10000);
 assert.equal(CONSOLE_TUNING.portHeat.highHoldMultiplier,2);assert.equal(CONSOLE_TUNING.gate.durationMs,30000);assert.equal(CONSOLE_TUNING.gate.reentryMs,1000);
 assert.equal(CONSOLE_TUNING.gate.width,120);assert.equal(CONSOLE_TUNING.gate.height,180);
});
check('register is idempotent and adds only heat and gate',()=>{
 const f=fixture();assert.deepEqual([...f.rules.effects.keys()],[4,5]);const first=f.rules.effects.get(4);f.effects.register();assert.equal(f.rules.effects.get(4),first);
});
check('default short heat costs 50 and emits exactly one real fire',()=>{
 const f=fixture();f.heat({});assert.equal(f.rules.power,50);
 assert.equal(f.rows.filter(r=>r.name==='console-key-fire').length,1);
 const heat=f.rows.find(r=>r.name==='console-heat-start').data;
 assert.equal(heat.tier,'medium');equal(heat.peak,.7);assert.equal(heat.durationMs,24000);
 const fire=f.rows.find(r=>r.name==='console-key-fire').data;assert.equal(fire.key,4);assert.equal(fire.cost,50);assert.equal(fire.params.tier,'medium');
});
check('medium heat rises, holds and cools continuously in world time',()=>{
 const f=fixture();f.heat({});f.world(4000);equal(f.effects.snapshot().heat.temperature,.35);assert.equal(f.effects.snapshot().heat.phase,'heating');
 f.world(4000);equal(f.effects.snapshot().heat.temperature,.7);assert.equal(f.effects.snapshot().heat.phase,'hot');
 f.world(6000);equal(f.effects.snapshot().heat.temperature,.7);assert.equal(f.effects.snapshot().heat.phase,'cooling');
 f.world(5000);equal(f.effects.snapshot().heat.temperature,.35);f.world(5000);equal(f.effects.snapshot().heat.temperature,0);assert.equal(f.effects.snapshot().heat.phase,'idle');
 assert.equal(f.rows.filter(r=>r.name==='console-heat-end').length,1);assert.equal(f.rows.find(r=>r.name==='console-heat-end').data.reason,'complete');
});
check('low heat costs 30 and remains below existing damage threshold',()=>{
 const f=fixture();f.heat({tier:'low'});assert.equal(f.rules.power,70);f.world(8000);equal(f.effects.snapshot().heat.temperature,.5);
 assert(f.effects.temperatureAt(bodyAt(2000,6272))<heatTuning.threshold);
});
check('high heat costs 70 and doubles hold time only',()=>{
 const f=fixture();f.heat({tier:'high'});assert.equal(f.rules.power,30);f.world(8000);equal(f.effects.snapshot().heat.temperature,.9);
 assert.equal(f.effects.snapshot().heat.holdMs,12000);assert.equal(f.effects.snapshot().heat.durationMs,30000);
 f.world(11999);assert.equal(f.effects.snapshot().heat.phase,'hot');f.world(1);assert.equal(f.effects.snapshot().heat.phase,'cooling');f.world(10000);assert.equal(f.effects.snapshot().heat.phase,'idle');
});
check('hot engine cabin may overlap port heat, underground regions never receive port heat',()=>{
 const f=fixture();f.heat({});f.world(8000);
 for(const body of [bodyAt(2000,6272),bodyAt(6000,6272),bodyAt(15000,6272),bodyAt(19000,7808),bodyAt(24000,6272),bodyAt(30000,6272),bodyAt(22800,128)])equal(f.effects.temperatureAt(body),.7);
 for(const body of [bodyAt(2000,7040),bodyAt(10000,7808),bodyAt(30480,7808)])equal(f.effects.temperatureAt(body),0);
 equal(f.effects.temperatureAt(null),0);equal(f.effects.temperatureAt({...bodyAt(2000,6272),enable:false}),0);equal(f.effects.temperatureAt(bodyAt(-50,6272)),0);
});
check('running heat reports real remaining world ms and rejects without battery cost',()=>{
 const f=fixture();f.heat({});f.world(2000);assert(f.rules.open());const before=f.rules.power;
 assert.equal(f.rules.availability(4).remainingMs,22000);assert.equal(f.rules.availability(4).status,'busy');assert(!f.rules.fire(4,{tier:'low'}));assert.equal(f.rules.power,before);
 assert.equal(f.rows.at(-1).data.reason,'busy');
});
check('heat can run again immediately after cooling ends, with no extra cooldown',()=>{
 const f=fixture();f.heat({tier:'low'});f.world(24000);assert(f.rules.open());assert(f.rules.availability(4).enabled);assert(f.rules.fire(4,{}));
 assert.equal(f.rows.filter(r=>r.name==='console-heat-start').length,2);assert.equal(f.rows.filter(r=>r.name==='console-heat-end').length,1);
});
check('invalid heat tier and insufficient battery never start heat',()=>{
 const f=fixture();assert(f.rules.open());assert(!f.rules.fire(4,{tier:'invalid'}));assert.equal(f.rules.power,100);assert.equal(f.effects.heat,null);
 f.rules.power=29;assert(!f.rules.fire(4,{tier:'low'}));assert.equal(f.rules.power,29);assert.equal(f.effects.heat,null);assert.equal(f.rows.at(-1).data.reason,'power');
});
check('heat rejects unimplemented precise fields and non-record parameters without cost or effects',()=>{
 for(const params of [null,[],['medium'],3,'medium',new Date(),{angle:0},{hold:true},{target:{x:100,y:100}},{tier:'medium',angle:0},{tier:undefined},{tier:null},Object.create({tier:'medium'})]){
  const f=fixture();assert(f.rules.open());assert(!f.effects.heatAvailability(params).enabled);assert.equal(f.effects.startHeat(params),false);
  assert(!f.rules.fire(4,params));assert.equal(f.rules.power,100);assert.equal(f.effects.heat,null);assert(!f.rows.some(row=>row.name==='console-heat-start'||row.name==='console-key-fire'));
 }
});
check('gate accepts only empty tap parameters, rejecting unknown fields without cost or effects',()=>{
 for(const params of [null,[],3,'tap',new Date(),{angle:0},{hold:true},{target:{x:100,y:100}},{durationMs:40000},{tier:'medium'},Object.create({angle:0})]){
  const f=fixture();assert(f.rules.open());assert(!f.effects.gateAvailability(params).enabled);assert.equal(f.effects.openGate(params),false);
  assert(!f.rules.fire(5,params));assert.equal(f.rules.power,100);assert.equal(f.effects.gate,null);assert(!f.rows.some(row=>row.name==='console-portal-open'||row.name==='console-key-fire'));
 }
});
check('console bullet time slows heat while panel power does not regenerate',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.fire(4,{}));f.real(10000);
 equal(f.clock.worldNow,2000);equal(f.effects.snapshot().heat.temperature,.175);equal(f.rules.power,50);assert.equal(f.rules.availability(4).remainingMs,22000);
});
check('state driver never applies separate damage, slow or environment hits',()=>{
 const f=fixture(),before=JSON.stringify(f.body);let calls=0;f.scene.encounter.hurt=()=>calls++;f.scene.encounter.environmentHit=()=>calls++;
 assert(f.effects.startHeat({tier:'high'}));f.world(10000);assert.equal(calls,0);assert.equal(f.places.length,0);assert.equal(JSON.stringify(f.body),before);
 assert.equal(f.scene.playerThermalSlow,undefined);
});
check('configured gate endpoints and id are copied without mutating layout geometry',()=>{
 const config={gateId:'towers',endpoints:{west:{x:2100,y:6272},east:{x:30200,y:6272}}},f=fixture(config),before=JSON.stringify(config);
 f.gate();assert.equal(f.rules.power,70);const gate=f.effects.snapshot().gate;
 assert.equal(gate.gateId,'towers');assert.deepEqual(gate.endpoints,config.endpoints);assert.equal(gate.durationMs,30000);assert.equal(gate.placeholder,false);assert.equal(JSON.stringify(config),before);
 gate.endpoints.west.x=0;assert.equal(f.effects.snapshot().gate.endpoints.west.x,2100);
 const fire=f.rows.find(r=>r.name==='console-key-fire').data;assert.equal(fire.key,5);assert.equal(fire.cost,30);assert.equal(fire.params.durationMs,30000);
});
check('missing map coordinates use explicitly marked configurable placeholder endpoints',()=>{
 const f=fixture();f.gate();assert.deepEqual(f.effects.snapshot().gate.endpoints,CONSOLE_TUNING.gate.fallback);assert.equal(f.effects.snapshot().gate.placeholder,true);
});
check('direct west/east config remains compatible, malformed provided coordinates refuse safely',()=>{
 const f=fixture({west:{x:2150,y:6272},east:{x:30400,y:6272}});f.gate();assert.equal(f.effects.snapshot().gate.endpoints.west.x,2150);
 for(const config of [{west:{x:2150,y:6272}},{west:{x:NaN,y:6272},east:{x:30400,y:6272}},{west:{x:-10,y:6272},east:{x:30400,y:6272}},{west:{x:2150,y:6272},east:{x:2150,y:6272}}]){
  const invalid=fixture(config);assert(invalid.rules.open());assert(!invalid.rules.fire(5,{}));assert.equal(invalid.rules.power,100);assert.equal(invalid.effects.gate,null);
 }
});
check('portal moves only player in both directions and emits destination center/feet coordinates',()=>{
 const f=fixture(),bossBefore=JSON.stringify(f.scene.boss);f.gate();f.put(2210,6272);f.effects.update();
 assert.equal(f.places.length,1);assert.equal(f.places[0].actor,f.scene.player);assert.equal(f.body.center.x,30400);assert.equal(f.body.bottom,6272);assert.equal(JSON.stringify(f.scene.boss),bossBefore);
 const pass=f.rows.find(r=>r.name==='console-portal-pass').data;assert.equal(pass.from,'west');assert.equal(pass.to,'east');assert.equal(pass.x,30400);assert.equal(pass.y,6272);
 f.world(1000);assert.equal(f.places.length,2);assert.equal(f.body.center.x,2210);assert.equal(f.rows.filter(r=>r.name==='console-portal-pass').at(-1).data.to,'west');
});
check('one second return protection uses world rather than real time',()=>{
 const f=fixture();f.gate();f.put(2210,6272);f.effects.update();assert.equal(f.places.length,1);
 f.clock.setBulletTime(true);f.real(4000);equal(f.clock.worldNow,800);assert.equal(f.places.length,1);f.real(1000);equal(f.clock.worldNow,1000);assert.equal(f.places.length,2);
});
check('portal ignores bodies merely nearby and never moves boss or projectiles',()=>{
 const f=fixture();f.gate();f.put(2350,6272);const bossBefore=JSON.stringify(f.scene.boss);f.effects.update();assert.equal(f.places.length,0);assert.equal(JSON.stringify(f.scene.boss),bossBefore);
});
check('inspection, paused world and other control ownership suppress portal passage',()=>{
 for(const block of [s=>s.inspection=true,s=>s.clocks.pause('test'),s=>s.controlsLocked=true,s=>s.consoleControlsLocked=true,s=>s.craneControlsLocked=true,s=>s.facilities.playerLift={},s=>s.facilities.playerTurret={active:true},s=>s.player.active=false,s=>s.player.body.enable=false,s=>s.ready=false,s=>s.gameOver=true,s=>s.encounter.result='win',s=>s.encounter.guardBreakUntil=500]){
  const f=fixture();f.gate();f.put(2210,6272);block(f.scene);f.effects.update();assert.equal(f.places.length,0);
 }
});
check('world pause freezes heat and gate expiry and emits no extra events',()=>{
 const f=fixture();f.heat({tier:'low'});f.gate();f.clock.pause('test');const before=JSON.stringify(f.effects.snapshot()),events=f.rows.length;f.real(5000);
 assert.equal(JSON.stringify(f.effects.snapshot()),before);assert.equal(f.rows.length,events);equal(f.clock.worldNow,0);
});
check('gate remains busy for its world duration then closes once, without extra cooldown',()=>{
 const f=fixture();f.gate();f.world(5000);assert.equal(f.rules.availability(5).remainingMs,25000);assert(f.rules.open());const before=f.rules.power;assert(!f.rules.fire(5,{}));assert.equal(f.rules.power,before);f.rules.close();
 f.world(25000);assert.equal(f.effects.snapshot().gate,null);assert.equal(f.rows.filter(r=>r.name==='console-portal-close').length,1);assert.equal(f.rows.find(r=>r.name==='console-portal-close').data.reason,'complete');
 assert(f.rules.open());assert(f.rules.availability(5).enabled);assert(f.rules.fire(5,{}));assert.equal(f.rows.filter(r=>r.name==='console-portal-open').length,2);
});
check('rage refuses gate without cost while heat remains usable',()=>{
 const f=fixture();f.scene.encounter.energy.phase='berserk';assert(f.rules.open());assert.equal(f.rules.availability(5).reason,'rage');assert(!f.rules.fire(5,{}));assert.equal(f.rules.power,100);assert(f.rules.fire(4,{}));assert.equal(f.rules.power,50);
});
check('already active effects survive transition, rage and scan until their own world deadline',()=>{
 const f=fixture();f.heat({tier:'low'});f.gate();f.scene.encounter.energy.canAttack=false;
 for(const phase of ['transition','berserk','scan']){
  f.scene.encounter.energy.phase=phase;f.scene.encounter.energy.routeInteractionsLocked=phase==='berserk';f.world(1000);
  assert(f.effects.gate);assert(f.effects.heat);assert.equal(f.effects.snapshot().gate.remainingMs,30000-f.clock.worldNow);
 }
 f.put(2210,6272);f.effects.update();assert.equal(f.places.length,1);assert.equal(f.body.center.x,30400);
});
check('environment events carry the rules identity and world/UI clock fields',()=>{
 const f=fixture();f.heat({tier:'low'});f.gate();f.put(2210,6272);f.effects.update();f.put(2500,6272);f.world(30000);
 for(const {data} of f.rows){assert.equal(data.consoleId,'live-console');assert.equal(data.source,'core');assert.equal(data.previewData,false);assert(Number.isFinite(data.worldMs));assert(Number.isFinite(data.uiMs));}
 assert.deepEqual(f.rows.filter(r=>r.name.startsWith('console-portal')).map(r=>r.name),['console-portal-open','console-portal-pass','console-portal-close']);
});
check('destroy cancels ongoing state once and unregisters only owned effects',()=>{
 const f=fixture();f.heat({tier:'low'});f.gate();const replacement={fire:()=>true};f.rules.registerEffect(4,replacement);f.effects.destroy();f.effects.destroy();f.effects.update();
 assert.equal(f.effects.heat,null);assert.equal(f.effects.gate,null);assert.equal(f.rules.effects.get(4),replacement);assert(!f.rules.effects.has(5));
 assert.equal(f.rows.filter(r=>r.name==='console-heat-end').length,1);assert.equal(f.rows.filter(r=>r.name==='console-portal-close').length,1);
 assert.equal(f.rows.find(r=>r.name==='console-heat-end').data.reason,'cancel');assert.equal(f.rows.find(r=>r.name==='console-portal-close').data.reason,'cancel');equal(f.effects.temperatureAt(bodyAt(2000,6272)),0);
});
check('shutdown clears active environment state and both registrations',()=>{
 const f=fixture();f.gate();f.scene.events.emit('shutdown');assert(f.effects.destroyed);assert.equal(f.effects.gate,null);assert.equal(f.rules.effects.size,0);assert.equal(f.scene.events.listenerCount('shutdown'),0);
});
check('encounter result cancels active effects and unregisters owned commands',()=>{
 const f=fixture();f.heat({tier:'low'});f.gate();f.scene.encounter.result='victory';f.effects.update();
 assert(f.effects.destroyed);assert.equal(f.effects.snapshot().gate,null);assert.equal(f.effects.snapshot().heat.temperature,0);assert.equal(f.rules.effects.size,0);
 assert.equal(f.rows.filter(r=>r.name==='console-portal-close').length,1);assert.equal(f.rows.filter(r=>r.name==='console-heat-end').length,1);
});

console.log(`PASS ${passed} console environment checks`);
