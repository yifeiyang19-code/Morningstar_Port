import {LIFT_PIXEL_SCALE,liftDoorPanels} from './LiftPresentation.js';

// Landing doors belong to the building. Only the real, docked car may open one.
// They are visual companions to WestLiftShaftGuard, never additional terrain.
export function westLandingDoorOpen(lift,stopY){
 if(!lift||lift.moving||Math.abs(lift.y-stopY)>=.01)return 0;
 return Math.max(0,Math.min(1,lift.door||0));
}
export function westLandingDoorOrigin(spec,geometry,stopY){
 return {x:spec.x+(spec.w-geometry.width*LIFT_PIXEL_SCALE)/2,y:stopY-geometry.floor*LIFT_PIXEL_SCALE};
}

export default class WestLiftLandingDoors{
 constructor(scene,data=scene.layout){
  this.s=scene;this.landings=[];
  const geometry=scene.cache.json.get('lift-door-geometry');
  for(const spec of data.lifts.filter(l=>['west','crown'].includes(l.id))){
   // The same already-approved native door widths and pixel scale are reused.
   const g=geometry[spec.w];
   for(let stop=0;stop<spec.ys.length;stop++){
    const y=spec.ys[stop],origin=westLandingDoorOrigin(spec,g,y);
    const sprite=(part,depth)=>scene.add.image(0,0,`lift-${spec.w}-${part}`).setOrigin(0).setScale(LIFT_PIXEL_SCALE).setDepth(depth);
    const landing={liftId:spec.id,stop,floor:spec.stops[stop],y,g,origin,left:sprite('left',26),right:sprite('right',26),frame:sprite('frame',27)};
    landing.frame.setPosition(origin.x,origin.y);
    for(const object of [landing.left,landing.right,landing.frame])object.setData('westLiftLanding',`${spec.id}:${spec.stops[stop]}`);
    this.landings.push(landing);
   }
  }
  this.onUpdate=()=>this.update();scene.events.on('postupdate',this.onUpdate);
  scene.events.once('shutdown',()=>this.destroy());
  this.update();
 }
 update(){
  const enabled=!this.s.art?.reviewGrey,k=LIFT_PIXEL_SCALE;
  for(const landing of this.landings){
   const lift=this.s.facilities?.lifts.find(l=>l.id===landing.liftId);
   const open=westLandingDoorOpen(lift,landing.y),g=landing.g,{x,y}=landing.origin;
   landing.open=open;landing.frame.setVisible(enabled);
   const panels=liftDoorPanels(g,open);
   [landing.left,landing.right].forEach((sprite,i)=>{
    const p=panels[i];sprite.setPosition(x+p.x*k,y+g.top*k).setVisible(enabled&&p.width>0);
    if(p.width>0)sprite.setCrop(p.cropX,0,p.width,g.floor-g.top);
   });
  }
 }
 destroy(){
  this.s.events.off('postupdate',this.onUpdate);
  for(const l of this.landings)for(const object of [l.left,l.right,l.frame])object.destroy();
  this.landings=[];
 }
}
