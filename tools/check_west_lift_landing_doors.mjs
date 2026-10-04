import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EventEmitter} from 'node:events';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {advanceLift,selectLiftDirection,callLift,LIFT_DOOR_SECONDS} from '../src/Systems/full-port/LiftMotion.js';
import {LIFT_PIXEL_SCALE} from '../src/Systems/full-port/LiftPresentation.js';
import WestLiftLandingDoors,{westLandingDoorOpen,westLandingDoorOrigin} from '../src/Systems/full-port/WestLiftLandingDoors.js';

const layout=buildFullPort(),geometry=JSON.parse(fs.readFileSync(new URL('../assets/images/rework/full-port/lift-doors/geometry.json',import.meta.url)));
class Image{
 constructor(key){this.key=key;this.visible=true;this.data={};}
 setOrigin(v){this.origin=v;return this;}setScale(v){this.scale=v;return this;}setDepth(v){this.depth=v;return this;}
 setPosition(x,y){Object.assign(this,{x,y});return this;}setVisible(v){this.visible=v;return this;}
 setCrop(x,y,w,h){this.crop={x,y,w,h};return this;}setData(k,v){this.data[k]=v;return this;}destroy(){this.destroyed=true;}
}
const sprites=[],events=new EventEmitter(),lifts=layout.lifts.map(spec=>({...spec,y:spec.ys[0],at:0,phase:'idle',door:0,moving:false,passenger:false}));
const s={layout,art:{reviewGrey:false},cache:{json:{get:()=>geometry}},add:{image:(x,y,key)=>{const sprite=new Image(key);sprites.push(sprite);return sprite;}},events,facilities:{lifts}};
const doors=new WestLiftLandingDoors(s);
assert.deepEqual(doors.landings.map(l=>[l.liftId,l.floor,l.y]),[['west','G',6272],['west','5F',1152],['crown','5F',832],['crown','T',128]]);
assert.equal(sprites.length,12,'Four building doorways, each with two leaves and one frame; no phantom cabin');
for(const l of doors.landings){
 const spec=lifts.find(c=>c.id===l.liftId),g=geometry[spec.w];
 assert.deepEqual(l.origin,westLandingDoorOrigin(spec,g,l.y));
 for(const sprite of [l.left,l.right,l.frame])assert.equal(sprite.scale,LIFT_PIXEL_SCALE,'All native door widths keep the same fixed pixel scale');
 assert.equal(l.open,0);assert(l.left.visible&&l.right.visible&&l.frame.visible);
 assert.equal(l.left.y+(g.floor-g.top)*LIFT_PIXEL_SCALE,l.y,'Door bottom remains exactly on its approved landing line');
}
let checkedFrames=0;
for(const spec of lifts.filter(l=>['west','crown'].includes(l.id))){
 const own=doors.landings.filter(l=>l.liftId===spec.id);
 for(let at=0;at<spec.ys.length;at++){
  Object.assign(spec,{at,y:spec.ys[at],phase:'open',door:1,moving:false,passenger:false,justReleased:false});events.emit('postupdate');
  for(const l of own){assert.equal(l.open,l.y===spec.y?1:0);assert.equal(l.left.visible,l.y!==spec.y);assert.equal(l.right.visible,l.y!==spec.y);}
  assert(selectLiftDirection(spec,at===0?'W':'S'));
  let time=0;
  while(!spec.justReleased&&time<20){
   advanceLift(spec,.02);events.emit('postupdate');
   for(const l of own){
    const expected=spec.moving||Math.abs(spec.y-l.y)>=.01?0:spec.door;
    assert.equal(l.open,expected,'Opening, closing and sealing mirror only the real docked car');
    if(spec.moving||l.y!==spec.y)assert(l.left.visible&&l.right.visible,'An empty landing stays closed throughout travel');
   }
   time+=.02;checkedFrames++;
  }
  assert.equal(spec.phase,'unloading');assert.equal(own.find(l=>l.y===spec.y).open,1);
 }
 // Empty-car remote recall also keeps its departed and non-arrived doors shut.
 Object.assign(spec,{at:0,y:spec.ys[0],phase:'idle',door:0,moving:false,passenger:false,awaitingChoice:false});
 assert(callLift(spec,1));advanceLift(spec,.1);events.emit('postupdate');assert(own.every(l=>l.open===0));
 assert.equal(westLandingDoorOpen({...spec,y:spec.ys[0],door:1,moving:true},spec.ys[0]),0,'A moving car cannot expose a floor opening');
 assert.equal(westLandingDoorOpen(null,spec.ys[0]),0,'Construction before facilities are ready is safely closed');
 assert.equal(westLandingDoorOpen({...spec,moving:false,y:spec.ys[0],door:.5},spec.ys[0]),.5);
 assert.equal(westLandingDoorOpen({...spec,moving:false,y:spec.ys[0]-.1,door:1},spec.ys[0]),0);
}
s.art.reviewGrey=true;events.emit('postupdate');assert(sprites.every(o=>!o.visible),'Pure-grey review retains its existing material visibility policy');
events.emit('shutdown');assert.equal(events.listenerCount('postupdate'),0);assert(sprites.every(o=>o.destroyed),'Scene restart cleans all static landing sprites and listeners');
assert.equal(LIFT_DOOR_SECONDS,.65);
console.log(`PASS four fixed west landing frames / doors; ${checkedFrames} travel frames match real car doors, empty layers stay closed, native scale / landing geometry and scene cleanup unchanged.`);

