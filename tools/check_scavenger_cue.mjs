import assert from 'node:assert/strict';
import FullPortSkills,{SKILL_TUNING,surfaceSpan,scavengerPlan} from '../src/Systems/full-port/FullPortSkills.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import {signalPosition} from '../src/Systems/full-port/ScavengerCue.js';
function fixture(){
 const sprites=[],hits=[],events=[],vfx=[];
 const visual=()=>{
  const object={destroyed:false,destroy(){this.destroyed=true;}};
  for(const method of ['setScale','setTint','setTintFill','clearTint','setOrigin','setAlpha','setRotation','setCrop','setTexture','clear'])object[method]=()=>object;
  object.setPosition=(x,y)=>{object.x=x;object.y=y;return object;};object.setDepth=depth=>{object.depth=depth;return object;};object.setVisible=visible=>{object.visible=visible;return object;};object.setText=text=>{object.text=text;return object;};object.play=key=>{object.animation=key;return object;};sprites.push(object);return object;
 };
 const body=(x,y,width,height)=>({x,y,width,height,left:x,top:y,right:x+width,bottom:y+height,center:{x:x+width/2,y:y+height/2},velocity:{y:0},setVelocity(){}});
 const scene={add:{sprite:visual,text:visual,graphics:visual},anims:{exists:()=>false,create(){}},events:{once(){},emit(name,data){vfx.push(data);}},arena:{allRects:[[0,1000,2000,50],[0,296,2000,50]]},layout:{stairs:[]},facilities:{turrets:[],beams:[]},player:{body:body(800,930,34,70)},boss:{body:body(150,600,300,400),setVelocity(){},setFlipX(value){this.flipX=value;},play(){}},bossTraversal:{fx:{clear(){}}},playerController:{directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}}};
 const e={clock:0,nextAttack:0,stunUntil:0,scene,damage:new FullPortDamage(),canBossAttack:()=>true,sound(){},say(){},log:(kind,data)=>events.push({kind,...data}),hurt(source,options){hits.push({source,...options});this.damage.take(options,this.clock);}};
 const skills=new FullPortSkills({e,scene,clearLine:()=>true});return {skills,e,scene,sprites,hits,events,vfx};
}
const origin={x:100,y:800},target={x:800,y:350};
assert.equal(signalPosition(origin,target,0).x,origin.x);
assert.equal(signalPosition(origin,target,399).y,origin.y);
assert.equal(signalPosition(origin,target,650).x,origin.x);
assert(signalPosition(origin,target,650).y<origin.y);
assert.equal(signalPosition(origin,target,900).y,target.y);
assert.deepEqual(scavengerPlan(),{learningStrength:.3,width:900,lockMs:1300,learningSource:'default'});
assert.deepEqual(scavengerPlan({strength:-1,lockMs:2000}),{learningStrength:0,width:900,lockMs:1300,learningSource:'profile'});
assert.deepEqual(scavengerPlan({strength:2,lockMs:10}),{learningStrength:1,width:900,lockMs:1000,learningSource:'profile'});
assert.equal(scavengerPlan({strength:NaN,lockMs:1000}).learningSource,'default');
console.log('PASS signal launches vertically in 500ms; absent/invalid profile has explicit default and valid profile clamps');
function advance(q,now){q.e.clock=now;q.skills.update();}
function release(q){for(const time of [400,900,2200])advance(q,time);}
{
 const q=fixture();q.skills.start('scavenger');const a=q.skills.action;
 assert.equal(a.phase,'call');assert.equal(a.width,900);
 advance(q,400);assert.equal(a.phase,'signal');q.scene.player.body.center.x=1017;advance(q,899);assert.equal(a.phase,'signal');assert(!q.vfx.some(e=>e.type==='lock'));
 advance(q,900);assert.equal(a.phase,'locked');assert.equal(a.lockedAt,900);assert.equal(a.x,1017);const lockedX=a.x;
 q.scene.player.body.center.x=1517;advance(q,2199);assert.equal(a.x,lockedX);assert.equal(a.stage,'warning');assert.equal(q.hits.length,0);
 advance(q,2200);assert.equal(a.stage,'falling');advance(q,2649);assert.equal(q.hits.length,0);
 assert.deepEqual(q.vfx.filter(e=>['call','launch','search-start','lock','fall'].includes(e.type)).map(e=>e.type),['call','launch','search-start','lock','fall']);
 const lock=q.vfx.find(e=>e.type==='lock');assert.equal(lock.span.right-lock.span.left,900);const oldRect=[...lock.surface.rect];q.scene.arena.allRects[0][0]+=20;assert.deepEqual(lock.surface.rect,oldRect);assert.doesNotThrow(()=>JSON.stringify(q.vfx));
 console.log('PASS screen exit locks current player position immediately; lock stays fixed; 1300ms locked warning and 450ms descent deal no early damage; events copy geometry');
}
{
 const q=fixture();q.skills.start('scavenger');release(q);advance(q,2650);
 assert.equal(q.hits[0].amount,150);assert.equal(q.skills.fields[0].rect[1],1000);assert.equal(q.skills.fields[0].until-q.e.clock,6000);
 for(let now=2900;now<=8650;now+=250){q.e.clock=now;q.skills.tick();}
 assert.equal(q.hits.length,25);assert.equal(q.e.damage.hp,1550);assert.equal(q.skills.fields.length,0);
 assert.equal(q.vfx.filter(e=>e.type==='player-hurt').length,24);assert.equal(q.vfx.find(e=>e.type==='field-end').reason,'expired');
 console.log('PASS 150 impact + 24 DOT ticks stays 450; six seconds; correct floor; hurt and expiration interfaces');
}
{
 const q=fixture();q.e.learning={scavengerProfile:()=>({strength:1,lockMs:1000})};q.skills.start('scavenger');q.e.learning.scavengerProfile=()=>({strength:0,lockMs:1300});
 for(const now of [400,900,1899])advance(q,now);assert.equal(q.skills.action.stage,'warning');advance(q,1900);assert.equal(q.skills.action.stage,'falling');assert.equal(q.skills.action.width,900);
 advance(q,2350);assert.equal(q.hits[0].amount,150);
 console.log('PASS profile sampled only on cast; shortest lock remains 1000ms and fall remains 450ms');
}
{
 const q=fixture();q.skills.start('scavenger');release(q);q.scene.arena.allRects.push([500,600,700,40]);advance(q,2650);assert.equal(q.skills.fields[0].rect[1],600);assert.equal(q.hits.length,0);
 console.log('PASS newly inserted live platform intercepts released fall');
}
{
 const q=fixture();q.skills.start('scavenger');release(q);advance(q,2650);q.scene.playerController.directionalDash.isDashing=true;
 q.e.clock=2666;q.skills.tick();q.e.clock=2682;q.skills.tick();assert.equal(q.vfx.filter(e=>e.type==='player-dash').length,1);
 q.e.clock=2900;q.skills.tick();assert.equal(q.hits.length,1);q.scene.playerController.directionalDash.isDashing=false;q.e.clock=3150;q.skills.tick();assert.equal(q.hits.length,2);
 q.skills.clear('shutdown');assert.equal(q.vfx.filter(e=>e.type==='field-end').at(-1).reason,'shutdown');
 console.log('PASS frame-level Dash cue is independent of DOT clock, Dash suppresses damage; shutdown emits field-end');
}
for(const released of [false,true]){
 const q=fixture();q.skills.start('scavenger');const cue=q.skills.action.cue;if(released)release(q);else advance(q,100);
 q.skills.cancel('environment hit');assert.equal(Boolean(q.skills.action),released);if(released){assert(!cue.flare.destroyed);q.skills.cancel('inspection');}
 assert(cue.flare.destroyed&&cue.label.destroyed&&cue.trail.every(s=>s.destroyed)&&cue.markers.every(s=>s.destroyed));assert.equal(q.skills.action,null);assert(q.vfx.some(e=>e.type==='cancel'));
}
{
 const q=fixture(),played=[];q.scene.scavengerVfx={play:(type,data)=>played.push({type,data})};q.skills.start('scavenger');assert.equal(q.skills.action.cue,undefined);release(q);advance(q,2650);
 assert.equal(q.skills.fields[0].sprites.length,0);assert.equal(q.skills.beams.length,0);assert(played.some(e=>e.type==='impact'));assert.equal(q.hits[0].amount,150);
 console.log('PASS installed renderer receives bridge events without duplicate fallback artwork or changed damage');
}
assert.equal(surfaceSpan(fixture().scene,{rect:[0,1000,2000,50],offset:800}),null);
assert.equal(SKILL_TUNING.piercing.warning,900);
for(const lethal of ['impact','dot']){
 const q=fixture();q.skills.start('scavenger');release(q);
 if(lethal==='dot')advance(q,2650);
 q.e.damage.hp=1;let callbacks=0;q.e.hurt=(source,options)=>{callbacks++;q.e.damage.take(options,q.e.clock);q.e.result='defeat';q.skills.cancel('encounter ended');};
 if(lethal==='impact')advance(q,2650);else{q.e.clock=6000;q.skills.tick();}
 assert.equal(callbacks,1);assert.equal(q.skills.action,null);assert.equal(q.skills.fields.length,0);assert.equal(q.skills.beams.length,0);assert.equal(q.vfx.filter(e=>e.type==='field-end').length,1);
 assert(q.vfx.every(e=>Number.isFinite(e.remainingMs)));assert.equal(q.vfx.at(-1).type,'field-end');
}
console.log('PASS lethal impact/DOT synchronous cleanup stops stale updates and emits field-end exactly once');
console.log('PASS scavenger cue checks');
