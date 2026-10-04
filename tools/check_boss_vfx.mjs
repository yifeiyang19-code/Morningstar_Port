import fs from 'node:fs';
const packages=new Map(['mech/blue/scavenger-call','skills/scavenger','common/targeting'].map(path=>{const m=JSON.parse(fs.readFileSync(new URL('../assets/vfx/'+path+'/manifest.json',import.meta.url)));return ['vfx-package:'+m.packageId,m];}));
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {execFileSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
let passedGroups=0;const pass=label=>{passedGroups++;console.log('PASS '+label);};
import BossVfx,{VFX_LIMITS,READABILITY,layerOpacity} from '../src/Systems/vfx/BossVfx.js';
// Manual historical-library fixture only; production scenes require this explicit candidate gate.
globalThis.location={search:'?missileVfxPreview=1'};globalThis.Phaser={BlendModes:{ADD:1}};
const materialManifest=JSON.parse(fs.readFileSync(resolve(ROOT,'assets/vfx/manifest.json'),'utf8'));
const visualSource=fs.readFileSync(resolve(ROOT,'src/Systems/vfx/BossVfx.js'),'utf8');
const sheets=visualSource.match(/const SHEETS=(\{[^\n]+\});/);assert(sheets,'historical runtime sheet specification remains explicit');
const visualSpecs=new Function('VFX_SCALE','return ('+sheets[1]+');')(25/12);
for(const [name,spec] of Object.entries(materialManifest)){
 const png=fs.readFileSync(resolve(ROOT,'assets/vfx/'+name+'.png'));
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png[24],8);assert.equal(png[25],6);
 const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
 assert.equal(width%spec.frameWidth,0,name+' native frame width');assert.equal(height%spec.frameHeight,0,name+' native frame height');
 assert(width<=2048&&height<=2048);assert(width/spec.frameWidth*height/spec.frameHeight>=spec.count,name+' complete frame capacity');
 assert(spec.count>0&&spec.fps>0&&spec.source&&['新做','改造','已购','直接用'].includes(spec.category),name+' provenance/timing');
 if(visualSpecs[name])assert.deepEqual(visualSpecs[name],[spec.frameWidth,spec.frameHeight,spec.count,spec.fps,spec.scale],name+' runtime native grid/count/fps/scale');
 if(name.startsWith('missile-')){assert.equal(spec.count,72);assert.equal(spec.fps,20);assert.equal(spec.scale,25/12);}
 if(name==='white'){assert.equal(width,1);assert.equal(height,1);}
}
assert.equal(VFX_LIMITS.hitstop,80);assert.equal(VFX_LIMITS.zoom,1.02);assert.equal(VFX_LIMITS.rebound,150);
pass('historical material contract:all13 RGBA PNGs,complete native frames,unchanged animation timing/scales and provenance,80ms/+2%/150ms accent');
const arsenalPath='src/Systems/full-port/FullPortArsenal.js',normalize=source=>source.replace(/\r\n/g,'\n');
const production=normalize(fs.readFileSync(resolve(ROOT,arsenalPath),'utf8'));
const canonicalRefs=['main','98ae396909787d63171b01c8787c70dcda2e687e','f66fa9828d7538d865c8575a7b09d2be39efdc2c','a8c7af5ebd5bbecee6d5c6f93d4fd51bcb9b0063','da67b6fbbd977e628547ade96086bf912d581386'];
const canonicalRef=canonicalRefs.find(ref=>production===normalize(execFileSync('git',['show',ref+':'+arsenalPath],{cwd:ROOT,encoding:'utf8'})));
assert(canonicalRef,'002: only main or a fixed canonical core source is admitted; no second VFX missile implementation');
console.log('Production ownership snapshot: '+canonicalRef);
assert(!/MISSILE_FAN_DEGREES|missileLaunchPose|boostDistance|boostRemaining|warningMs\s*:\s*1400/.test(production));
assert(!/\.vfx\?\.play\(['"]missile\./.test(production),'historical library tests do not authorize production play calls');
pass('scope separation:production Arsenal matches main or fixed core and does not call this manually exercised historical candidate library');
const sprite=()=>new Proxy({active:true,x:0,y:0,destroy(){this.active=false;}},{get(o,k){return k in o?o[k]:(...args)=>{if(k==='setZoom')o.zoom=args[0];return o.proxy;};}});
function image(){const p=sprite();p.proxy=p;return p;}
let paused=false;const camera={zoom:.48,width:1920,height:1080,setZoom(z){this.zoom=z;return this;}};
const s={events:new EventEmitter(),game:{events:new EventEmitter()},add:{sprite:image,image,text:image},player:{body:{center:{x:100,y:100}}},cameras:{main:camera},uiCamera:{ignore(){}},encounter:{clock:0,pressure:{skills:{action:null}}},cache:{json:{get:key=>packages.get(key)},audio:{exists:()=>false}},sys:{isActive:()=>!paused,isPaused:()=>paused,pause(){paused=true;},resume(){paused=false;}}};
// Execute the core-owned real clock, fixed independently from the missile
// target commit. install:false avoids native scene hooks in this Node fixture.
const CLOCK_CORE='f66fa9828d7538d865c8575a7b09d2be39efdc2c';
const clockSource=execFileSync('git',['show',CLOCK_CORE+':src/Systems/full-port/FullPortTime.js'],{cwd:ROOT,encoding:'utf8'});
assert(!/^import /m.test(clockSource),'the actual core clock is standalone');
const {default:FullPortTime}=await import('data:text/javascript;base64,'+Buffer.from(clockSource).toString('base64'));
const clock=new FullPortTime(s,{install:false});
function advance(vfx,delta){clock.advance(0,delta);s.encounter.clock=clock.worldNow;vfx.update(0,delta);}
const v=new BossVfx(s);assert.equal(v.now,clock.worldNow);

for(let i=0;i<400;i++)v.spawn('dust',0,0,{castId:'budget'});
assert.equal(v.effects.length,300);assert.equal(v.budgets.get('budget'),300);
advance(v,50);assert.equal(v.metrics.peak,300);
s.overviewOpen=true;const at=v.now;advance(v,50);assert.equal(v.now,at);assert.equal(clock.worldNow,at);assert.equal(clock.worldDelta,0);
s.overviewOpen=false;advance(v,0);
v.accent();assert.equal(clock.worldPaused,true);assert.equal(paused,false,'the scene/UI must stay active during world hitstop');
assert.equal(camera.zoom,.48*1.02);assert.equal(s.game.events.listenerCount('postrender'),1);
s.game.events.emit('postrender');assert.equal(s.game.events.listenerCount('postrender'),0,'white flash lasts exactly one render');
const stoppedAt=clock.worldNow,uiAt=clock.uiNow;
advance(v,79);assert.equal(clock.uiNow,uiAt+79);assert.equal(clock.worldNow,stoppedAt);assert.equal(v.now,stoppedAt);
assert.equal(clock.worldDelta,0);assert.equal(clock.worldPaused,true,'80ms finite pause is still held at79ms');
advance(v,1);assert.equal(clock.uiNow,uiAt+80);assert.equal(clock.worldNow,stoppedAt);assert.equal(v.now,stoppedAt);
assert.equal(clock.worldPaused,false,'finite pause releases exactly at80ms');assert.equal(paused,false);
advance(v,50);advance(v,50);advance(v,49);assert(camera.zoom>.48,'zoom has not completed before149 world ms');
advance(v,1);assert.equal(camera.zoom,.48,'zoom completes at150 world ms after world resume');
for(let i=0;i<30;i++)advance(v,50);assert.equal(v.effects.length,0);assert.equal(v.budgets.size,0);
v.spawn('dust',0,0,{castId:'cancel'});v.play('missile.cancel',{castId:'cancel'});assert.equal(v.effects.length,1,'impact residue survives completion');
v.accent();const ownedReason=v.hitstopReason;clock.pause('external-fixture');
assert(clock.pauses.has(ownedReason)&&clock.pauses.has('external-fixture'));
v.destroy();assert.equal(v.effects.length,0);assert.equal(s.events.listenerCount('postupdate'),0);
assert.equal(s.game.events.listenerCount('postrender'),0);assert(!clock.pauses.has(ownedReason));
assert(clock.pauses.has('external-fixture'),'VFX shutdown must leave an unrelated world pause intact');
clock.resume('external-fixture');assert.equal(clock.worldPaused,false);
pass('VFX: cap, overview freeze, actual core clock/M freeze, exact80ms world-only hitstop, one-render flash,149/150ms zoom recovery, residue lifetime and owned-pause shutdown cleanup');

const layer=(x=0,group='impact')=>({x,y:0,w:1200,h:667,weight:.68,group});
const stacked=Array.from({length:16},()=>layer());
const total=(layers,player)=>layers.reduce((sum,l)=>sum+layerOpacity(l,layers,player),0);
assert(total(stacked)<=READABILITY.impactAlpha+1e-9,'16 simultaneous impacts share one opacity budget');
assert(total(stacked,{x:0,y:0,w:66,h:102})>1,'player-area blast keeps substantial body instead of the rejected ghostlike opacity');
assert(total(stacked,{x:0,y:0,w:66,h:102})<=READABILITY.playerImpactAlpha+1e-9,'player remains readable through stacked effects');
const apart=[layer(0),layer(2000)];assert.equal(layerOpacity(apart[0],apart),.68,'distant impact keeps its own peak');
const smoke=Array.from({length:16},()=>layer(0,'smoke'));assert(total(smoke)<=READABILITY.smokeAlpha+1e-9);
const core=new BossVfx(s);assert.equal(core.now,clock.worldNow,'late-created VFX starts at current world time');core.accent=()=>{};core.play('missile.impact',{castId:'core',x:0,y:0});
assert(core.effects.some(f=>f.name==='core'));advance(core,50);advance(core,50);
assert(!core.effects.some(f=>f.name==='core'),'white core ends within two 24fps frames');
assert(core.effects.some(f=>f.name==='explosion'),'colored explosion keeps its full animation');core.destroy();
const flight=new BossVfx(s);flight.accent=()=>{};
for(let i=0;i<16;i++){
 const m={sprite:image(),x:0,y:0,angle:0,travel:0};flight.play('missile.launch',{castId:'full-range',missile:m});
 for(let t=0;t<2200;t+=25){m.x=t;m.travel=t;flight.play('missile.flight',{castId:'full-range',missile:m,range:2200});}
 assert.equal(flight.missiles.get(m).trail,8);assert(flight.missiles.get(m).trailAt>2000,'tail continues through long flight');
 m.done=true;flight.play('missile.flight',{castId:'full-range',missile:m,range:2200});
}
assert.equal(flight.metrics.impacts,16);assert(flight.budgets.get('full-range')<300,'trail leaves room for all sixteen explosions');
assert.equal(flight.effects.filter(f=>f.name==='core').length,16,'last impact not dropped by budget');flight.destroy();
pass('readability: 16-hit overlap/player caps, separate impacts, smoke cap, 2-frame cores, full-range trails, last-impact reservation');

// Historical candidate warning motif, exercised manually. Its eight sprites
// do not define real missile angles/cadence; supplied core-target warning is1100ms.
// Visibility still follows actual fired/cancel state rather than a guessed release.
s.boss={body:{center:{x:0,y:0},top:-160,height:325,width:100}};
const warningVfx=new BossVfx(s),action={angle:0,dir:1,warningMs:1100,fired:0},weapon={action,fx:{clear(){}},cannon:image()};
warningVfx.play('missile.charge',{castId:'warn',action,arsenal:weapon});
const warning=warningVfx.warning;assert.equal(warning.sprites.length,8);assert(warning.active);
for(let i=0;i<21;i++)advance(warningVfx,50);assert(warning.active,'warning lasts until release');
action.fired=1;advance(warningVfx,16);assert(!warning.active,'remove warning on first real launch');
warningVfx.play('missile.charge',{castId:'cancel-warning',action:{...action,fired:0},arsenal:weapon});
const cancelled=warningVfx.warning;warningVfx.play('missile.cancel',{castId:'cancel-warning'});assert(!cancelled.active);warningVfx.destroy();
pass('warning: eight textured directions, full windup visibility, launch and cancellation cleanup');

console.log('Historical BossVfx checks: '+passedGroups+' groups PASS; manual candidate fixture only, not production missile/native core integration acceptance.');
