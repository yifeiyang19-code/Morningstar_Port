import { grip } from '../vfx/AnchorGeometry.js';
import { REGIONS } from './FullPortLayout.js';
import { segmentRectFraction } from './FullPortArsenal.js';
import { repairBoxSweep, notifyBossAttack } from './RepairAttackGeometry.js';

export const ANCHOR_TUNING=Object.freeze({warning:1600,minWarning:1600,active:180,endpoint:420,recover:850,cooldown:29000,radius:1428,arc:Math.PI,speed:850,lift:420,gravity:900,maxCollidingFlights:12,parryable:false,knockback:520,knockbackMs:250,guardBreakVx:650,guardBreakVy:420,guardBreakLock:400,guardBreakParryLock:600});
const box=b=>[b.left,b.top,b.right-b.left,b.bottom-b.top];
const overlaps=(a,b)=>a[0]<b[0]+b[2]-.01&&a[0]+a[2]>b[0]+.01&&a[1]<b[1]+b[3]-.01&&a[1]+a[3]>b[1]+.01;
export function anchorArcHits(a,r){
 // Clip the rectangle against the locked diameter half-plane, then measure
 // the closest polygon edge to the circle centre (not just its corners).
 const angle=a.aimAngle??0,nx=a.direction*Math.cos(angle),ny=Math.sin(angle),eps=1e-8;
 const x=r[0]-a.x,y=r[1]-a.y,w=r[2],h=r[3];
 if(x<=0&&x+w>=0&&y<=0&&y+h>=0)return true;
 const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],polygon=[];
 for(let i=0;i<4;i++){
  const p=corners[i],q=corners[(i+1)%4],dp=p[0]*nx+p[1]*ny,dq=q[0]*nx+q[1]*ny;
  if(dp>=-eps)polygon.push(p);
  if((dp>=0)!==(dq>=0)){const t=dp/(dp-dq);polygon.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}
 }
 const radius2=ANCHOR_TUNING.radius**2;
 for(let i=0;i<polygon.length;i++){
  const p=polygon[i],q=polygon[(i+1)%polygon.length],dx=q[0]-p[0],dy=q[1]-p[1],length2=dx*dx+dy*dy;
  const t=length2?Math.max(0,Math.min(1,-(p[0]*dx+p[1]*dy)/length2)):0;
  if((p[0]+t*dx)**2+(p[1]+t*dy)**2<=radius2+eps)return true;
 }
 return false;
}
export function anchorSweepFraction(r,dx,dy,o){return segmentRectFraction(r[0]+r[2]/2,r[1]+r[3]/2,r[0]+r[2]/2+dx,r[1]+r[3]/2+dy,[o[0]-r[2]/2+.001,o[1]-r[3]/2+.001,o[2]+r[2]-.002,o[3]+r[3]-.002]);}
export default class FullPortAnchorSweep {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.flights=[];this.readyAt=16000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.label=this.s.add.text(0,0,'',{fontSize:'30px',color:'#ffe7ac',backgroundColor:'#17202a',padding:{x:9,y:6}}).setOrigin(.5,1).setDepth(452).setVisible(false);this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='dock').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h;}
 choose(){const b=this.s.boss.body,p=this.s.player.body;return !this.action&&!this.flights.length&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y)<ANCHOR_TUNING.radius+240;}
 emit(name,data){this.e.log(name,data);this.s.events.emit?.(name,data);}
 start(){
  if(!this.choose())return false;
  const b=this.s.boss.body,p=this.s.player.body,facing=p.center.x>=b.center.x?1:-1;
  const aimAngle=Math.max(-Math.PI/2,Math.min(Math.PI/2,Math.atan2(p.center.y-b.center.y,Math.abs(p.center.x-b.center.x))));
  // Current full-port body bottom is the foot registration; sprite origin is not the new package pivot.
  const origin=grip(b.center.x,b.bottom,facing,aimAngle),strength=Math.min(1,Math.max(0,(this.e.learning?.predict?.()?.effectiveSamples??0)/8));
  this.action={id:`anchor-${++this.serial}`,kind:'anchorSweep',...origin,direction:facing,aimAngle,warningMs:ANCHOR_TUNING.warning-(ANCHOR_TUNING.warning-ANCHOR_TUNING.minWarning)*strength,at:this.e.clock,stage:'warning',directHit:false};
  // Endpoints describe the outer contact envelope, not the anchor eye (chain length 1200).
  const a=this.action;a.endX=a.x+facing*Math.cos(aimAngle)*ANCHOR_TUNING.radius;a.endY=a.y+Math.sin(aimAngle)*ANCHOR_TUNING.radius;
  this.readyAt=this.e.clock+ANCHOR_TUNING.cooldown;b.setVelocity(0,0);this.s.boss.play('boss_attack_anim',true);
  this.e.log('anchor-warning',{...a,warningMs:a.warningMs});
  this.emit('anchor-windup',{castId:a.id,x:a.x,y:a.y,facing,aimAngle,radius:ANCHOR_TUNING.radius,warningMs:a.warningMs});
  this.e.say('锚链横扫：离开锁定半圆；预警随瞄准方向旋转，墙体不挡。');this.e.sound('destruction_charge_clean');this.draw();return true;
 }
 launchable(b,a){return !!(b.loose&&!b.fixed&&b.hp>0&&!b.anchorFlying&&!b.magneticLocked&&anchorArcHits(a,b.values));}
 launch(b,a){
  if(!this.launchable(b,a))return false;
  const dx=b.x+b.w/2-a.x,direction=dx>=0?1:-1;
  // Outward horizontal impulse plus the brief's fixed upward throw; gravity/swept landing stay unchanged.
  const vx=direction*ANCHOR_TUNING.speed,vy=-ANCHOR_TUNING.lift;
  const visualOnly=this.flights.filter(f=>!f.visualOnly).length>=ANCHOR_TUNING.maxCollidingFlights;
  b.anchorFlying=true;b.obj.body.enable=false;this.flights.push({b,id:a.id,vx,vy,hit:false,direction,harmless:visualOnly,visualOnly});
  this.e.log('anchor-crate-launched',{castId:a.id,crate:b.id,direction});
  this.emit('anchor-cargo-launch',{castId:a.id,x:b.x+b.w/2,y:b.y+b.h/2,vx,vy});return true;
 }
 draw(){const a=this.action;this.fx.clear();if(!a||a.stage!=='warning'){this.label.setVisible(false);return;}
  this.label.setVisible(true).setPosition(a.x,a.y-260).setText(`锚链横扫 ${Math.max(0,(a.warningMs-this.e.clock+a.at)/1000).toFixed(1)} 秒\n半径 ${ANCHOR_TUNING.radius} · 离开锁定半圆`);
 }
 update(){const a=this.action;if(!a)return false;if(!this.inRegion()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.bossTraversal.cue?.setText('锚链横扫 · 实体暴露');const t=ANCHOR_TUNING,elapsed=this.e.clock-a.at;
  if(a.stage==='warning'&&elapsed>=a.warningMs){a.stage='active';a.firedAt=this.e.clock;this.e.log('anchor-fired',{castId:a.id});this.e.sound('destruction_fire_clean');
   this.emit('anchor-release',{castId:a.id,aimAngle:a.aimAngle,endX:a.endX,endY:a.endY});
   a.cargoPending=this.s.crateSprites.filter(b=>this.launchable(b,a));
  }
  if(a.stage==='active'){
   if(this.e.clock-a.firedAt<t.active&&this.s.clocks?.worldDelta!==0&&a.repairAt!==this.e.clock){a.repairAt=this.e.clock;notifyBossAttack(this.s,{source:'boss',castId:a.id,attackId:'anchor-direct',geometry:{type:'circle',x:a.x,y:a.y,radius:t.radius,halfPlane:{x:a.x,y:a.y,nx:a.direction*Math.cos(a.aimAngle),ny:Math.sin(a.aimAngle)}}});}
   if(this.e.clock-a.firedAt<t.active&&!a.directHit&&anchorArcHits(a,box(this.s.player.body))&&!this.s.playerController.blinkAbility.isBlinking){a.directHit=true;this.hitPlayer(a);if(this.action!==a)return true;}
   if(a.cargoPending){for(const b of a.cargoPending)this.launch(b,a);a.cargoPending=null;}
   if(this.e.clock-a.firedAt>=t.active){a.stage='endpoint';a.endpointAt=this.e.clock;
    const grounded=this.s.arena.allRects.some(r=>a.endX>=r[0]&&a.endX<=r[0]+r[2]&&a.endY>=r[1]-8&&a.endY<=r[1]+r[3]);
    this.emit('anchor-endpoint',{castId:a.id,x:a.endX,y:a.endY,grounded});
   }
  }
  if(a.stage==='endpoint'&&this.e.clock-a.endpointAt>=t.endpoint){a.stage='recover';a.recoverAt=this.e.clock;}
  if(a.stage==='recover'&&this.e.clock-a.recoverAt>=t.recover)this.cancel('complete');this.draw();return true;
 }
 hitPlayer(a){
  const e=this.e,s=this.s,t=ANCHOR_TUNING,p=s.player.body;
  const guarding=e.clock>=e.parryStart+50&&e.clock<=e.parryUntil;
  const dealt=e.hurt('锚链横扫',{amount:200,cap:400,castId:a.id});
  if(!dealt)return; // Existing damage/lift immunity and cast budget remain authoritative.
  this.emit('anchor-hit',{castId:a.id,x:p.center.x,y:p.center.y,amount:dealt});
  if(guarding){
   e.parryStart=-Infinity;e.parryUntil=0;e.parryPending=false;e.successAt=-Infinity;
   e.parryReady=Math.max(e.parryReady||0,e.clock+t.guardBreakParryLock);
   e.guardBreakUntil=e.clock+t.guardBreakLock;e.hurtUntil=e.guardBreakUntil;
   e.learning?.failedParry?.('anchorSweep',{castId:a.id,reason:'guard-break'});
   const data={castId:a.id,x:p.center.x,y:p.center.y,direction:a.direction,amount:dealt,vx:a.direction*t.guardBreakVx,vy:-t.guardBreakVy,lockMs:t.guardBreakLock,parryLockMs:t.guardBreakParryLock};
   e.log('anchor-guard-break',data);s.events.emit?.('anchor-guard-break',data);
   if(!e.result){s.playerController.directionalDash?.interrupt();s.facilities?.pauseDial?.();s.facilities?.playerTurret?.stop('guard-break');p.setVelocityX(data.vx);p.setVelocityY(data.vy);this.recoil={direction:a.direction,speed:t.guardBreakVx,until:e.guardBreakUntil};e.say('强制破防 · 锚链不可格挡');}
  }else if(!e.result){this.recoil={direction:a.direction,speed:t.knockback,until:e.clock+t.knockbackMs};p.setVelocityX(a.direction*t.knockback);}
 }
 move(f,x,y){const b=f.b;b.x=x;b.y=y;b.values[0]=x;b.values[1]=y;b.sprite.x=x;b.sprite.y=y;b.obj.setPosition(x+b.w/2,y+b.h/2);b.obj.body.updateFromGameObject();}
 settle(f){const b=f.b;if(b.hp>0&&overlaps(b.values,box(this.s.player.body)))return false;b.anchorFlying=false;b.vy=0;b.fallHit=false;if(b.hp>0){b.obj.body.enable=true;if(!this.s.arena.solidRects.includes(b.values))this.s.arena.solidRects.push(b.values);this.s.arena.sync();}else{this.s.arena.solidRects=this.s.arena.solidRects.filter(r=>r!==b.values);this.s.arena.sync();}this.flights=this.flights.filter(o=>o!==f);this.e.log('anchor-crate-landed',{castId:f.id,crate:b.id,x:b.x,y:b.y});this.clearBudget(f.id);return true;}
 separatePlayer(f,dx,dy){const p=this.s.player.body,r=box(p),b=f.b,next=[b.x+dx,b.y+dy,b.w,b.h];if(!overlaps(next,r))return true;
  // Separate at contact, only along a clear, supported horizontal route.
  const shifts=[next[0]-p.right-.1,next[0]+next[2]-p.left+.1].sort((a,b)=>Math.abs(a)-Math.abs(b));
  for(const shift of shifts){const sweep=[Math.min(p.left,p.left+shift),p.top+.1,r[2]+Math.abs(shift),r[3]-.2];if(this.s.arena.allRects.some(o=>o!==b.values&&overlaps(sweep,o)))continue;
   if(!this.s.arena.allRects.some(o=>o!==b.values&&Math.abs(o[1]-p.bottom)<5&&o[0]<=p.left+shift&&o[0]+o[2]>=p.right+shift))continue;
   this.s.player.x+=shift;p.updateFromGameObject();if(p.prev)p.prev.x+=shift;if(p.prevFrame)p.prevFrame.x+=shift;return true;
  }return false;
 }
 hasDangerousFlights(){return this.flights.some(f=>!f.harmless);}
 clearBudget(id){if(this.action?.id!==id&&!this.flights.some(f=>f.id===id))this.e.damage?.clearCast(id);}
 tick(delta=16.667){const airborne=new Set(this.flights.map(f=>f.b.values));if(this.recoil&&this.e.clock<this.recoil.until&&!this.s.inspection&&!this.s.playerLiftInvulnerable&&!this.e.result)this.s.player.body.setVelocityX(this.recoil.direction*(this.recoil.speed??380));else this.recoil=null;for(const f of [...this.flights]){const b=f.b;if(b.hp<=0){this.settle(f);continue;}let remaining=Math.min(100,Math.max(0,delta))/1000;
   while(remaining>0&&this.flights.includes(f)){const dt=Math.min(remaining,1/120);remaining-=dt;f.vy+=ANCHOR_TUNING.gravity*dt;let dx=f.vx*dt,dy=f.vy*dt,first=1,obstacle=null;
    for(const r of this.s.arena.allRects){if(r===b.values||airborne.has(r))continue;const hit=anchorSweepFraction(b.values,dx,dy,r);if(hit!==null&&hit<first){first=hit;obstacle=r;}}
    const ph=f.visualOnly?null:anchorSweepFraction(b.values,dx,dy,box(this.s.player.body));if(!f.hit&&!f.harmless&&ph!==null&&ph<first&&!this.s.playerController.blinkAbility.isBlinking){f.hit=true;const dealt=this.e.hurt('锚链飞行货物',{amount:200,cap:400,castId:f.id});if(dealt>0){this.recoil={direction:f.direction,speed:ANCHOR_TUNING.knockback,until:this.e.clock+ANCHOR_TUNING.knockbackMs};this.s.player.body.setVelocityX(f.direction*ANCHOR_TUNING.knockback);this.s.player.body.setVelocityY(-220);}if(!this.flights.includes(f))break;}
    if(ph!==null&&ph<first&&!this.separatePlayer(f,dx*first,dy*first)){first=Math.max(0,ph-.001);f.blocked=true;f.harmless=true;f.vx=0;if(dy>0)f.vy=0;obstacle=null;}
    if(!f.harmless&&!f.visualOnly)notifyBossAttack(this.s,{source:'boss',castId:f.id,attackId:`anchor-cargo-${b.id}`,geometry:repairBoxSweep(b.values,dx*Math.max(0,first-.0001),dy*Math.max(0,first-.0001))});
    this.move(f,b.x+dx*Math.max(0,first-.0001),b.y+dy*Math.max(0,first-.0001));
    if(obstacle){if(dy>0&&b.y+b.h<=obstacle[1]+.1){this.move(f,b.x,obstacle[1]-b.h);this.settle(f);}else{f.vx=0;if(dy<0)f.vy=0;}}
    if(b.y>8192){b.hp=0;b.obj.destroy();this.settle(f);}
   }
  }
 }
 cancel(reason='interrupted'){const a=this.action;this.action=null;if(a){this.e.log('anchor-ended',{castId:a.id,reason});this.emit('anchor-end',{castId:a.id,reason:reason==='complete'?'complete':'cancel'});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);this.clearBudget(a.id);}this.fx.clear();this.label.setVisible(false);
  if(reason==='shutdown'){for(const f of this.flights)f.b.anchorFlying=false;this.flights=[];this.recoil=null;return;}
  if(['inspection','end','encounter ended'].includes(reason)){this.recoil=null;for(const f of this.flights){f.harmless=true;f.vx=0;f.vy=Math.max(0,f.vy);} // Finish a collision-checked vertical fall; never restore destroyed terrain.
   for(let i=0;i<180&&this.flights.some(f=>!f.blocked);i++)this.tick(50);
  }
 }
}
