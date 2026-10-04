import ReworkBossPressure from '../ReworkBossPressure.js';
import FullPortSkills from './FullPortSkills.js';
import FullPortArsenal from './FullPortArsenal.js';
import FullPortSupport from './FullPortSupport.js';
import FullPortPrediction from './FullPortPrediction.js';
import FullPortBarrier from './FullPortBarrier.js';
import FullPortMagnetic from './FullPortMagnetic.js';
import FullPortShaftJet from './FullPortShaftJet.js';
import FullPortAnchorSweep from './FullPortAnchorSweep.js';
import FullPortAirspace from './FullPortAirspace.js';
import FullPortFracture from './FullPortFracture.js';
import FullPortOverpressure from './FullPortOverpressure.js';
import FullPortRush from './FullPortRush.js';
import {LEARNING_TUNING} from './FullPortLearning.js';
import {perceivedBossBody} from './FullPortConsoleDecoy.js';

export default class FullPortPressure extends ReworkBossPressure {
 constructor(e){
  super(e);
  // Replace only the formal scene's arsenal; legacy scenes retain their historical setup.
  this.arsenal.fx.destroy();this.arsenal.cannon.destroy();this.arsenal=new FullPortArsenal(this);
  this.skills=new FullPortSkills(this);
  this.support=new FullPortSupport(this);
  this.prediction=new FullPortPrediction(this);this.barrier=new FullPortBarrier(this);
  this.magnetic=new FullPortMagnetic(this);
  this.shaftJet=new FullPortShaftJet(this);
  this.anchorSweep=new FullPortAnchorSweep(this);
  this.airspace=new FullPortAirspace(this);
  this.fracture=new FullPortFracture(this);
  this.overpressure=new FullPortOverpressure(this);
  this.rush=new FullPortRush(this);
  this.rotation=0;this.meleeSafeUntil=0;
  this.arsenal.ready.slaughter=3000;this.nextScare=1500;
 }
 start(kind){
  if(kind==='scare')return this.rush.start();
  if(kind==='gravity'&&(this.airspace?.occupied()||this.overpressure?.occupied()))return false;
  super.start(kind);
  if(this.action?.kind!==kind)return false;
  return true;
 }
 get berserk(){return this.e.energy?.phase==='berserk';}
 cooldownSlots(){return [[this,'nextScare'],[this,'nextGravity'],[this.arsenal.ready,'slaughter'],[this.arsenal.ready,'missiles'],[this.skills.ready,'scavenger'],[this.support.ready,'drones'],[this.support.ready,'suppression'],[this.prediction,'ready'],[this.barrier,'ready'],...[this.magnetic,this.anchorSweep,this.airspace,this.fracture,this.overpressure].map(module=>[module,'readyAt'])];}
 onBerserk(){for(const [object,key] of this.cooldownSlots())if(object!==this.magnetic&&object[key]>this.e.clock)object[key]=this.e.clock+(object[key]-this.e.clock)*.4;}
 busy(){return Boolean(this.support.action||this.support.bombs.length||this.support.bullets.length||this.action||this.arsenal.action||this.skills.action||this.prediction.action||this.prediction.projectile||this.magnetic.action||this.magnetic.hasDangerousFlights()||this.shaftJet.action||this.anchorSweep.action||this.anchorSweep.hasDangerousFlights()||this.airspace.action||this.fracture.action||this.overpressure.action||this.barrier.action);}
 update(delta){
  const before=this.busy();
  if(this.wasBusy&&!before)this.setAttackRest();
  const result=this.updateAction(delta),after=this.busy();
  if(before&&!after)this.setAttackRest();
  this.wasBusy=after;return result;
 }
 setAttackRest(){this.e.nextAttack=this.e.clock+(this.berserk?200:2000);}
 finish(){if(this.action?.kind==='gravity')this.meleeSafeUntil=this.e.clock+2500;super.finish();}
 attackCandidates(delta){
  const e=this.e,b=this.scene.boss.body,p=this.scene.player.body,distance=Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y);
  const clear=()=>this.clearLine(b.center,p.center),melee=()=>e.clock>=(this.meleeSafeUntil||0);
  const aim=perceivedBossBody(this.scene),aimDistance=Math.hypot(aim.center.x-b.center.x,aim.center.y-b.center.y),aimClear=()=>this.clearLine(b.center,aim.center);
  const modules=['magnetic','shaftJet','anchorSweep','airspace','fracture','overpressure','prediction'];
  return [
   ['scare',()=>melee()&&e.clock>=this.nextScare&&aimDistance>270&&aimDistance<850&&Math.abs(aim.bottom-b.bottom)<140&&aimClear(),()=>this.start('scare'),()=>this.rush.update(delta)],
   ['slaughter',()=>melee()&&e.clock>=this.arsenal.ready.slaughter&&distance<800&&clear(),()=>this.arsenal.start('slaughter'),()=>this.arsenal.update(delta)],
   ...modules.map(name=>[name,()=>this[name].choose(),()=>this[name].start(),()=>this[name].update(delta)]),
   ['barrier',()=>!this.skills.fields.length&&!this.airspace.occupied()&&!this.overpressure.occupied()&&this.barrier.choose(),()=>this.barrier.start(),()=>this.barrier.update(delta)],
   ['skills',()=>this.skills.choose(),kind=>!(kind==='scavenger'&&(this.barrier.barrier||this.airspace.occupied()||this.overpressure.occupied()))&&this.skills.start(kind),()=>this.skills.update(delta)],
   ['support',()=>this.support.choose(),kind=>this.support.start(kind),()=>this.support.update(delta)],
   ['missiles',()=>e.clock>=this.arsenal.ready.missiles&&aimDistance<1250&&aimClear(),()=>this.arsenal.start('missiles'),()=>this.arsenal.update(delta)],
   ['gravity',()=>!this.skills.fields.length&&!this.barrier.barrier&&!this.airspace.occupied()&&!this.overpressure.occupied()&&e.clock>=this.nextGravity&&distance<700&&clear(),()=>this.start('gravity'),()=>super.update(delta)]
  ];
 }
 commitSelection(index,name,start,choice){
  const e=this.e,slots=this.cooldownSlots().map(([object,key])=>({object,key,previous:object[key]}));
  if(!start(choice))return false;
  for(const {object,key,previous} of slots)if(object[key]>previous&&object[key]>e.clock&&!(object===this&&key==='nextScare')&&object!==this.magnetic)object[key]=e.clock+(object[key]-e.clock)*(this.berserk?.35:.75);
  if(name==='slaughter')this.arsenal.ready.slaughter=e.clock+(this.berserk?7000:14000);
  this.rotation=(index+1)%this.attackCandidates(0).length;e.log('boss-active-selection',{attack:name,berserk:this.berserk});return true;
 }
 requestAttack({skill,target}={}){
  const e=this.e,s=this.scene;
  if(s.inspection||e.result||!e.energy.canAttack)return {accepted:false,reason:'inactive'};
  if(s.clocks?.worldPaused||s.clocks?.worldScale===0)return {accepted:false,reason:'paused'};
  if(this.busy()||e.action||e.demolition||s.facilities?.turrets?.some(t=>t.model.state==='linking'))return {accepted:false,reason:'busy'};
  if(e.clock<e.nextAttack||e.clock<e.stunUntil)return {accepted:false,reason:'rest',remainingMs:Math.max(e.nextAttack,e.stunUntil)-e.clock};
  if(!e.canBossAttack())return {accepted:false,reason:'view-or-position'};
  const penalty=e.learning?.valveAvoidanceAt?.(s.boss.body.center)??0;
  if(penalty>LEARNING_TUNING.valvePositionPenalty*.35&&e.clock-(this.lastValveDelay??-Infinity)>LEARNING_TUNING.valveDelayGapMs)return {accepted:false,reason:'valve-avoidance'};
  const variants={scavenger:'skills',piercing:'skills',drones:'support',suppression:'support'};
  const name=variants[skill]??skill,candidates=this.attackCandidates(0),index=candidates.findIndex(c=>c[0]===name);
  if(index<0)return {accepted:false,reason:'unknown-skill'};
  // An explicit point is supported only where the existing cast can lock one.
  // Other skills retain their own tracking/surface rules rather than faking a player.
  if(target!==undefined&&!['scare','shaftJet'].includes(name))return {accepted:false,reason:'target-unsupported'};
  const [,eligible,nativeStart]=candidates[index],choice=eligible();
  if(!choice||(variants[skill]&&choice!==skill))return {accepted:false,reason:'skill-unavailable'};
  const start=target===undefined?nativeStart:()=>name==='scare'?this.rush.start({target}):this.shaftJet.start({target});
  if(!this.commitSelection(index,name,start,choice))return {accepted:false,reason:'cast-rejected'};
  const a=name==='scare'||name==='gravity'?this.action:['slaughter','missiles'].includes(name)?this.arsenal.action:name==='skills'?this.skills.action:name==='support'?this.support.action:this[name]?.action;
  const castId=a?.castId??a?.id??null;s.bossTraversal?.consumeAttackReady();
  return {accepted:true,skill,castId,worldMs:e.clock,target:target===undefined?null:{...target}};
 }
 selectAttack(delta){
  const e=this.e,b=this.scene.boss.body,valvePenalty=e.learning?.valveAvoidanceAt?.(b.center)??0;
  if(valvePenalty>LEARNING_TUNING.valvePositionPenalty*.35&&e.clock-(this.lastValveDelay??-Infinity)>LEARNING_TUNING.valveDelayGapMs){
   this.lastValveDelay=e.clock;e.nextAttack=e.clock+LEARNING_TUNING.valveDelayMs;this.scene.bossTraversal?.consumeAttackReady();
   e.log('learning-valve-avoidance',{penalty:valvePenalty,nextAttack:e.nextAttack});return false;
  }
  const candidates=this.attackCandidates(delta);
  for(let i=0;i<candidates.length;i++){
   const index=((this.rotation||0)+i)%candidates.length,[name,eligible,start,update]=candidates[index],choice=eligible();if(!choice)continue;
   if(this.commitSelection(index,name,start,choice))return update();
  }
  return false;
 }
 updateAction(delta){
  if(this.action?.kind==='scare')return this.rush.update(delta);
  if(this.support.action)return this.support.update(delta);
  // Released support ordnance survives interruption and occupies the direct-attack slot.
  if(this.support.bombs.length||this.support.bullets.length)return true;
  if(this.prediction?.action)return this.prediction.update(delta);
  if(this.prediction?.projectile)return true;
  if(this.magnetic?.action)return this.magnetic.update(delta);
  if(this.magnetic?.hasDangerousFlights())return true;
  if(this.shaftJet?.action)return this.shaftJet.update(delta);
  if(this.anchorSweep?.action)return this.anchorSweep.update(delta);
  if(this.anchorSweep?.hasDangerousFlights())return true;
  if(this.airspace?.action)return this.airspace.update(delta);
  if(this.fracture?.action)return this.fracture.update(delta);
  if(this.overpressure?.action)return this.overpressure.update(delta);
  if(this.barrier?.action)return this.barrier.update(delta);
  if(this.skills.action)return this.skills.update(delta);
  // One persistent surface hazard maximum. Avoid concurrent gravity/second surface cast.
  if(this.skills.fields.length||this.barrier.barrier||this.airspace?.occupied()||this.overpressure?.occupied())this.nextGravity=Math.max(this.nextGravity,this.e.clock+500);
  if(!this.action&&!this.arsenal.action&&!this.e.action&&this.e.clock>=this.e.nextAttack&&this.e.clock>=this.e.stunUntil){
   if(!this.e.canBossAttack())return false;
   return this.selectAttack(delta);
  }
  return this.action||this.arsenal.action?super.update(delta):false;
 }
 cancel(reason='interrupted'){this.rush?.cancel(reason);this.overpressure?.cancel(reason);this.fracture?.cancel(reason);this.airspace?.cancel(reason);this.anchorSweep?.cancel(reason);this.shaftJet?.cancel(reason);this.magnetic?.cancel(reason);this.prediction?.cancel(reason);this.barrier?.cancel(reason);this.support?.cancel(reason);this.skills?.cancel(reason);super.cancel(reason);}
}
