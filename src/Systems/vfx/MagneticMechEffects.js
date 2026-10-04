import VfxAssetPackage, { animationSample, packageKey, sheetKey, validatePackage } from './VfxAssetPackage.js';
import manifest from '../../../assets/vfx/mech/blue/rail-tether/manifest.json' with { type: 'json' };
import approval from '../../../assets/vfx/mech/blue/rail-tether/approved-motion.json' with { type: 'json' };

export const MAGNETIC_MECH_ID='mech.blue.rail-tether';
const ROOT='assets/vfx/mech/blue/rail-tether';
const runtimeIds=['hover-gather','aim-lock','aim-fire','lock-entry-01','lock-entry-02',
 ...[1,2,3,4].flatMap(i=>[`fire-0${i}`,`recover-0${i}`])];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);

export function selectApprovedMagneticMech(m,a) {
 if(m?.packageId!==MAGNETIC_MECH_ID||m.status!=='user-approved'||
    m.handoff?.authorization!=='已授权交给核心接入'||m.handoff.readyForFinalIntegration!==true||
    a?.status!=='user-approved'||a.authorization!=='已授权交给核心接入')
  throw Error('Magnetic mech motion is not authorized for core integration');
 const sheets=m.sheets.filter(s=>runtimeIds.includes(s.id));
 if(sheets.length!==runtimeIds.length)throw Error('Magnetic mech runtime sheets are incomplete');
 return validatePackage({...m,sheets,animations:m.animations.filter(a=>runtimeIds.includes(a.sheet)),
  frameData:Object.fromEntries(sheets.map(s=>[s.id,m.frameData[s.id]])),audio:[]});
}
const selected=selectApprovedMagneticMech(manifest,approval);

/** Aim only changes delivered arm/wrist frames; the complete actor never rotates. */
export function magneticMechAim(registration,target,fallback={dx:1,dy:0},facing=1) {
 const dx=point(target)?target.x-registration.x:fallback.dx;
 const dy=point(target)?target.y-registration.y:fallback.dy;
 const direction=Math.abs(dx)>.001?Math.sign(dx):facing;
 const angle=clamp(Math.atan2(dy,Math.abs(dx))*180/Math.PI,-90,90);
 const index=clamp(Math.floor((angle+90)/5+.5+1e-12),0,36);
 return {facing:direction,index,angleDegrees:index*5-90};
}

