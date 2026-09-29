import assert from 'node:assert/strict';
import AnchorSkillEffects,{warningRotation} from '../src/Systems/vfx/AnchorSkillEffects.js';
import {grip,REACH} from '../src/Systems/vfx/AnchorGeometry.js';
import manifest from '../assets/vfx/skills/anchor-sweep/manifest.json' with {type:'json'};
const S=25/12;
function sprite(x,y){return {active:true,x,y,rotation:0,setOrigin(x,y){this.originX=x;this.originY=y;return this;},setScale(v){this.scale=v;return this;},setDepth(){return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setFlipX(v){this.flipX=v;return this;},setRotation(v){this.rotation=v;return this;},setVisible(v){this.visible=v;return this;},setAlpha(){return this;},setFrame(){return this;},destroy(){this.active=false;}};}
const s={cache:{json:{get:()=>manifest}},add:{sprite},encounter:{clock:0},crateSprites:[]};const vfx=new AnchorSkillEffects(s);
const transform=(o,id,x,y)=>{const d=manifest.sheets.find(d=>d.id===id),px=((o.flipX?d.frameWidth-x:x)-o.originX*d.frameWidth)*o.scale,py=(y-o.originY*d.frameHeight)*o.scale;return{x:o.x+Math.cos(o.rotation)*px-Math.sin(o.rotation)*py,y:o.y+Math.sin(o.rotation)*px+Math.cos(o.rotation)*py};};
for(const facing of [-1,1])for(let degrees=-90;degrees<=90;degrees+=5){
 const aimAngle=degrees*Math.PI/180,origin=grip(4000,5750,facing,aimAngle),p={...origin,facing,aimAngle,warningMs:1600};
 const c={id:'test',origin,facing,aim:aimAngle,at:0,warningMs:1600,releaseAt:null};s.encounter.clock=0;vfx.play('windup',p,c);
 for(const [i,id]of ['warning-fill-1428','warning-edge-1428','warning-flash-1428'].entries()){
  const o=vfx.warning[i];assert.equal(o.rotation,warningRotation(facing,aimAngle));const pivot=transform(o,id,4,689);assert.ok(Math.hypot(pivot.x-origin.x,pivot.y-origin.y)<1e-8,'all three layer pivots stay locked');
  for(const rel of [-Math.PI/2,0,Math.PI/2]){
   const point=transform(o,id,4+REACH*.48*Math.cos(rel),689+REACH*.48*Math.sin(rel));
   const expected={x:origin.x+facing*Math.cos(aimAngle+rel)*REACH,y:origin.y+Math.sin(aimAngle+rel)*REACH};assert.ok(Math.hypot(point.x-expected.x,point.y-expected.y)<1e-8,'boundary and axis rotate and mirror exactly');
  }
 }
 s.encounter.clock=800;vfx.update(c);assert.equal(vfx.warning[0].scale,S*.5);assert.equal(vfx.warning[1].scale,S);assert.equal(vfx.warning[2].scale,S);
 s.encounter.clock=1400;vfx.update(c);assert.equal(vfx.warning[2].visible,true);
 vfx.clear();assert.equal(vfx.objects.length,0);
}
console.log('PASS 74 angles/facings: 3 layers share locked pivot, aimed axis and semicircle endpoints; fixed edge scale; timed fill/flash; cleanup');
