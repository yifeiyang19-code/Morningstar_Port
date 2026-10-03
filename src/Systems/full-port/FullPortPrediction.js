import { notifyBossAttack } from './RepairAttackGeometry.js';
import {firstSolid} from './FullPortSupport.js';

// Trial execution values; learned confidence remains the unmodified empirical statistic.
export const PREDICTION_TUNING={warning:1100,cooldown:24000,speed:1150,maxLead:900,maxAccuracy:.8};
export default class FullPortPrediction {
 constructor(owner){
  this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.projectile=null;this.ready=8000;this.serial=0;this.seed=271828;
  this.label=this.s.add.text(0,0,'',{fontSize:'24px',color:'#bfefff',stroke:'#132538',strokeThickness:5}).setOrigin(.5,1).setDepth(452).setVisible(false);
  this.s.events.once('shutdown',()=>this.clear());
 }
 choose(){return !this.action&&!this.projectile&&this.e.clock>=this.ready&&this.e.canBossAttack()&&(this.e.learning?.predict()?.effectiveSamples??0)>=2.5;}
 start(){
  if(this.action||this.projectile||!this.e.canBossAttack())return false;
  const prediction=this.e.learning?.predict();if(!prediction||prediction.effectiveSamples<2.5)return false;
  const p=this.s.player,b=p.body,t=PREDICTION_TUNING,scale=Math.min(1,t.maxLead/Math.max(1,Math.hypot(prediction.dx,prediction.dy)));
  const target=Object.freeze({x:b.center.x+prediction.dx*scale,y:b.center.y+prediction.dy*scale});
  this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
  // Accuracy is a separate, capped combat roll, never a boost to statistical confidence.
  const evidenceStrength=prediction.effectiveSamples/(prediction.effectiveSamples+3),accuracy=Math.min(t.maxAccuracy,prediction.confidence*evidenceStrength),roll=this.seed/4294967296;
  const ghost=this.s.add.sprite(target.x+p.x-b.center.x,target.y+p.y-b.center.y,p.texture.key,p.frame.name).setScale(p.scaleX,p.scaleY).setFlipX(p.flipX).setDepth(450).setTint(0x8ddfff).setAlpha(.15+.55*prediction.confidence*evidenceStrength);
  this.action={id:`prediction-${++this.serial}`,at:this.e.clock,prediction,target,accuracy,canHit:roll<accuracy,ghost};this.ready=this.e.clock+t.cooldown;
  this.s.boss.setVelocity(0,0).play('blue_idle_anim',true);this.s.bossTraversal.fx.clear();
  this.label.setVisible(true).setPosition(target.x,target.y-80).setText('预测残影 · 改变行动');
  this.e.log('prediction-locked',{castId:this.action.id,...prediction,target:{...target},accuracy,roll,canHit:this.action.canHit});
  this.e.say('模式预判：残影来自已观察的动作习惯；改变行动或利用掩体躲避。');this.e.sound('drone_locking_beep_clean');return true;
 }
 update(){
  const a=this.action;if(!a)return false;
  if(!this.e.canBossAttack()){this.cancel('outside-view');return false;}
  this.s.boss.setVelocity(0,0);this.s.bossTraversal.fx.clear();
  if(this.e.clock-a.at<PREDICTION_TUNING.warning)return true;
  const origin=this.s.boss.body.center,dx=a.target.x-origin.x,dy=a.target.y-origin.y,length=Math.hypot(dx,dy);
  this.projectile={id:a.id,x:origin.x,y:origin.y,dx:dx/Math.max(1,length),dy:dy/Math.max(1,length),remaining:length,canHit:a.canHit,target:a.target,ghost:a.ghost,
   sprite:this.s.add.sprite(origin.x,origin.y,'blue_bullet_1').setScale(.8).setRotation(Math.atan2(dy,dx)).setDepth(451).play('full_port_machine_bullet')};
  this.e.log('prediction-fired',{castId:a.id,target:{...a.target},canHit:a.canHit});this.s.boss.play('boss_attack_anim',true);this.e.sound('turret_shot_clean');
  this.action=null;this.label.setVisible(false);return true;
 }
 tick(delta){
  if(this.s.inspection||this.e.result)return;const shot=this.projectile;if(!shot)return;
  const distance=Math.min(shot.remaining,PREDICTION_TUNING.speed*Math.min(50,Math.max(0,delta))/1000),nx=shot.x+shot.dx*distance,ny=shot.y+shot.dy*distance,p=this.s.player.body;
  const wall=firstSolid(this.s,shot.x,shot.y,nx,ny,4),blocked=wall!==null,fraction=wall??1;
  shot.x+=(nx-shot.x)*fraction;shot.y+=(ny-shot.y)*fraction;shot.remaining-=distance;shot.sprite.setPosition(shot.x,shot.y);
  if(blocked)this.e.log('prediction-blocked',{castId:shot.id});
  // The prediction shot only resolves in its warned ghost footprint. Crossing
  // the projectile's travel line elsewhere must not punish a changed action.
  else if(shot.remaining<=0){
   if(shot.canHit&&delta>0)notifyBossAttack(this.s,{source:'boss',castId:shot.id,attackId:'prediction-impact',geometry:{type:'rect',rect:[shot.target.x-21,shot.target.y-39,42,78]}});
   const hit=p.right>=shot.target.x-21&&p.left<=shot.target.x+21&&p.bottom>=shot.target.y-39&&p.top<=shot.target.y+39;
   this.e.log('prediction-impact',{castId:shot.id,target:{...shot.target},overlap:hit});
   if(hit){
   if(shot.canHit&&!this.s.playerController.blinkAbility.isBlinking){
    if(this.e.clock>=this.e.parryStart+50&&this.e.clock<=this.e.parryUntil)this.e.parrySuccess({phantom:true});
    else this.e.hurt('模式预判',{amount:300,cap:300,castId:shot.id});
   }else this.e.log('prediction-missed',{castId:shot.id,reason:shot.canHit?'blink':'accuracy'});
   }
  }
  if(this.e.result){this.clear();return;}
  if(blocked||shot.remaining<=0){shot.sprite.destroy();shot.ghost.destroy();this.projectile=null;this.e.damage.clearCast(shot.id);this.e.log('prediction-ended',{castId:shot.id});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+2000);}
 }
 cancel(reason='interrupted'){
  if(this.action){this.e.log('prediction-cancelled',{castId:this.action.id,reason});this.action.ghost.destroy();this.action=null;}
  this.label.setVisible(false);if(reason==='inspection'||reason==='encounter ended')this.clear();
 }
 clear(){this.action?.ghost.destroy();this.action=null;if(this.projectile){this.projectile.sprite.destroy();this.projectile.ghost.destroy();this.e.damage.clearCast(this.projectile.id);}this.projectile=null;this.label.setVisible(false);}
}
