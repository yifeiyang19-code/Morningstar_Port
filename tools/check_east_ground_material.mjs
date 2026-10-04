// Native G seam geometry, raster/crop, world-clock and cleanup checks.
// Keyboard lift traversal and appearance remain separate live acceptance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {EventEmitter} from 'node:events';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {EAST_GROUND_PIXEL_SCALE as S,EAST_GROUND_MATERIAL_ASSETS as ASSETS,EAST_GROUND_MATERIAL_SPEC as SPEC,
 makeEastGroundMaterialPlan,preloadEastGroundMaterial,initializeEastGroundMaterial} from '../src/Systems/full-port/regions/east.art.js';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'..'),hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const evidence={scope:'Pure Node fixture and original raster audit; not a live screenshot or gameplay acceptance.',groups:[],assetHashes:{}};
const protectedFiles=['src/Systems/full-port/regions/east.js','src/Systems/full-port/regions/east.art.js','src/Systems/full-port/regions/underEast.js','src/Systems/full-port/regions/underEast.art.js','assets/images/regions/underEast/monitor-wall/manifest.json'];
const protectedHashes=Object.fromEntries(protectedFiles.map(f=>[f,hash(fs.readFileSync(path.join(root,f)))]));
const almost=(a,b,n='coordinate')=>assert(Math.abs(a-b)<=1e-6,n+' differs by '+(a-b));
const overlaps=(a,b)=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1e-7&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1e-7;
const rect=a=>({x:a[0],y:a[1],w:a[2],h:a[3]});
function png(file){
 const b=fs.readFileSync(file);assert.equal(b.subarray(1,4).toString(),'PNG');let at=8,width,height,type,parts=[];
 while(at<b.length){const n=b.readUInt32BE(at),name=b.toString('ascii',at+4,at+8),v=b.subarray(at+8,at+8+n);if(name==='IHDR'){width=v.readUInt32BE(0);height=v.readUInt32BE(4);assert.equal(v[8],8);type=v[9];assert.equal(v[12],0);}if(name==='IDAT')parts.push(v);at+=n+12;}
 assert.equal(type,6,'Native transparent raster remains RGBA');const channels=4,stride=width*channels,data=zlib.inflateSync(Buffer.concat(parts)),pixels=Buffer.alloc(width*height*channels);let pos=0,previous=Buffer.alloc(stride);
 const paeth=(a,b,c)=>{const q=a+b-c,da=Math.abs(q-a),db=Math.abs(q-b),dc=Math.abs(q-c);return da<=db&&da<=dc?a:db<=dc?b:c;};
 for(let y=0;y<height;y++){const filter=data[pos++];assert(filter<=4);const row=Buffer.alloc(stride);for(let x=0;x<stride;x++){const value=data[pos++],left=x>=channels?row[x-channels]:0,up=previous[x],ul=x>=channels?previous[x-channels]:0;row[x]=(value+(filter===0?0:filter===1?left:filter===2?up:filter===3?Math.floor((left+up)/2):paeth(left,up,ul)))&255;}row.copy(pixels,y*stride);previous=row;}
 return {width,height,pixels,alpha:(x,y)=>pixels[(y*width+x)*4+3]};
}
const images=new Map();for(const a of ASSETS){const f=path.join(root,a.url),image=png(f);assert.deepEqual([image.width,image.height],[a.width,a.height]);images.set(a.id,image);evidence.assetHashes[a.url]=hash(fs.readFileSync(f));}
assert.equal(ASSETS.length,7);assert(ASSETS.every(a=>a.url.startsWith('assets/images/regions/underEast/monitor-wall/')&&a.key.startsWith('east-ground-material:')));assert.equal(S,25/12);
const surround=images.get('surround'),[ax,ay,aw,ah]=SPEC.frameAperture;for(let y=ay;y<ay+ah;y++)for(let x=ax;x<ax+aw;x++)assert.equal(surround.alpha(x,y),0,'Entire original 211×132 car/frame box stays transparent');
const originalRect=SPEC.originalCarFrame;almost(SPEC.surround[0]+ax*S,originalRect[0]);almost(SPEC.surround[1]+ay*S,originalRect[1]);almost(aw*S,originalRect[2]);almost(ah*S,originalRect[3]);
evidence.groups.push('Original seven PNG sizes and complete hollow frame aperture');
const data=buildFullPort(),dataBefore=JSON.stringify(data),plan=makeEastGroundMaterialPlan(data),wall=rect(SPEC.mainWall),wallPieces=plan.tiles.filter(p=>p.role==='main-wall'),columns=new Map();
for(const p of plan.tiles){const envelope=rect(SPEC.sampleEnvelope);assert(p.visibleRect.x>=envelope.x-1e-6&&p.visibleRect.y>=envelope.y-1e-6&&p.visibleRect.x+p.visibleRect.w<=envelope.x+envelope.w+1e-6&&p.visibleRect.y+p.visibleRect.h<=envelope.y+envelope.h+1e-6,'All visible crops stay in the explicit G sample envelope including the outer boundary');assert.equal(p.scale,S);assert.equal(p.collision,false);const a=ASSETS.find(a=>a.id===p.assetId);assert(p.sourceCrop.x>=-1e-6&&p.sourceCrop.y>=-1e-6&&p.sourceCrop.x+p.sourceCrop.w<=a.width+1e-6&&p.sourceCrop.y+p.sourceCrop.h<=a.height+1e-6);almost(p.position.x+p.sourceCrop.x*S,p.visibleRect.x);almost(p.position.y+p.sourceCrop.y*S,p.visibleRect.y);almost(p.sourceCrop.w*S,p.visibleRect.w);almost(p.sourceCrop.h*S,p.visibleRect.h);}
for(const p of wallPieces){const r=p.visibleRect;assert(r.x>=wall.x-1e-6&&r.y>=wall.y-1e-6&&r.x+r.w<=wall.x+wall.w+1e-6&&r.y+r.h<=wall.y+wall.h+1e-6,'Each main-wall fragment remains only inside G sample rectangle');for(const strip of plan.masks)assert(!overlaps(r,strip),'No effective wallpaper pixels cover a locked portal frame strip');if(!columns.has(p.column))columns.set(p.column,[]);columns.get(p.column).push(p);}
for(let i=0;i<wallPieces.length;i++)for(let j=i+1;j<wallPieces.length;j++)assert(!overlaps(wallPieces[i].visibleRect,wallPieces[j].visibleRect),'Native wall fragments do not double-cover');
assert.equal(columns.size,7);const split=[...columns].filter(([,rows])=>rows.length>1).map(([col])=>col);assert.deepEqual(split,[1,2],'Only the two columns through the existing portal split');assert(wallPieces.length<=20,'One-screen material needs a reasonable fragment count');almost(wallPieces.reduce((sum,p)=>sum+p.visibleRect.w*p.visibleRect.h,0),plan.expectedMainWallArea,'Full sample coverage minus original frame strips');
const byRole=role=>plan.tiles.find(p=>p.role===role);assert.deepEqual(plan.tiles.filter(p=>p.depth===25).map(p=>p.role),['door-surround','threshold'],'Only hollow frame and threshold use foreground depth25');assert.deepEqual(byRole('shaft-back').visibleRect,rect(SPEC.shaft));assert.deepEqual(byRole('outer-exterior').visibleRect,rect(SPEC.exterior));for(const role of ['shaft-back','outer-exterior']){const p=byRole(role),a=ASSETS.find(a=>a.id===p.assetId);almost(p.visibleRect.y+p.visibleRect.h,6376,'G/B2 seam');almost(p.sourceCrop.y+p.sourceCrop.h,a.height,'Native raster ends on B2 native raster start');}
assert.deepEqual([byRole('button-wallplate').visibleRect.x,byRole('button-wallplate').visibleRect.y],[31860,6104]);assert.deepEqual([byRole('floor-light').visibleRect.x,byRole('floor-light').visibleRect.y],[31818,6272]);assert.deepEqual(SPEC.buttonAnchor,[31918,6272]);assert.equal(SPEC.b2TranslationY,-1536);
evidence.groups.push('G-only native crop coverage, two split columns, ≤1-world-unit alignment and unchanged portal aperture');
const queued=[],removed=[],underEastKey='underEast-monitor-wall:lift-shaft-wall',textureMap=new Map([[underEastKey,{width:212,height:688}]]),objects=[],ignored=[];
class ImageFixture{constructor(x,y,key){this.x=x;this.y=y;this.key=key;this.active=true;this.scaleX=this.scaleY=1;this.alpha=1;this.data={};}setOrigin(o){this.originX=this.originY=o;return this;}setScale(v){this.scaleX=this.scaleY=v;return this;}setDepth(d){this.depth=d;return this;}setCrop(x,y,w,h){this.crop={x,y,w,h};return this;}setName(n){this.name=n;return this;}setData(k,v){this.data[k]=v;return this;}getData(k){return this.data[k];}setAlpha(a){this.alpha=a;return this;}destroy(){this.active=false;this.destroyed=true;}}
const scene={ready:true,clocks:{worldNow:100},encounter:{clock:100},time:{paused:false},anims:{paused:false},physics:{world:{isPaused:false}},sys:{isPaused:()=>false},events:new EventEmitter(),overviewOpen:false,exporting:false,
 textures:{exists:k=>textureMap.has(k),get:k=>({getSourceImage:()=>textureMap.get(k)}),remove(k){removed.push(k);textureMap.delete(k);}},
 load:{image(k,url){queued.push({key:k,url});const a=ASSETS.find(a=>a.key===k);textureMap.set(k,{width:a.width,height:a.height});}},
 add:{image(x,y,k){const o=new ImageFixture(x,y,k);objects.push(o);return o;}},uiCamera:{ignore(o){ignored.push(o);}},
 facilities:{lifts:[{id:'east',y:7808,moving:false,door:1,phase:'open'}]}};
