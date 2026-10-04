import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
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

// Two different source contracts are deliberate:
// - Scope fixtures pin the old Dock AND every shared-interface call to 6eb8f5e.
//   The new Dock is the real 9ab6f203 source, unchanged in bdc82d25. The current
//   UnderEast implementation is bound to those fixed interfaces only in tests.
// - Production composition below uses only this tree's real imported builders
//   and must exactly equal buildFullPort(). It may legitimately be applied with
//   sharedRoofPending=false after the separate shared owner has delivered.
const BASE_COMMIT='6eb8f5efbf0c18a12342b362f6d9cea6e39b429f';
const DOCK_COMMIT='9ab6f203cedbc7956cafb4707151ae977ec1a3b5';
const HANDOFF_COMMIT='bdc82d25dbd4f91cb30bf5e3fd90da2c4605bbe4';
const SHARED_CROP_COMMIT='853d9cf2f4f6550eb342665d250f5a191c97f1a3';
const repoRoot=fileURLToPath(new URL('../',import.meta.url));
const show=(sha,path)=>execFileSync('git',['show',sha+':'+path],{encoding:'utf8',cwd:repoRoot});
const treeSource=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const dataUrl=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const dataImport=source=>import(dataUrl(source));
const bindImports=(source,bindings)=>{
 for(const [specifier,url] of Object.entries(bindings)){
  const single="'"+specifier+"'",double='"'+specifier+'"';
  assert(source.includes(single)||source.includes(double),'Fixture import missing: '+specifier);
  source=source.replace(single,JSON.stringify(url)).replace(double,JSON.stringify(url));
 }
 return source;
};
const dockPath='src/Systems/full-port/regions/dock.js';
const dockSource=show(DOCK_COMMIT,dockPath);
assert.equal(show(HANDOFF_COMMIT,dockPath),dockSource,'Latest handoff must retain the approved ship geometry');
const {DOCK_REPAIR_SEGMENTS}=await dataImport(show(DOCK_COMMIT,'src/Systems/full-port/regions/dock.repair.js'));
const {buildDock:newDock,SHIP_HULL}=await dataImport(dockSource.replace(/^import[^\n]+\r?\n/,
 'const DOCK_REPAIR_SEGMENTS='+JSON.stringify(DOCK_REPAIR_SEGMENTS)+';\n'));
const legacyDockSource=show(BASE_COMMIT,dockPath),legacyDockUrl=dataUrl(legacyDockSource);
const {buildDock:legacyDock}=await import(legacyDockUrl);
const sharedFixtureUrl=dataUrl(show(BASE_COMMIT,'src/Systems/full-port/regions/shared.js'));
const interfacesPath='src/Systems/full-port/regions/interfaces.js';
const interfacesFixtureSource=bindImports(show(BASE_COMMIT,interfacesPath),{'./shared.js':sharedFixtureUrl});
const interfacesFixtureUrl=dataUrl(interfacesFixtureSource),fixedInterfaces=await import(interfacesFixtureUrl);
const {createLayoutContext:createFixtureContext}=await dataImport(bindImports(
 treeSource('src/Systems/full-port/regions/layout-context.js'),{'./shared.js':sharedFixtureUrl,'./dock.js':legacyDockUrl}));
const oldSource=show(BASE_COMMIT,'src/Systems/full-port/regions/underEast.js');
const currentUnderEastSource=treeSource('src/Systems/full-port/regions/underEast.js');
const currentUnderWestSource=treeSource('src/Systems/full-port/regions/underWest.js');
const bindUnderEast=async(source,interfacesUrl)=>(await dataImport(bindImports(source,{'./interfaces.js':interfacesUrl}))).buildUnderEast;
const bindUnderWest=async interfacesUrl=>(await dataImport(bindImports(currentUnderWestSource,
 {'./shared.js':sharedFixtureUrl,'./interfaces.js':interfacesUrl}))).buildUnderWest;
const oldUnderEast=await bindUnderEast(oldSource,interfacesFixtureUrl);
const fixtureUnderEast=await bindUnderEast(currentUnderEastSource,interfacesFixtureUrl);
const fixtureUnderWest=await bindUnderWest(interfacesFixtureUrl);
const build=(dock=newDock,underEast=fixtureUnderEast,mutate=null,interfaces=fixedInterfaces,underWest=fixtureUnderWest)=>{
 const ctx=createFixtureContext();
 for(const step of [interfaces.buildWorldInterfaces,buildWest,buildCargo,dock,buildDefense,buildEast,buildBridge,underWest])step(ctx);
 mutate?.(ctx.d);underEast(ctx);interfaces.appendSharedFixtures(ctx);return ctx.d;
};
const legacy=build(legacyDock),baseline=build(legacyDock,oldUnderEast),before=build(newDock,oldUnderEast),after=build();
const composeProduction=()=>{
 const ctx=createLayoutContext();
 for(const step of [buildWorldInterfaces,buildWest,buildCargo,buildDock,buildDefense,buildEast,buildBridge,buildUnderWest,buildUnderEast,appendSharedFixtures])step(ctx);
 return ctx.d;
};
const production=buildFullPort();
// A separately labelled, frozen integration fixture verifies the already
// delivered shared owner's crop without modifying its source or test runner.
const sharedCropSource=bindImports(show(SHARED_CROP_COMMIT,interfacesPath),{'./shared.js':sharedFixtureUrl});
const sharedCropUrl=dataUrl(sharedCropSource),sharedCropInterfaces=await import(sharedCropUrl);
const combined=build(newDock,await bindUnderEast(currentUnderEastSource,sharedCropUrl),null,
 sharedCropInterfaces,await bindUnderWest(sharedCropUrl));