/** A single display actor owns no physics, projectile, damage or independent timer. */
export default class MagneticMechEffects {
 static preload(s) {
  s.cache.json.add(packageKey(MAGNETIC_MECH_ID),selected);
  VfxAssetPackage.preload(s,MAGNETIC_MECH_ID,ROOT);
 }
 constructor(s) {this.s=s;this.assets=new VfxAssetPackage(s,MAGNETIC_MECH_ID);this.cast=null;this.dead=false;}
 entry(phase,aim){return manifest.directionInterface.entries.find(e=>e.phase===phase&&e.angleDegrees===aim.angleDegrees);}
 aim(p,c) {
  const crate=c.crates.get(p.crateId),target=Number.isFinite(crate?.targetX)&&Number.isFinite(crate?.targetY)?{x:crate.targetX,y:crate.targetY}:null;
  return magneticMechAim(this.s.boss,target,p,this.cast?.aim?.facing??(this.s.boss.flipX?-1:1));
 }
 play(type,p,c) {
  if(this.dead)return;
  const now=this.s.encounter.clock;
  if(type==='gather') {
   if(!point(this.s.boss)||this.cast?.context===c)return;
   this.clear();
   const actor=this.assets.create('hover-gather',this.s.boss.x,this.s.boss.y,this.s.boss.depth);
   c.objects.push(actor);
   this.cast={context:c,actor,at:now,wasVisible:this.s.boss.visible,firstLock:null,lockId:null,fire:null,recoverAt:null,
    aim:{facing:this.s.boss.flipX?-1:1,index:18,angleDegrees:0}};
   this.update(c,now);return;
  }
  const cast=this.cast;if(!cast||cast.context!==c)return;
  if(type==='end'){this.clear(c);return;}
  if(type==='lock') {
   cast.lockId=p.crateId;cast.aim=this.aim(p,c);
   if(cast.firstLock===null)cast.firstLock={id:p.crateId,at:now};
  }
  if(type==='fire') {
   const aim=this.aim(p,c),entry=this.entry('fire',aim);
   cast.aim=aim;cast.fire={at:now,entry,aim};
   if(cast.lockId===p.crateId)cast.lockId=null;
   // The real fire event selects launchFrame immediately; art cannot delay a shot.
   this.render(cast,entry.sheet,entry.launchFrame,aim);return;
  }
  this.update(c,now);
 }
 render(cast,sheet,frame,aim=cast.aim) {
  const actor=cast.actor,boss=this.s.boss,data=this.assets.sheets.get(sheet);
  actor.setTexture(sheetKey(MAGNETIC_MECH_ID,sheet),frame)
   .setPosition(boss.x,boss.y).setOrigin(data.pivot.x/data.frameWidth,data.pivot.y/data.frameHeight)
   .setScale(data.scale.numerator/data.scale.denominator).setFlipX(aim.facing<0).setVisible(true);
  boss.setVisible(false);
  cast.sheet=sheet;cast.frame=frame;
  cast.muzzle=this.assets.socket(sheet,frame,'muzzle',boss.x,boss.y,aim.facing<0);
 }
 sample(cast,entry,age,aim=cast.aim) {
  const animation=this.assets.animations.get(entry.animation);
  this.render(cast,entry.sheet,animationSample(animation,age).frame,aim);
 }
 fire(cast,now) {
  const shot=cast.fire,animation=this.assets.animations.get(shot.entry.animation);
  const launch=animation.frames.indexOf(shot.entry.launchFrame);
  const offset=animation.durationsMs.slice(0,launch).reduce((a,b)=>a+b,0);
  this.sample(cast,shot.entry,Math.max(0,now-shot.at)+offset,shot.aim);
 }
 update(c,now) {
  const cast=this.cast,s=this.s;
  if(this.dead||!cast||cast.context!==c||s.overviewOpen||s.exporting)return;
  if(c.ended||s.inspection||s.encounter.result){this.clear(c);return;}
  if(c.stage==='recover') {
   cast.recoverAt??=Number.isFinite(c.recoverAt)?c.recoverAt:now;
   // Core recovery begins on the last fire frame: retain its launch/recoil peak,
   // then sample recovery against that same authoritative 800 ms clock.
   if(cast.fire&&now-cast.fire.at<70){this.fire(cast,now);return;}
   this.sample(cast,this.entry('recover',cast.aim),now-cast.recoverAt);return;
  }
  if(cast.fire&&now-cast.fire.at<310){this.fire(cast,now);return;}
  const crate=c.crates.get(cast.lockId);
  if(crate?.mode==='lock') {
   cast.aim=this.aim({crateId:crate.crateId,dx:1,dy:0},c);
   const remaining=crate.lockMs-(now-crate.lockAt);
   if(remaining>=0&&remaining<40){this.sample(cast,this.entry('fire',cast.aim),40-remaining);return;}
   if(cast.firstLock?.id===crate.crateId&&now-cast.firstLock.at<320) {
    this.sample(cast,this.entry('lock-entry',cast.aim),now-cast.firstLock.at);return;
   }
   this.render(cast,'aim-lock',cast.aim.index);return;
  }
  if(cast.fire){this.fire(cast,now);return;}
  const sample=animationSample(this.assets.animations.get('gather'),now-cast.at);
  this.render(cast,'hover-gather',sample.frame);
 }
 hasActive(c){return this.cast?.context===c&&this.cast.actor.active!==false;}
 clear(c) {
  const cast=this.cast;if(!cast||c&&cast.context!==c)return;
  if(cast.actor.active!==false)cast.actor.destroy();
  const index=cast.context.objects.indexOf(cast.actor);if(index>=0)cast.context.objects.splice(index,1);
  // The victory sequence owns hiding the departed Boss. Late presentation
  // cleanup must not bring it back after that terminal state.
  if(this.s.encounter.result!=='victory')this.s.boss?.setVisible(cast.wasVisible);
  this.cast=null;
 }
 destroy(){if(this.dead)return;this.clear();this.dead=true;}
}
