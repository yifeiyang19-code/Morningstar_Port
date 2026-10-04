import assert from 'node:assert/strict';
import FullPortArsenal,{PHANTOM_COUNT,PHANTOM_INTERVAL,PHANTOM_TUNING,phantomLane,phantomTerrainPasses,steerMissile,segmentRectFraction,MISSILE_TUNING,missileFireAt,missileLaunchAngle,missileSpeed,missileFanScale} from '../src/Systems/full-port/FullPortArsenal.js';
import {EventEmitter} from 'node:events';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import {PHANTOM_WARNING_TEXTURE} from '../src/Systems/vfx/PhantomWarningLine.js';

assert.equal(PHANTOM_COUNT,6);assert.equal(PHANTOM_INTERVAL,700);
assert.ok(Math.abs(steerMissile(0,Math.PI,.1)-Math.PI/20)<1e-9,'turn cap is 90 degrees/sec');
assert.ok(steerMissile(Math.PI-.01,-Math.PI+.01,.1)>Math.PI,'takes short turn across angle wrap');
assert.equal(segmentRectFraction(0,0,100,0,[50,-1,.1,2]),.5,'cannot tunnel through a subpixel wall');
assert.equal(segmentRectFraction(0,0,100,0,[50,1,1,1]),null);
assert.equal(segmentRectFraction(0,0,0,0,[-1,-1,2,2]),0);
const display=(key)=>new Proxy({active:true,texture:{key},destroy(){this.active=false;}},{get:(o,k,receiver)=>k in o?o[k]:(...args)=>{if(k==='setPosition'){o.x=args[0];o.y=args[1];}else if(k==='setScale'){o.scaleX=o.scaleY=args[0];}else if(k==='setCrop'){o.crop=args;}else if(k==='setFrame'){o.frame=args[0];}else if(k==='setAlpha'){o.alpha=args[0];}else if(k==='setDepth'){o.depth=args[0];}return receiver;}});
const events=[],damage=[],parries=[];
const player={center:{x:10000,y:0},x:9983,y:-35,width:34,height:70,left:9983,right:10017,top:-35,bottom:35};
const s={cameras:{main:{width:1920,height:1080,zoom:.48}},player:{body:player,flipX:false},playerController:{blinkAbility:{isBlinking:false}},boss:{body:{width:216.6667,height:325,center:{x:0,y:18},setVelocity(){}},play(){},setFlipX(){}},arena:{solidRects:[],allRects:[]},bossTraversal:{fx:display(),planner:{clearAt:()=>true}},add:{sprite:(x,y,key)=>display(key).setPosition(x,y)},facilities:{damageTerrain(){events.push('terrain');}}};
const e={clock:0,parryStart:10000,parryUntil:10001,canBossAttack:()=>true,log:(kind)=>events.push(kind),say(){},sound(){},hurt:(source,opts)=>damage.push({source,...opts}),parrySuccess:opts=>parries.push(opts)};
const arsenal=Object.assign(Object.create(FullPortArsenal.prototype),{s,e,ready:{missiles:6500,slaughter:24000},objects:[],castSerial:0,fx:display(),cannon:display(),owner:{clearLine:()=>true}});
arsenal.sprite=(...args)=>display(args[0]);arsenal.finish=()=>{events.push('finish');};
assert.equal(arsenal.start('current'),false,'retired pathbreaker cannot be started');
assert.equal(arsenal.start('slaughter'),true);assert.equal(arsenal.action.strikeCount,6);
const right=arsenal.prepareStrike({slashDir:1},0),left=arsenal.prepareStrike({slashDir:-1},1);
assert.equal(right.sy,player.bottom-325/2,'clearance uses the enlarged body');
assert.equal(right.feet,player.bottom,'padded phantom sprite stays planted on the player floor');
assert.equal(right.hitY,player.bottom-45,'enlarged phantom strike still crosses player body');
assert(right.sx<player.center.x-1500&&right.ex>player.center.x+1500,'screen edges replace the 102-unit rear spawn');
assert.equal(left.sx,right.ex);assert.equal(left.ex,right.sx);assert.equal(right.mech.texture.key,'purple_melee_original');assert.equal(left.mech.texture.key,'green_melee_original');
assert.equal(PHANTOM_TUNING.warning,1600);assert.equal(PHANTOM_TUNING.speed,2100);
for(const strike of [right,left]){
 const tiles=strike.warningLine.objects;assert(tiles.length>60);assert(tiles.every(o=>o.texture.key===PHANTOM_WARNING_TEXTURE&&o.scaleX===25/12&&o.depth===710));
 assert.equal(tiles[0].x,Math.min(strike.sx,strike.ex));assert(tiles.every(o=>o.y===strike.hitY));
 const end=tiles.at(-1);assert(Math.abs(end.x+end.crop[2]*25/12-Math.max(strike.sx,strike.ex))<1e-8,'warning covers exact locked lane, including last cropped tile');
 strike.warningLine.update(1050,1600);assert(tiles.every(o=>o.frame===2&&o.alpha>.8));
}
for(const zoom of [.4,.48,.62]){s.cameras.main.zoom=zoom;const lane=phantomLane(s,1);assert(lane.sx>=lane.view.x);assert(lane.ex<=lane.view.x+lane.view.width);assert.equal(lane.sx+lane.ex,player.center.x*2);}
s.cameras.main.zoom=.48;for(const x of [100,32700])for(const dir of [-1,1]){player.center.x=x;const lane=phantomLane(s,dir);assert(dir*(x-lane.sx)>0&&dir*(lane.ex-x)>0,'screen edges remain behind/ahead even at the world boundary');}player.center.x=10000;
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
// 2026-10-03 firing presentation: 4x4 bursts, upward fan, unguided boost, launch acceleration.
assert.deepEqual([0,1,3,4,15].map(missileFireAt),[1100,1150,1250,1450,2300],'four bursts of four: 50ms inside a burst, 200ms between bursts');
assert.ok(missileLaunchAngle(0,3,1200)<missileLaunchAngle(0,0,1200)&&missileLaunchAngle(0,0,1200)<0,'right-facing salvo fans upward');
assert.ok(missileLaunchAngle(Math.PI,3,1200)>Math.PI,'left-facing salvo also fans upward');
assert.ok(Math.abs(missileLaunchAngle(0,15,1250))<=48*Math.PI/180+1e-9,'fan stays under 48 degrees');
assert.equal(missileFanScale(300),0);assert.equal(missileFanScale(804),1);assert.ok(missileFanScale(500)>0&&missileFanScale(500)<1,'fan opens with range');
assert.deepEqual([0,1,2].map(i=>missileLaunchAngle(0,i,300)),[-.035,0,.035],'point blank keeps the original +-2 degree spread');
assert.ok(Math.abs(steerMissile(0,Math.PI,.1,MISSILE_TUNING.convergeRate)-Math.PI/5)<1e-9,'ignition turn is 360 degrees/sec');
assert.equal(missileSpeed(0),MISSILE_TUNING.launchSpeed);assert.equal(missileSpeed(MISSILE_TUNING.accel),MISSILE_TUNING.speed);assert.equal(missileSpeed(9999),920);
player.center.x=200;player.left=183;player.right=217;player.center.y=0;s.arena.solidRects=[];e.clock=20000;
m={...missile(100,-.5),at:20000};a=salvo(m);arsenal.action=a;arsenal.updateMissiles(a,2000,.01);
assert.equal(m.locked,false,'boosting missile cannot lock');assert.equal(m.angle,-.5,'boosting missile is unguided');assert.ok(Math.abs(m.travel-missileSpeed(0)*.01)<1,'launch starts slow');
e.clock=20000+MISSILE_TUNING.boost;arsenal.updateMissiles(a,2000,.01);assert.equal(m.locked,false,'ignition turn cannot lock');assert.ok(m.angle>-.5&&m.angle<=-.5+MISSILE_TUNING.convergeRate*.01+1e-9,'ignition turns toward the target at its own cap');
e.clock=20000+MISSILE_TUNING.boost+MISSILE_TUNING.converge;arsenal.updateMissiles(a,2000,.01);assert.equal(m.locked,true,'near lock starts after ignition');
e.clock=10060;player.center.x=10000;player.left=9983;player.right=10017;
console.log('PASS FullPortArsenal: turn limit, angle wrap, continuous collision, retired skill, 6-slash geometry, per-slash parry, cast damage, lock, terrain blocking, offscreen released missiles');

