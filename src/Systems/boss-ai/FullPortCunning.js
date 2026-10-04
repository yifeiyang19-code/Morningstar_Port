import { CUNNING_TUNING, directionScore } from './CunningTuning.js';
import NativeCunningAdapter from './NativeCunningAdapter.js';

export default class FullPortCunning {
  constructor(adapter,{tuning=CUNNING_TUNING,emit=()=>{}}={}) {
    this.a=adapter;this.t=tuning;this.emit=emit;this.current=null;this.serial=0;
    this.failures=0;this.consecutiveBreaks=0;this.phase=null;this.nextAt=Infinity;
    this.last=adapter.now();this.history=[];this.destroyed=false;
  }
  event(kind,data){this.emit(kind,{at:this.a.now(),...data});}
  tick(){
    if(this.destroyed)return;
    const now=this.a.now(),dt=Math.max(0,now-this.last);this.last=now;
    this.failures*=2**(-dt/this.t.halfLife);
    const phase=this.a.phase();
    if(phase!==this.phase){
      this.phase=phase;this.nextAt=this.t.intervals[phase]?now+this.t.intervals[phase]:Infinity;
      if(this.current)this.end('aborted','phase-changed');
    }
    const q=this.current;if(!q){if(this.a.inactive()&&this.t.intervals[phase])this.nextAt=now+this.t.intervals[phase];return;}
    // A positive native hit wins over synchronous death/cancel cleanup.
    if(q.finished&&q.hit){this.end('hit','native-cast-complete');return;}
    if(this.a.inactive()){this.end('aborted','inactive');return;}
    if(this.a.paused())return;
    if(this.a.region()!=='west'){this.end('aborted','region-changed');return;}
    if(q.finished){this.end('evaded','native-cast-complete');return;}
    if(now-q.at>=this.t.sequenceTimeout){this.end('aborted','sequence-timeout');return;}
    if(q.stage!=='spring'){
      const g=this.a.geometry();
      if((g.playerX-q.originX)*q.direction < -this.t.behindMargin){this.end('evaded','player-crossed-behind');return;}
      if(q.setupEnded)q.stage='waiting';
    }
  }
  select(delta){
    this.tick();
    if(this.destroyed||this.phase==='I'||!this.phase)return null;
    const q=this.current;
    if(q){
      if(q.stage!=='waiting')return null;
      const g=this.a.geometry();
      if(Math.sign(g.playerX-g.bossX)!==q.direction){this.end('evaded','boss-side-changed');return null;}
      if(!this.a.canSpring()){this.end('aborted','spring-unavailable');return null;}
      const target={x:g.playerX,y:g.playerY},cast=this.a.cast('shaftJet',target,q.sequenceId);
      if(!cast?.accepted){this.end('aborted',cast?.reason??'spring-rejected');return null;}
      q.stage='spring';q.castId=cast.castId;q.hit=false;q.target=cast.lockedTarget??target;q.mode=cast.mode;
      this.event('ploy-spring',{ployId:q.ployId,sequenceId:q.sequenceId,skill:'shaftJet',target:q.target,castId:q.castId,warningMs:cast.warningMs,mode:cast.mode});
      return this.a.advance('shaftJet',delta);
    }
    if(this.a.now()<this.nextAt||this.consecutiveBreaks>=2)return null;
    const choice=directionScore(this.a.profile(),this.failures*this.t.failurePenalty,this.t);
    if(!choice||choice.score<this.t.minimumScore||!this.a.canSetup(choice.direction))return null;
    const g=this.a.geometry(),sequenceId='ploy-'+(++this.serial),target={x:g.playerX,y:g.playerY};
    const cast=this.a.cast('scare',target,sequenceId);if(!cast?.accepted)return null;
    this.current={ployId:'shaft-herding',sequenceId,at:this.a.now(),originX:g.bossX,direction:choice.direction,
      score:choice.score,stage:'setup',setupAt:cast.actionAt,setupEnded:false,hit:false,castId:null,mode:cast.mode};
    this.nextAt=this.a.now()+this.t.intervals[this.phase];
    this.event('ploy-start',{ployId:'shaft-herding',sequenceId,region:'west',setupSkill:'scare',
      direction:choice.direction<0?'left':'right',score:choice.score,effectiveSamples:choice.effectiveSamples,
      reliability:choice.reliability,mode:cast.mode,bossLineId:'B-S-1',assistLineId:'A-S-1',
      params:{dir:choice.direction<0?'左':'右'}});
    return this.a.advance('scare',delta);
  }
  observe(kind,data={}){
    const q=this.current;if(!q||this.destroyed)return;
    if(kind==='environment-energy-hit'||kind==='turret-energy-hit'&&data.removed>0){
      this.end('countered','environment-counter');return;
    }
    if(kind==='parry-success'&&q.stage==='setup'){this.end('countered','setup-parried');return;}
    if(q.stage==='setup'&&data.attack==='scare'){
      if(kind==='pressure-ended')q.setupEnded=true;
      if(kind==='pressure-cancelled')this.end(data.reason==='parried'?'countered':'aborted',data.reason??'setup-cancelled');
    }
    if(q.stage==='spring'){
      if(kind==='player-hit'&&data.castId===q.castId&&data.amount>0)q.hit=true;
      if(kind==='shaft-jet-ended'&&data.castId===q.castId){
        if(data.reason==='complete')q.finished=true;
        else if(q.hit)q.finished=true;
        else this.end('aborted',data.reason??'spring-cancelled');
      }
    }
  }
  end(result,reason){
    const q=this.current;if(!q)return;
    this.current=null;
    const broken=result==='evaded'||result==='countered';
    if(broken){this.failures++;this.consecutiveBreaks++;}
    else if(result==='hit')this.consecutiveBreaks=0;
    const row={ployId:q.ployId,sequenceId:q.sequenceId,result,reason,direction:q.direction<0?'left':'right',
      castId:q.castId,mode:q.mode,consecutiveBreaks:this.consecutiveBreaks,failureWeight:this.failures,
      params:{dir:q.direction<0?'左':'右'}};
    this.history.push({...row,at:this.a.now()});if(this.history.length>this.t.maxHistory)this.history.shift();
    this.event('ploy-result',row);
  }
  snapshot(){return {phase:this.phase,nextAt:this.nextAt,failures:this.failures,consecutiveBreaks:this.consecutiveBreaks,current:this.current?{...this.current}:null,history:this.history.slice()};}
  destroy(){if(this.destroyed)return;this.end('aborted','shutdown');this.destroyed=true;}
}

