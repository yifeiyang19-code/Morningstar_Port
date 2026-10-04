import {WORLD} from './regions/shared.js';
import {TOWER_TUNING} from './TowerChargeState.js';

// Compatibility names for subscribers; all defaults live in the tower table.
export const GLOBAL_EMP_TUNING=Object.freeze({
 waveCount:TOWER_TUNING.waveCount,waveSpeed:TOWER_TUNING.waveSpeed,waveIntervalMs:TOWER_TUNING.waveIntervalMs,
 stunMs:TOWER_TUNING.bossStunMs,berserkStunMs:TOWER_TUNING.bossBerserkStunMs,consoleOffMs:TOWER_TUNING.consolePowerOffMs,
 miniInterferenceMs:TOWER_TUNING.minimapInterferenceMs,signalInterferenceMs:TOWER_TUNING.screenInterferenceMs
});
const EPS=.05;
const overlap=(a,b)=>a[0]+a[2]>b[0]+EPS&&a[0]<b[0]+b[2]-EPS&&a[1]+a[3]>b[1]+EPS&&a[1]<b[1]+b[3]-EPS;
const validRect=r=>r&&r.every(Number.isFinite)&&r[2]>=0&&r[3]>=0;
function objectRect(o){
 const body=o?.body;
 if(body)return [body.x??body.center.x-body.width/2,body.y??body.center.y-body.height/2,body.width,body.height];
 const bounds=o?.sprite?.getBounds?.();
 if(bounds&&[bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite))return [bounds.x,bounds.y,bounds.width,bounds.height];
 return [o?.x,o?.y,0,0];
}
export function radialBounds(x,y,r){
 const [left,top,w,h]=r,right=left+w,bottom=top+h;
 const near=Math.hypot(x-Math.max(left,Math.min(right,x)),y-Math.max(top,Math.min(bottom,y)));
 const far=Math.max(...[[left,top],[right,top],[left,bottom],[right,bottom]].map(([a,b])=>Math.hypot(a-x,b-y)));
 return {near,far};
}
// A swept front, not an expanding filled disk. Previous bounds also catch a
// moving object crossing the front between world updates.
export function waveTouches(x,y,previousRadius,radius,rect,previousRect=rect){
 if(!validRect(rect)||radius<0)return false;
 if(!validRect(previousRect))previousRect=rect;
 const current=radialBounds(x,y,rect),previous=radialBounds(x,y,previousRect);
 return current.near<=radius+EPS&&previous.far>=previousRadius-EPS||previous.near<=previousRadius+EPS&&current.far>=radius-EPS;
}
function stableSurface(s,r){
 if(r.playerOnly||r.bossSupport===false)return false;
 const crate=s.crateSprites?.find(c=>c.values===r);
 return !crate||(crate.hp>0&&!crate.anchorFlying&&!crate.magneticLocked&&Math.abs(crate.vy||0)<1);
}
// Unlike ordinary attack staging, EMP relocation is allowed off camera. Merge
// adjacent supports and subtract whole-body obstacle intervals before choosing
// the nearest point; a small set of samples can miss a valid narrow landing.
export function nearestBossStandingPoint(s){
 const b=s.boss?.body;if(!b||!(b.width>0&&b.height>0))return null;
 const rows=s.arena?.allRects||[],half=b.width/2,surfaces=[];
 for(const r of rows.filter(r=>validRect(r)&&stableSurface(s,r)).sort((a,c)=>a[1]-c[1]||a[0]-c[0])){
  const last=surfaces.at(-1);
  if(last&&Math.abs(last[1]-r[1])<EPS&&r[0]<=last[0]+last[2]+EPS)last[2]=Math.max(last[0]+last[2],r[0]+r[2])-last[0];
  else surfaces.push([...r]);
 }
 let best=null,distance=Infinity;
 for(const [x,feet,w] of surfaces){
  if(w<b.width+2*EPS)continue;
  let intervals=[[x+half+EPS,x+w-half-EPS]];
  for(const [rx,ry,rw,rh] of rows){
   if(feet<=ry+EPS||feet-b.height>=ry+rh-EPS)continue;
   const lo=rx-half-EPS,hi=rx+rw+half+EPS;
   intervals=intervals.flatMap(([a,c])=>hi<=a||lo>=c?[[a,c]]:[...(lo>a?[[a,lo]]:[]),...(hi<c?[[hi,c]]:[])]);
   if(!intervals.length)break;
  }
  for(const [lo,hi] of intervals){
   if(lo>hi)continue;
   const px=Math.max(lo,Math.min(hi,b.center.x)),py=feet-b.height/2,rect=[px-half,feet-b.height,b.width,b.height];
   if(rows.some(r=>overlap(rect,r)))continue;
   const d=Math.hypot(px-b.center.x,py-b.center.y);
   if(d<distance){best={x:px,y:py,feet};distance=d;}
  }
 }
 return best;
}

