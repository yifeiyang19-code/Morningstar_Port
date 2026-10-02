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
// Existing approved pixels are cropped at their native scale, never stretched.
export function nativeMagneticCrateVariant(b) {
 const sprite=b?.sprite,match=/^cargo-east-built-crate-(blue|red|yellow)-(\d+)-123$/.exec(sprite?.texture?.key||'');
 if(!match)return;
 const width=Number(match[2]),height=123;
 if(width<1||width>262||![b.w,b.h,sprite.displayWidth,sprite.displayHeight,sprite.scaleX,sprite.scaleY,sprite.originX,sprite.originY].every(Number.isFinite)||
    Math.abs(b.w-width*NATIVE_SCALE)>1||Math.abs(b.h-height*NATIVE_SCALE)>1||
    Math.abs(sprite.displayWidth-b.w)>1||Math.abs(sprite.displayHeight-b.h)>1||
    Math.abs(sprite.scaleX-NATIVE_SCALE)>1e-9||Math.abs(sprite.scaleY-NATIVE_SCALE)>1e-9||
    sprite.frame?.cutWidth!==width||sprite.frame?.cutHeight!==height)return;
 const padded=width+74,left=Math.ceil(padded/2),right=padded-left;
 return {colour:match[1],nativeFootprint:[width,height],wrap:WRAP,cloneTerrain:true,
  status:'runtime-adaptation-awaiting-review',
  parts:[{crop:[0,0,left,216],origin:[padded/2/336,.5]},
   {crop:[336-right,0,right,216],origin:[(336-padded/2)/336,.5]}]};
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
  return approved??(this.assets.sheets.has(WRAP)&&this.assets.animations.has(WRAP)?nativeMagneticCrateVariant(b):undefined);
 }
 supported(b){return !!this.variant(b);}
 own(c,id,x,y,depth){const sprite=this.assets.create(id,x,y,depth);c.objects.push(sprite);this.assets.sample(sprite,id,0);return sprite;}
 entry(crate,c) {
  if(!this.cargo.has(c.id))this.cargo.set(c.id,new Map());
  const records=this.cargo.get(c.id);
  if(!records.has(crate.crateId))records.set(crate.crateId,{context:c,crateId:crate.crateId,at:this.s.encounter.clock,wrap:null,body:null,reflected:false,departed:false});
  return records.get(crate.crateId);
 }
 onCrateMode(crate,previous,c) {
  if(this.dead)return;this.lockWarnings.onCrateMode(crate,c);
  const entry=this.entry(crate,c);
  if(crate.mode==='reflect')entry.reflected=true;
  if(!PURPLE.has(crate.mode)||entry.reflected){this.removePurple(entry);return;}
  const b=this.actual(crate.crateId);if(!b)return;
  const variant=this.variant(b);if(!variant){this.missingCrateTypes.add(`${b.sprite?.texture?.key}:${b.w}x${b.h}`);return;}
  const depth=b.sprite.depth??452;entry.wrapAnimation=variant.wrap;entry.bodyAnimation=variant.terrainBody;
  if(variant.cloneTerrain) {
   entry.adaptation=variant;
   if(!entry.wrap){entry.wrapParts=variant.parts.map(part=>this.own(c,WRAP,crate.x,crate.y,depth+2).setCrop(...part.crop).setOrigin(...part.origin));entry.wrap=entry.wrapParts[0];}
   if(!entry.body){const sprite=b.sprite;entry.body=this.s.add.sprite(sprite.x,sprite.y,sprite.texture.key,sprite.frame.name)
    .setScale(sprite.scaleX,sprite.scaleY).setOrigin(sprite.originX,sprite.originY).setDepth(depth+1)
    .setTint(0xc781ff).setFlipX(sprite.flipX).setFlipY(sprite.flipY).setVisible(false);c.objects.push(entry.body);this.s.uiCamera?.ignore(entry.body);}
   return;
  }
  if(!entry.wrap&&this.assets.sheets.has(variant.wrap))entry.wrap=this.own(c,variant.wrap,crate.x,crate.y,depth+2);
  if(!entry.body&&this.assets.sheets.has(variant.terrainBody))entry.body=this.own(c,variant.terrainBody,crate.x,crate.y,depth+1).setVisible(false);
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
   for(const wrap of entry.wrapParts??[entry.wrap])if(wrap?.active){wrap.setPosition(crate.x,crate.y);this.assets.sample(wrap,entry.wrapAnimation,now-entry.at);}
   if(entry.body?.active){
    if(entry.adaptation){const sprite=b.sprite;entry.body.setPosition(sprite.x,sprite.y).setOrigin(sprite.originX,sprite.originY).setFrame(sprite.frame.name).setFlipX(sprite.flipX).setFlipY(sprite.flipY);}
    else{entry.body.setPosition(crate.x,crate.y);this.assets.sample(entry.body,entry.bodyAnimation,now-entry.at);}
    entry.body.setVisible(this.obstructed(b,crate));
   }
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
