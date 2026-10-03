import assert from 'node:assert/strict';
import FullPortPursuit from '../src/Systems/full-port/FullPortPursuit.js';
import ReworkBossArsenal from '../src/Systems/ReworkBossArsenal.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import {COMBAT_ZOOM,centeredCombatView,bossInsideCombatView} from '../src/Systems/CombatView.js';

// Exercise the actual pursuit adapter and actual slash preparation together.
// Render objects are inert; occupancy and strike clipping are production code.
const display = (key) => ({
  key, setDepth(){return this;}, setOrigin(){return this;},
  setScale(){return this;}, setFlipX(){return this;},setAlpha(alpha){this.alpha=alpha;return this;},
  setPosition(x,y){this.x=x;this.y=y;return this;},setText(text){this.text=text;return this;},
  setVisible(value){this.visible=value;return this;},setTint(){return this;},clearTint(){return this;},
  setTintFill(){return this;},setFrame(frame){this.frame=frame;return this;},
  setAngle(){return this;},setRotation(){return this;},setBlendMode(){return this;},
  play(animation){this.animation=animation;return this;},destroy(){this.active=false;}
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

console.log('PASS FullPort pursuit/slash integration: whole-body occupancy, wall contact, zero-length path, both slash directions, blocked spawn, live moved/destroyed cargo and narrow gaps.');

// The reference slash planner keeps solid clipping. Live Boss pursuit now passes
// through terrain without a quantum state; attack preparation is a separate,
// full-body-clear and supported destination gate. Render objects stay inert.
function fixture(rects=[[2500,1000,5000,80]],{width=216.6667,height=325,x=4200,y=837.5}={}){
  const body={width,height,center:{x,y},velocity:{x:0,y:0},
    get x(){return this.center.x-this.width/2;},get y(){return this.center.y-this.height/2;},
    get bottom(){return this.center.y+this.height/2;},get top(){return this.center.y-this.height/2;},
    setVelocity(x,y){this.velocity={x,y};}
  };
  const emitted=[],logs=[],render=[];
  const s={
    add:{graphics:()=>display(),text:()=>display(),sprite:(x,y,key)=>{const o=display(key).setPosition(x,y);render.push(o);return o;}},
    boss:{...display(),x,y,body,setVelocity(x,y){body.setVelocity(x,y);return this;}},
    player:{body:{center:{x:5000,y:965},bottom:1000}},
    arena:{solidRects:rects,platformRects:[],allRects:rects},
    cameras:{main:{width:1920,height:1080,zoom:COMBAT_ZOOM}},scale:{width:1920,height:1080},
    time:{now:0},encounter:{clock:0,energy:{phase:'primary'},log:(kind,data)=>logs.push({kind,...data}),hurt:(source,data)=>logs.push({kind:'player-hit',source,...data})},
    events:{on(){},once(){},emit:(kind,data)=>emitted.push({kind,...data})},
    anims:{exists:()=>true},textures:{exists:()=>true},
    place(actor,x,feet){actor.body.center={x,y:feet-actor.body.height/2};actor.x=x;actor.y=actor.body.center.y;actor.setVelocity(0,0);}
  };
  s.canBossAttack=()=>bossInsideCombatView(body,centeredCombatView(s.player.body.center.x,s.player.body.center.y,s.cameras.main.width,s.cameras.main.height,s.cameras.main.zoom));
  const pursuit=s.bossTraversal=new FullPortPursuit(s);
  const tick=(delta=1000/60)=>{s.encounter.clock+=delta;s.time.now+=delta;return pursuit.prepareAttack(delta);};
  const finish=()=>{for(let i=0;i<180;i++)if(tick())return true;return false;};
  return {s,body,pursuit,tick,finish,emitted,logs,render};
}

const normal=fixture(undefined,{width:84,height:144,x:4500,y:965});
assert.equal(normal.pursuit.blocked(normal.body.center.x,normal.body.center.y),true,'old embedded start overlaps the floor');
for(let i=0;i<120;i++){
  normal.s.time.now+=1000/60;normal.s.encounter.clock+=1000/60;normal.pursuit.update();
  normal.body.center.x+=normal.body.velocity.x/60;normal.body.center.y+=normal.body.velocity.y/60;
}
assert.equal(normal.pursuit.phasing,false,'terrain never creates a quantum state');
assert.equal(normal.s.boss.alpha,1,'ordinary pursuit remains fully visible');
assert(normal.body.bottom<=1000,'feet-following pursuit recovers from the old embedded-floor state');
normal.body.center={x:5150,y:928};normal.pursuit.update();
assert.equal(normal.pursuit.phasing,false);
assert.deepEqual(normal.body.velocity,{x:0,y:0},'standing near player stops ordinary pursuit');
normal.body.center={x:5000,y:927.9};normal.pursuit.update();
assert.equal(normal.pursuit.phasing,false,'sub-pixel target delta cannot create quantum flicker');

normal.body.center={x:4000,y:928};normal.body.setVelocity(0,0);
for(let i=0;i<30;i++)normal.pursuit.update();
assert(Math.abs(Math.hypot(normal.body.velocity.x,normal.body.velocity.y)-1050)<1e-8);
normal.s.encounter.energy.phase='berserk';for(let i=0;i<30;i++)normal.pursuit.update();
assert(Math.abs(Math.hypot(normal.body.velocity.x,normal.body.velocity.y)-2400)<1e-8,'Berserk pursuit retains more than twice normal speed');
normal.s.facilities={playerTurret:{aimLockMs:1001,ray:{unit:[1,0]}}};normal.pursuit.update();
assert.equal(normal.body.velocity.x,0);assert.equal(normal.body.velocity.y,-420,'Sustained aim retains a clear perpendicular evade');
assert.equal(normal.pursuit.phasing,false);
console.log('PASS ordinary pursuit: visible terrain crossing, floor alignment, normal/berserk speed and sustained aim evade.');

const floor=[2500,1000,5000,80],walls=[[4890,650,60,350],[5050,650,60,350]];
const narrow=fixture([floor,...walls],{x:5000,y:837.5});
assert.equal(narrow.pursuit.pursuitTarget().staging,true,'100-unit player gap requires a full-size staging point');
const point=narrow.pursuit.attackPosition();
assert(point,'narrow player gap still has a nearby supported Boss destination');
assert.equal(narrow.pursuit.standingAt(point),true);
assert.equal(narrow.pursuit.blocked(point.x,point.y),false,'destination clears the entire enlarged body');
assert(Math.abs(point.feet-floor[1])<1e-7,'staging feet match the actual supporting floor');
assert(Math.abs(point.x-5000)<1500,'attack destination remains near the player');
assert.equal(narrow.pursuit.standingAt({x:5000,y:837.5,feet:1000}),false,'player-sized gap cannot fit the enlarged Boss');
assert.equal(narrow.pursuit.standingAt({x:4700,y:500,feet:662.5}),false,'a clear floating point is not standable');
assert.equal(narrow.pursuit.prepareAttack(0),false,'approach cannot start a warning on its first frame');
assert(narrow.pursuit.approach,'preparation enters a blue approach state');
assert.equal(narrow.pursuit.phasing,false,'blue approach does not revive a quantum state');
const initialBody={...narrow.body.center},start=narrow.pursuit.approach.at,duration=narrow.pursuit.approach.duration;
for(let i=0;i<3;i++)narrow.pursuit.prepareAttack(50);
assert.deepEqual(narrow.body.center,initialBody,'paused combat clock freezes blue approach even if render updates arrive');
assert.equal(narrow.pursuit.approach.at,start);
assert(Number.isFinite(duration)&&duration>0,'blue approach has a finite travel duration');
narrow.s.encounter.clock=start+duration-1;
assert.equal(narrow.pursuit.prepareAttack(1),false,'moving Boss cannot begin attack warnings');
narrow.s.encounter.clock=start+duration;
assert.equal(narrow.pursuit.prepareAttack(1),false,'arrival still exposes an entity before attacks');
const arrival={...narrow.body.center};
assert.equal(narrow.pursuit.standingAt({x:arrival.x,y:arrival.y,feet:narrow.body.bottom}),true,'arrival uses the full-body-clear supported point');
narrow.s.encounter.clock+=349;
assert.equal(narrow.pursuit.prepareAttack(1),false,'349ms entity reveal cannot start warning');
narrow.s.encounter.clock+=1;
assert.equal(narrow.pursuit.prepareAttack(1),true,'350ms entity reveal unlocks subsequent skill warning');
assert.equal(narrow.s.boss.alpha,1,'ready Boss is a fully visible entity');
assert(narrow.pursuit.readyPoint);
assert.equal(narrow.emitted.filter(e=>e.kind==='player-hit').length,0,'blue approach emits no player contact damage');
assert.equal(narrow.logs.filter(e=>e.kind==='player-hit').length,0,'blue approach never records contact damage');
narrow.pursuit.consumeAttackReady();
assert.equal(narrow.pursuit.readyPoint,null,'new cast consumes its staging cache');
console.log('PASS enlarged Boss narrow Cargo gap: full-body supported destination, paused blue rush, arrival and 350ms reveal before warning, no contact damage.');

// Use allRects, not only solidRects, for final presence: one-way decks may not
// block flight but an attack entity cannot appear embedded in their material.
const platform=fixture([floor]);
platform.s.arena.allRects=[floor,[4650,730,700,35]];
assert.equal(platform.pursuit.standingAt({x:5000,y:837.5,feet:1000}),false,'full attack body cannot overlap a one-way deck');
assert.equal(platform.pursuit.standingAt({x:5000,y:567.5,feet:730}),true,'the same deck supports a clear point on top');

const cargo=[4750,824,500,176],moved=fixture([floor,cargo]);
const cargoPoint={x:5000,y:661.5,feet:824};
assert.equal(moved.pursuit.standingAt(cargoPoint),true,'a sufficiently wide cargo top supports the Boss');
cargo[0]=6000;
assert.equal(moved.pursuit.standingAt(cargoPoint),false,'a moved cargo invalidates old support immediately');
cargo[0]=4750;moved.s.arena.allRects=[floor];moved.s.arena.solidRects=[floor];
assert.equal(moved.pursuit.standingAt(cargoPoint),false,'destroyed cargo invalidates old support without a cached rectangle');
const shortSupport=fixture([[4970,1000,60,40]]);
assert.equal(shortSupport.pursuit.standingAt({x:5000,y:837.5,feet:1000}),false,'a narrow pedestal does not support the complete Boss footprint');
const adjacent=fixture([[4800,1000,200,80],[5000,1000,200,80]]);
assert.equal(adjacent.pursuit.standingAt({x:5000,y:837.5,feet:1000}),true,'adjacent tops jointly support the complete footprint');
const adjacentNarrow=fixture([[4500,1000,180,80],[4680,1000,180,80]],{width:217});
assert(adjacentNarrow.s.arena.allRects.every(r=>r[2]<adjacentNarrow.body.width),'each support piece individually is narrower than the Boss');
const joinedPoint=adjacentNarrow.pursuit.attackPosition();
assert(joinedPoint,'adjacent 180-unit pieces must generate an attack point for a 217-unit Boss');
assert.equal(adjacentNarrow.pursuit.standingAt(joinedPoint),true,'generated point is supported across the merged tops');
assert.equal(adjacentNarrow.finish(),true,'joined short platforms permit blue travel, entity reveal and attack readiness');
console.log('PASS adjoining short platforms generate a valid enlarged-Boss attack destination.');

// A player must not regain the Cargo stall exploit by occupying a location
// where a few fixed offset probes hit pillars despite broad free floor gaps.
const thinPillars=[4280,4520,4700,5000,5300,5480,5720].map(x=>[x,675,5,325]);
const betweenPillars=fixture([[2500,1000,5000,80],...thinPillars],{width:217,height:325});
for(const offset of [-720,-480,-300,0,300,480,720]){
  assert.equal(betweenPillars.pursuit.standingAt({x:5000+offset,y:837.5,feet:1000}),false,'all seven legacy fixed candidates are genuinely obstructed');
}
assert.equal(betweenPillars.pursuit.standingAt({x:4400,y:837.5,feet:1000}),true,'an enlarged body fits the real open gap around 4400');
const freeInterval=betweenPillars.pursuit.attackPosition();
assert(freeInterval,'attack search must find a real free interval when every old fixed offset is blocked');
assert.equal(freeInterval.feet,1000,'free interval uses the actual supporting long floor');
assert.equal(betweenPillars.pursuit.standingAt(freeInterval),true,'chosen interval clears the entire Boss and remains supported and visible');
assert.equal(betweenPillars.finish(),true,'obstructed fixed probes cannot prevent actual attack preparation');
console.log('PASS anti-stall: free floor intervals are found even when all seven old offset probes are blocked.');

const unstableRect=[4450,824,1100,176],unstable=fixture([unstableRect]);
unstable.s.player.body.bottom=824;unstable.s.player.body.center.y=789;
unstable.s.crateSprites=[{values:unstableRect,hp:100,vy:0}];
assert.equal(unstable.pursuit.prepareAttack(0),false);assert(unstable.pursuit.approach);
unstable.s.crateSprites[0].vy=20;
assert.equal(unstable.tick(50),false,'moving cargo cannot become an attack platform');
assert.equal(unstable.pursuit.approach,null,'support motion cancels the already chosen landing');
assert(unstable.logs.some(q=>q.kind==='boss-approach-cancelled'),'invalid landing cancellation is observable');
unstable.s.crateSprites[0].vy=0;unstable.s.crateSprites[0].anchorFlying=true;
assert.equal(unstable.pursuit.attackPosition(),null,'a launched crate cannot support attack staging');
unstable.s.crateSprites[0].anchorFlying=false;unstable.s.crateSprites[0].magneticLocked=true;
assert.equal(unstable.pursuit.attackPosition(),null,'a magnetically controlled crate cannot support staging');
unstable.s.crateSprites[0].magneticLocked=false;unstable.s.crateSprites[0].hp=0;
assert.equal(unstable.pursuit.attackPosition(),null,'destroyed cargo is rejected even before its array is refreshed');

const changedAfterArrival=fixture([floor]);
assert.equal(changedAfterArrival.finish(),true);
assert(changedAfterArrival.pursuit.readyPoint);
changedAfterArrival.s.arena.solidRects=[];changedAfterArrival.s.arena.allRects=[];
assert.equal(changedAfterArrival.tick(),false,'support destruction after reveal removes attack permission');
assert.equal(changedAfterArrival.pursuit.readyPoint,null,'ready cache is revalidated after arrival');

// A wide camera can still show an obsolete landing after the player runs away.
// Distance revalidation must reject it during the reveal wait, not pin the Boss
// there merely because the previous destination remains clear and in view.
const escaping=fixture([[2500,1000,8000,80]]);
assert.equal(escaping.pursuit.prepareAttack(0),false);
const firstApproach=escaping.pursuit.approach;
escaping.s.encounter.clock=firstApproach.at+firstApproach.duration;
assert.equal(escaping.pursuit.prepareAttack(0),false);
const oldLanding={...escaping.pursuit.readyPoint};
assert(escaping.s.encounter.clock<escaping.pursuit.settlingUntil,'test relocates player during the arrival reveal wait');
escaping.s.player.body.center.x=oldLanding.x+1650;
assert.equal(escaping.pursuit.standingAt(oldLanding),true,'old point remains supported, clear and within the wide camera');
assert.equal(escaping.pursuit.nearPlayer(oldLanding),false,'old point is farther than the allowed 1500 units');
assert.equal(escaping.tick(1),false,'escaping player cannot leave a remote landing attack-ready');
assert.equal(escaping.pursuit.readyPoint,null,'stale ready landing is cleared');
assert(escaping.pursuit.approach,'preparation starts a replacement blue travel');
assert.notEqual(escaping.pursuit.approach.to.x,oldLanding.x,'replacement targets a new nearby location');
assert.equal(escaping.pursuit.nearPlayer(escaping.pursuit.approach.to),true);
assert.equal(escaping.pursuit.standingAt(escaping.pursuit.approach.to),true);
escaping.tick(50);
assert.notEqual(escaping.body.center.x,oldLanding.x,'Boss leaves the stale landing instead of remaining pinned');
assert.equal(escaping.finish(),true,'replacement destination can finish travel and reveal normally');
console.log('PASS visible but distant landing is reselected when the player escapes during entity reveal.');

const unsupported=fixture([]);
assert.equal(unsupported.pursuit.attackPosition(),null,'no visible supporting surface yields no attack position');
for(let i=0;i<30;i++)assert.equal(unsupported.tick(),false,'no support cannot unlock an attack');
assert.equal(unsupported.pursuit.readyPoint,null);

const camera=fixture([floor]);
const edge={x:7000,y:837.5,feet:1000};
assert.equal(camera.pursuit.standingAt(edge),false,'camera edge rejects partial-body/inset visibility');
const visible=camera.pursuit.attackPosition();
assert.equal(camera.pursuit.standingAt(visible),true);
camera.s.player.body.center.x+=6000;
assert.equal(camera.pursuit.standingAt(visible),false,'player camera movement invalidates a formerly visible point');
camera.s.player.body.center.x=5000;camera.s.cameras.main.zoom=1.5;
assert.equal(camera.pursuit.standingAt({x:5900,y:837.5,feet:1000}),false,'current zoom governs full-body visibility, not a fixed 0.48');
camera.s.cameras.main.zoom=COMBAT_ZOOM;
camera.s.boss.getBounds=()=>({x:camera.body.center.x-350,y:camera.body.center.y-250,width:700,height:500});
assert.equal(camera.pursuit.standingAt({x:6750,y:837.5,feet:1000}),false,'the entire rendered Boss must be visible, not just its smaller physics body');
console.log('PASS live staging validity: one-way deck occupancy, moved/destroyed cargo support, missing support, moving camera and changed zoom.');

const interrupted=fixture([floor]);
assert.equal(interrupted.pursuit.prepareAttack(0),false);
assert(interrupted.pursuit.approach);
interrupted.pursuit.cancelApproach('environment hit');
assert.equal(interrupted.pursuit.approach,null,'an environment stun cancels unfinished blue travel');
assert.equal(interrupted.pursuit.readyPoint,null);
assert.equal(interrupted.pursuit.phasing,false);
assert.equal(interrupted.s.boss.alpha,1,'cancellation restores the visible Boss');
assert.deepEqual(interrupted.body.velocity,{x:0,y:0});
console.log('PASS blue approach cancellation restores the ordinary visible Boss with no attack-ready cache.');

// Phaser shutdown may destroy Arcade bodies before scene shutdown callbacks.
// Presentation cleanup must not touch that old body or log into the old
// encounter; R/restart otherwise fails while a blue approach is in flight.
const shuttingDown=fixture([floor]);
assert.equal(shuttingDown.pursuit.prepareAttack(0),false);
shuttingDown.tick(50);
const orphanLight=shuttingDown.pursuit.light;
const orphanTrails=shuttingDown.pursuit.trails.map(q=>q.sprite);
assert(orphanLight,'shutdown regression begins with an active blue light');
assert(orphanTrails.length>0,'shutdown regression begins with active blue trails');
delete shuttingDown.s.boss.body;
shuttingDown.s.boss.setVelocity=()=>{throw new Error('destroyed Arcade body accessed during shutdown');};
shuttingDown.s.encounter.log=()=>{throw new Error('old encounter accessed during shutdown');};
assert.doesNotThrow(()=>shuttingDown.pursuit.cancelApproach('shutdown'),'shutdown cleanup must work after Phaser has removed the Boss body');
assert.equal(orphanLight.active,false,'shutdown destroys the orphan blue light');
assert(orphanTrails.every(q=>q.active===false),'shutdown destroys every orphan trail');
assert.equal(shuttingDown.pursuit.light,null);
assert.deepEqual(shuttingDown.pursuit.trails,[]);
assert.equal(shuttingDown.pursuit.approach,null);
assert.equal(shuttingDown.pursuit.readyPoint,null);
console.log('PASS blue approach shutdown cleanup after Arcade body destruction avoids stale body and encounter access.');

// Newly cast skills wait for entity reveal. An already-controlled turret keeps
// its firing lease while the visible caster moves; leaving view or the combat
// phase still ends that permission.
const leasedWeapon=fixture([floor]),lease=leasedWeapon.s.encounter;
lease.scene=leasedWeapon.s;lease.energy.canAttack=true;
const canStart=()=>FullPortEncounter.prototype.canBossAttack.call(lease);
const canContinue=()=>FullPortEncounter.prototype.canBossSustainFire.call(lease);
assert.equal(leasedWeapon.pursuit.prepareAttack(0),false);
assert.equal(canStart(),false,'new skill cannot start during blue approach');
assert.equal(canContinue(),true,'existing visible turret firing lease survives blue approach');
const leaseApproach=leasedWeapon.pursuit.approach;
lease.clock=leaseApproach.at+leaseApproach.duration;leasedWeapon.pursuit.prepareAttack(0);
assert.equal(canStart(),false,'new skill cannot start during 350ms entity reveal');
assert.equal(canContinue(),true,'existing turret firing lease survives entity reveal');
lease.clock+=350;
assert.equal(canStart(),true,'revealed clear Boss can start a new skill');
leasedWeapon.s.player.body.center.x+=6000;
assert.equal(canContinue(),false,'existing turret does not gain permission for an offscreen caster');
leasedWeapon.s.player.body.center.x-=6000;lease.energy.canAttack=false;
assert.equal(canContinue(),false,'existing turret permission respects noncombat energy phases');
lease.energy.canAttack=true;leasedWeapon.s.inspection=true;
assert.equal(canContinue(),false,'existing turret permission respects inspection');
console.log('PASS encounter separates new-skill blue/reveal gate from existing visible turret firing lease.');
