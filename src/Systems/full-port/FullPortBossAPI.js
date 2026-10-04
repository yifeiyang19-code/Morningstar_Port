import { WORLD } from './regions/shared.js';
import FullPortPlayerProfile from './FullPortPlayerProfile.js';

const aliases=Object.freeze({rush:'scare',phantom:'slaughter','shaft-jet':'shaftJet','rail-tether':'magnetic'});
export const BOSS_CORE_SKILLS=Object.freeze(['scare','slaughter','missiles','shaftJet','magnetic','anchorSweep','airspace','fracture','overpressure','prediction','barrier','gravity','scavenger','piercing','drones','suppression']);

// Layout-layer bridge only. It never moves actors, resets cooldowns or selects a ploy.
export default class FullPortBossAPI {
 constructor(encounter){
  this.e=encounter;this.s=encounter.scene;this.profile=new FullPortPlayerProfile(encounter);this.serial=0;this.dead=false;
  this.onShutdown=()=>this.destroy();this.s.events?.once?.('shutdown',this.onShutdown);
 }
 requestSkill({skill,target,requestId}={}){
  if(this.dead)return {accepted:false,reason:'inactive'};
  const kind=aliases[skill]??skill;
  if(!BOSS_CORE_SKILLS.includes(kind))return {accepted:false,reason:'unknown-skill'};
  if(target!==undefined&&(!target||!Number.isFinite(target.x)||!Number.isFinite(target.y)||target.x<0||target.x>WORLD.width||target.y<0||target.y>WORLD.height))return {accepted:false,reason:'invalid-target'};
  if(requestId!==undefined&&(typeof requestId!=='string'||requestId.length>128))return {accepted:false,reason:'invalid-request-id'};
  const result=this.e.pressure.requestAttack({skill:kind,...(target===undefined?{}:{target:{x:target.x,y:target.y}})});
  const id=requestId??`boss-core-request-${++this.serial}`,response={...result,requestId:id};
  this.e.log('boss-core-skill-request',{...response,skill:kind});return response;
 }
 playerProfile(){return this.profile.snapshot();}
 observe(row){if(!this.dead)this.profile.observe(row);}
 destroy(){if(this.dead)return;this.dead=true;this.profile.destroy();this.s.events?.off?.('shutdown',this.onShutdown);}
}
