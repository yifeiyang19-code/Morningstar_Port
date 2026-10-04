import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';
import FullPortConsoleRules,{CONSOLE_TUNING} from '../src/Systems/full-port/FullPortConsoleRules.js';
import FullPortConsoleSkyEffects,{consolePlatformLine} from '../src/Systems/full-port/FullPortConsoleSkyEffects.js';
import FullPortEnergy from '../src/Systems/full-port/FullPortEnergy.js';
import {chooseRamp} from '../src/Systems/full-port/RampTraversal.js';
let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const body=(x,feet,w=34,h=70)=>({x:x-w/2,y:feet-h,width:w,height:h,bottom:feet,center:{x,y:feet-h/2},enable:true,velocity:{x:0,y:0}});
function fixture(){
 const events=new EventEmitter(),rows=[],interrupts=[],energy=new FullPortEnergy();
 const scene={ready:true,inspection:false,events,time:{now:0},layout:{underEastControlRoom:{console:{id:'console',x:30480,y:7808}}},
  player:{active:true,body:body(30480,7808)},boss:{active:true,body:body(14000,3000)},controlsLocked:false,
  encounter:{clock:0,energy,log(){},environmentHit(source,context){rows.push({name:'environment',source,context});return energy.environmentHit();},
   interruptBoss(...args){interrupts.push(args);},handleEnergyEvents(rows){this.transitions=(this.transitions??[]).concat(rows);},hurt(){throw Error('Orbital must not damage player');}}};
 const clock=new FullPortTime(scene,{install:false}),rules=new FullPortConsoleRules(scene);scene.consoleRules=rules;
 const sky=new FullPortConsoleSkyEffects(scene,rules).register();
 for(const name of ['console-orbital-lock','console-orbital-strike','console-orbital-hit','console-orbital-end','console-platform-create','console-platform-end','console-key-fire','console-key-reject'])events.on(name,data=>rows.push({name,...data}));
 const world=ms=>{clock.worldNow+=ms;scene.encounter.clock=clock.worldNow;sky.update();};
 const real=ms=>{for(let left=ms;left>0;){const d=Math.min(20,left);clock.advance(0,d);scene.encounter.clock=clock.worldNow;sky.update();left-=d;}};
 return {scene,clock,rules,sky,rows,energy,interrupts,world,real};
}
check('orbital locks for1500 world ms and is asynchronous only in its world effect',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.fire('orbital',{target:{x:14000,y:500}}));close(f.rules.power,60);
 f.real(7499);assert(f.sky.orbital);assert(!f.rows.some(r=>r.name==='console-orbital-strike'));f.real(1);assert.equal(f.sky.orbital,null);
 close(f.clock.worldNow,1500);assert.equal(f.rows.filter(r=>r.name==='console-orbital-hit').length,1);
 close(f.energy.remaining,.98);assert.equal(f.energy.environmentHits,1);assert.equal(f.energy.turretHits,0);
 assert.equal(f.interrupts.length,1);assert.equal(f.interrupts[0][1],0);assert.equal(f.interrupts[0][2].playerAttack,true);
 assert.deepEqual(f.rows.filter(r=>r.name.startsWith('console-orbital-')).map(r=>r.name),['console-orbital-lock','console-orbital-strike','console-orbital-hit','console-orbital-end']);
});
check('high, underground and terrain-obscured Boss body intersects the same sky column',()=>{
 for(const feet of [180,3000,7808]){const f=fixture();f.scene.arena={allRects:[[13700,2200,600,1000]]};f.scene.boss.body=body(14316,feet);assert(f.sky.fireOrbital({target:{x:14000,y:6272}}));f.world(1500);assert.equal(f.energy.environmentHits,1);}
});
check('outside the orbital radius takes no environment hit or energy deduction',()=>{
 const f=fixture();f.scene.boss.body=body(14318,7808);f.sky.fireOrbital({target:{x:14000,y:7808}});f.world(1500);assert.equal(f.energy.environmentHits,0);close(f.energy.remaining,1);assert.equal(f.interrupts.length,0);assert(!f.rows.some(r=>r.name==='console-orbital-hit'));
});
check('invalid orbital parameters do not consume battery or create fake fire',()=>{
 const f=fixture();assert(f.rules.open());for(const target of [{x:NaN,y:2},{x:-1,y:2},{x:2,y:8193},null])assert(!f.rules.fire('orbital',{target}));
 assert(!f.rules.fire('orbital',{target:{x:1,y:1},stunMs:9999}));close(f.rules.power,100);assert.equal(f.rows.filter(r=>r.name==='console-key-fire').length,0);
});
check('running orbital rejects repeat and reports exact remaining world time',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.fire('orbital',{target:{x:14000,y:1000}}));f.world(500);assert.equal(f.rules.availability('orbital').remainingMs,1000);assert(!f.rules.fire('orbital',{target:{x:4,y:4}}));close(f.rules.power,60);
});
check('world pause prevents strikes and panel commands while UI clock remains live',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.fire('orbital',{target:{x:14000,y:1000}}));f.clock.pause('hitstop',{durationMs:80});f.real(60);assert.equal(f.clock.worldNow,0);assert.equal(f.clock.uiNow,60);assert(!f.rules.fire('platform',{from:{x:1,y:1},to:{x:2,y:1}}));close(f.rules.power,60);assert(f.sky.orbital);
});
check('orbital depletion queues the original transition without victory or shortened rage',()=>{
 const f=fixture();f.energy.remaining=.01;f.sky.fireOrbital({target:{x:14000,y:0}});f.world(1500);assert.equal(f.energy.phase,'transition');close(f.energy.remaining,0);assert.equal(f.scene.encounter.transitions.length,1);assert.equal(f.scene.encounter.transitions[0].reason,'console-orbital');assert.equal(f.energy.berserkMs,60000);
});
check('fraction removal cannot fake turret or environment counts and rejects invalid fractions',()=>{
 const e=new FullPortEnergy();for(const n of [0,-1,2,NaN,Infinity])assert.throws(()=>e.consumePrimaryFraction(n));close(e.consumePrimaryFraction(.02),.02);assert.equal(e.environmentHits,0);assert.equal(e.turretHits,0);close(e.drainMultiplier,1);e.phase='berserk';assert.equal(e.consumePrimaryFraction(.02),0);
});
check('platform limits length800, angle35 degrees and preserves both drawing directions',()=>{
 for(const reverse of [false,true]){const a={x:1000,y:1200},b={x:2600,y:1200};const l=consolePlatformLine(reverse?b:a,reverse?a:b);assert(l.clipped);close(Math.hypot(l.to.x-l.from.x,l.to.y-l.from.y),800);assert.deepEqual(l.from,reverse?b:a);}
 const dx=600,dy=dx*Math.tan(CONSOLE_TUNING.platform.maxAngle);assert(consolePlatformLine({x:1000,y:2000},{x:1000+dx,y:2000+dy}));assert.equal(consolePlatformLine({x:1000,y:2000},{x:1000+dx,y:2001+dy}),null);assert.equal(consolePlatformLine({x:1,y:1},{x:1,y:1}),null);
});
check('at most three platforms charge10 each and expiry frees the slot without cooldown',()=>{
 const f=fixture();assert(f.rules.open());for(let i=0;i<3;i++)assert(f.rules.fire('platform',{from:{x:1000,y:1200+i*50},to:{x:1700,y:1200+i*50}}));close(f.rules.power,70);assert(!f.rules.fire('platform',{from:{x:1,y:1},to:{x:2,y:1}}));close(f.rules.power,70);assert.equal(f.sky.platformSurfaces().length,3);f.world(60000);assert.equal(f.sky.platformSurfaces().length,0);assert.equal(f.rows.filter(r=>r.name==='console-platform-end').length,3);assert(f.rules.fire('platform',{from:{x:1,y:1},to:{x:2,y:1}}));
});
check('temporary floor supports descending player but can be jumped through from below',()=>{
 const f=fixture();f.sky.firePlatform({from:{x:1000,y:1200},to:{x:1600,y:1300}});const ramps=f.sky.platformSurfaces();
 const descending=body(1300,1260);descending.velocity.y=200;assert(chooseRamp(ramps,descending,{x:1300,bottom:1240},null,new Set()));
 const jumping=body(1300,1270);jumping.velocity.y=-400;assert.equal(chooseRamp(ramps,jumping,{x:1300,bottom:1280},null,new Set()),null);
 assert.equal(chooseRamp(ramps,descending,{x:1300,bottom:1280},null,new Set()),null);
 assert(!f.scene.arena);assert(!f.scene.layout.solids);assert(!f.scene.layout.platforms);
});
check('rage rejects new terrain commands while the weapon and existing surfaces remain usable',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.fire('platform',{from:{x:1000,y:1200},to:{x:1700,y:1200}}));f.energy.phase='berserk';assert(!f.rules.fire('platform',{from:{x:2,y:2},to:{x:10,y:2}}));assert.equal(f.sky.platformSurfaces().length,1);assert(f.rules.fire('orbital',{target:{x:14000,y:1000}}));f.world(1500);assert.equal(f.interrupts.length,1);close(f.energy.remaining,1);
});
check('scene shutdown unregisters effects and ends every active lease once',()=>{
 const f=fixture();f.sky.fireOrbital({target:{x:14000,y:1000}});f.sky.firePlatform({from:{x:1,y:1},to:{x:50,y:1}});f.sky.destroy();f.sky.destroy();assert.equal(f.rules.effects.size,0);assert.equal(f.rows.filter(r=>r.name==='console-orbital-end').length,1);assert.equal(f.rows.filter(r=>r.name==='console-platform-end').length,1);assert.equal(f.sky.platformSurfaces().length,0);
});
console.log(`PASS console sky ${passed} checks`);
