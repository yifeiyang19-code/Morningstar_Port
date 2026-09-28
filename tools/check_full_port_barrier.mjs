import assert from 'node:assert/strict';
import FullPortBarrier,{barrierPlacement,BARRIER_TUNING} from '../src/Systems/full-port/FullPortBarrier.js';
const visual=()=>({setScale(){return this;},setDepth(){return this;},setTint(){return this;},setAlpha(){return this;},play(){return this;},destroy(){this.destroyed=true;}});
function setup(){
 const floor=[0,1000,3000,80],body={x:483,y:930,width:34,height:70,bottom:1000,center:{x:500,y:965},gravity:{y:0}};
 const s={player:{body},boss:{setVelocity(){},play(){}},bossTraversal:{fx:{clear(){}}},physics:{world:{gravity:{y:900}}},layout:{stairs:[],lifts:[]},events:{once(){}},add:{sprite:visual},solidBodies:{},inspection:false};
 s.arena={allRects:[floor],solidRects:[floor],sync(){this.allRects=[...this.solidRects];},createStaticRect(){return {destroy(){this.destroyed=true;}};}};
 s.place=(_,x,y)=>{body.x=x-17;body.center.x=x;body.bottom=y;};
 const logs=[],e={clock:20000,nextAttack:0,canBossAttack:()=>true,say(){},sound(){},log(type,data){logs.push({type,...data});},learning:{routeCandidates:()=>[{x:500,y:1000,score:99},{x:1400,y:1000,score:4,key:'historic'}]},hurt(){throw Error('barrier must never damage');}};
 const b=new FullPortBarrier({e,scene:s});return {s,e,b,logs,floor};
}
let checks=0;
function check(name,fn){fn();checks++;console.log('PASS',name);}
check('jump clearance uses actual body and jump physics',()=>{const {s}=setup();assert.ok(barrierPlacement(s,{x:1400,y:1000}));s.player.body.height=900;s.arena.solidRects.push([800,100,1200,20]);s.arena.sync();assert.equal(barrierPlacement(s,{x:1400,y:1000}),null);});
check('narrow floor and stairs/lift topology refused',()=>{const {s,floor}=setup();floor[2]=1600;assert.equal(barrierPlacement(s,{x:1400,y:1000}),null);floor[2]=3000;s.layout.stairs=[{x1:1300,y1:1000,x2:1600,y2:700}];assert.equal(barrierPlacement(s,{x:1400,y:1000}),null);s.layout.stairs=[];s.layout.lifts=[{x:1450,w:100}];assert.equal(barrierPlacement(s,{x:1400,y:1000}),null);});
check('historical route selected instead of current cell',()=>{const {b}=setup();assert.equal(b.choose(),true);assert.equal(b.pending.key,'historic');assert.equal(b.start(),true);assert.equal(b.action.x,1400);assert.equal(b.start(),false);});
check('single visits and other floors cannot select a barrier',()=>{const {b,e}=setup();e.learning.routeCandidates=()=>[{x:1400,y:1000,score:2.49}];assert.equal(b.choose(),false);e.learning.routeCandidates=()=>[{x:1400,y:1300,score:9}];assert.equal(b.choose(),false);});
check('visible warning has no collision; forming creates one real body',()=>{const {b,e,s}=setup();b.choose();b.start();assert.equal(s.arena.solidRects.length,1);e.clock+=BARRIER_TUNING.warning;b.update();assert.ok(b.barrier);assert.equal(s.arena.solidRects.length,2);assert.equal(b.action,null);});
check('forming overlap pushes short distance onto supported side without damage',()=>{const {b,e,s,logs}=setup();b.start({x:1400,y:1000});s.place(s.player,1400,1000);e.clock+=1400;b.update();assert.ok(b.barrier);assert.equal(Math.abs(s.player.body.center.x-1400),53);assert.ok(logs.some(l=>l.type==='barrier-push'));});
check('airborne overlap cancels instead of teleporting',()=>{const {b,e,s}=setup();b.start({x:1400,y:1000});s.place(s.player,1400,990);e.clock+=1400;b.update();assert.equal(b.barrier,null);assert.equal(s.player.body.center.x,1400);});
check('geometry changes during warning cancel formation',()=>{const {b,e,s}=setup();b.start({x:1400,y:1000});s.arena.solidRects.push([1200,850,100,150]);s.arena.sync();e.clock+=1400;b.update();assert.equal(b.barrier,null);assert.equal(b.action,null);});
check('realtime blocked escape withdraws only own geometry',()=>{const {b,e,s,floor}=setup();b.start({x:1400,y:1000});e.clock+=1400;b.update();const obj=b.barrier.obj,wall=[1200,850,100,150];s.arena.solidRects.push(wall);s.arena.sync();b.tick();assert.equal(b.barrier,null);assert.equal(obj.destroyed,true);assert.deepEqual(s.arena.solidRects,[floor,wall]);});
check('expiry cleans collision and cooldown does not reset',()=>{const {b,e,s}=setup();b.start({x:1400,y:1000});e.clock+=1400;b.update();e.clock+=6000;b.tick();assert.equal(b.barrier,null);assert.equal(s.arena.solidRects.length,1);assert.equal(b.start({x:1400,y:1000}),false);});
check('ordinary interruption preserves released barrier; lifecycle removes',()=>{const {b,e}=setup();b.start({x:1400,y:1000});e.clock+=1400;b.update();b.cancel('environment');assert.ok(b.barrier);b.cancel('inspection');assert.equal(b.barrier,null);});
check('encounter end immediately removes solid without another tick',()=>{const {b,e,s}=setup();b.start({x:1400,y:1000});e.clock+=1400;b.update();const obj=b.barrier.obj;b.cancel('encounter ended');assert.equal(obj.destroyed,true);assert.equal(b.barrier,null);assert.equal(s.arena.solidRects.length,1);b.update();b.tick();assert.equal(s.arena.solidRects.length,1);});
console.log(`PASS ${checks} barrier scenarios`);
