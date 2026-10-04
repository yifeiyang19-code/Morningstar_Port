import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import MagneticMechEffects,{MAGNETIC_MECH_ID,magneticMechAim,selectApprovedMagneticMech} from '../src/Systems/vfx/MagneticMechEffects.js';
import MagneticPresentation from '../src/Systems/vfx/MagneticPresentation.js';
import {sheetKey} from '../src/Systems/vfx/VfxAssetPackage.js';

const ROOT='../assets/vfx/mech/blue/rail-tether/';
const manifest=JSON.parse(readFileSync(new URL(ROOT+'manifest.json',import.meta.url)));
const approval=JSON.parse(readFileSync(new URL(ROOT+'approved-motion.json',import.meta.url)));
let passed=0;
function fixture(){
 const cache=new Map(),textures=new Set(),loads=[],sprites=[];
 const s={encounter:{clock:1000,result:null},inspection:false,overviewOpen:false,exporting:false,
  boss:{x:4000,y:5000,depth:30,visible:true,flipX:false,setVisible(v){this.visible=v;return this;}},
  uiCamera:{ignore(){}},cache:{json:{add:(k,v)=>cache.set(k,v),exists:k=>cache.has(k),get:k=>cache.get(k)},audio:{exists:()=>false}},
  textures:{exists:k=>textures.has(k)},load:{spritesheet(k,path,config){loads.push({k,path,config});textures.add(k);}},
  add:{sprite(x,y,key,frame){const sprite={x,y,key,frame,active:true,visible:true,destroyCalls:0,
   setScale(v){this.scale=v;return this;},setDepth(v){this.depth=v;return this;},setOrigin(x,y){this.origin=[x,y];return this;},
   setPosition(x,y){this.x=x;this.y=y;return this;},setTexture(k,f){this.key=k;this.frame=f;return this;},
   setFrame(f){this.frame=f;return this;},setVisible(v){this.visible=v;return this;},setFlipX(v){this.flipX=v;return this;},
   setRotation(){throw Error('Complete mech may not rotate');},play(){throw Error('No independent animation clock');},
   destroy(){this.active=false;this.destroyCalls++;}};sprites.push(sprite);return sprite;}}};
 MagneticMechEffects.preload(s);const driver=new MagneticMechEffects(s),c={id:'live',at:1000,stage:'gather',ended:false,objects:[],crates:new Map()};
 return {s,driver,c,loads,sprites,gather(){driver.play('gather',{castId:c.id},c);},
  lock(id='a',x=5000,y=5000,ms=600){c.stage='volley';c.crates.set(id,{crateId:id,mode:'lock',targetX:x,targetY:y,lockAt:s.encounter.clock,lockMs:ms});driver.play('lock',{castId:c.id,crateId:id},c);},
  fire(id='a'){c.crates.get(id).mode='shot';driver.play('fire',{castId:c.id,crateId:id,dx:1,dy:0},c);},
  at(now){s.encounter.clock=now;driver.update(c,now);},cleanup(){driver.destroy();}};
}
function check(name,fn){const f=fixture();try{fn(f);console.log('PASS: '+name);passed++;}finally{f.cleanup();}}

