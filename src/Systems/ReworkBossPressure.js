import ReworkBossArsenal from './ReworkBossArsenal.js';
// P4 adaptations: one committed action at a time, using the encounter's pausable clock.
export default class ReworkBossPressure {
  constructor(encounter) {
    this.e=encounter;this.scene=encounter.scene;this.action=null;
    this.nextScare=2500;this.nextGravity=8500;
    this.fx=this.scene.add.graphics().setDepth(44);
    this.label=this.scene.add.text(0,0,'',{fontFamily:'monospace',fontSize:'19px',color:'#e1d4ff',stroke:'#111927',strokeThickness:5}).setOrigin(0.5,1).setDepth(5101);
    this.arsenal=new ReworkBossArsenal(this);
  }
  clearLine(a,b) {
    const line=new Phaser.Geom.Line(a.x,a.y,b.x,b.y);
    return !this.scene.arena.solidRects.some(([x,y,w,h])=>Phaser.Geom.Intersects.LineToRectangle(line,new Phaser.Geom.Rectangle(x,y,w,h)));
  }
  cancel(reason='interrupted') {
    this.arsenal.cancel(reason);
    if(this.action)this.e.log('pressure-cancelled',{attack:this.action.kind,reason});
    this.action=null;this.fx.clear();this.label.setVisible(false);this.scene.boss.setVelocity(0,0);
  }
  start(kind) {
    if(!this.e.canBossAttack())return false;
    const e=this.e,b=this.scene.boss.body,p=this.scene.player.body;
    const dir=p.center.x>b.center.x?1:-1;
    this.action={kind,at:e.clock,x:p.center.x,y:p.center.y,dir,startX:b.center.x,startY:b.center.y,
      distance:Math.min(560,Math.abs(p.center.x-b.center.x)+96),stage:'warning',grounded:this.scene.bossTraversal.hasGroundSupport()};
    if(kind==='scare')this.nextScare=e.clock+11500;else this.nextGravity=e.clock+16000;
    this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.fx.clear();
    this.scene.boss.setFlipX(dir<0);this.scene.boss.play('boss_walk_attack_anim',true);
    e.log('pressure-warning',{attack:kind,x:this.action.x,y:this.action.y});
    e.say(kind==='scare'?'RUSH LOCKED — dodge or parry contact. The guardian stops at walls.':'GRAVITY LOCK — leave the violet ring before activation. Dash / Blink remain available.');
    e.sound(kind==='scare'?'destruction_charge_clean':'tree_barrier_raise_clean');
  }
  update(delta) {
    const e=this.e,s=this.scene,b=s.boss.body,p=s.player.body;
    if(e.result){this.cancel('encounter ended');return false;}
    if(e.clock<e.stunUntil){if(this.action||this.arsenal.action)this.cancel('stagger');return false;}
    if(!e.canBossAttack()){
      if(this.action){
        e.log('pressure-cancelled',{attack:this.action.kind,reason:'boss outside combat view'});
        this.action=null;this.fx.clear();this.label.setVisible(false);s.boss.setVelocity(0,0);e.nextAttack=Math.max(e.nextAttack,e.clock+1000);
      }
      // The arsenal retires unreleased rounds, but advances existing projectiles.
      return this.arsenal.update(delta);
    }
    if(this.arsenal.action)return this.arsenal.update(delta);
    if(!this.action){
      if(e.action||e.clock<e.nextAttack)return false;
      const distance=Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y);
      const next=this.arsenal.choose(distance);
      if(next){this.arsenal.start(next);return this.arsenal.update(delta);}
      if(e.clock>=this.nextGravity&&distance<700&&this.clearLine(b.center,p.center))this.start('gravity');
      else if(e.clock>=this.nextScare&&distance>270&&distance<850&&Math.abs(p.center.y-b.center.y)<120&&this.clearLine(b.center,p.center))this.start('scare');
      else return false;
    }
    const a=this.action,age=e.clock-a.at,dt=Math.min(delta,50)/1000;
    b.setVelocity(0,0);s.bossTraversal.fx.clear();
    if(a.kind==='scare'){
      if(age>=900&&a.stage==='warning'){
        a.stage='rush';a.rushAt=e.clock;a.previousX=b.x;e.log('pressure-active',{attack:a.kind});
        s.boss.play('boss_walk_anim',true);e.sound('destruction_fire_clean');
      }
      if(a.stage==='rush'){
        const swept={x:Math.min(a.previousX,b.x),y:b.y,width:b.width+Math.abs(b.x-a.previousX),height:b.height};
        a.previousX=b.x;
        if(!a.hit&&swept.x<p.right&&swept.x+swept.width>p.x&&swept.y<p.bottom&&swept.y+swept.height>p.y){
          a.hit=true;
          if(e.clock>=e.parryStart+50&&e.clock<=e.parryUntil){
            this.cancel('parried');e.parrySuccess();return true;
          }else if(s.playerController.blinkAbility.isBlinking)e.log('rush-evaded');
          else {e.hurt('Rush');e.log('rush-contact');}
          if(e.result)return true;
        }
        const remaining=a.distance-Math.abs(b.center.x-a.startX),step=Math.min((this.rushSpeed??720)*dt,Math.max(0,remaining));
        const next={x:b.center.x+a.dir*step,y:b.center.y};
        const support=!a.grounded||s.arena.allRects.some(([x,y,w])=>next.x>=x&&next.x<=x+w&&y-b.bottom>=-2&&y-b.bottom<=40);
        if(remaining<3||!support||!s.bossTraversal.planner.clearSegment(b.center,next)||e.clock-a.rushAt>850){
          a.stage='recover';a.recoverAt=e.clock;
          e.log('scare-stopped',{blocked:remaining>=3,x:b.center.x});
          s.boss.play('blue_idle_anim',true);
        }else b.setVelocityX(a.dir*step/Math.max(dt,0.001));
      }
      if(a.stage==='recover'&&e.clock-a.recoverAt>=650)this.finish();
    }else{
      if(age>=1600&&a.stage==='warning'){
        a.stage='field';e.log('pressure-active',{attack:a.kind});s.boss.play('p3_boss_fire',false);
        e.sound('tree_barrier_raise_clean');
      }
      if(a.stage==='field'){
        const dx=a.x-p.center.x,dy=a.y-p.center.y,d=Math.hypot(dx,dy);
        if(d>6&&d<260&&this.clearLine(a,p.center)&&!s.playerController.directionalDash.isDashing&&!s.playerController.blinkAbility.isBlinking){
          const strength=150*(1-d/520);
          p.setVelocityX(p.velocity.x+dx/d*strength);
          if(!s.playerIsClimbing)p.setVelocityY(Phaser.Math.Clamp(p.velocity.y+dy/d*220*dt,-750,820));
        }
        if(age>=4800){a.stage='recover';a.recoverAt=e.clock;s.boss.play('blue_idle_anim',true);}
      }
      if(a.stage==='recover'&&e.clock-a.recoverAt>=650)this.finish();
    }
    this.draw();return true;
  }
  finish() {
    this.e.log('pressure-ended',{attack:this.action.kind});
    this.action=null;this.scene.boss.setVelocity(0,0);this.e.nextAttack=this.e.clock+1100;
    this.fx.clear();this.label.setVisible(false);
  }
  draw() {
    const g=this.fx,a=this.action;g.clear();this.label.setVisible(Boolean(a));if(!a)return;
    const b=this.scene.boss.body,age=this.e.clock-a.at;
    this.scene.bossTraversal.cue.setPosition(b.center.x,b.top-16).setText(a.kind==='scare'?'RUSH / '+a.stage.toUpperCase():'GRAVITY / '+a.stage.toUpperCase());
    if(a.kind==='scare'){
      this.label.setVisible(false);
      if(a.stage==='warning'){
        const end=a.startX+a.dir*a.distance;
        g.lineStyle(4,0x79e5ff,0.65).lineBetween(a.startX,a.startY,end,a.startY);
        g.lineStyle(3,0xffffff).strokeCircle(end,a.startY,18);
      }else if(a.stage==='rush'){
        for(let i=1;i<=4;i++)g.lineStyle(5,0x79e5ff,0.5/i).strokeRect(b.x-a.dir*i*24,b.y+12,b.width,b.height-24);
      }
    }else{
      this.label.setPosition(a.x,a.y-274).setText(a.stage==='warning'?'GRAVITY — MOVE OUT':a.stage==='field'?'GRAVITY ACTIVE':'FIELD RELEASED');
      if(a.stage==='recover')return;
      const active=a.stage==='field';
      g.fillStyle(0x784ae0,active?0.16:0.06).fillCircle(a.x,a.y,260);
      g.lineStyle(active?6:3,active?0xc5a0ff:0xa684e8,0.9).strokeCircle(a.x,a.y,260);
      g.lineStyle(2,0xffffff,0.65).strokeCircle(a.x,a.y,active?22:22+238*Math.min(1,age/1600));
      if(active)for(let i=0;i<9;i++){
        const angle=age*0.002+i*Math.PI*2/9,r=55+(age*0.09+i*24)%185;
        g.lineStyle(4,0xd5bbff,0.8).lineBetween(a.x+Math.cos(angle)*r,a.y+Math.sin(angle)*r,a.x+Math.cos(angle+0.16)*(r-20),a.y+Math.sin(angle+0.16)*(r-20));
      }
    }
  }
}
