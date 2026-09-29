import assert from 'node:assert/strict';
import FullPortPlayerTurret,{tracePlayerRay} from '../src/Systems/full-port/FullPortPlayerTurret.js';
import {FireControlStudy} from '../src/Systems/port-mechanisms/FireControl.js';
import {AUDIO_MANIFEST} from '../src/AudioKeys.js';
let checks=0;
const check=(name,fn)=>{try{fn();checks++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name);throw e;}};
const sprite=()=>new Proxy({destroy(){}},{get:(o,k)=>k in o?o[k]:(...args)=>o.proxy,set:(o,k,v)=>(o[k]=v,true)});
function visual(){const o=sprite();o.proxy=o;return o;}
function fixture(){
 const e={clock:0,result:null,log(){},say(){},sound(key){assert(AUDIO_MANIFEST.some(a=>a.key===key),'Turret sound must exist in the preload manifest: '+key);},nearby:()=>true,turretHit(){e.hits++;},hits:0};
 const pointer={x:2000,y:800,down:false,leftButtonDown(){return this.down;}};
 const s={encounter:e,controlsLocked:false,add:{tileSprite:visual,image:visual,sprite:visual},events:{once(){}},
  player:{body:{allowGravity:true,setVelocity(){}}},boss:{active:true,body:{x:1600,y:700,width:200,height:200}},arena:{allRects:[]},
  input:{activePointer:pointer},cameras:{main:{getWorldPoint:(x,y)=>({x,y})}}};
 const t={id:'A',x:0,roof:1000,scale:1,powerUntil:Infinity,console:{},model:new FireControlStudy(),label:{setText(){}}};t.model.nativePower=true;
 const f={s,e,turrets:[t]},c=new FullPortPlayerTurret(f);f.playerTurret=c;
 const tick=(ms,step=10)=>{for(let elapsed=0;elapsed<ms;elapsed+=step){e.clock+=step;c.update(step/1000);}};
 return {s,e,t,f,c,tick,pointer};
}
check('terrain blocks line and bullet before a target, including a tie',()=>{
 const r=tracePlayerRay([0,0],[1,0],[[20,-5,4,10]],[30,-5,10,10],100);assert.equal(r.distance,20);assert.equal(r.hitBoss,false);assert.equal(r.blocked,true);
 assert.equal(tracePlayerRay([0,0],[1,0],[[20,-5,4,10]],[20,-5,10,10],100).hitBoss,false);
 assert.equal(tracePlayerRay([0,0],[1,0],[[40,-5,4,10]],[20,-5,10,10],100).hitBoss,true);
});
check('native supply starts on E, lasts 14 seconds through exit/re-entry',()=>{
 const {c,t,e,s,tick}=fixture();assert.equal(c.interact(t),true);assert.equal(t.playerUntil,14000);assert.equal(s.controlsLocked,true);assert.equal(s.player.body.allowGravity,false);
 tick(1000);c.interact(t);assert.equal(c.active,null);assert.equal(s.player.body.allowGravity,true);tick(1000);c.interact(t);assert.equal(t.playerUntil,14000);e.clock=14000;c.update(.01);assert.equal(c.active,null);assert.equal(t.model.owner,null);assert.equal(t.model.nativePower,false);
});
check('counter-hijack gets 8 seconds with no ammunition cap',()=>{
 const {c,t,e}=fixture();c.adopt(t);assert.equal(t.playerUntil,8000);assert.equal(t.model.remaining,Infinity);e.clock=8000;c.update(.01);assert.equal(c.active,null);assert.equal(c.interact(t),false);
});
check('manual only, ten shots per second, hits independently observable',()=>{
 const {c,t,tick,pointer,e}=fixture();c.interact(t);tick(500);assert.equal(c.fired,0);pointer.down=true;tick(1000);assert.equal(c.fired,11); // Includes the immediate boundary shot at t=500.
 pointer.down=false;tick(500);assert.equal(c.fired,11);assert.equal(c.hits,c.fired);assert.equal(e.hits,c.hits);assert.equal(c.ray.hitBoss,true);assert.ok(c.aimLockMs>=1000);
});
check('wall blocks all shots and hides target lock',()=>{
 const {c,t,tick,pointer,s}=fixture();s.arena.allRects.push([1200,500,100,600]);c.interact(t);pointer.down=true;tick(1000);assert.equal(c.hits,0);assert.equal(c.ray.hitBoss,false);assert.equal(c.ray.x,1200);assert.equal(c.aimLockMs,0);
});
check('result stops input, restores gravity, clears live bullets',()=>{
 const {c,t,tick,pointer,e,s}=fixture();c.interact(t);pointer.down=true;tick(10);e.result='defeat';c.update(.01);assert.equal(c.active,null);assert.equal(c.bullets.length,0);assert.equal(s.controlsLocked,false);assert.equal(s.player.body.allowGravity,true);
});
console.log(`PASS player turret: ${checks} checks`);
