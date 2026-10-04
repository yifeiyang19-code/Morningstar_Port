import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import {buildWorldInterfaces,appendSharedFixtures} from '../src/Systems/full-port/regions/interfaces.js';
import {buildWest} from '../src/Systems/full-port/regions/west.js';
import {buildCargo} from '../src/Systems/full-port/regions/cargo.js';
import {buildDock} from '../src/Systems/full-port/regions/dock.js';
import {buildEast} from '../src/Systems/full-port/regions/east.js';
import {buildBridge} from '../src/Systems/full-port/regions/bridge.js';
import {buildUnderWest} from '../src/Systems/full-port/regions/underWest.js';
import {buildUnderEast} from '../src/Systems/full-port/regions/underEast.js';
import defenseArt from '../src/Systems/full-port/regions/defense.art.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';
import {jumpProfile,jumpRiseAt} from '../src/PlayerAbilities/JumpProfile.js';

// Compare the current other builders against the pre-change Defense allocator,
// rather than comparing only counts or weakening the historical shared checks.
const oldSource=execFileSync('git',['show','3307365:src/Systems/full-port/regions/defense.js'],{encoding:'utf8'});
const {buildDefense:oldDefense}=await import('data:text/javascript;base64,'+Buffer.from(oldSource).toString('base64'));
const ctx=createLayoutContext();
for(const build of [buildWorldInterfaces,buildWest,buildCargo,buildDock])build(ctx);
const starts=Object.fromEntries(['walls','art','platforms','stairs'].map(k=>[k,ctx.d[k].length]));
oldDefense(ctx);
const allocated=new Set(Object.entries(starts).flatMap(([key,start])=>ctx.d[key].slice(start).map(r=>r.id)));
for(const build of [buildEast,buildBridge,buildUnderWest,buildUnderEast,appendSharedFixtures])build(ctx);
const before=ctx.d,after=buildFullPort(),g=after.defenseGreybox;
const core=r=>Object.fromEntries(['id','name','x','y','w','h','x1','y1','x2','y2'].filter(k=>k in r).map(k=>[k,r[k]]));
const owned=r=>allocated.has(r?.id)||r?.region==='defense';
let groups=0;
const check=(name,fn)=>{fn();groups++;console.log('PASS '+name);};
check('all non-Defense objects and IDs exactly match the original allocation pass',()=>{
 assert.deepEqual(g.sourceIds,[...allocated].sort((a,b)=>a-b));
 for(const key of Object.keys(before)){
  if(Array.isArray(before[key]))assert.deepEqual(after[key].filter(r=>!owned(r)),before[key].filter(r=>!owned(r)),key);
  else assert.deepEqual(after[key],before[key],key);
 }
 for(const key of ['solids','platforms','stairs','walls','art']){
  const rows=after[key].filter(r=>Number.isFinite(r.id));
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length,key+' has duplicate IDs');
 }
 console.log('  reserved historical Defense IDs '+g.sourceIds[0]+'..'+g.sourceIds.at(-1)+' ('+g.sourceIds.length+' IDs)');
});
check('turrets, four service bridges, roofs and shared ground stay at their original anchors',()=>{
 assert.deepEqual(after.turrets,before.turrets);
 for(const name of ['Battery roof 1','Battery roof 2','Battery roof 3','Cross battery bridge']){
  assert.deepEqual(after.platforms.filter(r=>r.name===name).map(core),before.platforms.filter(r=>r.name===name).map(core));
 }
 assert.deepEqual(after.solids,before.solids,'No foundation or other solid collision may be added');
 assert.deepEqual(after.controls,before.controls);
 assert.deepEqual(after.lifts,before.lifts);
 assert.deepEqual(g.serviceLevels,[4864,2816]);
});
check('one permanent full A ascent and only the short B roof connector remain',()=>{
 const stairs=after.stairs.filter(r=>owned(r));
 assert.equal(stairs.length,5);
 assert.deepEqual(stairs.map(r=>r.name),['Battery stair 1-0','Battery stair 1-1','Battery stair 1-2','Battery stair 1-3','Battery stair 2-4']);
 assert.deepEqual(stairs.map(core),before.stairs.filter(r=>stairs.some(s=>s.id===r.id)).map(core));
 for(const r of [...stairs,...after.platforms.filter(owned)]){
  assert(r.permanent);assert.equal(r.rail,false);
  assert(!r.requiresB&&!r.requiresG&&!r.breakable,'Main route cannot depend on a gate or destructible bridge');
 }
 assert.equal(g.route.skillsRequired,false);assert.equal(g.route.powerRequired,false);
 assert.equal(g.route.actualTraversalVerified,false,'Static checks must not claim keyboard traversal');
 const levels=new Set(after.platforms.filter(r=>r.name==='Battery floor 1').map(r=>r.y));
 assert.deepEqual([...levels],[5568,4864,4096]);
 assert.deepEqual(after.platforms.filter(r=>r.name==='Battery floor 2').map(r=>r.y),[4864,2816]);
 assert.deepEqual(after.platforms.filter(r=>r.name==='Battery floor 3').map(r=>r.y),[4864]);
});
check('ordinary jump envelopes clear existing inter-battery gaps and residual ledge returns',()=>{
 const first=jumpProfile(config.jumpPower,900,config.jumpBurstMultiplier,1/60);
 const second=jumpProfile(config.doubleJumpPower,900,config.jumpBurstMultiplier,1/60);
 const rise=first.height+second.height;
 const landingTime=height=>{
  for(let t=second.ascentSeconds;t<4;t+=1/600)
   if(first.height+jumpRiseAt(second,t)<=height)return first.ascentSeconds+t;
  throw new Error('No ordinary landing envelope');
 };
 for(const gap of g.route.bridgeGaps)assert(gap.gap<config.runSpeed*landingTime(0)-40);
 assert(256<rise-20,'B short connector can also be cleared with ordinary double jump');
 const ledges=after.platforms.filter(r=>r.optional&&r.region==='defense');
 assert.equal(ledges.length,3);
 assert(5200-4864<rise-20,'Lower C remnant can return to the 4864 maintenance floor');
 assert(4864-4544<rise-20,'East C remnant can be reached from maintenance floor');
 const east=ledges.find(r=>r.y===4544),west=ledges.find(r=>r.y===4224);
 const gap=east.x-(west.x+west.w);
 assert.equal(gap,380);
 assert(gap<config.runSpeed*landingTime(4544-4224)-40,'West C remnant is reachable by ordinary double jump');
 console.log('  ordinary double apex '+rise+'; maximum retained same-level bridge gap 124; C offset gap '+gap);
});
check('three different rear silhouettes introduce no blocking walls or safe room',()=>{
 assert.equal(new Set(g.batteries.map(b=>b.style)).size,3);
 assert.equal(g.batteries.find(b=>b.id==='A').permanentMainRoute,true);
 assert.equal(g.batteries.find(b=>b.id==='C').stairIds.length,0);
 assert(!after.walls.some(owned),'Old identical wall boxes must be removed');
 for(const r of g.decorations){
  assert.equal(r.collision,false);assert(r.layer<=8);
  assert(!after.solids.some(s=>s.id===r.id));assert(!after.platforms.some(s=>s.id===r.id));
  assert(r.x>=22016&&r.x+r.w<=29376&&r.y+r.h<=6272);
 }
 assert(g.decorations.some(r=>r.name==='Battery A armored rear shell'));
 assert(g.decorations.some(r=>r.name==='Battery B frame diagonal'));
 assert.equal(g.decorations.filter(r=>r.name.includes('diagonal remnant')).length,2);
});
check('visual foundation is clipped below G, preserves fill data, and reaches the world bottom',()=>{
 assert.deepEqual(g.foundation.bounds,{x:22016,y:6376,w:7360,h:1816});
 assert.equal(g.foundation.collision,false);assert.equal(g.collisionFoundationAdded,false);
 const draws=[],events=[];
 const c={save(){},restore(){},beginPath(){},clip(){},fillRect(...v){draws.push(['fill',...v]);},
  rect(...v){draws.push(['clip',...v]);},moveTo(){},lineTo(){},closePath(){},fill(){}};
 const original=function(){events.push('original');},art={object:original};
 const s={events:{once(name,fn){events.push([name,fn]);}}};
 defenseArt.initialize(art,s,after);
 const fill=after.art.find(r=>r.name==='East control room closed Defense basement');
 const snapshot=structuredClone(fill);
 art.object(c,fill,{x:0,y:0,w:32768,h:6376});
 assert.equal(draws.length,0,'Foundation does not paint the G/player area');
 art.object(c,fill,{x:0,y:6376,w:32768,h:1816});
 assert(draws.some(r=>r[0]==='clip'&&r[1]===22016&&r[2]===6376&&r[3]===7360&&r[4]===1816));
 draws.length=0;
 art.object(c,fill,{x:22016,y:8100,w:7360,h:92});
 assert(draws.some(r=>r[0]==='clip'&&r[2]===8100&&r[4]===92),'Rendering extends into existing solid bottom foundation');
 assert.deepEqual(fill,snapshot,'Presentation hook must not mutate UnderEast fill data');
 assert.equal(art.defenseGreybox.addsSceneOverlay,false);
 const shutdown=events.find(r=>Array.isArray(r)&&r[0]==='shutdown');shutdown[1]();
 assert.equal(art.object,original,'Own rendering hook restores its predecessor');
});
console.log('PASS Defense greybox: '+groups+' groups. Actual A/D + Space traversal and appearance remain separate browser acceptance.');
