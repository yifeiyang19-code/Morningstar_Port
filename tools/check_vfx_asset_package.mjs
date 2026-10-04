import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EventEmitter} from 'node:events';
import VfxAssetPackage,{validatePackage,animationSample,packageKey,sheetKey} from '../src/Systems/vfx/VfxAssetPackage.js';
const m=JSON.parse(fs.readFileSync(new URL('../assets/vfx/mech/blue/scavenger-call/manifest.json',import.meta.url)));
validatePackage(m);
for(const change of [x=>x.sheets[0].file='../bad.png',x=>x.sheets[0].scale.denominator=0,x=>x.frameData[x.sheets[0].id].pop(),x=>x.animations[0].frames[0]=99,x=>x.animations[0].durationsMs[0]=0]){const bad=structuredClone(m);change(bad);assert.throws(()=>validatePackage(bad));}
const a=m.animations[0];assert.equal(animationSample(a,279).frame,2);assert.equal(animationSample(a,280).frame,3);assert.equal(animationSample(a,400).frame,4);assert.equal(animationSample(a,900).visible,false);assert.equal(animationSample({...a,loop:true},1040).frame,1);assert.equal(animationSample({...a,holdLast:true},2000).visible,true);
let loaded=[],handler;const cache=new Map(),loadEvents=new EventEmitter();const scene={cache:{json:{exists:k=>cache.has(k),get:k=>cache.get(k)},audio:{exists:()=>false}},textures:{exists:()=>false},load:{once:(key,fn)=>{assert(['complete','filecomplete-json-'+packageKey(m.packageId)].includes(key));if(key!=='complete')handler=fn;loadEvents.once(key,fn);},json:(key,path)=>loaded.push(path),spritesheet:(key,path,config)=>loaded.push({key,path,config})}};
VfxAssetPackage.preload(scene,m.packageId,'assets/vfx/mech/blue/scavenger-call');assert.equal(loaded.length,1);handler(packageKey(m.packageId),'json',m);assert.equal(loaded.length,3);assert.equal(loaded[1].key,sheetKey(m.packageId,'blue-scavenger-call'));assert.equal(loaded[1].config.endFrame,7);
cache.set(packageKey(m.packageId),m);loadEvents.emit('complete');loaded=[];VfxAssetPackage.preload(scene,m.packageId,'assets/vfx/mech/blue/scavenger-call');assert.equal(loaded.length,2,'restart queues sheets from cached JSON without waiting for skipped JSON completion');
const pkg=new VfxAssetPackage(scene,m.packageId),sheet='blue-scavenger-call',right=pkg.socket(sheet,4,'muzzle',100,700,false),left=pkg.socket(sheet,4,'muzzle',100,700,true);
assert.equal(right.x+left.x,200);assert.equal(right.y,left.y);assert.equal(right.y,700+(37-112)*25/6);
assert.notDeepEqual(pkg.socket(sheet,3,'muzzle',100,700,false),right,'recoil moves muzzle with the actual frame');
for(const s of m.sheets){const file=new URL('../assets/vfx/mech/blue/scavenger-call/'+s.file,import.meta.url),png=fs.readFileSync(file);assert.equal(png.readUInt32BE(16),s.frameWidth*s.columns);assert.equal(png.readUInt32BE(20),s.frameHeight*s.rows);}
let passed=1;
console.log('PASS VFX contract: paths, frame coverage, durations, cached restart, sheet dimensions, mirrored fixed-foot sockets and recoil');
function check(name,fn){fn();passed++;console.log('PASS '+name);}
function fixture({data=m,cached=true,textures=[]}={}){
 const cache=new Map(cached?[[packageKey(m.packageId),data]]:[]),existing=new Set(textures),loads=[],jsonLoads=[],load=new EventEmitter();
 const s={cache:{json:{exists:key=>cache.has(key),get:key=>cache.get(key)},audio:{exists:()=>false}},textures:{exists:key=>existing.has(key)},load};
 load.json=(key,path)=>jsonLoads.push({key,path});load.spritesheet=(key,path,config)=>loads.push({key,path,config});
 load.audio=()=>{throw Error('Scavenger delivery has no audio requests');};
 return {s,cache,existing,loads,jsonLoads,load,
  deliver(){cache.set(packageKey(m.packageId),data);load.emit('filecomplete-json-'+packageKey(m.packageId),packageKey(m.packageId),'json',data);},
  complete({keepTextures=true}={}){if(keepTextures)for(const row of loads)existing.add(row.key);load.emit('complete');}
 };
}
const BASE='assets/vfx/mech/blue/scavenger-call',selected=m.sheets[0].id;
check('cached selected load is one exact native sheet,then no-options expands the unchanged full package only once',()=>{
 const f=fixture();VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});
 assert.equal(f.jsonLoads.length,0);assert.equal(f.loads.length,1);assert.equal(f.loads[0].key,sheetKey(m.packageId,selected));
 assert.equal(f.loads[0].config.endFrame,m.sheets[0].frameCount-1);
 VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});assert.equal(f.loads.length,1);
 VfxAssetPackage.preload(f.s,m.packageId,BASE);assert.equal(f.loads.length,m.sheets.length);
 assert.equal(new Set(f.loads.map(v=>v.key)).size,m.sheets.length);f.complete();
 VfxAssetPackage.preload(f.s,m.packageId,BASE);assert.equal(f.loads.length,m.sheets.length,'Complete/loaded cache never reloads a texture');
});
check('cold selected plus full requests share one JSON completion and never duplicate native sheet requests',()=>{
 const f=fixture({cached:false});VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});VfxAssetPackage.preload(f.s,m.packageId,BASE);
 assert.deepEqual(f.jsonLoads,[{key:packageKey(m.packageId),path:BASE+'/manifest.json'}]);assert.equal(f.loads.length,0);
 f.deliver();assert.equal(f.loads.length,m.sheets.length);assert.equal(new Set(f.loads.map(v=>v.key)).size,m.sheets.length);
 assert.equal(f.load.listenerCount('filecomplete-json-'+packageKey(m.packageId)),0);f.complete();assert.equal(f.load.listenerCount('complete'),0);
});
check('invalid/unknown/empty/duplicate sheet selections reject without a partial native queue',()=>{
 for(const selection of [[],[selected,selected],null,{},'all',['unknown'],[''],[selected,42]]){
  const f=fixture();assert.throws(()=>VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:selection}));
  assert.equal(f.loads.length,0);assert.equal(f.jsonLoads.length,0);
 }
 for(const selection of [[],[selected,selected],null,{},'all']){
  const f=fixture({cached:false});assert.throws(()=>VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:selection}));
  assert.equal(f.loads.length,0);assert.equal(f.jsonLoads.length,0,'Malformed selections reject before even a manifest is queued');
 }
 const f=fixture({cached:false});VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:['unknown']});
 assert.throws(()=>f.deliver());assert.equal(f.loads.length,0,'Unknown cold selection is rejected when the authoritative sheet list arrives');
});
check('filtering cannot bypass complete manifest validation of excluded paths,grid,frame data,animation duration or sockets',()=>{
 const excluded=m.sheets.find(s=>s.id!==selected);assert(excluded,'Fixture contains an excluded sheet');
 const changes=[x=>x.sheets.find(s=>s.id===excluded.id).file='../escape.png',
  x=>x.sheets.find(s=>s.id===excluded.id).frameCount=999,
  x=>x.frameData[excluded.id].pop(),
  x=>x.frameData[excluded.id][0].sockets={invalid:{x:NaN,y:0}},
  x=>x.animations.find(a=>a.sheet===excluded.id).durationsMs[0]=0];
 for(const change of changes){const bad=structuredClone(m);change(bad);const f=fixture({data:bad});
  assert.throws(()=>VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]}));assert.equal(f.loads.length,0);
 }
});
check('cold selected loads enforce full package schema and package identity before any native request',()=>{
 const excluded=m.sheets.find(s=>s.id!==selected);
 for(const change of [x=>x.frameData[excluded.id].pop(),x=>x.packageId='other.valid-id',x=>x.animations[0].frames[0]=99]){
  const bad=structuredClone(m);change(bad);const f=fixture({data:bad,cached:false});VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});
  assert.throws(()=>f.deliver());assert.equal(f.loads.length,0);
 }
});
check('selection does not mutate immutable source metadata,uses explicit source IDs and snapshots a cold caller array',()=>{
 const before=structuredClone(m),ids=[selected],f=fixture({cached:false});
 VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:ids});ids.push(m.sheets[1].id);f.deliver();
 assert.equal(f.loads.length,1);assert.equal(f.loads[0].key,sheetKey(m.packageId,selected));assert.deepEqual(m,before);
 const frozenIds=Object.freeze([selected]),cached=fixture();VfxAssetPackage.preload(cached.s,m.packageId,BASE,{sheets:frozenIds});
 assert.equal(cached.loads.length,1);assert.deepEqual(frozenIds,[selected]);
});
check('Loader complete releases pending dedup for a genuinely missing failed texture while cached textures remain protected',()=>{
 const f=fixture();VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});assert.equal(f.loads.length,1);
 f.complete({keepTextures:false});VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});assert.equal(f.loads.length,2,'A missing sheet may retry in a later batch');
 f.existing.add(sheetKey(m.packageId,selected));f.complete();VfxAssetPackage.preload(f.s,m.packageId,BASE,{sheets:[selected]});assert.equal(f.loads.length,2);
});
check('no-options behavior for other packages still loads all sheets,caches restart and skips existing textures',()=>{
 const f=fixture({textures:[sheetKey(m.packageId,selected)]});VfxAssetPackage.preload(f.s,m.packageId,BASE);
 assert.equal(f.loads.length,m.sheets.length-1);assert(f.loads.every(row=>row.key!==sheetKey(m.packageId,selected)));
 for(const row of f.loads){const sheet=m.sheets.find(s=>sheetKey(m.packageId,s.id)===row.key);assert.equal(row.path,BASE+'/'+sheet.file);
  assert.deepEqual(row.config,{frameWidth:sheet.frameWidth,frameHeight:sheet.frameHeight,startFrame:0,endFrame:sheet.frameCount-1});}
});
console.log('VFX asset package checks: '+passed+' groups PASS; original contract and selective preload isolation both preserved.');
