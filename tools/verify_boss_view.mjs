import assert from 'node:assert/strict';
import fs from 'node:fs';
import {COMBAT_ZOOM,centeredCombatView,bossInsideCombatView} from '../src/Systems/CombatView.js';
import {WestTowerWorld,FLOORS} from '../src/Systems/WestTowerWorld.js';
import CargoEncounter from '../src/Systems/CargoEncounter.js';
import PortLearningEncounter from '../src/Systems/PortLearningEncounter.js';
import ReworkBossPressure from '../src/Systems/ReworkBossPressure.js';
import ReworkBossArsenal from '../src/Systems/ReworkBossArsenal.js';

const checks=[];
const view=centeredCombatView(1000,1000,1920,1080);
assert.equal(COMBAT_ZOOM,.48);
assert.ok(Math.abs(view.width-1920/.48)<1e-8);
assert.equal(view.x+view.width/2,1000);
assert.equal(view.y+view.height/2,1000);
assert.equal(bossInsideCombatView({x:900,y:900,width:84,height:144},view),true);
for(const bounds of [{x:view.x-100,y:900,width:84,height:144},{x:900,y:view.y-1,width:84,height:144},{x:view.x+view.width-40,y:900,width:84,height:144}])assert.equal(bossInsideCombatView(bounds,view),false);
assert.equal(bossInsideCombatView(null,view),false);
const oldView=centeredCombatView(1000,1000,1280,720,.32);
assert.deepEqual([view.x,view.y,view.width,view.height],[oldView.x,oldView.y,oldView.width,oldView.height]);
// The safety margin is 24 canvas pixels, not 24 world units or 24 CSS pixels.
for(const zoom of [.32,.48,.7]){
 const v=centeredCombatView(1000,1000,1920,1080,zoom),edge=24/zoom;
 const body={x:v.x+edge,y:v.y+edge,width:84,height:144};
 assert.equal(bossInsideCombatView(body,v),true);
 assert.equal(bossInsideCombatView({...body,x:body.x-.01},v),false);
 assert.equal(bossInsideCombatView({...body,y:body.y-.01},v),false);
 const right=v.x+v.width-edge-body.width,bottom=v.y+v.height-edge-body.height;
 assert.equal(bossInsideCombatView({...body,x:right,y:bottom},v),true);
 assert.equal(bossInsideCombatView({...body,x:right+.01},v),false);
 assert.equal(bossInsideCombatView({...body,y:bottom+.01},v),false);
}
checks.push('Centered viewport; full body required; clipped edge/top and invalid view rejected');
checks.push('1920/.48 matches 1280/.32 world extent; all four edges enforce exactly 24 canvas pixels');

const step=(w,s,input={})=>{for(let i=0;i<Math.ceil(s*120);i++)w.tick(1/120,input);};
{
  const w=new WestTowerWorld();w.setCombatViewport(320,360,.7);
  Object.assign(w.player,{x:1100,y:FLOORS.B2});Object.assign(w.boss,{x:1500,y:FLOORS.B2,nextAttack:0});
  const startX=w.boss.x;step(w,.5);
  assert.equal(w.boss.attackCount,0);assert.ok(w.boss.x<startX,'Offscreen pursuit must continue');
  w.player.x=w.boss.x-80;w.tick(1/120);assert.equal(w.boss.mode,'warning');
  w.player.x=w.boss.x-400;w.tick(1/120);assert.equal(w.boss.mode,'idle');assert.ok(w.events.some(e=>e.type==='boss-view-cancelled'));
  w.player.x=w.boss.x-80;w.boss.nextAttack=w.time;w.tick(1/120);
  assert.equal(w.boss.mode,'warning');const newAt=w.boss.phaseAt;step(w,.4);assert.equal(w.boss.phaseAt,newAt);assert.equal(w.boss.mode,'warning');
  w.player.x=w.boss.x-400;w.boss.mode='charge';const hp=w.player.hp;w.tick(1/120);assert.equal(w.boss.mode,'idle');assert.equal(w.player.hp,hp);
  w.setCombatViewport(1920,1080);assert.equal(w.canBossAttack(),true);
  w.setCombatViewport(180,360,.7);assert.equal(w.canBossAttack(),false);
  checks.push('Tower: no offscreen start, pursuit continues, windup/charge cancelled, fresh warning on return, resize rechecks');
}

