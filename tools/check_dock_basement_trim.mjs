import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import {buildWorldInterfaces,buildDockBasementInterface,appendSharedFixtures} from '../src/Systems/full-port/regions/interfaces.js';
import {buildWest} from '../src/Systems/full-port/regions/west.js';
import {buildCargo} from '../src/Systems/full-port/regions/cargo.js';
import {buildDock} from '../src/Systems/full-port/regions/dock.js';
import {buildDefense} from '../src/Systems/full-port/regions/defense.js';
import {buildEast} from '../src/Systems/full-port/regions/east.js';
import {buildBridge} from '../src/Systems/full-port/regions/bridge.js';
import {buildUnderWest} from '../src/Systems/full-port/regions/underWest.js';
import {buildUnderEast} from '../src/Systems/full-port/regions/underEast.js';
import BlinkAbility from '../src/PlayerAbilities/BlinkAbility.js';
import DirectionalDash from '../src/PlayerAbilities/DirectionalDash.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';

// Coordinate handoff fixture: import the real approved Dock builder without
// copying it into this branch or changing the shared module / runtime entry.
const DOCK_COMMIT='9ab6f203cedbc7956cafb4707151ae977ec1a3b5';
const HANDOFF_COMMIT='bdc82d25dbd4f91cb30bf5e3fd90da2c4605bbe4';
const show=(sha,path)=>execFileSync('git',['show',sha+':'+path],{encoding:'utf8'});
const dataImport=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const dockPath='src/Systems/full-port/regions/dock.js';
const dockSource=show(DOCK_COMMIT,dockPath);
assert.equal(show(HANDOFF_COMMIT,dockPath),dockSource,'Latest handoff must retain the approved ship geometry');
const {DOCK_REPAIR_SEGMENTS}=await dataImport(show(DOCK_COMMIT,'src/Systems/full-port/regions/dock.repair.js'));
const {buildDock:newDock,SHIP_HULL}=await dataImport(dockSource.replace(/^import[^\n]+\r?\n/,
 'const DOCK_REPAIR_SEGMENTS='+JSON.stringify(DOCK_REPAIR_SEGMENTS)+';\n'));
const oldSource=show('6eb8f5e','src/Systems/full-port/regions/underEast.js');
const oldUnderEast=new Function('buildDockBasementInterface',oldSource
 .replace(/^import[^\n]+\r?\n/,'').replace('export function buildUnderEast','function buildUnderEast')+
 '\nreturn buildUnderEast;')(buildDockBasementInterface);
