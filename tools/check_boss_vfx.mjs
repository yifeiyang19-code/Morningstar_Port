import fs from 'node:fs';
const packages=new Map(['mech/blue/scavenger-call','skills/scavenger','common/targeting'].map(path=>{const m=JSON.parse(fs.readFileSync(new URL('../assets/vfx/'+path+'/manifest.json',import.meta.url)));return ['vfx-package:'+m.packageId,m];}));
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import BossVfx,{VFX_LIMITS,READABILITY,layerOpacity} from '../src/Systems/vfx/BossVfx.js';
globalThis.location={search:''};globalThis.Phaser={BlendModes:{ADD:1}};
const sprite=()=>new Proxy({active:true,x:0,y:0,destroy(){this.active=false;}},{get(o,k){return k in o?o[k]:(...args)=>{if(k==='setZoom')o.zoom=args[0];return o.proxy;};}});
function image(){const p=sprite();p.proxy=p;return p;}
let paused=false;const camera={zoom:.48,width:1920,height:1080,setZoom(z){this.zoom=z;return this;}};
const s={events:new EventEmitter(),game:{events:new EventEmitter()},add:{sprite:image,image,text:image},player:{body:{center:{x:100,y:100}}},cameras:{main:camera},uiCamera:{ignore(){}},encounter:{clock:0,pressure:{skills:{action:null}}},cache:{json:{get:key=>packages.get(key)},audio:{exists:()=>false}},sys:{isActive:()=>!paused,isPaused:()=>paused,pause(){paused=true;},resume(){paused=false;}}};
const v=new BossVfx(s);
for(let i=0;i<400;i++)v.spawn('dust',0,0,{castId:'budget'});
assert.equal(v.effects.length,300);assert.equal(v.budgets.get('budget'),300);
v.update(0,50);assert.equal(v.metrics.peak,300);
s.overviewOpen=true;const at=v.now;v.update(0,50);assert.equal(v.now,at);s.overviewOpen=false;
v.accent();assert.equal(paused,true);assert.equal(camera.zoom,.48*1.02);assert.equal(s.game.events.listenerCount('postrender'),1);
s.game.events.emit('postrender');assert.equal(s.game.events.listenerCount('postrender'),0);
await new Promise(r=>setTimeout(r,VFX_LIMITS.hitstop+30));assert.equal(paused,false);
for(let i=0;i<4;i++)v.update(0,50);assert.equal(camera.zoom,.48);
for(let i=0;i<30;i++)v.update(0,50);assert.equal(v.effects.length,0);assert.equal(v.budgets.size,0);
v.spawn('dust',0,0,{castId:'cancel'});v.play('missile.cancel',{castId:'cancel'});assert.equal(v.effects.length,1,'impact residue survives completion');
v.destroy();assert.equal(v.effects.length,0);assert.equal(s.events.listenerCount('postupdate'),0);
console.log('PASS VFX: cap, overview freeze, 80ms pause/resume, one-render flash, 150ms zoom recovery, residue lifetime, shutdown cleanup');

const layer=(x=0,group='impact')=>({x,y:0,w:1200,h:667,weight:.68,group});
const stacked=Array.from({length:16},()=>layer());
const total=(layers,player)=>layers.reduce((sum,l)=>sum+layerOpacity(l,layers,player),0);
assert(total(stacked)<=READABILITY.impactAlpha+1e-9,'16 simultaneous impacts share one opacity budget');
assert(total(stacked,{x:0,y:0,w:66,h:102})>1,'player-area blast keeps substantial body instead of the rejected ghostlike opacity');
assert(total(stacked,{x:0,y:0,w:66,h:102})<=READABILITY.playerImpactAlpha+1e-9,'player remains readable through stacked effects');
const apart=[layer(0),layer(2000)];assert.equal(layerOpacity(apart[0],apart),.68,'distant impact keeps its own peak');
const smoke=Array.from({length:16},()=>layer(0,'smoke'));assert(total(smoke)<=READABILITY.smokeAlpha+1e-9);
const core=new BossVfx(s);core.accent=()=>{};core.play('missile.impact',{castId:'core',x:0,y:0});
assert(core.effects.some(f=>f.name==='core'));core.update(0,50);core.update(0,50);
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
console.log('PASS readability: 16-hit overlap/player caps, separate impacts, smoke cap, 2-frame cores, full-range trails, last-impact reservation');

// The warning remains visible through the whole prelaunch phase and is removed on release/cancel.
s.boss={body:{center:{x:0,y:0},top:-160,height:325,width:100}};
const warningVfx=new BossVfx(s),action={angle:0,dir:1,warningMs:1400,fired:0},weapon={action,fx:{clear(){}},cannon:image()};
warningVfx.play('missile.charge',{castId:'warn',action,arsenal:weapon});
const warning=warningVfx.warning;assert.equal(warning.sprites.length,8);assert(warning.active);
for(let i=0;i<27;i++)warningVfx.update(0,50);assert(warning.active,'warning lasts until release');
action.fired=1;warningVfx.update(0,16);assert(!warning.active,'remove warning on first real launch');
warningVfx.play('missile.charge',{castId:'cancel-warning',action:{...action,fired:0},arsenal:weapon});
const cancelled=warningVfx.warning;warningVfx.play('missile.cancel',{castId:'cancel-warning'});assert(!cancelled.active);warningVfx.destroy();
console.log('PASS warning: eight textured directions, full windup visibility, launch and cancellation cleanup');
