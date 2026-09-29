import assert from 'node:assert/strict';
import FullPortArsenal,{PHANTOM_COUNT,PHANTOM_INTERVAL,MISSILE_TUNING,MISSILE_FAN_DEGREES,missileLaunchPose,steerMissile,segmentRectFraction} from '../src/Systems/full-port/FullPortArsenal.js';

assert.equal(PHANTOM_COUNT,6);assert.equal(PHANTOM_INTERVAL,700);
assert.ok(Math.abs(steerMissile(0,Math.PI,.1)-Math.PI/10)<1e-9,'turn cap is 180 degrees/sec');
assert.ok(steerMissile(Math.PI-.01,-Math.PI+.01,.1)>Math.PI,'takes short turn across angle wrap');
assert.equal(segmentRectFraction(0,0,100,0,[50,-1,.1,2]),.5,'cannot tunnel through a subpixel wall');
assert.equal(segmentRectFraction(0,0,100,0,[50,1,1,1]),null);
assert.equal(segmentRectFraction(0,0,0,0,[-1,-1,2,2]),0);
const display=(key)=>new Proxy({active:true,texture:{key},destroy(){this.active=false;}},{get:(o,k,receiver)=>k in o?o[k]:(...args)=>{if(k==='setPosition'){o.x=args[0];o.y=args[1];}return receiver;}});
const events=[],damage=[],parries=[];
const player={center:{x:1000,y:0},left:983,right:1017,top:-35,bottom:35};
const s={player:{body:player,flipX:false},playerController:{blinkAbility:{isBlinking:false}},boss:{body:{height:325,center:{x:0,y:18},setVelocity(){}},play(){},setFlipX(){}},arena:{solidRects:[],allRects:[]},bossTraversal:{fx:display(),planner:{clearAt:()=>true}},add:{sprite:(x,y,key)=>display(key)},facilities:{damageTerrain(){events.push('terrain');}}};
const e={clock:0,parryStart:10000,parryUntil:10001,canBossAttack:()=>true,log:(kind)=>events.push(kind),say(){},sound(){},hurt:(source,opts)=>damage.push({source,...opts}),parrySuccess:opts=>parries.push(opts)};
const arsenal=Object.assign(Object.create(FullPortArsenal.prototype),{s,e,ready:{missiles:6500,slaughter:24000},objects:[],castSerial:0,fx:display(),cannon:display(),owner:{clearLine:()=>true}});
arsenal.sprite=(...args)=>display(args[0]);arsenal.finish=()=>{events.push('finish');};
assert.equal(arsenal.start('current'),false,'retired pathbreaker cannot be started');
assert.equal(arsenal.start('slaughter'),true);assert.equal(arsenal.action.strikeCount,6);
const right=arsenal.prepareStrike({slashDir:1},0),left=arsenal.prepareStrike({slashDir:-1},1);
assert.equal(right.sy,player.bottom-325/2,'clearance uses the enlarged body');
assert.equal(right.feet,player.bottom,'padded phantom sprite stays planted on the player floor');
assert.equal(right.hitY,player.bottom-45,'enlarged phantom strike still crosses player body');
assert.equal(right.ex-right.sx,162,'60 percent of prior sampled 270-unit lunge');
assert.equal(left.sx-left.ex,162);assert.equal(right.mech.texture.key,'purple_melee_original');assert.equal(left.mech.texture.key,'green_melee_original');
e.clock=10060;arsenal.contact('Slaughter');assert.equal(parries.length,0);
e.parryUntil=10100;const sameAction=arsenal.action;arsenal.contact('Slaughter');assert.deepEqual(parries,[{phantom:true}]);assert.equal(arsenal.action,sameAction,'parry leaves combo alive');
e.parryUntil=0;arsenal.contact('Slaughter');assert.equal(damage.at(-1).amount,90);assert.equal(damage.at(-1).cap,540);
function missile(x,angle=0){return {x,y:0,angle,index:1,locked:false,travel:0,sprite:display()};}
function salvo(m){return {kind:'missiles',angle:0,viewStopped:true,missiles:[m],castId:'test',fired:1};}
player.center.x=1000;player.left=983;player.right=1017;
let m=missile(100),a=salvo(m);arsenal.action=a;arsenal.updateMissiles(a,2000,.05);assert.ok(m.x>100,'released missiles continue after view exit');assert.equal(a.fired,1,'view exit cannot spawn extra missiles');
player.center.x=200;player.left=183;player.right=217;m=missile(100);a=salvo(m);arsenal.action=a;arsenal.updateMissiles(a,2000,.01);assert.equal(m.locked,true);const lockedAngle=m.angle;player.center.y=500;arsenal.updateMissiles(a,2000,.01);assert.equal(m.angle,lockedAngle,'trajectory stays locked after target moves');
player.center.y=0;s.arena.solidRects=[[140,-30,.1,60]];m=missile(100);a=salvo(m);arsenal.action=a;const before=damage.length;arsenal.updateMissiles(a,2000,.2);assert.equal(m.done,true);assert.equal(damage.length,before,'terrain blocks before player collision');assert.ok(events.includes('missile-blocked'));
s.arena.solidRects=[];m=missile(170);a=salvo(m);arsenal.action=a;arsenal.updateMissiles(a,2000,.05);assert.equal(damage.at(-1).amount,60);assert.equal(damage.at(-1).cap,480);
console.log('PASS FullPortArsenal: turn limit, angle wrap, continuous collision, retired skill, 6-slash geometry, per-slash parry, cast damage, lock, terrain blocking, offscreen released missiles');