console.log('SCOPE CONTRACT legacy Dock/shared/interfaces='+BASE_COMMIT+'; new Dock='+DOCK_COMMIT+'; handoff='+HANDOFF_COMMIT);
console.log('PRODUCTION CONTRACT current tree builders only; separate shared crop fixture='+SHARED_CROP_COMMIT);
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
 assert.equal(legacy.underEastControlRoom.dockBasementTrim.status,'pending');
 for(const k of ['solids','platforms','stairs','walls','art','controls','lifts','turrets'])assert.deepEqual(legacy[k],baseline[k],k);
 assert.deepEqual(rect(legacy.solids.find(r=>r.name==='East control room closed Dock basement')),[11384,7040,10632,1030]);
});
check('exact approved hull and all three real shell pieces gate the crop',()=>{
 assert.deepEqual(SHIP_HULL,[[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]]);
 assert.equal(trim.status,'applied');assert.equal(trim.hullReady,true);assert.equal(trim.shellReady,true);
 for(const mutate of [
  d=>{d.ship.interior=d.ship.interior.map(p=>[...p]);d.ship.interior[4][0]++;},
  d=>{d.solids=d.solids.filter(r=>r.name!=='Ship keel');},
  d=>{const w=d.solids.find(r=>r.name==='Ship outer wall lower'&&r.x===12100);w.h--;},
 ]){
  const d=build(newDock,fixtureUnderEast,mutate),t=d.underEastControlRoom.dockBasementTrim;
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
 // Within this crop's y7040+ coverage, every retained center is blocked; a 34x70
 // body (and the actual abilities\' five-point/leading-edge probes) cannot fit.
 const westBarrier=[[11264,7040],[12180,7040],[12180,8192],[11264,8192]];
 const eastBarrier=[[20720,7040],[29472,7040],[29472,8070],[20720,8070]];
 for(const p of [westBarrier,eastBarrier])assert(uncovered(p,physical)<=eps,'Ship/underground isolation below the crop start y7040 is open');
 console.log('  Exact subtraction area 3,505,760; each 400x92 triangular corner is fully solid (zero uncovered area).');
});
check('independent scope keeps all unrelated arrays, IDs and fixed shared interfaces unchanged',()=>{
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
   solid(11900,6650)+'/'+solid(21100,6650)+'; y6900='+solid(11900,6900)+'/'+solid(21100,6900)+'; shared/map-dock must resolve 6320..6976 independently.');
 }finally{if(oldPhaser===undefined)delete globalThis.Phaser;else globalThis.Phaser=oldPhaser;}
});
check('current production combination equals buildFullPort and handles shared crop separately',()=>{
 assert.deepEqual(production,composeProduction(),'Current imported composition must equal the real production aggregate');
 const t=production.underEastControlRoom.dockBasementTrim;
 const hullReady=JSON.stringify(production.ship.interior)===JSON.stringify(SHIP_HULL);
 const shellReady=[['Ship outer wall lower',12100,6272,80,1628],['Ship outer wall lower',20720,6272,80,1628],['Ship keel',12180,7808,8540,92]]
  .every(([name,...r])=>production.solids.some(o=>o.name===name&&JSON.stringify(rect(o))===JSON.stringify(r)));
 const oldRoofPresent=production.solids.some(o=>o.name==='Dock sealed basement roof'&&JSON.stringify(rect(o))===JSON.stringify([11384,6976,10632,64]));
 assert.equal(t.hullReady,hullReady);assert.equal(t.shellReady,shellReady);
 assert.equal(t.status,hullReady&&shellReady?'applied':'pending');assert.equal(t.sharedRoofPending,oldRoofPresent);
 if(t.status==='pending')assert.deepEqual(rect(production.solids.find(r=>r.name==='East control room closed Dock basement')),[11384,7040,10632,1030]);
 else{
  assert.deepEqual(production.underEastControlRoom.exteriorSeal.filter(r=>r.dockBasementTrim).map(rect),
   [[11384,7040,716,860],[20800,7040,1216,860],[11384,7900,10632,170]]);
  if(!t.sharedRoofPending){
   assert.deepEqual(production.solids.filter(r=>r.name==='Dock sealed basement roof'||r.name==='Dock sealed basement roof east remnant').map(rect),
    [[11384,6976,716,64],[20800,6976,1216,64]],'Actual delivered shared roof must retain its two exact remnants');
  }
 }
 const ct=combined.underEastControlRoom.dockBasementTrim;
 assert.equal(ct.status,'applied');assert.equal(ct.sharedRoofPending,false,'Frozen real map-art crop makes metadata false');
 assert.equal(trim.sharedRoofPending,true,'Independent map-east scope fixture retains the fixed unmodified shared roof');
 console.log('  ACTUAL_PRODUCTION status='+t.status+', sharedRoofPending='+t.sharedRoofPending+
  '; FROZEN_SHARED_INTEGRATION status='+ct.status+', sharedRoofPending='+ct.sharedRoofPending);
});
console.log('PASS UnderEast Dock seal crop only: '+groups+' groups. Complete underground isolation additionally requires map-art checks (including 6650/6900 failures) and real integrated browser routes; this PASS cannot replace them.');
