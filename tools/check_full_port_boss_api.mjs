import assert from 'node:assert/strict';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import FullPortBossAPI from '../src/Systems/full-port/FullPortBossAPI.js';
let passed=0;
const check=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
function fixture(){
 const log=[],starts=[],e={clock:10000,nextAttack:0,stunUntil:0,result:null,energy:{canAttack:true},canBossAttack:()=>true,log:(kind,data)=>log.push({kind,...data}),learning:{visible:()=>true,valveAvoidanceAt:()=>0}};
 const s=e.scene={inspection:false,clocks:{worldScale:1,worldPaused:false},events:{once(){},off(){}},boss:{body:{center:{x:0,y:0}}},facilities:{turrets:[]},bossTraversal:{consumeAttackReady(){starts.push('consume');}}};
 const p=e.pressure=Object.create(FullPortPressure.prototype);p.e=e;p.scene=s;p.nextScare=0;p.rotation=0;
 p.support={bombs:[],bullets:[],ready:{drones:0,suppression:0}};p.arsenal={ready:{slaughter:0,missiles:0}};p.skills={ready:{scavenger:0},fields:[]};p.prediction={ready:0};p.barrier={ready:0};
 for(const key of ['magnetic','anchorSweep','airspace','fracture','overpressure'])p[key]={readyAt:0};p.magnetic.hasDangerousFlights=()=>false;p.anchorSweep.hasDangerousFlights=()=>false;p.shaftJet={readyAt:0};
 p.rush={start(options){starts.push(options);p.action={kind:'scare',castId:'rush-fixture'};p.nextScare=e.clock+8000;return true;}};
 p.shaftJet.start=options=>{starts.push(options);p.shaftJet.action={id:'shaft-fixture'};return true;};
 p.attackCandidates=()=>[
  ['scare',()=>true,()=>p.rush.start(),()=>true],
  ['shaftJet',()=>true,()=>p.shaftJet.start(),()=>true],
  ['slaughter',()=>true,()=>{starts.push('phantom');p.arsenal.action={castId:'phantom-fixture'};p.arsenal.ready.slaughter=e.clock+28000;return true;},()=>true],
  ['skills',()=> 'scavenger',()=>{starts.push('scavenger');p.skills.action={id:'scavenger-fixture'};return true;},()=>true]
 ];
 const api=new FullPortBossAPI(e);return {api,e,s,p,log,starts};
}
check('unknown skill is refused before dispatch',()=>{const f=fixture();assert.equal(f.api.requestSkill({skill:'new-skill'}).reason,'unknown-skill');assert.equal(f.starts.length,0);});
check('finite in-world points only',()=>{for(const target of [null,{}, {x:NaN,y:1},{x:1,y:Infinity},{x:-1,y:1},{x:1,y:8193}]){const f=fixture();assert.equal(f.api.requestSkill({skill:'rush',target}).reason,'invalid-target');assert.equal(f.p.nextScare,0);assert.equal(f.starts.length,0);}});
check('request IDs are bounded strings',()=>{const f=fixture();for(const requestId of [3,'x'.repeat(129)])assert.equal(f.api.requestSkill({skill:'rush',requestId}).reason,'invalid-request-id');assert.equal(f.starts.length,0);});
check('rush target copied and native cast ID returned',()=>{const f=fixture(),target={x:600,y:200},r=f.api.requestSkill({skill:'rush',target,requestId:'ploy-1'});assert(r.accepted);assert.equal(r.castId,'rush-fixture');assert.equal(r.requestId,'ploy-1');assert.equal(r.skill,'scare');target.x=999;assert.equal(f.starts[0].target.x,600);assert.equal(r.target.x,600);assert.equal(f.p.nextScare,18000);});
check('shaft target passed without actor positioning',()=>{const f=fixture(),r=f.api.requestSkill({skill:'shaft-jet',target:{x:1200,y:5248}});assert(r.accepted);assert.equal(r.castId,'shaft-fixture');assert.deepEqual(f.starts[0],{target:{x:1200,y:5248}});assert.deepEqual(f.s.boss.body.center,{x:0,y:0});});
check('phantom explicit target refused instead of silently ignored',()=>{const f=fixture();assert.equal(f.api.requestSkill({skill:'phantom',target:{x:600,y:200}}).reason,'target-unsupported');assert.equal(f.starts.length,0);assert.equal(f.p.arsenal.ready.slaughter,0);});
check('phantom natural targeting preserves selection cooldown',()=>{const f=fixture();const r=f.api.requestSkill({skill:'phantom'});assert(r.accepted);assert.equal(r.castId,'phantom-fixture');assert.equal(f.p.arsenal.ready.slaughter,24000);assert.equal(f.p.rotation,3);});
check('inspection, result and energy shutdown refuse casts',()=>{for(const set of [f=>f.s.inspection=true,f=>f.e.result='victory',f=>f.e.energy.canAttack=false]){const f=fixture();set(f);assert.equal(f.api.requestSkill({skill:'rush'}).reason,'inactive');assert.equal(f.starts.length,0);}});
check('world pause refuses casts',()=>{for(const set of [f=>f.s.clocks.worldPaused=true,f=>f.s.clocks.worldScale=0]){const f=fixture();set(f);assert.equal(f.api.requestSkill({skill:'rush'}).reason,'paused');assert.equal(f.starts.length,0);}});
check('released ordnance and direct attack occupy cast slot',()=>{for(const set of [f=>f.p.support.bombs.push({}),f=>f.p.support.bullets.push({}),f=>f.p.prediction.projectile={},f=>f.p.magnetic.hasDangerousFlights=()=>true,f=>f.p.anchorSweep.hasDangerousFlights=()=>true,f=>f.p.action={},f=>f.e.action={},f=>f.e.demolition={},f=>f.s.facilities.turrets.push({model:{state:'linking'}})]){const f=fixture();set(f);assert.equal(f.api.requestSkill({skill:'rush'}).reason,'busy');assert.equal(f.starts.length,0);}});
check('world rest and stun not bypassed',()=>{const f=fixture();f.e.nextAttack=10500;f.e.stunUntil=11000;const r=f.api.requestSkill({skill:'rush'});assert.equal(r.reason,'rest');assert.equal(r.remainingMs,1000);assert.equal(f.starts.length,0);});
check('view/position gate retained',()=>{const f=fixture();f.e.canBossAttack=()=>false;assert.equal(f.api.requestSkill({skill:'rush'}).reason,'view-or-position');assert.equal(f.starts.length,0);});
check('existing valve avoidance not bypassed',()=>{const f=fixture();f.e.learning.valveAvoidanceAt=()=>1400;assert.equal(f.api.requestSkill({skill:'rush'}).reason,'valve-avoidance');assert.equal(f.starts.length,0);});
check('native eligibility failure consumes no cooldown',()=>{const f=fixture();f.p.attackCandidates=()=>[['scare',()=>false,()=>assert.fail('Must not start')]];assert.equal(f.api.requestSkill({skill:'rush'}).reason,'skill-unavailable');assert.equal(f.p.nextScare,0);});
check('specific group skill cannot bypass native choice',()=>{const f=fixture();assert.equal(f.api.requestSkill({skill:'piercing'}).reason,'skill-unavailable');assert.equal(f.starts.length,0);assert(f.api.requestSkill({skill:'scavenger'}).accepted);});
check('a rejected native start keeps rotation and logs unchanged selection',()=>{const f=fixture();f.p.attackCandidates=()=>[['scare',()=>true,()=>false]];assert.equal(f.api.requestSkill({skill:'rush'}).reason,'cast-rejected');assert.equal(f.p.rotation,0);assert(!f.log.some(r=>r.kind==='boss-active-selection'));});
check('duplicate immediate request does not add a cast',()=>{const f=fixture();assert(f.api.requestSkill({skill:'rush'}).accepted);assert.equal(f.api.requestSkill({skill:'rush'}).reason,'busy');assert.equal(f.starts.length,2);});
check('reading profile cannot read keys or consume learning RNG',()=>{const f=fixture();Object.defineProperty(f.s,'input',{get(){assert.fail('Profile must not read input');}});f.e.learning.memory={choose(){assert.fail('Profile must not consume seed');}};assert.equal(f.api.playerProfile().escape.status,'unknown');assert.equal(f.starts.length,0);});
check('destroy/retry retires requests and profile',()=>{const f=fixture();f.api.destroy();f.api.destroy();assert.equal(f.api.requestSkill({skill:'rush'}).reason,'inactive');assert(f.api.playerProfile().destroyed);});
console.log(`PASS boss core API: ${passed} checks`);
