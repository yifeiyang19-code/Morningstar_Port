import fs from 'node:fs';
import assert from 'node:assert/strict';
import Planner from '../src/Systems/BossTraversalPlanner.js';
const m=JSON.parse(fs.readFileSync('assets/tilemaps/MorningstarPort_P2.json'));
const layers=Object.fromEntries(m.layers.map(l=>[l.name,l.objects]));
const baseline=JSON.parse(fs.readFileSync('assets/tilemaps/MorningstarPort_P1.json'));
for(const name of ['COLLISION_SOLID','COLLISION_ONEWAY','LADDERS','REFERENCE','REGIONS']) {
  assert.deepEqual(layers[name],baseline.layers.find(l=>l.name===name).objects,`approved P1 geometry changed: ${name}`);
}
const solids=layers.COLLISION_SOLID.map(o=>[o.x,o.y,o.width,o.height]);
const planner=new Planner(12288,4480,solids,117,175.5,layers.COLLISION_ONEWAY.map(o=>[o.x,o.y,o.width,o.height]));
const points=layers.MARKERS.filter(o=>o.type==='checkpoint').map(o=>({name:o.name,x:o.x,y:o.y-95}));
const results=[];
for(const a of points)for(const b of points){
 const p=planner.plan(a,b);assert(p.points.length,`${a.name} to ${b.name}: ${p.reason}`);
 assert(planner.clearOfPlatforms(p.points.at(-1).x,p.points.at(-1).y));
 let previous=a;
 for(const q of p.points){assert(planner.clearSegment(previous,q),`unsafe segment ${a.name} to ${b.name}`);previous=q;}
 results.push({from:a.name,to:b.name,waypoints:p.points.length,expanded:p.expanded});
}
const sealed=new Planner(800,800,[[350,0,100,800]],117,175.5);
assert.equal(sealed.plan({x:160,y:400},{x:640,y:400}).reason,'disconnected');
assert(!planner.clearAt(20,20));
fs.writeFileSync('docs/map-rework/P2-planner-results.json',JSON.stringify(results,null,2));
console.log(`Validated ${results.length} checkpoint pairs and all swept segments; sealed-wall path rejected.`);

