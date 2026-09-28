import fs from 'node:fs';
import assert from 'node:assert/strict';
import Planner from '../src/Systems/BossTraversalPlanner.js';
const map=JSON.parse(fs.readFileSync('assets/tilemaps/MorningstarPort_P4.json'));
const layers=Object.fromEntries(map.layers.map(l=>[l.name,l.objects])),dyn=layers.DYNAMIC;
const rect=o=>[o.x,o.y,o.width,o.height],roof=dyn.find(o=>o.type==='p3_shelter'),door=dyn.find(o=>o.type==='p4_gate'),lift=dyn.find(o=>o.type==='p4_lift');
const spans=dyn.filter(o=>o.type==='p4_bridge_segment');
// The old Underport marker at x5600 is a player stop, only 32px past the door.
// A full-size boss cannot stand there with the door closed. Test real clear
// staging positions on BOTH sides instead of starting a path inside that door.
const points=layers.MARKERS.filter(o=>o.type==='checkpoint'&&!o.name.startsWith('Underport')).map(o=>({name:o.name,x:o.x,y:o.y-95}));
points.push({name:'Underport west door approach',x:5376,y:4097},{name:'Underport east breaker approach',x:5696,y:4257});
const checks=[];
for(const shelter of [true,false])for(const gate of [true,false])for(const bridge of ['retracted','intact','one-destroyed']){
 const solids=layers.COLLISION_SOLID.map(rect);if(shelter)solids.push(rect(roof));if(gate)solids.push(rect(door));
 const platforms=layers.COLLISION_ONEWAY.map(rect);platforms.push(rect(lift));if(bridge!=='retracted')platforms.push(...spans.slice(bridge==='one-destroyed'?1:0).map(rect));
 const planner=new Planner(map.width*map.tilewidth,map.height*map.tileheight,solids,117,175.5,platforms);
 let pairs=0;
 for(const a of points)for(const b of points){
  const route=planner.plan(a,b);assert(route.points.length,`${shelter}/${gate}/${bridge}: ${a.name}->${b.name}: ${route.reason}`);
  let previous=a;for(const p of route.points){assert(planner.clearSegment(previous,p));previous=p;}pairs++;
 }
 checks.push({shelter,gate,bridge,pairs});
}
fs.writeFileSync('docs/map-rework/P5-boss-route-results.json',JSON.stringify({checks,scope:'Actual 117x175.5 boss geometry planner across checkpoints, 12 distinct collision configurations, all returned segments checked. This is a navigation check, not a proof of player jumping reachability or executor behavior.'},null,2));
console.log(`P5: ${checks.length} collision configurations / ${checks.reduce((n,c)=>n+c.pairs,0)} boss checkpoint pairs passed`);

