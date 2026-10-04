import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {fileURLToPath} from 'node:url';
import region from '../src/Systems/full-port/regions/underWest.art.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';

// Execute the region adapter itself; no browser, source-pattern assertions or core edits.
const root=fileURLToPath(new URL('../',import.meta.url));
const modulePath='src/Systems/full-port/regions/underWest.art.js';
const moduleURL=new URL('../'+modulePath,import.meta.url);
const station=buildFullPort().underWestValveStation;
assert(station?.bounds,'Use actual current station metadata');
const baselineCommit='ae6a866';
const baselineSource=execFileSync('git',['show',baselineCommit+':'+modulePath],{cwd:root,encoding:'utf8'});
// Data URLs cannot resolve relative imports. Relocate imports only; run the unchanged old adapter.
const baselineLoad=baselineSource.replace(/(\bfrom\s*['"])(\.\.?\/[^'"]+)(['"])/g,
 (_,before,specifier,after)=>before+new URL(specifier,moduleURL).href+after);
const baseline=(await import('data:text/javascript;base64,'+Buffer.from(baselineLoad).toString('base64'))).default;
const checks=[];
const previousLocation=Object.getOwnPropertyDescriptor(globalThis,'location');
function sprite(){return {visible:true,calls:[],setVisible(value){this.visible=value;this.calls.push(value);return this;}};}
function node(kind,id){return {kind,id,up:sprite(),down:sprite(),lamp:sprite(),label:sprite()};}
function fixture(darkMode='missing'){
 const events=new EventEmitter(),nodes=[node('dial','A'),node('dial','B'),node('dial','C'),node('other','A')];
 const facilities={interactables:nodes,aDone:false,bDone:false};
 if(darkMode==='sprite')facilities.dark=sprite();
 if(darkMode==='null')facilities.dark=null;
 if(darkMode==='no-method')facilities.dark={};
 Object.preventExtensions(facilities);
 const calls=[],overview=function(...args){calls.push({receiver:this,args});return 'actual-overview-result';};
 const art={wall(){},object(){},render(){},makeOverview:overview};
 const scene={events,facilities,crateSprites:[],arena:{unlockReturn(){throw Error('Preview must not activate return fixture automatically');}}};
 return {art,scene,facilities,nodes,calls,overview,original:{...art}};
}
function initialize(adapter,f,{query='?underWestGreybox=1',metadata=true}={}){
 Object.defineProperty(globalThis,'location',{value:{search:query},configurable:true,writable:true});
 adapter.initialize(f.art,f.scene,metadata?{underWestValveStation:station}:{});
}
function legacyHidden(f){
 for(const n of f.nodes){const hidden=n.kind==='dial'&&['A','B'].includes(n.id);
  for(const o of [n.up,n.down,n.lamp,n.label])assert.equal(o.visible,!hidden,n.kind+'/'+n.id+' visibility');
 }
 assert.equal(f.facilities.aDone,false);assert.equal(f.facilities.bDone,false);
}
try{
 for(const trigger of ['overview','postupdate']){
  const f=fixture();initialize(baseline,f);
  assert.throws(()=>trigger==='overview'?f.art.makeOverview('old'):f.scene.events.emit('postupdate'),
   error=>error instanceof TypeError&&/setVisible/.test(error.message),
   'Old '+baselineCommit+' must reproduce missing-dark failure via '+trigger);
  checks.push('old-missing-dark-'+trigger+': REPRODUCED');
 }
 for(const options of [{query:''},{query:'?area=underWest'},{metadata:false}]){
  const f=fixture();initialize(region,f,options);
  assert.deepEqual(Object.keys(f.art),Object.keys(f.original),'Guard must not install preview');
  for(const key of Object.keys(f.original))assert.equal(f.art[key],f.original[key]);
  assert.deepEqual(f.scene.events.eventNames(),[],'Guard must not register callbacks');
  assert.equal(f.art.makeOverview('guard'),'actual-overview-result');
  assert(!('dark' in f.facilities));
  checks.push('query/station guard '+JSON.stringify(options)+': PASS');
 }
 for(const mode of ['missing','null','no-method','sprite']){
  const f=fixture(mode);initialize(region,f);
  assert.equal(f.art.underWestValveGreybox.station,station,'Real preview helper installed');
  assert.equal(f.scene.events.listenerCount('postupdate'),2,'Hide and one-shot preview-note callbacks installed');
  assert.equal(f.scene.events.listenerCount('shutdown'),1);
  assert.doesNotThrow(()=>f.scene.events.emit('postupdate'),'postupdate with '+mode+' dark');
  legacyHidden(f);
  assert.equal(f.scene.events.listenerCount('postupdate'),1,'One-shot callback consumed');
  if(mode==='sprite'){
   assert.equal(f.facilities.dark.visible,false);f.facilities.dark.visible=true;
   for(const n of f.nodes.slice(0,2))for(const o of [n.up,n.down,n.lamp,n.label])o.visible=true;
  }
  assert.equal(f.art.makeOverview('first',42),'actual-overview-result');legacyHidden(f);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].receiver,f.art);assert.deepEqual(f.calls[0].args,['first',42]);
  if(mode==='missing')assert(!('dark' in f.facilities),'Do not recreate removed dark layer');
  if(mode==='sprite')assert.equal(f.facilities.dark.visible,false,'Old dark sprite still hidden by overview');
  const before=f.nodes.flatMap(n=>[n.up,n.down,n.lamp,n.label]).map(o=>o.calls.length);
  f.scene.events.emit('shutdown');assert.equal(f.scene.events.listenerCount('postupdate'),0,'Shutdown removes exact hide callback');
  f.scene.events.emit('postupdate');
  assert.deepEqual(f.nodes.flatMap(n=>[n.up,n.down,n.lamp,n.label]).map(o=>o.calls.length),before,'No callback runs after shutdown');
  checks.push('overview/postupdate '+mode+' dark, legacy marks and shutdown: PASS');
 }
 const deferred=fixture();deferred.scene.facilities=undefined;initialize(region,deferred);
 assert.doesNotThrow(()=>deferred.art.makeOverview());assert.doesNotThrow(()=>deferred.scene.events.emit('postupdate'));
 checks.push('facilities not yet attached: PASS');
 console.log(JSON.stringify({status:'PASS',scope:'UnderWest greybox adapter interface only; no valve rules, geometry or browser route validation',
  module:path.join(root,modulePath),currentSourceSha256:createHash('sha256').update(fs.readFileSync(moduleURL)).digest('hex'),
  regressionCommit:baselineCommit,regressionSourceSha256:createHash('sha256').update(baselineSource).digest('hex'),checks},null,2));
}finally{
 if(previousLocation)Object.defineProperty(globalThis,'location',previousLocation);else delete globalThis.location;
}