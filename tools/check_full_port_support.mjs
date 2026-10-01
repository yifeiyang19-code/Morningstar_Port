import { pressureFixture } from './pressure-fixture.mjs';
import assert from 'node:assert/strict';
import FullPortSupport,{firstSolid,safeRise,radarAngle,SUPPORT_TUNING} from '../src/Systems/full-port/FullPortSupport.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';

let passed=0;
function check(name,test){try{test();console.log(`PASS ${name}`);passed++;}catch(error){console.error(`FAIL ${name}`);throw error;}}
function display(){let proxy;return proxy=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(target,key){if(key in target)return target[key];return (...args)=>{target[key+'Args']=args;return proxy;};}});}
function body(x,y,w=34,h=70){return {left:x,top:y,right:x+w,bottom:y+h,center:{x:x+w/2,y:y+h/2},setVelocity(){}};}
function fixture(){
 const logs=[],rects=[],s={arena:{solidRects:rects,allRects:rects},layout:{stairs:[]},facilities:{bDone:false},add:{graphics:display,text:display,sprite:display},anims:{exists:()=>true},events:{once(){}},player:{body:body(500,430)},boss:Object.assign(display(),{body:body(0,300,100,150)}),bossTraversal:{fx:display()},playerController:{blinkAbility:{isBlinking:false}}};
 const e={scene:s,clock:0,nextAttack:0,parryStart:Infinity,parryUntil:0,damage:new FullPortDamage(),visible:true,canBossAttack(){return this.visible;},log(type,data){logs.push({type,...data});},sound(){},say(){},hurt(source,options){return this.damage.take(options,this.clock);},parrySuccess(){this.parried=true;}};
 const support=new FullPortSupport({e,scene:s});return {s,e,support,logs};
}
check('continuous terrain intersection catches a one-pixel wall before the player',()=>{const {s}=fixture();s.arena.solidRects.push([200,0,1,1000]);assert.equal(firstSolid(s,0,200,500,200),.4);assert.equal(firstSolid(s,0,200,100,200),null);});
check('one-way platform floors block bullets, falling bombs and upward boss movement',()=>{const {s}=fixture();s.arena.solidRects=[];s.arena.allRects=[[0,250,100,30]];assert.equal(firstSolid(s,50,100,50,400),.5);assert.equal(safeRise(s,body(0,300,100,150),100),18);});
check('ascent respects low ceilings and overlapping structures',()=>{const {s}=fixture(),b=body(0,300,100,150);s.arena.solidRects.push([0,250,100,30]);assert.equal(safeRise(s,b,100),18);s.arena.solidRects.push([0,290,100,40]);assert.equal(safeRise(s,b,100),0);});
check('radar covers the complete downward 180 degree arc in both directions',()=>{assert.equal(radarAngle(0),0);assert.equal(radarAngle(450),Math.PI/2);assert.equal(radarAngle(900),Math.PI);assert.equal(radarAngle(1350),Math.PI/2);});
check('drone locks remain fixed after the player moves',()=>{const {s,e,support,logs}=fixture();s.arena.solidRects.push([0,500,2000,40]);assert(support.start('drones'));support.update();const original={...logs.find(l=>l.type==='drone-lock')};s.player.body=body(1500,430);e.clock=1240;support.update();const bomb=support.bombs[0];assert.equal(bomb.x,original.x);assert.equal(bomb.targetY,original.y);assert.equal(bomb.id,original.castId);});
check('interruption removes unreleased locks but released bombs resolve at their fixed point',()=>{const {s,e,support,logs}=fixture();s.arena.solidRects.push([0,500,2000,40]);support.start('drones');support.update();e.clock=1240;support.update();const id=support.action.id;support.cancel('environment hit');assert.equal(support.action,null);assert.equal(support.bombs.length,1);assert(support.casts.has(id));e.clock=1890;support.tick(50);assert.equal(support.bombs.length,0);assert(logs.some(l=>l.type==='bomb-exploded'));assert(!support.casts.has(id));});
check('leaving view cancels new drops while a released bomb survives',()=>{const {e,support}=fixture();support.start('drones');support.update();e.clock=1240;support.update();e.visible=false;support.update();assert.equal(support.action,null);assert.equal(support.bombs.length,1);assert.equal(support.start('suppression'),false);});
check('eight visible drone drops preserve terrain and obey the 480 damage budget',()=>{const {s,e,support,logs}=fixture();const floor=[0,500,2000,40];s.arena.solidRects.push(floor);support.start('drones');const id=support.action.id;for(let now=0;now<7500;now+=20){e.clock=now;support.tick(20);support.update(20);}assert.equal(logs.filter(l=>l.type==='bomb-released').length,8);assert.equal(logs.filter(l=>l.type==='bomb-exploded').length,8);assert.equal(s.arena.solidRects[0],floor);assert.equal(s.arena.solidRects.length,1);assert(e.damage.hp>=1520);assert.equal(support.action,null);assert(!support.casts.has(id));});
check('explosion cannot hurt through cover within its radius',()=>{const {s,e,support}=fixture();s.player.body=body(50,430);s.arena.solidRects.push([25,350,5,200]);support.explode({id:'test',index:0,x:0,y:500});assert.equal(e.damage.hp,2000);});
check('repeated actual explosions share a cast budget of 480',()=>{const {e,support}=fixture();for(let i=0;i<8;i++){e.clock+=700;support.explode({id:'same',index:i,x:517,y:500});}assert.equal(e.damage.hp,1520);});
check('suppression acquires only within the scanning sector and clear sight',()=>{const {s,e,support,logs}=fixture();support.start('suppression');support.scan(support.action);const origin=s.boss.body.center,angle=Math.atan2(465-(origin.y-18),517-origin.x);e.clock=angle/Math.PI*900;support.update();assert.equal(support.action.stage,'alert');assert(logs.some(l=>l.type==='suppression-target'));const f=fixture();f.s.arena.solidRects.push([200,0,10,1000]);f.support.start('suppression');f.support.scan(f.support.action);f.e.clock=e.clock;f.support.update();assert.equal(f.support.action.stage,'scan');});
check('lost sight fires briefly at immutable last seen position then rescans',()=>{const {s,e,support,logs}=fixture();support.start('suppression');const a=support.action;a.stage='fire';a.target={x:517,y:465};a.lastSeen=0;a.nextShot=0;s.arena.solidRects.push([200,0,10,1000]);s.player.body=body(1000,430);e.clock=400;support.update();assert.deepEqual(logs.find(l=>l.type==='bullet-fired').target,{x:517,y:465});assert.equal(logs.find(l=>l.type==='bullet-fired').lastKnown,true);e.clock=701;support.update();assert.equal(a.stage,'scan');});
check('bullets persist after interruption, collide before player and do not damage terrain',()=>{const {s,e,support,logs}=fixture();support.start('suppression');const a=support.action;a.stage='fire';a.target={x:517,y:465};a.lastSeen=0;a.nextShot=0;e.clock=10;support.update();assert.equal(support.bullets.length,1);support.cancel('stagger');s.arena.solidRects.push([200,0,1,1000]);for(let i=0;i<20;i++){e.clock+=50;support.tick(50);}assert.equal(e.damage.hp,2000);assert.equal(support.bullets.length,0);assert(logs.some(l=>l.type==='bullet-blocked'));assert.equal(s.arena.solidRects.length,1);});
check('actual bullet collisions share the 500 cap across 25 damage hits',()=>{const {e,support}=fixture();support.casts.add('bullet-budget');for(let i=0;i<25;i++){support.bullets.push({id:'bullet-budget',index:i,x:490,y:465,dx:1,dy:0,travel:0,sprite:display()});}support.tick(50);assert.equal(e.damage.hp,1500);});
check('parry absorbs a machine gun bullet and gives normal individual-projectile feedback',()=>{const {e,support}=fixture();e.parryStart=-50;e.parryUntil=170;support.bullets.push({id:'parry',x:490,y:465,dx:1,dy:0,travel:0,sprite:display()});support.tick(50);assert(e.parried);assert.equal(e.damage.hp,2000);});
check('inspection/end cleanup removes all effects and budgets',()=>{const {e,support}=fixture();support.start('drones');support.update();e.clock=1240;support.update();support.cancel('inspection');assert.equal(support.bombs.length,0);assert.equal(support.effects.length,0);assert.equal(support.casts.size,0);assert.equal(support.action,null);});
check('lethal bomb and bullet callbacks clear synchronously without resurrecting effects or processing stale objects',()=>{
 for(const kind of ['bomb','bullet']){
  const {e,support}=fixture();let hits=0;
  e.hurt=()=>{hits++;e.result='defeat';support.cancel('encounter ended');};
  support.casts.add('lethal');
  if(kind==='bomb')for(let i=0;i<2;i++)support.bombs.push({id:'lethal',index:i,x:517,y:450,launchY:450,targetY:500,at:0,sprite:display()});
  else for(let i=0;i<2;i++)support.bullets.push({id:'lethal',index:i,x:490,y:465,dx:1,dy:0,travel:0,sprite:display()});
  e.clock=650;support.tick(50);
  assert.equal(hits,1);assert.equal(support.bombs.length,0);assert.equal(support.bullets.length,0);assert.equal(support.effects.length,0);assert.equal(support.casts.size,0);
 }
});
check('released bombs or bullets retain the exclusive direct-attack slot after cancellation',()=>{
 for(const pending of ['bombs','bullets']){
  const pressure=pressureFixture({support:{action:null,bombs:[],bullets:[]},get skills(){assert.fail('Another skill must not be considered while released support ordnance remains');}});
  pressure.support[pending].push({});assert.equal(FullPortPressure.prototype.update.call(pressure,16),true);
 }
});
console.log(`PASS full-port support: ${passed} scenarios`);

