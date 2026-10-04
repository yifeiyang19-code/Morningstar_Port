import assert from 'node:assert/strict';
import fs from 'node:fs';
import CargoRightEdgeArt from '../src/Systems/full-port/CargoRightEdgeArt.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
const S=25/12;
const pngSize=(relative)=>{const b=fs.readFileSync(new URL('../'+relative,import.meta.url));assert.equal(b.subarray(1,4).toString(),'PNG');return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};};
const textures=new Map([
 ['cargo-final-post',pngSize('assets/images/rework/cargo-lower-final/post.png')],
 ['cargo-right-edge-p7-post',pngSize('assets/images/regions/cargo/right-edge/p7-post-connected.png')],
 ['cargo-right-edge-mast-lower',pngSize('assets/images/regions/cargo/right-edge/mast-lower.png')],
 ['cargo-east-lit-joint',pngSize('assets/images/rework/cargo-east-final/lighting/joint.png')],
]);
const d=buildFullPort(),before=JSON.stringify(d),images=[];
const s={textures:{get:key=>({getSourceImage:()=>{assert(textures.has(key),'Missing native source: '+key);return textures.get(key);}})},events:{once(){}},add:{image(x,y,key){const item={x,y,key,scale:1,depth:0,crop:null,body:null,setOrigin(){return this;},setScale(v){this.scale=v;return this;},setDepth(v){this.depth=v;return this;},setRotation(v){this.rotation=v;return this;},setCrop(...v){this.crop=v;return this;},destroy(){}};images.push(item);return item;}}};
const builder={texture(name,w,h){const key=`test-${name}-${w}-${h}`;textures.set(key,{width:w,height:h});return key;}};
const artwork=new CargoRightEdgeArt(s,d,builder);
assert.equal(JSON.stringify(d),before,'Appearance must not mutate any source geometry or gameplay data');
const wall=d.solids.find(r=>r.name==='Cargo chute right wall');
assert.deepEqual([wall.x,wall.y,wall.w,wall.h],[11264,6272,120,1920]);
const caps=images.filter(o=>o.key==='cargo-final-post');assert(caps.length>0,'The interface wall needs a native-raster cap');
let coveredArea=0;
for(const o of caps){const [cx,cy,cw,ch]=o.crop;assert.equal(o.scale,S);assert(!o.body);assert.equal(o.depth,-49);const box={x:o.x+cx*S,y:o.y+cy*S,w:cw*S,h:ch*S};assert(box.x>=wall.x-1e-8&&box.x+box.w<=wall.x+wall.w+1e-8,'Wall cap stays inside the actual sealed wall');assert(box.y>=wall.y-1e-8&&box.y+box.h<=wall.y+wall.h+1e-8);assert(cw>0&&ch>0);coveredArea+=box.w*box.h;}
assert(Math.abs(coveredArea-wall.w*wall.h)<1e-6,'Repeated cap fragments cover the entire wall footprint without a gap');
const cap=images.find(o=>o.key==='cargo-east-lit-joint'),native=textures.get('cargo-east-lit-joint'),landing=d.solids.find(r=>r.tag==='E landing');
assert(cap);assert.equal(cap.scale,S);assert(!cap.body);assert.equal(cap.depth,25);assert.equal(cap.x+native.width*S,12214);assert.equal(cap.y,4608);assert(cap.x>=landing.x&&cap.y+native.height*S<=landing.y+landing.h,'End plate stays inside the approved landing');
assert.deepEqual([landing.x,landing.y,landing.w,landing.h],[11664,4608,550,72]);
assert(artwork.items.filter(o=>o.key==='cargo-right-edge-p7-post').length>0,'Existing P7 sprites remain');assert(artwork.items.some(o=>o.key==='cargo-right-edge-mast-lower'),'Existing mast sprite remains');assert(artwork.items.some(o=>o.rotation!==undefined),'Existing E ramp sprite remains');
console.log(`PASS Cargo interface caps: ${caps.length} native repeats inside11264..11384; end plate at12214/4608; scale25/12 and no bodies; complete source geometry unchanged; P7/mast/E retained. Browser visual review remains separate.`);
