import { notifyBossAttack } from './RepairAttackGeometry.js';
import MissileTargetWindow from '../vfx/MissileTargetWindow.js';
import PhantomWarningLine from '../vfx/PhantomWarningLine.js';
import ReworkBossArsenal from '../ReworkBossArsenal.js';
import { centeredCombatView, BOSS_VIEW_INSET } from '../CombatView.js';
import {perceivedBossBody} from './FullPortConsoleDecoy.js';

export const PHANTOM_COUNT=6, PHANTOM_INTERVAL=700;
// October 1 confirmed rhythm: 1600ms per slash, +17% over the old 1800/s lunge.
export const PHANTOM_TUNING=Object.freeze({warning:1600,speed:2100,recover:150,trailInterval:45,trailLife:150});
export function phantomLane(scene,direction){
  const p=scene.player.body,c=scene.cameras.main;
  const view=centeredCombatView(p.center.x,p.center.y,c.width,c.height,c.zoom);
  const half=Math.max(scene.boss.body.width/2,64*25/6),inset=BOSS_VIEW_INSET/c.zoom;
  const left=view.x+half+inset,right=view.x+view.width-half-inset;
  return {sx:direction>0?left:right,ex:direction>0?right:left,view};
}
// Prototype tuning, not approved design constants.
export const MISSILE_TUNING={count:16,interval:80,speed:920,turnRate:Math.PI/2,lockDistance:500,range:2200,
  // 2026-10-03 presentation pass: 4x4 bursts, alternating ports, upward fan, unguided boost, launch acceleration.
  groupSize:4,groupShot:50,groupGap:200,portOffset:20,fanBase:12,fanStep:10,fanGroupStep:2,boost:200,converge:120,convergeRate:Math.PI*2,launchSpeed:500,accel:300,muzzleReach:104,fanNear:250,fanFull:700,
  trailStep:30,trailLife:300,fxLimit:160,recoil:10,recoilMs:180};
// Native 96px boss_attack frame 5: two visible cyan arm-cannon lips, not the
// collision body's center or an aim-angle offset. The original pose is unchanged.
export const MISSILE_MUZZLE=Object.freeze({texture:'boss_attack',frame:5,width:96,height:96,
  ports:Object.freeze([Object.freeze({x:66.5,y:48.5}),Object.freeze({x:65.5,y:50.5})])});
