import {clippedCraneFall} from './CargoCraneMotion.js';
import captureFullPort from './FullPortCapture.js';
// Opt-in local fixtures. Targets are placed once; collisions, health, projectiles,
// hurt windows and 15-second E operation always use the production systems.
export default class CargoCraneCombatReview {
 constructor(review){
  this.r=review;this.s=review.s;
  if(new URLSearchParams(location.search).get('craneCombatReview')!=='1')return;
  this.id=new URLSearchParams(location.search).get('craneId')==='C2'?'C2':'C1';
  const box=review.box;
  for(const [kind,title] of [['attack','C1 局部组合：导弹受击'],['exposed','C1 局部组合：落箱命中双目标'],['shielded','C1 局部组合：地形保护双目标']]){
   const b=document.createElement('button');b.textContent=title.replace('C1',this.id);b.onclick=()=>this.start(kind);box.append(b);
  }
  this.out=document.createElement('output');this.out.setAttribute('aria-label',this.id+' 战斗组合');this.out.style.cssText='display:block;white-space:pre-wrap';box.append(this.out);
  const save=document.createElement('button');save.textContent=`导出 ${this.id} 战斗组合记录`;save.onclick=()=>review.download(this.id+'-combat-'+(this.kind||'none')+'.json',JSON.stringify(this.report()),'application/json');box.append(save);
  const shot=document.createElement('button');shot.textContent=`导出 ${this.id} 战斗组合实机`;shot.onclick=()=>captureFullPort(this.s,{bounds:this.id==='C2'?[9100,3100,4000,2250]:[6400,1900,4000,2250],zoom:.48,filename:this.id+'-combat-live.png'});box.append(shot);
  this.tick=()=>this.update();this.s.events.on('postupdate',this.tick);this.s.events.once('shutdown',()=>this.s.events.off('postupdate',this.tick));
 }
 start(kind){
  const s=this.s,e=s.encounter,c=s.facilities.cranes.find(c=>c.id===this.id);
  if(c.phase!=='suspended'||c.progress>0){this.out.textContent='请按 R 重开，再建立本次局部起点。';return;}
  this.r.stop();s.clearHeldKeys();e.pressure.cancel('local C1 review setup');
  this.kind=kind;this.samples=[];this.result=null;this.active=true;this.fired=false;this.targetsPlaced=false;this.initialLog=e.audit.length;
  this.initial={playerHp:e.hp,bossHp:e.bossHp,crates:s.crateSprites.length};
  s.inspection=false;e.nextAttack=1e12;e.stunUntil=1e12;
  s.place(s.player,...c.motion.point(40+c.loadW/2,c.standY));s.player.body.allowGravity=true;
  s.place(s.boss,s.player.body.center.x-650,s.player.body.bottom);s.boss.body.allowGravity=false;
  this.out.textContent='局部起点已建立。请按住 E；没有自动输入，不计作路线通行。';
 }
 update(){
  if(!this.active)return;
  const s=this.s,e=s.encounter,c=s.facilities.cranes.find(c=>c.id===this.id),m=c.motion;
  if(s.exporting||s.overviewOpen)return;
  e.nextAttack=1e12;
  if(this.kind==='attack'){
   if(!this.fired&&c.progress>=.7){e.stunUntil=0;this.fired=e.pressure.arsenal.start('missiles');}
   if(this.fired&&!e.pressure.arsenal.action)e.stunUntil=1e12;
  }else if(c.phase==='falling'&&!this.targetsPlaced){
   const floor=clippedCraneFall({...c,vy:100000},1,s.arena.allRects).floor;
   if(!Number.isFinite(floor)){this.finish(false,'没有可用的实际落箱承载面');return;}
   this.targetFloor=floor;
   const used=[],targets=[];
   for(const actor of [s.player,s.boss]){
    const w=actor.body.width,h=actor.body.height,top=this.kind==='exposed'?floor-h:floor+8;
    let target=null;
    for(let x=c.fallX+8;x+w<c.fallX+c.loadW-8;x+=8){
     const body=[x,top,w,h];
     if(!s.arena.allRects.some(r=>this.overlap(body,r))&&!used.some(r=>this.overlap(body,[r[0]-20,r[1],r[2]+40,r[3]]))){target=body;break;}
    }
    if(!target){this.finish(false,'实际落点附近没有容纳目标的空位');return;}
    used.push(target);targets.push([actor,target]);
   }
   this.fixtureBodiesClear=true;
   for(const [actor,r] of targets){s.place(actor,r[0]+r[2]/2,r[1]+r[3]);actor.body.allowGravity=false;}
   this.targetsPlaced=true;this.targetBodies={player:this.bounds(s.player.body),boss:this.bounds(s.boss.body)};
   this.releaseAt=e.clock;
  }
  const q=m.snapshot();q.hurtActive=e.clock<e.hurtUntil;q.operating=m.operating();this.samples.push(q);
  const hits=e.audit.slice(this.initialLog).filter(r=>r.kind==='player-hit');
  this.out.dataset.state=JSON.stringify(this.report(false));
  this.out.textContent=`${this.kind} · E ${c.progress.toFixed(2)}/15 秒 · 生命 ${Math.round(e.hp)} · Boss ${e.bossHp} · 受击 ${hits.length} · ${q.hurtActive?'受伤暂停':q.operating?'操作中':'未操作'}`;
  if(this.kind==='attack'&&this.fired&&!e.pressure.arsenal.action&&hits.length&&e.clock>e.hurtUntil+600){
   const pauses=this.samples.filter((v,i)=>i&&v.hurtActive&&this.samples[i-1].hurtActive&&v.encounterTime<this.samples[i-1].hurtUntil&&v.standing&&v.holdingE);
   const lastHit=hits.at(-1).at,resumed=this.samples.some(v=>v.encounterTime>lastHit+220&&v.operating);
   const ok=pauses.length>0&&pauses.every(v=>!v.operating&&Math.abs(v.progress-this.samples[this.samples.indexOf(v)-1].progress)<1e-8)&&resumed;
   this.finish(ok,{hits:hits.length,pausedFrames:pauses.length,resumed});
  }else if(this.kind!=='attack'&&c.phase==='landed'&&e.clock>this.releaseAt+1800){
   const local=e.audit.slice(this.initialLog),ph=local.filter(r=>r.kind===`cargo-${this.id.toLowerCase()}-hit`&&r.target==='player'),bh=local.filter(r=>r.kind===`cargo-${this.id.toLowerCase()}-hit`&&r.target==='boss');
   const shield=this.kind==='shielded',ok=shield?ph.length===0&&bh.length===0&&e.bossHp===this.initial.bossHp:ph.length===1&&ph[0].amount===300&&bh.length===1&&e.bossHp===this.initial.bossHp-12;
   this.finish(ok,{playerHits:ph.length,bossHits:bh.length,floor:this.targetFloor,landedBottom:c.y+c.loadH});
  }
 }
 overlap(a,b){return a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];}
 bounds(b){return [b.x,b.y,b.width,b.height];}
 finish(pass,checks){this.result={pass,checks};this.active=false;this.s.clearHeldKeys();this.s.encounter.pressure.cancel('C1 local review complete');this.s.encounter.stunUntil=1e12;this.s.inspection=true;this.out.dataset.state=JSON.stringify(this.report(false));this.out.textContent=`${this.id} ${this.kind} ${pass?'局部检查通过':'局部检查未通过'} · ${JSON.stringify(checks)}。不计作全图通行。`;}
 report(samples=true){return {craneId:this.id,kind:this.kind,otherCranes:this.s.facilities.cranes.filter(c=>c.id!==this.id).map(c=>({id:c.id,phase:c.phase,progress:c.progress})),source:'FullPortScene production physics and damage; explicit local fixture targets; E operated through real input',initial:this.initial,result:this.result,fixtureBodiesClear:!!this.fixtureBodiesClear,targetFloor:this.targetFloor,targetBodies:this.targetBodies,final:this.s.facilities.cranes.find(c=>c.id===this.id).motion.snapshot(),events:this.s.encounter.audit.slice(this.initialLog??0),...(samples?{samples:this.samples}:{} )};}
}
