import assert from 'node:assert/strict';
import fs from 'node:fs';
import {liftOpenPocket,blockedShaftRects} from '../src/Systems/full-port/WestLiftShaftGuard.js';
import BlinkAbility from '../src/PlayerAbilities/BlinkAbility.js';
import DirectionalDash from '../src/PlayerAbilities/DirectionalDash.js';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';

globalThis.Phaser={Math:{Clamp:(value,min,max)=>Math.max(min,Math.min(max,value))}};
const native=JSON.parse(fs.readFileSync(new URL('../assets/images/rework/full-port/lift-doors/geometry.json',import.meta.url)));
const layout=buildFullPort();
assert(Array.isArray(layout.liftShafts),'Formal west layout must expose the shaft guard data');
const shafts=layout.liftShafts.map(sh=>({...sh,ys:layout.lifts.find(l=>l.id===sh.liftId).ys}));
const point=(rects,x,y)=>rects.some(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
for(const shaft of shafts){
 const lift={id:shaft.liftId,x:shaft.x,w:shaft.w,ys:shaft.ys,at:0,y:shaft.ys[0],phase:'idle',door:0,passenger:false,moving:false,view:{g:native[shaft.w]}};
 for(const phase of ['idle','calling','closing','riding','opening','sealing']){
  const l={...lift,phase,door:phase==='opening'?.95:0};
  assert.equal(liftOpenPocket(shaft,l),null);
  const blocked=blockedShaftRects(shaft,l);
  assert(point(blocked,shaft.x+shaft.w/2,shaft.y+100),'Closed / moving shafts reject an interior destination');
  assert(point(blocked,shaft.x+shaft.w/2,l.y-35),'Closed door rejects the passenger position');
 }
 for(const y of shaft.ys){
  const l={...lift,y,phase:'open',door:1},p=liftOpenPocket(shaft,l);
  assert(p&&p.w>34&&p.h>70,'Fully open car fits a real player body');
  const blocked=blockedShaftRects(shaft,l);
  assert.equal(point(blocked,l.x+l.w/2,y-35),false,'Open docked car admits boarding');
  assert(point(blocked,l.x+l.w/2,y+5),'The car floor cannot be dropped through into an empty shaft');
  if(p.y>shaft.y)assert(point(blocked,l.x+l.w/2,p.y-5),'Upward dash cannot escape through the car roof');
  assert.equal(point(blocked,shaft.doorSide==='right'?shaft.x+shaft.w-1:shaft.x+1,y-35),false,'Side doorway provides ordinary A/D access');
 }
 assert.equal(liftOpenPocket(shaft,{...lift,phase:'open',door:1,y:lift.y-300}),null,'Off-stop car never exposes an opening');
 assert.equal(liftOpenPocket(shaft,{...lift,phase:'unloading',door:1,passenger:true}),null,'Passenger motion does not expose free shaft space');

 let current={...lift},rects=blockedShaftRects(shaft,current);
 const scene={map:{widthInPixels:32768,heightInPixels:8192},isSolidAtWorld:(x,y)=>point(rects,x,y),isBlockingSolidAtWorld:(x,y)=>point(rects,x,y)};
 const blink=new BlinkAbility(scene,null,{},()=>{});
 const deepY=(shaft.y+shaft.y+shaft.h)/2;
 assert.equal(blink.findSafeBlinkPoint(shaft.x+shaft.w/2,deepY),null,'Real Blink landing search rejects a deep empty shaft');
 const actor={x:shaft.doorSide==='right'?shaft.x+shaft.w+120:shaft.x-120,y:lift.y-15};
 const dash=new DirectionalDash(scene,actor,{},()=>{}),direction=shaft.doorSide==='right'?-1:1;
 const target=dash.findSafeDashTarget(direction,0,720);
 assert(!point(rects,target.x,target.y-35),'Real directional Dash scanner stops outside a closed shaft');
 current={...lift,phase:'open',door:1};rects=blockedShaftRects(shaft,current);
 assert(blink.findSafeBlinkPoint(lift.x+lift.w/2,lift.y-70),'Real Blink search can land in an open car');
 actor.x=lift.x+lift.w/2;actor.y=lift.y-35;
 const down=dash.findSafeDashTarget(0,1,450);
 assert(down.y<=actor.y,'Downward Dash cannot enter empty shaft below the car');
}
{
 assert.equal(layout.liftShafts.length,2);
 const west=layout.lifts.find(l=>l.id==='west'),crown=layout.lifts.find(l=>l.id==='crown'),ws=shafts.find(s=>s.liftId==='west'),cs=shafts.find(s=>s.liftId==='crown');
 assert.deepEqual([west.x,west.w,...west.ys,west.callX],[400,480,6272,1152,960],'Approved lower lift envelope');
 assert.deepEqual([crown.x,crown.w,...crown.ys,crown.callX],[580,300,832,128,960],'The stacked crown low stop is 832, not the 1152 storey line');
 assert.equal(west.x+west.w,crown.x+crown.w,'The stacked front facades share x880');assert.equal(ws.y,832);assert.equal(cs.y,0);assert.equal(cs.h,856);assert.equal(Math.min(ws.y+ws.h,cs.y+cs.h)-Math.max(ws.y,cs.y),24,'Only the 24-height divider overlaps');
 assert(layout.solids.some(r=>r.name==='west shaft cap'&&r.x===360&&r.y===832&&r.w===560&&r.h===24),'Real solid divider caps the lower shaft');
 assert(layout.solids.some(r=>r.name==='crown shaft bottom seal'&&r.x===880&&r.y===832&&r.w===40&&r.h===24),'The shared side seam has a real bottom seal');
 for(const openWest of [false,true])for(const openCrown of [false,true]){
  const model=(l,open)=>({...l,y:l.id==='west'?Math.min(...l.ys):Math.max(...l.ys),phase:open?'open':'idle',door:open?1:0,passenger:false,moving:false,view:{g:native[l.w]}});
  const blocked=[...blockedShaftRects(ws,model(west,openWest)),...blockedShaftRects(cs,model(crown,openCrown))];
  for(let x=590;x<880;x+=12)assert(point(blocked,x,844),'The adjacent divider stays forbidden even with both formal doors open');
 }

 assert.deepEqual(layout.lifts.find(l=>l.id==='west').stops,['G','5F']);
 for(const shaft of layout.liftShafts)assert(layout.lifts.some(l=>l.id===shaft.liftId),'Every shaft resolves to its live lift');
}
const arena=Object.create(FullPortArena.prototype);arena.scene={westLiftShaftGuard:{blocksPoint:()=>true,blocksArea:()=>true}};arena.solidRects=[];arena.platformRects=[];arena.sync();
assert(arena.isBlockingSolidAtWorld(640,3000));assert.equal(arena.isPlayerAreaEmptyAt(640,3000),false);
assert.deepEqual(arena.allRects,[],'Player guard never pollutes Boss / weapon terrain rectangles');
console.log('PASS west / crown closed-shaft blockers, open-car pockets, hard floor / roof, actual Dash scanner and Blink landing search; other terrain remains unchanged.');
