import assert from 'node:assert/strict';
import { buildFullPort, WORLD } from '../src/Systems/full-port/FullPortLayout.js';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import { SHIP_HULL, CABIN, DOCK_HEAT_ZONES, pointInPolygon } from '../src/Systems/full-port/regions/dock.js';
import { DOCK_REPAIR_SEGMENTS } from '../src/Systems/full-port/regions/dock.repair.js';

// Static occupancy only: this does not simulate walking, Dash, Blink, heat or construction.
// Pending shared integration remains a failing check until the actual map is corrected.
const data = buildFullPort();
const spec = data.ship.dockGreybox;
const arena = Object.create(FullPortArena.prototype);
arena.data = data;
arena.scene = {};
arena.rectBindings = new Map();
arena.createTiledMapOrAdapter();
const ownRows = data.solids.filter(row => row.region === 'dock');
const ownRects = ownRows.map(row => [row.x, row.y, row.w, row.h]);
const solidRects = arena.solidRects;
const PLAYER = { width: 34, height: 70 };
const expectedHull = [[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]];
const expectedRepair = [
 { id:'dock-long', rect:[15740,5880,640,48], order:1, seconds:8 },
 { id:'dock-r1', rect:[16680,5208,200,48], order:2, seconds:4 },
 { id:'dock-r3', rect:[16024,5120,160,48], order:3, seconds:4 },
 { id:'dock-r2', rect:[16480,5104,200,48], order:4, seconds:4 },
 { id:'dock-r4', rect:[15320,4740,320,48], order:5, seconds:6 },
 { id:'dock-r5', rect:[15640,4620,160,48], order:6, seconds:4 }
];
const results = [];
const overlaps = (a,b) => a[0] < b[0]+b[2] && a[0]+a[2] > b[0] && a[1] < b[1]+b[3] && a[1]+a[3] > b[1];
const bodyAt = ([x,y]) => [x-PLAYER.width/2,y-PLAYER.height/2,PLAYER.width,PLAYER.height];
const hits = rect => solidRects.flatMap((solid,index) => overlaps(rect,solid) ? [{ id:data.solids[index].id, name:data.solids[index].name, region:data.solids[index].region || 'interfaces', rect:solid }] : []);
const probe = center => ({ center, body:bodyAt(center), blockers:hits(bodyAt(center)), nativeCornerQueryEmpty:arena.isPlayerAreaEmptyAt(...center,PLAYER.width/2,PLAYER.height/2) });
const sorted = values => [...new Set(values)].sort((a,b) => a-b);
const cuts = (rect,rows,axis) => sorted([rect[axis],rect[axis]+rect[axis+2],...rows.filter(row=>overlaps(rect,row)).flatMap(row=>[Math.max(rect[axis],row[axis]),Math.min(rect[axis]+rect[axis+2],row[axis]+row[axis+2])])]);

// Partition by every rectangle edge, so narrow leaks or blockers cannot fall between samples.
function uncovered(rect,rows) {
 const xs=cuts(rect,rows,0),ys=cuts(rect,rows,1),empty=[];
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
  const cell=[xs[i],ys[j],xs[i+1]-xs[i],ys[j+1]-ys[j]];
  if(!rows.some(row=>row[0]<=cell[0]&&row[1]<=cell[1]&&row[0]+row[2]>=cell[0]+cell[2]&&row[1]+row[3]>=cell[1]+cell[3]))empty.push(cell);
 }
 return empty;
}
function openings(strip,rows) {
 const xs=cuts(strip,rows,0),slices=[];
 for(let i=0;i<xs.length-1;i++){
  const x=(xs[i]+xs[i+1])/2;
  const intervals=rows.filter(row=>x>row[0]&&x<row[0]+row[2]&&row[1]<strip[1]+strip[3]&&row[1]+row[3]>strip[1]).map(row=>[Math.max(strip[1],row[1]),Math.min(strip[1]+strip[3],row[1]+row[3])]).sort((a,b)=>a[0]-b[0]);
  let cursor=strip[1];const gaps=[];
  for(const [top,bottom] of intervals){if(top>cursor)gaps.push([cursor,top]);cursor=Math.max(cursor,bottom);}
  if(cursor<strip[1]+strip[3])gaps.push([cursor,strip[1]+strip[3]]);
  slices.push({x:[xs[i],xs[i+1]],gaps});
 }
 return slices;
}
function check(group,name,run) {
 try { const detail=run();results.push({group,name,passed:true});console.log('PASS '+name+(detail?' '+JSON.stringify(detail):'')); }
 catch(error){results.push({group,name,passed:false});console.error('FAIL '+name+' '+error.message);}
}
function emptyArea(rect,centers) {
 const blockers=hits(rect),probes=centers.map(probe);
 assert.equal(blockers.length,0,JSON.stringify({area:rect,blockers,probes}));
 for(const p of probes)assert.equal(p.blockers.length,0,JSON.stringify(p));
 return {area:rect,probes};
}