export function missileMuzzle(boss,index,data=MISSILE_MUZZLE){
  const port=data.ports[index%data.ports.length],w=boss.frame?.realWidth??data.width,h=boss.frame?.realHeight??data.height;
  const ox=boss.displayOriginX??(boss.originX??.5)*w,oy=boss.displayOriginY??(boss.originY??90/96)*h;
  const localX=(boss.flipX?w-port.x:port.x)-ox,localY=(boss.flipY?h-port.y:port.y)-oy;
  const sx=localX*(boss.scaleX??25/6),sy=localY*(boss.scaleY??25/6),rotation=boss.rotation??0;
  return {x:boss.x+sx*Math.cos(rotation)-sy*Math.sin(rotation),y:boss.y+sx*Math.sin(rotation)+sy*Math.cos(rotation),
    port:index%data.ports.length,sourceX:port.x,sourceY:port.y,texture:boss.texture?.key??data.texture,frame:Number(boss.frame?.name??data.frame)};
}
export function missileFireAt(index){
  const t=MISSILE_TUNING,period=(t.groupSize-1)*t.groupShot+t.groupGap;
  return 1100+Math.floor(index/t.groupSize)*period+(index%t.groupSize)*t.groupShot;
}
// Fan toward the upper side of the aim line. Point-blank salvos keep the original +-2 degree spread; the fan opens
// fully once the muzzle is 700 away from the target.
export function missileFanScale(distance){
  const t=MISSILE_TUNING;return Math.max(0,Math.min(1,(distance-t.muzzleReach-t.fanNear)/(t.fanFull-t.fanNear)));
}
export function missileLaunchAngle(aim,index,distance){
  const t=MISSILE_TUNING,k=index%t.groupSize,g=Math.floor(index/t.groupSize);
  const scale=missileFanScale(distance),up=Math.cos(aim)>=0?-1:1;
  return aim+up*(t.fanBase+k*t.fanStep+g*t.fanGroupStep)*Math.PI/180*scale+(index%3-1)*.035*(1-scale);
}
export function missileSpeed(age){
  const t=MISSILE_TUNING;return t.launchSpeed+(t.speed-t.launchSpeed)*Math.max(0,Math.min(1,age/t.accel));
}
// Above the B1 darkness layer (depth 400), so exhaust light stays visible there.
const GLOW_DEPTH=401;
const DUST_SCALE=25/12,TRAIL_FRAMES=[1,1,2,2],BLAST_FRAMES=[2,3,4,5,6,7],FIZZLE_FRAMES=[4,5,6,7];
export function steerMissile(angle,target,dt,rate=MISSILE_TUNING.turnRate){
  const difference=Math.atan2(Math.sin(target-angle),Math.cos(target-angle));
  return angle+Math.max(-rate*dt,Math.min(rate*dt,difference));
}
// Continuous segment/AABB intersection: even thin geometry blocks a fast projectile.
export function segmentRectFraction(x,y,nx,ny,rect,pad=0){
  let enter=0,leave=1;
  for(const [origin,delta,min,max] of [[x,nx-x,rect[0]-pad,rect[0]+rect[2]+pad],[y,ny-y,rect[1]-pad,rect[1]+rect[3]+pad]]){
    if(Math.abs(delta)<1e-9){if(origin<min||origin>max)return null;continue;}
    let a=(min-origin)/delta,b=(max-origin)/delta;if(a>b)[a,b]=[b,a];
    enter=Math.max(enter,a);leave=Math.min(leave,b);if(enter>leave)return null;
  }
  return enter;
}
// Observation only: report actual lane crossings without stopping the phantom.
export function phantomTerrainPasses(previous,next,y,rects,seen=new Set()){
  const passes=[];
  for(const rect of rects){
    if(seen.has(rect))continue;
    const fraction=segmentRectFraction(previous,y,next,y,rect);
    if(fraction===null)continue;
    seen.add(rect);passes.push({fraction,x:previous+(next-previous)*fraction,y,terrain:[...rect]});
  }
  return passes.sort((a,b)=>a.fraction-b.fraction);
}

