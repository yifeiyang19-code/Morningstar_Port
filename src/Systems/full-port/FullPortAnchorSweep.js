import { REGIONS } from './FullPortLayout.js';
import { segmentRectFraction } from './FullPortArsenal.js';
import { supported, magneticTravel } from './FullPortMagnetic.js';

export const ANCHOR_TUNING=Object.freeze({warning:1600,active:350,recover:850,cooldown:29000,radius:760,halfAngle:1.15,speed:300,lift:270,gravity:900,travel:180,parryable:false,knockback:520,knockbackMs:250,guardBreakVx:650,guardBreakVy:420,guardBreakLock:400,guardBreakParryLock:600});
const box=b=>[b.left,b.top,b.right-b.left,b.bottom-b.top];
const overlaps=(a,b)=>a[0]<b[0]+b[2]-.01&&a[0]+a[2]>b[0]+.01&&a[1]<b[1]+b[3]-.01&&a[1]+a[3]>b[1]+.01;
export function anchorArcHits(a,r){const x=Math.max(r[0],Math.min(a.x,r[0]+r[2])),y=Math.max(r[1],Math.min(a.y,r[1]+r[3]));const dx=(x-a.x)*a.direction,dy=y-a.y;return Math.hypot(dx,dy)<=ANCHOR_TUNING.radius&&Math.abs(Math.atan2(dy,dx))<=ANCHOR_TUNING.halfAngle;}
export function anchorSweepFraction(r,dx,dy,o){return segmentRectFraction(r[0]+r[2]/2,r[1]+r[3]/2,r[0]+r[2]/2+dx,r[1]+r[3]/2+dy,[o[0]-r[2]/2+.001,o[1]-r[3]/2+.001,o[2]+r[2]-.002,o[3]+r[3]-.002]);}
export default class FullPortAnchorSweep {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.flights=[];this.readyAt=16000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.label=this.s.add.text(0,0,'',{fontSize:'30px',color:'#ffe7ac',backgroundColor:'#17202a',padding:{x:9,y:6}}).setOrigin(.5,1).setDepth(452).setVisible(false);this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='dock').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h;}
 choose(){const b=this.s.boss.body,p=this.s.player.body;return !this.action&&!this.flights.length&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y)<ANCHOR_TUNING.radius+240;}
 start(){if(!this.choose())return false;const b=this.s.boss.body;this.action={id:`anchor-${++this.serial}`,kind:'anchorSweep',x:b.center.x,y:b.center.y,direction:this.s.player.body.center.x>=b.center.x?1:-1,at:this.e.clock,stage:'warning',directHit:false};this.readyAt=this.e.clock+ANCHOR_TUNING.cooldown;b.setVelocity(0,0);this.s.boss.play('boss_attack_anim',true);this.e.log('anchor-warning',{...this.action,warningMs:ANCHOR_TUNING.warning});this.e.say('锚链横扫：离开黄色扇区；货箱将向外飞出。Boss 原地暴露。');this.e.sound('destruction_charge_clean');this.draw();return true;}
 visible(a,r,ignore){const x=Math.max(r[0]+.1,Math.min(a.x,r[0]+r[2]-.1)),y=Math.max(r[1]+.1,Math.min(a.y,r[1]+r[3]-.1));return !this.s.arena.allRects.some(o=>o!==ignore&&segmentRectFraction(a.x,a.y,x,y,o)!==null);}
 launchable(b,a){if(!b.loose||b.fixed||b.hp<=0||b.anchorFlying||b.magneticLocked||!anchorArcHits(a,b.values)||!this.visible(a,b.values,b.values))return false;
  if(this.s.crateSprites.some(o=>o!==b&&o.hp>0&&Math.abs(o.y+o.h-b.y)<4&&o.x<b.x+b.w&&o.x+o.w>b.x))return false;
  const p=this.s.player.body;if(Math.abs(p.bottom-b.y)<5&&p.right>b.x&&p.left<b.x+b.w)return false;
  const direction=b.x+b.w/2>=a.x?1:-1;return supported(this.s,[b])&&Math.abs(magneticTravel(this.s,[b],direction*ANCHOR_TUNING.travel))>=ANCHOR_TUNING.travel-.1;
 }
 launch(b,a){if(!this.launchable(b,a))return false;const direction=b.x+b.w/2>=a.x?1:-1;b.anchorFlying=true;b.obj.body.enable=false;this.flights.push({b,id:a.id,vx:direction*ANCHOR_TUNING.speed,vy:-ANCHOR_TUNING.lift,hit:false,direction,harmless:false});this.e.log('anchor-crate-launched',{castId:a.id,crate:b.id,direction});return true;}
 draw(){const a=this.action;this.fx.clear();if(!a||a.stage!=='warning'){this.label.setVisible(false);return;}const t=ANCHOR_TUNING,base=a.direction>0?0:Math.PI;
  this.fx.fillStyle(0xffcc66,.15).lineStyle(4,0xffd16b,.9).beginPath().moveTo(a.x,a.y).arc(a.x,a.y,t.radius,base-t.halfAngle,base+t.halfAngle).closePath().fillPath().strokePath();this.label.setVisible(true).setPosition(a.x+a.direction*260,a.y-t.radius*.65).setText(`锚链横扫 ${Math.max(0,(t.warning-this.e.clock+a.at)/1000).toFixed(1)} 秒\n离开扇区 · 货箱向外飞`);
 }
 update(){const a=this.action;if(!a)return false;if(!this.inRegion()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.bossTraversal.cue?.setText('锚链横扫 · 实体暴露');const t=ANCHOR_TUNING,elapsed=this.e.clock-a.at;
  if(a.stage==='warning'&&elapsed>=t.warning){a.stage='active';a.firedAt=this.e.clock;a.slash=this.s.add.sprite(a.x+a.direction*t.radius*.45,a.y,'rework_arsenal','slash').setDepth(451).setFlipX(a.direction<0);a.slash.setScale(t.radius/(a.slash.width||256));this.e.log('anchor-fired',{castId:a.id});this.e.sound('destruction_fire_clean');
   // Evaluate cover before removing flying boxes from the arena.
   const direct=anchorArcHits(a,box(this.s.player.body))&&this.visible(a,box(this.s.player.body));
   const crates=this.s.crateSprites.filter(b=>this.launchable(b,a)).slice(0,1);if(direct&&!this.s.playerController.blinkAbility.isBlinking){a.directHit=true;this.hitPlayer(a);if(this.action!==a)return true;}for(const b of crates)this.launch(b,a);
  }
  if(a.stage==='active'){a.slash?.setRotation(a.direction*((this.e.clock-a.firedAt)/t.active-.5));if(this.e.clock-a.firedAt>=t.active){a.stage='recover';a.slash?.destroy();a.slash=null;a.recoverAt=this.e.clock;}}
  if(a.stage==='recover'&&this.e.clock-a.recoverAt>=t.recover)this.cancel('complete');this.draw();return true;
 }
 hitPlayer(a){
  const e=this.e,s=this.s,t=ANCHOR_TUNING,p=s.player.body;
  const guarding=e.clock>=e.parryStart+50&&e.clock<=e.parryUntil;
  const dealt=e.hurt('锚链横扫',{amount:200,cap:400,castId:a.id});
  if(!dealt)return; // Existing damage/lift immunity and cast budget remain authoritative.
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
 tick(delta=16.667){if(this.recoil&&this.e.clock<this.recoil.until&&!this.s.inspection&&!this.s.playerLiftInvulnerable&&!this.e.result)this.s.player.body.setVelocityX(this.recoil.direction*(this.recoil.speed??380));else this.recoil=null;for(const f of [...this.flights]){const b=f.b;if(b.hp<=0){this.settle(f);continue;}let remaining=Math.min(100,Math.max(0,delta))/1000;
   while(remaining>0&&this.flights.includes(f)){const dt=Math.min(remaining,1/120);remaining-=dt;f.vy+=ANCHOR_TUNING.gravity*dt;let dx=f.vx*dt,dy=f.vy*dt,first=1,obstacle=null;
    for(const r of this.s.arena.allRects){if(r===b.values)continue;const hit=anchorSweepFraction(b.values,dx,dy,r);if(hit!==null&&hit<first){first=hit;obstacle=r;}}
    const ph=anchorSweepFraction(b.values,dx,dy,box(this.s.player.body));if(!f.hit&&!f.harmless&&ph!==null&&ph<first&&!this.s.playerController.blinkAbility.isBlinking){f.hit=true;const dealt=this.e.hurt('锚链飞行货物',{amount:200,cap:400,castId:f.id});if(dealt>0){this.recoil={direction:f.direction,until:this.e.clock+180};this.s.player.body.setVelocityX(f.direction*380);this.s.player.body.setVelocityY(-220);}if(!this.flights.includes(f))break;}
    if(ph!==null&&ph<first&&!this.separatePlayer(f,dx*first,dy*first)){first=Math.max(0,ph-.001);f.blocked=true;f.harmless=true;f.vx=0;if(dy>0)f.vy=0;obstacle=null;}
    this.move(f,b.x+dx*Math.max(0,first-.0001),b.y+dy*Math.max(0,first-.0001));
    if(obstacle){if(dy>0&&b.y+b.h<=obstacle[1]+.1){this.move(f,b.x,obstacle[1]-b.h);this.settle(f);}else{f.vx=0;if(dy<0)f.vy=0;}}
    if(b.y>8192){b.hp=0;b.obj.destroy();this.settle(f);}
   }
  }
 }
 cancel(reason='interrupted'){const a=this.action;this.action=null;if(a){a.slash?.destroy();this.e.log('anchor-ended',{castId:a.id,reason});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);this.clearBudget(a.id);}this.fx.clear();this.label.setVisible(false);
  if(['inspection','end','encounter ended','shutdown'].includes(reason)){this.recoil=null;for(const f of this.flights){f.harmless=true;f.vx=0;f.vy=Math.max(0,f.vy);} // Finish a collision-checked vertical fall; never restore destroyed terrain.
   for(let i=0;i<180&&this.flights.some(f=>!f.blocked);i++)this.tick(50);
  }
 }
}
