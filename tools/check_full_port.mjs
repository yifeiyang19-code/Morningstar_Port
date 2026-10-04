import assert from 'node:assert/strict';
import {buildFullPort,bodyInCabin,CABIN,REGIONS} from '../src/Systems/full-port/FullPortLayout.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import {gunPivot,gunPoint} from '../src/Systems/port-mechanisms/Layout.js';
import {EngineHeatStudy} from '../src/Systems/port-mechanisms/EngineHeat.js';
import fs from 'node:fs';
const d=buildFullPort();
const geometry=[...d.solids,...d.platforms];
// INTEGRATOR inbox 006: preserve assertions and fixtures; report failures and continue.
const checks=[];
async function check(label,verify,knownPending=false){
 try{await verify();checks.push({label,status:'PASS'});console.log('PASS '+label);}
 catch(error){checks.push({label,status:'FAIL',knownPending,error:{name:error.name,message:error.message,stack:error.stack}});console.error('FAIL '+label+(knownPending?' (known construction stage; assertion retained)':'')+': '+error.message);}
}
await check("geometry, controls, lift destinations and cargo sizes",()=>{
assert.equal(d.width,32768);assert.equal(d.height,8192);assert.equal(REGIONS.length,8);
for(const r of geometry)assert([r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.w>0&&r.h>0);
for(const r of REGIONS)assert(geometry.some(g=>g.x>=r.bounds[0]&&g.x<r.bounds[0]+r.bounds[2]&&g.y>=r.bounds[1]&&g.y<=r.bounds[1]+r.bounds[3]),r.id+' lacks geometry');
assert(d.solids.some(r=>r.name==='Dock/Defense sealed riser'&&r.y+r.h===7040));
assert(d.solids.some(r=>r.name==='Cargo chute right wall'&&r.y+r.h===8192));
assert.deepEqual(d.controls.filter(n=>n.kind==='power').map(n=>n.id),['G']);
assert.equal(d.controls.filter(n=>n.kind==='repair').length,0);
assert.deepEqual(d.controls.filter(n=>n.kind==='dial').map(n=>n.id),['A','B']);
assert(d.lifts.find(l=>l.id==='west').ys.every(y=>y<=6272));
assert(d.lifts.find(l=>l.id==='east').ys.includes(7808));
assert(d.crates.length+(d.cargoMass?.rear.length||0)>=60,'Dense foreground and background cargo');for(const b of d.crates){if(!b.graybox)assert(Math.abs(b.w/b.h-585/275)<1e-8);else assert(b.w>=256&&b.h>=176&&b.h<=512,'Greybox uses authored square / long size classes');}
},false);
await check('cargo mass',async()=>{await import('./check_cargo_mass.mjs');});
await check("artwork lamps > 70",()=>{
assert(d.art.filter(o=>o.part==='lamp').length>70);
},true);
await check("expanded turret clearance",()=>{
for(const t of d.turrets)for(const dir of [-1,1])for(let a=-85;a<=65;a++){
 assert(Math.abs(gunPivot(t,dir)[0]-t.x)>1060);
 for(const [x,y,w,h] of [[-92,-77,307,117],[184,-65,317,87]])for(const dx of [0,w])for(const dy of [0,h]){
  const [wx,wy]=gunPoint(t,a,dir,x+dx,y+dy);assert(wy<t.roof||Math.abs(wx-t.x)>1060,'turret crosses its roof');
 }
}
},false);
const b=(x,y,width=40,height=70)=>({x,y,width,height});
await check("original cabin sample 1",()=>{
assert(bodyInCabin(b(17600,6000)));
},false);
await check("original cabin sample 2",()=>{
assert(bodyInCabin(b(14000,6000)));
},false);
await check("original cabin sample 3",()=>{
assert(bodyInCabin(b(20100,6000)));
},false);
await check("original cabin sample 4",()=>{
assert(!bodyInCabin(b(17600,5338)),'standing on top deck is outside');
},false);
await check("original cabin sample 5",()=>{
assert(!bodyInCabin(b(16700,5420)),'stepped ceiling notch is outside');
},false);
await check("original cabin sample 6",()=>{
assert(!bodyInCabin(b(13600,6330)),'outside sloped bow');
},false);
await check("original cabin sample 7",()=>{
assert(!bodyInCabin(b(20600,6250)),'outside sloped stern');
},false);
await check("original cabin sample 8",()=>{
assert(!bodyInCabin(b(17000,6530)),'under keel outside');
},false);
await check("original cabin sample 9",()=>{
assert(bodyInCabin(b(13000,5000,10000,2000)),'enclosing AABB intersects');
},false);
await check("original full-map heat fixture",()=>{
// Test the actual full-map heat method, with different units across both hull sides.
const f=Object.create(FullPortFacilities.prototype);f.heat=new EngineHeatStudy();f.ring={};f.engineLabel={setText(){}};f.units=new Set();f.exposure=new Map();f.s={};
let insideHits=0,outsideHits=0;
for(const [body,inside] of [[b(14000,6000),true],[b(20100,6000),true],[b(13600,6330),false],[b(17600,5338),false]]){const actor={active:true,body:{...body,velocity:{x:100,y:0}}};f.units.add({actor,character:true,rate:1,damage:n=>inside?insideHits+=n:outsideHits+=n});}
f.heat.press('start');f.heat.press('safety');for(let i=0;i<260;i++){for(const u of f.units)u.actor.body.velocity.x=100;f.updateHeat(.05);}assert(insideHits>0);assert.equal(outsideHits,0);
},false);
await check("surviving load falls after support destruction",()=>{
// Visible lift travel and timed power are covered by check_full_port_lifts.mjs.
// Destroying support must make the surviving load fall, rather than hang in mid-air.
{
 const test=Object.create(FullPortFacilities.prototype),values=[100,200,200,100],support=[100,300,200,100],floor=[0,500,1000,40];
 const load={x:100,y:200,w:200,h:100,values,hp:3,sprite:{},obj:{setPosition(x,y){this.x=x;this.y=y;},body:{updateFromGameObject(){}}}};
 test.s={crateSprites:[load],player:{body:{x:2000,y:0,width:40,height:70}},boss:{body:{x:3000,y:0,width:80,height:160}},arena:{allRects:[values,support,floor]}};
 test.updateCrates(.05);assert.equal(load.y,200);test.s.arena.allRects=[values,floor];for(let i=0;i<40;i++)test.updateCrates(.05);assert.equal(load.y,400);assert.equal(values[1],400);assert.equal(load.sprite.y,400);
}
},false);
const failures=checks.filter(check=>check.status==='FAIL');
const report={startedFromOriginalSha256:"7fd54b10a828601851c9153b45ad153576076a0b69eb04aacbccb30e73e4db30",finished:new Date().toISOString(),checks,passed:checks.length-failures.length,failed:failures.length,overall:failures.length?'FAIL':'PASS',counts:{collisionSurfaces:geometry.length,crates:d.crates.length,artworkLamps:d.art.filter(o=>o.part==='lamp').length,regions:REGIONS.length}};
if(process.env.FULL_PORT_CHECK_REPORT)fs.writeFileSync(process.env.FULL_PORT_CHECK_REPORT,JSON.stringify(report,null,2)+'\n');
if(failures.length){console.error('FAIL full map: '+failures.length+' check groups failed; all later groups were attempted.');process.exitCode=1;}
else{
fs.writeFileSync('docs/map-rework/Full-port-runtime-layout.json',JSON.stringify(d,null,2));
console.log(`PASS full map: ${geometry.length} collision surfaces, ${d.crates.length} proportional crates, ${d.art.filter(o=>o.part==='lamp').length} artwork lamps, 8 regions, sealed underground boundary, lift destinations, irregular cabin heat and expanded gun clearance.`);
}