console.log('own frozen shape');
const own='own frozen shape';
check(own,'geometry predicates reject slivers and permit edge contact',()=>{
 assert.equal(overlaps([0,0,34,70],[34,0,1,70]),false);
 assert.equal(overlaps([0,0,34,70],[33.5,10,.5,1]),true);
 assert.deepEqual(uncovered([0,0,10,10],[[0,0,4,10],[5,0,5,10]]),[[4,0,1,10]]);
 assert.deepEqual(openings([0,0,10,10],[[0,0,10,4],[0,5,10,5]]),[{x:[0,10],gaps:[[4,5]]}]);
});
check(own,'default damaged hull and enclosed CABIN remain frozen',()=>{
 assert.equal(spec.version,3);assert.equal(spec.state,'damaged');
 assert.deepEqual(SHIP_HULL,expectedHull);assert.deepEqual(data.ship.interior,expectedHull);
 assert.deepEqual(CABIN,[[17780,6336],[20720,6336],[20720,7808],[17780,7808]]);
 assert.deepEqual([data.width,data.height],[WORLD.width,WORLD.height]);
 return {hull:SHIP_HULL,cabin:CABIN};
});
check(own,'approved five functional heat envelopes are deeply frozen and exposed by layout',()=>{
 const expected=[
  {id:'P',boxes:[[17780,6336,2940,1472]]},
  {id:'S1',boxes:[[17240,4144,3480,2128],[12180,6320,5540,1488]]},
  {id:'S2',boxes:[[14680,4144,2560,2128]]},
  {id:'S3',boxes:[[12180,4144,2500,2176]]},
  {id:'S4',boxes:[[12180,3856,8540,240],[19400,2560,1000,1536]]}
 ];
 assert.deepEqual(DOCK_HEAT_ZONES,expected);
 assert.equal(data.dockHeatZones,DOCK_HEAT_ZONES);
 assert(Object.isFrozen(DOCK_HEAT_ZONES));
 for(const zone of DOCK_HEAT_ZONES){
  assert.deepEqual(Object.keys(zone).sort(),['boxes','id']);
  assert(Object.isFrozen(zone));assert(Object.isFrozen(zone.boxes));
  for(const rect of zone.boxes)assert(Object.isFrozen(rect));
 }
 return {zones:DOCK_HEAT_ZONES};
});
for(const [id,x] of [['C1',12100],['C2',20720]])check(own,id+' is the only 420-high opening in its continuous solid outer wall',()=>{
 const strip=[x,4096,80,3804],slices=openings(strip,ownRects);
 assert(slices.length>0);
 for(const slice of slices)assert.deepEqual(slice.gaps,[[5852,6272]],JSON.stringify({strip,slice}));
 assert.equal(6272-5852,420);
 return {strip,openings:slices};
});
check(own,'solid keel closes the complete hull bottom',()=>{
 const keel=ownRows.filter(row=>row.name==='Ship keel');
 assert.equal(keel.length,1);assert.deepEqual([keel[0].x,keel[0].y,keel[0].w,keel[0].h],[12180,7808,8540,92]);
 const bottom=[12100,7808,8700,92];assert.deepEqual(uncovered(bottom,ownRects),[]);
 return {bottom};
});
check(own,'solid upper engine preserves its real 480-high underpass and 620-wide sides',()=>{
 const housing=ownRows.filter(row=>row.name==='Engine housing upper');
 assert.equal(housing.length,1);assert.deepEqual([housing[0].x,housing[0].y,housing[0].w,housing[0].h],[18400,6708,1700,620]);
 assert.deepEqual(uncovered([18400,6708,1700,620],ownRects),[]);
 const passage=[18400,7328,1700,480];assert(!ownRects.some(rect=>overlaps(passage,rect)),'Dock itself must not fill the underpass');
 assert.equal(18400-17780,620);assert.equal(20720-20100,620);assert.equal(6708-6320,388);
 return {housing:[18400,6708,1700,620],passage,topClearance:388};
});
check(own,'H1/H2 local wall openings and I1/I2 metadata remain frozen',()=>{
 for(const slice of openings([17700,6272,80,1628],ownRects))assert.deepEqual(slice.gaps,[[6620,7040],[7388,7808]]);
 assert.deepEqual(spec.engineControls,{start:18000,safety:20600,feet:7808});
 return {H2:[17700,6620,80,420],H1:[17700,7388,80,420],controls:spec.engineControls};
});
check(own,'six repair rectangles, order and duration remain fixed',()=>{
 assert.deepEqual(DOCK_REPAIR_SEGMENTS,expectedRepair);assert.deepEqual(spec.repairSegments,expectedRepair);
 for(const row of DOCK_REPAIR_SEGMENTS)assert.deepEqual(Object.keys(row).sort(),['id','order','rect','seconds']);
 assert.equal(data.platforms.filter(row=>row.dockRepairId).length,0,'Default damaged map must not contain completed repair platforms');
 return {segments:DOCK_REPAIR_SEGMENTS};
});

