import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortConsoleDecoy,{perceivedBossBody} from '../src/Systems/full-port/FullPortConsoleDecoy.js';
import FullPortConsoleRules from '../src/Systems/full-port/FullPortConsoleRules.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import FullPortLearning from '../src/Systems/full-port/FullPortLearning.js';
import FullPortPursuit from '../src/Systems/full-port/FullPortPursuit.js';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import FullPortRush from '../src/Systems/full-port/FullPortRush.js';
import FullPortArsenal from '../src/Systems/full-port/FullPortArsenal.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import FullPortEnergy from '../src/Systems/full-port/FullPortEnergy.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const equal=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const display=()=>new Proxy({},{get:(o,k,r)=>k in o?o[k]:(...args)=>{o[k+'Args']=args;return r;}});
function body(x,feet,w=34,h=70){return {center:{x,y:feet-h/2},width:w,height:h,velocity:{x:0,y:0},get bottom(){return this.center.y+this.height/2;},get top(){return this.center.y-this.height/2;},get x(){return this.center.x-this.width/2;},get y(){return this.top;},setVelocity(x,y){this.velocity={x,y};},setVelocityX(x){this.velocity.x=x;}};}
function fixture(){
 const events=new EventEmitter(),rows=[],logs=[],p=body(5000,1000),b=body(3500,1000,216+2/3,325);
 const s={events,time:{now:0},player:{body:p},boss:display(),arena:{allRects:[[0,1000,10000,80]],solidRects:[[0,1000,10000,80]]},
  layout:{underEastControlRoom:{console:{id:'console-fixture',x:5000,y:1000}}},facilities:{turrets:[]},add:{graphics:display,text:display,sprite:display},
  cameras:{main:{width:1920,height:1080,zoom:.48}},controlsLocked:false};
 Object.assign(s.boss,{body:b,getBounds:()=>null});s.boss.setVelocity=(x,y)=>{b.setVelocity(x,y);return s.boss;};
 const e=s.encounter={scene:s,clock:0,energy:new FullPortEnergy(),hits:0,result:null,log:(name,data)=>logs.push({name,...data}),handleEnergyEvents(){},canBossAttack:()=>true,say(){},sound(){},pressure:{busy:()=>false}};
 e.learning=new FullPortLearning(e);
 const clocks=new FullPortTime(s,{install:false}),rules=new FullPortConsoleRules(s),decoy=new FullPortConsoleDecoy(s,rules);s.consoleDecoy=decoy;
 for(const name of ['decoy-start','decoy-revealed','decoy-end','console-key-fire'])events.on(name,data=>rows.push({name,...data}));
 const advance=ms=>{clocks.worldNow+=ms;clocks.uiNow+=ms;e.clock=clocks.worldNow;decoy.update();};
 const real=ms=>{for(let remaining=ms;remaining>0;){const step=Math.min(20,remaining);clocks.advance(0,step);e.clock=clocks.worldNow;decoy.update();remaining-=step;}};
 const fire=(target={x:4000,y:1000})=>{assert(rules.open());assert(rules.fire(6,{target}));return decoy.active;};
 const arrive=()=>{b.center.x=decoy.active.target.x;b.center.y=decoy.active.target.y-b.height/2;decoy.update();};
 return {s,e,p,b,clocks,rules,decoy,rows,logs,advance,real,fire,arrive};
}

