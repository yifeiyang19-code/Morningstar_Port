import { REGIONS } from './FullPortLayout.js';
import {worldNow} from './FullPortTime.js';
import FullPortAnchorSweep, { anchorSweepFraction } from './FullPortAnchorSweep.js';
import { repairBoxSweep, notifyBossAttack } from './RepairAttackGeometry.js';

export const MAGNETIC_TUNING=Object.freeze({gather:800,count:Object.freeze([4,6]),radius:1200,orbitSpeed:.6,lockMs:Object.freeze([400,600]),interval:500,speed:3200,damage:120,cap:480,reflectSpeed:1800,maxRange:2400,ignoreTerrain:true,recover:800,cooldown:26000,magnetize:Object.freeze({duration:3000,radius:900,minDistance:300,maxCrates:4,windup:400,shake:Object.freeze([2,10]),speed:700,damage:100,hitImmunity:400}),rage:Object.freeze({count:6,interval:350})});
const rect=b=>[b.left??b.x,b.top??b.y,b.width,b.height];
const overlaps=(a,b)=>a[0]<b[0]+b[2]-.01&&a[0]+a[2]>b[0]+.01&&a[1]<b[1]+b[3]-.01&&a[1]+a[3]>b[1]+.01;
const center=b=>({x:b.x+b.w/2,y:b.y+b.h/2});
const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return {dx:x/d,dy:y/d};};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function magneticEligible(scene,b){
 const [x,y,w,h]=REGIONS.find(r=>r.id==='cargo').bounds;
 return !!(b&&b.x>=x&&b.x+b.w<=x+w&&b.y>=y&&b.y+b.h<=y+h&&b.loose&&!b.fixed&&!b.explosive&&b.hp>0&&!b.magneticLocked&&!b.anchorFlying&&scene.arena.allRects.includes(b.values)&&!scene.crateSprites.some(o=>o!==b&&o.hp>0&&Math.abs(o.y+o.h-b.y)<4&&o.x<b.x+b.w-4&&o.x+o.w>b.x+4));
}
export function magneticCandidates(scene,origin,radius){return scene.crateSprites.filter(b=>magneticEligible(scene,b)&&Math.hypot(center(b).x-origin.x,center(b).y-origin.y)<=radius).sort((a,b)=>Math.hypot(center(a).x-origin.x,center(a).y-origin.y)-Math.hypot(center(b).x-origin.x,center(b).y-origin.y));}
export default class FullPortMagnetic {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.pending=null;this.flights=[];this.magnetized=null;this.triggered=new Set();this.readyAt=12000;this.serial=0;this.homeImmuneUntil=0;this.s.events.once('shutdown',()=>this.cancel('shutdown'));}
 emit(type,data){this.s.events.emit?.(type,data);}
 inCargo(){const [x,y,w,h]=REGIONS.find(r=>r.id==='cargo').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<=x+w&&p.bottom>=y&&p.bottom<=y+h+3;}
 profile(){return this.e.learning?.railTetherProfile?.()??{strength:0,count:5,reflectRate:0,blinkUses:0,prediction:null};}
 choose(){this.pending=null;if(this.action||this.hasDangerousFlights()||this.magnetized||this.e.clock<this.readyAt||!this.inCargo()||!this.e.canBossAttack())return false;
  const profile=this.profile(),blink=this.s.playerController?.blinkAbility;
  if(profile.blinkUses>=2&&blink&&worldNow(this.s)-blink.lastBlinkTime>=(this.s.playerController.config?.blinkCooldown??6500)-MAGNETIC_TUNING.gather-600)return false;
  const crates=magneticCandidates(this.s,this.s.boss.body.center,MAGNETIC_TUNING.radius);if(crates.length<2)return false;this.pending={crates,profile};return true;
 }
 start(plan=this.pending){if(this.action||this.hasDangerousFlights()||this.magnetized||this.e.clock<this.readyAt||!this.inCargo()||!this.e.canBossAttack())return false;
  if(!plan){if(!this.choose())return false;plan=this.pending;}
  const t=MAGNETIC_TUNING,profile=plan.profile??this.profile(),rage=this.owner.berserk,count=rage?t.rage.count:clamp(profile.count??5,...t.count),group=(plan.crates??magneticCandidates(this.s,this.s.boss.body.center,t.radius)).filter(b=>magneticEligible(this.s,b)&&Math.hypot(center(b).x-this.s.boss.body.center.x,center(b).y-this.s.boss.body.center.y)<=t.radius).slice(0,count);
  if(group.length<2)return false;
  const boss={...this.s.boss.body.center},radius=Math.max(650,Math.max(...group.map(b=>b.w))*group.length/Math.PI*1.12);
  const a=this.action={id:`magnetic-${++this.serial}`,kind:'magnetic',group,profile,boss,at:this.e.clock,stage:'gather',interval:rage?t.rage.interval:t.interval,lockMs:rage?t.lockMs[0]:clamp(t.lockMs[1]-(t.lockMs[1]-t.lockMs[0])*Math.max(profile.strength??0,profile.reflectRate>=.65?.8:0),...t.lockMs),entries:[]};
  for(let i=0;i<group.length;i++){const b=group[i],angle=-Math.PI*.85+Math.PI*.7*i/Math.max(1,group.length-1),slot={x:boss.x+Math.cos(angle)*radius,y:boss.y+Math.sin(angle)*radius};a.entries.push(this.acquire(b,a.id,'gather',{slot,from:{...center(b)},index:i,angle,radius}));}
  this.pending=null;this.readyAt=this.e.clock+t.cooldown;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.emit('magnetic-gather',{castId:a.id,boss,crates:a.entries.map(f=>({id:f.b.id,x:f.from.x,y:f.from.y,slotX:f.slot.x,slotY:f.slot.y}))});this.e.log('magnetic-warning',{castId:a.id,crates:group.map(b=>b.id),lockMs:a.lockMs,interval:a.interval,profile});this.e.sound('destruction_charge_clean');return true;
 }
 acquire(b,id,phase,extra={}){const f={b,id,phase,travel:0,vx:0,vy:0,at:this.e.clock,original:{x:b.x,y:b.y},depth:b.sprite.depth,tint:b.sprite.tintTopLeft,...extra};b.magneticLocked=true;b.anchorFlying=true;b.obj.body.enable=false;b.sprite.setDepth?.(452);this.s.arena.solidRects=this.s.arena.solidRects.filter(r=>r!==b.values);this.s.arena.sync();this.flights.push(f);return f;}
 move(f,x,y){FullPortAnchorSweep.prototype.move.call(this,f,x,y);}
 moveCenter(f,x,y){this.move(f,x-f.b.w/2,y-f.b.h/2);}
 aim(f,a){const p=this.s.player.body.center,pred=a.profile.prediction;let x=p.x,y=p.y;
  if(f.index>=2&&(a.profile.strength??0)>=.5&&pred){const horizon=Math.min(1,Math.hypot(p.x-center(f.b).x,p.y-center(f.b).y)/MAGNETIC_TUNING.speed+a.lockMs/1000);x+=clamp(pred.dx,-700,700)*horizon;y+=clamp(pred.dy,-450,450)*horizon;}
  f.aim={x,y,...unit(x-center(f.b).x,y-center(f.b).y)};
 }
 update(){const a=this.action;if(!a)return false;
  if(!this.inCargo()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}
  const now=this.e.clock,t=MAGNETIC_TUNING;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();
  if(a.stage==='gather'){
   const progress=clamp((now-a.at)/t.gather,0,1),ease=progress*progress*(3-2*progress);
   for(const f of a.entries)if(f.b.hp>0)this.moveCenter(f,f.from.x+(f.slot.x-f.from.x)*ease,f.from.y+(f.slot.y-f.from.y)*ease);
   if(progress<1)return true;a.stage='volley';a.volleyAt=now;this.e.log('magnetic-volley',{castId:a.id});
  }
  for(const f of a.entries){if(f.b.hp<=0){this.settle(f);continue;}
   // Keep locked crates on the same Boss-centred orbit up to their own fire frame.
   if(['gather','array','lock'].includes(f.phase)){const angle=f.angle+(now-a.volleyAt)*t.orbitSpeed/1000;this.moveCenter(f,a.boss.x+Math.cos(angle)*f.radius,a.boss.y+Math.sin(angle)*f.radius);}
   if(f.phase==='gather'||f.phase==='array'){
    f.phase='array';
    if(now>=a.volleyAt+f.index*a.interval){f.phase='lock';f.lockAt=now;this.aim(f,a);this.emit('magnetic-lock',{castId:a.id,crateId:f.b.id,...center(f.b),dx:f.aim.dx,dy:f.aim.dy,targetX:f.aim.x,targetY:f.aim.y,lockMs:a.lockMs});this.e.log('magnetic-lock',{castId:a.id,crate:f.b.id,index:f.index,lockMs:a.lockMs});}
   }
   if(f.phase==='lock'){
    this.aim(f,a);
    if(now-f.lockAt>=a.lockMs){f.phase='shot';f.vx=f.aim.dx*t.speed;f.vy=f.aim.dy*t.speed;f.direction={dx:f.aim.dx,dy:f.aim.dy};f.firedAt=now;this.emit('magnetic-fire',{castId:a.id,crateId:f.b.id,...center(f.b),...f.direction,speed:t.speed});this.e.log('magnetic-fired',{castId:a.id,crate:f.b.id,index:f.index,direction:f.direction,speed:t.speed});this.e.sound('destruction_fire_clean');}
   }
  }
  if(a.stage==='volley'&&a.entries.every(f=>!['gather','array','lock'].includes(f.phase))){a.stage='recover';a.recoverAt=now;}
  if(a.stage==='recover'&&now-a.recoverAt>=t.recover)this.cancel('complete');return true;
 }
 waitingVolley(id){return this.action?.id===id&&this.action.entries.some(f=>f.b.hp>0&&['gather','array','lock'].includes(f.phase));}
 magnetize(id){if(this.triggered.has(id))return;this.triggered.add(id);const t=MAGNETIC_TUNING.magnetize,p={...this.s.player.body.center},group=magneticCandidates(this.s,p,t.radius).filter(b=>Math.hypot(center(b).x-p.x,center(b).y-p.y)>=t.minDistance).reverse().slice(0,t.maxCrates);
  // The warning can overlap the volley; pursuit and its three-second lifetime cannot.
  this.magnetized={id,until:null,readyAt:this.e.clock+t.windup,launchedAt:null};this.emit('magnetic-magnetize',{castId:id,...p,durationMs:t.duration,crateIds:group.map(b=>b.id)});this.e.log('magnetic-magnetized',{castId:id,crates:group.map(b=>b.id),until:null,waitingVolley:this.waitingVolley(id)});
  for(const b of group){this.acquire(b,id,'home-windup',{from:{...center(b)}});this.emit('magnetic-home',{castId:id,crateId:b.id,...center(b),windupMs:t.windup});}
 }
 demagnetize(reason){const m=this.magnetized;if(!m)return;this.magnetized=null;this.emit('magnetic-demagnetize',{castId:m.id,reason});this.e.log('magnetic-demagnetized',{castId:m.id,reason});if(reason==='blink')this.e.learning?.recordRailOutcome?.('blink',{castId:m.id});for(const f of this.flights)if(f.id===m.id&&['home','home-windup'].includes(f.phase))this.drop(f);this.clearBudget(m.id);}
 reflect(f){const p=center(f.b),boss=this.s.boss.body.center,dir=unit(boss.x-p.x,boss.y-p.y);f.phase='reflect';f.vx=dir.dx*MAGNETIC_TUNING.reflectSpeed;f.vy=dir.dy*MAGNETIC_TUNING.reflectSpeed;f.direction=dir;this.e.parrySuccess({phantom:true});this.e.learning?.recordRailOutcome?.('reflect',{castId:f.id,crateId:f.b.id});this.emit('magnetic-reflect',{castId:f.id,crateId:f.b.id,...p,...dir});this.e.log('magnetic-reflected',{castId:f.id,crate:f.b.id});}
 hitBoss(f){const p=center(f.b);if(this.e.environmentHit('磁轨牵引货箱',{castId:f.id,crateId:f.b.id,reflected:f.phase==='reflect'}))this.e.learning?.recordWeaponHit?.('磁轨牵引货箱',{castId:f.id,crateId:f.b.id});this.emit('magnetic-reflect-hit',{castId:f.id,crateId:f.b.id,...p,explosive:false});this.e.log('magnetic-boss-hit',{castId:f.id,crate:f.b.id});this.drop(f);}
 hitPlayer(f){if(f.playerHit)return;const e=this.e,p=this.s.player.body,guarding=e.clock>=e.parryStart+50&&e.clock<=e.parryUntil;if(guarding){this.reflect(f);return;}
  // Contact spends this crate's one player hit, not its remaining flight.
  // A tracking crate keeps its impact velocity and cannot circle back to hit again.
  f.playerHit=true;
  const home=f.phase==='home',immune=home&&e.clock<this.homeImmuneUntil;
  const amount=immune?0:e.hurt(home?'磁化追踪货箱':'磁轨齐射',{amount:home?MAGNETIC_TUNING.magnetize.damage:MAGNETIC_TUNING.damage,castId:f.id,cap:MAGNETIC_TUNING.cap});
  this.emit('magnetic-hit',{castId:f.id,crateId:f.b.id,...center(f.b),target:'player',explosive:false});this.e.log('magnetic-player-hit',{castId:f.id,crate:f.b.id,home,amount,immune});
  if(amount>0&&!e.result){if(home)this.homeImmuneUntil=e.clock+MAGNETIC_TUNING.magnetize.hitImmunity;else{this.e.learning?.recordRailOutcome?.('hit',{castId:f.id,crateId:f.b.id});this.magnetize(f.id);}const direction=Math.sign(f.vx||p.center.x-center(f.b).x)||1;this.recoil={direction,until:e.clock+160};p.setVelocityX(direction*380);p.setVelocityY(-160);}
 }
 liftToClear(f){const b=f.b;b.x=clamp(b.x,160,32448-b.w);for(let i=0;i<256;i++){const overlapsNow=this.s.arena.allRects.filter(r=>r!==b.values&&overlaps([b.x,b.y,b.w,b.h],r));if(!overlapsNow.length)break;b.y=Math.min(...overlapsNow.map(r=>r[1]-b.h-.02));}this.move(f,b.x,b.y);}
 drop(f){if(!this.flights.includes(f))return;f.phase='drop';f.vx=0;f.vy=0;this.liftToClear(f);}
 settle(f){const b=f.b;
  // A harmless falling crate must not materialize a wall around the exposed Boss.
  if(b.hp>0&&overlaps(b.values,rect(this.s.boss.body)))return false;
  if(!FullPortAnchorSweep.prototype.settle.call(this,f))return false;f.phase='settled';b.magneticLocked=false;b.sprite.setDepth?.(f.depth??-12);if(f.tint!==undefined)b.sprite.setTint?.(f.tint);this.e.log('magnetic-landed',{castId:f.id,crate:b.id,x:b.x,y:b.y});return true;}
 clearBudget(id){if(this.action?.id!==id&&this.magnetized?.id!==id&&!this.flights.some(f=>f.id===id)){this.e.damage?.clearCast(id);this.triggered.delete(id);}}
 hasDangerousFlights(){return this.flights.some(f=>['shot','home','home-windup','reflect'].includes(f.phase));}
 // magnetic-end ends Boss casting, not released crates. VFX follows this live view
 // through complete/cancel until each crate falls/settles; shutdown owns full cleanup.
 presentationState(){return {castId:this.action?.id??null,stage:this.action?.stage??null,recoverAt:this.action?.recoverAt??null,magnetized:this.magnetized?{castId:this.magnetized.id,until:this.magnetized.until,launchedAt:this.magnetized.launchedAt,waitingVolley:this.waitingVolley(this.magnetized.id)}:null,crates:this.flights.map(f=>({castId:f.id,crateId:f.b.id,mode:f.phase,playerHit:!!f.playerHit,...center(f.b),vx:f.vx,vy:f.vy,windupAt:f.phase==='home-windup'?f.at:null,windupMs:f.phase==='home-windup'?MAGNETIC_TUNING.magnetize.windup:null,windupProgress:f.phase==='home-windup'?clamp((this.e.clock-f.at)/MAGNETIC_TUNING.magnetize.windup,0,1):null,waitingVolley:f.phase==='home-windup'&&this.waitingVolley(f.id),targetX:f.phase==='lock'?f.aim?.x:null,targetY:f.phase==='lock'?f.aim?.y:null,lockAt:f.lockAt,lockMs:this.action?.id===f.id?this.action.lockMs:null}))};}
 fall(f,dt){const b=f.b;f.vy=Math.min(1000,f.vy+900*dt);const dy=f.vy*dt;let first=1,obstacle=null;
  for(const r of this.s.arena.allRects){if(r===b.values)continue;const hit=anchorSweepFraction(b.values,0,dy,r);if(hit!==null&&hit<first){first=hit;obstacle=r;}}
  this.move(f,b.x,b.y+dy*Math.max(0,first-.0001));
  if(obstacle||b.y+b.h>=8120){if(obstacle)this.move(f,b.x,obstacle[1]-b.h);else this.move(f,b.x,8120-b.h);if(!this.settle(f)){FullPortAnchorSweep.prototype.separatePlayer.call(this,f,0,0);if(!this.settle(f)){const bodies=[this.s.player.body,this.s.boss.body].filter(body=>overlaps(b.values,rect(body)));this.move(f,b.x,Math.min(b.y,...bodies.map(body=>body.top-b.h-.02)));f.vy=0;}}}
 }
 tick(delta=16.667){const e=this.e,now=e.clock,t=MAGNETIC_TUNING;
  if(this.magnetized){const m=this.magnetized;if(this.s.playerController.blinkAbility.isBlinking)this.demagnetize('blink');else if(m.until!==null&&now>=m.until)this.demagnetize('timeout');else if(m.until===null&&!this.waitingVolley(m.id)&&now>=m.readyAt){m.launchedAt=now;m.until=now+t.magnetize.duration;this.e.log('magnetic-home-launched',{castId:m.id,until:m.until});}}
  if(this.recoil&&now<this.recoil.until&&!this.s.inspection&&!e.result)this.s.player.body.setVelocityX(this.recoil.direction*380);else this.recoil=null;
  for(const f of [...this.flights]){if(!this.flights.includes(f))continue;const b=f.b;if(b.hp<=0){this.settle(f);continue;}
   if(f.phase==='return'){const progress=clamp((now-f.returnAt)/400,0,1);this.move(f,f.returnFrom.x+(f.original.x-f.returnFrom.x)*progress,f.returnFrom.y+(f.original.y-f.returnFrom.y)*progress);if(progress>=1)this.drop(f);continue;}
   if(f.phase==='home-windup'){const progress=clamp((now-f.at)/t.magnetize.windup,0,1),amplitude=t.magnetize.shake[0]+(t.magnetize.shake[1]-t.magnetize.shake[0])*progress;this.moveCenter(f,f.from.x+Math.sin((now-f.at)*.09)*amplitude,f.from.y+Math.sin((now-f.at)*.13)*amplitude*.35);if(progress<1||this.waitingVolley(f.id))continue;f.phase='home';const d=unit(this.s.player.body.center.x-center(b).x,this.s.player.body.center.y-center(b).y);f.vx=d.dx*80;f.vy=d.dy*80;}
   if(!['shot','home','reflect','drop'].includes(f.phase))continue;
   let remaining=Math.min(100,Math.max(0,delta))/1000;
   while(remaining>0&&this.flights.includes(f)){const dt=Math.min(remaining,1/120);remaining-=dt;if(f.phase==='drop'){this.fall(f,dt);continue;}
    if(f.phase==='home'&&!f.playerHit){const p=this.s.player.body.center,current=Math.atan2(f.vy,f.vx),target=Math.atan2(p.y-center(b).y,p.x-center(b).x),difference=Math.atan2(Math.sin(target-current),Math.cos(target-current)),angle=current+clamp(difference,-1.8*dt,1.8*dt),speed=Math.min(t.magnetize.speed,Math.hypot(f.vx,f.vy)+1800*dt);f.vx=Math.cos(angle)*speed;f.vy=Math.sin(angle)*speed;}
    const speed=Math.hypot(f.vx,f.vy),rangeLeft=Math.max(0,t.maxRange-f.travel),distance=Math.min(speed*dt,rangeLeft),dx=speed?f.vx/speed*distance:0,dy=speed?f.vy/speed*distance:0;
    const ph=f.playerHit||f.phase==='reflect'||this.s.playerController.blinkAbility.isBlinking?null:anchorSweepFraction(b.values,dx,dy,rect(this.s.player.body));
    const bh=['reflect','home'].includes(f.phase)?anchorSweepFraction(b.values,dx,dy,rect(this.s.boss.body)):null;
    const first=Math.min(1,ph??Infinity,bh??Infinity);if(distance>0&&['shot','home'].includes(f.phase))notifyBossAttack(this.s,{source:'boss',castId:f.id,attackId:`magnetic-${b.id}`,geometry:repairBoxSweep(b.values,dx*first,dy*first)});this.move(f,b.x+dx*first,b.y+dy*first);f.travel+=distance*first;
    if(bh!==null&&bh<=first){this.hitBoss(f);continue;}if(ph!==null&&ph<=first){this.hitPlayer(f);continue;}
    if(f.travel>=t.maxRange-.001){this.emit('magnetic-hit',{castId:f.id,crateId:f.b.id,...center(b),target:'range-end',explosive:false});this.drop(f);}
   }
  }
 }
 cancel(reason='interrupted'){const a=this.action;this.action=null;this.pending=null;
  if(a){if(reason!=='complete'&&this.magnetized?.id===a.id&&this.magnetized.until===null)this.demagnetize('cancel');for(const f of a.entries)if(this.flights.includes(f)&&['gather','array','lock'].includes(f.phase)){f.phase='return';f.returnAt=this.e.clock;f.returnFrom={x:f.b.x,y:f.b.y};}const terminal=reason==='complete'?'complete':this.e.clock<this.e.stunUntil||reason==='environment hit'?'stunned':'cancel';this.emit('magnetic-end',{castId:a.id,reason:terminal});this.e.log('magnetic-ended',{castId:a.id,reason:terminal,detail:reason});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);this.clearBudget(a.id);}
  if(reason==='shutdown'){for(const f of this.flights){f.b.magneticLocked=false;f.b.anchorFlying=false;}this.flights=[];this.magnetized=null;this.triggered.clear();this.recoil=null;return;}
  if(['inspection','end','encounter ended'].includes(reason)){if(this.magnetized)this.demagnetize('timeout');this.recoil=null;for(const f of this.flights)this.drop(f);for(let i=0;i<180&&this.flights.length;i++)this.tick(50);}
 }
}
