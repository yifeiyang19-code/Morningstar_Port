import assert from 'node:assert/strict';
import FullPortTowerCharge,{initialTowerDirection,towerPlatformColor} from '../src/Systems/full-port/FullPortTowerCharge.js';
import TowerChargeState,{TOWER_TUNING as T} from '../src/Systems/full-port/TowerChargeState.js';
import PlayerMovement from '../src/PlayerAbilities/PlayerMovement.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
let groups=0;
const check=(name,run)=>{try{run();groups++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function fixture(){
 const q=Object.create(FullPortTowerCharge.prototype),events=[],p={key:'P1',x:0,y:0,width:600,obj:{towerPlatformKey:'P1'}};
 const body={center:{x:100},bottom:0,velocity:{x:0,y:0},blocked:{down:true},touching:{down:true},enable:true};
 q.s={player:{active:true,body,setVelocityX(x){body.velocity.x=x;},setVelocityY(y){body.velocity.y=y;}},playerController:{directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}},events:{emit(name,data){events.push({name,data});}},time:{now:16000}};
 q.e={clock:16000,log(){}};q.platforms=[p];q.model=new TowerChargeState(['P1']);q.model.advance(16000);q.jumpBoost=null;q.dropUntil=0;q.dropPlatformId=null;
 return {q,p,body,events};
}
check('landing-frame jump picks up and spends the full charge before launching',()=>{
 const {q,p,events}=fixture();close(q.jumpPower(-680),-680*Math.sqrt(2.40));assert.equal(q.model.progress,1);assert.equal(q.model.platforms.get(p.key).state,'decaying');assert.equal(q.jumpBoost,null);
 assert.deepEqual(events.map(e=>e.name),['tower-jump-ready','tower-platform-boost']);close(q.jumpPower(-680),-680);assert.equal(q.model.progress,1);
});
check('stored pickup survives leaving and platform expiry, then boosts exactly one successful jump',()=>{
 const {q,p,body}=fixture();assert(q.collect(p));assert(!q.collect(p));q.model.advance(800);body.center.x=1000;assert.equal(q.standingPlatform(),null);assert(q.jumpBoost);
 assert.equal(q.jumpPower(NaN),NaN);assert(q.jumpBoost);close(q.jumpPower(-680),-680*Math.sqrt(2.40));assert.equal(q.jumpBoost,null);close(q.jumpPower(-640),-640);
});
check('real recharge awards another cell but cannot stack two pending jumps',()=>{
 const {q,p}=fixture();q.collect(p);q.model.advance(12000);assert(q.collect(p));assert.equal(q.model.progress,2);assert.equal(q.jumpBoost.chargeSerial,2);close(q.jumpPower(-680),-680*Math.sqrt(2.40));close(q.jumpPower(-680),-680);
});
function movement(q,{ground=true,locked=false,jumps=0}={}){
 const s=q.s,b=s.player.body;s.keyA={isDown:false};s.keyD={isDown:false};s.inputState={jumpPressed:true};s.jumpCount=jumps;s.maxJumps=2;s.towerCharge=q;
 b.blocked.down=b.touching.down=ground;
 const state={isActionLocked:()=>locked,bufferAction(){},consumeBufferedAction:()=>false};
 const m=new PlayerMovement(s,s.player,{jumpPower:-680,doubleJumpPower:-640,maxFallSpeed:2000},()=>{},state);m.playMovement=()=>{};return m;
}
check('action lock retains pickup; actual ground or double jump consumes it and legacy scenes keep original powers',()=>{
 const f=fixture();f.q.collect(f.p);const locked=movement(f.q,{locked:true});locked.update(16000,16);assert(f.q.jumpBoost);assert.equal(f.body.velocity.y,0);
 movement(f.q,{ground:false,jumps:1}).update(16000,16);close(f.body.velocity.y,-640*Math.sqrt(2.40));assert.equal(f.q.jumpBoost,null);assert.equal(f.q.s.jumpCount,2);
 const legacy=fixture();legacy.q.s.towerCharge=undefined;const m=movement(legacy.q);legacy.q.s.towerCharge=undefined;m.update(16000,16);close(legacy.body.velocity.y,-680);
});
check('initial directions split the authored platforms and avoid almost-immediate endpoint reversal',()=>{
 const platforms=buildFullPort().eastFloatingPlatforms,dirs=platforms.map(initialTowerDirection);assert.deepEqual(dirs.slice(0,5),[-1,-1,1,-1,1]);assert.equal(platforms.length,15);
 platforms.forEach((p,i)=>assert((dirs[i]>0?p.maxCenterX-p.centerX:p.centerX-p.minCenterX)>=(p.maxCenterX-p.minCenterX)*T.initialDirectionClearanceFraction));
 assert.equal(towerPlatformColor('decaying',1),towerPlatformColor('charged',1));assert.equal(towerPlatformColor('decaying',0),towerPlatformColor('uncharged',0));assert.notEqual(towerPlatformColor('decaying',.5),towerPlatformColor('charged',1));
});
check('shutdown clears stored jump without touching destroyed bodies',()=>{
 const {q,p}=fixture();q.collect(p);let releases=0;q.globalEMP={destroy(){releases++;}};q.platforms=[{sprite:{destroy(){}}}];delete q.s.player.body;q.destroy();assert.equal(q.jumpBoost,null);q.destroy();assert.equal(releases,1);
});
console.log(`PASS tower adapter: ${groups} rule groups`);
