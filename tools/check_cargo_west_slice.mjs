import assert from 'node:assert/strict';
import {buildFullPort,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
import {rampY} from '../src/Systems/full-port/RampTraversal.js';

const d=buildFullPort(),corridors=d.stairs.filter(s=>s.name.startsWith('West corridor '));
assert.equal(corridors.length,2,'Only the two storeys in this review slice change structure');
for(const [i,r] of corridors.entries()){
 assert(r.x2>r.x1&&r.y2<r.y1,'Each corridor runs from lower left to upper right');
 assert.equal(r.y1,FLOORS[i?'1F':'G']);assert.equal(r.y2,FLOORS[i?'2F':'1F']);
 const arrival=d.platforms.find(p=>p.x===r.x2&&p.y===r.y2);
 assert(arrival&&arrival.w>=300,'The ramp must meet a real, useful arrival floor');
 for(let x=r.x1;x<=r.x2;x+=4){
  const feet=rampY(r,x),head=feet-70;
  for(const p of d.platforms.filter(p=>p.name.startsWith('West ')))
   assert(!(x+17>p.x&&x-17<p.x+p.w&&feet>p.y+12&&head<p.y+p.h-1),`${r.name}: head/body passes through ${p.name} at x=${x}`);
 }
 assert.equal(r.rail,false);
}
assert(!d.art.some(o=>o.kind==='part'&&o.part==='serviceDoor'&&o.x<3232&&o.y>4500&&o.y<6272),'Sample doors have no function');
assert(!d.art.some(o=>o.kind==='pipe'&&o.x<3232&&o.y>4500&&o.y<7000),'Crossing decorative pipes must be absent from the slice');
assert(!d.art.some(o=>o.part==='sampleEquipment'&&o.x<4960),'Unconnected Cargo wall equipment must be absent');
assert(!d.platforms.some(p=>p.name==='Cargo transfer ledge'&&p.y===5824),'The redundant hanging ledge was removed');
const landing=d.platforms.find(p=>p.name==='B1 return landing');
assert(landing.requiresB&&d.art.find(o=>o.id===landing.id).requiresB,'B1 landing collision and art share the unlock state');
assert(d.platforms.filter(p=>p.name.startsWith('West ')).every(p=>p.rail===false),'No indoor railings on west floors');
console.log('PASS: two same-direction corridors, real landing joins and 70-high body clearance, scoped clutter removal, gated B1 landing.');
