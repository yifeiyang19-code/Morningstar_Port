import assert from 'node:assert/strict';
import {buildFullPort,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
import {rampY} from '../src/Systems/full-port/RampTraversal.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';

const d=buildFullPort(),corridors=d.stairs.filter(s=>s.name.startsWith('West corridor '));
assert.equal(corridors.length,5,'Approved corridor standard continues through the west tower');
const floors=['G','1F','2F','3F','4F','5F'];
for(const [i,r] of corridors.entries()){
 assert(r.x2>r.x1&&r.y2<r.y1,'Each corridor runs from lower left to upper right');
 assert.equal(r.y1,FLOORS[floors[i]]);assert.equal(r.y2,FLOORS[floors[i+1]]);
 const arrival=d.platforms.find(p=>p.x===r.x2&&p.y===r.y2);
 assert(arrival&&arrival.w>=300,'The ramp must meet a real, useful arrival floor');
 for(let x=r.x1;x<=r.x2;x+=4){
  const feet=rampY(r,x),head=feet-70;
  for(const p of d.platforms.filter(p=>p.name.startsWith('West ')))
   assert(!(x+17>p.x&&x-17<p.x+p.w&&feet>p.y+12&&head<p.y+p.h-1),`${r.name}: head/body passes through ${p.name} at x=${x}`);
 }
 assert.equal(r.rail,false);
 const lip=d.platforms.find(p=>p.name===`West ${floors[i+1]} west`);
 const highestHead=rampY(r,lip.x+lip.w+17)-70-config.jumpPower**2/(2*900);
 assert(highestHead>lip.y+lip.h+8,'The slab end must clear a complete single jump, not only a standing actor');
}
const piers=d.art.filter(o=>o.name==='West exterior pier');
assert.equal(piers.length,1,'The tower has one exterior pier, not duplicate posts');
assert.equal(piers[0].x+180,3232,'Exterior outline agrees with the west region edge');
assert(!d.art.some(o=>o.kind==='samplePortal'&&o.x<4960),'A decorative portal must not spill into Cargo');
for(const p of d.art.filter(o=>o.name==='Cargo shelf upright')){
 const deck=d.platforms.find(r=>r.id===p.supports);
 assert.equal(p.y,deck.y+deck.h,'Upright begins at the actual load deck underside');
 const bearings=d.platforms.filter(r=>r.name==='Cargo load deck'&&r.y>deck.y&&p.x>=r.x&&p.x+p.w<=r.x+r.w).sort((a,b)=>a.y-b.y);
 assert.equal(p.y+p.h,bearings[0]?.y??6272,'Upright ends at the nearest lower bearing deck');
}
assert(!d.art.some(o=>o.kind==='part'&&o.part==='serviceDoor'&&o.x<3232&&o.y>4500&&o.y<6272),'Sample doors have no function');
assert(!d.art.some(o=>o.kind==='pipe'&&o.x<3232&&o.y>4500&&o.y<7000),'Crossing decorative pipes must be absent from the slice');
assert(!d.art.some(o=>o.part==='sampleEquipment'),'Unconnected Cargo wall equipment must be absent');
assert(!d.platforms.some(p=>p.name==='Cargo transfer ledge'&&p.y===5824),'The redundant hanging ledge was removed');
assert(![...d.platforms,...d.solids,...d.art].some(p=>p.name==='Cargo transfer ledge'&&p.y===5568),'The circled 1F link has neither artwork nor invisible collision');
assert(![...d.platforms,...d.solids,...d.art].some(p=>p.y===4864&&p.x>=4420&&p.x<4880&&(p.name==='Cargo shuttle stop'||p.name==='Cargo transfer ledge')),'The circled upper stop, duplicate ledge and attached rail artwork are all removed');
assert(d.platforms.some(p=>p.name==='Cargo load deck'&&p.x===4110&&p.y===4736),'Keep the real cargo-bearing shelf above the removed stop');
assert(d.shuttle&&d.controls.some(c=>c.id==='shuttle-west')&&d.controls.some(c=>c.id==='shuttle-cargo'),'Removing the redundant station must not disable the moving platform mechanism');
const basement=d.walls.find(w=>w.name==='West basement wall backing');
assert(basement&&basement.y<=FLOORS.G&&basement.y+basement.h>=FLOORS.B2,'Basement wall overlaps behind the G slab and reaches B2');
assert(basement.x<=960&&basement.x+basement.w>=4960,'Wall coverage spans the complete reviewed seam');
const landing=d.platforms.find(p=>p.name==='B1 return landing');
assert(landing.requiresB&&d.art.find(o=>o.id===landing.id).requiresB,'B1 landing collision and art share the unlock state');
assert(d.platforms.filter(p=>p.name.startsWith('West ')).every(p=>p.rail===false),'No indoor railings on west floors');
console.log('PASS: five corridors, full single-jump clearance at slab ends, real landing joins, one tower boundary, supported Cargo uprights throughout, scoped clutter removal, gated B1 landing.');
