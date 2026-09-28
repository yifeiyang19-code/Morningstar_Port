import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

// Exercise the sample's actual fixed-step simulation without a browser or mock physics.
const source=fs.readFileSync('docs/map-rework/cargo-material-sample.js','utf8');
const config=fs.readFileSync('src/PlayerAbilities/PlayerAbilityConfig.js','utf8').replace('export default PlayerAbilityConfig;','');
const element={addEventListener(){},setAttribute(){},getContext(){return {};},style:{}};
const sandbox={document:{querySelector:()=>element,querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},ResizeObserver:class{observe(){}},requestAnimationFrame(){},console};
vm.createContext(sandbox);
vm.runInContext(config+'\nconst movement=PlayerAbilityConfig;\n'+source.replace(/^import .*;\s*/,'').replace(/init\(\)\.catch[^\n]+/,'')+`
globalThis.test={images,buildLayout,player,state,reset,drop,collisionRects,body,overlaps,containers,atlas,suspended,grabRect,canOperate,
 step(dir=0,jump=false,operate=false){keys.clear();if(operate)keys.add('KeyE');if(dir)keys.add(dir>0?'KeyD':'KeyA');jumpQueued=jump;tick(1/120);},
 snapshot(){return JSON.parse(JSON.stringify({player,state}));},
 restore(v){Object.assign(player,v.player);Object.assign(state,v.state);keys.clear();jumpQueued=false;}
};`,sandbox);
const t=sandbox.test;
const manifest=JSON.parse(fs.readFileSync('assets/images/rework/cargo-sample/manifest.json','utf8'));
for(const f of manifest.files)if(f.width)t.images[f.file.replace('.png','')]={width:f.width,height:f.height};
t.buildLayout();t.reset();
for(const b of t.containers){
 const [,,w,h]=t.atlas[b.color];
 assert.ok(Math.abs(b.w/b.h-w/h)<1e-9,`${b.id}: stretched cargo face`);
 assert.ok(b.x>=0&&b.x+b.w<=4480,`${b.id}: outside world`);
}
for(let i=0;i<t.containers.length;i++)for(let j=i+1;j<t.containers.length;j++)
 assert.equal(t.overlaps(t.containers[i],t.containers[j]),false,`${t.containers[i].id} intersects ${t.containers[j].id}`);
assert.ok(Math.abs(t.suspended().w/t.suspended().h-439/252)<1e-9);
const route=[['lower-west',408],['lower-blue',912],['lower-west',1680],['middle-foot',1580],['right-step',2200],['middle-turn',2000],['middle-blue',1936],['upper-turn',1830],['upper-right',1760],['tower-blue',2150],['gantry',2800]];
const results=[];
for(const [surface,x] of route){
 const start=t.snapshot();let found;
 search:for(const delay of [0,.15,.3,.45,.6])for(const second of [-1,.2,.4,.55,.7,.85]){
  t.restore(start);let airborne=false;
  for(let i=0;i<480;i++){
   const dir=i/120<delay?0:Math.abs(t.player.x-x)>2?Math.sign(x-t.player.x):0;
   t.step(dir,i===0||(second>=0&&i===Math.round(second*120)));
   if(!t.player.grounded)airborne=true;
   if(airborne&&t.player.grounded){if(t.player.surface===surface){found={surface,x:t.player.x,y:t.player.y,delay,second};break search;}break;}
  }
 }
 assert.ok(found,`No jump to ${surface} from ${JSON.stringify(start.player)}`);
 for(let i=0;i<400&&Math.abs(t.player.x-x)>2;i++)t.step(Math.sign(x-t.player.x));
 assert.equal(t.player.surface,surface,`Cannot walk along ${surface} to ${x}`);
 found.x=t.player.x;
 for(const solid of t.collisionRects())assert.equal(t.overlaps(t.body(),solid),false,`Body overlaps ${solid.id}`);
 results.push(found);
}
assert.equal(t.player.checkpoint,true);

