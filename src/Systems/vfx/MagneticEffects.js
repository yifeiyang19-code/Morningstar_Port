import VfxAssetPackage, { packageKey, validatePackage } from './VfxAssetPackage.js';
import { COMBAT_ZOOM } from '../CombatView.js';
import MagneticLockEffects from './MagneticLockEffects.js';
import MagneticMechEffects from './MagneticMechEffects.js';
import manifest from '../../../assets/vfx/skills/rail-tether/manifest.json' with { type: 'json' };
import delivery from '../../../assets/vfx/skills/rail-tether/integration.json' with { type: 'json' };
const ID='skill.rail-tether', FIELD='magnetic-field', WRAP='magnetic-cargo-wrap', BODY='terrain-magnetic-body';
const LOCK_IDS=['lock-line-body','lock-line-field','lock-line-pulse','lock-line-flash'];
const APPROVED=[FIELD,WRAP,BODY,'departure-dust','departure-sparks','magnetic-cargo-wrap-224','magnetic-cargo-wrap-176',...['blue','red','yellow'].flatMap(colour=>[256,224,176].filter(height=>colour!=='blue'||height!==256).map(height=>`terrain-magnetic-body-${colour}-${height}`)),...LOCK_IDS];
const PURPLE=new Set(['gather','array','lock','shot','home-windup','home']);

/** Explicit authorization intersection: same-package drafts and audio stay unloaded. */
export function selectApprovedMagneticAssets(m,d) {
 if(m?.packageId!==ID||m.status!=='user-approved'||m.authorizedForCoreIntegration!==true||
    m.authorization!=='已授权交给核心接入'||d?.status!=='user-approved'||
    d.authorization!=='已授权交给核心接入'||!Array.isArray(d.scope)||!d.scope.includes(FIELD))
  throw new Error('Magnetic effects are not authorized for core integration');
 const lockApproved=d.lockLine?.status==='user-approved'&&d.lockLine.authorization==='已授权交给核心接入'&&LOCK_IDS.every(id=>d.lockLine.assets?.includes(id));
 if(lockApproved&&d.scope.some(id=>LOCK_IDS.includes(id))&&!LOCK_IDS.every(id=>d.scope.includes(id)))throw new Error('Approved magnetic lock material is incomplete');
 const ids=d.scope.filter(id=>APPROVED.includes(id)&&(!LOCK_IDS.includes(id)||lockApproved));
 const sheets=ids.map(id=>m.sheets?.find(s=>s.id===id));
 const animations=ids.map(id=>m.animations?.find(a=>a.id===id&&a.sheet===id));
 if(sheets.some(s=>!s)||animations.some(a=>!a))throw new Error('Approved magnetic material is missing');
 return validatePackage({...m,sheets,animations,frameData:Object.fromEntries(ids.map(id=>[id,m.frameData[id]])),audio:[]});
}
const selected=selectApprovedMagneticAssets(manifest,delivery);
const NATIVE_SCALE=25/12;
export const MAGNETIC_CARGO_DEPTH=Object.freeze({body:453,wrap:454});
const NATIVE_WRAPS={
 84:{id:'magnetic-cargo-wrap-176',body:[180,84],frame:[240,156],pivot:[119.5,77.5]},
 108:{id:'magnetic-cargo-wrap-224',body:[229,108],frame:[300,192],pivot:[150,95.5]},
 123:{id:WRAP,body:[262,123],frame:[336,216],pivot:[168,108]}
};
// Preserve both native edges; shorten by cropping the middle, lengthen by repeating it.
function cropAxis(source,target,pivot) {
 const delta=pivot-source/2,segments=[];
 let destination=-target/2-delta;
 const add=(start,size)=>{segments.push({start,size,origin:(start-destination)/source});destination+=size;};
 if(target<=source){const left=Math.ceil(target/2);add(0,left);add(source-(target-left),target-left);}
 else{
  const left=Math.ceil(source/2),extra=target-source;add(0,left);
  for(let remaining=extra;remaining>0;remaining-=24)add(Math.floor(source/2)-12,Math.min(24,remaining));
  add(left,source-left);
 }
 return segments;
}
// Only current native Cargo families are adapted; the real crate remains untouched.
export function nativeMagneticCrateVariant(b) {
 const sprite=b?.sprite,key=sprite?.texture?.key||'';
 const match=/^cargo-east-built-crate-(blue|red|yellow|damaged)(-tall)?-(\d+)-(\d+)$/.exec(key)||
  /^cargo-final-built-crate-(blue|red|yellow|damaged)(-tall)?-(\d+)-(\d+)-frame$/.exec(key);
 const upper=/^cargo-final-built-upper-yellow-large-(\d+)-(\d+)-frame$/.exec(key);
 const gap=/^cargo-east-gap-crate-(F10|F51|F52|F53)(?:-damaged)?$/.exec(key);
 if(!match&&!upper&&!gap)return;
 const width=match?Number(match[3]):upper?Number(upper[1]):sprite.frame?.cutWidth;
 const height=match?Number(match[4]):upper?Number(upper[2]):sprite.frame?.cutHeight;
 if(width<1||width>262||![84,108,123,184,246].includes(height)||(match?.[2]&&height<=123)||
    ![b.w,b.h,sprite.displayWidth,sprite.displayHeight,sprite.scaleX,sprite.scaleY,sprite.originX,sprite.originY].every(Number.isFinite)||
    Math.abs(b.w-width*NATIVE_SCALE)>1+1e-8||Math.abs(b.h-height*NATIVE_SCALE)>1+1e-8||
    Math.abs(sprite.displayWidth-b.w)>1+1e-8||Math.abs(sprite.displayHeight-b.h)>1+1e-8||
    Math.abs(sprite.scaleX-NATIVE_SCALE)>1e-9||Math.abs(sprite.scaleY-NATIVE_SCALE)>1e-9||
    sprite.frame?.cutWidth!==width||sprite.frame?.cutHeight!==height)return;
 const tier=NATIVE_WRAPS[height]||NATIVE_WRAPS[123];
 const padded=[width+tier.frame[0]-tier.body[0],height+tier.frame[1]-tier.body[1]];
 const xs=cropAxis(tier.frame[0],padded[0],tier.pivot[0]),ys=cropAxis(tier.frame[1],padded[1],tier.pivot[1]);
 // An unchanged axis needs one full frame, rather than two identical half sprites.
 if(padded[1]===tier.frame[1])ys.splice(0,ys.length,{start:0,size:tier.frame[1],origin:tier.pivot[1]/tier.frame[1]});
 return {colour:match?.[1]|| (upper?'yellow':null),nativeFootprint:[width,height],wrap:tier.id,cloneTerrain:true,
  wrapFrame:tier.frame,paddedFootprint:padded,
  status:'runtime-adaptation-awaiting-review',
  parts:ys.flatMap(y=>xs.map(x=>({crop:[x.start,y.start,x.size,y.size],origin:[x.origin,y.origin]})))};
}