const build=(dock=newDock,underEast=buildUnderEast,mutate=null)=>{
 const ctx=createLayoutContext();
 for(const step of [buildWorldInterfaces,buildWest,buildCargo,dock,buildDefense,buildEast,buildBridge,buildUnderWest])step(ctx);
 mutate?.(ctx.d);underEast(ctx);appendSharedFixtures(ctx);return ctx.d;
};
const current=build(buildDock),baseline=build(buildDock,oldUnderEast),before=build(newDock,oldUnderEast),after=build();
const trim=after.underEastControlRoom.dockBasementTrim;
const rect=r=>[r.x,r.y,r.w,r.h];
const polygon=([x,y,w,h])=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const area=poly=>Math.abs(poly.reduce((sum,a,i)=>{const b=poly[(i+1)%poly.length];return sum+a[0]*b[1]-b[0]*a[1];},0))/2;
const eps=1e-6;
function clip(poly,axis,limit,sign){
 const out=[];
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],ai=(a[axis]-limit)*sign>=-1e-9,bi=(b[axis]-limit)*sign>=-1e-9;
  if(ai!==bi){const t=(limit-a[axis])/(b[axis]-a[axis]);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
  if(bi)out.push(b);
 }
 return out;
}
const boundaries=([x,y,w,h])=>[[0,x,1],[0,x+w,-1],[1,y,1],[1,y+h,-1]];
function insideRect(poly,r){for(const p of boundaries(r))poly=clip(poly,...p);return poly;}
function outsideRect(poly,r){
 const out=[];
 for(const [axis,limit,sign] of boundaries(r)){
  const piece=clip(poly,axis,limit,-sign);if(piece.length>=3&&area(piece)>eps)out.push(piece);
  poly=clip(poly,axis,limit,sign);if(poly.length<3||area(poly)<=eps)break;
 }
 return out;
}
function uncovered(poly,rectangles){
 let pieces=[poly];
 for(const r of rectangles)pieces=pieces.flatMap(p=>outsideRect(p,r));
 return pieces.reduce((sum,p)=>sum+area(p),0);
}
function insidePolygon(poly,clipPolygon){
 for(let i=0;i<clipPolygon.length;i++){
  const a=clipPolygon[i],b=clipPolygon[(i+1)%clipPolygon.length],out=[];
  for(let j=0,k=poly.length-1;j<poly.length;k=j++){
   const u=poly[k],v=poly[j],cross=q=>(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);
   const uc=cross(u),vc=cross(v),ui=uc>=-1e-9,vi=vc>=-1e-9;
   if(ui!==vi){const t=uc/(uc-vc);out.push([u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]);}if(vi)out.push(v);
  }
  poly=out;
 }
 return poly;
}
const pointIn=(x,y,p)=>{
 let inside=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],b=p[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
};
let groups=0;
const check=(name,fn)=>{fn();groups++;console.log('PASS '+name);};
check('old Dock keeps its complete original seal and all allocation IDs',()=>{
 assert.equal(current.underEastControlRoom.dockBasementTrim.status,'pending');
 for(const k of ['solids','platforms','stairs','walls','art','controls','lifts','turrets'])assert.deepEqual(current[k],baseline[k],k);
 assert.deepEqual(rect(current.solids.find(r=>r.name==='East control room closed Dock basement')),[11384,7040,10632,1030]);
});
check('exact approved hull and all three real shell pieces gate the crop',()=>{
 assert.deepEqual(SHIP_HULL,[[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]]);
 assert.equal(trim.status,'applied');assert.equal(trim.hullReady,true);assert.equal(trim.shellReady,true);
 for(const mutate of [
  d=>{d.ship.interior=d.ship.interior.map(p=>[...p]);d.ship.interior[4][0]++;},
  d=>{d.solids=d.solids.filter(r=>r.name!=='Ship keel');},
  d=>{const w=d.solids.find(r=>r.name==='Ship outer wall lower'&&r.x===12100);w.h--;},
 ]){
  const d=build(newDock,buildUnderEast,mutate),t=d.underEastControlRoom.dockBasementTrim;
  assert.equal(t.status,'pending');assert.deepEqual(rect(d.solids.find(r=>r.name==='East control room closed Dock basement')),[11384,7040,10632,1030]);
  assert.equal(d.art.filter(r=>r.kind==='underEastSealCorner').length,0);
 }
});
check('retained visual polygons are the exact old seal minus the six-point hull',()=>{
 const original=polygon(trim.original),oldArea=area(original);
 const hullIntersection=insideRect(SHIP_HULL,trim.original);
 const pieces=[...after.underEastControlRoom.exteriorSeal.filter(r=>r.dockBasementTrim).map(r=>polygon(rect(r))),
  ...after.art.filter(r=>r.kind==='underEastSealCorner').map(r=>r.poly)];
 assert.equal(oldArea,10950960);assert.equal(area(hullIntersection),7445200);
 assert.equal(pieces.reduce((sum,p)=>sum+area(p),0),3505760);
 assert.equal(trim.retainedPolygons.reduce((sum,p)=>sum+area(p),0),3505760);
 // Intersect each retained piece against the convex hull via exact halfplanes.
 for(const p of pieces){
  const clipped=insidePolygon(p,SHIP_HULL);
  assert(area(clipped)<=eps,'Retained seal intrudes into ship interior');
  assert.equal(area(insideRect(p,trim.original)),area(p),'Piece escapes original seal');
 }
 for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++)
  assert(area(insidePolygon(pieces[i],pieces[j]))<=eps,'Retained pieces overlap by positive area');
 for(const p of after.art.filter(r=>r.kind==='underEastSealCorner')){
  assert.equal(p.collision,false);assert(!after.solids.some(r=>r.id===p.id));assert.deepEqual([p.w,p.h],[400,92]);
 }
});
check('entire two-dimensional exterior difference is covered by real solid rectangles',()=>{
 const physical=after.solids.map(rect);
 for(const p of trim.retainedPolygons)assert(uncovered(p,physical)<=eps,'An exterior polygon has a positive-area open pocket');
 const actualShell=trim.collisionShellIds.map(id=>rect(after.solids.find(r=>r.id===id)));
 for(const p of trim.cornerPolygons)assert(uncovered(p,actualShell)<=eps,'A slanted corner is not fully covered by unchanged real ship shell');
 // A center anywhere in this exactly covered set is blocked; therefore a 34x70
 // body (and the actual abilities\' five-point/leading-edge probes) cannot fit.
 const westBarrier=[[11264,7040],[12180,7040],[12180,8192],[11264,8192]];
 const eastBarrier=[[20720,7040],[29472,7040],[29472,8070],[20720,8070]];
 for(const p of [westBarrier,eastBarrier])assert(uncovered(p,physical)<=eps,'Ship/underground full-height isolation is open');
 console.log('  Exact subtraction area 3,505,760; each 400x92 triangular corner is fully solid (zero uncovered area).');
});
check('all unrelated arrays, subsequent positive IDs and shared interfaces are unchanged',()=>{
 const oldId=before.solids.find(r=>r.name==='East control room closed Dock basement').id;
 assert.equal(trim.legacyId,oldId);
 const unrelated=r=>r.id!==oldId&&!trim.extraSolidIds.includes(r.id)&&!trim.cornerArtIds.includes(r.id);
 for(const k of ['solids','platforms','stairs','walls','art','crates','controls','lifts','turrets'])assert.deepEqual(after[k].filter(unrelated),before[k].filter(unrelated),k);
 for(const k of ['solids','platforms','stairs','walls','art']){
  const ids=after[k].filter(r=>Number.isFinite(r.id)).map(r=>r.id);assert.equal(new Set(ids).size,ids.length,k+' has duplicate IDs');
 }
 assert.equal(after.solids.length,before.solids.length+2,'Only two extra retained rectangles; no staircase body fanout');
 assert.equal(trim.newEntrances,false);assert.equal(trim.newPlatforms,false);assert.equal(trim.sharedRoofPending,true);
 assert.deepEqual(after.underEastControlRoom.access,before.underEastControlRoom.access);
 for(const name of ['Dock sealed basement roof','Dock/Defense sealed riser','East basement foundation','Cargo chute right wall'])
  assert.deepEqual(after.solids.filter(r=>r.name===name),before.solids.filter(r=>r.name===name));
});
check('production Dash/Blink target algorithms reject the closed band with real 34x70 coverage',()=>{
 const oldPhaser=globalThis.Phaser;
 globalThis.Phaser={Math:{Clamp:(n,min,max)=>Math.max(min,Math.min(max,n))}};
 try{
  const inRect=(x,y,r)=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h;
  const solid=(x,y)=>after.solids.some(r=>inRect(x,y,r));
  const scene={map:{widthInPixels:32768,heightInPixels:8192},
   isSolidAtWorld:(x,y)=>solid(x,y)||after.platforms.some(r=>inRect(x,y,r)),isBlockingSolidAtWorld:solid};
  const bodyIntersectsSolid=(x,y)=>after.solids.some(r=>
   Math.min(x+17,r.x+r.w)>Math.max(x-17,r.x)&&Math.min(y+35,r.y+r.h)>Math.max(y-35,r.y));
  for(const [x,y] of [[11900,7400],[21100,7400],[14000,8010],[12230,7880],[20670,7880],[25000,7600]])
   assert(bodyIntersectsSolid(x,y),'Actual 34x70 body cannot fit into a retained solid piece');
  for(const [x,y] of [[17850,7640],[18000,7740],[20600,7740]])
   assert(!bodyIntersectsSolid(x,y),'Full 34x70 body fits H1 and lower control approaches');
  const blink=new BlinkAbility(scene,{},config,()=>{});
  for(const [x,y] of [[11900,7400],[21100,7400],[14000,8010],[12230,7880],[20670,7880],[25000,7600]]){
   const safe=blink.findSafeBlinkPoint(x,y);
   if(safe){assert(!solid(safe.x,safe.y));assert(!trim.retainedPolygons.some(p=>pointIn(safe.x,safe.y,p)));}
  }
  assert.equal(blink.findSafeBlinkPoint(11900,7400),null);
  assert.equal(blink.findSafeBlinkPoint(21100,7400),null);
  assert.equal(blink.findSafeBlinkPoint(25000,7600),null);
  for(const [x,y,dx,dy] of [[12230,7610,-1,0],[20670,7610,1,0],[14000,7760,0,1]]){
   const player={x,y},dash=new DirectionalDash(scene,player,config,()=>{}),target=dash.findSafeDashTarget(dx,dy,dx?config.dashDistanceX:config.downDashDistance);
   assert(!solid(target.x,target.y));assert(!dash.wouldHitSolid(target.x,target.y,dx,dy));
   assert(!bodyIntersectsSolid(target.x,target.y),'Dash stop also fits the full real 34x70 body');
   assert(!trim.retainedPolygons.some(p=>pointIn(target.x,target.y,p)));
   assert(Math.abs(target.x-x)+Math.abs(target.y-y)<100,'Dash must stop at the actual closed shell');
  }
  for(const [x,y] of [[17850,7640],[18000,7740],[20600,7740]])
   assert(blink.isPlayerAreaEmpty(x,y),'H1 / lower engine access and control approaches remain free of the removed seal');
  console.log('  Real ability methods checked statically; browser keyboard traversal remains integration acceptance.');
  console.log('  KNOWN_UNRESOLVED outside crop: upper drydock targets (11900,6650)/(21100,6650) blocked='+
   solid(11900,6650)+'/'+solid(21100,6650)+'; shared/map-dock must resolve 6320..6976 independently.');
 }finally{if(oldPhaser===undefined)delete globalThis.Phaser;else globalThis.Phaser=oldPhaser;}
});
console.log('PASS Dock basement trim: '+groups+' groups. Runtime old Dock remains pending; shared H2 roof crop and real integrated ship routes are not claimed complete.');