// Replay the production timeline at frame cadence: exactly six attacks, 700 ms apart.
globalThis.Phaser={Math:{Linear:(a,b,t)=>a+(b-a)*t},Geom:{Line:class{},Rectangle:class{},Intersects:{LineToRectangle:()=>false}}};
arsenal.action={kind:'slaughter',strikeCount:6,slashDir:1,strikes:[]};s.boss.body.top=0;
player.center={x:10000,y:0};Object.assign(player,{x:9983,left:9983,right:10017,y:-35,bottom:35});
let simulatedAge=0;const strikeTimes=[];e.log=(kind)=>{if(kind==='slash-strike')strikeTimes.push(simulatedAge);};
const warningDamage=damage.length;arsenal.updateSlaughter(arsenal.action,0);const locked={sx:arsenal.action.strikes[0].sx,ex:arsenal.action.strikes[0].ex,feet:arsenal.action.strikes[0].feet};
const firstLine=arsenal.action.strikes[0].warningLine.objects;assert(firstLine.every(o=>o.active));
s.player.flipX=true;arsenal.updateSlaughter(arsenal.action,1590);assert.equal(damage.length,warningDamage,'warning cannot deal damage');assert.equal(arsenal.action.strikes[0].released,undefined);
assert.deepEqual({sx:arsenal.action.strikes[0].sx,ex:arsenal.action.strikes[0].ex,feet:arsenal.action.strikes[0].feet},locked,'warning route remains fixed after turn');
for(simulatedAge=1600;simulatedAge<=8500;simulatedAge+=10)arsenal.updateSlaughter(arsenal.action,simulatedAge);
assert.equal(strikeTimes.length,6);assert.deepEqual(strikeTimes.slice(1).map((t,i)=>t-strikeTimes[i]),[700,700,700,700,700]);
assert.equal(strikeTimes[0],1600);assert(arsenal.action.strikes.every(s=>s.hit&&s.done),'all six swept flights hit and finish at the opposite edge');
assert(firstLine.every(o=>!o.active),'release removes its own warning line');
assert(damage.slice(warningDamage).every(d=>d.amount===90&&d.cap===540));
arsenal.action={kind:'slaughter',strikeCount:1,slashDir:-1,strikes:[]};arsenal.updateSlaughter(arsenal.action,0);arsenal.updateSlaughter(arsenal.action,1600);const flight=arsenal.action.strikes[0],start=flight.previous;arsenal.updateSlaughter(arsenal.action,1610);assert(Math.abs(start-flight.previous-21)<1e-8,'speed is 2100/s in both directions');
const beforeObstacle=flight.previous;s.bossTraversal.planner.clearAt=()=>false;arsenal.updateSlaughter(arsenal.action,1640);assert(Math.abs(beforeObstacle-flight.previous-63)<1e-8&&flight.endedAt===undefined,'phantoms ignore even fully blocked terrain');
const throughTerrain=arsenal.prepareStrike({slashDir:1},5);assert.equal(throughTerrain.ex,right.ex,'occupied origins and intervening walls do not shorten the lane');
arsenal.updateSlaughter(arsenal.action,4000);assert.equal(flight.previous,flight.ex,'flight must reach its far endpoint');s.bossTraversal.planner.clearAt=()=>true;
arsenal.action={kind:'slaughter',strikeCount:6,slashDir:1,strikes:[]};arsenal.updateSlaughter(arsenal.action,0);arsenal.updateSlaughter(arsenal.action,1600);arsenal.stopForView();assert(arsenal.action.strikes[0].released);assert(arsenal.action.strikes.slice(1).every(s=>s.done));const released=arsenal.action.strikes.length;arsenal.updateSlaughter(arsenal.action,2300);assert.equal(arsenal.action.strikes.length,released,'view loss cannot prepare more slashes');assert(arsenal.action.strikes[0].previous>arsenal.action.strikes[0].sx,'released phantom continues after view loss');
assert(arsenal.action.strikes.every(s=>s.warningLine.objects.every(o=>!o.active)),'view loss clears retired warnings');
arsenal.action={kind:'slaughter',strikeCount:6,slashDir:1,strikes:[]};arsenal.updateSlaughter(arsenal.action,0);arsenal.updateSlaughter(arsenal.action,1600);const interrupted=arsenal.action;arsenal.cancel('environment hit');assert.equal(arsenal.action,interrupted,'caster interruption cannot clear a released phantom');arsenal.updateSlaughter(interrupted,3500);assert.equal(interrupted.strikes[0].previous,interrupted.strikes[0].ex,'interrupted phantom reaches the locked far edge');assert.equal(interrupted.strikes.filter(s=>s.released).length,1,'caster interruption retires all unreleased slashes');
let cleared=null;e.damage={clearCast:id=>cleared=id};arsenal.action.castId='cleanup';arsenal.cancel('test');assert.equal(cleared,'cleanup');assert.equal(arsenal.action,null);
let played=null;s.boss.play=key=>played=key;e.clock=5000;e.stunUntil=6000;e.nextAttack=6400;arsenal.action={kind:'slaughter',castId:'finish-stunned'};FullPortArsenal.prototype.finish.call(arsenal);assert.equal(arsenal.action,null);assert.equal(cleared,'finish-stunned');assert.equal(played,null,'phantom completion cannot replace caster hurt animation');assert.equal(e.nextAttack,6400,'phantom completion cannot shorten the caster recovery');
console.log('PASS FullPortArsenal: screen-edge mirrored lanes/zoom/world edges, 1600ms zero-damage warnings, locked direction, 2100/s swept flights through terrain to far endpoint, 6 slashes/700ms/540 cap, view loss and cleanup');

