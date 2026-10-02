import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import PlayerMovement from '../src/PlayerAbilities/PlayerMovement.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';
import {jumpProfile,jumpRiseAt} from '../src/PlayerAbilities/JumpProfile.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import {barrierPlacement} from '../src/Systems/full-port/FullPortBarrier.js';

const close=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
let groups=0;
const check=(name,run)=>{run();groups++;console.log('PASS '+name);};
function fixture(key='FullPortScene',bodyGravity=0){
 const world=Object.assign(new EventEmitter(),{gravity:{y:900},fps:60});
 const body={gravity:{y:bodyGravity},velocity:{x:0,y:0},blocked:{down:true,up:false},touching:{down:true,up:false},allowGravity:true,enable:true,width:34,height:70,bottom:1000,center:{x:500,y:965}};
 const player={active:true,body,setVelocityX(v){body.velocity.x=v;},setVelocityY(v){body.velocity.y=v;},setFlipX(){}};
 const scene={sys:{settings:{key}},physics:{world},events:new EventEmitter(),player,keyA:{isDown:false},keyD:{isDown:false},inputState:{jumpPressed:false},jumpCount:0,maxJumps:2};
 const movement=new PlayerMovement(scene,player,config,()=>{});movement.playMovement=()=>{};scene.playerController={movement,config,animationStateMachine:{requestAction(){}}};
 return {scene,body,world,movement};
}
function launch(f){f.scene.inputState.jumpPressed=true;f.movement.update(0,1000/60);f.scene.inputState.jumpPressed=false;f.body.blocked.down=f.body.touching.down=false;return f.body.velocity.y;}
function ascent(f){let rise=0,highest=0,steps=0;while(f.body.velocity.y<0){f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;rise-=f.body.velocity.y/60;highest=Math.max(highest,rise);f.world.emit('worldstep',1/60);assert(++steps<300);}return {height:highest,seconds:steps/60};}
check('actual Arcade ascent keeps both approved heights and speeds up both launches',()=>{
 for(const power of [-680,-680*Math.sqrt(2),-640,-640*Math.sqrt(2)]){
  const f=fixture(),old=jumpProfile(power,900);f.body.velocity.y=f.movement.launchJump(power);const speed=-f.body.velocity.y;const actual=ascent(f);
  close(actual.height,old.height);assert(speed>-power*1.49&&speed<-power*1.55);assert(actual.seconds<(-power/900)*.75);close(f.body.gravity.y,0);assert.equal(f.movement.jumpBurst,null);
 }
});
check('ground and airborne Space use the actual movement entry and retain the second-jump height',()=>{
 const f=fixture();assert(launch(f)<-1000);ascent(f);f.scene.inputState.jumpPressed=true;f.movement.update(600,16);assert.equal(f.scene.jumpCount,2);assert(f.body.velocity.y<-950);f.scene.inputState.jumpPressed=false;close(ascent(f).height,222.25);
});
check('legacy scene jump and gravity remain unchanged',()=>{const f=fixture('BossScene');close(launch(f),-680);close(f.body.gravity.y,0);assert.equal(f.movement.jumpBurst,null);});
check('barrier trajectory matches every actual Arcade physics step through ascent and descent',()=>{
 for(const power of [-680,-680*Math.sqrt(2),-640]){
  const f=fixture();f.body.velocity.y=f.movement.launchJump(power);const profile={...f.movement.jumpBurst};let rise=0;
  for(let i=1;i<=70;i++){f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;rise-=f.body.velocity.y/60;f.world.emit('worldstep',1/60);close(jumpRiseAt(profile,i/60),rise);}
 }
});
check('descent and free-fall keep base gravity and existing maximum falling speed',()=>{
 const f=fixture();launch(f);ascent(f);const before=f.body.velocity.y;f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;close(f.body.velocity.y-before,15);
 f.body.velocity.y=1000;f.movement.update(1000,16);close(f.body.velocity.y,820);close(f.body.gravity.y,0);
});
check('restarting a jump does not compound gravity, and restores an authored nonzero body gravity',()=>{
 const f=fixture('FullPortScene',100);launch(f);close(f.body.gravity.y,1350);f.body.velocity.y=f.movement.launchJump(-640);close(f.body.gravity.y,1350);f.movement.cancelJumpBurst();close(f.body.gravity.y,100);
});
check('external gravity ownership is preserved when an effect replaces it',()=>{const f=fixture();launch(f);f.body.gravity.y=350;f.movement.refreshJumpBurst();close(f.body.gravity.y,350);assert.equal(f.movement.jumpBurst,null);});
check('control lock, ladder, disabled physics and ceiling release burst before another movement owner',()=>{
 for(const cause of ['lock','ladder','disabled','gravityOff','ceiling']){
  const f=fixture();launch(f);if(cause==='lock')f.scene.controlsLocked=true;if(cause==='ladder')f.movement.isClimbing=true;if(cause==='disabled')f.body.enable=false;if(cause==='gravityOff')f.body.allowGravity=false;if(cause==='ceiling')f.body.blocked.up=true;
  f.movement.refreshJumpBurst();close(f.body.gravity.y,0);assert.equal(f.movement.jumpBurst,null);
 }
});
check('successful non-DOT hurt cancels ascent gravity before anchor knockback, while heat does not',()=>{
 const f=fixture();launch(f);const e={scene:f.scene,clock:0,energy:{canAttack:true},damage:{take(){return 200;},invulnerableUntil:0},learning:{receivedHit(){}},log(){},sound(){},hp:1000};
 FullPortEncounter.prototype.hurt.call(e,'主机舱高温',{dot:true});assert(f.movement.jumpBurst);
 FullPortEncounter.prototype.hurt.call(e,'锚链横扫',{});assert.equal(f.movement.jumpBurst,null);close(f.body.gravity.y,0);f.body.velocity.y=-420;f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;close(f.body.velocity.y,-405);
});
check('barrier proof uses unchanged jump height during active burst and permits a real single-jump crossing',()=>{
 const f=fixture();f.scene.layout={stairs:[],lifts:[]};f.scene.arena={allRects:[[0,1000,3000,80]]};const before=barrierPlacement(f.scene,{x:1400,y:1000});assert(before);launch(f);const during=barrierPlacement(f.scene,{x:1400,y:1000});assert.deepEqual(during,before);
});
check('world pause leaves the profile frozen and shutdown releases gravity and the step subscription',()=>{
 const f=fixture();launch(f);const before=f.body.gravity.y;assert(f.movement.jumpBurst);close(f.body.gravity.y,before);assert.equal(f.world.listenerCount('worldstep'),1);delete f.scene.physics.world;f.scene.events.emit('shutdown');close(f.body.gravity.y,0);assert.equal(f.world.listenerCount('worldstep'),0);
});
check('barrier refuses an obstacle met only by the reverse approach of the faster asymmetric arc',()=>{
 const f=fixture();f.scene.layout={stairs:[],lifts:[]};f.scene.arena={allRects:[[0,1000,3000,80],[1558,792,8,12]]};assert.equal(barrierPlacement(f.scene,{x:1400,y:1000}),null);
});
console.log(`PASS jump burst: ${groups} rule groups`);
