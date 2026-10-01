import assert from 'node:assert/strict';
import fs from 'node:fs';
import VfxAssetPackage,{validatePackage,animationSample,packageKey,sheetKey} from '../src/Systems/vfx/VfxAssetPackage.js';
const m=JSON.parse(fs.readFileSync(new URL('../assets/vfx/mech/blue/scavenger-call/manifest.json',import.meta.url)));
validatePackage(m);
for(const change of [x=>x.sheets[0].file='../bad.png',x=>x.sheets[0].scale.denominator=0,x=>x.frameData[x.sheets[0].id].pop(),x=>x.animations[0].frames[0]=99,x=>x.animations[0].durationsMs[0]=0]){const bad=structuredClone(m);change(bad);assert.throws(()=>validatePackage(bad));}
const a=m.animations[0];assert.equal(animationSample(a,279).frame,2);assert.equal(animationSample(a,280).frame,3);assert.equal(animationSample(a,400).frame,4);assert.equal(animationSample(a,900).visible,false);assert.equal(animationSample({...a,loop:true},1040).frame,1);assert.equal(animationSample({...a,holdLast:true},2000).visible,true);
let loaded=[],handler;const cache=new Map();const scene={cache:{json:{exists:k=>cache.has(k),get:k=>cache.get(k)},audio:{exists:()=>false}},textures:{exists:()=>false},load:{once:(key,fn)=>{assert.equal(key,'filecomplete-json-'+packageKey(m.packageId));handler=fn;},json:(key,path)=>loaded.push(path),spritesheet:(key,path,config)=>loaded.push({key,path,config})}};
VfxAssetPackage.preload(scene,m.packageId,'assets/vfx/mech/blue/scavenger-call');assert.equal(loaded.length,1);handler(packageKey(m.packageId),'json',m);assert.equal(loaded.length,3);assert.equal(loaded[1].key,sheetKey(m.packageId,'blue-scavenger-call'));assert.equal(loaded[1].config.endFrame,7);
cache.set(packageKey(m.packageId),m);loaded=[];VfxAssetPackage.preload(scene,m.packageId,'assets/vfx/mech/blue/scavenger-call');assert.equal(loaded.length,2,'restart queues sheets from cached JSON without waiting for skipped JSON completion');
const pkg=new VfxAssetPackage(scene,m.packageId),sheet='blue-scavenger-call',right=pkg.socket(sheet,4,'muzzle',100,700,false),left=pkg.socket(sheet,4,'muzzle',100,700,true);
assert.equal(right.x+left.x,200);assert.equal(right.y,left.y);assert.equal(right.y,700+(37-112)*25/6);
assert.notDeepEqual(pkg.socket(sheet,3,'muzzle',100,700,false),right,'recoil moves muzzle with the actual frame');
for(const s of m.sheets){const file=new URL('../assets/vfx/mech/blue/scavenger-call/'+s.file,import.meta.url),png=fs.readFileSync(file);assert.equal(png.readUInt32BE(16),s.frameWidth*s.columns);assert.equal(png.readUInt32BE(20),s.frameHeight*s.rows);}
console.log('PASS VFX contract: paths, frame coverage, durations, cached restart, sheet dimensions, mirrored fixed-foot sockets and recoil');
