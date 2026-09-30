import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import AnchorWarningPresentation,{warningRotation} from '../src/Systems/vfx/AnchorWarningPresentation.js';
import {grip,REACH} from '../src/Systems/vfx/AnchorGeometry.js';
import manifest from '../assets/vfx/skills/anchor-sweep/warning/manifest.json' with {type:'json'};
const S=25/12;
function sprite(x,y){return {active:true,x,y,rotation:0,setOrigin(x,y){this.originX=x;this.originY=y;return this;},setScale(v){this.scale=v;return this;},setDepth(){return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setFlipX(v){this.flipX=v;return this;},setRotation(v){this.rotation=v;return this;},setVisible(v){this.visible=v;return this;},setAlpha(v){this.alpha=v;return this;},destroy(){this.active=false;}};}
const s={cache:{json:{get:()=>manifest}},add:{sprite},encounter:{clock:0},events:new EventEmitter(),inspection:false};const vfx=new AnchorWarningPresentation(s);
const transform=(o,id,x,y)=>{const d=manifest.sheets.find(d=>d.id===id),px=((o.flipX?d.frameWidth-x:x)-o.originX*d.frameWidth)*o.scale,py=(y-o.originY*d.frameHeight)*o.scale;return{x:o.x+Math.cos(o.rotation)*px-Math.sin(o.rotation)*py,y:o.y+Math.sin(o.rotation)*px+Math.cos(o.rotation)*py};};
const ids=['warning-fill-1428','warning-edge-1428','warning-flash-1428'];
assert.equal(manifest.approval.radiusWorld,REACH);
assert.equal(manifest.sheets.length,3,'only approved warning sheets');
for(const facing of [-1,1])for(let degrees=-90;degrees<=90;degrees+=5){
 const aimAngle=degrees*Math.PI/180,origin=grip(4000,5750,facing,aimAngle),p={castId:'test',...origin,facing,aimAngle,radius:REACH,warningMs:1600};
 s.encounter.clock=0;s.events.emit('anchor-windup',p);s.encounter.clock=1600;s.events.emit('postupdate');
 for(const [i,id]of ids.entries()){
  const o=vfx.warning[i];assert.equal(o.rotation,warningRotation(facing,aimAngle));const pivot=transform(o,id,4,689);assert.ok(Math.hypot(pivot.x-origin.x,pivot.y-origin.y)<1e-8,'three layer pivots stay locked');
  for(const rel of [-Math.PI/2,0,Math.PI/2]){
   const point=transform(o,id,4+REACH*.48*Math.cos(rel),689+REACH*.48*Math.sin(rel));
   const expected={x:origin.x+facing*Math.cos(aimAngle+rel)*REACH,y:origin.y+Math.sin(aimAngle+rel)*REACH};assert.ok(Math.hypot(point.x-expected.x,point.y-expected.y)<1e-8,'boundary and axis match rotated hit region');
  }
 }
 s.encounter.clock=800;s.events.emit('postupdate');assert.equal(vfx.warning[0].scale,S*.5);assert.equal(vfx.warning[1].scale,S);assert.equal(vfx.warning[2].scale,S);assert.equal(vfx.warning[2].visible,false);
 s.encounter.clock=1400;s.events.emit('postupdate');assert.equal(vfx.warning[2].visible,true);
 s.overviewOpen=true;const frozen=vfx.warning.map(o=>({scale:o.scale,alpha:o.alpha}));s.encounter.clock=1450;s.events.emit('postupdate');assert.deepEqual(vfx.warning.map(o=>({scale:o.scale,alpha:o.alpha})),frozen);s.overviewOpen=false;
 s.events.emit('anchor-end',{castId:'old-cast'});assert.equal(vfx.warning.length,3,'stale end cannot clear current warning');
 const old=[...vfx.warning];s.events.emit('anchor-end',{castId:'test',reason:'cancel'});assert.equal(vfx.cast,null);assert.equal(vfx.warning.length,0);assert.ok(old.every(o=>!o.active));
 s.events.emit('anchor-windup',p);s.events.emit('anchor-release',{castId:'test'});assert.equal(vfx.warning.length,0);
}
s.events.emit('anchor-windup',{castId:'restart',x:0,y:0,facing:1,aimAngle:0,warningMs:1600});const old=[...vfx.warning];s.events.emit('shutdown');assert.ok(old.every(o=>!o.active));assert.equal(vfx.warning.length,0);assert.equal(s.events.eventNames().length,0);
console.log('PASS 74 angles/facings: exact pivot/radius/mirror, fixed border, fill/flash timing, M freeze, stale event, release/cancel/shutdown cleanup');