const exteriorSeals=[
 {id:-38001,rect:[11384,6320,716,656]},
 {id:-38002,rect:[20800,6320,1080,656]}
];
check(own,'two exterior shore seals use fixed negative IDs and matching dark foundation art',()=>{
 const rows=data.solids.filter(row=>row.dockExteriorSeal);assert.equal(rows.length,2);
 assert.deepEqual(rows.map(row=>({id:row.id,rect:[row.x,row.y,row.w,row.h]})),exteriorSeals);
 for(const row of rows){
  assert(row.id<0);assert.equal(row.region,'dock');assert.equal(row.graybox,true);
  const art=data.art.filter(object=>object.id===row.id);assert.equal(art.length,1);
  assert.equal(art[0].kind,'roomBay');assert.equal(art[0].fill,'#202a32');assert.equal(art[0].dockExteriorSeal,true);
  assert.deepEqual([art[0].x,art[0].y,art[0].w,art[0].h],[row.x,row.y,row.w,row.h]);
 }
 return {seals:exteriorSeals};
});
for(const seal of exteriorSeals)check(own,'full 6320-to-6976 exterior range is solid for ID '+seal.id,()=>{
 const empty=uncovered(seal.rect,ownRects);assert.deepEqual(empty,[],JSON.stringify({rect:seal.rect,empty}));
 return seal;
});
check(own,'exterior seals do not duplicate the shared Dock/Defense riser',()=>{
 const risers=data.solids.filter(row=>row.name==='Dock/Defense sealed riser');assert.equal(risers.length,1);
 const riser=risers[0],rect=[riser.x,riser.y,riser.w,riser.h];assert.deepEqual(rect,[21880,6272,136,768]);
 for(const seal of exteriorSeals)assert.equal(overlaps(seal.rect,rect),false,JSON.stringify({seal,riser:rect}));
 return {riser:rect};
});

console.log('pending shared integration (full-map solidRects, not Dock-only rows)');
const pending='pending shared integration';
check(pending,'H2 full 420-high personnel opening is free of the old roof',()=>emptyArea([17683,6620,114,420],[[17740,7005]]));
check(pending,'H1 full 420-high personnel opening is free of the old basement fill',()=>emptyArea([17683,7388,114,420],[[17740,7773]]));
for(const [id,x] of [['I1',spec.engineControls.start],['I2',spec.engineControls.safety]])check(pending,id+' standing body is free and supported at B2',()=>{
 const center=[x,spec.engineControls.feet-PLAYER.height/2],body=bodyAt(center),p=probe(center);
 assert.equal(p.blockers.length,0,JSON.stringify(p));
 assert(pointInPolygon(...center,CABIN));
 const support=[body[0],spec.engineControls.feet,PLAYER.width,1];assert.deepEqual(uncovered(support,ownRects),[],'The entire standing footprint needs its frozen floor');
 return p;
});
check(pending,'entire engine 1700-by-480 lower passage is free of the old basement fill',()=>emptyArea([18400,7328,1700,480],[[18417,7568],[19250,7568],[20083,7568]]));
for(const [id,center] of [
 ['bow below hull',[11900,8135]],['below keel',[12500,8135]],['stern below hull',[21100,8135]],
 ['bow below G shore',[11900,6650]],['stern below G shore',[21100,6650]],
 ['bow lower shore band',[11900,6900]],['stern lower shore band',[21100,6900]]
])check(pending,id+' cannot hold a 34-by-70 body in an exterior sealed air pocket',()=>{
 const p=probe(center),b=p.body;
 assert(b[0]>=0&&b[1]>=0&&b[0]+b[2]<=data.width&&b[1]+b[3]<=data.height);
 for(const [x,y] of [[center[0],center[1]],[b[0],b[1]],[b[0]+b[2],b[1]],[b[0],b[1]+b[3]],[b[0]+b[2],b[1]+b[3]]])assert(!pointInPolygon(x,y,SHIP_HULL),'Exterior probe must stay outside the hull');
 assert(p.blockers.length>0,JSON.stringify({...p,problem:'Complete player AABB fits in exterior air; static Blink destination candidate, not a real Blink test'}));
 return p;
});

for(const group of [own,pending]){
 const checks=results.filter(result=>result.group===group),failed=checks.filter(result=>!result.passed).length;
 console.log(group+': '+(checks.length-failed)+' PASS, '+failed+' FAIL');
}
console.log('Static occupied-space checks only. No player input, Dash/Blink route, heat or repair-runtime acceptance is claimed; frozen 500-clearance differences are not changed by this checker.');
process.exitCode=results.some(result=>!result.passed)?1:0;
