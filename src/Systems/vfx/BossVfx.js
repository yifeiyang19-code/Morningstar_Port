import installPoseReview, {preloadPoseReview} from './ScavengerPoseReview.js';
import MissileWarning from './MissileWarning.js';
import installVfxCapture from './VfxCapture.js';
/** Visual-only missile presentation. Collision and damage stay with FullPortArsenal. */
export const VFX_SCALE=25/12;
export const VFX_LIMITS={perCast:300,screen:800,hitstop:80,flashAlpha:.25,zoom:1.02,rebound:150};
export const READABILITY={impactAlpha:1.8,smokeAlpha:.32,playerImpactAlpha:1.25,playerSmokeAlpha:.15,coreLife:1000/12,trailSamples:8};
export function overlaps(a,b){return Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2;}
// Summed layer alpha may exceed 1; each sprite remains <= 1. This keeps fire solid while bounding salvo overlap.
export function layerOpacity(layer,layers,player){
 const near=layers.filter(other=>other.group===layer.group&&overlaps(layer,other));
 const weight=near.reduce((sum,other)=>sum+other.weight,0);
 const impact=layer.group==='impact';
 const limit=player&&overlaps(layer,player)?(impact?READABILITY.playerImpactAlpha:READABILITY.playerSmokeAlpha):(impact?READABILITY.impactAlpha:READABILITY.smokeAlpha);
 return layer.weight*Math.min(1,limit/Math.max(weight,.00001));
}
let hitstopSerial=0;
const SHEETS={explosion:[288,160,10,24,25/6],core:[288,160,10,24,25/6],charge:[96,54,8,14,VFX_SCALE],smoke:[48,48,6,12,VFX_SCALE],dust:[128,128,8,12,VFX_SCALE],fireball:[96,96,8,24,25/6],debris:[6,6,4,12,VFX_SCALE],muzzle:[72,40,8,24,VFX_SCALE]};
export default class BossVfx {
 static preload(s){
  preloadPoseReview(s);
  for(const [name,[frameWidth,frameHeight]] of Object.entries(SHEETS))s.load.spritesheet('vfx-'+name,`assets/vfx/${name}.png`,{frameWidth,frameHeight});
  for(let i=0;i<4;i++)s.load.spritesheet('vfx-missile-'+i,`assets/vfx/missile-${i}.png`,{frameWidth:80,frameHeight:80});
  s.load.image('vfx-white','assets/vfx/white.png');
 }
 constructor(s){
  this.s=s;this.effects=[];this.missiles=new Map();this.budgets=new Map();this.now=0;this.syncNow();this.lastUpdateWorld=this.now;this.hitstopReason='boss-hitstop:vfx:'+(++hitstopSerial);this.lastImpact=-Infinity;this.metrics={peak:0,impacts:0,flashes:0,hitstops:0,hitstopUnavailable:0};
  this.tick=this.update.bind(this);s.events.on('postupdate',this.tick);installVfxCapture(s,this);installPoseReview(s);
  s.events.once('shutdown',()=>this.destroy());
 }
 // Presentation age follows the same world clock as physical missiles.
 // Older main builds have only encounter.clock; no separate raw postupdate clock.
 syncNow(delta=0){
  const world=this.s.clocks?.worldNow??this.s.encounter?.clock;
  this.now=Number.isFinite(world)?world:this.now+Math.min(Math.max(Number(delta)||0,0),50);return this.now;
 }
 spawn(name,x,y,{castId='standalone',depth=440,life,alpha=1,vx=0,vy=0,gravity=0,delay=0,frame=null,add=false,group=null}={}){
  this.syncNow();const used=this.budgets.get(castId)||0;if(used>=VFX_LIMITS.perCast||this.effects.length+this.missiles.size>=VFX_LIMITS.screen)return null;
  this.budgets.set(castId,used+1);const spec=SHEETS[name];
  const sprite=this.s.add.sprite(x,y,'vfx-'+name,frame??0).setScale(spec[4]).setDepth(depth).setAlpha(alpha);
  if(add)sprite.setBlendMode(Phaser.BlendModes.ADD);
  const fx={sprite,name,at:this.now+delay,motionAt:this.now+delay,life:life??spec[2]/spec[3]*1000,alpha,vx,vy,gravity,frame,castId,group};this.effects.push(fx);if(delay)sprite.setVisible(false);return fx;
 }
 play(name,p={}){
  this.syncNow();
  if(name.startsWith('scavenger.')){this.s.scavengerPresentation?.play(name,p);return;}
  const {castId='standalone',x=0,y=0,angle=0}=p;
  if(name==='missile.charge'){
   this.charge={castId,action:p.action,arsenal:p.arsenal,at:this.now};
   this.arsenal=p.arsenal;
   this.warning?.destroy();this.warning=new MissileWarning(this.s,p.action);
   this.charge.fx=this.spawn('charge',x,y,{castId,depth:445,life:p.action.warningMs||1400,add:true});
  }else if(name==='missile.launch'){
   this.spawn('muzzle',x,y,{castId,depth:447,add:true});
   const m=p.missile;m.sprite.setVisible(false);
   const sprite=this.s.add.sprite(x,y,'vfx-missile-0',0).setScale(VFX_SCALE).setDepth(446);
   this.missiles.set(m,{sprite,castId,at:this.now,trail:0,trailAt:0});
  }else if(name==='missile.flight'){
   const m=p.missile,v=this.missiles.get(m);if(!v)return;
   const frame=((Math.round(m.angle*180/Math.PI/5)%72)+72)%72;
   v.sprite.setTexture('vfx-missile-'+(Math.floor((this.now-v.at)/50)%4),frame).setPosition(m.x,m.y);
   if(m.done){v.sprite.destroy();this.missiles.delete(m);if(m.travel<=p.range)this.play('missile.impact',{castId,x:m.x,y:m.y});}
   else if(v.trail<READABILITY.trailSamples&&m.travel>=v.trailAt){
    this.spawn('dust',m.x-Math.cos(m.angle)*48,m.y-Math.sin(m.angle)*48,{castId,depth:435,life:700,alpha:.28,vy:-25,group:'smoke'});v.trail++;v.trailAt=m.travel+270;
   }
  }else if(name==='missile.impact'){
   this.metrics.impacts++;
   this.spawn('explosion',x,y,{castId,depth:440,alpha:.95,group:'impact'});
   this.spawn('fireball',x,y,{castId,depth:441,alpha:.9,group:'impact'});
   this.spawn('core',x,y,{castId,depth:442,add:true,alpha:.3,life:READABILITY.coreLife,group:'impact'});
   this.spawn('dust',x,y,{castId,depth:439,life:1200,delay:100,vy:-40,alpha:.32,group:'smoke'});
   for(let i=0;i<4;i++)this.spawn('debris',x,y,{castId,depth:443,life:700+i*80,frame:i,vx:(i-1.5)*115,vy:-150-(i%2)*100,gravity:600});
   // Dense salvos share a single impact accent; never chain a full-screen flash per missile.
   if(this.now-this.lastImpact>=450){this.lastImpact=this.now;this.accent();this.sound('drone_bomb_explosion_clean',.24,{x,y});this.sound('tumie_aftershock_clean',.1,{x,y});}
  }else if(name==='missile.cancel'){
   if(this.charge?.castId===castId){this.charge.fx?.sprite.destroy();this.warning?.destroy();this.charge=null;}
   for(const [m,v] of this.missiles)if(v.castId===castId){v.sprite.destroy();this.missiles.delete(m);}
   // Completed explosions keep their own decay. Cancel only attached charge/projectile visuals.
  }
 }
 sound(key,volume,position){if(this.s.cache.audio.exists(key))return this.s.audioSystem?.playKey(key,{volume,position});}
 accent({hitstop=VFX_LIMITS.hitstop}={}){
  const s=this.s,c=s.cameras.main;if(s.overviewOpen||s.exporting||!s.sys.isActive())return;
  this.syncNow();this.zoomBase??=c.zoom;this.zoomAt=this.now;c.setZoom(this.zoomBase*VFX_LIMITS.zoom);
  const p=s.player.body.center;
  const flash=s.add.image(p.x,p.y,'vfx-white').setDisplaySize(c.width/c.zoom,c.height/c.zoom).setDepth(7999).setAlpha(VFX_LIMITS.flashAlpha);
  // Warning graphics live above impact layers; white overlay remains below the UI.
  s.uiCamera?.ignore(flash);this.metrics.flashes++;
  const hide=()=>{flash.destroy();};s.game.events.once('postrender',hide);
  this.flashCleanup=()=>{s.game.events.off('postrender',hide);if(flash.active)flash.destroy();};
  // UI, music and the scene keep running; the clock owns the finite world pause.
  // Each adapter owns one reason, so shutdown cannot release a panel/map pause.
  if(s.clocks?.pause&&s.clocks?.resume){
   this.hitstopClock=s.clocks;this.hitstopClock.pause(this.hitstopReason,{durationMs:hitstop});this.metrics.hitstops++;
  }else this.metrics.hitstopUnavailable++; // Historical preview cannot pause the entire scene.
 }
 update(time,delta){
  const s=this.s;if(s.overviewOpen||s.exporting)return;this.syncNow(delta);
  const dt=Math.min(50,Math.max(0,this.now-this.lastUpdateWorld));this.lastUpdateWorld=this.now;
  if(this.zoomBase!==undefined){const t=Math.min(1,(this.now-this.zoomAt)/VFX_LIMITS.rebound);s.cameras.main.setZoom(this.zoomBase*(1+.02*(1-t)*(1-t)));if(t===1)this.zoomBase=undefined;}
  if(this.arsenal?.action?.kind==='missiles')this.arsenal.cannon.setVisible(false);
  const q=this.charge;
  if(q){
   if(q.arsenal.action!==q.action||q.action.viewStopped||q.action.fired){q.fx?.sprite.destroy();this.warning?.destroy();this.charge=null;}
   else if(q.fx?.sprite.active){const b=s.boss.body;q.fx.sprite.setPosition(b.center.x,b.center.y-18);}
   // Suppress the legacy straight ray: it misrepresents a fan of guided missiles.
   q.arsenal.fx.clear();q.arsenal.cannon.setVisible(false);
   if(this.warning?.active)this.warning.update(this.now-q.at);
  }
  for(const f of this.effects){
   const age=this.now-f.at;if(!f.sprite.active)continue;if(age<0)continue;
   if(age>=f.life){f.sprite.destroy();continue;}
   const spec=SHEETS[f.name];f.sprite.setVisible(true).setFrame(f.frame??Math.min(spec[2]-1,Math.floor(age*spec[3]/1000)));
   // A sprite born before this postupdate must not move through time before its birth.
   const moveDt=Math.min(dt,Math.max(0,this.now-f.motionAt));f.motionAt=this.now;
   f.vy+=f.gravity*moveDt/1000;f.sprite.x+=f.vx*moveDt/1000;f.sprite.y+=f.vy*moveDt/1000;
   f.weight=f.alpha*Math.min(1,(f.life-age)/Math.min(250,f.life));
   f.sprite.setAlpha(f.weight);
  }
  this.effects=this.effects.filter(f=>f.sprite.active);
  const layers=this.effects.filter(f=>f.group&&this.now>=f.at).map(f=>{const spec=SHEETS[f.name];return {f,group:f.group,weight:f.weight,x:f.sprite.x,y:f.sprite.y,w:spec[0]*spec[4],h:spec[1]*spec[4]};});
  const b=s.player.body,player={x:b.center.x,y:b.center.y,w:(b.width||34)+32,h:(b.height||70)+32};
  for(const layer of layers)layer.f.sprite.setAlpha(layerOpacity(layer,layers,player));this.metrics.peak=Math.max(this.metrics.peak,this.effects.length+this.missiles.size);
  for(const key of this.budgets.keys())if(!this.effects.some(f=>f.castId===key)&&![...this.missiles.values()].some(m=>m.castId===key)&&this.charge?.castId!==key)this.budgets.delete(key);
 }
 destroy(){this.dead=true;this.warning?.destroy();this.hitstopClock?.resume(this.hitstopReason);this.flashCleanup?.();this.s.events.off('postupdate',this.tick);if(this.zoomBase!==undefined)this.s.cameras.main.setZoom(this.zoomBase);for(const f of this.effects)f.sprite.destroy();for(const v of this.missiles.values())v.sprite.destroy();this.effects=[];this.missiles.clear();this.budgets.clear();}
}
