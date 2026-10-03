import { notifyBossAttack } from './RepairAttackGeometry.js';
import MissileTargetWindow from '../vfx/MissileTargetWindow.js';
import PhantomWarningLine from '../vfx/PhantomWarningLine.js';
import ReworkBossArsenal from '../ReworkBossArsenal.js';
import { centeredCombatView, BOSS_VIEW_INSET } from '../CombatView.js';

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
export const MISSILE_TUNING={count:16,interval:80,speed:920,turnRate:Math.PI/2,lockDistance:500,range:2200};
export function steerMissile(angle,target,dt){
  const difference=Math.atan2(Math.sin(target-angle),Math.cos(target-angle));
  return angle+Math.max(-MISSILE_TUNING.turnRate*dt,Math.min(MISSILE_TUNING.turnRate*dt,difference));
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
  constructor(owner){super(owner);delete this.ready.current;this.castSerial=0;}
  start(kind){
    if(!['missiles','slaughter'].includes(kind)||!this.e.canBossAttack())return false;
    const e=this.e,b=this.s.boss.body,p=this.s.player.body;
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
    const castId=this.action?.castId;super.cancel(reason);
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
    const b=this.s.boss.body,x=b.center.x+Math.cos(a.angle)*38,y=b.center.y-18;
    const transform=Math.min(1,age/650);
    if(!a.viewStopped){this.cannon.setVisible(true).setPosition(x,y).setRotation(a.angle).setDisplaySize(40+80*transform,28+18*transform);this.s.boss.setFlipX(Math.cos(a.angle)<0);}
    if(age<1100&&!a.viewStopped){
      const p=this.s.player.body.center;
      if(!a.targetWindow){a.targetWindow=new MissileTargetWindow(this.s);this.objects.push(...a.targetWindow.objects);}
      a.targetWindow.update(p,age);
      return;
    }
    a.targetWindow?.hide();
    a.stage='fire';
    while(!a.viewStopped&&a.fired<MISSILE_TUNING.count&&age>=1100+a.fired*MISSILE_TUNING.interval){
      const angle=a.angle+(a.fired%3-1)*.035,px=x+Math.cos(a.angle)*66,py=y+Math.sin(a.angle)*66;
      a.missiles.push({index:a.fired+1,x:px,y:py,angle,locked:false,travel:0,sprite:this.sprite('missile',px,py,62,25).setRotation(angle)});
      a.fired++;this.e.log('missile-fired',{index:a.fired,castId:a.castId});if(a.fired%3===1)this.e.sound('destruction_fire_clean');
      this.cannon.setX(x-Math.cos(a.angle)*7);
    }
    for(const m of a.missiles){
      if(m.done)continue;
      const steps=Math.max(1,Math.ceil(MISSILE_TUNING.speed*dt/6)),stepDt=dt/steps;
      for(let i=0;i<steps&&!m.done;i++){
        const p=this.s.player.body;
        if(!m.locked&&Math.hypot(p.center.x-m.x,p.center.y-m.y)<=MISSILE_TUNING.lockDistance){m.locked=true;this.e.log('missile-trajectory-locked',{index:m.index,castId:a.castId,x:m.x,y:m.y});}
        if(!m.locked)m.angle=steerMissile(m.angle,Math.atan2(p.center.y-m.y,p.center.x-m.x),stepDt);
        const distance=MISSILE_TUNING.speed*stepDt,nx=m.x+Math.cos(m.angle)*distance,ny=m.y+Math.sin(m.angle)*distance;
        let terrain=null;
        for(const rect of this.s.arena.solidRects){const t=segmentRectFraction(m.x,m.y,nx,ny,rect,6);if(t!==null&&(terrain===null||t<terrain))terrain=t;}
        const hit=segmentRectFraction(m.x,m.y,nx,ny,[p.left,p.top,p.right-p.left,p.bottom-p.top],10);
        const blocked=terrain!==null&&(hit===null||terrain<=hit),fraction=blocked?terrain:hit??1;
        if(distance>0)notifyBossAttack(this.s,{source:'boss',castId:a.castId,attackId:`missile-${m.index}`,geometry:{type:'line',x1:m.x,y1:m.y,x2:m.x+(nx-m.x)*fraction,y2:m.y+(ny-m.y)*fraction,radius:10,occlusion:{origin:[m.x,m.y],rows:'solid'}}});
        m.x+=(nx-m.x)*fraction;m.y+=(ny-m.y)*fraction;m.travel+=distance*fraction;
        if(blocked){m.done=true;this.s.facilities?.damageTerrain(m.x,m.y,150,a.castId);this.e.log('missile-blocked',{index:m.index,castId:a.castId});}
        else if(hit!==null){m.done=true;this.contact('Missile');if(!this.action)return;}
        else if(m.travel>MISSILE_TUNING.range)m.done=true;
      }
      m.sprite.setPosition(m.x,m.y).setRotation(m.angle);if(m.done)m.sprite.destroy();
    }
    if((a.viewStopped||a.fired===MISSILE_TUNING.count)&&a.missiles.every(m=>m.done))this.finish();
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


