import assert from 'node:assert/strict';
import FullPortPursuit,{APPROACH_TUNING} from '../src/Systems/full-port/FullPortPursuit.js';
import FullPortTowerCharge from '../src/Systems/full-port/FullPortTowerCharge.js';
import {TOWER_TUNING} from '../src/Systems/full-port/TowerChargeState.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {COMBAT_ZOOM} from '../src/Systems/CombatView.js';

// Pure production regression, not a browser/gameplay acceptance result.
// Formal region data owns the geometry. Only initial actors/renderers are
// inert regression fixtures; the actual Tower.step moves its live nav row.
const layout=buildFullPort();
assert.equal(layout.eastFloatingPlatforms.length,15,'Formal complete tower');
const spec=layout.eastFloatingPlatforms.find(p=>p.key==='P6');
assert(spec,'Formal P6 exists');
const surface=layout.platforms.find(p=>p.id===spec.surfaceId);
assert(surface,'Formal P6 has a real collision surface');
const Candidate=FullPortPursuit,Tower=FullPortTowerCharge;
const display=()=>({
  setDepth(){return this;},setOrigin(){return this;},setScale(){return this;},setFlipX(){return this;},
  setAlpha(a){this.alpha=a;return this;},setPosition(x,y){this.x=x;this.y=y;return this;},
  setText(){return this;},setVisible(v){this.visible=v;return this;},setTintFill(){return this;},
  setBlendMode(){return this;},setFrame(){return this;},play(){return this;},destroy(){this.active=false;}
});
function body(x,feet,width,height){
  return {width,height,center:{x,y:feet-height/2},position:{x:x-width/2,y:feet-height},
    velocity:{x:0,y:0},enable:true,blocked:{down:true},touching:{down:true},
    get x(){return this.position.x;},get y(){return this.position.y;},
    get bottom(){return this.center.y+this.height/2;},get top(){return this.center.y-this.height/2;},
    updateCenter(){this.center.x=this.position.x+this.width/2;this.center.y=this.position.y+this.height/2;},
    setVelocity(x,y){this.velocity={x,y};return this;}
  };
}
function fixture(Class=Candidate,{speed=TOWER_TUNING.speedMin,x=surface.x,direction=-1}={}){
  const rect=[x,surface.y,surface.w,surface.h],logs=[];
  // Initial actors are deliberately placed for a right-edge destination.
  // Geometry sizes/travel limits come only from the formal provider above.
  const playerOffset=surface.w/3;
  const playerBody=body(x+playerOffset,rect[1],34,70);
  // Approved enlarged body: 52x78 source hitbox at 25/6 scale.
  const bossBody=body(x-2000,rect[1],52*25/6,78*25/6);
  const boss={...display(),body:bossBody,x:bossBody.center.x,y:bossBody.center.y,
    setVelocity(x,y){bossBody.setVelocity(x,y);return this;}};
  const s={
    add:{graphics:display,text:display,sprite:()=>display()},
    boss,player:{body:playerBody},arena:{allRects:[rect],solidRects:[],platformRects:[rect]},
    cameras:{main:{width:1920,height:1080,zoom:COMBAT_ZOOM}},scale:{width:1920,height:1080},
    encounter:{clock:0,energy:{phase:'primary'},log:(kind,data)=>logs.push({kind,...data})},
    time:{now:0},events:{once(){}},facilities:{lifts:[]},
    playerController:{directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}},
    place(actor,centerX,feet){const b=actor.body;b.position.x=centerX-b.width/2;b.position.y=feet-b.height;b.updateCenter();actor.x=centerX;actor.y=b.center.y;actor.setVelocity(0,0);}
  };
  const p={...spec,x,y:rect[1],width:rect[2],height:rect[3],direction,motionEnabled:true,
    values:rect,surface:{x,y:rect[1]},sprite:{x},
    obj:{towerPlatformKey:spec.key,setPosition(){},body:{updateFromGameObject(){}}}};
  const tower=Object.assign(Object.create(Tower.prototype),{
    s,e:s.encounter,platforms:[p],model:{speed},destroyed:false,riderId:null,dropPlatformId:null,dropUntil:0
  });
  const pursuit=new Class(s);
  const tick=(delta=1000/60,{move=true}={})=>{
    if(move)tower.step(delta/1000);
    s.encounter.clock+=delta;s.time.now+=delta;
    return pursuit.prepareAttack(delta);
  };
  return {s,p,rect,logs,pursuit,tick};
}
function begin(f){
  assert.equal(f.pursuit.prepareAttack(0),false);
  assert(f.pursuit.approach);
  return f.pursuit.approach;
}
const checks=[];
function pass(name){checks.push(name);console.log('PASS '+name);}
const moving=fixture(),first=begin(moving),startPoint={...first.to},offset=first.to.x-moving.rect[0];
let ready=false;
for(let i=0;i<150&&!ready;i++){
  ready=moving.tick();
  if(moving.pursuit.approach)assert.equal(moving.pursuit.approach,first,'Native approach lifetime and start clock are retained');
}
assert(ready,'Moving support permits the original approach and 350ms reveal to complete');
assert.equal(moving.logs.filter(q=>q.kind==='boss-approach-start').length,1);
assert.equal(moving.logs.filter(q=>q.kind==='boss-approach-cancelled').length,0);
assert.equal(moving.logs.filter(q=>q.kind==='boss-approach-arrived').length,1);
assert.deepEqual(moving.logs.find(q=>q.kind==='boss-approach-start').to,startPoint,'Historical start coordinates are not mutated');
const initialDistance=Math.hypot(startPoint.x-first.from.x,startPoint.y-first.from.y);
assert.equal(first.duration,Math.max(APPROACH_TUNING.minMs,Math.min(APPROACH_TUNING.maxMs,initialDistance/APPROACH_TUNING.speed*1000)),'Original native travel tuning');
for(let i=0;i<60;i++){
  assert.equal(moving.tick(),true,'Ready permission is recomputed while support continues moving');
  assert(Math.abs(moving.pursuit.readyPoint.x-moving.rect[0]-offset)<1e-7);
  assert.equal(moving.pursuit.standingAt(moving.pursuit.readyPoint),true);
  assert.equal(moving.pursuit.nearPlayer(moving.pursuit.readyPoint),true);
}
assert(!moving.logs.some(q=>q.kind==='player-hit'),'Blue approach adds no contact damage');
pass('One native approach completes and ready point remains relative to moving P6');

