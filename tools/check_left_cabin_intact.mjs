import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildFullPort,CABIN} from '../src/Systems/full-port/FullPortLayout.js';
const d=buildFullPort(),spec=d.ship.dockGreybox,left=spec.leftCabin;
assert.equal(left.stage,'intact-pending');
assert.deepEqual(left.bounds,[13460,5408,3620,1024]);
assert.deepEqual(left.floors,{deck:5408,middle:5888,lower:6432});
const shape=r=>[r.x,r.y,r.w,r.h];
assert.deepEqual(d.platforms.filter(r=>r.leftCabinBase).map(shape),[
 [13460,5408,3580,42],[13460,5888,3620,42]
],'Deck and middle are single uninterrupted plates at fixed elevations');
assert.deepEqual(d.solids.filter(r=>r.leftCabinBase).map(shape),[[13460,6432,3620,42]],'Lower deck stays solid and continuous');
assert(!d.platforms.some(r=>r.name.startsWith('Cold ')&&r.name.includes('fragment')));
const ribs=d.art.filter(r=>r.name==='Cold intact rib');
assert.equal(ribs.length,9);
assert.deepEqual(ribs.map(r=>r.x+r.w/2),left.ribCenters);
for(let i=1;i<ribs.length;i++)assert.equal(ribs[i].x-ribs[i-1].x,left.ribSpacing);
for(const rib of ribs){
 assert.deepEqual([rib.y,rib.w,rib.h],[5408,32,1024]);
 assert(![...d.solids,...d.platforms,...d.stairs].some(r=>r.id===rib.id),'Rib is visual structure, never a foothold');
 assert.equal(rib.fill,'#585858');
}
const stairs=d.stairs.filter(r=>r.leftCabinBase);
assert.deepEqual(stairs.map(r=>[r.x1,r.y1,r.x2,r.y2]),[
 [15220,6432,14500,5888],[14300,5888,13580,5408],[15420,5888,16120,5408]
],'Every original staircase is one complete ramp');
for(const row of [...d.platforms,...d.solids,...stairs].filter(r=>r.leftCabinBase)){
 const art=d.art.find(r=>r.id===row.id);assert(art);
 assert.equal(art.fill,row.kind==='stairs'||row.x1!==undefined?'#eeeeee':'#bdbdbd');
}
assert.deepEqual(spec.repair.targets,[],'Unapproved damage has no live repair targets');
assert.equal(spec.repair.state,'intact-pending');
assert.deepEqual(CABIN,[[17080,5448],[19560,5448],[19560,6432],[17080,6432]]);
assert.deepEqual(spec.room,{x:17040,y:5408,w:2560,h:1024});
assert.deepEqual(spec.engineControls,{start:17200,safety:19200,feet:6432});
assert.deepEqual(d.solids.filter(r=>r.name==='Ship bow wall').map(shape),[[13390,5408,70,1024]],'Bow remains a continuous unclimbable wall');
assert.deepEqual(d.solids.filter(r=>r.name==='Engine left upper wall').map(shape),[[17000,5408,80,240]]);
assert.deepEqual(d.solids.filter(r=>r.name==='Engine left middle wall').map(shape),[[17000,5888,80,304]]);
// Optional complete local baseline checks every outside property and numeric ID.
// It is acceptance evidence, not a committed fixture of unapproved draft geometry.
if(process.argv[2]){
 const before=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const changed=r=>r.leftCabinBase||r.name==='Cold lower floor'||/^Cold (middle|roof) fragment /.test(r.name||'')||/^C[13] (lower|upper) broken stair /.test(r.name||'');
 for(const field of ['solids','platforms','stairs','walls','art','crates','cranes','lifts','controls','fans','turrets'])assert.deepEqual(d[field].filter(r=>!changed(r)),before[field].filter(r=>!changed(r)),field+' outside the left-cabin draft must retain exact values and IDs');
 const a=structuredClone(d),b=structuredClone(before);
 for(const field of ['solids','platforms','stairs','walls','art','crates','cranes','lifts','controls','fans','turrets']){delete a[field];delete b[field];}
 for(const item of [a,b]){delete item.ship.dockGreybox.leftCabin;delete item.ship.dockGreybox.repair;}
 assert.deepEqual(a,b,'World, heat room, all facilities and regional data remain unchanged');
}
console.log('PASS: intact left cabin; 3 continuous floors, 9 evenly spaced nonstandable ribs, 3 whole stairs, repair paused; engine and unclimbable boundaries preserved. Structural check only; live route testing awaits user approval.');
