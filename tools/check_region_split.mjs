import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as layoutAPI from '../src/Systems/full-port/FullPortLayout.js';
import FullPortArt,{EXTRA_PARTS} from '../src/Systems/full-port/FullPortArt.js';
import {buildCargoMass} from '../src/Systems/full-port/CargoMassBlockout.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const before=JSON.parse(read('tools/fixtures/region-split-before.json'));
const oldArt=read('tools/fixtures/region-split-art-before.txt');
const oldLayout=read('tools/fixtures/region-split-layout-before.txt');
assert.match(before.gitHead,/^[0-9a-f]{7,40}$/,'Baseline must identify an existing commit');
assert.deepEqual(Object.keys(layoutAPI),before.exports,'Public layout exports changed');
for(const [name,value] of Object.entries(before.constants))assert.deepEqual(layoutAPI[name],value,'Shared constant changed: '+name);
const data=layoutAPI.buildFullPort();
// 2026-10-01: only the explicitly approved Cargo-gap recovery platform is removed.
const expectedLayout=structuredClone(before.layout);
const removed=expectedLayout.platforms.filter(r=>r.id===615&&r.name==='Bridge recovery catwalk'&&r.x===4640&&r.y===880&&r.w===1580&&r.h===40);
assert.equal(removed.length,1,'Approved removal must identify exactly one baseline platform');
assert.equal(expectedLayout.art.filter(o=>o.id===615&&o.kind==='deck').length,1,'Removed deck must have one matching art entry');
expectedLayout.platforms=expectedLayout.platforms.filter(r=>r.id!==615);
expectedLayout.art=expectedLayout.art.filter(o=>o.id!==615);
assert.deepEqual(data,expectedLayout,'Complete layout changed beyond the approved Cargo-gap platform removal (values, ids, order, art, facilities or cabin)');
assert.deepEqual(Object.keys(EXTRA_PARTS),Object.keys(before.art.EXTRA_PARTS),'Atlas binding insertion order changed');
assert.deepEqual(EXTRA_PARTS,before.art.EXTRA_PARTS,'Atlas rectangles, pivots or bindings changed');

const loads=[];
const load=new Proxy({}, {get:(_target,method)=>(...args)=>{loads.push({method,args});return load;}});
FullPortArt.preload({load});
assert.deepEqual(loads,before.art.loads,'Loader calls or their order changed');

// Preserve code tokens, including strings/templates, while ignoring formatting/comments.
function tokens(source){
 const out=[];let i=0;
 while(i<source.length){
  if(/\s/.test(source[i])){i++;continue;}
  if(source.startsWith('//',i)){const end=source.indexOf('\n',i+2);i=end<0?source.length:end;continue;}
  if(source.startsWith('/*',i)){const end=source.indexOf('*/',i+2);assert(end>=0,'Unclosed comment');i=end+2;continue;}
  const start=i,c=source[i];
  if(c==='"'||c==="'"||c==='`'){
   i++;while(i<source.length){if(source[i]==='\\'){i+=2;continue;}if(source[i++]===c)break;}
  }else if(/[\w$]/.test(c)){while(i<source.length&&/[\w$]/.test(source[i]))i++;}
  else i++;
  out.push(source.slice(start,i));
 }
 return out;
}
assert.deepEqual(Object.getOwnPropertyNames(FullPortArt.prototype).filter(n=>n!=='constructor'),Object.keys(before.art.methods),'Public renderer methods or method order changed');
for(const [name,source] of Object.entries(before.art.methods))assert.deepEqual(tokens(FullPortArt.prototype[name].toString()),tokens(source),'Drawing algorithm changed: '+name);
const legacy=new Function('buildCargoMass',oldLayout.replace(/^import[^\n]*\n/gm,'').replace(/\bexport\s+(const|function)\b/g,'$1')+'\nreturn {pointInPolygon,bodyInCabin};')(buildCargoMass);
for(const name of ['pointInPolygon','bodyInCabin'])assert.deepEqual(tokens(layoutAPI[name].toString()),tokens(legacy[name].toString()),'Cabin/public geometry algorithm changed: '+name);

