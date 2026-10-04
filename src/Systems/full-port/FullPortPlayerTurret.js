import {rayBox} from '../port-mechanisms/FireControl.js';
import {gunPivot,gunPoint} from '../port-mechanisms/Layout.js';

export const PLAYER_TURRET={interval:100,nativeMs:14000,counterMs:8000,speed:5400,range:6000};
// Reuse the approved console auto-fire duration and existing machine-gun rays.
export const AUTO_TURRET={durationMs:8000,firepower:.5};
const box=b=>[b.x,b.y,b.width,b.height];
// Terrain wins ties: a target touching the back of a wall must not be hittable.
export function tracePlayerRay(origin,unit,rects,target,range=PLAYER_TURRET.range){
 let distance=range,blocked=false;
 for(const r of rects){const d=rayBox(origin,unit,r,distance);if(d!==null&&d<=distance){distance=d;blocked=true;}}
 const hit=target?rayBox(origin,unit,target,distance):null;
 const hitBoss=hit!==null&&(!blocked||hit<distance-1e-6);
 if(hitBoss)distance=hit;
 return {distance,hitBoss,blocked:blocked&&!hitBoss,x:origin[0]+unit[0]*distance,y:origin[1]+unit[1]*distance};
}

export default class FullPortPlayerTurret {
 static preload(s){s.load.svg('player-infrared','assets/images/fx/player-infrared.svg');s.load.svg('player-infrared-dot','assets/images/fx/player-infrared-dot.svg');}
 constructor(f){
  this.f=f;this.s=f.s;this.e=f.e;this.active=null;this.bullets=[];this.effects=[];this.fired=0;this.hits=0;this.aimLockMs=0;this.aimedAtBoss=false;this.ray=null;
  this.line=this.s.add.tileSprite(0,0,1,3,'player-infrared').setOrigin(0,.5).setScale(25/12).setDepth(65).setVisible(false);
  this.dot=this.s.add.image(0,0,'player-infrared-dot').setScale(25/12).setDepth(66).setVisible(false);
  this.s.events.once('shutdown',()=>this.destroy());
 }
 owns(t){return t.model.owner==='player';}
 multiplier(){return this.s.westValves?.turretMultiplier()??1;}
 boostLeases(){
  const multiplier=this.multiplier(),now=this.e.clock;
  for(const t of this.f.turrets){
   if(multiplier===1||!t.model.owner){t.valveLeaseBoosted=false;continue;}
   if(t.valveLeaseBoosted)continue;
   for(const key of ['powerUntil','playerUntil'])if(Number.isFinite(t[key])&&t[key]>now)t[key]=now+(t[key]-now)*multiplier;
   // Legacy hijacked fire control has a finite ammunition lease, not seconds.
   if(t.model.owner==='boss')t.model.remaining=Math.ceil(t.model.remaining*multiplier);
   t.valveLeaseBoosted=true;
  }
 }
 startAutomatic(t){
  if(t.model.owner||t.model.state==='linking'||t.model.remaining>0)return false;
  const m=t.model;m.nativePower=true;m.owner='player';m.state='friendly';m.phase='automatic';m.remaining=Infinity;m.fired=0;
  t.automatic=true;t.external=false;t.powerUntil=t.playerUntil=this.e.clock+AUTO_TURRET.durationMs*this.multiplier();t.autoNext=this.e.clock;t.valveLeaseBoosted=this.multiplier()>1;
  this.e.log('turret-auto-start',{id:t.id,baseMs:AUTO_TURRET.durationMs,until:t.playerUntil,multiplier:this.multiplier()});return true;
 }
 interact(t){
  if(this.e.result)return true;
  const m=t.model;
  if(this.active===t){this.stop('exit');return true;}
  if(m.owner==='boss'||m.state==='linking')return false;
  if(!this.owns(t)&&!m.nativePower)return false;
  if(!this.owns(t)){
   if(!Number.isFinite(t.powerUntil))t.powerUntil=this.e.clock+PLAYER_TURRET.nativeMs*this.multiplier();
   if(t.powerUntil<=this.e.clock)return false;
   t.external=false;t.playerUntil=t.powerUntil;
  }
  this.enter(t);return true;
 }
 adopt(t){t.playerUntil=this.e.clock+PLAYER_TURRET.counterMs*this.multiplier();t.valveLeaseBoosted=this.multiplier()>1;t.external=true;t.locked=null;this.enter(t);this.e.say('反劫持成功：鼠标瞄准，按住左键速射，E 离开。');}
 enter(t){
  if(this.active)this.stop('switch');
  const m=t.model;m.owner='player';m.state='friendly';m.phase='manual';m.remaining=Infinity;m.countering=false;m.events.length=0;
  t.automatic=false;t.valveLeaseBoosted=this.multiplier()>1;
  this.active=t;this.gravityBefore=this.s.player.body.allowGravity;this.nextShot=this.e.clock;this.aimLockMs=0;this.lockPlayer();
  this.e.log('turret-player-start',{id:t.id,until:t.playerUntil});this.e.say('鼠标瞄准 · 按住左键速射 · E 离开（操作时无法移动）');
 }
 lockPlayer(){
  this.s.controlsLocked=true;this.s.playerController?.directionalDash?.interrupt();this.s.playerController?.blinkAbility?.interrupt();this.s.ramps?.reset();this.s.player.body.allowGravity=false;this.s.player.body.setVelocity(0,0);
 }
 stop(reason='exit'){
  const wasActive=!!this.active;
  if(this.active){this.e.log('turret-player-stop',{id:this.active.id,reason});this.s.player.body.allowGravity=this.gravityBefore;}
  this.active=null;this.aimLockMs=0;this.aimedAtBoss=false;this.ray=null;this.line.setVisible(false);this.dot.setVisible(false);
  if(wasActive&&!this.f.playerLift)this.s.controlsLocked=false;
 }
 target(){const b=this.s.boss;return b?.active&&b.body?.enable!==false?box(b.body):null;}
 trace(origin,unit,range){return tracePlayerRay(origin,unit,this.s.arena.allRects,this.target(),range);}
 aim(t,worldTarget){
  const pointer=this.s.input.activePointer,world=worldTarget??this.s.cameras.main.getWorldPoint(pointer.x,pointer.y);
  t.dir=world.x<t.x?-1:1;const pivot=gunPivot(t,t.dir);
  t.angle=Math.atan2(pivot[1]-world.y,t.dir*(world.x-pivot[0]))*180/Math.PI;
  const a=-t.angle*Math.PI/180,unit=[t.dir*Math.cos(a),Math.sin(a)],muzzle=gunPoint(t,t.angle,t.dir);
  // If the barrel itself crosses a wall, fire from its pivot so it cannot bypass it.
  const dx=muzzle[0]-pivot[0],dy=muzzle[1]-pivot[1],length=Math.hypot(dx,dy),barrel=this.trace(pivot,[dx/length,dy/length],length);
  const origin=barrel.blocked||barrel.hitBoss?pivot:muzzle;
  return {origin,unit,...this.trace(origin,unit)};
 }
 shoot(t,ray,firepower=1){
  const sprite=this.s.add.sprite(...ray.origin,'purple_bullet').setScale(.5).setTint(0xff7766).setDepth(64).setRotation(Math.atan2(ray.unit[1],ray.unit[0]));sprite.play('purple_bullet_anim');
  this.bullets.push({origin:[...ray.origin],unit:[...ray.unit],travel:0,sprite,id:t.id,firepower});this.fired++;t.model.fired++;t.shotAt=this.e.clock/1000;
  this.e.sound('turret_shot_clean');this.e.log('player-turret-shot',{id:t.id,index:this.fired});
 }
 update(dt){
  if(this.e.result){this.stop('encounter ended');this.clearProjectiles();return;}
  this.boostLeases();
  for(const t of this.f.turrets)if(this.owns(t)){
   if(t.model.nativePower&&this.e.clock>=t.powerUntil)t.model.nativePower=false;
   if(this.e.clock>=t.playerUntil){if(this.active===t)this.stop('power ended');t.automatic=false;t.automaticRay=null;t.model.nativePower=false;t.powerUntil=0;t.model.finish();t.playerUntil=0;continue;}
   t.label.setText(`${t.id} · ${t.automatic?'自动机枪':'速射机枪'} ${Math.ceil((t.playerUntil-this.e.clock)/1000)}s\n${this.active===t?'鼠标瞄准 · 左键连射 · E 离开':'E 操纵（供电仍在倒计时）'}`);
   if(t.automatic&&dt>0){
    const ray=this.aim(t,this.s.boss.body.center);t.automaticRay=ray;
    while(this.e.clock+1e-6>=t.autoNext){this.shoot(t,ray,AUTO_TURRET.firepower);t.autoNext+=PLAYER_TURRET.interval;}
   }
  }
  const t=this.active;
  if(t){
   if(!this.owns(t)||!this.e.nearby(t.console,230)||this.f.playerLift){this.stop('left console');}
   else {
    this.lockPlayer();const ray=this.ray=this.aim(t);this.aimedAtBoss=ray.hitBoss;this.aimLockMs=ray.hitBoss?this.aimLockMs+dt*1000:0;
    this.line.setVisible(true).setPosition(...ray.origin).setRotation(Math.atan2(ray.unit[1],ray.unit[0])).setSize(Math.max(.1,ray.distance/(25/12)),3);
    this.dot.setVisible(true).setPosition(ray.x,ray.y).setAlpha(ray.hitBoss?.75+.25*Math.sin(this.e.clock*.025):.45);
    this.f.prompt='鼠标瞄准 · 按住左键连射 · E 离开';
    if(this.s.input.activePointer.leftButtonDown()){
     // No catch-up burst after releasing/re-entering; ten evenly spaced shots per second.
     while(this.e.clock+1e-6>=this.nextShot){this.shoot(t,ray);this.nextShot+=PLAYER_TURRET.interval;}
    }else this.nextShot=this.e.clock;
   }
  }
  for(const b of [...this.bullets]){
   const distance=Math.min(PLAYER_TURRET.speed*dt,PLAYER_TURRET.range-b.travel),hit=this.trace(b.origin,b.unit,distance);
   b.origin=[hit.x,hit.y];b.travel+=distance;b.sprite.setPosition(...b.origin);
   if(hit.hitBoss){this.hits++;this.e.turretHit({facility:b.id,firepower:b.firepower});this.e.sound('boss_landing_impact_clean');
    const sprite=this.s.add.image(hit.x,hit.y,'player-infrared-dot').setScale(4).setDepth(67);this.effects.push({sprite,until:this.e.clock+100});
   }
   if(hit.hitBoss||hit.blocked||b.travel>=PLAYER_TURRET.range){b.sprite.destroy();this.bullets.splice(this.bullets.indexOf(b),1);}
  }
  for(const effect of [...this.effects])if(this.e.clock>=effect.until){effect.sprite.destroy();this.effects.splice(this.effects.indexOf(effect),1);}
 }
 clearProjectiles(){for(const b of [...this.bullets,...this.effects])b.sprite.destroy();this.bullets=[];this.effects=[];}
 destroy(){this.clearProjectiles();this.line.destroy();this.dot.destroy();}
}
