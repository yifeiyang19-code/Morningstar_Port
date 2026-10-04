/** One small acceleration owner. World physics supplies dt; no separate clock.
 * Keep jump-burst gravity, velocities, jump count and authored platforms intact.
 */
export default class FullPortEngineAirflow {
 constructor(scene){this.s=scene;this.owners=new Map();this.destroyed=false;}
 clear(body){
  const prior=this.owners.get(body);if(!prior)return false;
  if(body.acceleration&&Math.abs(body.acceleration.y-prior.applied)<1e-7)body.acceleration.y=prior.base;
  this.owners.delete(body);return true;
 }
 apply(body,upward=0,{allowFlying=false}={}){
  if(this.destroyed)return false;
  if(!body?.acceleration||!Number.isFinite(body.acceleration.y))return false;
  if(!body.enable||!body.allowGravity&&!allowFlying||!Number.isFinite(upward)||upward<=0){this.clear(body);return false;}
  const prior=this.owners.get(body),base=prior&&Math.abs(body.acceleration.y-prior.applied)<1e-7?prior.base:body.acceleration.y;
  const gravity=(this.s.physics?.world?.gravity?.y??0)+(body.gravity?.y??0);
  // Preserve positive net gravity even if another already-approved effect lowers it.
  // Arcade 3.80.1 applies acceleration even when allowGravity is false. The
  // explicit flying-Boss option leaves velocity ownership with its controller.
  const amount=allowFlying&&!body.allowGravity?upward:Math.min(upward,Math.max(0,gravity+base-1));
  if(!amount){this.clear(body);return false;}
  const applied=base-amount;body.acceleration.y=applied;this.owners.set(body,{base,applied,amount});return true;
 }
 destroy(){if(this.destroyed)return;for(const body of this.owners.keys())this.clear(body);this.destroyed=true;}
}
