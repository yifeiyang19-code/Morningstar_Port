import assert from 'node:assert/strict';
import {cranePoint,craneSurface,craneCanOperate,advanceCraneProgress,clippedCraneFall,craneSweepHits,CRANE_RELEASE_SECONDS} from '../src/Systems/full-port/CargoCraneMotion.js';
// Contact uses the same tilted endpoints as the visible spreader, both sway extremes.
for(const angle of [-.13,0,.13]){const c={x:8050,cy:2220,loadW:768,angle};for(const local of [40,424,808]){const [x,y]=cranePoint(c,local,20);assert(Math.abs(craneSurface(c,x).y-y)<1e-9);}assert(Math.abs(craneSurface(c,8100).y-craneSurface(c,8650).y)>50||angle===0);}
// E must accumulate exactly 15s; releasing E and being off the claw cannot advance it.
const c={phase:'suspended',progress:0};for(let i=0;i<300;i++)advanceCraneProgress(c,1/60,true);const paused=c.progress;for(let i=0;i<600;i++)assert.equal(advanceCraneProgress(c,1/60,false),false);assert.equal(c.progress,paused);for(let i=0;i<599;i++)assert.equal(advanceCraneProgress(c,1/60,true),false);assert(advanceCraneProgress(c,1/60,true));assert(Math.abs(c.progress-CRANE_RELEASE_SECONDS)<1e-8);c.phase='landed';assert.equal(advanceCraneProgress(c,1,true),false);
// A long frame must stop at the upper shelf, never reach a unit below the shelf.
const load={fallX:100,y:100,loadW:200,loadH:100,vy:3000,values:[100,50,200,22]};const upper=[80,260,260,30],lower=[0,500,1000,40];const hit=clippedCraneFall(load,.1,[load.values,lower,upper]);assert.equal(hit.y,160);assert.equal(hit.floor,260);assert.equal(hit.landed,true);assert(craneSweepHits(hit.swept,{x:180,y:210,width:34,height:45}));assert(!craneSweepHits(hit.swept,{x:180,y:260,width:34,height:70}));assert(!craneSweepHits(hit.swept,{x:180,y:310,width:34,height:70}));
const clear=clippedCraneFall(load,.1,[lower]);assert(clear.y>hit.y);assert(craneSweepHits(clear.swept,{x:180,y:310,width:34,height:70}));
assert.equal(clippedCraneFall({...load,fallX:500},.1,[upper]).landed,false,'Non-overlapping shelf cannot stop the load');
assert.equal(clippedCraneFall({...load,y:400},.01,[upper]).landed,false,'A shelf already above the load cannot pull it upward');
console.log('PASS C1: tilted endpoints, 15s retained progress, interrupted E, earliest terrain clipping, shielded and exposed units.');

// A real non-DOT hit pauses E during the existing hurt animation, without erasing progress.
assert(!craneCanOperate({phase:'suspended'},true,true,1199,1200));
assert(craneCanOperate({phase:'suspended'},true,true,1200,1200));
assert(!craneCanOperate({phase:'suspended'},false,true,1300,1200));
assert(!craneCanOperate({phase:'landed'},true,true,1300,1200));
console.log('PASS C1: existing hurt window pauses operation; grounded E resumes afterward.');

// Both physical top edges match their visible parts, without changing the C1 art offset.
for(const [id,x,cy,standY] of [['C1',8050,2220,20],['C2',10170,3200,0]]){
 for(const angle of [-.13,0,.13])for(const u of [40,424,808]){
  const c={id,x,cy,standY,loadW:768,angle};const [px,py]=cranePoint(c,u,standY);
  assert(Math.abs(craneSurface(c,px).y-py)<1e-9);
 }
}
const independent=[{id:'C1',phase:'suspended',progress:0},{id:'C2',phase:'suspended',progress:0}];
for(let i=0;i<900;i++){advanceCraneProgress(independent[0],1/60,false);advanceCraneProgress(independent[1],1/60,true);}
assert.equal(independent[0].progress,0);assert(Math.abs(independent[1].progress-15)<1e-8);
console.log('PASS C1/C2: each top edge matches its art; progress belongs only to the operated crane.');
