// Shared playable/review tuning; encounter balance remains adjustable.
export const defenseTuning={shots:6,laserEvery:3,linkSeconds:1.8,counterSeconds:2,turnSpeed:16,normalWarning:.6,laserWarning:1.1,limits:[-85,65]};
export function approachAngle(current,target,dt){return current+Math.sign(target-current)*Math.min(Math.abs(target-current),defenseTuning.turnSpeed*dt);}
export function rayBox(origin,unit,box,max=2400){
 let low=0,high=max;
 for(let i=0;i<2;i++){const a=box[i],b=a+box[i+2],o=origin[i],v=unit[i];if(Math.abs(v)<1e-9){if(o<a||o>b)return null;continue;}const one=(a-o)/v,two=(b-o)/v;low=Math.max(low,Math.min(one,two));high=Math.min(high,Math.max(one,two));if(high<low)return null;}
 return low<=max?low:null;
}
export class FireControlStudy {
 constructor(){this.reset();}
 reset(nativePower=false){this.state=nativePower?'friendly-idle':'off';this.nativePower=nativePower;this.owner=null;this.timer=0;this.remaining=0;this.fired=0;this.counter=0;this.countering=false;this.phase='idle';this.events=[];}
 hijack(eligible=true){if(!eligible||this.owner||this.state==='linking')return false;this.state='linking';this.timer=defenseTuning.linkSeconds;this.phase='link';return true;}
 startCounter(inRange){if(!inRange||this.owner!=='boss')return false;this.countering=true;this.counter=0;return true;}
 finish(){this.state=this.nativePower?'friendly-idle':'off';this.owner=null;this.phase='idle';this.remaining=0;this.countering=false;this.counter=0;}
 update(dt,{aligned=false,inRange=false,activeRegion=true}={}){
  if(!activeRegion&&(this.state==='linking'||this.owner==='boss')){this.finish();return;}
  if(this.state==='linking'){this.timer-=dt;if(this.timer<=0){this.state='hijacked';this.owner='boss';this.remaining=defenseTuning.shots;this.fired=0;this.phase='tracking';}return;}
  if(!this.owner)return;
  if(this.countering){if(!inRange){this.countering=false;this.counter=0;}else{this.counter+=dt;if(this.counter>=defenseTuning.counterSeconds){this.owner='player';this.state='friendly';this.countering=false;this.phase='tracking';this.counter=0;this.events.push({type:'countered'});return;}}}
  if(this.phase==='tracking'){if(aligned){this.phase='warning';this.nextLaser=(this.fired+1)%defenseTuning.laserEvery===0;this.timer=this.nextLaser?defenseTuning.laserWarning:defenseTuning.normalWarning;this.events.push({type:'lock',laser:this.nextLaser});}}
  else if(this.phase==='warning'){this.timer-=dt;if(this.timer<=0){this.fired++;this.remaining--;this.events.push({type:'shot',laser:this.nextLaser,owner:this.owner,index:this.fired});this.phase='recovery';this.timer=.85;}}
  else if(this.phase==='recovery'){this.timer-=dt;if(this.timer<=0){if(this.remaining<=0)this.finish();else this.phase='tracking';}}
 }
}