/** Artwork follows authoritative crate centres; no motion, selection or damage is simulated here. */
export default class MagneticEffects {
 static preload(s) {
  s.cache.json.add(packageKey(ID),selected);
  VfxAssetPackage.preload(s,ID,'assets/vfx/skills/rail-tether');
  MagneticMechEffects.preload(s);
 }
 constructor(s){this.s=s;this.assets=new VfxAssetPackage(s,ID);this.fields=new Map();this.cargo=new Map();this.departures=new Map();this.missingCrateTypes=new Set();this.variants=delivery.visualSupport?.status==='user-approved'&&delivery.visualSupport.authorization==='已授权交给核心接入'?delivery.visualSupport.variants||[]:[];this.dead=false;this.lockWarnings=new MagneticLockEffects(s,this.assets,delivery.lockLine);this.mech=new MagneticMechEffects(s);}
 actual(id){return this.s.crateSprites?.find(b=>b.id===id&&b.hp>0&&b.sprite?.active!==false);}
 variant(b) {
  const texture=b?.sprite?.texture?.key;
  const approved=this.variants.find(v=>texture===`port-part-box${v.colour[0].toUpperCase()+v.colour.slice(1)}`&&
   Math.abs(b.h-v.worldHeight)<=1&&Math.abs(b.w*COMBAT_ZOOM-v.nativeFootprint[0])<=1&&Math.abs(b.h*COMBAT_ZOOM-v.nativeFootprint[1])<=1&&
   (!Number.isFinite(b.sprite.displayWidth)||Math.abs(b.sprite.displayWidth*COMBAT_ZOOM-v.bodyVisibleBounds[2])<=1)&&
   (!Number.isFinite(b.sprite.displayHeight)||Math.abs(b.sprite.displayHeight*COMBAT_ZOOM-v.bodyVisibleBounds[3])<=1)&&
   this.assets.sheets.has(v.wrap)&&this.assets.sheets.has(v.terrainBody));
  const native=approved?null:nativeMagneticCrateVariant(b);
  return approved??(native&&this.assets.sheets.has(native.wrap)&&this.assets.animations.has(native.wrap)?native:undefined);
 }
 supported(b){return !!this.variant(b);}
 own(c,id,x,y,depth){const sprite=this.assets.create(id,x,y,depth);c.objects.push(sprite);this.assets.sample(sprite,id,0);return sprite;}
 entry(crate,c) {
  if(!this.cargo.has(c.id))this.cargo.set(c.id,new Map());
  const records=this.cargo.get(c.id);
  if(!records.has(crate.crateId))records.set(crate.crateId,{context:c,crateId:crate.crateId,at:this.s.encounter.clock,wrap:null,body:null,reflected:false,departed:false});
  return records.get(crate.crateId);
 }
 setCargoAlpha(entry,crate) {
  const progress=Number.isFinite(crate.windupProgress)?Math.min(1,Math.max(0,crate.windupProgress)):0;
  const alpha=crate.mode==='home-windup'?0.1+0.9*progress:1;
  for(const wrap of entry.wrapParts??[entry.wrap])if(wrap?.active)wrap.setAlpha(alpha);
  if(entry.body?.active)entry.body.setAlpha(alpha);
 }
 onCrateMode(crate,previous,c) {
  if(this.dead)return;this.lockWarnings.onCrateMode(crate,c);
  const entry=this.entry(crate,c);
  if(crate.mode==='reflect')entry.reflected=true;
  if(!PURPLE.has(crate.mode)||entry.reflected){this.removePurple(entry);return;}
  const b=this.actual(crate.crateId);if(!b)return;
  const variant=this.variant(b);if(!variant){this.missingCrateTypes.add(`${b.sprite?.texture?.key}:${b.w}x${b.h}`);return;}
  const depth=Math.max(b.sprite.depth??452,MAGNETIC_CARGO_DEPTH.body-1);entry.wrapAnimation=variant.wrap;entry.bodyAnimation=variant.terrainBody;
  if(variant.cloneTerrain) {
   entry.adaptation=variant;
   if(!entry.wrap){entry.wrapParts=variant.parts.map(part=>this.own(c,variant.wrap,crate.x,crate.y,depth+2).setCrop(...part.crop).setOrigin(...part.origin));entry.wrap=entry.wrapParts[0];}
   if(!entry.body){const sprite=b.sprite;entry.body=this.s.add.sprite(sprite.x,sprite.y,sprite.texture.key,sprite.frame.name)
    .setScale(sprite.scaleX,sprite.scaleY).setOrigin(sprite.originX,sprite.originY).setDepth(depth+1)
    .setTint(0xc781ff).setFlipX(sprite.flipX).setFlipY(sprite.flipY).setVisible(false);c.objects.push(entry.body);this.s.uiCamera?.ignore(entry.body);}
   this.setCargoAlpha(entry,crate);return;
  }
  if(!entry.wrap&&this.assets.sheets.has(variant.wrap))entry.wrap=this.own(c,variant.wrap,crate.x,crate.y,depth+2);
  if(!entry.body&&this.assets.sheets.has(variant.terrainBody))entry.body=this.own(c,variant.terrainBody,crate.x,crate.y,depth+1).setVisible(false);
  this.setCargoAlpha(entry,crate);
 }
 play(type,p,c) {
  if(this.dead)return;this.lockWarnings.play(type,p,c);this.mech.play(type,p,c);
  // Boss lifetime never owns released cargo. Per-crate modes/removal clear those objects.
  if(type==='end'){this.remove(this.fields.get(c.id));return;}
  if(type!=='gather')return;
  for(const crate of c.crates.values()) {
   this.onCrateMode(crate,null,c);
   const entry=this.entry(crate,c),b=this.actual(crate.crateId);
   if(entry.departed||!b)continue;
   entry.departed=true;
   const x=crate.x,y=crate.y+b.h/2;
   const stamps=[['departure-dust',0,0,444],...(delivery.departure?.sparks?.previewStampOffsetsCanvasPx?.map(([dx,dy])=>['departure-sparks',dx,dy,(b.sprite.depth??452)+3])||[])];
   for(const [animation,dx,dy,depth]of stamps) {
    const sheet=this.assets.sheets.get(animation);if(!sheet)continue;
    const scale=sheet.scale.numerator/sheet.scale.denominator;
    const sprite=this.own(c,animation,x+dx*scale,y+dy*scale,depth);
    if(!this.departures.has(c.id))this.departures.set(c.id,[]);
    this.departures.get(c.id).push({sprite,at:this.s.encounter.clock,context:c,animation});
   }
  }
  if(this.fields.has(c.id))return;
  // Event boss is the physics centre. Attach artwork to the actual sprite centre.
  const centre=this.s.boss?.getCenter?.();
  if(!Number.isFinite(centre?.x)||!Number.isFinite(centre?.y))return;
  const sprite=this.own(c,FIELD,centre.x,centre.y,(this.s.boss.depth??30)-1);
  this.fields.set(c.id,{sprite,at:this.s.encounter.clock,context:c});
 }
 obstructed(b,crate) {
  // Read-only geometry overlap toggles the delivered visibility layer, never collision or motion.
  return (this.s.arena?.allRects||this.s.arena?.solidRects||[]).some(r=>r!==b.values&&crate.x-b.w/2<r[0]+r[2]&&crate.x+b.w/2>r[0]&&crate.y-b.h/2<r[1]+r[3]&&crate.y+b.h/2>r[1]);
 }
 update(c,now) {
  this.mech.update(c,now);
  const field=this.fields.get(c.id);
  if(field?.sprite?.active) {
   const centre=this.s.boss?.getCenter?.();
   if(Number.isFinite(centre?.x)&&Number.isFinite(centre?.y))field.sprite.setPosition(centre.x,centre.y);
   if(this.assets.sample(field.sprite,FIELD,now-field.at).ended)this.remove(field);
  }
  for(const entry of this.cargo.get(c.id)?.values()||[]) {
   const crate=c.crates.get(entry.crateId),b=this.actual(entry.crateId);
   if(!crate||!b||!PURPLE.has(crate.mode)||entry.reflected){this.removePurple(entry);continue;}
   // The core already shakes its real centre and sprite; never add a second offset.
   const depth=Math.max(b.sprite.depth??452,MAGNETIC_CARGO_DEPTH.body-1);
   for(const wrap of entry.wrapParts??[entry.wrap])if(wrap?.active){wrap.setPosition(crate.x,crate.y).setDepth(depth+2);this.assets.sample(wrap,entry.wrapAnimation,now-entry.at);}
   if(entry.body?.active){
    if(entry.adaptation){const sprite=b.sprite;
     if(entry.body.texture?.key!==sprite.texture.key)entry.body.setTexture(sprite.texture.key,sprite.frame.name);
     entry.body.setPosition(sprite.x,sprite.y).setScale(sprite.scaleX,sprite.scaleY).setOrigin(sprite.originX,sprite.originY).setFrame(sprite.frame.name).setFlipX(sprite.flipX).setFlipY(sprite.flipY);}
    else{entry.body.setPosition(crate.x,crate.y);this.assets.sample(entry.body,entry.bodyAnimation,now-entry.at);}
    entry.body.setDepth(depth+1).setVisible(this.obstructed(b,crate));
   }
   this.setCargoAlpha(entry,crate);
  }
  this.lockWarnings.update(c,now);
  const departures=this.departures.get(c.id)||[];
  for(const entry of departures)if(entry.sprite?.active&&this.assets.sample(entry.sprite,entry.animation,now-entry.at).ended)this.remove(entry);
  this.departures.set(c.id,departures.filter(entry=>entry.sprite));
 }
 onCrateRemoved(crate,c){this.lockWarnings.onCrateRemoved(crate,c);const records=this.cargo.get(c.id);this.removePurple(records?.get(crate.crateId));records?.delete(crate.crateId);}
 hasActive(c){return this.mech.hasActive(c)||this.lockWarnings.hasActive(c)||!!this.fields.get(c.id)?.sprite?.active||[...this.cargo.get(c.id)?.values()||[]].some(e=>e.wrap?.active||e.body?.active)||(this.departures.get(c.id)||[]).some(e=>e.sprite?.active);}
 remove(entry) {
  if(!entry?.sprite)return;
  const sprite=entry.sprite;if(sprite.active!==false)sprite.destroy();
  const i=entry.context.objects.indexOf(sprite);if(i>=0)entry.context.objects.splice(i,1);
  entry.sprite=null;
 }
 removePurple(entry){if(!entry)return;for(const sprite of entry.wrapParts??[entry.wrap])this.remove({sprite,context:entry.context});this.remove({sprite:entry.body,context:entry.context});entry.wrapParts=null;entry.wrap=null;entry.body=null;}
 clear(c){this.mech.clear(c);this.lockWarnings.clear(c);this.remove(this.fields.get(c.id));this.fields.delete(c.id);for(const e of this.cargo.get(c.id)?.values()||[])this.removePurple(e);this.cargo.delete(c.id);for(const e of this.departures.get(c.id)||[])this.remove(e);this.departures.delete(c.id);}
 destroy(){if(this.dead)return;const contexts=new Set([...this.fields.values(),...[...this.cargo.values()].flatMap(m=>[...m.values()]),...[...this.departures.values()].flat()].map(e=>e.context));for(const c of contexts)this.clear(c);this.fields.clear();this.cargo.clear();this.departures.clear();this.lockWarnings.destroy();this.mech.destroy();this.dead=true;}
}