export default class FullPortArsenal extends ReworkBossArsenal {
  constructor(owner){
    super(owner);delete this.ready.current;this.castSerial=0;this.missileFx=[];
    // Smoke and blasts outlive the cast, so they are advanced on the combat clock (pause-safe) every frame.
    const tick=()=>this.updateMissileFx();
    this.s.events.on('update',tick);this.s.events.once('shutdown',()=>{this.s.events.off('update',tick);this.clearMissileFx();});
  }
  spawnFx(key,x,y,{life=300,frames=[0],scale=DUST_SCALE,grow=1,alpha=1,tint=null,fill=null,depth=47,rotation=0,add=false,trail=false,vx=0,vy=0,gravity=0}={}){
    const fx=this.missileFx||(this.missileFx=[]);
    if(!this.s.textures?.exists?.(key)||(trail&&fx.length>=MISSILE_TUNING.fxLimit))return null;
    const sprite=this.s.add.sprite(x,y,key,frames[0]).setScale(scale).setAlpha(alpha).setDepth(depth).setRotation(rotation);
    if(tint!==null)sprite.setTint(tint);
    if(fill!==null)sprite.setTintFill(fill);
    if(add)sprite.setBlendMode(Phaser.BlendModes.ADD);
    fx.push({sprite,at:this.e.clock,life,frames,scale,grow,alpha,x,y,vx,vy,gravity});return sprite;
  }
  updateMissileFx(){
    const fx=this.missileFx;if(!fx?.length)return;
    const clock=this.e.clock;
    for(const f of fx){
      const t=(clock-f.at)/f.life;
      if(t>=1||t<0||!f.sprite.active){f.sprite.destroy();f.dead=true;continue;}
      if(f.vx||f.vy||f.gravity){const s=(clock-f.at)/1000;f.sprite.setPosition(f.x+f.vx*s,f.y+f.vy*s+.5*f.gravity*s*s);}
      f.sprite.setFrame(f.frames[Math.min(f.frames.length-1,Math.floor(t*f.frames.length))]).setScale(f.scale*(1+(f.grow-1)*t)).setAlpha(f.alpha*(t<.6?1:1-(t-.6)/.4));
    }
    this.missileFx=fx.filter(f=>!f.dead);
  }
  clearMissileFx(){for(const f of this.missileFx||[])f.sprite.destroy();this.missileFx=[];}
  missileSound(key,volume,x,y,cooldownMs=70,extra={}){
    return this.s.audioSystem?.playKey?.(key,{volume,position:{x,y},category:`missile-${key}`,cooldownName:`missile-${key}`,cooldownMs,maxConcurrent:4,...extra});
  }
  // Boss recoil is visual only: the sprite shifts while the body offset compensates, so collision never moves.
  setBossRecoil(distance){
    const boss=this.s.boss,previous=this.bossRecoil||0,change=distance-previous;
    if(!change||!boss?.body?.offset||!boss.scaleX)return;
    boss.x+=change;boss.body.offset.x-=change/boss.scaleX;this.bossRecoil=distance;
  }
  missileBlast(m,kind){
    const {x,y}=m;
    if(kind==='terrain'){
      this.spawnFx('purge_blast',x,y,{life:420,frames:BLAST_FRAMES,scale:25/6,depth:49});
      for(const side of [-1,1])this.spawnFx('scavenger-dust',x+side*46,y-18,{life:620,frames:[3,4,5,6,7],grow:1.25,alpha:.45,fill:0xb8c0cc,depth:47});
      // Debris chips arc away from the surface, and a slow smoke column hangs for 1.6 seconds.
      for(let i=0;i<6;i++){const spread=(i-2.5)/2.5,odd=(m.index*7+i*3)%5;this.spawnFx('scavenger-dust',x,y,{life:520+odd*40,frames:[i%2],fill:i%2?0x8f9aa8:0xc9d2dc,alpha:.9,depth:49,vx:spread*(260+odd*30),vy:-(300+odd*45),gravity:1400});}
      this.spawnFx('scavenger-dust',x,y-30,{life:1600,frames:[4,5,5,6,6,7],grow:1.3,alpha:.3,fill:0x9aa3ad,depth:47,vy:-28});
      this.spawnFx('missile-glow',x,y,{life:260,scale:25/3,grow:1.2,alpha:.6,add:true,depth:GLOW_DEPTH});
      this.missileSound('drone_bomb_explosion_clean',.3,x,y,90);
    }else if(kind==='contact'){
      this.spawnFx('purge_blast',x,y,{life:300,frames:BLAST_FRAMES,scale:25/8,depth:49});
      this.spawnFx('missile-glow',x,y,{life:200,scale:25/4,alpha:.5,add:true,depth:GLOW_DEPTH});
      this.missileSound('drone_bomb_explosion_clean',.22,x,y,90);
    }else{
      this.spawnFx('purge_blast',x,y,{life:240,frames:FIZZLE_FRAMES,scale:DUST_SCALE,alpha:.8,depth:49});
      this.spawnFx('scavenger-dust',x,y,{life:420,frames:[2,3,6,7],alpha:.4,fill:0xb8c0cc,depth:47});
      this.missileSound('drone_bomb_explosion_clean',.1,x,y,90);
    }
  }
  start(kind){
    if(!['missiles','slaughter'].includes(kind)||!this.e.canBossAttack())return false;
    const e=this.e,b=this.s.boss.body,p=kind==='missiles'?perceivedBossBody(this.s):this.s.player.body;
    this.action={kind,at:e.clock,castId:`arsenal-${kind}-${++this.castSerial}`,stage:'warning',angle:Math.atan2(p.center.y-(b.center.y-18),p.center.x-b.center.x),fired:0,missiles:[],currents:[],strikes:[],dir:p.center.x>b.center.x?1:-1};
    if(kind==='slaughter'){this.action.slashDir=this.s.player.flipX?-1:1;this.action.strikeCount=PHANTOM_COUNT;}
    this.ready[kind]=e.clock+(kind==='missiles'?19000:28000);
    b.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
    e.log('arsenal-warning',{attack:kind,castId:this.action.castId});
    e.say(kind==='slaughter'?'幻影突袭：背向屏幕边缘预警后横贯，路线锁定；跳跃、闪避或逐斩格挡。':'MISSILE SALVO — limited homing; missiles lock near you. Use cover or parry.');
    e.sound('destruction_charge_clean');return true;
  }
  cancel(reason){
    if(this.action?.kind==='slaughter'&&['environment hit','stagger','boss outside combat view'].includes(reason)&&this.retirePhantoms(reason))return;
    const castId=this.action?.castId;super.cancel(reason);this.setBossRecoil(0);
    // An interrupted salvo removes its missiles at once, so their smoke must not linger; a completed one burns out.
    if(reason!=='complete')this.clearMissileFx();
    if(castId)this.e.damage?.clearCast(castId);
  }
  finish(){
    if(this.action?.kind!=='slaughter')return super.finish();
    this.cancel('complete');this.e.log('arsenal-ended',{attack:'slaughter'});
    this.e.nextAttack=Math.max(this.e.nextAttack||0,this.e.clock+1100);
    // An independent phantom finishing must not shorten its caster's stun or hurt pose.
    if(this.e.clock>=(this.e.stunUntil||0)&&!this.e.result)this.s.boss.play('blue_idle_anim',true);
  }
  phantomEvent(name,a,strike,data={}){
    const payload={castId:a.castId,index:strike?.index,unit:strike?.index%2?'green':'purple',...data,worldMs:this.e.clock};
    this.e.log(name,payload);this.s.events?.emit?.(name,payload);
  }
  contact(source,canParry=true,strike){
    const e=this.e,a=this.action;
    if(this.s.playerController.blinkAbility.isBlinking){e.log('arsenal-evade',{attack:source});return;}
    if(canParry&&e.clock>=e.parryStart+50&&e.clock<=e.parryUntil){
      if(source==='Slaughter'&&strike)this.phantomEvent('phantom-parried',a,strike,{x:this.s.player.body.center.x,y:this.s.player.body.center.y});
      e.log('arsenal-projectile-parried',{attack:source,castId:a?.castId});e.parrySuccess({phantom:true});return;
    }
    const amount=e.hurt(source,{amount:source==='Slaughter'?90:60,castId:a?.castId,cap:source==='Slaughter'?540:480});
    if(source==='Slaughter'&&strike&&amount>0)this.phantomEvent('phantom-hit',a,strike,{x:this.s.player.body.center.x,y:this.s.player.body.center.y,amount});
  }
  updateMissiles(a,age,dt){
    const t=MISSILE_TUNING,e=this.e,b=this.s.boss.body;
    // Each burst kicks the launcher and the mech backwards, then eases home before the next burst.
    const kick=a.kickAt===undefined?0:Math.max(0,1-(e.clock-a.kickAt)/t.recoilMs)**2,back=Math.cos(a.angle)<0?1:-1;
    if(!a.viewStopped){
      // 2026-10-03: the pasted-on launcher sprite is removed; missiles leave from the mech's own arm cannon.
      this.cannon.setVisible(false);
      this.s.boss.setFlipX(Math.cos(a.angle)<0);this.setBossRecoil(back*t.recoil*kick);
    }else this.setBossRecoil(0);
    if(age<1100&&!a.viewStopped){
      const p=perceivedBossBody(this.s).center;
      if(!a.targetWindow){a.targetWindow=new MissileTargetWindow(this.s);this.objects.push(...a.targetWindow.objects);}
      a.targetWindow.update(p,age);
      return;
    }
    if(a.targetWindow&&!a.windowClosed){
      const closing=(age-1100)/MissileTargetWindow.CLOSE_MS;
      if(closing>=1||a.viewStopped){a.targetWindow.hide();a.windowClosed=true;}else a.targetWindow.close(perceivedBossBody(this.s).center,closing);
    }
    a.stage='fire';
    while(!a.viewStopped&&a.fired<t.count&&age>=missileFireAt(a.fired)){
      const p=perceivedBossBody(this.s).center;
      const angle=missileLaunchAngle(a.angle,a.fired,Math.hypot(p.x-b.center.x,p.y-b.center.y));
      // Both ports follow the actual sprite registration, mirror and visual recoil.
      // Launch aim/fan still use the confirmed trajectory; the gun itself is not rotated.
      const muzzle=missileMuzzle(this.s.boss,a.fired),px=muzzle.x,py=muzzle.y;
      const glow=this.s.textures?.exists?.('missile-glow')?this.s.add.sprite(px,py,'missile-glow').setScale(25/6).setAlpha(.34).setDepth(GLOW_DEPTH).setBlendMode(Phaser.BlendModes.ADD):null;
      if(glow)this.objects.push(glow);
      a.missiles.push({index:a.fired+1,x:px,y:py,angle,locked:false,travel:0,at:e.clock,trail:0,glow,sprite:this.sprite('missile',px,py,62,25).setRotation(angle)});
      // Light whoosh per missile, rising a little with each shot.
      this.missileSound('player_dash_clean',.16,px,py,0,{detune:-400+a.fired*50,maxConcurrent:6});
      this.spawnFx('purge_blast',px,py,{life:90,frames:[2],scale:DUST_SCALE,depth:53,rotation:angle,add:true});
      if(a.fired%t.groupSize===0){
        a.kickAt=e.clock;
        // One low launch thump per burst; the first burst also punches the camera zoom.
        if(this.s.audioSystem)this.missileSound('destruction_fire_clean',.55,px,py,120,{detune:-700});else e.sound('destruction_fire_clean');
        if(a.fired===0)this.s.zoomPunch?.(.02,150);
      }
      a.fired++;e.log('missile-fired',{index:a.fired,castId:a.castId,muzzle});
    }
    for(const m of a.missiles){
      if(m.done)continue;
      // Fixture missiles without a launch time behave as fully accelerated, already guided missiles.
      const born=m.at===undefined?-Infinity:m.at;
      const steps=Math.max(1,Math.ceil(t.speed*dt/6)),stepDt=dt/steps;
      for(let i=0;i<steps&&!m.done;i++){
        // Boost: unguided. Ignition: a quick 360 deg/s turn that gathers the fan onto the target and cannot lock.
        // Afterwards the confirmed 90 deg/s limited homing and near-target trajectory lock apply unchanged.
        const p=this.s.player.body,flight=e.clock-born+i*stepDt*1000,igniting=flight>=t.boost&&flight<t.boost+t.converge,guided=flight>=t.boost+t.converge;
        if(igniting)m.angle=steerMissile(m.angle,Math.atan2(p.center.y-m.y,p.center.x-m.x),stepDt,t.convergeRate);
        if(guided&&!m.locked&&Math.hypot(p.center.x-m.x,p.center.y-m.y)<=t.lockDistance){m.locked=true;m.lockAt=e.clock;e.log('missile-trajectory-locked',{index:m.index,castId:a.castId,x:m.x,y:m.y});}
        if(guided&&!m.locked)m.angle=steerMissile(m.angle,Math.atan2(p.center.y-m.y,p.center.x-m.x),stepDt);
        const distance=missileSpeed(flight)*stepDt,nx=m.x+Math.cos(m.angle)*distance,ny=m.y+Math.sin(m.angle)*distance;
        let terrain=null;
        for(const rect of this.s.arena.solidRects){const f=segmentRectFraction(m.x,m.y,nx,ny,rect,6);if(f!==null&&(terrain===null||f<terrain))terrain=f;}
        const hit=segmentRectFraction(m.x,m.y,nx,ny,[p.left,p.top,p.right-p.left,p.bottom-p.top],10);
        const blocked=terrain!==null&&(hit===null||terrain<=hit),fraction=blocked?terrain:hit??1;
        if(distance>0)notifyBossAttack(this.s,{source:'boss',castId:a.castId,attackId:`missile-${m.index}`,geometry:{type:'line',x1:m.x,y1:m.y,x2:m.x+(nx-m.x)*fraction,y2:m.y+(ny-m.y)*fraction,radius:10,occlusion:{origin:[m.x,m.y],rows:'solid'}}});
        m.x+=(nx-m.x)*fraction;m.y+=(ny-m.y)*fraction;m.travel+=distance*fraction;
        if(blocked){m.done=true;this.missileBlast(m,'terrain');this.s.facilities?.damageTerrain(m.x,m.y,150,a.castId);e.log('missile-blocked',{index:m.index,castId:a.castId});}
        else if(hit!==null){m.done=true;this.missileBlast(m,'contact');this.contact('Missile');if(!this.action)return;}
        else if(m.travel>t.range){m.done=true;this.missileBlast(m,'expired');}
      }
      m.sprite.setPosition(m.x,m.y).setRotation(m.angle);
      if(m.done){m.sprite.destroy();m.glow?.destroy();continue;}
      m.glow?.setPosition(m.x-Math.cos(m.angle)*26,m.y-Math.sin(m.angle)*26).setAlpha(.28+.1*((Math.floor(e.clock/45)+m.index)%2));
      // Fly-by: a missile that came within 170 and is now receding has missed.
      const pc=this.s.player.body.center,near=Math.hypot(pc.x-m.x,pc.y-m.y);
      if(near<(m.nearest??Infinity))m.nearest=near;
      else if(!m.passed&&m.nearest<170&&near>m.nearest+24){m.passed=true;this.missileSound('menacing_dash_clean',.2,m.x,m.y,110,{detune:500});}
      // Smoke silhouettes: warm while boosting, pale grey once guided, salmon once the trajectory is locked.
      while(m.travel-(m.trail||0)>=t.trailStep){
        m.trail=(m.trail||0)+t.trailStep;
        this.spawnFx('scavenger-dust',m.x-Math.cos(m.angle)*34,m.y-Math.sin(m.angle)*34,{life:t.trailLife,frames:TRAIL_FRAMES,alpha:.5,trail:true,fill:m.locked?0xff8a70:e.clock-born<t.boost?0xffc98a:0xb8c0cc});
      }
      if(m.locked&&!m.lockShown){
        // Lock feedback: white flash and size pulse, then a red tint that stays until impact.
        const flash=e.clock-(m.lockAt??-Infinity)<90;
        if(m.lockShown===undefined){m.lockShown=false;m.sprite.setTintFill(0xffffff).setDisplaySize(62*1.35,25*1.35);this.missileSound('drone_locking_beep_clean',.14,m.x,m.y,60);}
        if(!flash){m.lockShown=true;m.sprite.setTint(0xff5a4a).setDisplaySize(62,25);}
      }
    }
    if((a.viewStopped||a.fired===t.count)&&a.missiles.every(m=>m.done)){this.setBossRecoil(0);this.finish();}
  }
  prepareStrike(a,index) {
    const p=this.s.player.body,dir=a.slashDir,sy=p.bottom-this.s.boss.body.height/2;
    const {sx,ex,view}=phantomLane(this.s,dir);
    // Phantoms have no terrain collision, including an occupied screen-edge origin.
    const facing=dir;
    const purple=index%2===0,color=purple?0xdb9aff:0x8cff92;
    // 128px canvas adds 16px padding around the original 96px sprite on all sides.
    // Same center, source-pixel scale and original machine parts; only joints move.
    const feet=p.bottom;
    const mech=this.s.add.sprite(sx,feet,purple?'purple_melee_original':'green_melee_original',0).setOrigin(.5,112/128).setScale(25/6).setFlipX(facing<0).setDepth(49);
    this.objects.push(mech);
    const warning=this.s.add.sprite(sx,feet,purple?'purple_warning':'green_warning',0).setOrigin(.5,1).setScale(25/6).setFlipX(facing<0).setDepth(450);
    this.objects.push(warning);mech.setVisible(false);
    const warningLine=new PhantomWarningLine(this.s,sx,ex,feet-45);this.objects.push(...warningLine.objects);
    const strike={index,sx,ex,sy,feet,hitY:feet-45,facing,color,mech,warning,warningLine,previous:sx,ghosts:[],nextTrailAt:0,view,terrainPassed:new Set()};
    this.e.log('slash-lock',{index,unit:purple?'purple':'green',x:p.center.x,sx,ex,dir,feet,warningMs:PHANTOM_TUNING.warning,speed:PHANTOM_TUNING.speed,view});return strike;
  }
  update(delta){
    if(this.action?.kind!=='slaughter')return super.update(delta);
    if(!this.e.canBossAttack())this.stopForView();
    const a=this.action;if(!a)return false;
    this.fx.clear();
    if(!a.viewStopped){this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.cue.setPosition(this.s.boss.body.center.x,this.s.boss.body.top-18).setText('PHANTOM ASSAULT');}
    this.updateSlaughter(a,this.e.clock-a.at);
    this.objects=this.objects.filter(o=>o.active);return true;
  }
  stopForView(){
    const a=this.action;if(a?.kind!=='slaughter')return super.stopForView();
    if(!a.viewStopped)this.cancel('boss outside combat view');
  }
  retirePhantoms(reason){
    const a=this.action;
    if(!a.viewStopped){
      a.viewStopped=true;
      for(const strike of a.strikes)if(!strike.released&&!strike.skipped){strike.warning.destroy();strike.warningLine.destroy();strike.mech.destroy();strike.done=true;}
      this.e.log('arsenal-view-stopped',{attack:a.kind,reason,released:a.strikes.filter(s=>s.released).length});
    }
    return a.strikes.some(s=>s.released&&!s.done);
  }
  updateSlaughter(a,age) {
    const index=Math.min(a.strikeCount-1,Math.floor(age/PHANTOM_INTERVAL));
    while(!a.viewStopped&&a.strikes.length<=index)a.strikes.push(this.prepareStrike(a,a.strikes.length));
    for(const strike of a.strikes){
      if(strike.skipped||strike.done)continue;
      const t=age-strike.index*PHANTOM_INTERVAL,flightAge=t-PHANTOM_TUNING.warning;
      if(flightAge<0){
        const progress=t/PHANTOM_TUNING.warning;
        strike.warning.setFrame(progress<.65?0:1).setAlpha(.45+.5*progress);
        strike.warningLine.update(t,PHANTOM_TUNING.warning);
        continue;
      }
      if(!strike.released){
        strike.released=true;strike.warning.destroy();strike.warningLine.destroy();strike.mech.setVisible(true);
        const boss=this.s.boss.body.center;
        this.phantomEvent('phantom-release',a,strike,{x:boss.x,y:boss.y,spawnX:strike.sx,spawnY:strike.feet,endX:strike.ex,facing:strike.facing,speed:PHANTOM_TUNING.speed});
        strike.slash=this.sprite('slash',strike.sx,strike.feet-200,440,520).setTint(strike.color).setFlipX(strike.facing<0);
        this.e.log('slash-strike',{index:strike.index,unit:strike.index%2?'green':'purple',sx:strike.sx,ex:strike.ex,feet:strike.feet,speed:PHANTOM_TUNING.speed});this.e.sound('destruction_fire_clean');
      }
      if(strike.endedAt===undefined){
        const x=strike.sx+strike.facing*Math.min(Math.abs(strike.ex-strike.sx),PHANTOM_TUNING.speed*flightAge/1000);
        strike.mech.setPosition(x,strike.feet).setFrame(3+Math.min(2,Math.floor(flightAge/30))).setAlpha(1);
        strike.slash.setPosition(x+strike.facing*36,strike.feet-200).setRotation(strike.facing*.2);
        if(this.s.clocks?.worldDelta!==0&&strike.repairAt!==this.e.clock){strike.repairAt=this.e.clock;notifyBossAttack(this.s,{source:'boss',castId:a.castId,attackId:`phantom-${strike.index}`,geometry:{type:'rect',rect:[Math.min(strike.previous,x+strike.facing*40)-12,strike.hitY-22,Math.abs(x+strike.facing*40-strike.previous)+24,44]}});}
        for(const pass of phantomTerrainPasses(strike.previous,x,strike.hitY,this.s.arena.solidRects,strike.terrainPassed)){
          this.phantomEvent('phantom-pass-terrain',a,strike,{x:pass.x,y:pass.y,terrain:pass.terrain});
        }
        while(strike.nextTrailAt<=flightAge&&strike.nextTrailAt<=Math.abs(strike.ex-strike.sx)/PHANTOM_TUNING.speed*1000){
          const gx=strike.sx+strike.facing*PHANTOM_TUNING.speed*strike.nextTrailAt/1000;
          const ghost=this.s.add.sprite(gx,strike.feet,strike.mech.texture.key,5)
          .setOrigin(.5,112/128).setScale(25/6).setFlipX(strike.facing<0).setDepth(48).setAlpha(.32);
          strike.ghosts.push({sprite:ghost,at:age-flightAge+strike.nextTrailAt});this.objects.push(ghost);strike.nextTrailAt+=PHANTOM_TUNING.trailInterval;
        }
        if(!strike.hit){
          const p=this.s.player.body,fraction=segmentRectFraction(strike.previous,strike.hitY,x+strike.facing*40,strike.hitY,[p.x-12,p.y-22,p.width+24,p.height+44]);
          if(fraction!==null){strike.hit=true;this.contact('Slaughter',true,strike);if(!this.action)return;}
        }
        strike.previous=x;
        if(Math.abs(x-strike.ex)<.001)strike.endedAt=age;
      }
      for(const ghost of strike.ghosts){
        if(!ghost.sprite.active)continue;
        const opacity=.32*Math.max(0,1-(age-ghost.at)/PHANTOM_TUNING.trailLife);
        ghost.sprite.setAlpha(opacity);if(opacity===0)ghost.sprite.destroy();
      }
      if(strike.endedAt!==undefined){
        const recover=age-strike.endedAt,alpha=Math.max(0,1-recover/PHANTOM_TUNING.recover);
        strike.mech.setFrame(recover<75?6:7).setAlpha(alpha*.6);strike.slash.setAlpha(alpha);
        if(alpha===0){strike.mech.setVisible(false);strike.slash.setVisible(false);strike.done=true;}
      }
    }
    if((a.viewStopped||a.strikes.length===a.strikeCount)&&a.strikes.every(s=>s.skipped||s.done))this.finish();
  }
}


