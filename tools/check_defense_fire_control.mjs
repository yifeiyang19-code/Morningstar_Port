import assert from 'node:assert/strict';
import {FireControlStudy,rayBox} from '../docs/map-rework/defense-fire-control-model.js';
import {gunPointV2,mount,pivotFor} from '../docs/map-rework/turret-rig-v2.js';
const step=(m,seconds,args={aligned:true,inRange:false})=>{for(let i=0;i<Math.ceil(seconds/.02);i++)m.update(.02,args);};
const m=new FireControlStudy();assert.equal(m.hijack(false),false);assert(m.hijack());step(m,2);assert.equal(m.owner,'boss');assert.equal(m.remaining,6);
const shots=[];for(let i=0;i<1200;i++){m.update(.02,{aligned:true});shots.push(...m.events.splice(0).filter(e=>e.type==='shot'));}
assert.equal(shots.length,6);assert.deepEqual(shots.filter(e=>e.laser).map(e=>e.index),[3,6]);assert.equal(m.state,'off');
const counter=new FireControlStudy();counter.hijack();step(counter,2);assert.equal(counter.startCounter(false),false);counter.startCounter(true);step(counter,1,{aligned:false,inRange:true});step(counter,.1,{aligned:false,inRange:false});assert.equal(counter.counter,0);assert.equal(counter.owner,'boss');counter.startCounter(true);step(counter,2.1,{aligned:false,inRange:true});assert.equal(counter.owner,'player');assert.equal(counter.remaining,5);step(counter,2);assert(counter.events.some(e=>e.type==='shot'&&e.owner==='player'));
const pending=new FireControlStudy();pending.hijack();step(pending,2);step(pending,.02);assert.equal(pending.phase,'warning');pending.startCounter(true);pending.counter=1.99;pending.update(.02,{aligned:true,inRange:true});assert.equal(pending.phase,'tracking');assert.equal(pending.owner,'player');assert(!pending.events.some(e=>e.type==='shot'));
const powered=new FireControlStudy();powered.reset(true);powered.hijack();step(powered,22);assert.equal(powered.state,'friendly-idle');
const depart=new FireControlStudy();depart.hijack();depart.update(.1,{activeRegion:false});assert.equal(depart.state,'off');
// Conservative corners for receiver, barrel and recoil unit; every moving point is
// either above the roof or outside its footprint at both orientations and recoil extremes.
for(const dir of [-1,1])for(let angle=-85;angle<=65;angle++)for(const recoil of [0,36]){
 for(const [x,y,w,h] of [[-92,-77,307,117],[184-recoil,-65,317,87],[12,44,289,52]])for(const dx of [0,w])for(const dy of [0,h]){
  const [wx,wy]=gunPointV2(x+dx,y+dy,angle,dir);
  assert(wy<mount.roof[1]||wx<mount.roof[0]||wx>mount.roof[0]+mount.roof[2],`roof overlap at ${dir}/${angle}`);
 }
 assert.deepEqual(gunPointV2(0,0,angle,dir),pivotFor(dir));
}
const a=gunPointV2(501,-21.45,-60,1),u=[.5,Math.sqrt(3)/2];assert(rayBox(a,u,[1360,730,48,200])!==null);assert.equal(rayBox([0,0],[1,0],[100,20,30,20]),null);
console.log('PASS: off-grid hijack; 6 shots / lasers 3,6; counter interruption, retarget and no ammo reset; pending shot cancellation; power restore; leave-region cancellation; 604 direction/angle/recoil combinations clear roof; ordinary line hits cover.');

