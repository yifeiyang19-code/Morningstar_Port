import ReworkBossPressure from '../ReworkBossPressure.js';
import FullPortSkills from './FullPortSkills.js';
import FullPortArsenal from './FullPortArsenal.js';

export default class FullPortPressure extends ReworkBossPressure {
 constructor(e){
  super(e);
  // Replace only the formal scene's arsenal; legacy scenes retain their historical setup.
  this.arsenal.fx.destroy();this.arsenal.cannon.destroy();this.arsenal=new FullPortArsenal(this);
  this.skills=new FullPortSkills(this);
 }
 update(delta){
  if(this.skills.action)return this.skills.update(delta);
  // One persistent surface hazard maximum. Avoid concurrent gravity/second surface cast.
  if(this.skills.fields.length)this.nextGravity=Math.max(this.nextGravity,this.e.clock+500);
  if(!this.action&&!this.arsenal.action&&!this.e.action&&this.e.clock>=this.e.nextAttack&&this.e.clock>=this.e.stunUntil){
   const kind=this.skills.choose();if(kind&&this.skills.start(kind))return this.skills.update(delta);
  }
  return super.update(delta);
 }
 cancel(reason='interrupted'){this.skills?.cancel(reason);super.cancel(reason);}
}
