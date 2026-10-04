import assert from 'node:assert/strict';
import {MISSILE_MUZZLE,missileMuzzle,missileFireAt,MISSILE_TUNING} from '../src/Systems/full-port/FullPortArsenal.js';

const pose={x:2000,y:7808,scaleX:25/6,scaleY:25/6,originX:.5,originY:90/96,
 frame:{name:5,realWidth:96,realHeight:96},texture:{key:'boss_attack'}};
assert.equal(MISSILE_MUZZLE.frame,5);
assert.deepEqual(MISSILE_MUZZLE.ports,[{x:66.5,y:48.5},{x:65.5,y:50.5}]);
for(let index=0;index<16;index++){
 const port=MISSILE_MUZZLE.ports[index%2],right=missileMuzzle(pose,index),left=missileMuzzle({...pose,flipX:true},index);
 assert.equal(right.port,index%2);assert.equal(right.frame,5);assert.equal(right.texture,'boss_attack');
 assert(Math.abs(right.x-(pose.x+(port.x-48)*25/6))<1e-8);
 assert(Math.abs(right.y-(pose.y+(port.y-90)*25/6))<1e-8);
 assert(Math.abs(right.x+left.x-2*pose.x)<1e-8,'Mirrored ports stay on actual arm cannon');
 assert.equal(left.y,right.y);
 const recoil=missileMuzzle({...pose,x:pose.x-10},index);assert.equal(recoil.x,right.x-10);assert.equal(recoil.y,right.y);
}
const registered=missileMuzzle({...pose,displayOriginX:44,displayOriginY:88,originX:0,originY:0},0);
assert.equal(registered.x,pose.x+(66.5-44)*25/6);assert.equal(registered.y,pose.y+(48.5-88)*25/6);
const rotated=missileMuzzle({...pose,rotation:Math.PI/2},0),native=missileMuzzle(pose,0);
assert(Math.abs(rotated.x-(pose.x-(native.y-pose.y)))<1e-8);
assert(Math.abs(rotated.y-(pose.y+(native.x-pose.x)))<1e-8);
assert.deepEqual(Array.from({length:16},(_,i)=>missileFireAt(i)),
 [1100,1150,1200,1250,1450,1500,1550,1600,1800,1850,1900,1950,2150,2200,2250,2300]);
assert.equal(MISSILE_TUNING.boost,200);assert.equal(MISSILE_TUNING.converge,120);
console.log('PASS missile muzzle: native frame5 dual ports, mirrored/origin/recoil/rotation mapping; unchanged16 shots,4x4 bursts,200+120ms guidance');
