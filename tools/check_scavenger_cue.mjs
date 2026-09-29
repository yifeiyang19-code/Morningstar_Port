import assert from 'node:assert/strict';
import FullPortSkills,{SKILL_TUNING,surfaceSpan} from '../src/Systems/full-port/FullPortSkills.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import {signalPosition} from '../src/Systems/full-port/ScavengerCue.js';
function fixture(){
 const sprites=[],hits=[],events=[];
 const visual=()=>{
  const object={destroyed:false,destroy(){this.destroyed=true;}};
  for(const method of ['setScale','setTint','setTintFill','clearTint','setOrigin','setAlpha','setRotation','setCrop','setTexture','clear'])object[method]=()=>object;
  object.setPosition=(x,y)=>{object.x=x;object.y=y;return object;};object.setDepth=depth=>{object.depth=depth;return object;};object.setVisible=visible=>{object.visible=visible;return object;};object.setText=text=>{object.text=text;return object;};object.play=key=>{object.animation=key;return object;};sprites.push(object);return object;
 };
 const body=(x,y,width,height)=>({x,y,width,height,left:x,top:y,right:x+width,bottom:y+height,center:{x:x+width/2,y:y+height/2},velocity:{y:0},setVelocity(){}});
 const scene={add:{sprite:visual,text:visual,graphics:visual},anims:{exists:()=>false,create(){}},events:{once(){}},arena:{allRects:[[0,1000,2000,50],[0,296,2000,50]]},layout:{stairs:[]},facilities:{turrets:[],beams:[]},player:{body:body(800,930,34,70)},boss:{body:body(150,600,300,400),setVelocity(){},setFlipX(value){this.flipX=value;},play(){}},bossTraversal:{fx:{clear(){}}},playerController:{directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}}};
 const e={clock:0,nextAttack:0,stunUntil:0,scene,damage:new FullPortDamage(),canBossAttack:()=>true,sound(){},say(){},log:(kind,data)=>events.push({kind,...data}),hurt(source,options){hits.push({source,...options});this.damage.take(options,this.clock);}};
 const skills=new FullPortSkills({e,scene,clearLine:()=>true});return {skills,e,scene,sprites,hits,events};
}
const origin={x:100,y:800},target={x:800,y:350};
assert.deepEqual(signalPosition(origin,target,0),{...origin,stage:'呼叫'});
assert.equal(signalPosition(origin,target,399).x,origin.x);
assert(signalPosition(origin,target,900).x>origin.x&&signalPosition(origin,target,900).x<target.x);
assert.deepEqual(signalPosition(origin,target,1600),{...target,stage:'落点锁定'});
console.log('PASS signal continuously launches from weapon, climbs toward locked target and settles before release');

{
 const q=fixture();assert(q.skills.start('scavenger'));const a=q.skills.action,lockedX=a.x;assert.equal(q.scene.boss.flipX,false,'Boss faces the weapon launch direction');
 q.e.clock=0;q.skills.update();assert(a.cue.markers.length>=10);assert(a.cue.markers.every(s=>s.depth>400));assert(a.cue.flare.depth>400);
 const span=surfaceSpan(q.scene,{...a.surface,x:a.x,offset:a.x-a.surface.rect[0]});assert.equal(span.right-span.left,900);
 for(const now of [100,900,2050,2399]){q.e.clock=now;q.skills.update();assert.equal(a.stage,'warning');assert.equal(q.hits.length,0);}
 q.e.clock=2400;q.skills.update();assert.equal(a.stage,'falling');
 q.e.clock=3199;q.skills.update();assert.equal(q.hits.length,0);
 q.e.clock=3200;q.skills.update();assert.equal(a.stage,'recover');assert.equal(q.hits[0].amount,150);assert.equal(q.skills.fields.length,1);assert.equal(q.skills.fields[0].rect[1],1000,'electricity must hit the intended floor, not the floor above its 650px descent origin');
 assert.equal(q.skills.fields[0].until-q.e.clock,6000);assert.equal(q.skills.fields[0].x,lockedX);
 for(let now=3450;now<=9200;now+=250){q.e.clock=now;q.skills.tick();}
 assert.equal(q.hits.length,25);assert.equal(q.e.damage.hp,1550);assert.equal(q.skills.fields.length,0);
 console.log('PASS 2400ms warning + 800ms descent: no early damage, 150 impact + six seconds of 50/s, correct floor');
}
{
 const q=fixture();q.skills.start('scavenger');const a=q.skills.action,x=a.x;
 q.scene.player.body={...q.scene.player.body,x:1500,left:1500,right:1534,center:{x:1517,y:965}};
 q.e.clock=2400;q.skills.update();q.e.clock=3200;q.skills.update();
 assert.equal(a.x,x);assert.equal(q.hits.length,0);assert.equal(q.skills.fields[0].x,x);
 console.log('PASS moving player cannot drag released drop or locked electric surface');
}
{
 const q=fixture();q.skills.start('scavenger');const a=q.skills.action;q.e.clock=2400;q.skills.update();
 q.scene.arena.allRects.push([500,600,700,40]);q.e.clock=3200;q.skills.update();
 assert.equal(q.skills.fields[0].rect[1],600);assert.equal(q.hits.length,0);
 console.log('PASS new intervening live platform intercepts descent without damage through the floor');
}
for(const released of [false,true]){
 const q=fixture();q.skills.start('scavenger');const cue=q.skills.action.cue;q.e.clock=released?2400:100;q.skills.update();
 q.skills.cancel('environment hit');assert.equal(Boolean(q.skills.action),released);
 if(released){assert(!cue.flare.destroyed);q.skills.cancel('inspection');}
 assert(cue.flare.destroyed&&cue.label.destroyed&&cue.trail.every(s=>s.destroyed)&&cue.markers.every(s=>s.destroyed));assert.equal(q.skills.action,null);
}
assert.equal(SKILL_TUNING.piercing.warning,900);
console.log('PASS warning interruption cleans every sprite; released fall survives ordinary interrupt, inspection clears it');
console.log('PASS scavenger cue checks');