preloadEastGroundMaterial(scene);assert.equal(queued.length,7);const art={},runtime=initializeEastGroundMaterial(art,scene,data);assert.equal(initializeEastGroundMaterial(art,scene,data),runtime,'Initialization does not double-bind');let snap=runtime.snapshot();assert.equal(snap.listenerCount,1);assert.equal(ignored.length,snap.objectCount);assert(snap.sprites.every(o=>o.scaleX===S&&o.scaleY===S&&!o.hasPhysicsBody&&!o.collision&&o.region==='east'));
const emit=()=>scene.events.emit('postupdate');const lift=scene.facilities.lifts[0];scene.clocks.worldNow+=16;emit();assert.equal(runtime.snapshot().light.alpha,0,'Actual B2 car never lights G');lift.y=6272;lift.door=.4;scene.clocks.worldNow+=16;emit();almost(runtime.snapshot().light.alpha,.28,'Real G arrival samples actual door fraction');
lift.door=1;emit();almost(runtime.snapshot().light.alpha,.28,'No unchanged-clock extra update');scene.clocks.worldNow+=16;emit();almost(runtime.snapshot().light.alpha,.7,'Actual G fully-open car lights G');
for(const pause of ['overviewOpen','exporting']){scene[pause]=true;lift.door=0;scene.clocks.worldNow+=100;emit();almost(runtime.snapshot().light.alpha,.7,'M/capture freezes existing light');scene[pause]=false;scene.clocks.worldNow+=16;emit();assert.equal(runtime.snapshot().light.alpha,0);lift.door=1;scene.clocks.worldNow+=16;emit();}
lift.moving=true;scene.clocks.worldNow+=16;emit();assert.equal(runtime.snapshot().light.alpha,0,'Moving car does not count as arrived');lift.moving=false;lift.y=7808;scene.clocks.worldNow+=16;emit();assert.equal(runtime.snapshot().light.alpha,0);
assert.equal(JSON.stringify(data),dataBefore,'Material never mutates geometry, lifts, portal or UnderEast');evidence.groups.push('Readonly actual G arrival/door light, same-world-time idempotence and M/capture pause');
evidence.geometry={plan,snapshot:runtime.snapshot(),collisionDataSHA256:hash(dataBefore)};scene.events.emit('shutdown');assert(runtime.snapshot().destroyed&&runtime.snapshot().listenerCount===0&&art.eastGroundMaterial===null);assert(objects.every(o=>o.destroyed));assert.equal(scene.events.listenerCount('postupdate'),0);assert.equal(removed.length,7);assert(textureMap.has(underEastKey),'UnderEast keys remain untouched');runtime.destroy();assert.equal(removed.length,7,'Cleanup is idempotent');assert.equal(JSON.stringify(data),dataBefore);
evidence.groups.push('Native sprite/body proof and shutdown object/listener/east-key cleanup');
for(const [f,value] of Object.entries(protectedHashes))assert.equal(hash(fs.readFileSync(path.join(root,f))),value,'Production/B2 source unchanged');for(const a of ASSETS)assert.equal(hash(fs.readFileSync(path.join(root,a.url))),evidence.assetHashes[a.url],'Approved PNG not modified');
evidence.status='PASS_EAST_G_MATERIAL';evidence.productionHashes=protectedHashes;evidence.spriteCount=plan.tiles.length;evidence.mainWallFragments=wallPieces.length;evidence.splitColumns=split;
fs.mkdirSync(path.join(root,'artifacts/map-east'),{recursive:true});
fs.writeFileSync(path.join(root,'artifacts/map-east/east-ground-material-check.json'),JSON.stringify(evidence,null,2));console.log(evidence.status+' '+evidence.groups.length+' groups; '+evidence.spriteCount+' sprites, '+evidence.mainWallFragments+' wall fragments, split columns '+split.join(','));
