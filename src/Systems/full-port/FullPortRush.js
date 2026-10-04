import { segmentRectFraction } from './FullPortArsenal.js';
import { WORLD } from './regions/shared.js';
import { repairBoxSweep, notifyBossAttack } from './RepairAttackGeometry.js';
import {perceivedBossBody} from './FullPortConsoleDecoy.js';

// User-recommended v2 values, 2026-10-03. Prediction uses only observed velocity.
export const RUSH_TUNING = Object.freeze({
 count:3,minCount:2,maxCount:4,berserkCount:5,firstWarning:800,nextWarning:350,
 speed:2600,range:1800,turnPause:250,recover:900,damage:125,cap:250,
 cooldown:8000,berserkCooldown:3000,learningSamples:8,responseSamples:6,
 predictionWarningFactor:1,predictionTravelFactor:1,maxFrameMs:50,
 lineWidth:3,warningColor:0xff4c20,trailInterval:40,trailLife:180,trailAlpha:.35,collisionEpsilon:.001,stopGap:1,
});
const box = b => [b.x,b.y,b.width,b.height];
export function rushSweepFraction(rect,dx,dy,other){
 const epsilon=RUSH_TUNING.collisionEpsilon;
 return segmentRectFraction(rect[0]+rect[2]/2,rect[1]+rect[3]/2,
  rect[0]+rect[2]/2+dx,rect[1]+rect[3]/2+dy,
  [other[0]-rect[2]/2+epsilon,other[1]-rect[3]/2+epsilon,other[2]+rect[2]-epsilon*2,other[3]+rect[3]-epsilon*2]);
}
export function rushPrediction(b,p,warningMs,t=RUSH_TUNING,target){
 const x=b.center.x,y=b.bottom,baseX=target?.x??p.center.x,baseY=target?.y??p.bottom,distance=Math.hypot(baseX-x,baseY-y);
 const horizon=warningMs/1000*t.predictionWarningFactor+Math.min(distance,t.range)/t.speed*t.predictionTravelFactor;
 const targetX=baseX+(Number(p.velocity?.x)||0)*horizon;
 const targetY=baseY+(Number(p.velocity?.y)||0)*horizon;
 const length=Math.hypot(targetX-x,targetY-y);
 return {x,y,targetX,targetY,dx:length?(targetX-x)/length:1,dy:length?(targetY-y)/length:0,horizon};
}