// Stable release phase isolates damage/landing from the new lateral swing trajectory.
t.reset();Object.assign(t.state,{swingAngle:0,swingVelocity:0});t.drop();for(let i=0;i<600;i++)t.step();
assert.equal(t.state.drop,'landed');assert.equal(t.state.dropY,2688-256);assert.equal(t.state.bossHit,true);
assert.ok(t.collisionRects().some(r=>r.id==='load'));
t.reset();Object.assign(t.state,{swingAngle:0,swingVelocity:0});Object.assign(t.player,{x:3488,y:2688});t.drop();for(let i=0;i<600;i++)t.step();
assert.equal(t.player.x,240);assert.ok(t.state.hitAt>0);

// Board using the real neighboring crate and ordinary jump input.
let boarded=false,boardTiming;
for(const second of [-1,.25,.4,.55,.7]){
 t.reset();Object.assign(t.player,{x:2840,y:1376,grounded:true,surface:'crane-mid'});
 for(let i=0;i<480;i++){
  const g=t.grabRect(),target=g.x+g.w/2;
  t.step(Math.abs(target-t.player.x)>2?Math.sign(target-t.player.x):0,i===0||(second>=0&&i===Math.round(second*120)));
  if(t.player.grounded&&t.player.surface==='grab'){boarded=true;boardTiming=second;break;}
  if(i>2&&t.player.grounded)break;
 }
 if(boarded)break;
}
assert.ok(boarded,'Cannot board the stronger moving claw');
function stand(fraction=.5){const g=t.grabRect();Object.assign(t.player,{x:g.x+g.w*fraction,y:g.y,surface:'grab',grounded:true,vy:0,vx:0,airCarryVx:0,slipVx:0});}
t.reset();stand();const center=t.snapshot(),initialOffset=t.player.x-t.grabRect().x;
let minX=Infinity,maxX=-Infinity,relativeTravel=0;
for(let i=0;i<1200;i++){
 t.step();const g=t.grabRect();minX=Math.min(minX,g.x);maxX=Math.max(maxX,g.x);
 if(t.player.surface==='grab'){assert.ok(Math.abs(t.player.y-g.y)<1e-7);relativeTravel=Math.max(relativeTravel,Math.abs(t.player.x-g.x-initialOffset));}
}
assert.ok(maxX-minX>200,'Sway is not substantially stronger');assert.ok(relativeTravel>40,'Player remains glued to the deck');
// Control lock removes intentional input but must leave inertial slipping intact.
t.restore(center);for(let i=0;i<360;i++)t.step(0,false,true);const idleOperation=t.snapshot();
t.restore(center);for(let i=0;i<360;i++)t.step(1,true,true);
assert.ok(Math.abs(t.player.x-idleOperation.player.x)<1e-7);assert.equal(t.player.grounded,true);assert.equal(t.player.jumps,0);
assert.ok(Math.abs(t.state.releaseProgress-3)<1e-7);assert.equal(t.state.drop,'suspended');
const retained=t.state.releaseProgress;t.step(1,true);
assert.equal(t.state.operating,false);assert.equal(t.player.grounded,false);assert.equal(t.state.releaseProgress,retained);
assert.ok(Math.abs(t.player.airCarryVx)>1,'Jump lost carried/sliding momentum');
for(let i=0;i<10;i++)t.step(0,false,true);assert.equal(t.state.releaseProgress,retained);
// Ordinary edge stance must slide out without directional or jump input.
t.reset();stand(.85);let interruptedAt=null,slippedAt=null,saved;
for(let i=0;i<720;i++){
 const before=t.state.releaseProgress;t.step(0,false,true);
 if(t.state.operationBlocked&&interruptedAt===null){interruptedAt=i/120;saved=before;assert.equal(t.state.releaseProgress,before,'Exit tick still added work');assert.equal(t.state.operating,false);}
 if(t.player.surface!=='grab'&&slippedAt===null)slippedAt=i/120;
 if(interruptedAt!==null)assert.equal(t.state.releaseProgress,saved,'Held E continued work after forced stop');
}
assert.ok(interruptedAt!==null&&slippedAt!==null,'No slip-off occurred');assert.equal(t.state.drop,'suspended');
// Even re-entering while still holding E cannot silently restart the operation.
stand();t.step(0,false,true);assert.equal(t.state.operating,false);assert.equal(t.state.releaseProgress,saved);
t.step();t.step(0,false,true);assert.ok(t.state.releaseProgress>saved);assert.equal(t.state.operating,true);
// Range is geometric, not just a stale grounded/surface flag.
t.reset();stand();t.player.x=t.grabRect().x+t.grabRect().w+30;t.step(0,false,true);assert.equal(t.state.releaseProgress,0);
// Sliding out on the completion tick must not release the load.
t.reset();stand();const edge=t.grabRect();t.player.x=edge.x+edge.w-12.1;t.player.slipVx=160;t.state.releaseProgress=15-1/240;
const almost=t.state.releaseProgress;t.step(0,false,true);assert.equal(t.state.drop,'suspended');assert.equal(t.state.releaseProgress,almost);assert.equal(t.state.operating,false);
// Eight seconds no longer suffices; interrupted progress can complete at the console.
t.reset();Object.assign(t.player,{x:3134,y:2688,surface:'ground',grounded:true});
for(let i=0;i<960;i++)t.step(1,true,true);
assert.equal(t.state.drop,'suspended');assert.ok(Math.abs(t.state.releaseProgress-8)<1e-7);assert.equal(t.player.x,3134);
t.step();const partial=t.state.releaseProgress;
Object.assign(t.player,{x:240,y:2688,surface:'ground',grounded:true});for(let i=0;i<120;i++)t.step(0,false,true);
assert.equal(t.state.releaseProgress,partial);
Object.assign(t.player,{x:3134});for(let i=0;i<840;i++)t.step(-1,true,true);
assert.equal(t.state.releaseProgress,15);assert.equal(t.state.drop,'warning');assert.equal(t.player.x,3134);
for(let i=0;i<600;i++)t.step();assert.equal(t.state.drop,'landed');
// A good center stance remains usable; after release the empty claw still supports and sways.
t.restore(center);for(let i=0;i<1800;i++)t.step(0,false,true);
assert.equal(t.state.releaseProgress,15);assert.equal(t.state.drop,'warning');
for(let i=0;i<600;i++){t.step();assert.equal(t.player.surface,'grab');}
assert.equal(t.state.drop,'landed');const emptyX=t.grabRect().x;
for(let i=0;i<240;i++)t.step();assert.ok(Math.abs(t.grabRect().x-emptyX)>40);
t.reset();assert.equal(t.state.releaseProgress,0);assert.equal(t.state.operationBlocked,false);assert.equal(t.player.slipVx,0);
const report={result:'pass',cargoCount:t.containers.length,route:results,hoist:{boardSecondJump:boardTiming,tenSecondSwingTravel:maxX-minX,relativeSlipTravel:relativeTravel,edgeInterruptSeconds:interruptedAt,edgeFallSeconds:slippedAt,releaseSeconds:15},checks:['Cargo source proportions, no overlaps, continuous entry-to-gantry route','Falling cargo hits player/Boss, lands and becomes solid','Stronger claw remains reachable from adjacent cargo','Large swing produces real relative sliding and natural edge fall','Operation blocks walking/jumping but preserves physical sliding','Same-tick geometric exit interrupts progress, including completion tick','Holding E after forced interruption cannot restart until released','15 seconds cumulative operation; interruption and distance preserve progress','Center stance can complete release; empty claw remains walkable and moving','Reset clears progress, input latch and slide velocity'],limits:'Standalone sample simulation; Boss remains a scale/damage target, not full AI.'};
fs.writeFileSync('docs/map-rework/Cargo-material-checks.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));

