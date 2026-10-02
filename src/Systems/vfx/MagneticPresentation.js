/** Presentation adapter only: positions, aims and lifetimes come from the skill core.
 * An approved asset driver may implement play/update/onCrateMode/onCrateRemoved/
 * hasActive/clear/destroy. No driver means no art is loaded or drawn.
 */
export const MAGNETIC_EVENTS = Object.freeze([
 'gather','lock','fire','hit','magnetize','home','demagnetize','reflect','reflect-hit','end'
]);
export const MAGNETIC_MODES = Object.freeze([
 'gather','array','lock','shot','home-windup','home','reflect','return','drop'
]);
const POWERED = new Set(['gather','array','lock','shot','home-windup','home','reflect']);
const hasId = id => id !== null && id !== undefined;
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const payloadCopy = p => ({...p, ...(p.boss ? {boss:{...p.boss}} : {}),
 ...(p.crates ? {crates:p.crates.map(b=>({...b}))} : {}),
 ...(p.crateIds ? {crateIds:[...p.crateIds]} : {})});

export default class MagneticPresentation {
 constructor(scene,effects=null) {
  this.s=scene;this.effects=effects;this.casts=new Map();this.retired=new Set();
  this.dead=false;this.coreReady=false;this.lastClock=scene.encounter.clock;this.metrics={events:0,casts:0};
  this.handlers=new Map();
  for(const type of MAGNETIC_EVENTS) {
   const handler=p=>this.play(type,p);this.handlers.set('magnetic-'+type,handler);
   scene.events.on('magnetic-'+type,handler);
  }
  this.tick=()=>this.update();this.shutdown=()=>this.destroy();
  scene.events.on('postupdate',this.tick);scene.events.once('shutdown',this.shutdown);
 }
 get status(){return this.effects?'awaiting-review':'waiting-assets';}
 context(id) {
  if(!hasId(id)||this.retired.has(id))return null;
  if(!this.casts.has(id)) {
   this.casts.set(id,{id,at:this.s.encounter.clock,stage:null,ended:false,endReason:null,
    boss:null,crates:new Map(),magnetized:null,objects:[]});this.metrics.casts++;
  }
  return this.casts.get(id);
 }
 setCrate(c,data) {
  if(!hasId(data.crateId)||!point(data)||!MAGNETIC_MODES.includes(data.mode))return null;
  const previous=c.crates.get(data.crateId),oldMode=previous?.mode;
  const crate=previous||{crateId:data.crateId,at:this.s.encounter.clock};
  Object.assign(crate,data,{castId:c.id,powered:POWERED.has(data.mode)});
  if(oldMode!==crate.mode)crate.modeAt=this.s.encounter.clock;
  c.crates.set(crate.crateId,crate);
  if(oldMode!==crate.mode)this.effects?.onCrateMode?.(crate,oldMode,c);
  return crate;
 }
 play(name,p={}) {
  const type=name.startsWith('magnetic-')?name.slice(9):name.startsWith('magnetic.')?name.slice(9):name;
  if(this.dead||!MAGNETIC_EVENTS.includes(type)||!hasId(p?.castId))return;
  if(this.s.inspection||this.s.encounter.result){this.clear();return;}
  const c=this.context(p.castId);if(!c)return;
  const now=this.s.encounter.clock,data=payloadCopy(p);
  if(type==='gather') {
   c.stage='gather';c.boss=data.boss;
   for(const b of data.crates||[])this.setCrate(c,{...b,crateId:b.id,mode:'gather'});
  } else if(type==='lock') {
   c.stage='volley';this.setCrate(c,{...data,mode:'lock',lockAt:now});
  } else if(type==='fire') {
   this.setCrate(c,{...data,mode:'shot',firedAt:now});
  } else if(type==='home') {
   this.setCrate(c,{...data,mode:'home-windup',windupAt:now});
  } else if(type==='reflect') {
   this.setCrate(c,{...data,mode:'reflect',reflectedAt:now});
  } else if(type==='hit'||type==='reflect-hit') {
   const b=c.crates.get(p.crateId);
   // Player contact is not a flight endpoint. The core retains the real crate
   // and its flight mode until range end, loss of magnetism or a Boss impact.
   if(b)this.setCrate(c,{...b,...data,...(type==='reflect-hit'||p.target==='range-end'?{mode:'drop'}:{playerHit:p.target==='player'||b.playerHit})});
  } else if(type==='magnetize') {
   c.magnetized={until:now+p.durationMs,x:p.x,y:p.y,at:now};
  } else if(type==='demagnetize') {
   c.magnetized=null;
   for(const b of c.crates.values())if(b.mode==='home'||b.mode==='home-windup')this.setCrate(c,{...b,mode:'drop'});
  } else if(type==='end') {
   c.ended=true;c.endReason=p.reason;c.stage='ended';
   for(const b of c.crates.values())if(['gather','array','lock'].includes(b.mode))this.setCrate(c,{...b,mode:'return'});
  }
  this.metrics.events++;this.effects?.play?.(type,data,c);
 }
 update() {
  if(this.dead)return;
  const s=this.s;if(s.inspection||s.encounter.result){this.clear();return;}
  if(s.overviewOpen||s.exporting)return;
  const now=s.encounter.clock;
  if(now<this.lastClock){this.clear();this.lastClock=now;return;}
  this.lastClock=now;
  const core=s.encounter.pressure?.magnetic;
  if(typeof core?.presentationState!=='function'){this.coreReady=false;return;}
  const snapshot=core.presentationState();
  if(!snapshot||!Array.isArray(snapshot.crates)){this.coreReady=false;return;}
  this.coreReady=true;const seen=new Map();
  if(hasId(snapshot.castId)) {
   const c=this.context(snapshot.castId);
   if(c&&!c.ended){c.stage=snapshot.stage;c.recoverAt=snapshot.recoverAt;}
  }
  for(const state of snapshot.crates) {
   const c=this.context(state.castId);if(!c)continue;
   if(state.castId!==snapshot.castId&&!c.ended){c.ended=true;c.stage='ended';}
   if(!seen.has(c.id))seen.set(c.id,new Set());
   if(this.setCrate(c,{...state}))seen.get(c.id).add(state.crateId);
  }
  const m=snapshot.magnetized;
  if(hasId(m?.castId))this.context(m.castId);
  for(const c of [...this.casts.values()]) {
   if(c.id!==snapshot.castId&&!c.ended){c.ended=true;c.stage='ended';}
   for(const [id,crate]of c.crates)if(!seen.get(c.id)?.has(id)) {
    this.effects?.onCrateRemoved?.(crate,c);c.crates.delete(id);
   }
   if(m?.castId===c.id) {
    const player=s.player?.body?.center;
    c.magnetized={...c.magnetized,until:m.until,waitingVolley:!!m.waitingVolley,launchedAt:m.launchedAt??null,...(point(player)?{x:player.x,y:player.y}:{})};
   }else c.magnetized=null;
   this.effects?.update?.(c,now);
   if(c.ended&&!c.crates.size&&!c.magnetized&&!this.effects?.hasActive?.(c))this.clearCast(c);
  }
 }
 clearCast(c) {
  this.effects?.clear?.(c);
  for(const o of c.objects)if(o.active!==false)o.destroy();
  c.objects.length=0;c.crates.clear();c.magnetized=null;this.casts.delete(c.id);
  this.retired.add(c.id);
  if(this.retired.size>64)this.retired.delete(this.retired.values().next().value);
 }
 clear(){for(const c of [...this.casts.values()])this.clearCast(c);}
 destroy() {
  if(this.dead)return;this.clear();this.dead=true;
  for(const [event,handler]of this.handlers)this.s.events.off(event,handler);
  this.s.events.off('postupdate',this.tick);this.s.events.off('shutdown',this.shutdown);
  this.effects?.destroy?.();
 }
}
