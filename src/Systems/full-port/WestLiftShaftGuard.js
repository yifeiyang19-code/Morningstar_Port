import {LIFT_PIXEL_SCALE} from './LiftPresentation.js';

const overlaps=(a,b,epsilon=0)=>a.x+a.w>b.x+epsilon&&a.x<b.x+b.w-epsilon&&a.y+a.h>b.y+epsilon&&a.y<b.y+b.h-epsilon;
const contains=(r,x,y)=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;

// Only the docked, fully open car is an accessible pocket. The side doorway
// extends to the shaft edge, so its jamb never prevents ordinary A/D boarding.
export function liftOpenPocket(shaft,lift){
 if(!lift||lift.passenger||lift.moving||lift.door!==1||!['open','unloading'].includes(lift.phase))return null;
 if(!lift.ys.some(y=>Math.abs(y-lift.y)<.01))return null;
 const g=lift.view?.g;if(!g)return null;
 const k=LIFT_PIXEL_SCALE,origin=lift.x+(lift.w-g.width*k)/2;
 let left=origin+g.left*k,right=origin+g.right*k;
 if(shaft.doorSide==='left')left=shaft.x;
 else if(shaft.doorSide==='right')right=shaft.x+shaft.w;
 const top=Math.max(shaft.y,lift.y-(g.floor-g.top)*k),bottom=Math.min(shaft.y+shaft.h,lift.y);
 left=Math.max(shaft.x,left);right=Math.min(shaft.x+shaft.w,right);
 return right>left&&bottom>top?{x:left,y:top,w:right-left,h:bottom-top}:null;
}

export function blockedShaftRects(shaft,lift){
 const p=liftOpenPocket(shaft,lift);if(!p)return [{x:shaft.x,y:shaft.y,w:shaft.w,h:shaft.h}];
 const rects=[
  {x:shaft.x,y:shaft.y,w:shaft.w,h:p.y-shaft.y},
  {x:shaft.x,y:p.y+p.h,w:shaft.w,h:shaft.y+shaft.h-p.y-p.h},
  {x:shaft.x,y:p.y,w:p.x-shaft.x,h:p.h},
  {x:p.x+p.w,y:p.y,w:shaft.x+shaft.w-p.x-p.w,h:p.h}
 ];
 return rects.filter(r=>r.w>0&&r.h>0);
}

// These blockers belong exclusively to the player. They are deliberately absent
// from terrain arrays used by Boss attacks, steam, projectiles and navigation.
export default class WestLiftShaftGuard{
 constructor(scene,lifts){
  this.s=scene;this.lifts=lifts;this.shafts=scene.layout.liftShafts||[];this.blocked=[];this.bodies=[];this.lastSafe=null;this.signature='';
  this.group=scene.physics.add.staticGroup();
  this.collider=scene.physics.add.collider(scene.player,this.group);
  this.update();
  const world=scene.physics.world;this.onStep=()=>this.enforce();world.on('worldstep',this.onStep);
  scene.events.once('shutdown',()=>{
   world.off('worldstep',this.onStep);if(this.collider?.world)this.collider.destroy();this.clearBodies();if(this.group?.children)this.group.destroy();
   if(scene.westLiftShaftGuard===this)scene.westLiftShaftGuard=null;
  });
 }
 model(shaft){return this.lifts.find(l=>l.id===shaft.liftId);}
 clearBodies(){const previous=new Set(this.bodies);this.s.collisionDebugBodies=this.s.collisionDebugBodies.filter(o=>!previous.has(o));if(this.group?.children)this.group.clear(true,true);this.bodies=[];}
 update(){
  this.blocked=this.shafts.flatMap(shaft=>blockedShaftRects(shaft,this.model(shaft)));
  const signature=JSON.stringify(this.blocked);
  if(signature!==this.signature){
   this.signature=signature;this.clearBodies();
   this.bodies=this.blocked.map((r,i)=>this.s.arena.createStaticRect('west player shaft guard '+i,r.x,r.y,r.w,r.h,this.group,{kind:'solid'}));
  }
  this.enforce();
 }
 blocksPoint(x,y){return this.blocked.some(r=>contains(r,x,y));}
 blocksArea(x,y,radiusX=18,radiusY=34){
  const body={x:x-radiusX,y:y-radiusY,w:radiusX*2,h:radiusY*2};
  return this.blocked.some(r=>overlaps(body,r,.5));
 }
 enforce(){
  const s=this.s,p=s.player,b=p?.body;if(!b?.enable||s.exporting||s.overviewOpen)return;
  const body={x:b.left,y:b.top,w:b.width,h:b.height};
  if(!this.blocked.some(r=>overlaps(body,r,.75))){this.lastSafe={x:p.x,y:p.y,cx:b.center.x,cy:b.center.y};return;}
  // A collision or an interrupted door transition must never strand an actor
  // in empty shaft space. Normal walking is resolved by the player-only bodies;
  // this is a final guard for tweened motion, knockback and a lost-power door.
  s.playerController?.directionalDash?.interrupt();s.playerController?.blinkAbility?.interrupt();s.playerController?.movement?.cancelJumpBurst();s.ramps?.reset();
  const safe=this.lastSafe;
  if(safe&&!this.blocksArea(safe.cx,safe.cy,b.halfWidth,b.halfHeight)&&Math.hypot(safe.cx-b.center.x,safe.cy-b.center.y)<240){
   p.setPosition(safe.x,safe.y);b.reset(p.x,p.y);b.updateFromGameObject();b.setVelocity(0,0);return;
  }
  const shaft=this.shafts.find(r=>overlaps(body,r)),lift=shaft&&this.model(shaft);if(!shaft||!lift)return;
  const feet=lift.ys.reduce((a,y)=>Math.abs(y-b.bottom)<Math.abs(a-b.bottom)?y:a,lift.ys[0]);
  const x=shaft.doorSide==='left'?shaft.x-b.halfWidth-48:shaft.x+shaft.w+b.halfWidth+48;
  s.place(p,x,feet);this.lastSafe={x:p.x,y:p.y,cx:b.center.x,cy:b.center.y};
 }
}
