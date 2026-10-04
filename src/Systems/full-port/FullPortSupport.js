import { notifyBossAttack } from './RepairAttackGeometry.js';
import { segmentRectFraction } from './FullPortArsenal.js';
import { surfaceBelow } from './FullPortSkills.js';

// Trial cadence/geometry; only the damage budgets are confirmed design values.
export const SUPPORT_TUNING = Object.freeze({
 drones:{count:8,interval:470,warning:1240,fall:650,radius:120,cooldown:31000},
 suppression:{rise:600,riseSpeed:240,scanPeriod:1800,alert:450,interval:90,lastSeen:700,duration:7500,range:2600,speed:1050,cooldown:37000}
});
export function firstSolid(scene,x,y,nx,ny,pad=0){
 let first=null;
 for(const rect of (scene.arena.allRects||scene.arena.solidRects)){const t=segmentRectFraction(x,y,nx,ny,rect,pad);if(t!==null&&(first===null||t<first))first=t;}
 return first;
}
export function radarAngle(age){const phase=(age%SUPPORT_TUNING.suppression.scanPeriod)/SUPPORT_TUNING.suppression.scanPeriod;return Math.PI*(phase<.5?phase*2:2-phase*2);}
export function safeRise(scene,body,distance){
 let free=distance;
 for(const [x,y,w,h] of (scene.arena.allRects||scene.arena.solidRects)){
  if(body.right<=x||body.left>=x+w)continue;
  if(y+h<=body.top+.1)free=Math.min(free,Math.max(0,body.top-(y+h)-2));
  else if(y<body.bottom-1&&y+h>body.top)free=0;
 }
 return Math.max(0,free);
}

