import assert from 'node:assert/strict';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import {bridgeTarget} from '../src/Systems/full-port/FullPortBridgeCut.js';

// Check the actual arena adapters: invisible platforms must not survive an art removal.
const created=[],scene={solidBodies:[],platformBodies:[]},arena=new FullPortArena(scene);
arena.createStaticRect=(name,x,y,w,h,group,meta)=>{created.push({name,x,y,w,h,...meta});return {body:{enable:true}};};
arena.createTiledMapOrAdapter();arena.createStaticCollisionBodies();
const d=arena.data,shape=r=>[r.x,r.y,r.w,r.h];
const removed=[[8830,192,3760,80],[7820,1056,1700,40],[12040,1080,1560,40]];
for(const rect of removed){
 const same=r=>shape(r).every((n,i)=>n===rect[i]);
 assert(![...d.solids,...d.platforms].some(same),'Removed C3 surface is absent from source geometry');
 assert(!created.some(same),'Removed C3 surface has no collision body');
 assert(!arena.allRects.some(r=>r.every((n,i)=>n===rect[i])),'Removed C3 surface has no navigation rectangle');
 assert(!d.art.some(o=>o.kind==='deck'&&same(o)),'Removed C3 surface has no deck artwork');
}
assert(!d.art.some(o=>o.kind==='trussRun'&&o.x===8830&&o.y===278),'Removed upper span has no hanging truss');
assert.equal(bridgeTarget({arena},11000,192),null,'Bridge skill cannot target removed deck');
assert(bridgeTarget({arena},14000,480),'Adjacent bridge still has a live collision binding');

// 2026-10-02 approved west atrium replaces the old solid full-width tower roof.
assert(!d.platforms.some(r=>shape(r).every((n,i)=>n===[160,128,3072,80][i])),
 'Approved west atrium must not be re-sealed by the historical roof');
assert.deepEqual(d.platforms.filter(r=>r.name==='Broken bridge main').map(shape),[
 [3232,128,1952,80],[5510,320,2960,80],
 [12960,480,4180,80],[17500,288,3640,80],[21500,128,4096,80],
 [25956,128,3420,80],[29376,128,3072,80]
],'Every bridge outside this removal retains its authored shape');
// 2026-10-01 approved Cargo bridge gap removes this recovery platform.
assert(![...d.solids,...d.platforms].some(r=>shape(r).every((n,i)=>n===[4640,880,1580,40][i])),
 'Approved Cargo bridge gap remains open without an obsolete recovery ledge');
assert.deepEqual(d.platforms.filter(r=>r.name==='Bridge recovery catwalk').map(shape),[
 [13500,1392,1260,40],[14590,1136,1280,40],
 [16400,1040,1900,40],[20700,512,1900,40],[24900,512,1900,40]
],'All other recovery catwalks remain');

const mast=d.art.find(o=>o.name==='Shore crane mast'),boom=d.art.find(o=>o.name==='Shore crane boom');
assert.deepEqual(shape(mast),[11900,640,128,5632]);
assert.equal(boom.x+boom.w,mast.x+mast.w,'C3 boom ends flush at the mast east edge');
assert.equal(d.cargoMass.features.find(o=>o.tag==='C3').w,boom.w,'C3 feature matches its artwork geometry');
assert(!created.some(o=>['Shore crane mast','Shore crane boom'].includes(o.name)),'C3 artwork does not create a standing or blocking body');
assert.deepEqual(d.cranes.map(c=>[c.id,c.x,c.top,c.w,c.loadX,c.clawY]),[
 ['C1',7050,1280,2864,8050,2220],['C2',9850,2432,1464,10170,3200]
],'C1 and C2 loaded cranes remain intact');

// The existing E approach remains an open player-sized exit below C3.
const approach=d.stairs.find(r=>r.tag==='E'),landing=d.solids.find(r=>r.tag==='E landing');
assert.deepEqual([approach.x1,approach.y1,approach.x2,approach.y2],[11064,4992,11664,4608]);
assert.deepEqual(shape(landing),[11664,4608,550,72]);
assert(d.solids.some(r=>r.tag==='R14'&&r.x+r.w===approach.x1&&r.y===approach.y1),'E begins at the unchanged Cargo rack edge');
const hits=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
for(let n=0;n<=20;n++){
 const t=n/20,x=approach.x1+(approach.x2-approach.x1)*t,feet=approach.y1+(approach.y2-approach.y1)*t;
 assert(!d.solids.some(r=>hits({x:x-17,y:feet-70,w:34,h:70},r)),'E keeps player-sized clearance in both directions');
}
assert(d.solids.some(r=>r.name==='dock west rim'&&r.x<=landing.x&&r.x+r.w>=landing.x+landing.w),'Quay landing retains ground below its open edge');
console.log('PASS C3 geometry: removed art / collision / navigation, intact neighboring bridges and cranes, flush boom, open E exit');
