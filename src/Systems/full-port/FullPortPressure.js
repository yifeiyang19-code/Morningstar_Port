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
 }
 start(kind){
  if(kind==='gravity'&&(this.airspace?.occupied()||this.overpressure?.occupied()))return false;
  return super.start(kind);
 }
 update(delta){
  if(this.support.action)return this.support.update(delta);
  // Released support ordnance survives interruption and occupies the direct-attack slot.
  if(this.support.bombs.length||this.support.bullets.length)return true;
  if(this.prediction?.action)return this.prediction.update(delta);
  if(this.prediction?.projectile)return true;
  if(this.magnetic?.action)return this.magnetic.update(delta);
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
   if(this.magnetic?.choose()&&this.magnetic.start())return this.magnetic.update(delta);
   if(this.shaftJet?.choose()&&this.shaftJet.start())return this.shaftJet.update(delta);
   if(this.anchorSweep?.choose()&&this.anchorSweep.start())return this.anchorSweep.update(delta);
   if(this.airspace?.choose()&&this.airspace.start())return this.airspace.update(delta);
   if(this.fracture?.choose()&&this.fracture.start())return this.fracture.update(delta);
   if(this.overpressure?.choose()&&this.overpressure.start())return this.overpressure.update(delta);
   if(this.prediction.choose()&&this.prediction.start())return this.prediction.update(delta);
   if(!this.skills.fields.length&&!this.airspace?.occupied()&&!this.overpressure?.occupied()&&this.barrier.choose()&&this.barrier.start())return this.barrier.update(delta);
   const kind=this.skills.choose();if(kind&&!(kind==='scavenger'&&(this.barrier.barrier||this.airspace?.occupied()||this.overpressure?.occupied()))&&this.skills.start(kind))return this.skills.update(delta);
   const supportKind=this.support.choose();if(supportKind&&this.support.start(supportKind))return this.support.update(delta);
  }
  return super.update(delta);
 }
 cancel(reason='interrupted'){this.overpressure?.cancel(reason);this.fracture?.cancel(reason);this.airspace?.cancel(reason);this.anchorSweep?.cancel(reason);this.shaftJet?.cancel(reason);this.magnetic?.cancel(reason);this.prediction?.cancel(reason);this.barrier?.cancel(reason);this.support?.cancel(reason);this.skills?.cancel(reason);super.cancel(reason);}
}