const cargoFields=['cargoSlice','cargoUpper','cargoC3','cargoEast','cargoEastGap','cargoWallSample'];
const oldInit=oldArt.split(/\r?\n/).filter(line=>cargoFields.some(n=>line.trimStart().startsWith('this.'+n+'='))).join('\n').replace(/\bthis\b/g,'art');
const cargoArt=read('src/Systems/full-port/regions/cargo.art.js');
const newInit=cargoArt.split(/\r?\n/).filter(line=>cargoFields.some(n=>line.trimStart().startsWith('art.'+n+'='))).join('\n');
assert.equal(oldInit.split('\n').length,cargoFields.length,'Baseline Cargo initializer is incomplete');
assert.deepEqual(tokens(newInit),tokens(oldInit),'Approved Cargo initialization order, conditions or dependencies changed');
const renderer=read('src/Systems/full-port/FullPortArtRenderer.js');
assert(renderer.indexOf('this.fans=')<renderer.indexOf('initializeRegionArt(this,s,data)')&&renderer.indexOf('initializeRegionArt(this,s,data)')<renderer.indexOf('this.overviewTexture='),'Region initialization moved relative to fans/overview');

// Immutable specialist modules: compare complete source against the committed baseline.
const specialist=['CargoMassBlockout.js','CargoSliceArt.js','CargoCraneC1Art.js','CargoCraneC2Art.js','CargoCraneC3Art.js','CargoEastArt.js','CargoEastGapArt.js','CargoWallSampleArt.js','LiftPresentation.js'];
const digest=s=>createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');
for(const name of specialist){
 const p='src/Systems/full-port/'+name;
 const committed=execFileSync('git',['show',before.gitHead+':'+p],{cwd:root,encoding:'utf8'});
 assert.equal(digest(read(p)),digest(committed),'Specialist behavior/source changed: '+name);
}

// Fixed world probes compare ordered occupants, not counts, across floors and interfaces.
const probes=[[1800,6280],[2215,6280],[1200,5569],[1800,5920],[3232,6280],[3500,4097],[8000,4097],[11000,6280],[11100,7040],[11280,7500],[1000,7041],[5000,7809],[11900,6273],[15000,6990],[15000,6850],[16000,6000],[21030,6280],[22016,6280],[23000,4865],[24620,2561],[29376,6280],[30000,6280],[31800,6280],[31800,7809],[12000,7617],[14500,7937],[17500,7649],[20000,7905],[25000,7809],[15000,8150],[3400,129],[10000,350],[22000,129],[30500,129]];
function occupants(d,x,y){
 const out=[];
 for(const kind of ['solids','platforms'])d[kind].forEach((r,index)=>{if(x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)out.push({kind,index,id:r.id,name:r.name});});
 d.stairs.forEach((r,index)=>{if(x<Math.min(r.x1,r.x2)||x>Math.max(r.x1,r.x2))return;const yAt=r.y1+(x-r.x1)*(r.y2-r.y1)/(r.x2-r.x1);if(y>=yAt&&y<yAt+40)out.push({kind:'stairs',index,id:r.id,name:r.name,requiresB:r.requiresB===true});});
 return out;
}
for(const [x,y] of probes)assert.deepEqual(occupants(data,x,y),occupants(expectedLayout,x,y),'World collision occupants changed at '+x+','+y);
console.log('PASS region split: complete layout/constants/API; '+loads.length+' ordered loads; '+Object.keys(EXTRA_PARTS).length+' atlas bindings; '+Object.keys(before.art.methods).length+' unchanged drawing algorithms; '+specialist.length+' specialist sources; '+probes.length+' fixed collision probes.');
