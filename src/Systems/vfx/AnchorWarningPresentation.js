import VfxAssetPackage from './VfxAssetPackage.js';
export const WARNING_PACKAGE='skill.anchor-sweep.warning';
const BASE='assets/vfx/skills/anchor-sweep/warning',S=25/12;
const LAYERS=['warning-fill-1428','warning-edge-1428','warning-flash-1428'];
// Mirror local X first, then rotate all layers around the locked grip.
export const warningRotation=(facing,aimAngle)=>facing*aimAngle;
/** Approved warning only. Core owns geometry, timing and collision. */
export default class AnchorWarningPresentation {
 static preload(s){VfxAssetPackage.preload(s,WARNING_PACKAGE,BASE);}
 constructor(s){
  this.s=s;this.assets=new VfxAssetPackage(s,WARNING_PACKAGE);this.warning=[];this.cast=null;this.dead=false;
  this.onWindup=p=>this.windup(p);this.onRelease=p=>this.end(p);this.onEnd=p=>this.end(p);this.onTick=()=>this.update();this.onShutdown=()=>this.destroy();
  s.events.on('anchor-windup',this.onWindup);s.events.on('anchor-release',this.onRelease);s.events.on('anchor-end',this.onEnd);s.events.on('postupdate',this.onTick);s.events.once('shutdown',this.onShutdown);
 }
 windup(p){
  if(this.dead||!p?.castId||![p.x,p.y,p.aimAngle,p.warningMs].every(Number.isFinite)||p.warningMs<=0||![-1,1].includes(p.facing))return;
  this.clear();
  // Event coordinates are AnchorGeometry.grip(): do not derive a second pivot from the sprite.
  this.cast={id:p.castId,x:p.x,y:p.y,facing:p.facing,aim:p.aimAngle,at:this.s.encounter.clock,warningMs:p.warningMs};
  this.warning=LAYERS.map((id,i)=>{const o=this.assets.create(id,p.x,p.y,i===2?7998:438+i*.1);return this.assets.place(o,id,p.x,p.y,p.facing<0).setRotation(warningRotation(p.facing,p.aimAngle));});
  this.update();
 }
 update(){
  if(this.dead||!this.cast||this.s.overviewOpen||this.s.exporting)return;
  const c=this.cast,age=this.s.encounter.clock-c.at;
  if(age<0||this.s.inspection||this.s.encounter.result){this.clear();return;}
  this.warning[0].setScale(S*Math.max(.001,Math.min(1,age/c.warningMs)));
  this.warning[2].setVisible(age>=c.warningMs-200).setAlpha(Math.floor((c.warningMs-age)/50)%2?.35:1);
 }
 end(p){if(p?.castId===this.cast?.id)this.clear();}
 clear(){for(const o of this.warning)o.destroy();this.warning=[];this.cast=null;}
 destroy(){if(this.dead)return;this.dead=true;this.clear();const e=this.s.events;e.off('anchor-windup',this.onWindup);e.off('anchor-release',this.onRelease);e.off('anchor-end',this.onEnd);e.off('postupdate',this.onTick);e.off('shutdown',this.onShutdown);}
}
