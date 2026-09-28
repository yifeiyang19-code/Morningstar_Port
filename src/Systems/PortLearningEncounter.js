import PortDestructionEncounter from './PortDestructionEncounter.js';
import BossLearningMemory from './BossLearningMemory.js';

export default class PortLearningEncounter extends PortDestructionEncounter {
  constructor(scene){
    super(scene);
    this.memory=new BossLearningMemory((kind,data)=>this.log(kind,data));
    this.nextObservation=0;this.nextLearningDecision=0;
    this.coverEpisode=null;this.outsideSince=null;this.lastChoice='STANDARD';
    this.audit=[];
    const exportEvidence=()=>this.exportAudit();
    scene.input.keyboard.on('keydown-L',exportEvidence);
    scene.events.once('shutdown',()=>scene.input.keyboard.off('keydown-L',exportEvidence));
    this.say('P6: the guardian learns repeated visible shelter use and weapon hits. Change tactics. L exports evidence.');
  }
  log(kind,data={}){
    super.log(kind,data);
    if(this.audit){this.audit.push({at:Math.round(this.clock),kind,...data});if(this.audit.length>4000)this.audit.shift();}
  }
  // P6 replaces the unconditional P5 demolition scheduler with evidence-based selection.
  selectDemolition(){return null;}
  startAttack(kind){
    if(kind==='breach'){
      const b=this.scene.boss.body.center,p=this.scene.player.body.center;
      if(Math.hypot(b.x-p.x,b.y-p.y)>=270)return;
      kind='pulse';
    }
    super.startAttack(kind);
  }
  // Conservative local walking alternatives, using the PLAYER footprint and live solids.
  // Unknown jumps/vertical routes are not credited as available choices.
  walkingExit(targetX){
    const s=this.scene,p=s.player.body,steps=Math.ceil(Math.abs(targetX-p.center.x)/8);
    if(Math.abs(p.bottom-this.floor)>8)return false;
    for(let i=0;i<=steps;i++){
      const x=p.center.x+(targetX-p.center.x)*i/Math.max(steps,1),left=x-p.width/2,right=x+p.width/2;
      if(left<0||right>s.map.widthInPixels)return false;
      if(s.arena.solidRects.some(([sx,sy,w,h])=>right>sx&&left<sx+w&&p.bottom-1>sy&&p.top<sy+h))return false;
      if(!s.arena.allRects.some(([sx,sy,w])=>x>=sx&&x<=sx+w&&Math.abs(sy-p.bottom)<=8))return false;
    }
    return true;
  }
  observePlayer(){
    this.memory.advance(this.clock);
    if(this.clock<this.nextObservation)return;
    this.nextObservation=this.clock+200;
    const p=this.scene.player.body,b=this.scene.boss.body,r=this.shelter;
    const covered=this.covered(),visible=Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y)<900&&this.pressure.clearLine(b.center,p.center);
    if(!covered){
      if(this.outsideSince===null)this.outsideSince=this.clock;
      if(this.clock-this.outsideSince>=800)this.coverEpisode=null;
      return;
    }
    this.outsideSince=null;
    const exits=[r.x-p.width,r.x+r.width+p.width].filter(x=>this.walkingExit(x));
    if(!visible||exits.length<2){
      if(this.coverEpisode&&!this.coverEpisode.counted)this.coverEpisode=null;
      return;
    }
    if(!this.coverEpisode){
      this.coverEpisode={at:this.clock,counted:false};
      this.log('learning-opportunity',{kindOfChoice:'shelter',visible,exits,structure:this.node('shelter').state,player:{x:p.center.x,y:p.center.y}});
    }
    if(!this.coverEpisode.counted&&this.clock-this.coverEpisode.at>=1200){
      this.coverEpisode.counted=true;
      this.memory.observe('shelter',this.clock,{observation:'visible shelter visit',alternatives:exits,structure:this.node('shelter').state});
    }
  }
  damageBoss(amount,source,context={}){
    this.scene.portMechanisms?.cancelLink('environment hit interrupted channel');
    if(this.memory&&!this.result&&(source==='cargo-hit'||source==='turret-hit')){
      const key=source==='cargo-hit'?'weapon:cargo':`weapon:turret:${context.facility??'unknown'}`;
      // A received hit establishes a weapon threat, not a player preference or hidden input.
      this.memory.observe(key,this.clock,{observation:'received weapon damage',amount,facility:context.facility??'cargo',inference:'weapon threat only'});
    }
    super.damageBoss(amount,source);
  }
  updateBoss(delta){
    if(this.scene.portMechanisms?.reviewHoldBoss){this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText('检查模式 · BOSS 待机');return;}
    if(this.scene.portMechanisms?.updateBoss(delta))return;
    this.observePlayer();
    const idle=!this.demolition&&!this.action&&!this.pressure.action&&!this.pressure.arsenal.action;
    if(this.canBossAttack()&&idle&&this.clock>=this.stunUntil&&this.clock>=this.nextAttack&&this.clock>=this.nextLearningDecision){
      const b=this.scene.boss.body,p=this.scene.player.body,r=this.shelter,candidates=[{kind:'standard',weight:3,reason:'existing attack schedule'}];
      if(this.memory.score('shelter')>=2.5&&this.shelterAlive&&this.covered()&&this.clock>=this.nextDemolition&&Math.hypot(b.center.x-r.x-r.width/2,b.center.y-r.y-r.height/2)<700)
        candidates.push({kind:'breach',weight:6,reason:'three recent visible visits with two walking exits'});
      const threat=[...this.memory.entries].some(([key,value])=>key.startsWith('weapon:')&&value.score>=1.7);
      if(threat&&this.clock>=this.pressure.nextGravity&&Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y)<700&&this.pressure.clearLine(b.center,p.center))
        candidates.push({kind:'gravity',weight:4,reason:'repeated received weapon hits; displace player at next action'});
      const chosen=this.memory.choose(candidates);this.nextLearningDecision=this.clock+1500;
      if(chosen==='breach'){
        this.lastChoice='LEARNED: SHELTER BREACH';this.nextLearningDecision=this.clock+9000;
        if(this.startDemolition('shelter'))return;
      }else if(chosen==='gravity'){
        this.lastChoice='LEARNED: GRAVITY';this.nextLearningDecision=this.clock+9000;
        this.pressure.start('gravity');return;
      }else this.lastChoice='STANDARD';
    }
    super.updateBoss(delta);
  }
  drawNetwork(){
    super.drawNetwork();if(!this.memory)return;
    this.scene.hud.setText(this.scene.hud.text.replace('DESTRUCTION / P5','ADAPTATION / P6')+`\n${this.lastChoice} | L export evidence`);
  }
  exportAudit(){
    const data={phase:'P6',clock:this.clock,memory:this.memory.snapshot(),events:this.audit,limits:'Local two-exit shelter observations; received-hit weapon threat; no input prediction. Old evidence half-life 60s.'};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='Morningstar-P6-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}
