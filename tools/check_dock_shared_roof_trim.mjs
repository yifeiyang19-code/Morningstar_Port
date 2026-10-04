import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import * as localInterfaces from '../src/Systems/full-port/regions/interfaces.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {buildWest} from '../src/Systems/full-port/regions/west.js';
import {buildCargo} from '../src/Systems/full-port/regions/cargo.js';
import * as localDock from '../src/Systems/full-port/regions/dock.js';
import {buildDefense} from '../src/Systems/full-port/regions/defense.js';
import {buildEast} from '../src/Systems/full-port/regions/east.js';
import {buildBridge} from '../src/Systems/full-port/regions/bridge.js';
import {buildUnderWest} from '../src/Systems/full-port/regions/underWest.js';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import BlinkAbility from '../src/PlayerAbilities/BlinkAbility.js';
import DirectionalDash from '../src/PlayerAbilities/DirectionalDash.js';

// Independent source composition only: no files in sibling worktrees are changed.
// Explicitly map each underEast import of interfaces.js to the map-art interface
// under test. All builder bodies, collision data and hull data remain real source.
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const arg=(key,fallback)=>process.argv.find(v=>v.startsWith(key+'='))?.slice(key.length+1)||fallback;
const dockRoot=path.resolve(arg('--dock-root',path.resolve(root,'../map-dock')));
const eastRoot=path.resolve(arg('--east-root',path.resolve(root,'../map-east')));
const sourcePath=(base,name)=>path.join(base,'src/Systems/full-port/regions',name);
const interfaceFile=sourcePath(root,'interfaces.js');
const eastFile=sourcePath(eastRoot,'underEast.js');
const dockFile=sourcePath(dockRoot,'dock.js');
const localEastFile=sourcePath(root,'underEast.js');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const moduleData=(source,origin,interfaceOverride)=>{
 const text=source.replace(/(from\s*['"])(\.{1,2}\/[^'"]+)(['"])/g,(all,a,rel,b)=>{
  const resolved=path.resolve(path.dirname(origin),rel);
  const url=path.basename(resolved)==='interfaces.js'&&interfaceOverride?interfaceOverride:pathToFileURL(resolved).href;
  return a+url+b;
 });
 return 'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
};
const currentInterfaceURL=pathToFileURL(interfaceFile).href;
const baselineRef=arg('--baseline-ref','2fa6be8e936d53ac08b7b63e2a9307bb95e9f929');
const baselineSource=execFileSync('git',['show',baselineRef+':src/Systems/full-port/regions/interfaces.js'],{cwd:root,encoding:'utf8'});
const baselineURL=moduleData(baselineSource,interfaceFile);
const baselineInterfaces=await import(baselineURL);
const currentLocalUnderEast=await import(moduleData(fs.readFileSync(localEastFile,'utf8'),localEastFile,currentInterfaceURL));
const baselineLocalUnderEast=await import(moduleData(fs.readFileSync(localEastFile,'utf8'),localEastFile,baselineURL));
const dockSource=fs.readFileSync(dockFile,'utf8');
const eastSource=fs.readFileSync(eastFile,'utf8');
const newDock=await import(pathToFileURL(dockFile).href);
const newUnderEast=await import(moduleData(eastSource,eastFile,currentInterfaceURL));
const compose=(interfaces,dock,underEast)=>{
 const ctx=createLayoutContext();
 interfaces.buildWorldInterfaces(ctx);buildWest(ctx);buildCargo(ctx);dock.buildDock(ctx);
 buildDefense(ctx);buildEast(ctx);buildBridge(ctx);buildUnderWest(ctx);underEast.buildUnderEast(ctx);
 interfaces.appendSharedFixtures(ctx);return ctx.d;
};
// Pin the actual legacy ship builder independently of whatever ship has since
// been merged into this tree. Only import URLs are relocated; no geometry edits.
const legacyDockRef='516af26c92827c730d63315b736d331f57bc10f7';
const legacyDockSource=execFileSync('git',['show',legacyDockRef+':src/Systems/full-port/regions/dock.js'],{cwd:root,encoding:'utf8'});
const legacyDock=await import(moduleData(legacyDockSource,sourcePath(root,'dock.js')));
const legacyBefore=compose(baselineInterfaces,legacyDock,baselineLocalUnderEast);
const legacyAfter=compose(localInterfaces,legacyDock,currentLocalUnderEast);
const production=buildFullPort();
assert.deepEqual(compose(localInterfaces,localDock,currentLocalUnderEast),production,'Source composition reproduces the current production aggregator');
const newUnderEastBaseline=await import(moduleData(eastSource,eastFile,baselineURL));
const before=compose(baselineInterfaces,newDock,newUnderEastBaseline);
const after=compose(localInterfaces,newDock,newUnderEast);
const report={at:new Date().toISOString(),scope:'Shared roof trim; actual source composition, not browser or merged-scene acceptance',sources:{mapArt:{root,head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),interfacesHash:hash(fs.readFileSync(interfaceFile))},mapDock:{root:dockRoot,file:dockFile,hash:hash(dockSource),head:execFileSync('git',['rev-parse','HEAD'],{cwd:dockRoot,encoding:'utf8'}).trim()},mapEast:{root:eastRoot,file:eastFile,hash:hash(eastSource),head:execFileSync('git',['rev-parse','HEAD'],{cwd:eastRoot,encoding:'utf8'}).trim()},underEastInterfaceImportOverride:interfaceFile},trim:{status:'NOT_RUN'},isolation:{status:'NOT_RUN'},failures:[]};
const check=(group,name,fn)=>{try{fn();(report[group].checks??=[]).push({name,pass:true});}catch(e){(report[group].checks??=[]).push({name,pass:false,error:e.message});report.failures.push({group,name,error:e.message});}};
check('trim','Legacy Dock layout remains completely unchanged until actual hull, side walls and keel exist',()=>assert.deepEqual(legacyAfter,legacyBefore));
const oldName='Dock sealed basement roof',eastName=oldName+' east remnant';
const oldRect=[11384,6976,10632,64];
const remnantRects=[[11384,6976,716,64],[20800,6976,1216,64]];
const rect=r=>[r.x,r.y,r.w,r.h];
const crossing=(poly,y)=>{
 const xs=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));}
 return xs.sort((a,b)=>a-b);
};
check('trim','Actual approved hull intersects the whole roof thickness only at 12100..20800',()=>{
 assert.deepEqual(newDock.SHIP_HULL,[[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]]);
 for(const y of [6976,7008,7039.999])assert.deepEqual(crossing(newDock.SHIP_HULL,y),[12100,20800]);
});
check('trim','Two exact hard remnants; original positive ID and stable negative east ID',()=>{
 const original=before.solids.find(r=>r.name===oldName),left=after.solids.find(r=>r.name===oldName),right=after.solids.find(r=>r.name===eastName);
 assert.deepEqual(rect(original),oldRect);assert.deepEqual([rect(left),rect(right)],remnantRects);
 assert.equal(left.id,original.id);assert(left.id>0);assert.equal(right.id,-34001);
 assert.equal(after.solids.filter(r=>r.id===-34001).length,1);assert(!after.platforms.some(r=>r.id===left.id||r.id===right.id));
 for(const r of [left,right]){const art=after.art.find(o=>o.id===r.id);assert.deepEqual(rect(art),rect(r));assert.equal(art.kind,'deck');assert.equal(art.layer,11);}
 report.trim.originalID=original.id;report.trim.remnants=[left,right];
});
check('trim','All other geometry, IDs, art, metadata, Cargo E and room interfaces unchanged',()=>{
 const reverse=structuredClone(after);
 reverse.solids=reverse.solids.filter(r=>r.id!==-34001);reverse.art=reverse.art.filter(r=>r.id!==-34001);
 for(const rows of [reverse.solids,reverse.art]){const r=rows.find(r=>r.name===oldName);r.w=10632;}
 const state=reverse.underEastControlRoom?.dockBasementTrim;
 if(state){assert.equal(before.underEastControlRoom.dockBasementTrim.sharedRoofPending,true);assert.equal(state.sharedRoofPending,false);state.sharedRoofPending=true;report.trim.expectedMetadataChange={path:'underEastControlRoom.dockBasementTrim.sharedRoofPending',before:true,after:false};}
 assert.deepEqual(reverse,before);
});
for(const missing of ['hull','bow-lower-wall','stern-lower-wall','keel'])check('trim','Activation guard preserves the full historical roof without '+missing,()=>{
 const ctx=createLayoutContext();newDock.buildDock(ctx);
 if(missing==='hull'){delete ctx.d.ship.interior;assert.equal(ctx.d.ship.interior,undefined);assert.equal(Object.hasOwn(ctx.d.ship,'interior'),false);}
 else ctx.d.solids=ctx.d.solids.filter(r=>missing==='keel'?r.name!=='Ship keel':!(r.name==='Ship outer wall lower'&&r.x===(missing==='bow-lower-wall'?12100:20720)));
 localInterfaces.buildDockBasementInterface(ctx);
 assert.deepEqual(rect(ctx.d.solids.find(r=>r.name===oldName)),oldRect);assert(!ctx.d.solids.some(r=>r.id===-34001));
});
report.trim.status=report.trim.checks.every(c=>c.pass)?'PASS':'FAIL';
const combo=after;
const arena=Object.create(FullPortArena.prototype);arena.scene={};
arena.solidRects=combo.solids.map(rect);arena.platformRects=combo.platforms.filter(r=>!r.requiresB).map(rect);arena.sync();
// This adapter is the actual FullPortScene point-query expression. No poly hull
// or invented fill is added to the scan. Hard queries use the production arena.
const scene={map:{widthInPixels:combo.width,heightInPixels:combo.height},isSolidAtWorld:(x,y)=>arena.allRects.some(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h),isBlockingSolidAtWorld:(x,y)=>arena.isBlockingSolidAtWorld(x,y)};
globalThis.Phaser={Math:{Clamp:(n,a,b)=>Math.max(a,Math.min(b,n))}};
const blink=new BlinkAbility(scene,null,{},()=>{});
// Claude003: inspect the real Dock builder's two exterior fills; never inject
// a virtual seal into the combination or loosen the existing Blink failures.
const exteriorSealSpecs=[[-38001,11384,6320,716,656],[-38002,20800,6320,1080,656]];
const positiveOverlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const edgeContact=(a,b)=>((a.x+a.w===b.x||b.x+b.w===a.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y))||((a.y+a.h===b.y||b.y+b.h===a.y)&&Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x));
const rampInterior=(s,r)=>{
 if(s.x1===s.x2)return s.x1>r.x&&s.x1<r.x+r.w&&Math.max(s.y1,s.y2)>r.y&&Math.min(s.y1,s.y2)<r.y+r.h;
 const a=Math.max(r.x,Math.min(s.x1,s.x2)),b=Math.min(r.x+r.w,Math.max(s.x1,s.x2));
 if(a>=b)return false;const at=x=>s.y1+(s.y2-s.y1)*(x-s.x1)/(s.x2-s.x1);
 return Math.max(at(a),at(b))>r.y&&Math.min(at(a),at(b))<r.y+r.h;
};
report.isolation.actualDockExteriorSeals=combo.solids.filter(r=>r.dockExteriorSeal).map(r=>({id:r.id,rect:rect(r)}));
check('isolation','Real Dock exterior fills use exactly the two approved hard rectangles and art footprints',()=>{
 assert.deepEqual(report.isolation.actualDockExteriorSeals,exteriorSealSpecs.map(([id,...bounds])=>({id,rect:bounds})));
 for(const [id,...bounds] of exteriorSealSpecs){
  const solid=combo.solids.find(r=>r.id===id),art=combo.art.filter(r=>r.id===id);
  assert.equal(solid.dockExteriorSeal,true);assert(!combo.platforms.some(r=>r.id===id),'Exterior seals must be hard solids');
  assert.equal(art.length,1);assert.deepEqual(rect(art[0]),bounds);assert.equal(art[0].dockExteriorSeal,true);assert.equal(art[0].kind,'roomBay');assert.equal(art[0].layer,11);
 }
});
report.isolation.exteriorSealContacts=[];
for(const [id] of exteriorSealSpecs)check('isolation',`Exterior fill ${id} only touches frozen boundaries and overlaps no surface or ramp`,()=>{
 const seal=combo.solids.find(r=>r.id===id);assert(seal,'Actual Dock exterior solid is required');
 const others=[...combo.solids,...combo.platforms].filter(r=>r.id!==id);
 const intersections=others.filter(r=>positiveOverlap(seal,r));
 const rampIntersections=combo.stairs.filter(r=>rampInterior(r,seal));
 assert.deepEqual(intersections,[],'Fill must not overlap another collision rectangle');assert.deepEqual(rampIntersections,[],'Fill must not cross an existing ramp');
 const expected=id===-38001?[
  ['dock west rim',11264],['Dock sealed basement roof',11384],['Cargo chute right wall',11264],['Ship outer wall lower',12100],
 ]:[
  ['dock east rim',20800],['Dock sealed basement roof east remnant',20800],['Dock/Defense sealed riser',21880],['Ship outer wall lower',20720],
 ];
 const touched=[];for(const [name,x] of expected){const edge=others.find(r=>r.name===name&&r.x===x);assert(edge&&edgeContact(seal,edge),`${id} must meet ${name} without a gap or overlap`);touched.push({id:edge.id,name:edge.name,rect:rect(edge)});}
 report.isolation.exteriorSealContacts.push({id,touched,intersections:[],rampIntersections:[]});
});
report.isolation.c1c2LandingProbes=[];
for(const [name,x] of [['C1',12100],['C2',20720]])check('isolation',`Production Blink preserves standing access inside actual ${name} opening`,()=>{
 const upper=combo.solids.find(r=>r.name==='Ship outer wall upper'&&r.x===x),lower=combo.solids.find(r=>r.name==='Ship outer wall lower'&&r.x===x);
 assert(upper&&lower,'Actual upper/lower ship wall rows define the opening');
 const aperture=[upper.x,upper.y+upper.h,upper.w,lower.y-(upper.y+upper.h)];
 assert.deepEqual(aperture,[x,5852,80,420]);
 const target=[upper.x+upper.w/2,lower.y-35],safe=blink.findSafeBlinkPoint(...target);
 report.isolation.c1c2LandingProbes.push({name,aperture,target,safe});
 assert(blink.isPlayerAreaEmpty(...target),'Real player-sized standing area must remain clear');assert.deepEqual(safe,{x:target[0],y:target[1]},'Landing stays in the doorway, without fallback displacement');
});
const exteriorPoints=[[11900,6650],[11900,6900],[21100,6650],[21100,6900],[11900,8135],[12500,8135],[21100,8135]];
report.isolation.exteriorBlinkProbes=[];
for(const [x,y] of exteriorPoints){
 const safe=blink.findSafeBlinkPoint(x,y),hardAtPoint=scene.isBlockingSolidAtWorld(x,y);
 report.isolation.exteriorBlinkProbes.push({target:[x,y],safe,hardAtPoint});
 check('isolation',`Production Blink rejects exterior sealed destination ${x}/${y}`,()=>assert.equal(safe,null));
}
report.isolation.dashProbes=[];
for(const [id,x,y,dx] of [['bow',12220,6900,-1],['stern',20680,6900,1]]){
 const dash=new DirectionalDash(scene,{x,y},{},()=>{}),target=dash.findSafeDashTarget(dx,0,720);
 report.isolation.dashProbes.push({id,start:[x,y],direction:dx,target});
 check('isolation','Production Dash cannot cross '+id+' wall',()=>{if(dx<0)assert(target.x>=12180);else assert(target.x<=20720);});
}
report.isolation.siblingSealRows=combo.solids.filter(r=>r.name.includes('closed Dock basement')||r.name==='East basement foundation').map(r=>({name:r.name,...Object.fromEntries(['x','y','w','h'].map(k=>[k,r[k]]))}));
report.isolation.h2RoofOverlap=combo.solids.filter(r=>[oldName,eastName].includes(r.name)&&r.x<17780&&r.x+r.w>17700&&r.y<7040&&r.y+r.h>6620).map(rect);
check('trim','Current shared roof no longer obstructs the approved H2 aperture',()=>assert.deepEqual(report.isolation.h2RoofOverlap,[]));
report.isolation.shipOpeningLandingProbes=[['H1',17740,7768],['I1',18000,7772],['I2',20600,7772]].map(([id,x,y])=>({id,target:[x,y],safe:blink.findSafeBlinkPoint(x,y)}));
check('isolation','Actual sibling crop leaves H1 and I1/I2 landing pockets physically clear',()=>{for(const p of report.isolation.shipOpeningLandingProbes)assert(p.safe&&p.safe.x===p.target[0]&&p.safe.y===p.target[1],p.id+' remains blocked by an old fill or displaced landing');});
report.isolation.status=report.isolation.checks.every(c=>c.pass)?'PASS':'FAIL';
report.trim.status=report.trim.checks.every(c=>c.pass)?'PASS':'FAIL';
report.status=report.failures.length?'FAIL':'PASS';
report.notes=['Legacy scope checks use the frozen 516af26 Dock builder; current production is separately compared with buildFullPort(). The selected Dock/UnderEast source combination is not a browser or live-route proof.','Blink validates only the destination and 96-unit offsets; walls do not limit teleport paths. Exterior empty bands therefore need actual solid fill or an explicitly approved landing guard.','Sibling underEast is read from its true current source, including its crop when present; no virtual seal or fake crop is added. Its sharedRoofPending flag is separately asserted as the expected metadata change.','Only the authorized shared roof trim is changed; Cargo E and adjacent-region geometry are untouched.'];
report.sources.mapArt.baselineRef=baselineRef;
report.sources.legacyDock={ref:legacyDockRef,file:'src/Systems/full-port/regions/dock.js',hash:hash(legacyDockSource),importRelocationOnly:true};
const output=path.resolve(arg('--out',path.join(root,'artifacts/acceptance/dock-basement-trim-20261004/result.json')));
fs.mkdirSync(path.dirname(output),{recursive:true});if(fs.existsSync(output)){const history=output.replace(/\.json$/,'-'+Date.now()+'-previous.json');fs.copyFileSync(output,history);}fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,trim:report.trim.status,isolation:report.isolation.status,failures:report.failures,exteriorBlinkProbes:report.isolation.exteriorBlinkProbes,dashProbes:report.isolation.dashProbes,shipOpeningLandingProbes:report.isolation.shipOpeningLandingProbes,output},null,2));
process.exitCode=report.failures.length?1:0;




