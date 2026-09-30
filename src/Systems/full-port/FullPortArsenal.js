import MissileTargetWindow from '../vfx/MissileTargetWindow.js';
import ReworkBossArsenal from '../ReworkBossArsenal.js';

export const PHANTOM_COUNT=6, PHANTOM_INTERVAL=700;
// Prototype tuning, not approved design constants.
export const MISSILE_TUNING={count:16,interval:80,speed:920,turnRate:Math.PI,lockDistance:500,range:2200,warningMs:1400,boostDistance:120};
export const MISSILE_FAN_DEGREES=[-65,45,-25,8,-45,65,-8,25];
export function missileLaunchPose(body,action,index){
  const forward=action.dir<0?Math.PI:0;
  const aim=Math.atan2(Math.sin(action.angle-forward),Math.cos(action.angle-forward));
  const angle=forward+Math.max(-Math.PI/9,Math.min(Math.PI/9,aim))+MISSILE_FAN_DEGREES[index%MISSILE_FAN_DEGREES.length]*Math.PI/180;
  return {angle,x:body.center.x+action.dir*((body.width||100)*.45+30),y:body.center.y-(body.height||200)*.2+(index%3-1)*20};
}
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

export default class FullPortArsenal extends ReworkBossArsenal {
  constructor(owner){super(owner);delete this.ready.current;this.castSerial=0;}
  start(kind){
    if(!['missiles','slaughter'].includes(kind)||!this.e.canBossAttack())return false;
    const e=this.e,b=this.s.boss.body,p=this.s.player.body;
    this.action={kind,at:e.clock,castId:`arsenal-${kind}-${++this.castSerial}`,stage:'warning',warningMs:kind==='missiles'?MISSILE_TUNING.warningMs:1100,angle:Math.atan2(p.center.y-(b.center.y-18),p.center.x-b.center.x),fired:0,missiles:[],currents:[],strikes:[],dir:p.center.x>b.center.x?1:-1};
    if(kind==='slaughter'){this.action.slashDir=this.s.player.flipX?-1:1;this.action.strikeCount=PHANTOM_COUNT;}
    this.ready[kind]=e.clock+(kind==='missiles'?19000:28000);
    b.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
    e.log('arsenal-warning',{attack:kind,castId:this.action.castId});
    e.say(kind==='slaughter'?'PHANTOM ASSAULT — 6 locked-direction slashes. Parry blocks only one slash.':'导弹群来袭：分散射出后追踪，接近后锁定；移动、掩体或格挡躲避。');
    if(kind==='missiles')this.s.vfx?.play('missile.charge',{castId:this.action.castId,action:this.action,arsenal:this,x:b.center.x,y:b.center.y-18});
    e.sound('destruction_charge_clean');return true;
  }
  cancel(reason){
    const castId=this.action?.castId;this.s.vfx?.play('missile.cancel',{castId});super.cancel(reason);
    if(castId)this.e.damage?.clearCast(castId);
  }
  contact(source,canParry=true){
    const e=this.e,a=this.action;
    if(this.s.playerController.blinkAbility.isBlinking){e.log('arsenal-evade',{attack:source});return;}
    if(canParry&&e.clock>=e.parryStart+50&&e.clock<=e.parryUntil){
      e.log('arsenal-projectile-parried',{attack:source,castId:a?.castId});e.parrySuccess({phantom:true});return;
    }
    e.hurt(source,{amount:source==='Slaughter'?90:60,castId:a?.castId,cap:source==='Slaughter'?540:480});
  }
  updateMissiles(a,age,dt){
    const b=this.s.boss.body,x=b.center.x+Math.cos(a.angle)*38,y=b.center.y-18;
    const transform=Math.min(1,age/650);
    if(!a.viewStopped){this.cannon.setVisible(true).setPosition(x,y).setRotation(a.angle).setDisplaySize(40+80*transform,28+18*transform);this.s.boss.setFlipX(Math.cos(a.angle)<0);}
    if(age<MISSILE_TUNING.warningMs&&!a.viewStopped){
      const p=this.s.player.body.center;
      if(!a.targetWindow){a.targetWindow=new MissileTargetWindow(this.s);this.objects.push(...a.targetWindow.objects);}
      a.targetWindow.update(p,age);
      return;
    }
    a.targetWindow?.hide();
    a.stage='fire';
    while(!a.viewStopped&&a.fired<MISSILE_TUNING.count&&age>=MISSILE_TUNING.warningMs+a.fired*MISSILE_TUNING.interval){
      const {angle,x:px,y:py}=missileLaunchPose(b,a,a.fired);
      a.missiles.push({index:a.fired+1,x:px,y:py,angle,locked:false,boostRemaining:MISSILE_TUNING.boostDistance,travel:0,sprite:this.sprite('missile',px,py,62,25).setRotation(angle)});
      this.s.vfx?.play('missile.launch',{castId:a.castId,missile:a.missiles[a.missiles.length-1],x:px,y:py,angle});
      a.fired++;this.e.log('missile-fired',{index:a.fired,castId:a.castId,angle,x:px,y:py});if(a.fired%3===1)this.e.sound('destruction_fire_clean');
      this.cannon.setX(x-Math.cos(a.angle)*7);
    }
    for(const m of a.missiles){
      if(m.done)continue;
      const steps=Math.max(1,Math.ceil(MISSILE_TUNING.speed*dt/6)),stepDt=dt/steps;
      for(let i=0;i<steps&&!m.done;i++){
        const p=this.s.player.body;
        const target=Math.atan2(p.center.y-m.y,p.center.x-m.x),boosting=(m.boostRemaining||0)>0;
        const alignment=Math.abs(Math.atan2(Math.sin(target-m.angle),Math.cos(target-m.angle)));
        // Finish the outward burst before guidance; do not lock an outward-facing round.
        if(!boosting&&!m.locked&&alignment<=Math.PI/12&&Math.hypot(p.center.x-m.x,p.center.y-m.y)<=MISSILE_TUNING.lockDistance){m.locked=true;this.e.log('missile-trajectory-locked',{index:m.index,castId:a.castId,x:m.x,y:m.y});}
        if(!boosting&&!m.locked)m.angle=steerMissile(m.angle,target,stepDt);
        const distance=MISSILE_TUNING.speed*stepDt,nx=m.x+Math.cos(m.angle)*distance,ny=m.y+Math.sin(m.angle)*distance;
        let terrain=null;
        for(const rect of this.s.arena.solidRects){const t=segmentRectFraction(m.x,m.y,nx,ny,rect,6);if(t!==null&&(terrain===null||t<terrain))terrain=t;}
        const hit=segmentRectFraction(m.x,m.y,nx,ny,[p.left,p.top,p.right-p.left,p.bottom-p.top],10);
        const blocked=terrain!==null&&(hit===null||terrain<=hit),fraction=blocked?terrain:hit??1;
        m.x+=(nx-m.x)*fraction;m.y+=(ny-m.y)*fraction;m.travel+=distance*fraction;m.boostRemaining=Math.max(0,(m.boostRemaining||0)-distance*fraction);
        if(blocked){m.done=true;this.s.facilities?.damageTerrain(m.x,m.y,150);this.e.log('missile-blocked',{index:m.index,castId:a.castId});}
        else if(hit!==null){m.done=true;this.contact('Missile');if(!this.action)return;}
        else if(m.travel>MISSILE_TUNING.range)m.done=true;
      }
      this.s.vfx?.play('missile.flight',{castId:a.castId,missile:m,range:MISSILE_TUNING.range});
      m.sprite.setPosition(m.x,m.y).setRotation(m.angle);if(m.done)m.sprite.destroy();
    }
    if((a.viewStopped||a.fired===MISSILE_TUNING.count)&&a.missiles.every(m=>m.done))this.finish();
  }
  prepareStrike(a,index) {
    const p=this.s.player.body,dir=a.slashDir,sy=p.bottom-this.s.boss.body.height/2;
    let sx=p.center.x-dir*102,ex=p.center.x+dir*63;
    // Spawn only with room for a whole mech; stop the slash before any blocking structure.
    if(!this.s.bossTraversal.planner.clearAt(sx,sy)){
      this.e.log('slash-no-space',{index,dir});return {skipped:true,index};
    }
    const facing=ex>sx?1:-1;let clearX=sx;
    for(let x=sx;facing*(ex-x)>0;x+=facing*6){
      if(!this.s.bossTraversal.planner.clearAt(x,sy))break;clearX=x;
    }
    const purple=index%2===0,color=purple?0xdb9aff:0x8cff92;
    // 128px canvas adds 16px padding around the original 96px sprite on all sides.
    // Same center, source-pixel scale and original machine parts; only joints move.
    const feet=p.bottom;
    const mech=this.s.add.sprite(sx,feet,purple?'purple_melee_original':'green_melee_original',0).setOrigin(.5,112/128).setScale(25/6).setFlipX(facing<0).setDepth(49);
    this.objects.push(mech);
    const strike={index,sx,ex:clearX,sy,feet,hitY:feet-45,facing,color,mech,previous:sx,ghosts:[]};
    this.e.log('slash-lock',{index,unit:purple?'purple':'green',x:p.center.x,sx,ex:clearX,dir});return strike;
  }
  updateSlaughter(a,age) {
    if(age<1100){
      const b=this.s.boss.body;
      for(let i=0;i<a.strikeCount;i++)this.fx.fillStyle(i%2?0x8cff92:0xdb9aff).fillRect(b.center.x-95+i*20,b.top-50,14,10);
      return;
    }
    const sequenceAge=age-1100,index=Math.min(a.strikeCount-1,Math.floor(sequenceAge/PHANTOM_INTERVAL));
    while(a.strikes.length<=index)a.strikes.push(this.prepareStrike(a,a.strikes.length));
    for(const strike of a.strikes){
      if(strike.skipped)continue;const t=sequenceAge-strike.index*PHANTOM_INTERVAL;
      // Explicit key poses follow encounter time, so map pause freezes the exact pose.
      const pose=t<220?Math.min(2,Math.floor(t/74)):t<310?3+Math.min(2,Math.floor((t-220)/30)):t<385?6:7;
      strike.mech.setFrame(pose);
      if(t<220){
        this.fx.lineStyle(3,strike.color,.9).lineBetween(strike.sx,strike.hitY,strike.ex,strike.hitY);
        strike.mech.setAlpha(.55+t/550);continue;
      }
      if(!strike.slash){
        strike.slash=this.sprite('slash',strike.sx,strike.feet-200,440,520).setTint(strike.color).setFlipX(strike.facing<0);
        // Weapon articulation uses source-pixel frames; the energy arc stays separate.
        this.e.log('slash-strike',{index:strike.index,unit:strike.index%2?'green':'purple'});this.e.sound('destruction_fire_clean');
      }
      const progress=Math.min(1,(t-220)/90),x=Phaser.Math.Linear(strike.sx,strike.ex,progress);
      strike.mech.setPosition(x,strike.feet);strike.slash.setPosition(x+strike.facing*36,strike.feet-200);
      strike.slash.setRotation(strike.facing*(progress-.5)*1.1);
      if(t<310)strike.mech.setAlpha(1);
      // Capture the actual articulated silhouette along the lunge, not a recolored substitute.
      while(strike.ghosts.length<3&&progress>=[.15,.45,.75][strike.ghosts.length]){
        const fraction=[.15,.45,.75][strike.ghosts.length];
        const ghost=this.s.add.sprite(Phaser.Math.Linear(strike.sx,strike.ex,fraction),strike.feet,strike.mech.texture.key,3+strike.ghosts.length)
          .setOrigin(.5,112/128).setScale(25/6).setFlipX(strike.facing<0).setDepth(48).setAlpha(.32);
        strike.ghosts.push({sprite:ghost,at:220+fraction*90});this.objects.push(ghost);
      }
      for(const ghost of strike.ghosts){
        if(!ghost.sprite.active)continue;
        const opacity=.32*Math.max(0,1-(t-ghost.at)/150);
        ghost.sprite.setAlpha(opacity);if(opacity===0)ghost.sprite.destroy();
      }
      if(!strike.hit&&t<340){
        const p=this.s.player.body,line=new Phaser.Geom.Line(strike.previous,strike.hitY,x+strike.facing*40,strike.hitY);
        if(Phaser.Geom.Intersects.LineToRectangle(line,new Phaser.Geom.Rectangle(p.x-12,p.y-22,p.width+24,p.height+44))){strike.hit=true;this.contact('Slaughter');if(!this.action)return;}
      }
      strike.previous=x;
      if(t>=310){
        const alpha=Math.max(0,1-(t-310)/150);strike.mech.setAlpha(alpha*.6);strike.slash.setAlpha(alpha);
        // Fading original silhouette, with the same proportions and palette, is the afterimage.
        if(t>=460){strike.mech.setVisible(false);strike.slash.setVisible(false);}
      }
    }
    if(sequenceAge>=(a.strikeCount-1)*PHANTOM_INTERVAL+460)this.finish();
  }
}


