import VfxAssetPackage, { packageKey } from './VfxAssetPackage.js';
import manifest from '../../../assets/vfx/skills/anchor-sweep/manifest.json' with { type: 'json' };
import delivery from '../../../assets/vfx/skills/anchor-sweep/integration.json' with { type: 'json' };
import { REACH } from './AnchorGeometry.js';
const ID='skill.anchor-sweep',S=25/12;
// Flip the local X first, then rotate around the locked grip. Left-facing aim reverses rotation.
export const warningRotation=(facing,aimAngle)=>facing*aimAngle;
const approved=new Set(delivery.scope);
const selected={...manifest,sheets:manifest.sheets.filter(s=>approved.has(s.id)),animations:manifest.animations.filter(a=>approved.has(a.sheet))};
/** Only the explicitly approved second batch is loaded. Other effect slots stay empty. */
export default class AnchorSkillEffects {
 static preload(s) {
  s.cache.json.add(packageKey(ID),selected);
  VfxAssetPackage.preload(s,ID,'assets/vfx/skills/anchor-sweep');
 }
 constructor(s){this.s=s;this.assets=new VfxAssetPackage(s,ID);this.objects=[];this.outlines=[];this.missingCrateTypes=new Set();}
 create(id,x,y,facing,depth){const o=this.assets.create(id,x,y,depth);this.assets.place(o,id,x,y,facing<0);this.objects.push(o);return o;}
 play(type,p,c){
  if(type==='windup') {
   this.clear();this.warning=['warning-fill-1428','warning-edge-1428','warning-flash-1428'].map((id,i)=>this.create(id,p.x,p.y,p.facing,i===2?7998:438+i*.1).setRotation(warningRotation(p.facing,p.aimAngle)));
   this.updateCrates(c);
  } else if(type==='release') {
   for(const o of [...(this.warning||[]),...this.outlines.map(v=>v.sprite)])o.destroy();this.warning=[];this.outlines=[];
   const direction=c.aim<-Math.PI/6?'up':c.aim>Math.PI/6?'down':'flat';
   this.wind=delivery.wind.partOffsetsCanvasPx.map(([x,y],i)=>this.create(`wind-radius-1428-${direction}-part-${i+1}`,c.origin.x+c.facing*x*S,c.origin.y+y*S,c.facing,440));
  }
 }
 updateCrates(c){
  const previous=new Map(this.outlines.map(o=>[o.b,o]));this.outlines=[];
  for(const b of this.s.crateSprites||[]) {
   const core=this.s.encounter.pressure?.anchorSweep;
   if(core?.action?.id===c.id?!core.launchable(b,core.action):(b.hp<=0||!b.loose||b.fixed||b.magneticLocked||b.anchorFlying))continue;
   const x=b.x+b.w/2,y=b.y+b.h/2,dx=x-c.origin.x,dy=y-c.origin.y;
   const coreTargets=core?.action?.id===c.id;
   if(!coreTargets&&(dx*c.facing*Math.cos(c.aim)+dy*Math.sin(c.aim)<0||Math.hypot(dx,dy)>REACH))continue;
   // Confirmed silhouette is the first blue short cargo; other sizes must get native art.
   const texture=b.sprite?.texture?.key;
   if(texture!=='port-part-boxBlue'||Math.abs(b.h*.48-123)>1||Math.abs(b.w*.48-262)>1){this.missingCrateTypes.add(`${texture}:${b.w}x${b.h}`);continue;}
   const existing=previous.get(b);this.outlines.push(existing||{b,sprite:this.create('crate-warning-outline',x,b.y+b.h,1,439)});previous.delete(b);
  }
  for(const o of previous.values())o.sprite.destroy();
 }
 update(c){
  const now=this.s.encounter.clock,age=now-c.at;
  if(c.releaseAt===null&&this.warning?.length){
   this.updateCrates(c);
   const progress=Math.max(.001,Math.min(1,age/c.warningMs));this.warning[0].setScale(S*progress);
   this.warning[2].setVisible(age>=c.warningMs-200).setAlpha(Math.floor((c.warningMs-age)/50)%2?.35:1);
   for(const {b,sprite}of this.outlines){sprite.setPosition(b.x+b.w/2,b.y+b.h).setFrame(Math.floor(age/75)%4);if(b.hp<=0||b.anchorFlying)sprite.setVisible(false);}
  }
  if(c.releaseAt!==null&&this.wind){const elapsed=now-c.releaseAt;for(const o of this.wind)o.setFrame(Math.min(5,Math.floor(elapsed/30))).setVisible(elapsed<180);}
 }
 clear(){for(const o of this.objects)if(o.active)o.destroy();this.objects=[];this.outlines=[];this.warning=[];this.wind=null;}
}
