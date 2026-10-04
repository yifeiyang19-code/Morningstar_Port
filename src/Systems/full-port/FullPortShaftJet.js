import { notifyBossAttack } from './RepairAttackGeometry.js';
import { REGIONS, FLOORS } from './regions/shared.js';

// v2 trial values (2026-10-02). Keep the existing 1.8s base warning and cooldown.
export const SHAFT_JET_TUNING = Object.freeze({
 warning:1800, minWarning:1000, recover:700, cooldown:30000, initialDelay:14000, rest:1200, width:180,
 count:3, minCount:2, maxCount:4, spacing:375, minLayers:1.5, maxLayers:4,
 riseMs:90, risePower:3, sustain:1200, fade:400,
 firstDamage:100, cap:300, burnDps:50, burnDuration:4000, burnInterval:250,
 slowAmount:.5, slowDuration:2000, learningSamples:8, responseSamples:6,
});
// Floors are never inspected or edited here: only the reached part of each column hits.
export function shaftJetHits(column, body) {
 return body.right>column.x-column.width/2 && body.left<column.x+column.width/2 &&
  body.bottom>(column.frontY??column.topY) && body.top<column.bottomY;
}
// One authoritative ballistic front for both collision and presentation. The
// accepted burst covers about 75% at 33ms, but never reaches the top at release.
export function shaftJetFront(column, elapsed, tuning=SHAFT_JET_TUNING) {
 const progress=Math.max(0,Math.min(1,elapsed/tuning.riseMs));
 return column.bottomY-(column.bottomY-column.topY)*(1-(1-progress)**tuning.risePower);
}
export default class FullPortShaftJet {
 constructor(owner) {
  this.owner=owner; this.e=owner.e; this.s=owner.scene; this.action=null; this.readyAt=SHAFT_JET_TUNING.initialDelay; this.serial=0;
  this.label=this.s.add.text(0,0,'',{fontSize:'38px',color:'#fff0b0',backgroundColor:'#10151f',padding:{x:12,y:8},stroke:'#10151f',strokeThickness:3,align:'center'}).setOrigin(.5,1).setDepth(452).setVisible(false);
  this.onBurn=data=>{if(data.source==='井道喷流')this.emit('burn',{castId:data.castId,state:data.state,durationMs:data.durationMs});};
  this.s.events.on?.('player-status-burn',this.onBurn);
  this.s.events.once('shutdown',()=>{this.cancel('shutdown');this.s.events.off?.('player-status-burn',this.onBurn);});
 }
 emit(name,data){this.s.events.emit?.(`shaft-jet-${name}`,data);}
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='west').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h+3;}
 validTarget(target){const [x,y,w,h]=REGIONS.find(r=>r.id==='west').bounds;return target===undefined||!!target&&Number.isFinite(target.x)&&Number.isFinite(target.y)&&target.x>=x&&target.x<x+w&&target.y>=y&&target.y<=y+h+3;}
 penetratingBusy(){const f=this.s.facilities,k=this.owner.skills;return k?.action?.kind==='piercing'||!!k?.beams?.length||!!f.beams?.length||f.turrets?.some(t=>t.model.owner==='boss'||t.model.state==='linking');}
 choose(){return !this.action&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!this.penetratingBusy();}
 profile(){
  const t=SHAFT_JET_TUNING,l=this.e.learning;l?.advance?.();
  const samples=l?.predict?.()?.effectiveSamples||0, memory=l?.memory;
  const response=Math.max(...['dash-left','dash-right','move-left','move-right'].map(k=>memory?.score?.(`action:${k}`)||0));
  const strength=Math.max(0,Math.min(1,Math.max(samples/t.learningSamples,response/t.responseSamples)));
  return {strength,count:strength?Math.round(t.minCount+(t.maxCount-t.minCount)*strength):t.count,warningMs:Math.round(t.warning-(t.warning-t.minWarning)*strength)};
 }
 makeColumns(id,count,target){
  const t=SHAFT_JET_TUNING,p=this.s.player.body,[left,,width]=REGIONS.find(r=>r.id==='west').bounds;
  const x=Math.max(left+t.width/2,Math.min(left+width-t.width/2,target?.x??p.center.x)),feet=target?.y??p.bottom;
  const levels=['T','5F','4F','3F','2F','1F','G','B1','B2'].map(k=>FLOORS[k]).filter(Number.isFinite).sort((a,b)=>a-b);
  const tower=['G','1F','2F','3F','4F','5F'].map(k=>FLOORS[k]).filter(Number.isFinite).sort((a,b)=>a-b);
  const gaps=tower.slice(1).map((y,i)=>y-tower[i]).sort((a,b)=>a-b),storey=gaps[Math.floor(gaps.length/2)];
  const below=levels.findIndex(y=>y>=feet-3),floor=below<0?levels.length-1:below;
  // The temporary nozzle and authoritative front share the next floor's top
  // line. Do not offset into its slab or change the locked x at atrium gaps.
  const bottomY=levels[Math.min(levels.length-1,floor+1)];
  const xs=[x];for(let n=1;xs.length<count&&n*t.spacing<width;n++)for(const dir of [-1,1]){
   const v=x+dir*n*t.spacing;if(xs.length<count&&v>=left+t.width/2&&v<=left+width-t.width/2)xs.push(v);
  }
  return xs.map((v,i)=>{
   const layers=i===0?t.maxLayers:t.minLayers+(i-1)*(t.maxLayers-t.minLayers)/Math.max(1,count-1);
   // Do not clamp the off-screen top to T: different heights must remain different.
   const topY=bottomY-layers*storey;
   return {id:`${id}-column-${i+1}`,x:v,width:t.width,bottomY,topY,frontY:bottomY,stage:'warning',riseMs:t.riseMs,risePower:t.risePower};
  });
 }
 start(options={}){
  const target=options?.target;if(!this.validTarget(target)||!this.choose())return false;const t=SHAFT_JET_TUNING,profile=this.profile(),id=`shaft-jet-${++this.serial}`;
  const a=this.action={kind:'shaftJet',id,at:this.e.clock,stage:'warning',hit:false,lifts:new Set(),...profile,columns:this.makeColumns(id,profile.count,target)};
  this.readyAt=this.e.clock+t.cooldown;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  const data={castId:id,columns:a.columns.map(({id,x,width,bottomY,topY})=>({id,x,width,bottomY,topY})),warningMs:a.warningMs};
  this.emit('warning',data);this.e.log('shaft-jet-warning',data);this.e.sound('destruction_charge_clean');
  this.e.say('井道喷流：多柱位置已锁定。左右避开；穿透楼板。Boss 原地暴露。');this.draw(a);return true;
 }
 draw(a){
  // Temporary text only; the VFX core supplies approved warning and steam art.
  const warning=a.stage==='warning';this.label.setVisible(warning||a.stage==='active').setPosition(a.columns[0].x,this.s.player.body.top-75);
  this.label.setText(warning?`井道喷流 ${(Math.max(0,a.warningMs-this.e.clock+a.at)/1000).toFixed(1)} 秒\n左右避开喷发柱 · 穿透楼板`:'井道喷流 · 喷发中\n横向离开 · 灼烧期间禁止恢复');
 }
 presentationState(){const a=this.action;return a?{castId:a.id,stage:a.stage,at:a.at,releasedAt:a.releasedAt,warningMs:a.warningMs,columns:a.columns.map(c=>({...c}))}:null;}
 update(){
  const a=this.action;if(!a)return false;const e=this.e,s=this.s,t=SHAFT_JET_TUNING,now=e.clock;
  if(!this.inRegion()||!e.canBossAttack()||this.penetratingBusy()){this.cancel('region/view/penetrating changed');return false;}
  s.boss.body.setVelocity(0,0);s.bossTraversal.fx.clear();s.bossTraversal.cue?.setText('井道喷流 · 实体暴露');
  if(a.stage==='warning'&&now-a.at>=a.warningMs){
   a.stage='active';a.releasedAt=now;
   for(const c of a.columns){c.stage='rise';c.topAt=now+t.riseMs;this.emit('erupt',{castId:a.id,columnId:c.id,riseSpeed:(c.bottomY-c.topY)*1000/t.riseMs});}
   e.log('shaft-jet-fired',{castId:a.id,columns:a.columns.length});e.sound('destruction_fire_clean');
  }
  if(a.stage==='active'){
   for(const c of a.columns){
    c.frontY=shaftJetFront(c,now-a.releasedAt);
    if(c.stage==='rise')this.emit('front',{castId:a.id,columnId:c.id,frontY:c.frontY});
    if(c.stage==='rise'&&now>=c.topAt){c.stage='sustain';this.emit('sustain',{castId:a.id,columnId:c.id,durationMs:t.sustain});}
    if(now>=c.topAt+t.sustain)c.stage=now<c.topAt+t.sustain+t.fade?'fade':'done';
    if(!['rise','sustain'].includes(c.stage))continue;
    if(c.bottomY>c.frontY&&s.clocks?.worldDelta!==0&&c.repairAt!==now){c.repairAt=now;notifyBossAttack(s,{source:'boss',castId:a.id,attackId:c.id,geometry:{type:'rect',rect:[c.x-c.width/2,c.frontY,c.width,c.bottomY-c.frontY]}});}
    for(const l of s.facilities.lifts||[]){
     const b={left:l.x,right:l.x+l.w,top:l.y-369*l.scale,bottom:l.y+22};
     if(!a.lifts.has(l)&&shaftJetHits(c,b)&&s.facilities.pushLiftByJet(l)!==false){
      a.lifts.add(l);const data={castId:a.id,liftId:l.id,targetStop:l.stops?.[l.target]??(l.rule==='crown'?'T':'5F')};this.emit('lift',data);e.log('shaft-jet-lift',data);
     }
    }
    const controller=s.playerController;
    if(s.playerLiftInvulnerable||controller?.directionalDash?.isDashing||controller?.blinkAbility?.isBlinking||!shaftJetHits(c,s.player.body))continue;
    if(!a.hit){
     a.hitPending=true;
     try {
      const amount=e.hurt('井道喷流',{amount:t.firstDamage,cap:t.cap,castId:a.id});
      if(amount>0){a.hit=true;this.emit('hit',{castId:a.id,columnId:c.id,x:s.player.body.center.x,y:s.player.body.center.y,amount});}
     }finally{a.hitPending=false;if(a.endPending)this.emit('end',a.endPending);}
     if(this.action!==a||e.result)return true;
    }
    if(a.hit){e.statuses.applyBurn({castId:a.id,source:'井道喷流',dps:t.burnDps,duration:t.burnDuration,interval:t.burnInterval,cap:t.cap});e.statuses.applySlow({key:a.id,amount:t.slowAmount,duration:t.slowDuration});}
   }
   if(a.columns.every(c=>c.stage==='done')){a.stage='recover';a.recoverAt=now;}
  }else if(a.stage==='recover'&&now-a.recoverAt>=t.recover){this.cancel('complete');return true;}
  this.draw(a);return true;
 }
 cancel(reason='interrupted'){
  const a=this.action;this.action=null;
  if(a){this.e.statuses?.releaseCast(a.id);if(!this.e.statuses)this.e.damage?.clearCast(a.id);const ended={castId:a.id,reason:reason==='complete'?'complete':'cancel'};if(a.hitPending)a.endPending=ended;else this.emit('end',ended);this.e.log('shaft-jet-ended',{castId:a.id,reason});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+SHAFT_JET_TUNING.rest);}
  this.label.setVisible(false);
 }
}
