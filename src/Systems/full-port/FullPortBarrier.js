import PlayerAbilityConfig from '../../PlayerAbilities/PlayerAbilityConfig.js';
import {jumpProfile,jumpRiseAt} from '../../PlayerAbilities/JumpProfile.js';

export const BARRIER_TUNING=Object.freeze({warning:1400,duration:6000,cooldown:28000,width:64,height:96});
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];

// Conservative proof: both sides share continuous ground and a clear, ordinary
// single-jump trajectory. Unknown topology is refused, never guessed navigable.
export function barrierPlacement(scene,candidate,ignore=null){
 if(!candidate||!Number.isFinite(candidate.x)||!Number.isFinite(candidate.y))return null;
 const cfg=scene.playerController?.config||PlayerAbilityConfig,p=scene.player.body;
 const movement=scene.playerController?.movement,gravity=scene.physics.world.gravity.y+(movement?.baseBodyGravity?.()??p.gravity?.y??0),speed=cfg.runSpeed;
 const profile=movement?.profile?.(cfg.jumpPower)??jumpProfile(cfg.jumpPower,gravity);
 if(!profile||speed<=0)return null;
 const t=profile.duration,half=speed*t/2,w=p.width,h=p.height,x=candidate.x;
 const floor=scene.arena.allRects.find(r=>r!==ignore&&Math.abs(r[1]-candidate.y)<100&&r[0]<=x-half-w&&r[0]+r[2]>=x+half+w);
 if(!floor)return null;
 const y=floor[1],rect=[x-BARRIER_TUNING.width/2,y-BARRIER_TUNING.height,BARRIER_TUNING.width,BARRIER_TUNING.height];
 const envelope=[x-half-w,y-profile.height-h-8,2*(half+w),profile.height+h+16];
 const layout=scene.layout;
 if((layout.stairs||[]).some(r=>overlap(envelope,[Math.min(r.x1,r.x2)-40,Math.min(r.y1,r.y2)-40,Math.abs(r.x2-r.x1)+80,Math.abs(r.y2-r.y1)+80])))return null;
 if((layout.lifts||[]).some(r=>x+half+w>r.x-80&&x-half-w<r.x+r.w+80))return null;
 for(const gate of [layout.gate,layout.chuteGate])if(gate&&overlap(envelope,[gate.x,gate.y-80,gate.w,gate.h+160]))return null;
 const obstacles=scene.arena.allRects.filter(r=>r!==floor&&r!==ignore);
 if(obstacles.some(r=>overlap(rect,r)))return null;
 // Swept sample bounds include 1/120 s motion and extra clearance so no thin
 // ceiling/wall can hide between samples. Faster ascent makes the arc
 // asymmetric, so prove both approaches independently.
 for(let i=0;i<=180;i++){
  const time=t*i/180,feet=y-jumpRiseAt(profile,time);
  for(const direction of [-1,1]){
   const body=[x-direction*half+direction*speed*time-w/2-4,feet-h-4,w+8,h+8];
   if(obstacles.some(r=>overlap(body,r)))return null;
   if(time>0&&time<t&&overlap(body,rect))return null;
  }
 }
 return {x,y,rect,floor,left:x-half,right:x+half,key:candidate.key,score:candidate.score};
}