check('key6 routes through real rules, spends30 once, and returns the documented static point',()=>{
 const q=fixture(),input={x:4000,y:1000};q.fire(input);assert.equal(q.rules.power,70);assert.equal(q.decoy.active.durationMs,6000);
 input.x=6000;assert.equal(q.decoy.active.target.x,4000);assert.deepEqual(q.rows.find(v=>v.name==='console-key-fire').params,{decoyId:'console-decoy-1',target:{x:4000,y:1000},durationMs:6000});
 assert.equal(q.rules.fire(6,{target:{x:4100,y:1000}}),false);assert.equal(q.rules.power,70);assert.equal(q.rows.filter(v=>v.name==='decoy-start').length,1);
});
check('invalid/outside map targets never create a signal or consume battery',()=>{
 for(const target of [null,{x:NaN,y:1000},{x:4000,y:Infinity},{x:4000},{x:-1,y:1000},{x:32769,y:1000},{x:4000,y:8193}]){const q=fixture();q.rules.open();assert.equal(q.rules.fire(6,{target}),false);assert.equal(q.rules.power,100);assert.equal(q.decoy.active,null);assert.equal(q.rows.length,0);}
});
check('unknown command options, null and arrays are rejected without state or battery changes',()=>{
 const q=fixture();q.rules.open();
 for(const params of [null,[],42,{target:{x:4000,y:1000},route:'invented'},{target:[]}]){assert.equal(q.decoy.fire(params),false);assert.equal(q.decoy.active,null);assert.equal(q.rules.power,100);}
 assert.equal(q.rules.fire(6,{target:{x:4000,y:1000},route:'invented'}),false);assert.equal(q.rules.power,100);assert.equal(q.rows.length,0);
});
check('perceived position is stationary, has no velocity/body ownership, and never mutates the real player',()=>{
 const q=fixture(),before=structuredClone({center:q.p.center,velocity:q.p.velocity});q.fire();q.p.center.x+=200;q.p.velocity.x=900;
 const aim=perceivedBossBody(q.s);assert.deepEqual(aim.center,{x:4000,y:965});assert.deepEqual(aim.velocity,{x:0,y:0});assert.equal(aim.bottom,1000);
 assert.equal(q.p.center.x,before.center.x+200);assert.equal(q.p.velocity.x,900);aim.center.x=100;assert.equal(perceivedBossBody(q.s).center.x,4000);
 assert(!Object.hasOwn(aim,'body'));q.decoy.cancel();assert.equal(perceivedBossBody(q.s),q.p);
});
check('opening20percent gives6 world seconds (30 real seconds), and world pause freezes expiry',()=>{
 const q=fixture();q.fire();q.real(10000);equal(q.clocks.worldNow,2000);assert(q.decoy.active);
 q.clocks.pause('test');q.real(10000);equal(q.clocks.worldNow,2000);assert(q.decoy.active);
 q.clocks.resume('test');q.real(19980);assert(q.decoy.active);q.real(20);assert.equal(q.decoy.active,null);assert.equal(q.rows.at(-1).reason,'expired');
});
check('reads, deployment, cancelled and timed-out signals are not successful tricks',()=>{
 const q=fixture();q.fire();for(let i=0;i<100;i++){q.decoy.snapshot();q.decoy.availability();perceivedBossBody(q.s);}q.decoy.cancel();assert.equal(q.e.learning.memory.score('console:decoy-success'),0);
 q.decoy.fire({target:{x:4000,y:1000}});q.advance(6000);assert.equal(q.e.learning.memory.score('console:decoy-success'),0);assert.equal(q.decoy.duration(),6000);
});
check('actual arrival at an empty signal records one success even when the real player is not visible',()=>{
 const q=fixture();q.e.learning.visible=()=>false;q.fire();q.arrive();q.decoy.update();
 assert.equal(q.e.learning.memory.score('console:decoy-success'),1);assert.equal(q.e.learning.memory.entries.get('console:decoy-success').count,1);assert.equal(q.decoy.duration(),5000);
 assert.deepEqual(q.rows.filter(v=>v.name.startsWith('decoy-')).map(v=>[v.name,v.reason]),[['decoy-start',undefined],['decoy-revealed','arrived-empty'],['decoy-end','revealed']]);
});
check('deploying directly under the Boss is revealed immediately but cannot fabricate a successful chase',()=>{
 const q=fixture();q.fire({x:q.b.center.x,y:q.b.bottom});q.decoy.update();assert.equal(q.decoy.active,null);assert.equal(q.rows.find(v=>v.name==='decoy-revealed').learned,false);assert.equal(q.e.learning.memory.score('console:decoy-success'),0);assert.equal(q.decoy.duration(),6000);
});
check('a player actually present at the signal is not an empty-target revelation',()=>{
 const q=fixture();q.fire({x:q.p.center.x,y:q.p.bottom});q.arrive();assert(q.decoy.active);assert.equal(q.e.learning.memory.score('console:decoy-success'),0);
 q.p.center.x+=141;q.decoy.update();assert.equal(q.decoy.active,null);assert.equal(q.e.learning.memory.score('console:decoy-success'),1);
});
check('140-unit arrival threshold and real-player presence both use feet, not differently sized centers',()=>{
 const q=fixture();q.fire();q.b.center.x=4141;q.b.center.y=837.5;q.decoy.update();assert(q.decoy.active);
 q.b.center.x=4140;q.decoy.update();assert.equal(q.decoy.active,null);
 const r=fixture();r.fire();r.b.center.x=4000;r.b.center.y=697.5;r.decoy.update();assert.equal(r.decoy.active,null,'140 vertical feet offset is inside arrival radius');
});
check('duration shortens per actual success, never below2s, and evidence halves after60 world seconds',()=>{
 const q=fixture();for(let i=0;i<5;i++){q.b.center.x=3500;q.decoy.fire({target:{x:4000,y:1000}});q.arrive();}assert.equal(q.decoy.duration(),2000);
 q.advance(60000);equal(q.decoy.duration(),3500);assert.equal(q.e.learning.memory.entries.get('console:decoy-success').count,5);
 const r=fixture();r.fire();r.arrive();r.advance(60000);equal(r.decoy.duration(),5500);r.e.learning.advance();equal(r.decoy.duration(),5500);
});
check('actual player weapon hits reveal immediately without inventing a successful trick',()=>{
 for(const [source,context] of [['turret-hit',{}],['console-orbital',{playerAttack:true}],['磁轨牵引货箱',{reflected:true}],['吊箱坠落',{}]]){const q=fixture();q.fire();q.decoy.playerHit(source,context);assert.equal(q.decoy.active,null);assert.equal(q.rows.find(v=>v.name==='decoy-revealed').reason,'player-hit');assert.equal(q.e.learning.memory.score('console:decoy-success'),0);}
});
check('automatic heat, Boss-driven crates and unproven explosions cannot impersonate player hits',()=>{
 const q=fixture();q.fire();for(const source of ['主机舱高温','磁轨牵引货箱','箱堆坠落','易爆货箱'])q.decoy.playerHit(source);assert(q.decoy.active);assert.equal(q.rows.filter(v=>v.name==='decoy-revealed').length,0);
});
check('encounter hit hooks are downstream of real acceptance gates, including actual turret contacts',()=>{
 const q=fixture();q.fire();q.s.inspection=true;assert.equal(FullPortEncounter.prototype.environmentHit.call(q.e,'console-orbital',{playerAttack:true}),false);assert(q.decoy.active);
 q.s.inspection=false;assert.equal(FullPortEncounter.prototype.environmentHit.call(q.e,'console-orbital',{playerAttack:true}),true);assert.equal(q.decoy.active,null);
 const r=fixture();r.fire();assert(FullPortEncounter.prototype.turretHit.call(r.e,{facility:'real-contact'})>0);assert.equal(r.decoy.active,null);
 const rage=fixture();rage.fire();rage.e.energy.phase='berserk';assert.equal(FullPortEncounter.prototype.turretHit.call(rage.e,{facility:'real-contact'}),0);assert.equal(rage.decoy.active,null,'Berserk weapon contact still reveals even without primary energy removal');
});
check('interrupt expiry uses current world clock when effects run before the encounter, never interface time',()=>{
 const q=fixture();q.e.clock=10000;q.clocks.worldNow=10020;q.clocks.uiNow=500000;q.s.bossTraversal={cancelApproach(){}};q.s.facilities.cancelLink=()=>{};q.e.pressure.cancel=()=>{};q.e.learning.recordWeaponHit=()=>{};
 assert(FullPortEncounter.prototype.interruptBoss.call(q.e,'console-emp',3000,{playerAttack:true}));assert.equal(q.e.stunUntil,13020);assert.equal(q.e.nextAttack,13420);assert.equal(q.e.clock,10000,'No fake advance of encounter state');assert.equal(q.clocks.worldNow,10020);assert.equal(q.clocks.uiNow,500000);
 q.s.clocks=null;assert(FullPortEncounter.prototype.interruptBoss.call(q.e,'old-scene',2300));assert.equal(q.e.stunUntil,12300);
});
check('all decoy events carry the real rules clock/source, identity and immutable point',()=>{
 const q=fixture();q.fire();q.advance(1000);q.arrive();const rows=q.rows.filter(v=>v.name.startsWith('decoy-'));
 assert.equal(rows.length,3);for(const row of rows){assert.equal(row.decoyId,'console-decoy-1');assert.deepEqual(row.target,{x:4000,y:1000});assert.equal(row.source,'core');assert.equal(row.previewData,false);assert.equal(row.consoleId,'console-fixture');assert(Number.isFinite(row.worldMs));assert(Number.isFinite(row.uiMs));}
 assert.deepEqual(rows.map(v=>v.worldMs),[0,1000,1000]);
});
check('expiry/cancel/result/shutdown always end once, unregister cleanly, and support is explicitly partial',()=>{
 const q=fixture();q.fire();q.e.result='victory';q.decoy.update();q.decoy.update();assert.equal(q.rows.at(-1).reason,'encounter-ended');assert.equal(q.rows.filter(v=>v.name==='decoy-end').length,1);
 const r=fixture();r.fire();r.decoy.destroy();r.decoy.destroy();assert.equal(r.rows.at(-1).reason,'shutdown');assert(!r.rules.effects.has(6));assert.equal(r.decoy.fire({target:{x:4000,y:1000}}),false);
 assert.deepEqual(q.decoy.snapshot().supported.planning,['scare','missiles']);assert.equal(q.decoy.snapshot().supported.releasedTracking,false);
});
check('ordinary pursuit keeps real player target; active decoy actually moves the Boss toward its fixed point',()=>{
 const q=fixture(),pursuit=q.s.bossTraversal=new FullPortPursuit(q.s);assert.equal(pursuit.pursuitTarget().x,5000);q.fire({x:3300,y:1000});assert.deepEqual(pursuit.pursuitTarget(),{x:3300,y:837.5,staging:true});
 for(let i=0;i<30&&q.decoy.active;i++){pursuit.update(20);q.b.center.x+=q.b.velocity.x*.02;q.b.center.y+=q.b.velocity.y*.02;q.advance(20);}
 assert(q.b.center.x<3500,'Production pursuit velocity travels to signal');assert.equal(q.decoy.active,null,'Actual integrated movement reaches revelation radius');assert.equal(pursuit.pursuitTarget().x,5000);assert.equal(q.p.center.x,5000);
});
check('attack landing planning follows the signal but retains full-body terrain and real-camera checks',()=>{
 const q=fixture(),pursuit=q.s.bossTraversal=new FullPortPursuit(q.s);q.fire({x:4000,y:1000});const point=pursuit.attackPosition();assert(point);assert(Math.abs(point.x-4000)<=720);assert(pursuit.standingAt(point));
 assert.equal(q.p.center.x,5000);q.s.arena.allRects.push([point.x-150,point.feet-300,300,300]);assert.equal(pursuit.standingAt(point),false,'Real terrain invalidates the previously clear full-body destination');
 q.s.arena.allRects=[];assert.equal(pursuit.attackPosition(),null,'No landing is manufactured when support is absent');
});
check('Rush each new warning perceives static decoy, retains locked direction, and reacquires real player after reveal',()=>{
 const q=fixture();q.fire({x:4000,y:1000});q.p.velocity.x=900;const owner={scene:q.s,e:q.e,action:null,fx:display(),label:display(),berserk:false};q.s.bossTraversal={fx:display(),hasGroundSupport:()=>true,cancelApproach(){}};
 const rush=new FullPortRush(owner);assert(rush.start());const a=owner.action;assert.equal(a.targetX,4000);q.p.center.x=7000;assert.equal(a.targetX,4000);
 q.decoy.cancel();rush.warning(a);assert(a.targetX>7000);assert.equal(q.p.center.x,7000);
});
check('only Rush/missile precast candidates use perception; other skills and region eligibility remain real',()=>{
 const q=fixture();q.fire({x:4000,y:1000});const module={choose:()=>false},arsenal={ready:{slaughter:0,missiles:0}},owner={e:q.e,scene:q.s,nextScare:0,nextGravity:0,arsenal,clearLine:()=>true,skills:{fields:[],choose:()=>false},support:module,barrier:{...module,barrier:null},airspace:{...module,occupied:()=>false},overpressure:{...module,occupied:()=>false}};
 for(const name of ['magnetic','shaftJet','anchorSweep','fracture','prediction'])owner[name]=module;
 const candidates=FullPortPressure.prototype.attackCandidates.call(owner,0),test=name=>candidates.find(c=>c[0]===name)[1]();assert(test('scare'));assert(test('missiles'));assert.equal(test('slaughter'),false);assert.equal(test('gravity'),false);
});
check('missile initial angle targets decoy, while Phantom still uses the approved real-player lane',()=>{
 const q=fixture();q.fire({x:3000,y:1000});q.s.player.flipX=false;q.s.bossTraversal={fx:display(),cancelApproach(){}};
 const arsenal=Object.assign(Object.create(FullPortArsenal.prototype),{s:q.s,e:q.e,ready:{},castSerial:0});assert(arsenal.start('missiles'));assert.equal(arsenal.action.dir,-1);
 assert(arsenal.start('slaughter'));assert.equal(arsenal.action.dir,1);assert.equal(arsenal.action.slashDir,1);assert.equal(arsenal.action.strikeCount,6);
});
check('idle orbital avoidance works across all heights and never evades an active cast or frozen world',()=>{
 const q=fixture(),pursuit=q.s.bossTraversal=new FullPortPursuit(q.s);q.s.consoleEffects={orbitalHazards:()=>[{commandId:'sky-1',target:{x:3500,y:7808},radius:300,warningMs:1500,until:1500}]};
 assert(pursuit.evadeOrbital(20));assert(q.b.velocity.x<0);assert.equal(q.b.velocity.y,0);assert.equal(q.p.center.x,5000);
 for(const stage of ['warning','release','recovery']){q.e.pressure.busy=()=>true;q.e.pressure.action={stage};q.b.setVelocity(0,0);assert.equal(pursuit.evadeOrbital(20),false);assert.deepEqual(q.b.velocity,{x:0,y:0});}
 q.e.pressure.busy=()=>false;q.e.action={kind:'ordinary'};assert.equal(pursuit.evadeOrbital(20),false);q.e.action=null;assert.equal(pursuit.evadeOrbital(0),false);q.clocks.pause('test');assert.equal(pursuit.evadeOrbital(20),false);
});
check('orbital avoidance cannot cross a wall, use expired warnings, or evade outside the danger column',()=>{
 const q=fixture(),pursuit=q.s.bossTraversal=new FullPortPursuit(q.s);q.s.consoleEffects={orbitalHazards:()=>[{target:{x:3500,y:0},radius:300,until:1500}]};q.s.arena.solidRects.push([3150,400,30,600],[3850,400,30,600]);assert.equal(pursuit.evadeOrbital(20),false);
 q.s.arena.solidRects=[];q.clocks.worldNow=1500;assert.equal(pursuit.evadeOrbital(20),false);q.clocks.worldNow=0;q.b.center.x=4000;assert.equal(pursuit.evadeOrbital(20),false);
});
console.log(`PASS console decoy and idle orbital avoidance: ${passed} checks`);
