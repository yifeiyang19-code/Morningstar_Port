export const LIFT_PIXEL_SCALE=25/12;
// A door slides behind its jamb; cropping is visibility, never geometric stretch.
export function liftDoorPanels(g,open){
 const travel=Math.round(g.leafWidth*Math.max(0,Math.min(1,open)));
 return [
  {x:g.left-travel,cropX:travel,width:g.leafWidth-travel},
  {x:g.right-g.leafWidth+travel,cropX:0,width:g.leafWidth-travel}
 ];
}
export default class LiftPresentation {
 static preload(s){
  const root='assets/images/rework/full-port/lift-doors/';
  s.load.json('lift-door-geometry',root+'geometry.json');
  for(const w of [300,440,480])for(const part of ['cabin','frame','left','right'])s.load.image(`lift-${w}-${part}`,`${root}${w}-${part}.png`);
 }
 constructor(s,l){
  this.s=s;this.l=l;this.g=s.cache.json.get('lift-door-geometry')[l.w];
  const sprite=(part,depth)=>s.add.image(0,0,`lift-${l.w}-${part}`).setOrigin(0).setScale(LIFT_PIXEL_SCALE).setDepth(depth);
  this.back=sprite('cabin',-4);this.left=sprite('left',26);this.right=sprite('right',26);this.frame=sprite('frame',27);
  this.update();
 }
 update(){
  const l=this.l,g=this.g,k=LIFT_PIXEL_SCALE;
  const x=l.x+(l.w-g.width*k)/2,y=l.y-g.floor*k;
  this.back.setPosition(x,y);this.frame.setPosition(x,y);
  const panels=liftDoorPanels(g,l.door);
  [this.left,this.right].forEach((sprite,i)=>{
   const p=panels[i];sprite.setPosition(x+p.x*k,y+g.top*k).setVisible(p.width>0);
   if(p.width>0)sprite.setCrop(p.cropX,0,p.width,g.floor-g.top);
  });
  const player=this.s.player;
  if(l.passenger){
   if(!this.holding){this.holding=true;this.wasPaused=!!player.anims.isPaused;}
   const fsm=this.s.playerController.animationStateMachine;
   fsm.actionLayer='none';fsm.actionLockedUntil=0;fsm.requestMovement('idle');player.anims.pause();
  }else if(this.holding){
   this.holding=false;if(!this.wasPaused)player.anims.resume();
  }
 }
}
