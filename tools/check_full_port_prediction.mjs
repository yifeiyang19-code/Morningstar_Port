import assert from 'node:assert/strict';
import FullPortPrediction from '../src/Systems/full-port/FullPortPrediction.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
let passed=0;
const check=(name,fn)=>{try{fn();passed++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name);throw e;}};
function display(){let p;return p=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(o,k){return k in o?o[k]:(...args)=>{o[k+'Args']=args;return p;};}});}
const body=(x,y)=>({left:x,top:y,right:x+34,bottom:y+70,center:{x:x+17,y:y+35}});
function setup(){
 const prediction={action:'move-right',context:['jump1','move-left'],confidence:1,effectiveSamples:10,samples:10,dx:200,dy:0},logs=[];
 const player={body:body(500,0),x:517,y:35,texture:{key:'player_idle'},frame:{name:0},scaleX:1,scaleY:1,flipX:false};
 const s={player,boss:Object.assign(display(),{body:body(0,0)}),bossTraversal:{fx:display()},playerController:{blinkAbility:{isBlinking:false}},arena:{allRects:[]},add:{sprite:display,text:display},events:{once(){}}};
 const e={scene:s,clock:0,visible:true,nextAttack:0,learning:{predict:()=>prediction},damage:new FullPortDamage(),canBossAttack(){return this.visible;},log(kind,data){logs.push({kind,...data});},sound(){},say(){},hurt(source,args){return this.damage.take(args,this.clock);},parryStart:Infinity,parryUntil:0,parrySuccess(){this.parried=true;}};
 const skill=new FullPortPrediction({e,scene:s});return {s,e,skill,prediction,logs};
}
check('no invented prediction or reliable-looking ghost from one sample',()=>{const {e,skill,prediction}=setup();prediction.effectiveSamples=1;assert.equal(skill.start(),false);e.learning.predict=()=>null;assert.equal(skill.start(),false);});
check('ghost is based on learned displacement, fixed after player changes action',()=>{const {s,e,skill}=setup();assert(skill.start());const target={...skill.action.target};assert.deepEqual(target,{x:717,y:35});s.player.body=body(1000,600);e.clock=1100;skill.update();assert.deepEqual(skill.projectile.target,target);});
check('sample strength changes ghost clarity without falsifying empirical confidence',()=>{const a=setup(),b=setup();a.prediction.effectiveSamples=3;b.prediction.effectiveSamples=30;a.skill.start();b.skill.start();assert(a.skill.action.ghost.setAlphaArgs[0]<b.skill.action.ghost.setAlphaArgs[0]);assert.equal(a.logs[0].confidence,1);assert(b.logs[0].accuracy<=.8);});
check('warning cancels when boss leaves view but released shot survives interruption',()=>{const {e,skill}=setup();skill.start();e.visible=false;skill.update();assert.equal(skill.action,null);assert.equal(skill.projectile,null);e.visible=true;skill.start();e.clock=1100;skill.update();skill.cancel('environment hit');assert(skill.projectile);});
check('real geometry blocks prediction before player and no terrain is destroyed',()=>{const {s,e,skill,logs}=setup();skill.start();skill.action.canHit=true;e.clock=1100;skill.update();s.arena.allRects.push([200,0,1,100]);for(let i=0;i<20;i++){e.clock+=50;skill.tick(50);}assert.equal(e.damage.hp,2000);assert(logs.some(r=>r.kind==='prediction-blocked'));assert.equal(s.arena.allRects.length,1);});
check('actual warned-position collision deals300 at most and releases the damage budget',()=>{const {s,e,skill}=setup();skill.start();skill.action.canHit=true;s.player.body=body(700,0);e.clock=1100;skill.update();for(let i=0;i<20;i++){e.clock+=50;skill.tick(50);}assert.equal(e.damage.hp,1700);assert.equal(skill.projectile,null);assert.equal(e.damage.casts.size,0);});
check('accuracy misses and Blink cannot deal damage, inspection cleans released ordnance',()=>{for(const blink of [false,true]){const {s,e,skill}=setup();s.playerController.blinkAbility.isBlinking=blink;skill.start();skill.action.canHit=blink;s.player.body=body(700,0);e.clock=1100;skill.update();for(let i=0;i<20;i++){e.clock+=50;skill.tick(50);}assert.equal(e.damage.hp,2000);skill.start();skill.cancel('inspection');assert.equal(skill.action,null);assert.equal(skill.projectile,null);}});
check('changing path away from locked target avoids a permitted shot',()=>{const {s,e,skill}=setup();skill.start();skill.action.canHit=true;s.player.body=body(500,300);e.clock=1100;skill.update();for(let i=0;i<20;i++){e.clock+=50;skill.tick(50);}assert.equal(e.damage.hp,2000);});
check('crossing the travel line away from the warned ghost cannot take damage',()=>{const {e,skill}=setup();skill.start();skill.action.canHit=true;e.clock=1100;skill.update();for(let i=0;i<20;i++){e.clock+=50;skill.tick(50);}assert.equal(e.damage.hp,2000);});
console.log(`PASS full-port prediction: ${passed} scenarios`);
