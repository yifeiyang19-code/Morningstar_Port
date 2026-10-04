import assert from 'node:assert/strict';
import fs from 'node:fs';
import LiftPresentation,{liftDoorPanels,LIFT_PIXEL_SCALE} from '../src/Systems/full-port/LiftPresentation.js';
const specs=JSON.parse(fs.readFileSync(new URL('../assets/images/rework/full-port/lift-doors/geometry.json',import.meta.url)));
for(const [width,g] of Object.entries(specs)){
 assert(Math.abs(g.width*LIFT_PIXEL_SCALE-Number(width))<=1,'No geometry resize to fit art');
 for(let i=0;i<=100;i++){
  const [a,b]=liftDoorPanels(g,i/100),left=a.x+a.cropX,right=b.x+b.width;
  assert.equal(left,g.left);assert.equal(right,g.right);
  assert(a.width>=0&&b.width>=0);
  if(i===0)assert(a.x+a.width>=b.x,'Closed panels overlap; no centre gap');
  if(i===100)assert.equal(a.width+b.width,0,'Open door leaves the whole aperture clear');
 }
}
console.log('PASS all 3 lift sizes: closed seam, aligned jambs, 101 opening steps, fully open aperture, fixed 25/12 pixel scale.');
{
 const image=()=>({setOrigin(){return this;},setScale(){return this;},setDepth(d){this.depth=d;return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setVisible(v){this.visible=v;return this;},setCrop(x,y,w,h){this.crop={x,y,w,h};return this;}});
 const player={depth:20,visible:true,anims:{isPaused:false,pause(){this.isPaused=true;},resume(){this.isPaused=false;}}};
 const fsm={actionLayer:'none',requestMovement(state){this.movementLayer=state;}};
 const s={cache:{json:{get:()=>specs}},add:{image},player,playerController:{animationStateMachine:fsm}};
 const l={x:2770,y:2560,w:300,door:1,passenger:false},v=new LiftPresentation(s,l);
 assert(!v.left.visible&&!v.right.visible,'Open door never covers boarding');
 l.passenger=true;l.door=0;v.update();
 assert.equal(fsm.movementLayer,'idle');assert(player.anims.isPaused);assert(player.visible,'Occlusion must come from the opaque front doors, not hiding the player');
 assert(v.left.depth>player.depth&&v.frame.depth>v.left.depth);
 assert.equal(v.left.y+(specs[300].floor-specs[300].top)*LIFT_PIXEL_SCALE,l.y,'Door reaches the physical floor');
 l.y=128;v.update();assert(player.anims.isPaused);
 l.passenger=false;l.door=1;v.update();assert(!player.anims.isPaused);assert(!v.left.visible&&!v.right.visible);
}
console.log('PASS passenger idle/pause during transit, true foreground occlusion, threshold/physical-floor alignment, open visibility and resumed animation after exit.');
