export const heatTuning={heating:14,holding:4,cooling:16,threshold:.65,damagePerSecond:6,speedMultiplier:.7,maxRingSpeed:Math.PI*4};
export class EngineHeatStudy{
 constructor(){this.reset();}
 reset(){this.phase='idle';this.temperature=0;this.timer=0;this.startPressed=false;this.safetyPressed=false;this.ringAngle=0;this.cycles=0;}
 press(which){if(this.phase!=='idle'||!['start','safety'].includes(which))return false;this[which==='start'?'startPressed':'safetyPressed']=true;if(this.startPressed&&this.safetyPressed){this.phase='heating';this.timer=0;}return true;}
 get dangerous(){return this.temperature>=heatTuning.threshold;}
 get ringSpeed(){return heatTuning.maxRingSpeed*Math.pow(this.temperature,1.2);}
 effects({inside,character}){return {speed:inside&&character&&this.dangerous?heatTuning.speedMultiplier:1,damageRate:inside&&this.dangerous?heatTuning.damagePerSecond:0};}
 update(dt){
  let remain=Math.max(0,dt);
  while(remain>0){const h=Math.min(remain,.02);remain-=h;if(this.phase==='idle')continue;this.timer+=h;
   if(this.phase==='heating'){this.temperature=Math.min(1,this.timer/heatTuning.heating);if(this.timer>=heatTuning.heating){this.phase='hot';this.timer=0;}}
   else if(this.phase==='hot'){this.temperature=1;if(this.timer>=heatTuning.holding){this.phase='cooling';this.timer=0;}}
   else if(this.phase==='cooling'){this.temperature=Math.max(0,1-this.timer/heatTuning.cooling);if(this.timer>=heatTuning.cooling){this.phase='idle';this.timer=0;this.temperature=0;this.startPressed=false;this.safetyPressed=false;this.cycles++;}}
   this.ringAngle=(this.ringAngle+this.ringSpeed*h)%(Math.PI*2);
  }
 }
}