export default class FullPortSupport {
 constructor(owner){
  this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.ready={drones:30000,suppression:45000};this.serial=0;
  this.bombs=[];this.bullets=[];this.effects=[];this.casts=new Set();
  this.fx=this.s.add.graphics().setDepth(54);
  this.label=this.s.add.text(0,0,'',{fontSize:'25px',color:'#ffd2b2',stroke:'#102030',strokeThickness:5}).setOrigin(.5,1).setDepth(55).setVisible(false);
  if(!this.s.anims.exists('full_port_machine_bullet'))this.s.anims.create({key:'full_port_machine_bullet',frames:[1,2,3,4,5].map(i=>({key:`blue_bullet_${i}`})),frameRate:24,repeat:-1});
  this.s.events.once('shutdown',()=>this.clear());
 }
 choose(){if(!this.e.canBossAttack()||this.bombs.length||this.bullets.length)return null;return Object.keys(this.ready).filter(k=>this.e.clock>=this.ready[k]).sort((a,b)=>this.ready[a]-this.ready[b])[0]||null;}
 sprite(key,anim,x,y,scale=2){const sprite=this.s.add.sprite(x,y,key,0).setDepth(53).setScale(scale);if(anim)sprite.play(anim);return sprite;}
 start(kind){
  if(!Object.hasOwn(this.ready,kind)||this.action||this.bombs.length||this.bullets.length||!this.e.canBossAttack())return false;
  const now=this.e.clock,b=this.s.boss.body;
  const a=this.action={kind,id:`support-${kind}-${++this.serial}`,at:now,stage:kind==='drones'?'warning':'rise',locked:0,nextLock:now,locks:[],shots:0,startY:b.center.y};
  this.casts.add(a.id);this.ready[kind]=now+SUPPORT_TUNING[kind].cooldown;
  b.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play(kind==='drones'?'blue_idle_anim':'blue_fly_up_anim',true);
  this.e.log('support-warning',{attack:kind,castId:a.id});
  this.e.sound(kind==='drones'?'drone_locking_beep_clean':'destruction_charge_clean');
  this.e.say(kind==='drones'?'无人机支援：红圈锁定后不再追踪；跳跃闪避或利用掩体。':'火力压制：雷达发现后机枪开火；地形挡子弹，离开视线可解除追踪。');
  return true;
 }
 lockDrone(a){
  const p=this.s.player.body,t=SUPPORT_TUNING.drones,index=a.locked++,x=p.center.x+[0,-180,180,-300,300,0,-120,120][index];
  const surface=surfaceBelow(this.s,x,p.bottom-8),y=surface?.y??p.bottom;
  // Keep deployment below the nearest roof: a bomb never traverses a floor to reach its marker.
  let launchY=y-430;for(const [rx,ry,w,h] of (this.s.arena.allRects||this.s.arena.solidRects))if(x>=rx&&x<=rx+w&&ry+h<y-8&&ry+h>launchY)launchY=ry+h+12;
  const lock={index,x,y,launchY,at:this.e.clock,sprite:this.sprite('purge_drone_scan','purge_drone_scan_anim',x,launchY-20)};
  a.locks.push(lock);this.e.log('drone-lock',{castId:a.id,index,x,y,releaseAt:lock.at+t.warning});this.e.sound('drone_locking_beep_clean');
 }
 releaseBomb(a,lock){
  lock.sprite.play('purge_drone_drop_anim');this.effects.push({sprite:lock.sprite,until:this.e.clock+500});
  this.bombs.push({id:a.id,index:lock.index,x:lock.x,y:lock.launchY,targetY:lock.y,at:this.e.clock,launchY:lock.launchY,sprite:this.sprite('purge_bomb','purge_bomb_spin_anim',lock.x,lock.launchY,2)});
  this.e.log('bomb-released',{castId:a.id,index:lock.index,x:lock.x,y:lock.y});this.e.sound('drone_bomb_fall_clean');
 }
 scan(a){a.stage='scan';a.scanAt=this.e.clock;this.s.boss.play('blue_idle_anim',true);this.e.log('suppression-scan',{castId:a.id});}
 update(delta=16.667){
  const a=this.action;if(!a)return false;const e=this.e,s=this.s,now=e.clock,b=s.boss.body,p=s.player.body,t=SUPPORT_TUNING[a.kind];
  if(!e.canBossAttack()){this.cancel('outside-view');return false;}
  b.setVelocity(0,0);s.bossTraversal.fx.clear();this.fx.clear();this.label.setVisible(true).setPosition(b.center.x,b.top-45).setText(a.kind==='drones'?'无人机支援 · 锁定警报':'火力压制 · '+({rise:'升空',scan:'雷达扫描',alert:'发现目标',fire:'机枪射击'}[a.stage]||a.stage));
  if(a.kind==='drones'){
   if(a.locked<t.count&&now>=a.nextLock){this.lockDrone(a);a.nextLock=now+t.interval;}
   for(const lock of [...a.locks]){
    this.fx.lineStyle(4,0xff6655,.65+.3*Math.sin(now*.025)).strokeEllipse(lock.x,lock.y,t.radius*2,50);
    if(now-lock.at>=t.warning){this.releaseBomb(a,lock);a.locks.splice(a.locks.indexOf(lock),1);}
   }
   if(a.locked===t.count&&!a.locks.length&&!this.bombs.some(o=>o.id===a.id))this.finish();
   return true;
  }
  if(a.stage==='rise'){
   const remaining=Math.max(0,t.rise-(a.startY-b.center.y)),step=Math.min(remaining,t.riseSpeed*Math.min(delta,50)/1000),allowed=safeRise(s,b,step);
   if(remaining<3||allowed<step||now-a.at>3000)this.scan(a);
   else b.setVelocity(0,-t.riseSpeed);
   return true;
  }
  if(now-a.at>=t.duration){this.finish();return true;}
  const origin={x:b.center.x,y:b.center.y-18},angle=Math.atan2(p.center.y-origin.y,p.center.x-origin.x),distance=Math.hypot(p.center.x-origin.x,p.center.y-origin.y);
  const visible=distance<=t.range&&firstSolid(s,origin.x,origin.y,p.center.x,p.center.y)===null;
  if(a.stage==='scan'){
   const ray=radarAngle(now-a.scanAt),spread=.17;
   this.fx.lineStyle(3,0xff5544,.75).lineBetween(origin.x,origin.y,origin.x+Math.cos(ray)*t.range,origin.y+Math.sin(ray)*t.range);
   if(visible&&angle>=0&&angle<=Math.PI&&Math.abs(angle-ray)<spread){a.stage='alert';a.alertAt=now;a.lastSeen=now;a.target={x:p.center.x,y:p.center.y};e.log('suppression-target',{castId:a.id,target:{...a.target}});e.sound('drone_locking_beep_clean');}
  }else{
   if(visible){a.target={x:p.center.x,y:p.center.y};a.lastSeen=now;}
   const target=a.target;this.fx.lineStyle(2,0xff765e,.7).strokeCircle(target.x,target.y,52);
   if(now-a.lastSeen>t.lastSeen){this.scan(a);return true;}
   if(a.stage==='alert'&&now-a.alertAt>=t.alert){a.stage='fire';a.nextShot=now;s.boss.play({key:'boss_attack_anim',repeat:-1},true);}
   if(a.stage==='fire'&&now>=a.nextShot){
    a.nextShot=now+t.interval;const direction=Math.atan2(target.y-origin.y,target.x-origin.x);
    s.boss.setFlipX(Math.cos(direction)<0);
    this.bullets.push({id:a.id,index:++a.shots,x:origin.x,y:origin.y,dx:Math.cos(direction),dy:Math.sin(direction),travel:0,sprite:this.sprite('blue_bullet_1','full_port_machine_bullet',origin.x,origin.y,.76).setRotation(direction)});
    e.log('bullet-fired',{castId:a.id,index:a.shots,target:{...target},lastKnown:!visible});if(a.shots%3===1)e.sound('turret_shot_clean');
   }
  }
  return true;
 }
 explode(bomb){
  const s=this.s,p=s.player.body,t=SUPPORT_TUNING.drones;
  const x=Math.max(p.left,Math.min(p.right,bomb.x)),y=Math.max(p.top,Math.min(p.bottom,bomb.y-3));
  const blocked=firstSolid(s,bomb.x,bomb.y-3,x,y)!==null;
  notifyBossAttack(s,{source:'boss',castId:bomb.id,attackId:`drone-bomb-${bomb.index}`,geometry:{type:'circle',x:bomb.x,y:bomb.y-3,radius:t.radius,occlusion:{origin:[bomb.x,bomb.y-3],rows:'all'}}});
  if(Math.hypot(x-bomb.x,y-(bomb.y-3))<=t.radius&&!blocked&&!s.playerController.blinkAbility.isBlinking)this.e.hurt('无人机爆破',{amount:120,castId:bomb.id,cap:480});
  // hurt may synchronously finish the encounter and clear every owned object.
  if(this.e.result)return;
  this.effects.push({sprite:this.sprite('purge_blast','purge_blast_anim',bomb.x,bomb.y,2.12),until:this.e.clock+600});
  this.effects.push({sprite:this.sprite('purge_drone_fire1','purge_drone_fire1_anim',bomb.x,bomb.y-20,2),until:this.e.clock+700});
  this.e.log('bomb-exploded',{castId:bomb.id,index:bomb.index,x:bomb.x,y:bomb.y,blocked});this.e.sound('drone_bomb_explosion_clean');
 }
 tick(delta=16.667){
  if(this.s.inspection||this.e.result)return;const now=this.e.clock,dt=Math.min(50,Math.max(0,delta))/1000,p=this.s.player.body;
  for(const bomb of [...this.bombs]){
   const y=bomb.launchY+(bomb.targetY-bomb.launchY)*Math.min(1,(now-bomb.at)/SUPPORT_TUNING.drones.fall),hit=firstSolid(this.s,bomb.x,bomb.y,bomb.x,y);
   bomb.y+= (y-bomb.y)*(hit??1);bomb.sprite.setPosition(bomb.x,bomb.y);
   if(hit!==null||now-bomb.at>=SUPPORT_TUNING.drones.fall){this.explode(bomb);if(this.e.result){this.clear();return;}bomb.sprite.destroy();this.bombs.splice(this.bombs.indexOf(bomb),1);}
  }
  for(const bullet of [...this.bullets]){
   const step=SUPPORT_TUNING.suppression.speed*dt,nx=bullet.x+bullet.dx*step,ny=bullet.y+bullet.dy*step;
   const terrain=firstSolid(this.s,bullet.x,bullet.y,nx,ny,4),hit=segmentRectFraction(bullet.x,bullet.y,nx,ny,[p.left,p.top,p.right-p.left,p.bottom-p.top],5);
   const blocked=terrain!==null&&(hit===null||terrain<=hit),fraction=blocked?terrain:hit??1;
   if(step>0)notifyBossAttack(this.s,{source:'boss',castId:bullet.id,attackId:`suppression-${bullet.index}`,geometry:{type:'line',x1:bullet.x,y1:bullet.y,x2:bullet.x+(nx-bullet.x)*fraction,y2:bullet.y+(ny-bullet.y)*fraction,radius:5,occlusion:{origin:[bullet.x,bullet.y],rows:'all'}}});
   bullet.x+=(nx-bullet.x)*fraction;bullet.y+=(ny-bullet.y)*fraction;bullet.travel+=step;bullet.sprite.setPosition(bullet.x,bullet.y);
   if(blocked)this.e.log('bullet-blocked',{castId:bullet.id,index:bullet.index,x:bullet.x,y:bullet.y});
   else if(hit!==null&&!this.s.playerController.blinkAbility.isBlinking){
    if(now>=this.e.parryStart+50&&now<=this.e.parryUntil){this.e.parrySuccess({phantom:true});this.e.log('support-parried',{castId:bullet.id,index:bullet.index});}
    else this.e.hurt('火力压制',{amount:25,castId:bullet.id,cap:500});
   }
   if(this.e.result){this.clear();return;}
   if(blocked||hit!==null||bullet.travel>=SUPPORT_TUNING.suppression.range){bullet.sprite.destroy();this.bullets.splice(this.bullets.indexOf(bullet),1);}
  }
  for(const effect of [...this.effects])if(now>=effect.until){effect.sprite.destroy();this.effects.splice(this.effects.indexOf(effect),1);}
  this.collectCasts();
 }
 collectCasts(){for(const id of this.casts)if(this.action?.id!==id&&!this.bombs.some(o=>o.id===id)&&!this.bullets.some(o=>o.id===id)){this.e.damage.clearCast(id);this.casts.delete(id);}}
 finish(){const a=this.action;if(!a)return;this.e.log('support-ended',{attack:a.kind,castId:a.id});this.cancel('complete');this.e.nextAttack=this.e.clock+3500;}
 cancel(reason='interrupted'){
  const a=this.action;if(a){for(const lock of a.locks)lock.sprite.destroy();this.e.log('support-cancelled',{attack:a.kind,castId:a.id,reason,released:this.bombs.length+this.bullets.length});}
  this.action=null;this.fx.clear();this.label.setVisible(false);this.s.boss.setVelocity(0,0).play('blue_idle_anim',true);this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);this.collectCasts();
  if(reason==='inspection'||reason==='encounter ended')this.clear();
 }
 clear(){for(const lock of this.action?.locks||[])lock.sprite.destroy();for(const item of [...this.bombs,...this.bullets,...this.effects])item.sprite.destroy();this.action=null;this.bombs=[];this.bullets=[];this.effects=[];this.fx.clear();this.label.setVisible(false);for(const id of this.casts)this.e.damage?.clearCast(id);this.casts.clear();}
}

