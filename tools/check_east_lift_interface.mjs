import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildFullPort,REGIONS} from '../src/Systems/full-port/FullPortLayout.js';
import BlinkAbility from '../src/PlayerAbilities/BlinkAbility.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
const d=buildFullPort(),lift=d.lifts.find(l=>l.id==='east');
assert.equal(lift.x,32008);assert.equal(lift.w,440);assert.equal(lift.x+lift.w,32448);
const boundary=d.solids.find(r=>r.name==='east boundary');
assert.equal(boundary.x,32448);assert.equal(boundary.x+boundary.w,d.width);assert.equal(boundary.y+boundary.h,d.height);
const blink=new BlinkAbility({map:{widthInPixels:d.width,heightInPixels:d.height},isSolidAtWorld:(x,y)=>d.solids.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)},null,null,null);
globalThis.Phaser={Math:{Clamp:(n,a,b)=>Math.max(a,Math.min(b,n))}};
assert.equal(blink.findSafeBlinkPoint(32560,7773),null,'Blink cannot strand the player behind the world boundary');
assert(blink.isPlayerAreaEmpty(31918,7773),'Left call point remains a valid standing area');
assert.equal(lift.callX,31918);assert.equal(lift.callSide,'left');
assert.deepEqual(lift.stops,['G','B2']);assert.deepEqual(lift.ys,[6272,7808]);assert.equal(lift.initial,'B2');
assert.deepEqual(REGIONS.find(r=>r.id==='underEast').bounds,[29376,6376,3072,1816]);
assert.deepEqual(REGIONS.find(r=>r.id==='underEast').entry,[30480,7808]);
const ground=d.solids.find(r=>r.name==='east ground west');
const sill=d.solids.find(r=>r.name==='East elevator ground sill');
assert(ground&&sill);assert.equal(ground.x+ground.w,sill.x,'Ground ends exactly at shaft sill');
assert.equal(ground.y,sill.y);assert.equal(sill.x+sill.w,32448);
assert(![...d.platforms,...d.solids].some(r=>r.name==='east ground end'),'Remove obsolete overlapping east ground');
const room=d.underEastControlRoom;
assert.equal(room.liftOpening.x,lift.x);assert.equal(room.liftOpening.w,lift.w);
for(const r of [...room.ceiling.segments,...room.roofBacking,...room.sideWalls]){
 assert(r.w>0&&r.h>0,'No zero/negative wall segment');
 assert(r.x+r.w<=lift.x||r.x>=lift.x+lift.w,'Room hard structure cannot enter lift shaft');
}
assert(room.ceiling.segments.some(r=>r.x<=31650&&r.x+r.w>=32008),'Former shaft is sealed');
assert.equal(room.access.dockOpening,false);assert.equal(room.access.westUndergroundOpening,false);
assert.deepEqual(d.eastFloatingPlatforms.slice(0,5).map(p=>[p.key,p.centerX,p.y,p.width,p.thickness]),[
 ['P1',31318,6080,600,50],['P2',32100,5680,600,50],['P3',31080,5280,600,50],['P4',31860,4880,600,50],['P5',31000,4480,600,50],
],'2026-10-03 re-greybox retains first-five centers and sizes at new approved heights');
assert.equal(d.eastFloatingPlatforms.length,15);
// Exercise the production factory/node so anchors cover art, hitboxes and labels together.
const image=()=>({setOrigin(){return this;},setScale(){return this;},setDepth(){return this;},setPosition(){return this;},setVisible(){return this;},setCrop(){return this;}});
const geometry=JSON.parse(fs.readFileSync(new URL('../assets/images/rework/full-port/lift-doors/geometry.json',import.meta.url)));
const f=Object.create(FullPortFacilities.prototype),sprites=[];
f.d=d;f.interactables=[];f.renderer={sprite(part,x,y){sprites.push({part,x,y});return image();}};
f.label=(x,y,text)=>({x,y,text});
f.s={cache:{json:{get:()=>geometry}},add:{image},arena:{createStaticRect:()=>({}),platformRects:[]},platformBodies:{}};
f.createLifts();
for(const n of f.interactables){
 const expected=n.lift.callX??n.lift.x+n.lift.w+90;
 assert.equal(n.x+n.width/2,expected);assert.equal(n.y+n.height,n.lift.ys[n.stop]);
 assert.equal(n.label.x+80,expected);assert(sprites.some(v=>v.x===expected-45&&v.y===n.lift.ys[n.stop]-90),'Button art follows interaction anchor');
 if(n.lift.id==='east')assert(n.x+n.width<lift.x,'Whole call hitbox stays left of shaft');
}
assert.equal(f.interactables.filter(n=>n.lift.id==='east').length,2);
console.log('PASS east G/B2 lift: far-right shaft, left button art/hitboxes/labels, continuous ground, sealed former opening, clear actual shaft, accepted first-five centers/sizes and revised fifteen-platform tower.');