export function installFullPortCunning(scene,options={}){
  if(scene.cunning?.e===scene.encounter)return scene.cunning;
  const adapter=new NativeCunningAdapter(scene,{...options,tuning:options.tuning??CUNNING_TUNING}),e=scene.encounter,p=e.pressure;
  const originalSelect=p.selectAttack,originalLog=e.log;
  const controller=new FullPortCunning(adapter,{...options,emit:(kind,data)=>{
    originalLog.call(e,kind,data);scene.events.emit(kind,data);options.emit?.(kind,data);
  }});
  const wrappedSelect=function(delta){const selected=controller.select(delta);return selected===null?(options.diagnosticSinglePloy?false:originalSelect.call(this,delta)):selected;};
  const wrappedLog=function(kind,data){const result=originalLog.call(this,kind,data);controller.observe(kind,data);return result;};
  p.selectAttack=wrappedSelect;e.log=wrappedLog;
  const tick=()=>controller.tick();scene.events.on('preupdate',tick);
  const installed={e,controller,adapter,snapshot:()=>controller.snapshot(),destroy(){
    controller.destroy();scene.events.off('preupdate',tick);
    if(p.selectAttack===wrappedSelect)p.selectAttack=originalSelect;
    if(e.log===wrappedLog)e.log=originalLog;
    if(scene.cunning===installed)delete scene.cunning;
  }};
  scene.cunning=installed;scene.events.once('shutdown',()=>installed.destroy());return installed;
}