check('only thirteen approved runtime PNGs load, identical to the delivered hashes',f=>{
 assert.equal(f.loads.length,13);assert.equal(f.driver.assets.sheets.size,13);
 for(const row of f.loads){assert(!/source|keyposes|\.gif|\.wav/.test(row.path));const name=row.path.split('/').at(-1);
  const png=readFileSync(new URL(ROOT+name,import.meta.url));assert.equal(createHash('sha256').update(png).digest('hex'),approval.sha256[name]);}
 MagneticMechEffects.preload(f.s);assert.equal(f.loads.length,13);
});
check('manifest and full motion authorization are independent gates',()=>{
 for(const patch of [{status:'draft'},{handoff:{authorization:'',readyForFinalIntegration:true}}])
  assert.throws(()=>selectApprovedMagneticMech({...manifest,...patch},approval),/not authorized/);
 assert.throws(()=>selectApprovedMagneticMech(manifest,{...approval,status:'draft'}),/not authorized/);
});
check('all 37 directions map correctly and left-facing sockets mirror without rotating the whole body',f=>{
 for(let angle=-90;angle<=90;angle+=5){const r=angle*Math.PI/180;
  for(const facing of [-1,1]){const aim=magneticMechAim(f.s.boss,{x:4000+facing*Math.cos(r)*1000,y:5000+Math.sin(r)*1000},{},facing);
   assert.equal(aim.index,(angle+90)/5);assert.equal(aim.facing,facing);const e=f.driver.entry('fire',aim);assert(e);assert(e.launchFrame!==null);
   const socket=f.driver.assets.socket(e.sheet,e.launchFrame,'muzzle',4000,5000,facing<0);
   const source=f.driver.assets.manifest.frameData[e.sheet][e.launchFrame].sockets.muzzle;
   assert(Math.abs(socket.x-(4000+facing*(source.x-96)*25/6))<1e-9);assert(Math.abs(socket.y-(5000+(source.y-128)*25/6))<1e-9);
  }
 }
});
check('gather uses Boss visual registration, fixed pivot and scale, without moving the physics source',f=>{
 f.gather();const a=f.driver.cast.actor;assert.deepEqual([a.x,a.y,a.scale,a.depth,a.origin],[4000,5000,25/6,30,[.5,128/192]]);
 assert.equal(f.s.boss.visible,false);assert.equal(a.key,sheetKey(MAGNETIC_MECH_ID,'hover-gather'));
 f.at(1799);assert.equal(a.frame,7);assert.deepEqual([f.s.boss.x,f.s.boss.y],[4000,5000]);assert.equal(f.c.objects.length,1);
});
check('first lock enters the arm pose, follows actual frozen target and pre-pushes only in its final 40 ms',f=>{
 f.gather();f.at(1800);f.lock('a',5000,4500);assert(f.driver.cast.sheet.startsWith('lock-entry'));
 f.at(2150);assert.equal(f.driver.cast.sheet,'aim-lock');
 f.c.crates.get('a').targetY=5500;f.at(2200);assert.equal(f.driver.cast.aim.angleDegrees,25);
 f.at(2390);assert(f.driver.cast.sheet.startsWith('fire-'));const e=f.driver.entry('fire',f.driver.cast.aim);
 assert.equal(f.driver.cast.frame,e.firstFrame+1);
});
check('fire chooses the exact launch frame immediately and preserves final-shot recoil before authoritative recovery',f=>{
 f.gather();f.at(1800);f.lock();f.at(2400);f.fire();const shot=f.driver.cast.fire;
 assert.equal(f.driver.cast.frame,shot.entry.launchFrame);f.c.stage='recover';f.c.recoverAt=2400;f.driver.update(f.c,2400);
 assert.equal(f.driver.cast.frame,shot.entry.launchFrame);f.at(2431);assert.equal(f.driver.cast.frame,shot.entry.launchFrame+1);
 f.at(2471);assert(f.driver.cast.sheet.startsWith('recover-'));f.at(3199);const e=f.driver.entry('recover',f.driver.cast.aim);
 assert.equal(f.driver.cast.frame,e.firstFrame+7);
});
check('next real shot changes direction independently without delaying the core event',f=>{
 f.gather();f.at(1800);f.lock();f.at(2400);f.fire();f.at(2500);f.lock('b',3000,5500);f.at(2900);f.fire('b');
 assert.equal(f.driver.cast.aim.facing,-1);assert.equal(f.driver.cast.actor.flipX,true);assert.equal(f.driver.cast.aim.angleDegrees,25);
 assert.equal(f.driver.cast.frame,f.driver.cast.fire.entry.launchFrame);assert.equal(f.c.objects.length,1);
});
check('overview/export freeze motion frames and paused clock resumes at the real registration',f=>{
 f.gather();f.at(1300);const a=f.driver.cast.actor,frame=a.frame;f.s.overviewOpen=true;f.s.boss.x=4100;f.at(1500);
 assert.equal(a.frame,frame);assert.equal(a.x,4000);f.s.overviewOpen=false;f.s.exporting=true;f.at(1600);assert.equal(a.frame,frame);
 f.s.exporting=false;f.at(1600);assert.equal(a.x,4100);assert.equal(a.frame,6);
});
for(const reason of ['complete','cancel','stunned','tower-emp','energy transition'])check(reason+' clears only the display actor and restores Boss visibility',f=>{
 f.gather();const a=f.driver.cast.actor;f.driver.play('end',{castId:f.c.id,reason},f.c);
 assert.equal(a.destroyCalls,1);assert.equal(f.s.boss.visible,true);assert.equal(f.c.objects.length,0);assert.equal(f.driver.hasActive(f.c),false);
 f.driver.clear(f.c);assert.equal(a.destroyCalls,1);
});
for(const reason of ['inspection','result','destroy'])check(reason+' cannot leave an invisible real Boss or leaked display actor',f=>{
 f.gather();const a=f.driver.cast.actor;if(reason==='inspection')f.s.inspection=true;if(reason==='result')f.s.encounter.result='defeat';
 if(reason==='destroy')f.driver.destroy();else f.at(1200);assert.equal(a.destroyCalls,1);assert.equal(f.s.boss.visible,true);assert.equal(f.c.objects.length,0);
});
check('victory cleanup preserves the energy flow hiding the departed Boss',f=>{
 f.gather();const a=f.driver.cast.actor;f.s.encounter.result='victory';f.s.boss.setVisible(false);f.at(1200);
 assert.equal(a.destroyCalls,1);assert.equal(f.s.boss.visible,false);assert.equal(f.c.objects.length,0);
});
for(const action of ['R/shutdown','clock reset'])check('actual presentation '+action+' clears the mech and owned listeners',f=>{
 f.s.events=new EventEmitter();f.s.encounter.pressure={magnetic:{presentationState:()=>({castId:'live',stage:'gather',crates:[]})}};
 const view=new MagneticPresentation(f.s,f.driver);f.s.events.emit('magnetic-gather',{castId:'live',crates:[]});
 const a=f.driver.cast.actor;f.s.encounter.clock=action==='clock reset'?0:1100;
 if(action==='R/shutdown')f.s.events.emit('shutdown');else f.s.events.emit('postupdate');
 assert.equal(a.destroyCalls,1);assert.equal(f.s.boss.visible,true);assert.equal(f.driver.cast,null);view.destroy();
 assert.deepEqual(f.s.events.eventNames(),[]);
});
console.log('PASS magnetic mech effects: '+passed+' checks. Actual keyboard play and visual approval remain separate.');
