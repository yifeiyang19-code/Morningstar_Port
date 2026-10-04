import assert from 'node:assert/strict';
import {buildFullPort,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
import {rampY} from '../src/Systems/full-port/RampTraversal.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';

const d=buildFullPort(),corridors=d.stairs.filter(s=>s.name.startsWith('West corridor '));
if(d.westGreybox){
 const g=d.westGreybox,fs=['G','1F','2F','3F','4F','5F','T'];
 assert.deepEqual(g.floors,fs,'The six storeys fill G through the roof');
 assert.deepEqual(fs.map(f=>FLOORS[f]),[6272,5248,4224,3200,2176,1152,128],'Approved west floor lines');
 for(let i=1;i<fs.length;i++)assert.equal(FLOORS[fs[i-1]]-FLOORS[fs[i]],1024,'Every west storey is 1024 high');
 assert.equal(corridors.length,0,'The superseded fixed floor-to-floor corridors are removed');
 assert.equal(g.platforms.length,24,'The atrium and roof have twenty-four fixed jump stages');
 assert.equal(g.mezzanines.length,6,'Every storey has a real architectural half-height landing');
 assert(g.mezzanines.every(m=>m.mezzanine&&d.solids.includes(m)),'Mezzanines are physical surfaces, not fake artwork');
 let feet=FLOORS.G;
 for(const p of g.platforms){
  assert.equal(feet-p.y,p.rise,`Stage ${p.step} preserves its actual rise`);
  assert(p.rise>=180&&p.rise<=380,`Stage ${p.step} is within the ordinary jump envelope`);
  assert(p.w>=(p.step===21?144:p.step===22?296:360)&&p.h>0,`Stage ${p.step} fits the real body and its declared architectural landing`);
  assert(p.x>=880&&p.x+p.w<=2784,`Stage ${p.step} remains outside the elevator and vent shafts`);
  assert(d.solids.some(r=>r.x===p.x&&r.y===p.y&&r.w===p.w&&r.h===p.h),`Stage ${p.step} has solid top, underside and sides`);
  assert(!d.platforms.some(r=>r.x===p.x&&r.y===p.y&&r.w===p.w&&r.h===p.h),`Stage ${p.step} is not a one-way slab`);
  feet=p.y;
 }
 assert.equal(feet,FLOORS.T,'The non-powered atrium route reaches the roof');
 assert(g.platforms.filter(p=>p.rise>=180&&p.rise<=224).length>=6,'Each storey mixes in ordinary single-jump stages');
 assert(g.platforms.some(p=>p.rise>251.25),'The route also contains deliberate double-jump stages');
 assert(new Set(g.platforms.map(p=>p.side)).size>=2,'Jump stages switch sides across the atrium');
 const up=g.routes.atrium.filter(p=>p.jump&&p.step);
 assert.equal(up.length,24,'The input-only atrium route covers every fixed jump stage');
 assert(up.some(p=>p.jump==='single')&&up.some(p=>p.jump===true),'The route explicitly checks both single and double jumps');
 assert(up.every(p=>Number.isFinite(p.takeoff)),'Every jump has a supported takeoff checkpoint');
 assert(g.routes.plates.length>0,'A separate route exercises the fallen floor slabs');
 const fallen=d.stairs.filter(r=>Math.min(r.y1,r.y2)>=FLOORS.T&&Math.max(r.y1,r.y2)<=FLOORS.G&&Math.max(r.x1,r.x2)<2784);
 assert.equal(fallen.length,2,'Damage is concentrated in two attached floor plates, not repeated stairs');
 assert(fallen.every(r=>r.rail===false),'The tower has no indoor railings');
 const west=d.lifts.find(l=>l.id==='west'),crown=d.lifts.find(l=>l.id==='crown');
 assert.deepEqual(west.stops,['G','5F']);assert.deepEqual(west.ys,[FLOORS.G,FLOORS['5F']]);
 assert.deepEqual(crown.stops,['5F','T']);assert.deepEqual(crown.ys,[832,FLOORS.T],'Approved raised 5F crown landing');assert.equal(crown.x,580);assert.equal(crown.w,300);assert.equal(west.x+west.w,crown.x+crown.w,'The two lifts share their right facade');assert.deepEqual(g.transfer.route.map(p=>[p.x,p.y]),[[1360,1152],[1472,952],[1360,832],[960,832]],'Approved two single-jump exchange route');assert.deepEqual(g.transfer.route.filter(p=>p.jump).map(p=>p.rise),[200,120]);assert(!d.solids.some(r=>r.bypass),'The superseded 1280 bypass is absent');assert(d.solids.some(r=>r.name==='West crown 5F raised landing'&&r.x===880&&r.y===832&&r.w===520&&r.h===48));assert(crown.requiresG,'The faster crown lift still requires G power');
 assert(d.liftShafts?.length>=2,'Both west elevators have explicit sealed shaft data');
 const clearDrop=g.drop;assert(clearDrop.w>=34+64,'The fall channel has margin around the real player body');
 for(const r of g.plates)assert(Math.max(r.x1,r.x2)<=clearDrop.x||Math.min(r.x1,r.x2)>=clearDrop.x+clearDrop.w,'Fallen plates leave the fall channel clear');
 for(const r of d.solids.filter(r=>r.westGrey&&r.y>=128&&r.y<6272))assert(r.x+r.w<=clearDrop.x||r.x>=clearDrop.x+clearDrop.w,'No fixed balcony, partition or lift wall blocks the continuous fall channel');
 assert(d.liftShafts.every(sh=>sh.x+sh.w+40<g.routes.atrium.at(-1).x),'Elevator shafts never divide the roof route from A1');

 assert.equal(g.vent.from,'G');assert.equal(g.vent.to,'2F');assert.equal(g.vent.y,FLOORS['2F']);
 assert.equal(g.vent.y+g.vent.h,FLOORS.G);assert(g.vent.w>=70,'The vent admits the actual player body');
 assert.equal(g.vent.corePending,true,'Vent geometry does not pretend that the pending core airflow is implemented');
 assert(d.art.filter(o=>o.westFloorPipe).length>=6,'Every storey has declared floor-underside pipe appearance');
 assert.equal(d.art.filter(o=>o.westFloorGrate).length,0,'2026-10-03: no fixed shaft-jet grates in tower or west underground');
}else{
assert.equal(corridors.length,5,'Approved corridor standard continues through the west tower');
const floors=['G','1F','2F','3F','4F','5F'];
for(const [i,r] of corridors.entries()){
 assert(r.x2>r.x1&&r.y2<r.y1,'Each corridor runs from lower left to upper right');
 assert.equal(r.y1,FLOORS[floors[i]]);assert.equal(r.y2,FLOORS[floors[i+1]]);
 const arrival=d.platforms.find(p=>p.x===r.x2&&p.y===r.y2);
 assert(arrival&&arrival.w>=300,'The ramp must meet a real, useful arrival floor');
 for(let x=r.x1;x<=r.x2;x+=4){
  const feet=rampY(r,x),head=feet-70;
  for(const p of d.platforms.filter(p=>p.name.startsWith('West ')))
   assert(!(x+17>p.x&&x-17<p.x+p.w&&feet>p.y+12&&head<p.y+p.h-1),`${r.name}: head/body passes through ${p.name} at x=${x}`);
 }
 assert.equal(r.rail,false);
 const lip=d.platforms.find(p=>p.name===`West ${floors[i+1]} west`);
 const highestHead=rampY(r,lip.x+lip.w+17)-70-config.jumpPower**2/(2*900);
 assert(highestHead>lip.y+lip.h+8,'The slab end must clear a complete single jump, not only a standing actor');
}
const piers=d.art.filter(o=>o.name==='West exterior pier');
assert.equal(piers.length,1,'The tower has one exterior pier, not duplicate posts');
assert.equal(piers[0].x+180,3232,'Exterior outline agrees with the west region edge');
}
assert(!d.art.some(o=>o.kind==='samplePortal'&&o.x<4960),'A decorative portal must not spill into Cargo');
// Whole Cargo now carries an explicit support graph; checked by check_cargo_mass.mjs.
assert(!d.art.some(o=>o.kind==='part'&&o.part==='serviceDoor'&&o.x<3232&&o.y>4500&&o.y<6272),'Sample doors have no function');
assert(!d.art.some(o=>o.kind==='pipe'&&o.x<3232&&o.y>4500&&o.y<7000&&!o.westFloorPipe),'Only approved floor-underside pipes may replace the removed decorative cross-pipes');
assert(!d.art.some(o=>o.part==='sampleEquipment'),'Unconnected Cargo wall equipment must be absent');
assert(!d.platforms.some(p=>p.name==='Cargo transfer ledge'&&p.y===5824),'The redundant hanging ledge was removed');
assert(![...d.platforms,...d.solids,...d.art].some(p=>p.name==='Cargo transfer ledge'&&p.y===5568),'The circled 1F link has neither artwork nor invisible collision');
assert(![...d.platforms,...d.solids,...d.art].some(p=>p.y===4864&&p.x>=4420&&p.x<4880&&(p.name==='Cargo shuttle stop'||p.name==='Cargo transfer ledge')),'The circled upper stop, duplicate ledge and attached rail artwork are all removed');
assert(d.solids.some(p=>p.name==='Cargo load deck'&&p.tag==='R5'&&p.y===4096&&p.x===4350),'Keep the real cargo-bearing rack connected to A2');
assert(d.shuttle&&d.controls.some(c=>c.id==='shuttle-west')&&d.controls.some(c=>c.id==='shuttle-cargo'),'Removing the redundant station must not disable the moving platform mechanism');
const basement=d.walls.find(w=>w.name==='West basement wall backing');
assert(basement&&basement.y<=FLOORS.G&&basement.y+basement.h>=FLOORS.B2,'Basement wall overlaps behind the G slab and reaches B2');
assert(basement.x<=960&&basement.x+basement.w>=4960,'Wall coverage spans the complete reviewed seam');
const landing=d.platforms.find(p=>p.name==='B1 return landing');
assert(landing.requiresB&&d.art.find(o=>o.id===landing.id).requiresB,'B1 landing collision and art share the unlock state');
assert(d.platforms.filter(p=>p.name.startsWith('West ')).every(p=>p.rail===false),'No indoor railings on west floors');
// The superseded one-screen layout is replaced by the user-requested whole mountain.
await import('./check_cargo_mass.mjs');
console.log(d.westGreybox?'PASS: six-storey atrium greybox, solid jump stages, roof route, fallen plates, sealed lifts and preserved Cargo / basement contracts.':'PASS: approved west tower corridors and clearance remain unchanged; whole Cargo has a checked support graph.');