const reflect=fixture(Candidate,{speed:TOWER_TUNING.speedMax,x:spec.minCenterX-surface.w/2+2,direction:-1});
// Width comes from the geometry record; the spec only owns center travel bounds.
reflect.s.player.body.position.x=reflect.p.x+200-17;reflect.s.player.body.updateCenter();
const reflected=begin(reflect);
assert.equal(reflect.p.direction,-1);
reflect.tick();
assert.equal(reflect.p.direction,1,'Actual production reflection changes direction');
assert.equal(reflect.pursuit.approach,reflected);
assert.equal(reflect.pursuit.standingAt(reflect.pursuit.approach.to),true);
pass('Actual Tower.step and reflected maximum-speed support preserve the chosen approach');

function invalidates(name,change,{afterArrival=false}={}){
  const f=fixture(),a=begin(f);
  if(afterArrival){for(let i=0;i<100&&f.pursuit.approach;i++)f.tick();assert(f.pursuit.readyPoint);}
  const previous=f.pursuit.approach,point={...(f.pursuit.readyPoint||a.to)};
  change(f,point);
  assert.equal(f.tick(1000/60,{move:false}),false,name+' cannot retain attack permission');
  assert.equal(f.pursuit.readyPoint,null,name+' clears ready cache');
  if(previous)assert.notEqual(f.pursuit.approach,previous,name+' cancels the chosen approach');
  if(!afterArrival)assert(f.logs.some(q=>q.kind==='boss-approach-cancelled'),name+' emits original cancellation event');
  pass(name);
  return f;
}
invalidates('Removed support cancels during approach',f=>{f.s.arena.allRects=[];f.s.arena.platformRects=[];});
invalidates('Removed support clears ready permission after arrival',f=>{f.s.arena.allRects=[];f.s.arena.platformRects=[];},{afterArrival:true});
const replacement=invalidates('Coincident replacement row requires a fresh approach',f=>{f.s.arena.allRects=[[...f.rect]];});
assert(replacement.pursuit.approach,'Replacement geometry may be selected only by a fresh native approach');
invalidates('One-way material overlapping the complete body cancels', (f,q)=>{
  f.s.arena.allRects=[f.rect,[q.x-10,q.feet-200,20,30]];
});
invalidates('Solid body occlusion cancels', (f,q)=>{
  const obstacle=[q.x-10,q.feet-200,20,30];f.s.arena.solidRects=[obstacle];f.s.arena.allRects=[f.rect,obstacle];
});
invalidates('Body occlusion after arrival clears ready permission', (f,q)=>{
  const obstacle=[q.x-10,q.feet-200,20,30];f.s.arena.solidRects=[obstacle];f.s.arena.allRects=[f.rect,obstacle];
},{afterArrival:true});
invalidates('Partial physics-body camera visibility cancels', f=>{f.s.cameras.main.zoom=4;});
invalidates('Rendered body leaving the camera cancels', f=>{
  f.s.boss.getBounds=()=>({x:f.s.boss.body.center.x-2100,y:f.s.boss.body.center.y-250,width:4200,height:500});
});
invalidates('Nearby-player limit remains enforced with a wide camera', f=>{
  f.s.cameras.main.zoom=.1;f.s.player.body.position.x+=2000;f.s.player.body.updateCenter();
});
invalidates('Unstable crate support is not followed', f=>{f.s.crateSprites=[{values:f.rect,hp:100,vy:20}];});
invalidates('Narrowed live row cannot support the full footprint', f=>{f.rect[2]=f.s.boss.body.width-5;});

moving.pursuit.consumeAttackReady();
assert.equal(moving.pursuit.readyPoint,null);
assert.equal(moving.pursuit.readySupport,null);
const shutdown=fixture();begin(shutdown);shutdown.tick();
delete shutdown.s.boss.body;
assert.doesNotThrow(()=>shutdown.pursuit.cancelApproach('shutdown'));
assert.equal(shutdown.pursuit.readySupport,null);
pass('Consumption and shutdown release the retained support without touching a destroyed body');
const paused=fixture(),pausedApproach=begin(paused),pausedBody={...paused.s.boss.body.center};
for(let i=0;i<10;i++)assert.equal(paused.pursuit.prepareAttack(50),false);
assert.equal(paused.pursuit.approach,pausedApproach);
assert.equal(paused.pursuit.approach.at,0,'Frozen encounter clock does not restart travel');
assert.deepEqual(paused.s.boss.body.center,pausedBody,'Frozen encounter clock does not move the Boss');
pass('Original native clock freeze remains intact');
assert.equal(checks.length,15);
console.log('PASS FullPort pursuit moving-support production regression: '+checks.length+' cases.');