export default class FullPortRush {
 constructor(owner){
  this.owner=owner;this.e=owner.e;this.s=owner.scene;this.serial=0;this.trails=new Set();
  this.s.events?.once?.('shutdown',()=>{this.cancel('shutdown');for(const q of this.trails)q.destroy();this.trails.clear();});
 }
 get action(){return this.owner.action?.kind==='scare'?this.owner.action:null;}
 emit(name,a,data={}){const value={castId:a.castId,segment:a.segment,count:a.count,worldMs:this.e.clock,...data};this.e.log(name,value);this.s.events?.emit?.(name,value);}
 profile(){
  const t=RUSH_TUNING,l=this.e.learning;l?.advance?.();
  const samples=l?.predict?.()?.effectiveSamples||0;
  const response=Math.max(...['dash-left','dash-right','move-left','move-right'].map(k=>l?.memory?.score?.(`action:${k}`)||0));
  const strength=Math.max(0,Math.min(1,Math.max(samples/t.learningSamples,response/t.responseSamples)));
  return {strength,count:this.owner.berserk?t.berserkCount:strength?Math.round(t.minCount+(t.maxCount-t.minCount)*strength):t.count};
 }
 start({target}={}){
  if(this.owner.action||!this.e.canBossAttack())return false;
  if(target&&(!Number.isFinite(target.x)||!Number.isFinite(target.y)))return false;
  const profile=this.profile(),a=this.owner.action={kind:'scare',castId:`rush-${++this.serial}`,at:this.e.clock,segment:0,...profile};
  if(target)a.firstTarget={x:target.x,y:target.y};
  this.owner.nextScare=this.e.clock+(this.owner.berserk?RUSH_TUNING.berserkCooldown:RUSH_TUNING.cooldown);
  this.e.say('RUSH LOCKED — 每段预判后直线突进；Parry 可打断整套。');this.warning(a);return true;
 }
 warning(a){
  a.segment++;a.stage='warning';a.warningAt=this.e.clock;a.warningMs=a.segment===1?RUSH_TUNING.firstWarning:RUSH_TUNING.nextWarning;
  Object.assign(a,rushPrediction(this.s.boss.body,perceivedBossBody(this.s),a.warningMs,RUSH_TUNING,a.segment===1?a.firstTarget:undefined));
  a.dir=a.dx>=0?1:-1;a.hit=false;a.travel=0;a.grounded=this.s.bossTraversal.hasGroundSupport();
  this.s.boss.setVelocity(0,0).setFlipX(a.dir<0).play('boss_walk_attack_anim',true);
  this.s.bossTraversal.fx.clear();this.owner.label.setVisible(false);
  this.e.log('pressure-warning',{attack:'scare',x:a.targetX,y:a.targetY,castId:a.castId,segment:a.segment});
  this.emit('rush-warning',a,{x:a.x,y:a.y,targetX:a.targetX,targetY:a.targetY,dx:a.dx,dy:a.dy,warningMs:a.warningMs});
  this.e.sound('destruction_charge_clean');this.draw(a);
 }
 release(a){
  a.stage='rush';a.rushAt=this.e.clock;a.trailAt=-Infinity;
  this.s.boss.play('boss_walk_anim',true);this.owner.fx.clear();
  this.e.log('pressure-active',{attack:'scare',castId:a.castId,segment:a.segment});
  this.emit('rush-dash',a,{x:this.s.boss.body.center.x,y:this.s.boss.body.bottom,dx:a.dx,dy:a.dy,speed:RUSH_TUNING.speed});
  this.e.sound('destruction_fire_clean');
 }
 stop(a,reason){
  if(a.stage!=='rush')return;
  this.s.boss.setVelocity(0,0);this.emit('rush-stop',a,{reason,x:this.s.boss.body.center.x,y:this.s.boss.body.bottom});
  this.e.log('scare-stopped',{blocked:reason!=='range',x:this.s.boss.body.center.x,reason,castId:a.castId,segment:a.segment});
  a.stage=a.segment<a.count?'turn':'recover';a.stageAt=this.e.clock;
  this.s.boss.play('blue_idle_anim',true);this.owner.fx.clear();
 }
 supportFraction(a,dx,dy){
  if(!a.grounded||Math.abs(dy)>RUSH_TUNING.collisionEpsilon||Math.abs(dx)<RUSH_TUNING.collisionEpsilon)return 1;
  const b=this.s.boss.body,start=b.center.x,end=start+dx;
  const spans=this.s.arena.allRects.filter(([,y])=>y-b.bottom>=-2&&y-b.bottom<=40).map(([x,,w])=>[x,x+w]).sort((r,q)=>r[0]-q[0]);
  const merged=[];for(const [x,right] of spans){const previous=merged.at(-1);if(previous&&x<=previous[1]+RUSH_TUNING.collisionEpsilon)previous[1]=Math.max(previous[1],right);else merged.push([x,right]);}
  const span=merged.find(([low,high])=>start>=low&&start<=high);if(!span)return 0;
  const [low,high]=span;
  const limit=dx>0?high:low;return Math.max(0,Math.min(1,(limit-start)/(end-start)));
 }
 move(dx,dy){
  const boss=this.s.boss,body=boss.body;boss.x+=dx;boss.y+=dy;body.updateFromGameObject();
  // The swept executor already moved both actor and hitbox. Phaser 3.80.1
  // postUpdate adds (position-prevFrame) to the actor again unless synchronized.
  for(const previous of [body.prev,body.prevFrame,body.autoFrame])if(previous&&body.position){previous.x=body.position.x;previous.y=body.position.y;}
 }
 trail(a){
  if(this.e.clock-a.trailAt<RUSH_TUNING.trailInterval)return;a.trailAt=this.e.clock;
  const b=this.s.boss;if(!b.texture?.key||!this.s.add?.sprite)return;
  const q=this.s.add.sprite(b.x,b.y,b.texture.key,b.frame?.name).setOrigin(b.originX,b.originY).setScale(b.scaleX,b.scaleY).setFlipX(b.flipX).setTintFill(0x66ccff).setDepth((b.depth||0)-1).setAlpha(RUSH_TUNING.trailAlpha);
  this.trails.add(q);this.s.tweens.add({targets:q,alpha:0,duration:RUSH_TUNING.trailLife,onComplete:()=>{q.destroy();this.trails.delete(q);}});
 }
 contact(a){
  if(a.hit)return false;a.hit=true;
  if(this.e.clock>=this.e.parryStart+50&&this.e.clock<=this.e.parryUntil){this.cancel('parry');this.e.parrySuccess();return true;}
  if(this.s.playerController.blinkAbility.isBlinking){this.e.log('rush-evaded',{castId:a.castId,segment:a.segment});return false;}
  a.hitPending=true;
  try{const amount=this.e.hurt('Rush',{amount:RUSH_TUNING.damage,cap:RUSH_TUNING.cap,castId:a.castId});
   if(amount>0)this.emit('rush-hit',a,{x:this.s.player.body.center.x,y:this.s.player.body.center.y,amount});
   this.e.log('rush-contact',{castId:a.castId,segment:a.segment,amount});
  }finally{a.hitPending=false;if(a.endPending)this.emit('rush-end',a,a.endPending);}
  return this.action!==a;
 }
 dash(a,delta){
  const t=RUSH_TUNING,b=this.s.boss.body,remaining=Math.max(0,t.range-a.travel);
  const step=Math.min(remaining,t.speed*Math.max(0,Math.min(delta,t.maxFrameMs))/1000),dx=a.dx*step,dy=a.dy*step;
  if(step<=0)return; // A paused world must not gain contact hits or new ghosts.
  let first=1,reason='range';
  for(const r of this.s.arena.solidRects){const hit=rushSweepFraction(box(b),dx,dy,r);if(hit!==null&&hit<=first){first=hit;reason='wall';}}
  for(const [origin,motion,low,high] of [[b.center.x,dx,b.width/2,WORLD.width-b.width/2],[b.center.y,dy,b.height/2,WORLD.height-b.height/2]]){
   if(!motion)continue;const fraction=((motion>0?high:low)-origin)/motion;if(fraction>=0&&fraction<first){first=fraction;reason='wall';}
  }
  const support=this.supportFraction(a,dx,dy);if(support<first){first=support;reason='edge';}
  // Arcade floors halfWidth while pursuit tests center +/- width/2. Leave a
  // one-unit gap so that the next segment is not falsely treated as embedded.
  const safeFraction=Math.max(0,first-(reason==='range'?0:t.stopGap/Math.max(step,1)));
  const player=rushSweepFraction(box(b),dx,dy,box(this.s.player.body));
  const repairFraction=player!==null&&player<=safeFraction&&this.e.clock>=this.e.parryStart+50&&this.e.clock<=this.e.parryUntil?player:safeFraction;
  notifyBossAttack(this.s,{source:'boss',castId:a.castId,attackId:`rush-${a.segment}`,geometry:repairBoxSweep(box(b),dx*repairFraction,dy*repairFraction)});
  if(player!==null&&player<=safeFraction&&this.contact(a))return;
  if(this.action!==a)return;
  this.trail(a);
  const travel=step*safeFraction;
  this.move(a.dx*travel,a.dy*travel);a.travel+=travel;
  if(first<1||reason==='wall'||a.travel>=t.range-t.collisionEpsilon)this.stop(a,reason);
 }
 update(delta){
  const a=this.action;if(!a)return false;this.s.boss.setVelocity(0,0);this.s.bossTraversal.fx.clear();
  if(this.e.result||this.e.clock<this.e.stunUntil||!this.e.canBossAttack()){this.cancel(this.e.result?'encounter ended':this.e.clock<this.e.stunUntil?'stagger':'boss outside combat view');return false;}
  if(a.stage==='warning'&&this.e.clock-a.warningAt>=a.warningMs)this.release(a);
  if(a.stage==='rush')this.dash(a,delta);
  else if(a.stage==='turn'&&this.e.clock-a.stageAt>=RUSH_TUNING.turnPause)this.warning(a);
  else if(a.stage==='recover'&&this.e.clock-a.stageAt>=RUSH_TUNING.recover)this.cancel('complete');
  if(this.action===a)this.draw(a);return true;
 }
 draw(a){
  const g=this.owner.fx;g.clear();this.owner.label.setVisible(false);
  this.s.bossTraversal.cue?.setText(`RUSH ${a.segment}/${a.count} / ${a.stage.toUpperCase()}`);
  if(a.stage==='warning')g.lineStyle(RUSH_TUNING.lineWidth,RUSH_TUNING.warningColor,.8).lineBetween(a.x,a.y,a.x+a.dx*RUSH_TUNING.range,a.y+a.dy*RUSH_TUNING.range);
 }
 cancel(reason='interrupted'){
  const a=this.action;if(!a)return;
  if(a.stage==='rush')this.emit('rush-stop',a,{reason,x:this.s.boss.body?.center.x??a.x,y:this.s.boss.body?.bottom??a.y});
  this.owner.action=null;if(this.s.boss.body)this.s.boss.setVelocity(0,0);this.owner.fx.clear();this.owner.label.setVisible(false);this.e.damage?.clearCast(a.castId);
  const end={reason:reason==='complete'?'complete':reason==='parry'?'parry':'cancel'};
  if(a.hitPending)a.endPending=end;else this.emit('rush-end',a,end);
  this.e.log(reason==='complete'?'pressure-ended':'pressure-cancelled',{attack:'scare',castId:a.castId,reason});
  if(reason==='complete')this.e.nextAttack=this.e.clock+1100;
 }
}
