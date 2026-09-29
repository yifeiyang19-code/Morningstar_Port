import VfxAssetPackage from './VfxAssetPackage.js';
const ID='skill.scavenger',LAYERS=[['lightning-edge',560],['lightning-body',561],['lightning-core',562]];
export const fallReveal=(now,at,duration)=>Math.max(0,Math.min(1,(now-at)/Math.max(1,duration)));
/** Visual strike only; launch/impact/cancel are authoritative skill events. */
export default class ScavengerLightning {
 static preload(s){VfxAssetPackage.preload(s,ID,'assets/vfx/skills/scavenger');}
 constructor(s,vfx){this.s=s;this.vfx=vfx;this.assets=new VfxAssetPackage(s,ID);this.casts=new Map();this.ended=new Set();}
 create(p){const effect={id:p.castId,x:p.x,y:p.y,at:p.at,duration:p.remainingMs||450,phase:'fall',capture:!!this.vfx.scavengerCall?.recording,sprites:LAYERS.map(([id,depth])=>({id,sprite:this.assets.create(id,p.x,p.y,depth)}))};this.casts.set(p.castId,effect);return effect;}
 play(type,p){
  if(type==='call')this.ended.delete(p.castId);
  if(type==='cancel'||type==='field-end'){this.remove(p.castId);this.ended.add(p.castId);return;}
  if(!['fall','impact'].includes(type)||this.ended.has(p.castId))return;
  let effect=this.casts.get(p.castId);
  if(type==='fall'){if(effect)return;effect=this.create(p);}
  else {if(effect?.phase==='impact')return;effect??=this.create(p);effect.phase='impact';effect.at=p.at;effect.x=p.x;effect.y=p.y;this.vfx.accent({hitstop:100});}
  this.render(effect,p.at);
 }
 render(effect,now){
  const falling=effect.phase==='fall',age=Math.max(0,now-effect.at);
  let visible=false;
  for(const {id,sprite} of effect.sprites){
   const spec=this.assets.sheets.get(id),animation=this.assets.animations.get(id+'-preview');
   const lead=animation.durationsMs[0]+animation.durationsMs[1];
   // The full source touches ground; cropping reveals only the advancing upper segment before impact.
   const result=this.assets.sample(sprite,id+'-preview',falling?Math.min(lead-.001,age):lead+age);
   sprite.setPosition(effect.x,effect.y);
   if(falling)sprite.setCrop(0,0,spec.frameWidth,Math.floor(spec.pivot.y*fallReveal(now,effect.at,effect.duration)));else sprite.setCrop();
   visible ||= result.visible;
  }
  return visible;
 }
 update(){
  const s=this.s,now=s.encounter.clock;
  if(s.inspection||s.encounter.result||now<(this.lastClock??now)){this.clear();this.lastClock=now;return;}
  this.lastClock=now;
  const action=s.encounter.pressure.skills.action;
  for(const beam of s.encounter.pressure.skills.beams||[])for(const sprite of beam.sprites)if(sprite.anims?.currentAnim?.key==='scavenger_burst')sprite.setVisible(false);
  if(action?.kind==='scavenger')for(const marker of action.cue?.markers||[])marker.setDepth(700);
  for(const effect of [...this.casts.values()]){
   if(effect.capture){const tag=effect.phase==='impact'?'impact':'fall';if(!effect[tag+'Saved']&&now-effect.at>=(tag==='impact'?40:230)){effect[tag+'Saved']=true;this.vfx.scavengerCall.captureFrame('scavenger-'+tag+'.png');}}
   if(!this.render(effect,now)){this.remove(effect.id);this.ended.add(effect.id);}
   else if(effect.phase==='fall'){
    const action=s.encounter.pressure.skills.action;
    if(action?.id===effect.id)action.cue?.flare?.setVisible(false);
    if(now-effect.at>effect.duration+1000){this.remove(effect.id);this.ended.add(effect.id);}
   }
  }
  while(this.ended.size>32)this.ended.delete(this.ended.values().next().value);
 }
 remove(id){const effect=this.casts.get(id);effect?.sprites.forEach(x=>x.sprite.destroy());this.casts.delete(id);}
 clear(){for(const id of this.casts.keys())this.remove(id);this.ended.clear();}
 destroy(){this.clear();}
}
