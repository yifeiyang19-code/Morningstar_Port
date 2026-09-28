import assert from 'node:assert/strict';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {chooseRamp,rampY} from '../src/Systems/full-port/RampTraversal.js';
const d=buildFullPort();
assert(!d.platforms.some(p=>p.stair),'Old one-way treads must not overlap the analytic surface');
let runs=0;
for(const r of d.stairs)for(const fps of [30,60,120])for(const reverse of [false,true]){
 const low=r.y1>r.y2?[r.x1,r.y1]:[r.x2,r.y2],high=r.y1>r.y2?[r.x2,r.y2]:[r.x1,r.y1];
 const a=reverse?high:low,z=reverse?low:high,dir=Math.sign(z[0]-a[0]),dt=1/fps;
 let prev={x:a[0],bottom:a[1]},contact=r.id;
 for(let x=a[0]+dir*380*dt;dir*(z[0]-x)>0;x+=dir*380*dt){
   const b={center:{x},bottom:prev.bottom+900*dt*dt,velocity:{y:900*dt}};
   const choice=chooseRamp([r],b,prev,contact,new Set());assert(choice,`${r.name}: lost support at ${fps}fps`);
   assert.equal(choice.y,rampY(r,x));prev={x,bottom:choice.y};contact=r.id;
 }
 runs++;
}
const r=d.stairs[0],x=(r.x1+r.x2)/2,y=rampY(r,x),p={x,bottom:y};
assert.equal(chooseRamp([r],{center:{x},bottom:y-4,velocity:{y:-680}},p,r.id,new Set()),null,'Jump releases ramp');
assert.equal(chooseRamp([r],{center:{x},bottom:y+4,velocity:{y:150}},p,r.id,new Set([r.id])),null,'S drops through contacted ramp');
assert.equal(chooseRamp([r],{center:{x},bottom:y+85,velocity:{y:0}},{x,bottom:y+80},null,new Set()),null,'No snap from underside');
assert.equal(chooseRamp([r],{center:{x},bottom:y+4,velocity:{y:100}},p,null,new Set(),()=>false),null,'Closed return route stays disabled');
assert(chooseRamp([r],{center:{x},bottom:y+5,velocity:{y:300}},{x,bottom:y-15},null,new Set()),'Falling actor lands on ramp');
console.log(`PASS ${d.stairs.length} ramps, ${runs} bidirectional simulations at 30/60/120 fps; jump, drop, underside and gate rules. Live physics review is separate.`);