const chain=()=>({active:true,setVisible(){return this;},clear(){return this;},setPosition(){return this;},setRotation(){return this;},setFlipX(){return this;},setAlpha(){return this;},setVelocity(){return this;},play(){return this;},destroy(){this.active=false;}});
{
  // Exercise the real inheritance chain used in P7, not a duplicate scheduler.
  let moved=0;const e=Object.create(PortLearningEncounter.prototype);
  Object.assign(e,{clock:10000,stunUntil:0,nextAttack:0,nextLearningDecision:0,logs:[],action:{kind:'pulse'},demolition:{node:{key:'shelter'}},observePlayer(){},pressure:{action:null,arsenal:{action:null},update(){return false;}},scene:{canBossAttack:()=>false,boss:chain(),bossTraversal:{update(){moved++;}}}});
  e.updateBoss(16);assert.equal(e.demolition,null);assert.equal(e.action,null);assert.equal(moved,1);
  assert.equal(e.startDemolition('shelter'),false);assert.equal(CargoEncounter.prototype.startAttack.call(e,'pulse'),false);
  checks.push('P7 inheritance: offscreen learned decisions, structural breach and pulse blocked/cancelled; traversal still executes');
}
{
  const p=Object.create(ReworkBossPressure.prototype);
  Object.assign(p,{e:{clock:5000,stunUntil:0,nextAttack:0,canBossAttack:()=>false,log(){}},scene:{boss:{body:{},...chain()},player:{body:{}}},action:{kind:'scare'},fx:chain(),label:chain(),arsenal:{update:()=>false}});
  assert.equal(p.start('gravity'),false);p.update(16);assert.equal(p.action,null);
  checks.push('Rush/gravity cannot start offscreen; an active rush is stopped');
}

globalThis.Phaser={Math:{Clamp:(n,a,b)=>Math.max(a,Math.min(b,n))}};
for(const kind of ['missiles','current']){
  let inView=false,moved=0;const events=[],arsenal=Object.create(ReworkBossArsenal.prototype),projectile=chain();
  const e={clock:2000,nextAttack:0,stunUntil:0,canBossAttack:()=>inView,log:(name)=>events.push(name),sound(){},hurt(){throw Error('Unexpected fixture hit');}};
  const boss={...chain(),body:{center:{x:0,y:100},bottom:100,setVelocity(){}}};
  const s={boss,player:{body:{left:2000,right:2030,top:500,bottom:560}},arena:{solidRects:[],allRects:[[0,100,2000,64]]},bossTraversal:{update(){moved++;}}};
  const a={kind,at:0,angle:0,dir:1,fired:1,stage:'active',missiles:[],currents:[]};
  if(kind==='missiles')a.missiles.push({x:100,y:90,dx:1,dy:0,travel:0,sprite:projectile});
  else{a.path={advance(q,d){q.x+=d;return true;}};a.start={};a.currents.push({cursor:{x:100,y:90,corners:0,edge:{nx:0,ny:1,dx:1,dy:0}},born:0,sprite:projectile});}
  Object.assign(arsenal,{e,s,action:a,objects:[projectile],fx:chain(),cannon:chain(),ready:{},sprite(){throw Error('New projectile fired after view loss');}});
  arsenal.update(50);assert.equal(a.viewStopped,true);assert.equal(a.fired,1);assert.equal(projectile.active,true);assert.ok(moved>0);
  inView=true;e.clock+=50;arsenal.update(50);assert.equal(a.fired,1,'Re-entry must not resume interrupted emission');
  for(let i=0;i<150&&arsenal.action;i++){e.clock+=50;arsenal.update(50);}
  assert.equal(arsenal.action,null);assert.ok(events.includes('arsenal-view-stopped'));
  checks.push(`Released ${kind} keep moving to expiry; no new emissions offscreen or on re-entry`);
}
const report={status:'pass',scope:'Shared camera geometry, tower simulation and P3–P7 attack entry/scheduler paths with controlled fixtures; browser visuals checked separately',zoom:COMBAT_ZOOM,referenceViewport:{width:1920,height:1080,worldWidth:view.width,worldHeight:view.height},checks};
fs.writeFileSync('docs/map-rework/Boss-view-checks.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
