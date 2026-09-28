import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WestTowerWorld,FLOORS} from '../src/Systems/WestTowerWorld.js';
const fresh=()=>{const w=new WestTowerWorld();w.boss.active=false;return w;};
const step=(w,seconds,input={})=>{for(let i=0;i<Math.ceil(seconds*120);i++)w.tick(1/120,input);};
const set=(w,x,y,surface)=>Object.assign(w.player,{x,y,vx:0,vy:0,grounded:true,surface,jumps:0,descendHeld:false,dropThrough:null});
const checks=[];
// Every authored sloped stair must let a stationary player drop with a single tap.
for(const ramp of fresh().layout.ramps){
  const w=fresh();w.b1StairOpen=!!ramp.requiresB;const x=(ramp.x1+ramp.x2)/2,y=w.rampY(ramp,x);set(w,x,y,ramp.id);
  step(w,.15);assert.equal(w.player.surface,ramp.id);const before=w.player.y;
  w.tick(1/120,{descend:true});step(w,.22);
  assert.ok(w.player.y>before+35,`${ramp.id}: stationary S did not leave stair`);
  assert.notEqual(w.player.surface,ramp.id);
  step(w,3);assert.equal(w.player.grounded,true,`${ramp.id}: missing lower landing`);
  assert.equal(w.player.dropThrough,null);
  checks.push({stair:ramp.id,startY:before,landedY:w.player.y,surface:w.player.surface});
}
// Held S consumes one descent, then a new key press is required on the lower stair.
{
  const w=fresh();set(w,1500,FLOORS['3F'],'floor-3F');
  step(w,4,{descend:true});const y=w.player.y,surface=w.player.surface;
  assert.ok(y>FLOORS['3F']&&y<FLOORS['2F']);assert.equal(w.events.filter(e=>e.type==='player-drop-through').length,1);
  step(w,2,{descend:true});assert.equal(w.player.y,y);assert.equal(w.player.surface,surface);
  w.tick(1/120);w.tick(1/120,{descend:true});step(w,.3);assert.ok(w.player.y>y+35);
}
// Mid-landings and the B1 platform also release without requiring horizontal input.
for(const id of ['landing-0','landing-2','B1-main','U3-mezzanine']){
  const w=fresh(),d=w.layout.decks.find(d=>d.id===id),x=id==='B1-main'?2100:d.x+d.w/2;
  set(w,x,d.y,id);w.tick(1/120,{descend:true});step(w,.35);assert.ok(w.player.y>d.y+35,id);step(w,3);assert.ok(w.player.grounded,id);
}
// Releasing a stair never releases an actual wall or a sealed ground slab.
for(const [x,y,surface] of [[2050,FLOORS.G,'floor-G'],[6880,FLOORS.G,'shaft-safety-cover'],[2400,FLOORS.B2,'B2-main']]){
  const w=fresh();set(w,x,y,surface);step(w,3,{descend:true});assert.equal(w.player.y,y);assert.equal(w.player.dropThrough,null);
}
// Repair and QTE retain their movement lock; no delayed S occurs on unlock.
{
 const w=fresh(),box=w.boxes[0];set(w,box.x+32,FLOORS.G,'floor-G-east');
 step(w,.3,{useHeld:true,descend:true,dir:1});assert.equal(w.player.x,box.x+32);assert.equal(w.player.y,FLOORS.G);
 w.reviewStart('B');w.startQte('B');step(w,.3,{descend:true});assert.equal(w.player.y,FLOORS.B1);
 w.cancelOperation();step(w,.3,{descend:true});assert.equal(w.player.y,FLOORS.B1);
 w.tick(1/120);w.tick(1/120,{descend:true});step(w,.3);assert.ok(w.player.y>FLOORS.B1+35);
 w.retry();assert.equal(w.player.dropThrough,null);assert.equal(w.player.descendHeld,false);
}
const report={status:'pass',scope:'S drop-through: stairs and eligible one-way decks only',stairs:checks,additional:['single stationary S','press-release repeat','held S does not cascade','lower collisions restored','sealed G/B1 and shaft safety cover preserved','B2 foundation preserved','repair/QTE input locks','retry clears transient state']};
fs.writeFileSync('docs/map-rework/Left-tower-drop-checks.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
