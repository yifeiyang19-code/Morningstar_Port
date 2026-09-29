import VfxAssetPackage from './VfxAssetPackage.js';
import {surfaceSpan} from '../full-port/FullPortSkills.js';
import {cloudAnchor} from './ScavengerSignal.js';
const ID='skill.scavenger',SCALE=25/12;
export const AFTERMATH={spreadMs:300,scorchHoldMs:10000,scorchFadeMs:1000,loopWidth:350,maxSegments:8};
export function textureCrop(spec,x,left,right){const scale=spec.scale.numerator/spec.scale.denominator,start=Math.max(0,(left-x)/scale+spec.pivot.x),end=Math.min(spec.frameWidth,(right-x)/scale+spec.pivot.x);return {x:start,width:Math.max(0,end-start)};}
/** Visual layers only. All field geometry and removal are read from the live skill surface. */
export default class ScavengerAftermath {
 constructor(s,vfx){this.s=s;this.vfx=vfx;this.assets=new VfxAssetPackage(s,ID);this.fields=new Map();this.ended=new Set();}
 make(id,x,y,depth){return this.assets.create(id,x,y,depth);}
 play(type,p){
  if(type==='call'){this.ended.delete(p.castId);this.clearSky();return;}
  if(type==='search-start'){
   this.clearSky();const anchor=cloudAnchor(this.s);
   this.sky={id:p.castId,at:p.at,...anchor,sprite:this.make('sky-response',anchor.x,anchor.y,430),capture:!!this.vfx.scavengerCall?.recording};return;
  }
  if(type==='fall'&&this.sky?.id===p.castId){Object.assign(this.sky,cloudAnchor(this.s),{fallAt:p.at});return;}
  if(type==='impact'&&this.sky?.id===p.castId)this.clearSky();
  if(type==='cancel'){this.remove(p.castId);this.ended.add(p.castId);if(this.sky?.id===p.castId)this.clearSky();return;}
  if(type==='impact'&&!this.fields.has(p.castId)&&!this.ended.has(p.castId)){
   const live=this.s.encounter.pressure.skills.fields.find(f=>f.id===p.castId);if(!live)return;
   const horizontal=!!live.rect,field={id:p.castId,at:p.at,live,rect:live.rect,offset:live.offset,x:p.x,y:p.y,width:p.width,active:true,horizontal,loops:[],bolts:[],capture:!!this.vfx.scavengerCall?.recording};
   if(horizontal){field.spread=this.make('current-spread',p.x,p.y+4*SCALE,550);field.scorch=this.make('lightning-scorch',p.x,p.y,28);}
   for(const [index,ratio] of [[0,-.28],[1,.22],[2,-.08]])field.bolts.push({sprite:this.make('afterbolt',p.x,p.y,555).setVisible(false).setAlpha(.7),delay:80+index*80,ratio});
   this.fields.set(p.castId,field);this.renderField(field,p.at);return;
  }
  if(type==='field-end'){
   const f=this.fields.get(p.castId);if(p.reason==='expired'&&f){f.active=false;f.spread?.setVisible(false);f.loops.forEach(s=>s.setVisible(false));}else this.remove(p.castId);
   this.ended.add(p.castId);
  }
 }
 crop(sprite,id,x,left,right){const spec=this.assets.sheets.get(id),c=textureCrop(spec,x,left,right);sprite.setCrop(c.x,0,c.width,spec.frameHeight).setVisible(c.width>0);return c.width>0;}
 renderField(f,now){
  const s=this.s,age=Math.max(0,now-f.at),span=surfaceSpan(s,f.live);
  if(!span){this.remove(f.id);return;}
  const x=f.rect?f.rect[0]+f.offset:f.live.x,y=span.y(x);f.x=x;f.y=y;
  if(f.scorch){f.scorch.setPosition(x,y).setAlpha(Math.max(0,Math.min(1,(AFTERMATH.scorchHoldMs+AFTERMATH.scorchFadeMs-age)/AFTERMATH.scorchFadeMs)));this.crop(f.scorch,'lightning-scorch',x,f.rect[0],f.rect[0]+f.rect[2]);const spec=this.assets.sheets.get('lightning-scorch'),c=textureCrop(spec,x,f.rect[0],f.rect[0]+f.rect[2]);f.scorch.setCrop(c.x,0,c.width,Math.min(spec.frameHeight,spec.pivot.y+f.rect[3]/SCALE));}
  for(const bolt of f.bolts){const t=age-bolt.delay;if(t<0||t>=300){bolt.sprite.setVisible(false);continue;}const bx=Math.max(span.left,Math.min(span.right,x+(span.right-span.left)*bolt.ratio));this.assets.sample(bolt.sprite,'afterbolt-preview',t);bolt.sprite.setPosition(bx,span.y(bx)).setCrop(0,0,192,276);}
  if(f.horizontal&&f.active){
   // A flat-only replacement; ramps deliberately keep the existing authoritative cue.
   f.live.sprites.forEach(sprite=>sprite.setVisible(false));
   if(age<AFTERMATH.spreadMs){this.assets.sample(f.spread,'current-spread-preview',age);f.spread.setPosition(x,y+4*SCALE);this.crop(f.spread,'current-spread',x,span.left,span.right);f.loops.forEach(o=>o.setVisible(false));}
   else{
    f.spread.setVisible(false);const count=Math.min(AFTERMATH.maxSegments,Math.ceil((span.right-span.left)/AFTERMATH.loopWidth));
    while(f.loops.length<count)f.loops.push(this.make('surface-flat-loop',0,0,550));
    f.loops.forEach((sprite,i)=>{if(i>=count){sprite.setVisible(false);return;}const sx=span.left+i*AFTERMATH.loopWidth,remaining=Math.max(0,f.live.until-now),fade=remaining<1500?(.28+.72*remaining/1500)*(.7+.3*Math.sin(age*.025)):1;this.assets.sample(sprite,'surface-flat-loop',age-AFTERMATH.spreadMs+i*220);sprite.setPosition(sx,y).setAlpha(fade);this.crop(sprite,'surface-flat-loop',sx,span.left,span.right);});
   }
  }else{f.spread?.setVisible(false);f.loops.forEach(o=>o.setVisible(false));}
  if(f.capture){for(const [key,at] of [['spread',220],['field',1600],['scorch',6300]])if(age>=at&&!f[key+'Saved']){f[key+'Saved']=true;this.vfx.scavengerCall.captureFrame('scavenger-'+key+'.png');}}
  if(age>=AFTERMATH.scorchHoldMs+AFTERMATH.scorchFadeMs||(!f.horizontal&&!f.active&&age>600))this.remove(f.id);
 }
 update(){
  const s=this.s,now=s.encounter.clock;if(s.inspection||s.encounter.result||now<(this.lastClock??now)){this.clear();this.lastClock=now;return;}this.lastClock=now;
  if(this.sky){const q=this.sky;if(q.fallAt===undefined)Object.assign(q,cloudAnchor(s));this.assets.sample(q.sprite,'sky-response-preview',Math.min(500,now-q.at));q.sprite.setPosition(q.x,q.y).setAlpha(q.fallAt===undefined?1:Math.max(0,1-(now-q.fallAt)/450));if(q.capture&&!q.saved&&now-q.at>=180){q.saved=true;this.vfx.scavengerCall.captureFrame('scavenger-sky.png');}if(q.fallAt!==undefined&&now-q.fallAt>=450)this.clearSky();}
  for(const f of [...this.fields.values()])this.renderField(f,now);
  while(this.ended.size>32)this.ended.delete(this.ended.values().next().value);
 }
 clearSky(){this.sky?.sprite.destroy();this.sky=null;}
 remove(id){const f=this.fields.get(id);if(!f)return;for(const sprite of f.live.sprites||[])if(sprite.active)sprite.setVisible(true);f.spread?.destroy();f.scorch?.destroy();f.loops.forEach(s=>s.destroy());f.bolts.forEach(b=>b.sprite.destroy());this.fields.delete(id);}
 clear(){this.clearSky();for(const id of [...this.fields.keys()])this.remove(id);this.ended.clear();}
 destroy(){this.clear();}
}