// Replay the production timeline at frame cadence: exactly six attacks, 700 ms apart.
globalThis.Phaser={Math:{Linear:(a,b,t)=>a+(b-a)*t},Geom:{Line:class{},Rectangle:class{},Intersects:{LineToRectangle:()=>false}}};
arsenal.action={kind:'slaughter',strikeCount:6,slashDir:1,strikes:[]};s.boss.body.top=0;
let simulatedAge=0;const strikeTimes=[];e.log=(kind)=>{if(kind==='slash-strike')strikeTimes.push(simulatedAge);};
for(simulatedAge=0;simulatedAge<=5100;simulatedAge+=10)arsenal.updateSlaughter(arsenal.action,simulatedAge);
assert.equal(strikeTimes.length,6);assert.deepEqual(strikeTimes.slice(1).map((t,i)=>t-strikeTimes[i]),[700,700,700,700,700]);
let cleared=null;e.damage={clearCast:id=>cleared=id};arsenal.action.castId='cleanup';arsenal.cancel('test');assert.equal(cleared,'cleanup');assert.equal(arsenal.action,null);
console.log('PASS FullPortArsenal: production 6-slash frame replay/700 ms interval and cancelled-cast cleanup');

// Production launch cadence, both facing directions, burst before guidance.
for(const dir of [1,-1]){
 player.center.x=dir*1500;player.center.y=0;player.left=player.center.x-17;player.right=player.center.x+17;
 e.clock=0;arsenal.start('missiles');const a=arsenal.action;
 arsenal.updateMissiles(a,MISSILE_TUNING.warningMs-1,.01);assert.equal(a.fired,0,'no missile before full visible warning');
 arsenal.updateMissiles(a,MISSILE_TUNING.warningMs+15*MISSILE_TUNING.interval,.01);
 assert.equal(a.fired,16);assert.equal(new Set(a.missiles.map(m=>m.angle.toFixed(3))).size,8,'eight alternating initial directions');
 for(const m of a.missiles){assert(Math.cos(m.angle)*dir>0,'all launch into forward half-plane');assert(!m.locked,'outward burst cannot prematurely lock');}
 assert(Math.max(...a.missiles.map(m=>m.angle))-Math.min(...a.missiles.map(m=>m.angle))>2,'fan spans 130 degrees');
 const m=a.missiles[0],initial=m.angle;
 arsenal.updateMissiles(a,2800,.1);assert.equal(m.angle,initial,'boost retains distinct launch direction');
 arsenal.updateMissiles(a,2900,.1);assert.notEqual(m.angle,initial,'guidance bends the real projectile after boost');
}
player.center.x=200;player.center.y=0;player.left=183;player.right=217;
m=missile(100,-1);m.boostRemaining=0;a=salvo(m);arsenal.action=a;arsenal.updateMissiles(a,3000,.01);
assert(!m.locked,'nearby outward-facing missile must turn before final lock');assert(m.angle>-1,'near missile still guides toward player');
console.log('PASS missile fan: warning gate, 16 rounds, 8 directions, mirrored front fan, boost then real guidance, no premature close lock');

for(const dir of [-1,1])for(const angle of [-Math.PI/2,Math.PI/2])for(let i=0;i<16;i++){
 const pose=missileLaunchPose(s.boss.body,{dir,angle},i);
 assert(Math.cos(pose.angle)*dir>0,'vertical target cannot turn launch fan behind Boss');
}
console.log('PASS front fan stays forward for targets above/below Boss');
