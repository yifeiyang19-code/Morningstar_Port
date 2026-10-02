/** One world clock and one interface clock for the formal port scene. */
export const TIME_TUNING = Object.freeze({bulletScale:0.20,recoveryMs:200,maxFrameMs:50});
export const worldNow = scene => scene.clocks?.worldNow ?? scene.time?.now ?? 0;
export const uiNow = scene => scene.clocks?.uiNow ?? scene.time?.now ?? 0;
const clampScale = n => Math.max(0,Math.min(1,Number(n)||0));

export default class FullPortTime {
 constructor(scene,{install=true}={}) {
  this.scene=scene;this.worldNow=0;this.uiNow=scene.time?.now??0;
  this.worldDelta=0;this.uiDelta=0;this.worldScale=1;this.worldPaused=false;
  this.targetScale=1;this.scale=1;this.transition=null;this.pauses=new Map();
  this.domains=new WeakMap();this.rates=new WeakMap();this.tweenUpdates=new Map();this.tweenFactories=new Map();this.pausedTimers=new Set();this.dead=false;
  scene.clocks=this;
  if(install)this.install();
 }
 setWorldScale(value,{transitionMs=0,reason='manual'}={}) {
  const to=clampScale(value),from=this.scale;
  this.targetScale=to;
  this.transition=transitionMs>0?{from,to,at:this.uiNow,duration:transitionMs}:null;
  if(!this.transition)this.scale=to;
  this.applyScale();
  this.scene.events?.emit?.('world-time-scale',{scale:this.worldScale,target:to,reason,worldMs:this.worldNow,uiMs:this.uiNow});
  return this.snapshot();
 }
 setBulletTime(open){return this.setWorldScale(open?TIME_TUNING.bulletScale:1,{transitionMs:open?0:TIME_TUNING.recoveryMs,reason:open?'console-open':'console-close'});}
 pause(reason,{durationMs}={}) {
  this.pauses.set(reason,Number.isFinite(durationMs)?this.uiNow+Math.max(0,durationMs):Infinity);
  this.applyScale();return this.snapshot();
 }
 resume(reason){this.pauses.delete(reason);this.applyScale();return this.snapshot();}
 register(object,{domain='world'}={}) {
  if(object&&typeof object==='object')this.domains.set(object,domain);
  return object;
 }
 domain(object){
  for(let item=object;item;item=item.parentContainer){const domain=this.domains.get(item)??item.clockDomain;if(domain)return domain;}
  return 'world';
 }
 scaleAt(at){
  const t=this.transition;if(!t)return this.scale;
  const p=Math.max(0,Math.min(1,(at-t.at)/t.duration));return t.from+(t.to-t.from)*p;
 }
 advance(_time,delta=0) {
  if(this.dead)return;
  const start=this.uiNow;this.uiDelta=Math.max(0,Number(delta)||0);this.uiNow+=this.uiDelta;
  // Integrate transitions and finite hit stops across their exact UI deadlines.
  const points=[start,this.uiNow];
  if(this.transition){const end=this.transition.at+this.transition.duration;if(end>start&&end<this.uiNow)points.push(end);}
  for(const until of this.pauses.values())if(until>start&&until<this.uiNow)points.push(until);
  points.sort((a,b)=>a-b);let integrated=0;
  const externallyPaused=!!(this.scene.overviewOpen||this.scene.exporting);
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],mid=(a+b)/2;
   if(!externallyPaused&&![...this.pauses.values()].some(until=>until>mid))integrated+=(b-a)*(this.scaleAt(a)+this.scaleAt(b))/2;
  }
  // Match the existing encounter's frame cap, preserving one shared simulation delta.
  this.worldDelta=this.uiDelta?integrated*Math.min(this.uiDelta,TIME_TUNING.maxFrameMs)/this.uiDelta:0;
  this.worldNow+=this.worldDelta;this.scale=this.scaleAt(this.uiNow);
  if(this.transition&&this.uiNow>=this.transition.at+this.transition.duration)this.transition=null;
  for(const [reason,until] of this.pauses)if(until<=this.uiNow)this.pauses.delete(reason);
  this.applyScale();this.syncNative();
 }
 applyScale(){
  this.worldPaused=!!(this.scene.overviewOpen||this.scene.exporting||this.pauses.size||this.scale===0);
  this.worldScale=this.worldPaused?0:this.scale;
 }
 scaledRate(target,key,multiplier){
  let keys=this.rates.get(target);if(!keys){keys=new Map();this.rates.set(target,keys);}
  let q=keys.get(key);
  if(!q){q={base:target[key]??1,last:target[key]??1};keys.set(key,q);}
  else if(target[key]!==q.last)q.base=target[key]??1;
  target[key]=q.last=q.base*multiplier;
 }
 syncNative(){
  const s=this.scene;
  // Per-item scale keeps UI tweens/timers live even while the world is stopped.
  for(const tween of s.tweens?.getTweens?.()??[])this.syncTween(tween);
  for(const tween of this.tweenUpdates.keys())if(tween.isDestroyed?.())this.tweenUpdates.delete(tween);
  for(const timer of [...(s.time?._active??[]),...(s.time?._pendingInsertion??[])]){
   const scale=this.domain(timer)==='ui'?1:(this.uiDelta?this.worldDelta/this.uiDelta:this.worldScale);
   this.scaledRate(timer,'timeScale',scale);
   if(scale===0&&!timer.paused){timer.paused=true;this.pausedTimers.add(timer);}
   else if(scale>0&&this.pausedTimers.has(timer)){timer.paused=false;this.pausedTimers.delete(timer);}
  }
 }
 syncTween(tween){
  if(this.tweenUpdates.has(tween))return;
  const update=tween.update,clock=this;this.tweenUpdates.set(tween,update);
  tween.update=function(delta){
   const amount=clock.domain(this)==='ui'?delta:(clock.uiDelta?delta*clock.worldDelta/clock.uiDelta:0);
   return amount>0?update.call(this,amount):false;
  };
 }
 install(){
  const s=this.scene;
  this.physicsWorld=s.physics?.world;
  // Feed Arcade world milliseconds, retaining its fixed 60Hz steps and POST_UPDATE.
  s.physics?.disableUpdate?.();
  this.updateList=s.sys?.updateList;
  if(this.updateList)s.events.off('update',this.updateList.sceneUpdate,this.updateList);
  if(s.tweens){
   this.getTweenDelta=s.tweens.getDelta;s.tweens.getDelta=()=>this.uiDelta;
   // Tweens created from a tween callback can run in this very manager step.
   for(const name of ['add','chain','existing','addCounter']){
    const factory=s.tweens[name];if(!factory)continue;this.tweenFactories.set(name,factory);const clock=this;
    s.tweens[name]=function(...args){const result=factory.apply(this,args);for(const tween of this.getTweens())clock.syncTween(tween);return result;};
   }
  }
  this.onPre=(time,delta)=>this.advance(time,delta);
  this.onPhysics=time=>{
   for(const object of this.updateList?._active??[]){
    const ui=this.domain(object)==='ui',delta=ui?this.uiDelta:this.worldDelta;
    if(object.active&&delta>0)object.preUpdate(ui?this.uiNow:this.worldNow,delta);
   }
   if(this.worldDelta>0)this.physicsWorld?.update(time,this.worldDelta);
  };
  this.onShutdown=()=>this.destroy();
  s.events.on('preupdate',this.onPre);s.events.on('update',this.onPhysics);
  s.events.once('shutdown',this.onShutdown);
 }
 snapshot(){return {worldNow:this.worldNow,worldDelta:this.worldDelta,worldScale:this.worldScale,worldPaused:this.worldPaused,uiNow:this.uiNow,uiDelta:this.uiDelta,targetScale:this.targetScale,pauseReasons:[...this.pauses.keys()]};}
 destroy(){
  if(this.dead)return;this.dead=true;const s=this.scene;
  s.events?.off?.('preupdate',this.onPre);s.events?.off?.('update',this.onPhysics);s.events?.off?.('shutdown',this.onShutdown);
  for(const [tween,update] of this.tweenUpdates)tween.update=update;this.tweenUpdates.clear();
  if(s.tweens&&this.getTweenDelta)s.tweens.getDelta=this.getTweenDelta;
  for(const [name,factory] of this.tweenFactories)s.tweens[name]=factory;this.tweenFactories.clear();
  this.worldScale=1;this.worldPaused=false;
  for(const timer of [...(s.time?._active??[]),...(s.time?._pendingInsertion??[])])this.scaledRate(timer,'timeScale',1);
  for(const timer of this.pausedTimers)timer.paused=false;this.pausedTimers.clear();this.pauses.clear();
  if(s.clocks===this)s.clocks=null;
 }
}
