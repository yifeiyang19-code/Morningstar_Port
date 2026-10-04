import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Engine from '../src/Systems/full-port/FullPortEngineHeatState.js';
import Application,{composeThermalSample,globalHeatScope,globalHeatSource} from '../src/Systems/full-port/FullPortThermalApplication.js';
import Energy from '../src/Systems/full-port/FullPortEnergy.js';
import Airflow from '../src/Systems/full-port/FullPortEngineAirflow.js';
import ConsoleEnvironment from '../src/Systems/full-port/FullPortConsoleEnvironmentEffects.js';
import {WORLD,REGIONS} from '../src/Systems/full-port/regions/shared.js';
import {EngineHeatStudy} from '../src/Systems/port-mechanisms/EngineHeat.js';
const data=JSON.parse(readFileSync(new URL('./fixtures/engine-five-zone-approved.json',import.meta.url)));
let count=0;const check=(name,run)=>{try{run();count++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const P={x:19000,y:7500},S1={x:14000,y:7500},S2={x:16000,y:5500},S3={x:13000,y:5000};
const constant=q=>({temperatureAt:()=>q,cuts:()=>[]}),idle=constant(0);
const actor=(id,role,body,from)=>({id,role,body,from});
const ready=()=>{const engine=new Engine(data);engine.press('start');engine.press('safety');engine.update(22000);return new Application(engine);};
const row=(app,id='boss')=>app.snapshot().records.find(r=>r.id===id);
const engineEvents=events=>events.filter(e=>e.kind==='engine-boss-dissipation');
const globalEvents=events=>events.filter(e=>e.kind==='global-heat-environment-hit');
const dotEvents=events=>events.filter(e=>e.kind==='thermal-player-dot');
const route=(energy,events)=>{for(const e of events)if(e.kind==='engine-boss-dissipation')energy.addHeatDrainBonus(e.addedRate);else if(e.kind==='global-heat-environment-hit')energy.environmentHit();};
const scope=globalHeatScope({width:WORLD.width,height:WORLD.height,underground:REGIONS.filter(r=>['underWest','underEast'].includes(r.id)).map(r=>r.bounds)});

check('formal adapter rejects legacy, preserving its original seconds model unchanged',()=>{
    const old=new EngineHeatStudy();assert.throws(()=>new Application(old),/v3/);old.press('start');old.press('safety');old.update(14);assert.equal(old.phase,'hot');old.update(4);assert.equal(old.phase,'cooling');old.update(16);assert.equal(old.phase,'idle');
});
check('adapter cannot start on a model with a parallel credited exposure ledger',()=>{
    const engine=new Engine(data);engine.press('start');engine.press('safety');engine.update(22000);engine.update(1,{tracks:[{id:'boss',from:P,to:P}]});assert.throws(()=>new Application(engine),/exclusively/);
});
check('equal q picks engine exactly as existing code, without global double effects',()=>{
    const app=ready(),sample=composeThermalSample(app.engine.sample(P),1);assert.equal(sample.source,'engine');near(sample.speed,.1);assert.equal(sample.damageRate,50);assert.equal(sample.intervalMs,1500);
});
check('engine-dominant P gives one slowdown, one player DoT, and only engine bonus',()=>{
    const app=ready(),e=new Energy();const result=app.update(3000,{global:constant(.7),actors:[actor('player','player',P),actor('boss','boss',P)]});
    assert.equal(result.samples.length,2);near(result.samples[0].speed,.1);assert.equal(dotEvents(result.events).length,12);near(dotEvents(result.events).reduce((s,x)=>s+x.amount,0),150);
    assert.equal(engineEvents(result.events).length,2);assert.equal(globalEvents(result.events).length,0);route(e,result.events);near(e.heatDrainBonus,.04);assert.equal(e.environmentHits,0);assert.equal(e.remaining,1);
    assert.equal(app.engine.snapshot().ledgers.length,0);
});
check('global-dominant heat does not concurrently pay the engine S3 rate',()=>{
    const app=ready(),e=new Energy(),result=app.update(3000,{global:constant(.9),actors:[actor('player','player',S3),actor('boss','boss',S3)]});
    near(result.samples[0].speed,.19);assert.equal(dotEvents(result.events).length,12);assert.equal(engineEvents(result.events).length,0);assert.equal(globalEvents(result.events).length,1);
    route(e,result.events);near(e.heatDrainBonus,0);assert.equal(e.environmentHits,1);near(e.drainMultiplier,1.025);
});
check('secondary engine has no player damage when it is the candidate dominant source',()=>{
    const app=ready(),result=app.update(1000,{global:constant(.7),actors:[actor('player','player',S1),actor('boss','boss',S1)]});
    assert.equal(result.samples[0].source,'engine');near(result.samples[0].speed,.4);assert.equal(dotEvents(result.events).length,0);assert.equal(globalEvents(result.events).length,0);assert.equal(engineEvents(result.events).length,0);
});
check('a stronger global source restores its legal damage instead of leaking a secondary no-damage rule',()=>{
    const app=ready();app.update(27000,{global:idle,actors:[]}); // S1 .30, below global .7.
    const result=app.update(500,{global:constant(.7),actors:[actor('player','player',S1)]});assert.equal(result.samples[0].source,'global');assert.equal(dotEvents(result.events).length,2);near(dotEvents(result.events)[0].amount,12.5);
});
check('source changes retain player250ms remainder and never restart or duplicate DoT',()=>{
    const app=ready();const first=app.update(200,{global:idle,actors:[actor('player','player',P)]});assert.equal(dotEvents(first.events).length,0);near(row(app,'player').remainderMs,200);
    const next=app.update(50,{global:constant(.9),actors:[actor('player','player',S3, S3)]});assert.equal(dotEvents(next.events).length,1);near(row(app,'player').remainderMs,0);
});
check('P remainder1000 enters global and settles only the new3000ms cadence',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});near(row(app).remainderMs,1000);
    const result=app.update(2000,{global:constant(.9),actors:[actor('boss','boss',S3,S3)]});assert.equal(globalEvents(result.events).length,1);assert.equal(engineEvents(result.events).length,0);near(row(app).remainderMs,0);
});
check('global remaining4500 is impossible but S3 remaining4500 enters shorterP instantly',()=>{
    const app=ready();app.update(4500,{global:idle,actors:[actor('boss','boss',S3)]});near(row(app).remainderMs,4500);
    const result=app.update(0,{global:idle,actors:[actor('boss','boss',P,P)]});assert.equal(engineEvents(result.events).length,3);assert.equal(globalEvents(result.events).length,0);near(row(app).remainderMs,0);
});
check('global remaining2000 enters P and immediately settles once, retaining500',()=>{
    const app=ready();app.update(2000,{global:constant(.9),actors:[actor('boss','boss',S3)]});near(row(app).remainderMs,2000);
    const result=app.update(0,{global:constant(.7),actors:[actor('boss','boss',P,P)]});assert.equal(engineEvents(result.events).length,1);near(row(app).remainderMs,500);
});
check('dominant warmS1 pauses shared carry rather than making global or engine hits',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});const result=app.update(5000,{global:constant(.7),actors:[actor('boss','boss',S1,S1)]});
    near(row(app).remainderMs,1000);assert.equal(globalEvents(result.events).length+engineEvents(result.events).length,0);
});
check('cooling a currently counting source below65 percent clears carry',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});app.update(17000,{global:idle,actors:[actor('boss','boss',S1,S1)]});
    app.update(1,{global:constant(.64),actors:[actor('boss','boss',P,P)]});near(row(app).remainderMs,0);
});
check('a real trajectory gap clears carry even when both endpoints are warm',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',{x:18300,y:7500})]});
    app.update(1000,{global:idle,actors:[actor('boss','boss',{x:17000,y:7500},{x:18300,y:7500})]});near(row(app).remainderMs,0);
});
check('ending weakerengine must not erase an ongoing global dominant ledger',()=>{
    const engine=new Engine(data);engine.press('start');engine.press('safety');engine.update(63000);const app=new Application(engine);
    const result=app.update(2000,{global:constant(.9),actors:[actor('boss','boss',S3)]});assert.equal(globalEvents(result.events).length,0);near(row(app).remainderMs,2000);
    const next=app.update(1000,{global:constant(.9),actors:[actor('boss','boss',S3)]});assert.equal(globalEvents(next.events).length,1);assert.equal(app.engine.phase,'idle');near(row(app).remainderMs,0);
});
check('actual console curve and scope equal the existing pure device readings',()=>{
    const scene={clocks:{worldNow:0},events:{once(){},off(){}}};const c=new ConsoleEnvironment(scene,{emit(){}});
    c.heat={startedAt:0,riseMs:8000,holdMs:6000,coolMs:10000,peak:.7,durationMs:24000,endsAt:24000};const source=globalHeatSource(c.heat,scope);
    for(const at of [0,2000,8000,14000,20000,24000]){scene.clocks.worldNow=at;for(const point of [P,S3,{x:3000,y:7400},{x:30500,y:7400}])near(source.temperatureAt({...point,width:0,height:0},at),c.temperatureAt({...point,width:0,height:0}));}
});
check('global heating crosses65 percent once and counts exact hot milliseconds',()=>{
    const engine=new Engine(data),app=new Application(engine),source=globalHeatSource({startedAt:0,riseMs:8000,holdMs:6000,coolMs:10000,peak:.7},scope);
    const result=app.update(24000,{global:source,actors:[actor('boss','boss',P)]}),events=globalEvents(result.events);assert.equal(events.length,2);assert.equal(engineEvents(result.events).length,0);
    near(events[0].worldMs,8000*.65/.7+3000);near(events[1].worldMs,8000*.65/.7+6000);near(row(app).remainderMs,0);
});
check('a changing dominant source in one large frame equals independent split frames',()=>{
    const large=ready(),small=ready(),source=globalHeatSource({startedAt:22000,riseMs:8000,holdMs:6000,coolMs:10000,peak:.9},scope),big=[],little=[];
    big.push(...large.update(24000,{global:source,actors:[actor('boss','boss',S3),actor('player','player',S3)]}).events);
    for(let i=0;i<480;i++)little.push(...small.update(50,{global:source,actors:[actor('boss','boss',S3),actor('player','player',S3)]}).events);
    for(const picker of [engineEvents,globalEvents,dotEvents])assert.equal(picker(big).length,picker(little).length);
    near(row(large).remainderMs,row(small).remainderMs);near(row(large).totalEngineBonus,row(small).totalEngineBonus);near(row(large,'player').remainderMs,row(small,'player').remainderMs);
});
check('worldpause orM retains ledgers while returning cleanup only and no effects',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});const before=app.snapshot();const result=app.update(100000,{global:constant(.9),paused:true,actors:[actor('boss','boss',{x:0,y:0})]});
    assert.deepEqual(app.snapshot(),before);assert.equal(result.events.length,0);assert.equal(result.samples.length,0);assert.deepEqual(result.cleanupActorIds,['boss']);
});
check('inspection advances machinery but clears combat sampling and teleport history',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});app.update(1000,{global:idle,inspection:true,actors:[actor('boss','boss',{x:0,y:0})]});assert.equal(app.engine.worldMs,24000);assert.equal(app.snapshot().records.length,0);
    const result=app.update(50,{global:idle,actors:[actor('boss','boss',S3)]});assert.equal(result.events.length,0);near(row(app).remainderMs,50);assert.deepEqual(row(app).previous,{...S3,width:0,height:0,enable:true});
});
check('inspection clears only transient carry while permanent bonus event totals stay cumulative',()=>{
    const app=ready();const first=app.update(1500,{global:idle,actors:[actor('boss','boss',P)]});near(engineEvents(first.events)[0].totalRate,.02);
    app.update(0,{global:idle,inspection:true});assert.equal(app.snapshot().records.length,0);near(app.snapshot().totalBonuses[0].amount,.02);
    const second=app.update(1500,{global:idle,actors:[actor('boss','boss',P)]});near(engineEvents(second.events)[0].totalRate,.04);
    app.update(0,{global:idle,combatEnabled:false});const third=app.update(1500,{global:idle,actors:[actor('boss','boss',P)]});near(engineEvents(third.events)[0].totalRate,.06);
    app.destroy();assert.equal(app.snapshot().totalBonuses.length,0);assert.equal(ready().snapshot().totalBonuses.length,0);
});
check('sample output retains engineS2 airborne120 even while global is dominant',()=>{
    const app=ready();app.update(20000,{global:idle,actors:[]});const result=app.update(0,{global:constant(.9),actors:[{...actor('boss','boss',S2),airborne:true}]});
    assert.equal(result.samples[0].source,'global');assert.equal(result.samples[0].upwardAcceleration,120);const grounded=app.update(0,{global:constant(.9),actors:[{...actor('boss','boss',S2),airborne:false}]});assert.equal(grounded.samples[0].upwardAcceleration,0);
});
check('actual candidate energy receives heatrate and environment hits exclusively, without backdating',()=>{
    const app=ready(),e=new Energy();e.update(3000);const result=app.update(3000,{global:constant(.7),actors:[actor('boss','boss',P)]});route(e,result.events);
    near(e.remaining,1-3000/720000);near(e.heatDrainBonus,.04);assert.equal(e.environmentHits,0);e.update(1000);near(e.remaining,1-3000/720000-1000*1.04/720000);
});
check('berserk ignores any engine bonus and preserves its full60000worldms lease',()=>{
    const e=new Energy();e.update(720000);e.update(3000);assert.equal(e.phase,'berserk');const app=ready();route(e,app.update(3000,{global:idle,actors:[actor('boss','boss',P)]}).events);
    near(e.heatDrainBonus,0);assert.equal(e.emergencyRemaining,60000);
});
check('airflow lifecycle uses the candidate owner once and never mutates jump or velocity',()=>{
    const body={enable:true,allowGravity:true,gravity:{y:1125},acceleration:{x:0,y:7},velocity:{x:100,y:-1025},jumps:1};const before=structuredClone(body),air=new Airflow({physics:{world:{gravity:{y:900}}}}),app=ready();
    const result=app.update(0,{global:idle,actors:[{...actor('player','player',S2),airborne:true}]});assert(air.apply(body,result.samples[0].upwardAcceleration));assert.equal(body.acceleration.y,-113);assert.deepEqual(body.gravity,before.gravity);assert.deepEqual(body.velocity,before.velocity);assert.equal(body.jumps,1);
    app.destroy();air.destroy();assert.equal(body.acceleration.y,7);assert.equal(air.owners.size,0);
});
check('Rshutdown clears transient application and cannot reuse old ledger or emit effects',()=>{
    const app=ready();app.update(1000,{global:idle,actors:[actor('boss','boss',P)]});assert.deepEqual(app.destroy(),['boss']);assert.equal(app.snapshot().records.length,0);
    assert.equal(app.update(1000,{global:idle,actors:[actor('boss','boss',P)]}).events.length,0);const fresh=ready();assert.equal(fresh.snapshot().records.length,0);
});
check('multiobject same-source ledgers and only-read snapshots are independent',()=>{
    const app=ready(),actors=[actor('b1','boss',P),actor('b2','boss',P),actor('player','player',P)];app.update(1000,{global:idle,actors});const before=app.snapshot();for(let i=0;i<100;i++)app.snapshot();assert.deepEqual(app.snapshot(),before);
    const result=app.update(500,{global:idle,actors:[...actors].reverse()});assert.equal(engineEvents(result.events).length,2);near(row(app,'b1').totalEngineBonus,.02);near(row(app,'b2').totalEngineBonus,.02);assert.equal(dotEvents(result.events).length,2);
});
check('bad actors or repeated ids are rejected without consuming world time',()=>{
    const app=ready(),before=app.snapshot();assert.throws(()=>app.update(50,{global:idle,actors:[actor('x','boss',P),actor('x','boss',P)]}),/unique/);assert.deepEqual(app.snapshot(),before);
});
console.log(`PASS thermal application ${count} pure checks; source arbitration remains a recommended interpretation, no browser acceptance`);
