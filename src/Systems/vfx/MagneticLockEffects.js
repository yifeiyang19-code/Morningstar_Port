import { sheetKey } from './VfxAssetPackage.js';
const IDS=['lock-line-body','lock-line-field','lock-line-pulse','lock-line-flash'];
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const clamp=u=>Math.max(0,Math.min(1,u));

export function lockProgress(crate,now){
 if(!Number.isFinite(crate?.lockAt)||!Number.isFinite(crate?.lockMs)||crate.lockMs<=0)return 0;
 return clamp((now-crate.lockAt)/crate.lockMs);
}
export function lockRay(crate){
 if(!finite(crate)||!Number.isFinite(crate.targetX)||!Number.isFinite(crate.targetY))return null;
 const x=crate.x,y=crate.y,dx=crate.targetX-x,dy=crate.targetY-y,length=Math.hypot(dx,dy);
 if(length<.001)return null;
 return {x,y,length,dx:dx/length,dy:dy/length,rotation:Math.atan2(dy,dx),targetX:crate.targetX,targetY:crate.targetY};
}

/** Delivered textures only. Core snapshots own every aim, position and lock duration. */
export default class MagneticLockEffects {
 constructor(scene,assets,contract){
  this.s=scene;this.assets=assets;this.contract=contract;this.records=new Map();this.dead=false;
  this.ready=contract?.status==='user-approved'&&contract.authorization==='已授权交给核心接入'&&
   contract.visualMotion?.whiteFlashMs===50&&IDS.every(id=>contract.assets?.includes(id)&&assets.sheets.has(id)&&assets.animations.has(id));
 }
 own(record,id){const sprite=this.assets.create(id,0,0,id==='lock-line-field'?445:id==='lock-line-flash'?456:id==='lock-line-pulse'?447:446);record.context.objects.push(sprite);return sprite;}
 removeSprite(record,sprite){if(sprite.active!==false)sprite.destroy();const i=record.context.objects.indexOf(sprite);if(i>=0)record.context.objects.splice(i,1);}
 remove(record){for(const sprite of [...record.body,...record.field,...record.pulses])this.removeSprite(record,sprite);const map=this.records.get(record.context.id);map?.delete(record.crateId);if(!map?.size)this.records.delete(record.context.id);}
 ensure(crate,c){
  if(!this.ready||crate?.mode!=='lock'||!lockRay(crate)||!Number.isFinite(crate.lockAt)||!Number.isFinite(crate.lockMs)||crate.lockMs<=0)return null;
  if(!this.records.has(c.id))this.records.set(c.id,new Map());const map=this.records.get(c.id);
  if(!map.has(crate.crateId))map.set(crate.crateId,{context:c,crateId:crate.crateId,phase:'lock',body:[],field:[],pulses:[],ray:null,fireAt:null});
  return map.get(crate.crateId);
 }
 resize(record,list,id,count){while(list.length>count)this.removeSprite(record,list.pop());while(list.length<count)list.push(this.own(record,id));}
 tiles(record,list,id,ray,age){
  const sheet=this.assets.sheets.get(id),scale=sheet.scale.numerator/sheet.scale.denominator,span=sheet.frameWidth*scale;
  this.resize(record,list,id,Math.ceil(ray.length/span));
  for(let i=0;i<list.length;i++){
   const sprite=list[i],start=i*span,width=Math.min(sheet.frameWidth,(ray.length-start)/scale);
   this.assets.sample(sprite,id,age);
   sprite.setOrigin(sheet.pivot.x/sheet.frameWidth,sheet.pivot.y/sheet.frameHeight)
    .setPosition(ray.x+ray.dx*(start+sheet.pivot.x*scale),ray.y+ray.dy*(start+sheet.pivot.x*scale))
    .setRotation(ray.rotation).setCrop(0,0,width,sheet.frameHeight);
  }
 }
 warning(record,crate,now){
  const ray=lockRay(crate);if(!ray){this.remove(record);return;}
  record.ray=ray;const age=Math.max(0,now-crate.lockAt),u=lockProgress(crate,now);
  const finalAge=Math.max(0,age-Math.max(0,crate.lockMs-200));
  this.tiles(record,record.body,IDS[0],ray,age);
  const fieldFrameMs=this.assets.animations.get(IDS[1]).durationsMs[0];
  this.tiles(record,record.field,IDS[1],ray,age+finalAge*fieldFrameMs/50);
  for(const sprite of record.field)sprite.setAlpha(1-.65*clamp(finalAge/200));
  this.resize(record,record.pulses,IDS[2],2);
  const sheet=this.assets.sheets.get(IDS[2]),scale=sheet.scale.numerator/sheet.scale.denominator;
  const fractions=[Math.pow(u,1.4),(Math.pow(u,1.4)+.5)%1];
  for(let i=0;i<2;i++){
   const distance=fractions[i]*ray.length,left=Math.max(0,sheet.pivot.x-distance/scale);
   const right=Math.min(sheet.frameWidth,sheet.pivot.x+(ray.length-distance)/scale);
   const sprite=record.pulses[i];this.assets.sample(sprite,IDS[2],age);
   sprite.setPosition(ray.x+ray.dx*distance,ray.y+ray.dy*distance).setRotation(ray.rotation)
    .setCrop(left,0,Math.max(0,right-left),sheet.frameHeight);
  }
 }
 play(type,p,c){
  if(this.dead||!this.ready)return;
  if(type==='lock'){const crate=c.crates.get(p.crateId),record=this.ensure(crate,c);if(record)this.warning(record,crate,this.s.encounter.clock);return;}
  if(type==='fire'){
   const record=this.records.get(c.id)?.get(p.crateId);if(!record||record.phase!=='lock'||!record.ray)return;
   const length=record.ray.length,magnitude=Math.hypot(p.dx,p.dy);
   if(!finite(p)||!Number.isFinite(magnitude)||magnitude<.001){this.remove(record);return;}
   const dx=p.dx/magnitude,dy=p.dy/magnitude;
   record.ray={x:p.x,y:p.y,length,dx,dy,rotation:Math.atan2(dy,dx),targetX:p.x+dx*length,targetY:p.y+dy*length};
   record.phase='flash';record.fireAt=this.s.encounter.clock;
   this.resize(record,record.field,IDS[1],0);this.resize(record,record.pulses,IDS[2],0);
   for(const sprite of record.body)sprite.setTexture(sheetKey(this.assets.id,IDS[3]),0).setDepth(456);
   this.tiles(record,record.body,IDS[3],record.ray,0);return;
  }
  if(type==='end')for(const record of [...this.records.get(c.id)?.values()||[]])if(record.phase!=='flash')this.remove(record);
 }
 onCrateMode(crate,c){const record=this.records.get(c.id)?.get(crate.crateId);if(record&&record.phase!=='flash'&&!['lock','shot'].includes(crate.mode))this.remove(record);}
 onCrateRemoved(crate,c){const record=this.records.get(c.id)?.get(crate.crateId);if(record&&record.phase!=='flash')this.remove(record);}
 update(c,now){
  if(this.dead||!this.ready)return;
  for(const crate of c.crates.values())if(crate.mode==='lock')this.ensure(crate,c);
  for(const record of [...this.records.get(c.id)?.values()||[]]){
   if(record.phase==='flash'){
    const age=now-record.fireAt;if(age>=this.contract.visualMotion.whiteFlashMs){this.remove(record);continue;}
    this.tiles(record,record.body,IDS[3],record.ray,Math.max(0,age));continue;
   }
   const crate=c.crates.get(record.crateId);if(crate?.mode!=='lock'){this.remove(record);continue;}
   this.warning(record,crate,now);
  }
 }
 hasActive(c){return !!this.records.get(c.id)?.size;}
 clear(c){for(const record of [...this.records.get(c.id)?.values()||[]])this.remove(record);this.records.delete(c.id);}
 destroy(){if(this.dead)return;for(const map of [...this.records.values()])for(const record of [...map.values()])this.remove(record);this.records.clear();this.dead=true;}
}