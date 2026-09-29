import assert from 'node:assert/strict';
import FullPortPursuit from '../src/Systems/full-port/FullPortPursuit.js';
import ReworkBossArsenal from '../src/Systems/ReworkBossArsenal.js';

// Exercise the actual pursuit adapter and actual slash preparation together.
// Render objects are inert; occupancy and strike clipping are production code.
const display = (key) => ({
  key, setDepth(){return this;}, setOrigin(){return this;},
  setScale(){return this;}, setFlipX(){return this;},setAlpha(){return this;},
  setPosition(){return this;},setText(){return this;},play(){return this;}
});
const scene = {
  add:{graphics:()=>display(),text:()=>display(),sprite:(x,y,key)=>display(key)},
  boss:{body:{width:84,height:144}},
  player:{body:{center:{x:500},bottom:500}},
  arena:{solidRects:[],platformRects:[[0,390,1000,10]]}
};
scene.bossTraversal = new FullPortPursuit(scene);
const planner = scene.bossTraversal.planner;
const events=[];
const arsenal=Object.assign(Object.create(ReworkBossArsenal.prototype),{
  s:scene,e:{log:(kind,data)=>events.push({kind,...data})},objects:[]
});

assert.equal(typeof planner.clearAt,'function','FullPort slash planner needs clearAt');
assert.equal(planner.clearAt(330,400),true,'one-way platforms do not block flight');
scene.arena.solidRects=[[400,300,20,200]];
assert.equal(planner.clearAt(360,400),false,'whole body clips wall even when center is outside');
assert.equal(planner.clearAt(358,400),true,'touching the wall without overlap is clear');
assert.equal(planner.clearSegment({x:330,y:400},{x:500,y:400}),false);
assert.equal(planner.clearSegment({x:360,y:400},{x:360,y:400}),false,'zero-length paths still check occupancy');
const right=arsenal.prepareStrike({slashDir:1},0);
assert.equal(right.skipped,undefined);
assert.equal(right.mech.key,'purple_melee_original');
assert.equal(right.ex,354,'rightward slash stops at last clear 6-unit sample');
assert.equal(planner.clearAt(right.ex,right.sy),true);
assert.equal(planner.clearAt(right.ex+6,right.sy),false);

scene.arena.solidRects=[[570,300,20,200]];
const left=arsenal.prepareStrike({slashDir:-1},1);
assert.equal(left.mech.key,'green_melee_original');
assert.equal(left.ex,634,'leftward slash uses the same body clearance');
assert.equal(planner.clearAt(left.ex-6,left.sy),false);

scene.arena.solidRects=[[300,300,100,200]];
const count=arsenal.objects.length;
assert.deepEqual(arsenal.prepareStrike({slashDir:1},2),{skipped:true,index:2});
assert.equal(arsenal.objects.length,count,'blocked spawn produces no mech');
assert.equal(events.at(-1).kind,'slash-no-space');

// Facilities replace arrays when gates open or cargo breaks, and mutate a
// rectangle while cargo moves. Neither operation may leave cached clearance.
scene.arena.solidRects=[];
const open=arsenal.prepareStrike({slashDir:1},3);
assert.equal(open.skipped,undefined);
assert.equal(open.ex,600,'open lane uses full existing strike range');
assert.equal(planner.clearSegment({x:330,y:400},{x:500,y:400}),true);
const crate=[300,300,100,200];scene.arena.solidRects=[crate];
assert.equal(planner.clearAt(330,400),false);
crate[0]=800;
assert.equal(planner.clearAt(330,400),true,'moved cargo immediately frees the point');
scene.arena.solidRects=[[300,300,20,200],[400,300,20,200]];
assert.equal(planner.clearAt(360,400),false,'80-unit gap cannot fit an 84-unit body');

// A taller boss following a player on a floor must remain above that floor.
// Start from the old center-following failure state, embedded in the floor,
// and run real pursuit updates + velocity integration until materialization.
const body={width:84,height:144,center:{x:650,y:965},velocity:{x:0,y:0},
  get bottom(){return this.center.y+this.height/2;},get top(){return this.center.y-this.height/2;},
  setVelocity(x,y){this.velocity={x,y};}
};
scene.boss={...display(),body};scene.time={now:0};
scene.player.body={center:{x:500,y:965},bottom:1000};
scene.arena.solidRects=[[0,1000,2000,80]];scene.arena.allRects=scene.arena.solidRects;
assert.equal(scene.bossTraversal.blocked(body.center.x,body.center.y),true);
for(let i=0;i<120;i++){
  scene.time.now+=1000/60;scene.bossTraversal.update();
  body.center.x+=body.velocity.x/60;body.center.y+=body.velocity.y/60;
}
assert.equal(scene.bossTraversal.phasing,false,'embedded pursuit must recover and permit attacks');
assert(body.bottom<=1000,'feet must stay above the floor');
body.center={x:650,y:928};scene.bossTraversal.update();
assert.equal(scene.bossTraversal.phasing,false,'standing near player must remain materialized');
assert.deepEqual(body.velocity,{x:0,y:0});
// A sub-pixel target delta must not turn into a 90-unit probe into the floor.
body.center={x:500,y:927.9};scene.bossTraversal.update();
assert.equal(scene.bossTraversal.phasing,false,'near-target probe cannot overshoot into the floor');
console.log('PASS FullPort pursuit/slash integration: whole-body occupancy, wall contact, zero-length path, both slash directions, blocked spawn, live moved/destroyed cargo and narrow gaps.');
console.log('PASS pursuit feet alignment: recovers from floor overlap, permits grounded attacks and avoids near-target probe overshoot.');
scene.encounter={energy:{phase:'primary'}};body.center={x:1000,y:928};body.setVelocity(0,0);
for(let i=0;i<30;i++)scene.bossTraversal.update();
assert(Math.abs(Math.hypot(body.velocity.x,body.velocity.y)-1050)<1e-8);
scene.encounter.energy.phase='berserk';for(let i=0;i<30;i++)scene.bossTraversal.update();
assert(Math.abs(Math.hypot(body.velocity.x,body.velocity.y)-2400)<1e-8,'Berserk pursuit exceeds twice normal speed');
scene.facilities={playerTurret:{aimLockMs:1001,ray:{unit:[1,0]}}};scene.bossTraversal.update();
assert.equal(body.velocity.x,0);assert.equal(body.velocity.y,-420,'Sustained aim causes an unobstructed perpendicular evade');
assert.equal(scene.bossTraversal.phasing,false,'Evade must not phase through terrain');
console.log('PASS berserk pursuit speed and sustained aim evasion.');
scene.facilities=null;scene.encounter.energy.phase='primary';
body.width=216.6667;body.height=325;body.center={x:500,y:837.5};body.setVelocity(0,0);
scene.arena.solidRects=[[0,1000,2000,80],[390,650,60,350],[550,650,60,350]];
scene.arena.allRects=scene.arena.solidRects;
assert.equal(scene.bossTraversal.pursuitTarget().staging,true,'100-unit player gap requires a full-size staging position');
for(let i=0;i<180;i++){
  scene.time.now+=1000/60;scene.bossTraversal.update();
  body.center.x+=body.velocity.x/60;body.center.y+=body.velocity.y/60;
}
assert.equal(scene.bossTraversal.phasing,false,'large Boss must emerge beside a narrow player gap');
assert.equal(scene.bossTraversal.blocked(body.center.x,body.center.y),false);
assert(body.bottom<=1000,'staging preserves floor clearance');
console.log('PASS enlarged Boss exits narrow cargo gap and materializes at a clear staging position.');