export default class FullPortBarrier {
 constructor(pressure){this.owner=pressure;this.e=pressure.e;this.s=pressure.scene;this.action=null;this.barrier=null;this.ready=16000;this.serial=0;this.pending=null;this.s.events.once('shutdown',()=>this.cancel('shutdown'));}
 choose(){
  this.pending=null;if(this.action||this.barrier||this.owner.airspace?.occupied()||this.owner.overpressure?.occupied()||this.e.clock<this.ready||!this.e.canBossAttack())return false;
  const p=this.s.player.body;
  for(const candidate of this.e.learning?.routeCandidates()||[]){
   if(!(candidate.score>=2.5)||Math.abs(candidate.y-p.bottom)>200)continue;
   if(Math.abs(candidate.x-p.center.x)<180||Math.abs(candidate.x-p.center.x)>1500)continue;
   const placement=barrierPlacement(this.s,candidate);if(placement){this.pending=placement;return true;}
  }return false;
 }
 start(candidate=this.pending){
  if(this.action||this.barrier||this.owner.airspace?.occupied()||this.owner.overpressure?.occupied()||this.e.clock<this.ready||!this.e.canBossAttack())return false;
  const placement=barrierPlacement(this.s,candidate);if(!placement)return false;
  const id=`barrier-${++this.serial}`,sprites=[];
  // Hazard telegraphs remain readable above the Underport darkness overlay (400).
  for(let i=0;i<2;i++)sprites.push(this.s.add.sprite(placement.x,placement.y-28-i*48,'pathbreaker_energy',0).setScale(.8).setDepth(450).setTint(0xbbeeff).setAlpha(.15).play('pathbreaker_arc_loop'));
  this.action={...placement,id,at:this.e.clock,stage:'forming',sprites};this.pending=null;this.ready=this.e.clock+BARRIER_TUNING.cooldown;
  this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.e.say('预判封锁：常走路线正在成形；现在可穿过，成形后可跳过。');this.e.sound('tree_barrier_raise_clean');
  this.e.log('barrier-warning',{castId:id,x:placement.x,y:placement.y,key:placement.key});return true;
 }
 update(){
  const a=this.action;if(!a)return false;
  if(!this.e.canBossAttack()){this.cancel('outside-view');return false;}
  this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();
  a.sprites.forEach(s=>s.setAlpha(.15+.55*Math.min(1,(this.e.clock-a.at)/BARRIER_TUNING.warning)));
  if(this.e.clock-a.at<BARRIER_TUNING.warning)return true;
  const proof=barrierPlacement(this.s,a);if(!proof||Math.abs(proof.y-a.y)>1){this.cancel('escape-changed');return false;}
  const p=this.s.player.body,pr=[p.x,p.y,p.width,p.height];
  if(overlap(pr,a.rect)){
   // Only a short, supported lateral displacement. Airborne overlaps abort.
   if(Math.abs(p.bottom-a.y)>8){this.cancel('unsafe-overlap');return false;}
   const candidates=[a.rect[0]-p.width/2-4,a.rect[0]+a.rect[2]+p.width/2+4].sort((l,r)=>Math.abs(l-p.center.x)-Math.abs(r-p.center.x));
   const destination=candidates.find(x=>{const b=[x-p.width/2,p.bottom-p.height,p.width,p.height];return x-p.width/2>=proof.floor[0]&&x+p.width/2<=proof.floor[0]+proof.floor[2]&&!this.s.arena.allRects.some(r=>r!==proof.floor&&overlap(b,r));});
   if(destination===undefined){this.cancel('unsafe-overlap');return false;}
   this.s.place(this.s.player,destination,p.bottom);this.e.log('barrier-push',{castId:a.id,x:destination});
  }
  const obj=this.s.arena.createStaticRect(a.id,...a.rect,this.s.solidBodies,{kind:'solid'});
  this.s.arena.solidRects.push(a.rect);this.s.arena.sync();a.sprites.forEach(s=>s.setAlpha(.85));
  this.barrier={...a,obj,until:this.e.clock+BARRIER_TUNING.duration};this.action=null;
  this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);this.e.log('barrier-formed',{castId:a.id,x:a.x,y:a.y,until:this.barrier.until});return true;
 }
 tick(){
  if(this.s.inspection||this.e.result){this.cancel('inactive');return;}
  const b=this.barrier;if(!b)return;
  if(this.e.clock>=b.until){this.remove('expired');return;}
  const proof=barrierPlacement(this.s,b,b.rect);
  if(!proof||Math.abs(proof.y-b.y)>1)this.remove('escape-changed');
 }
 remove(reason){const b=this.barrier;if(!b)return;b.obj.destroy();this.s.arena.solidRects=this.s.arena.solidRects.filter(r=>r!==b.rect);this.s.arena.sync();b.sprites.forEach(s=>s.destroy());this.barrier=null;this.e.log('barrier-ended',{castId:b.id,reason});}
 cancel(reason='interrupted'){
  if(this.action){this.action.sprites.forEach(s=>s.destroy());this.e.log('barrier-cancelled',{castId:this.action.id,reason});this.action=null;}
  // Formed geometry persists through normal stagger; only lifecycle cleanup
  // removes it early (geometry safety is independently rechecked every tick).
  if(['shutdown','inactive','inspection','result','restart','encounter ended'].includes(reason))this.remove(reason);
 }
}
