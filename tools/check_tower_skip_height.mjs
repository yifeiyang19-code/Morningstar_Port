import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import TowerChargeState,{TOWER_TUNING as T} from '../src/Systems/full-port/TowerChargeState.js';
import FullPortTowerCharge from '../src/Systems/full-port/FullPortTowerCharge.js';
import PlayerMovement from '../src/PlayerAbilities/PlayerMovement.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';
import {jumpProfile} from '../src/PlayerAbilities/JumpProfile.js';

// Isolated Arcade-step and charge fixtures; no map layout, browser or traversal proof.
let groups=0;
const close=(actual,expected,epsilon=1e-7)=>assert(Math.abs(actual-expected)<epsilon,`${actual} != ${expected}`);
const check=(name,run)=>{try{run();groups++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
function fixture(count=1){
 const world=Object.assign(new EventEmitter(),{gravity:{y:900},fps:60});
 const body={gravity:{y:0},velocity:{x:0,y:0},blocked:{down:true,up:false},touching:{down:true,up:false},allowGravity:true,enable:true,width:34,height:70,bottom:0,center:{x:100,y:-35}};
 const player={active:true,body,setVelocityX(v){body.velocity.x=v;},setVelocityY(v){body.velocity.y=v;},setFlipX(){}};
 const scene={sys:{settings:{key:'FullPortScene'}},physics:{world},events:new EventEmitter(),player,keyA:{isDown:false},keyD:{isDown:false},inputState:{jumpPressed:false},jumpCount:0,maxJumps:2,time:{now:16000}};
 const movement=new PlayerMovement(scene,player,config,()=>{});movement.playMovement=()=>{};
 scene.playerController={movement,directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}};
 const tower=Object.create(FullPortTowerCharge.prototype);
 tower.s=scene;tower.e={clock:16000,log(){}};tower.platforms=Array.from({length:count},(_,i)=>({key:`P${i+1}`,x:i*1000,y:0,width:600,obj:{towerPlatformKey:`P${i+1}`}}));
 tower.model=new TowerChargeState(tower.platforms.map(p=>p.key));tower.model.advance(16000);
 tower.jumpBoost=null;tower.dropUntil=0;tower.dropPlatformId=null;scene.towerCharge=tower;
 const events=[];scene.events.on('tower-platform-boost',data=>events.push(data));
 return {scene,world,body,movement,tower,events};
}
function pressSpace(f){
 f.scene.inputState.jumpPressed=true;f.movement.update(f.tower.e.clock,1000/60);f.scene.inputState.jumpPressed=false;
 f.body.blocked.down=f.body.touching.down=false;
 return f.body.velocity.y;
}
function climbToApex(f){
 const start=f.body.bottom;let highest=0,steps=0;
 while(f.body.velocity.y<0){
  f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;
  const dy=f.body.velocity.y/60;f.body.bottom+=dy;f.body.center.y+=dy;
  highest=Math.max(highest,start-f.body.bottom);f.world.emit('worldstep',1/60);assert(++steps<300);
 }
 return {height:highest,steps};
}
check('central boost is 2.40 height with consistent square-root speed',()=>{
 close(T.jumpHeightMultiplier,2.40);close(T.jumpVelocityMultiplier,Math.sqrt(2.40));
 close(jumpProfile(config.jumpPower*T.jumpVelocityMultiplier,900,1.5).height,607.776715196487);
});
check('ordinary first jump keeps its independent height and explosive launch',()=>{
 const f=fixture();f.body.center.x=1000;close(pressSpace(f),-1025.625);close(f.body.gravity.y,1125);
 close(climbToApex(f).height,251.25);close(f.body.gravity.y,0);assert.equal(f.movement.jumpBurst,null);
 close(config.jumpPower,-680);close(config.jumpBurstMultiplier,1.5);
});
check('ordinary airborne second jump keeps its independent height and launch',()=>{
 const f=fixture();f.body.center.x=1000;f.body.blocked.down=f.body.touching.down=false;f.scene.jumpCount=1;
 close(pressSpace(f),-965.625);close(climbToApex(f).height,222.25);close(f.body.gravity.y,0);
 close(config.doubleJumpPower,-640);assert.equal(f.scene.jumpCount,2);
});
check('actual movement entry consumes one token and boosted first plus ordinary second clears 800',()=>{
 const f=fixture(),start=f.body.bottom;close(pressSpace(f),-1585.8772372128092);
 assert.equal(f.tower.model.progress,1);assert.equal(f.tower.jumpBoost,null);assert.equal(f.events.length,1);
 close(f.events[0].jumpVelocity,f.body.velocity.y);close(climbToApex(f).height,607.776715196487);
 close(pressSpace(f),-965.625);const secondStart=f.body.bottom,second=climbToApex(f);
 close(second.height,222.25);const combined=start-secondStart+second.height;
 assert(combined>=829&&combined<831,`Arcade-step combined height ${combined}`);
 assert(combined>=800+25,'At least 25 world units of clearance beyond two 400-unit gaps');
 assert.equal(f.events.length,1);assert.equal(f.tower.model.progress,1);assert.equal(f.scene.jumpCount,2);
 close(f.body.gravity.y,0);close(f.world.gravity.y,900);
});
check('ordinary double jump remains adequate for one gap but cannot skip two',()=>{
 const f=fixture();f.body.center.x=1000;const start=f.body.bottom;pressSpace(f);climbToApex(f);
 pressSpace(f);const secondStart=f.body.bottom,second=climbToApex(f),combined=start-secondStart+second.height;
 assert(combined>470&&combined<474);assert(combined>400&&combined<800);
 assert.equal(f.tower.model.progress,0);assert.equal(f.events.length,0);
});
check('pickup decays in 800 world ms, keeps one carried token, and never awards duplicate cells',()=>{
 const f=fixture(),p=f.tower.platforms[0];assert(f.tower.collect(p));assert(!f.tower.collect(p));
 f.tower.model.advance(799);assert.equal(f.tower.model.platforms.get(p.key).state,'decaying');
 f.tower.model.advance(1);assert.equal(f.tower.model.platforms.get(p.key).state,'uncharged');assert.equal(f.tower.model.platforms.get(p.key).charge,0);
 assert(f.tower.jumpBoost);f.body.center.x=1000;close(f.tower.jumpPower(-680),-680*Math.sqrt(2.40));
 assert.equal(f.tower.jumpBoost,null);close(f.tower.jumpPower(-680),-680);assert.equal(f.tower.model.progress,1);
});
check('unclaimed charge holds three seconds and then expires without granting a cell',()=>{
 const f=fixture();f.tower.model.advance(2999);assert.equal(f.tower.model.platforms.get('P1').state,'charged');
 const snapshot=()=>JSON.stringify({clock:f.tower.model.clock,progress:f.tower.model.progress,platforms:[...f.tower.model.platforms.values()]});
 const before=snapshot();f.tower.model.advance(0);assert.equal(snapshot(),before);
 f.tower.model.advance(1);assert.equal(f.tower.model.platforms.get('P1').state,'decaying');
 f.tower.model.advance(800);assert.equal(f.tower.model.platforms.get('P1').state,'uncharged');assert.equal(f.tower.model.progress,0);
});
check('six-cell EMP resets charge and speed after 500 ms without consuming a carried jump',()=>{
 const f=fixture(6);assert(f.tower.collect(f.tower.platforms[0]));assert(f.tower.model.touch('P2'));
 f.tower.model.advance(12000);assert(f.tower.model.touch('P3'));assert(f.tower.model.touch('P4'));
 f.tower.model.advance(12000);assert(f.tower.model.touch('P5'));assert(f.tower.model.touch('P6'));
 assert.equal(f.tower.model.progress,6);close(f.tower.model.speed,220);f.tower.model.advance(499);assert.equal(f.tower.model.progress,6);
 f.tower.model.advance(1);assert.equal(f.tower.model.progress,0);close(f.tower.model.speed,60);
 assert([...f.tower.model.platforms.values()].every(p=>p.state==='uncharged'&&p.charge===0&&!p.contributed));
 assert(f.tower.jumpBoost);close(f.tower.model.cooldownUntil-f.tower.model.clock,60000);
 f.body.center.x=10000;close(f.tower.jumpPower(-680),-680*Math.sqrt(2.40));assert.equal(f.tower.jumpBoost,null);close(f.tower.jumpPower(-680),-680);
});
check('falling acceleration and speed cap stay unchanged after boosted ascent',()=>{
 const f=fixture();pressSpace(f);climbToApex(f);const velocity=f.body.velocity.y;
 f.body.velocity.y+=(f.world.gravity.y+f.body.gravity.y)/60;close(f.body.velocity.y-velocity,15);
 f.body.velocity.y=1000;f.movement.update(20000,1000/60);close(f.body.velocity.y,820);close(f.body.gravity.y,0);
});
console.log(`PASS tower skip height: ${groups} rule groups (isolated fixtures; not live fifteen-platform traversal or natural EMP acceptance)`);