const wall=[50,-1,.1,2],wall2=[80,-1,4,2],seen=new Set();
assert.deepEqual(phantomTerrainPasses(0,100,0,[wall2,wall],seen).map(p=>p.x),[50,80],'crossings report chronological exact entries even for thin walls');
assert.equal(phantomTerrainPasses(50,100,0,[wall,wall2],seen).length,0,'each slash reports a terrain object once');
assert.deepEqual(phantomTerrainPasses(100,0,0,[wall,wall2]).map(p=>p.x),[84,50.1],'mirrored crossings retain actual entry positions');
assert.equal(phantomTerrainPasses(0,100,3,[wall]).length,0,'off-lane terrain does not emit a pass');
const observed=[];s.events=new EventEmitter();
for(const name of ['phantom-release','phantom-pass-terrain','phantom-hit','phantom-parried'])s.events.on(name,data=>observed.push({name,...data}));
e.log=()=>{};e.clock=0;e.parryStart=-Infinity;e.parryUntil=-1;
const budget=new FullPortDamage();e.hurt=(source,options)=>budget.take(options,e.clock);
player.center={x:10000,y:0};Object.assign(player,{x:9983,left:9983,right:10017,y:-35,bottom:35});
s.arena.solidRects=[[9700,-30,50,60],[9900,100,40,50]];
arsenal.action={kind:'slaughter',castId:'phantom-events',strikeCount:6,slashDir:1,strikes:[]};
for(let age=0;age<=8500;age+=10){e.clock=age;arsenal.updateSlaughter(arsenal.action,age);}
assert.equal(observed.filter(e=>e.name==='phantom-release').length,6);
assert.equal(observed.filter(e=>e.name==='phantom-pass-terrain').length,6);
assert.equal(observed.filter(e=>e.name==='phantom-hit').length,6);
assert.equal(budget.casts.get('phantom-events').total,540,'observation cannot change the confirmed six-slash cap');
for(let index=0;index<6;index++){
 const rows=observed.filter(e=>e.index===index);assert.deepEqual(rows.map(e=>e.name),['phantom-release','phantom-pass-terrain','phantom-hit']);
 assert.equal(rows[0].x,s.boss.body.center.x,'release includes the actual caster position');assert.equal(rows[0].spawnX,arsenal.action.strikes[index].sx);
 assert.equal(rows[1].x,9700);assert.equal(rows[2].amount,90);assert(rows.every(e=>e.castId==='phantom-events'&&e.unit===(index%2?'green':'purple')&&Number.isFinite(e.worldMs)));
}
const strike=arsenal.action.strikes[0],parryBefore=observed.length;
e.clock=9000;e.parryStart=8940;e.parryUntil=9040;arsenal.contact('Slaughter',true,strike);
assert.equal(observed.length,parryBefore+1);assert.equal(observed.at(-1).name,'phantom-parried');assert.equal(arsenal.action.castId,'phantom-events','per-slash parry still leaves combo alive');
const beforeBlink=observed.length;s.playerController.blinkAbility.isBlinking=true;arsenal.contact('Slaughter',true,strike);assert.equal(observed.length,beforeBlink,'Blink evasion does not emit a hit or parry');
s.playerController.blinkAbility.isBlinking=false;e.parryUntil=0;arsenal.contact('Slaughter',true,strike);assert.equal(observed.length,beforeBlink,'zero actual damage after cast cap does not emit a hit');
console.log('PASS phantom event protocol: real caster release, ordered swept terrain entries, actual damage, individual parry, no duplicates or false hits; gameplay constants unchanged');
