/** Independent visual-only response to FullPortAnchorSweep's guard-break event. */
export const GUARD_BREAK_SCALE=25/12;
export const GUARD_BREAK_LIMITS={maxEffects:40,shieldMs:300,trailInterval:65,trailLife:480,maxTrail:20,landingLife:650,maxFlight:5000};
export default class AnchorGuardBreakVfx {
 static preload(s){const root='assets/vfx/anchor-guard-break/';s.load.spritesheet('anchor-gb-shield',root+'shield-break.png',{frameWidth:72,frameHeight:72});s.load.spritesheet('anchor-gb-dust',root+'dust.png',{frameWidth:64,frameHeight:64});s.load.audio('anchor-gb-metal',root+'metal-break.wav');}
 constructor(s){
  this.s=s;this.effects=[];this.metrics={breaks:0,landings:0,sounds:0};this.seen=new Set();this.flight=null;this.dead=false;this.lastClock=s.encounter?.clock??0;this.sounds=new Set();
  this.onBreak=p=>this.play(p);this.onTick=()=>this.update();this.onShutdown=()=>this.destroy();
  s.events.on('anchor-guard-break',this.onBreak);s.events.on('postupdate',this.onTick);s.events.once('shutdown',this.onShutdown);
 }
 spawn(kind,x,y,{alpha=1,vx=0,vy=0,flip=false}={}){
  if(this.effects.length>=GUARD_BREAK_LIMITS.maxEffects)return null;
  const shield=kind==='shield',sprite=this.s.add.sprite(x,y,shield?'anchor-gb-shield':'anchor-gb-dust',0).setScale(GUARD_BREAK_SCALE).setDepth(shield?5502:439).setAlpha(alpha).setFlipX(flip);
  if(kind==='landing')sprite.setOrigin(.5,1);
  this.s.uiCamera?.ignore(sprite);
  const fx={kind,sprite,at:this.s.encounter.clock,x,y,vx,vy,alpha,life:shield?300:kind==='landing'?650:480};this.effects.push(fx);return fx;
 }
 play(p){
  if(this.dead||this.s.inspection||this.s.encounter?.result||!p?.castId||this.seen.has(p.castId)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
  this.seen.add(p.castId);this.metrics.breaks++;
  // Anchor the broken shield at the collision, not on the flying character.
  this.spawn('shield',p.x,p.y,{flip:p.direction<0});
  this.flight={at:this.s.encounter.clock,seenAir:false,lastTrail:-Infinity,trailCount:0,direction:p.direction<0?-1:1};
  if(this.s.skillAudio?.find('anchor',p.castId)?.guardBreakSound)this.metrics.sounds++;
  if(!this.s.skillAudio&&this.s.cache.audio.exists('anchor-gb-metal')){
   const sound=this.s.sound.add('anchor-gb-metal',{volume:.5});this.sounds.add(sound);sound.once('complete',()=>{this.sounds.delete(sound);sound.destroy();});sound.play();this.metrics.sounds++;
  }
 }
 update(){
  if(this.dead)return;const s=this.s,now=s.encounter?.clock??this.lastClock;
  if(s.inspection||s.encounter?.result){this.clear();this.lastClock=now;return;}
  if(now<this.lastClock){this.clear();this.seen.clear();this.lastClock=now;return;}
  if(now===this.lastClock)return;this.lastClock=now;
  for(const f of this.effects){const age=now-f.at;if(age>=f.life){f.sprite.destroy();continue;}
   const frame=f.kind==='shield'?Math.min(5,Math.floor(age/50)):Math.min(7,Math.floor(age/f.life*8));
   f.sprite.setFrame(frame).setPosition(f.x+f.vx*age/1000,f.y+f.vy*age/1000).setAlpha(f.alpha*Math.min(1,(f.life-age)/150));
  }
  this.effects=this.effects.filter(f=>f.sprite.active);
  const f=this.flight,b=s.player?.body;if(!f||!b)return;
  const elapsed=now-f.at,vy=b.velocity?.y??0,ground=Boolean(b.blocked?.down||b.touching?.down||s.rampContact);
  // Core sets upward velocity after emitting; ignore stale grounded flags in that first tick.
  if(vy<-20||(!ground&&elapsed>=16))f.seenAir=true;
  if(f.seenAir&&ground&&vy>=-10&&elapsed>=80){
   this.metrics.landings++;this.spawn('landing',b.center.x,b.bottom,{alpha:.6,vx:-25});this.spawn('landing',b.center.x,b.bottom,{alpha:.45,vx:25,flip:true});this.flight=null;return;
  }
  if(elapsed>=GUARD_BREAK_LIMITS.maxFlight){this.flight=null;return;}
  if(f.seenAir&&f.trailCount<GUARD_BREAK_LIMITS.maxTrail&&now-f.lastTrail>=GUARD_BREAK_LIMITS.trailInterval){
   f.lastTrail=now;f.trailCount++;this.spawn('trail',b.center.x-f.direction*18,b.center.y+15,{alpha:.25,vx:-f.direction*30,vy:12});
  }
 }
 clear(){for(const f of this.effects)f.sprite.destroy();this.effects=[];this.flight=null;for(const sound of this.sounds){sound.stop();sound.destroy();}this.sounds.clear();}
 destroy(){if(this.dead)return;this.dead=true;this.clear();this.s.events.off('anchor-guard-break',this.onBreak);this.s.events.off('postupdate',this.onTick);this.s.events.off('shutdown',this.onShutdown);this.seen.clear();}
}