export default class FullPortGlobalEMP {
 constructor(scene){
  this.s=scene;this.e=scene.encounter;this.cast=null;this.serial=0;this.destroyed=false;this.powerRestore=null;
  // Phaser reuses a Scene instance on R; deadlines from its previous world
  // clock must not survive into the new encounter's clock starting at zero.
  scene.consolePowerBlockedUntil=0;scene.signalInterferenceUntil=0;scene.miniInterferenceUntil=0;
  this.s.events?.once('shutdown',()=>this.destroy());
 }
 emit(name,data){
  const row={...data,worldMs:this.e.clock,uiMs:this.s.clocks?.uiNow??this.s.time?.now??this.e.clock};
  this.s.events?.emit(name,row);this.e.log?.(name,row);return row;
 }
 start(options={}){
  if(this.destroyed||this.cast||this.e.result)return false;
  const t=GLOBAL_EMP_TUNING,x=options.x,y=options.y,waveCount=options.waveCount??t.waveCount,waveSpeed=options.waveSpeed??t.waveSpeed,waveIntervalMs=options.waveIntervalMs??t.waveIntervalMs;
  if(![x,y,waveSpeed,waveIntervalMs].every(Number.isFinite)||waveSpeed<=0||waveIntervalMs<0||!Number.isInteger(waveCount)||waveCount<1)return false;
  const at=this.e.clock,castId=options.castId??`tower-emp-${++this.serial}`;
  const maxRadius=Math.max(...[[0,0],[WORLD.width,0],[0,WORLD.height],[WORLD.width,WORLD.height]].map(([a,b])=>Math.hypot(a-x,b-y)));
  this.cast={castId,x,y,at,waveCount,waveSpeed,waveIntervalMs,maxRadius,seen:new Set(),previous:new Map(),lastAt:at,
   waves:Array.from({length:waveCount},(_,i)=>({at:at+i*waveIntervalMs,radius:-EPS,done:false}))};
  // This shutdown is immediate; it does not wait for a wave to reach B2.
  const blockedUntil=Math.max(this.s.consolePowerBlockedUntil||0,at+t.consoleOffMs);
  this.s.consolePowerBlockedUntil=blockedUntil;
  this.s.consoleRules?.setOffline(blockedUntil-at);
  if(this.s.console){this.s.console.powerOffUntil=Math.max(this.s.console.powerOffUntil||0,blockedUntil);this.s.console.close?.('emp');}
  const consoleId=this.s.layout?.underEastControlRoom?.console?.id??'underEast-console';
  this.powerRestore={consoleId,at:blockedUntil};
  if(!this.s.consoleRules)this.emit('console-power',{consoleId,powered:false,blockedUntil,reason:'tower-emp'});
  // TowerCharge owns tower-emp-fired and its platform/progress reset. This
  // module only reports reached targets and the end of the global propagation.
  this.cast.previous=new Map(this.targets().map(o=>[o.key,objectRect(o.actor)]));
  this.update();return true;
 }
 targets(){
  const s=this.s,p=this.e.pressure,targets=[];
  const add=(key,type,actor,hit)=>{if(actor)targets.push({key,type,actor,hit});};
  add('boss','boss',s.boss,cast=>this.hitBoss(cast));
  add('player','player',s.player,()=>{
   s.signalInterferenceUntil=Math.max(s.signalInterferenceUntil||0,this.e.clock+GLOBAL_EMP_TUNING.signalInterferenceMs);
   s.miniInterferenceUntil=Math.max(s.miniInterferenceUntil||0,this.e.clock+GLOBAL_EMP_TUNING.miniInterferenceMs);
  });
  const airspace=p?.airspace;
  for(const m of airspace?.mines||[])add(`mine:${m.id}:${m.index}`,'mine',m,()=>{
   if(!airspace.mines.includes(m))return false;
   airspace.remove(m,'tower-emp');airspace.cleanupCast?.();airspace.draw?.();
  });
  const support=p?.support;
  for(const lock of support?.action?.kind==='drones'?support.action.locks:[])add(`drone:${support.action.id}:${lock.index}`,'drone',lock,()=>{
   if(support.action?.kind!=='drones'||!support.action.locks.includes(lock))return false;
   lock.sprite?.destroy();const i=support.action?.locks.indexOf(lock)??-1;if(i>=0)support.action.locks.splice(i,1);support.collectCasts?.();
  });
  for(const bomb of support?.bombs||[])add(`bomb:${bomb.id}:${bomb.index}`,'drone',bomb,()=>{
   if(!support.bombs.includes(bomb))return false;
   bomb.sprite?.destroy();const i=support.bombs.indexOf(bomb);if(i>=0)support.bombs.splice(i,1);support.collectCasts?.();
  });
  // Drone drop/explosion visuals are released independently of their caster.
  // They carry no damage, but should disappear when the wave reaches them.
  for(const effect of support?.effects||[])add(effect,'drone',{
   x:effect.sprite?.x,y:effect.sprite?.y,sprite:effect.sprite
  },()=>{if(!support.effects.includes(effect))return false;effect.sprite?.destroy();support.effects.splice(support.effects.indexOf(effect),1);});
  for(const t of s.facilities?.turrets||[])add(`turret:${t.id}`,'turret',{
   x:t.x,y:t.roof??t.y??t.console?.y
  },()=>this.hitTurret(t));
  return targets;
 }
 hitBoss(cast){
  const s=this.s,e=this.e,b=s.boss?.body;
  if(!b||s.inspection||e.result||e.energy?.canAttack===false)return false;
  const stunMs=e.energy?.phase==='berserk'?GLOBAL_EMP_TUNING.berserkStunMs:GLOBAL_EMP_TUNING.stunMs;
  e.environmentHit?.('tower-emp',{castId:cast.castId});
  if(e.interruptBoss)e.interruptBoss('tower-emp',stunMs,{castId:cast.castId});
  else{
   // Compatibility until Encounter's shared non-energy-counting interrupt is
   // installed. Calling damageBoss here would count the same EMP twice.
   s.bossTraversal?.cancelApproach?.('tower-emp');e.pressure?.cancel?.('tower-emp');e.action=null;e.demolition=null;
   e.learning?.recordWeaponHit?.('tower-emp',{castId:cast.castId});
   e.stunUntil=Math.max(e.stunUntil||0,e.clock+stunMs);e.nextAttack=Math.max(e.nextAttack||0,e.stunUntil+400);
   s.boss.setVelocity?.(0,0);s.boss.play?.('boss_hurt_anim',false);
  }
  if(s.bossTraversal)s.bossTraversal.phasing=false;
  const rect=objectRect(s.boss);
  if((s.arena?.allRects||[]).some(r=>overlap(rect,r))){
   const point=nearestBossStandingPoint(s);
   if(point)s.place(s.boss,point.x,point.feet);
   else e.log?.('tower-emp-relocation-unavailable',{castId:cast.castId,x:b.center.x,y:b.center.y});
  }
  s.boss.setVisible?.(true);s.boss.setAlpha?.(1);s.boss.setVelocity?.(0,0);
  return stunMs;
 }
 hitTurret(t){
  const f=this.s.facilities,m=t.model;
  if(f?.playerTurret?.active===t)f.playerTurret.stop('tower-emp');
  m.reset(false);t.external=false;t.locked=null;t.powerUntil=0;t.playerUntil=0;
  // Remote leases share this machine, if the later Console adapter is present.
  if('remoteUntil'in t)t.remoteUntil=0;
  this.e.log?.('turret-emp-off',{id:t.id,reason:'tower-emp'});
 }
 update(){
  if(this.destroyed)return false;
  if(this.powerRestore&&this.e.clock>=Math.max(this.powerRestore.at,this.s.consolePowerBlockedUntil||0)){
   if(!this.s.console&&!this.s.consoleRules)this.emit('console-power',{consoleId:this.powerRestore.consoleId,powered:true,blockedUntil:this.s.consolePowerBlockedUntil,reason:'tower-emp-ended'});
   this.powerRestore=null;
  }
  const cast=this.cast;if(!cast)return false;
  if(this.e.result){this.cancel('encounter ended');return false;}
  const now=this.e.clock;
  if(now<cast.lastAt){this.cancel('clock reset');return false;}
  const targets=this.targets(),current=new Map(targets.map(o=>[o.key,objectRect(o.actor)]));
  for(const wave of cast.waves){
   if(wave.done||now<wave.at)continue;
   const radius=Math.min(cast.maxRadius,Math.max(0,(now-wave.at)*cast.waveSpeed/1000));
   for(const target of targets){
    if(cast.seen.has(target.key))continue;
    const rect=current.get(target.key);
    if(!waveTouches(cast.x,cast.y,wave.radius,radius,rect,cast.previous.get(target.key)||rect))continue;
    cast.seen.add(target.key);const hit=target.hit(cast);
    if(hit===false)continue;
    const r=target.type==='boss'?objectRect(this.s.boss):rect,targetId=typeof target.key==='string'?target.key:`drone-effect-${cast.seen.size}`;
    this.emit('tower-emp-hit',{castId:cast.castId,targetId,targetType:target.type,x:r[0]+r[2]/2,y:r[1]+r[3]/2,stunMs:typeof hit==='number'?hit:0});
   }
   wave.radius=radius;wave.done=radius>=cast.maxRadius;
  }
  cast.previous=current;cast.lastAt=now;
  if(cast.waves.every(w=>w.done))this.cancel('complete');
  return true;
 }
 cancel(reason='cancel'){
  const cast=this.cast;if(!cast)return;this.cast=null;cast.seen.clear();cast.previous.clear();
  this.emit('tower-emp-end',{castId:cast.castId,reason});
 }
 destroy(){
  if(this.destroyed)return;this.cancel('shutdown');
  const blockedUntil=this.s.consolePowerBlockedUntil||0;
  if(this.s.console&&this.s.console.powerOffUntil<=blockedUntil)this.s.console.powerOffUntil=0;
  this.powerRestore=null;this.s.consolePowerBlockedUntil=0;this.s.signalInterferenceUntil=0;this.s.miniInterferenceUntil=0;this.destroyed=true;
 }
}
