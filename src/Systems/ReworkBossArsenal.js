import TerrainCurrentPath from './TerrainCurrentPath.js';

export default class ReworkBossArsenal {
  constructor(pressure) {
    this.owner=pressure;this.e=pressure.e;this.s=pressure.scene;this.action=null;this.objects=[];
    this.ready={missiles:6500,current:15000,slaughter:24000};
    this.fx=this.s.add.graphics().setDepth(46);
    const texture=this.s.textures.get('rework_arsenal'),image=texture.getSourceImage(),w=image.width,h=image.height;
    // Crop the effect atlas at runtime; the original generated PNG stays intact.
    for(const [name,x,y,rw,rh] of [['cannon',0,.14,.5,.23],['missile',.5,.17,.5,.20],['current',0,.64,.5,.23],['slash',.60,.49,.40,.49]]){
      if(!texture.has(name))texture.add(name,0,Math.floor(w*x),Math.floor(h*y),Math.floor(w*rw),Math.floor(h*rh));
    }
    const animated=this.s.textures.get('rework_projectile_frames'),source=animated.getSourceImage();
    const cellW=source.width/4,cellH=source.height/2;
    for(const [row,name,y,height] of [[0,'missile',.29,.42],[1,'current',.20,.60]]){
      for(let i=0;i<4;i++){
        const frame=`${name}_${i}`;
        if(!animated.has(frame))animated.add(frame,0,Math.floor((i+.035)*cellW),Math.floor((row+y)*cellH),Math.floor(cellW*.93),Math.floor(cellH*height));
      }
      const key=`rework_${name}_loop`;
      if(!this.s.anims.exists(key))this.s.anims.create({key,frames:Array.from({length:4},(_,i)=>({key:'rework_projectile_frames',frame:`${name}_${i}`})),frameRate:name==='missile'?20:14,repeat:-1});
    }
    this.cannon=this.s.add.sprite(0,0,'rework_arsenal','cannon').setDepth(52).setVisible(false);
    if(!this.s.anims.exists('pathbreaker_arc_loop'))this.s.anims.create({key:'pathbreaker_arc_loop',frames:this.s.anims.generateFrameNumbers('pathbreaker_energy',{start:0,end:7}),frameRate:16,repeat:-1});
  }
  sprite(frame,x,y,width,height) {
    if(frame==='current'){
      const sprite=this.s.add.sprite(x,y,'pathbreaker_energy',0).setDisplaySize(112,80).setOrigin(.5,.72).setDepth(48).play('pathbreaker_arc_loop');this.objects.push(sprite);return sprite;
    }
    const animated=frame==='missile'||frame==='current';
    const sprite=this.s.add.sprite(x,y,animated?'rework_projectile_frames':'rework_arsenal',animated?`${frame}_0`:frame).setDisplaySize(width,height).setDepth(48);
    if(animated)sprite.play(`rework_${frame}_loop`);
    this.objects.push(sprite);return sprite;
  }
  solid(x,y) {return this.s.arena.solidRects.some(([rx,ry,w,h])=>x>=rx&&x<=rx+w&&y>=ry&&y<=ry+h);}
  hitPoint(x,y,radius=12) {
    const p=this.s.player.body;
    return Math.hypot(x-Phaser.Math.Clamp(x,p.left,p.right),y-Phaser.Math.Clamp(y,p.top,p.bottom))<=radius;
  }
  contact(source,canParry=true) {
    const e=this.e;
    if(this.s.playerController.blinkAbility.isBlinking){e.log('arsenal-evade',{attack:source});return;}
    if(canParry&&e.clock>=e.parryStart+50&&e.clock<=e.parryUntil){this.owner.cancel('parried');e.parrySuccess();}
    else e.hurt(source);
  }
  choose(distance) {
    if(!this.e.canBossAttack())return null;
    if(distance>1250)return null;
    const b=this.s.boss.body,p=this.s.player.body;
    if(!this.owner.clearLine(b.center,p.center))return null;
    const grounded=this.s.arena.allRects.some(([x,y,w])=>b.center.x>=x&&b.center.x<=x+w&&y>=b.bottom-8&&y<=b.bottom+24);
    return Object.keys(this.ready).filter(k=>this.e.clock>=this.ready[k]&&(k!=='slaughter'||distance<800)&&(k!=='current'||grounded)).sort((a,b)=>this.ready[a]-this.ready[b])[0]||null;
  }
  start(kind) {
    if(!this.e.canBossAttack())return false;
    const e=this.e,b=this.s.boss.body,p=this.s.player.body;
    this.action={kind,at:e.clock,stage:'warning',angle:Math.atan2(p.center.y-(b.center.y-18),p.center.x-b.center.x),fired:0,missiles:[],currents:[],strikes:[],dir:p.center.x>b.center.x?1:-1};
    if(kind==='slaughter'){this.action.slashDir=this.s.player.flipX?-1:1;this.action.strikeCount=10;}
    this.ready[kind]=e.clock+({missiles:19000,current:22000,slaughter:28000}[kind]);
    b.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
    if(kind==='current'){
      this.s.boss.anims.stop();this.s.boss.setFlipX(this.action.dir<0).setVisible(false);
      this.currentPose=this.s.add.sprite(this.s.boss.x,this.s.boss.y,'blue_pathbreaker_original',0).setScale(this.s.boss.scaleX,this.s.boss.scaleY).setFlipX(this.s.boss.flipX).setDepth(this.s.boss.depth);
      this.currentPose.setOrigin((this.s.boss.displayOriginX+16)/128,(this.s.boss.displayOriginY+16)/128);
      this.objects.push(this.currentPose);
      this.currentChannel=this.s.add.sprite(0,0,'pathbreaker_energy',8).setOrigin(.5,0).setDepth(49).setVisible(false);
      this.currentBurst=this.s.add.sprite(0,0,'pathbreaker_energy',16).setOrigin(.5,.77).setDisplaySize(104,80).setDepth(49).setVisible(false);
      this.objects.push(this.currentChannel,this.currentBurst);
    }
    e.log('arsenal-warning',{attack:kind});
    e.say({missiles:'MISSILE SALVO — direction locked. Leave the firing lane or parry a missile.',current:'PATHBREAKER — electric current follows surfaces. Jump or use another layer.',slaughter:'SLAUGHTER — 10 alternating slashes from behind. Dodge each locked slash or parry.'}[kind]);
    e.sound('destruction_charge_clean');
  }
  cancel(reason) {
    if(this.action)this.e.log('arsenal-cancelled',{attack:this.action.kind,reason});
    this.restoreCurrentPose();
    this.action=null;this.objects.forEach(o=>o.destroy());this.objects=[];this.fx.clear();this.cannon.setVisible(false);
  }
  restoreCurrentPose(){
    if(!this.currentPose)return;
    this.currentPose.destroy();this.currentPose=null;this.s.boss.setVisible(true).play('blue_idle_anim',true);
    this.currentChannel?.setVisible(false);this.currentBurst?.setVisible(false);
  }
  blueSourcePoint(x,y){
    const boss=this.s.boss;
    return {x:boss.x+((boss.flipX?96-x:x)-boss.displayOriginX)*boss.scaleX,y:boss.y+(y-boss.displayOriginY)*boss.scaleY};
  }
  finish() {
    const kind=this.action.kind;this.cancel('complete');this.e.log('arsenal-ended',{attack:kind});
    this.e.nextAttack=this.e.clock+1100;this.s.boss.play('blue_idle_anim',true);
  }
  stopForView() {
    const a=this.action;if(!a||a.viewStopped)return;
    a.viewStopped=true;this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1000);
    const remains=a.kind==='missiles'?a.missiles.some(m=>!m.done):a.kind==='current'?a.currents.some(c=>!c.done):false;
    if(!remains){this.cancel('boss outside combat view');return;}
    this.e.log('arsenal-view-stopped',{attack:a.kind,released:a.fired});
    this.restoreCurrentPose();this.cannon.setVisible(false);this.fx.clear();
  }
  update(delta) {
    if(!this.action)return false;
    if(!this.e.canBossAttack())this.stopForView();
    if(!this.action)return false;
    const a=this.action,e=this.e,b=this.s.boss.body,age=e.clock-a.at,dt=Math.min(delta,50)/1000;
    if(a.viewStopped){
      // Re-entry cannot resume a half-fired salvo or skip its original warning.
      if(a.kind==='missiles')this.updateMissiles(a,age,dt);
      if(a.kind==='current')this.updateCurrent(a,age,dt);
      if(!e.result&&e.clock>=e.stunUntil)this.s.bossTraversal.update(delta);
      this.objects=this.objects.filter(o=>o.active);return true;
    }
    b.setVelocity(0,0);this.fx.clear();
    this.s.bossTraversal.cue.setPosition(b.center.x,b.top-18).setText({missiles:'DESTRUCTION SALVO',current:'PATHBREAKER',slaughter:'ANNIHILATION SLAUGHTER'}[a.kind]);
    if(a.kind==='missiles')this.updateMissiles(a,age,dt);
    if(a.kind==='current')this.updateCurrent(a,age,dt);
    if(a.kind==='slaughter')this.updateSlaughter(a,age);
    this.objects=this.objects.filter(o=>o.active);
    return true;
  }
  updateMissiles(a,age,dt) {
    const b=this.s.boss.body,x=b.center.x+Math.cos(a.angle)*38,y=b.center.y-18;
    const transform=Math.min(1,age/650);
    if(!a.viewStopped){this.cannon.setVisible(true).setPosition(x,y).setRotation(a.angle).setDisplaySize(40+80*transform,28+18*transform);this.s.boss.setFlipX(Math.cos(a.angle)<0);}
    if(age<1100&&!a.viewStopped){
      this.fx.lineStyle(3,0xffbf76,.75).lineBetween(x,y,x+Math.cos(a.angle)*1500,y+Math.sin(a.angle)*1500);return;
    }
    a.stage='fire';
    while(!a.viewStopped&&a.fired<18&&age>=1100+a.fired*85){
      const angle=a.angle+(a.fired%3-1)*0.035,px=x+Math.cos(a.angle)*66,py=y+Math.sin(a.angle)*66;
      a.missiles.push({x:px,y:py,dx:Math.cos(angle),dy:Math.sin(angle),travel:0,sprite:this.sprite('missile',px,py,62,25).setRotation(angle)});
      a.fired++;this.e.log('missile-fired',{index:a.fired});if(a.fired%3===1)this.e.sound('destruction_fire_clean');
      this.cannon.setX(x-Math.cos(a.angle)*7);
    }
    for(const m of a.missiles){
      if(m.done)continue;const distance=920*dt,steps=Math.ceil(distance/6);
      for(let i=0;i<steps&&!m.done;i++){
        m.x+=m.dx*distance/steps;m.y+=m.dy*distance/steps;m.travel+=distance/steps;
        if(this.solid(m.x,m.y)){m.done=true;this.s.facilities?.damageTerrain(m.x,m.y,150);this.e.log('missile-blocked');}
        else if(this.hitPoint(m.x,m.y,10)){m.done=true;this.contact('Missile');if(!this.action)return;}
        else if(m.travel>1600)m.done=true;
      }
      m.sprite.setPosition(m.x,m.y);if(m.done)m.sprite.destroy();
    }
    if((a.viewStopped||age>3100)&&a.missiles.every(m=>m.done))this.finish();
  }
  updateCurrent(a,age,dt) {
    const b=this.s.boss.body;
    if(!a.path){
      const injectionX=this.blueSourcePoint(60,96).x;
      a.path=new TerrainCurrentPath(this.s.localCurrentTerrain?.(injectionX,b.bottom)||this.s.arena.allRects,a.dir);a.start=a.path.startBelow(injectionX,b.bottom);
      if(!a.start||Math.abs(a.start.edge.y1-b.bottom)>24){this.e.log('current-no-surface');this.finish();return;}
    }
    if(this.currentPose){
      // Hold the extended arm, snap down in two short cels, then recoil once.
      const frame=age<120?0:age<300?1:age<650?2:age<700?3:age<750?4:age<860?5:age<950?6:age<1250?7:age<1750?((age-1250)%230<60?6:7):age<1900?8:age<2050?9:10;
      if(age>=950&&!a.injected){a.injected=true;this.s.cameras.main.shake(80,.0015);this.e.log('current-injection-impact');}
      this.currentPose.setPosition(this.s.boss.x,this.s.boss.y).setOrigin((this.s.boss.displayOriginX+16)/128,(this.s.boss.displayOriginY+16)/128).setFrame(frame);
      if(age>=2200)this.restoreCurrentPose();
      else if(age>=650&&age<1850){
        const pulse=Math.floor(age/65);
        // Authored emitter coordinates match the independent pixel drawings.
        const tips=[[68,51],[72,51],[79,51],[74,63],[66,74],[60,79],[61,78],[59,79],[70,67],[72,53],[68,51]];
        const tip=this.blueSourcePoint(...tips[frame]);
        if(age>=900){
          const ground={x:a.start.x,y:a.start.y+10},dx=ground.x-tip.x,dy=ground.y-tip.y;
          this.currentChannel.setVisible(true).setPosition(tip.x,tip.y).setFrame(8+pulse%8).setDisplaySize(56,Math.hypot(dx,dy)).setRotation(Math.atan2(dy,dx)-Math.PI/2);
          this.currentBurst.setVisible(true).setPosition(ground.x,ground.y).setFrame(16+pulse%8);
        }

      }
    }
    if(age<1250&&!a.viewStopped){
      this.fx.lineStyle(2,0x8efaff,.4+age/2200).strokeEllipse(a.start.x,a.start.y+10,48,14);return;
    }
    a.stage='active';
    while(!a.viewStopped&&a.fired<3&&age>=1250+a.fired*230){
      const cursor={...a.start};a.currents.push({cursor,sprite:this.sprite('current',cursor.x,cursor.y,82,37),born:this.e.clock});
      a.fired++;this.e.log('current-emitted',{index:a.fired});this.e.sound('tree_barrier_raise_clean');
    }
    for(const c of a.currents){
      if(c.done)continue;
      const before=c.cursor.corners;
      c.done=!a.path.advance(c.cursor,145*dt)||this.e.clock-c.born>6500;
      const q=c.cursor,n=q.edge;
      const inside=(x,y)=>this.s.arena.allRects.some(([rx,ry,w,h])=>x>rx&&x<rx+w&&y>ry&&y<ry+h);
      if(inside(q.x,q.y)||!inside(q.x+n.nx*11+n.dx*.1,q.y+n.ny*11+n.dy*.1)){c.done=true;this.e.log('current-lost-surface');}
      if(c.cursor.corners>before)this.e.log('current-corner',{x:c.cursor.x,y:c.cursor.y});
      c.sprite.setPosition(c.cursor.x,c.cursor.y).setRotation(Math.atan2(-c.cursor.edge.nx,c.cursor.edge.ny)).setFlipX(a.dir<0);
      c.sprite.setAlpha(1);
      if(this.hitPoint(c.cursor.x,c.cursor.y,22)){c.done=true;this.contact('Ground current',false);if(!this.action)return;}
      if(c.done)c.sprite.destroy();
    }
    if((a.viewStopped||a.fired===3)&&a.currents.every(c=>c.done))this.finish();
  }
  prepareStrike(a,index) {
    const p=this.s.player.body,dir=a.slashDir,sy=p.bottom-100;
    let sx=p.center.x-dir*170,ex=p.center.x+dir*105;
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
    const mech=this.s.add.sprite(sx,sy,purple?'purple_melee_original':'green_melee_original',0).setScale(2.0).setFlipX(facing<0).setDepth(49);
    this.objects.push(mech);
    const strike={index,sx,ex:clearX,sy,facing,color,mech,previous:sx,ghosts:[]};
    this.e.log('slash-lock',{index,unit:purple?'purple':'green',x:p.center.x,sx,ex:clearX,dir});return strike;
  }
  updateSlaughter(a,age) {
    if(age<1100){
      const b=this.s.boss.body;
      for(let i=0;i<a.strikeCount;i++)this.fx.fillStyle(i%2?0x8cff92:0xdb9aff).fillRect(b.center.x-95+i*20,b.top-50,14,10);
      return;
    }
    const sequenceAge=age-1100,index=Math.min(a.strikeCount-1,Math.floor(sequenceAge/460));
    while(a.strikes.length<=index)a.strikes.push(this.prepareStrike(a,a.strikes.length));
    for(const strike of a.strikes){
      if(strike.skipped)continue;const t=sequenceAge-strike.index*460;
      // Explicit key poses follow encounter time, so map pause freezes the exact pose.
      const pose=t<220?Math.min(2,Math.floor(t/74)):t<310?3+Math.min(2,Math.floor((t-220)/30)):t<385?6:7;
      strike.mech.setFrame(pose);
      if(t<220){
        this.fx.lineStyle(3,strike.color,.9).lineBetween(strike.sx,strike.sy+55,strike.ex,strike.sy+55);
        strike.mech.setAlpha(.55+t/550);continue;
      }
      if(!strike.slash){
        strike.slash=this.sprite('slash',strike.sx,strike.sy-35,220,270).setTint(strike.color).setFlipX(strike.facing<0);
        // Weapon articulation uses source-pixel frames; the energy arc stays separate.
        this.e.log('slash-strike',{index:strike.index,unit:strike.index%2?'green':'purple'});this.e.sound('destruction_fire_clean');
      }
      const progress=Math.min(1,(t-220)/90),x=Phaser.Math.Linear(strike.sx,strike.ex,progress);
      strike.mech.setPosition(x,strike.sy);strike.slash.setPosition(x+strike.facing*36,strike.sy-35);
      strike.slash.setRotation(strike.facing*(progress-.5)*1.1);
      if(t<310)strike.mech.setAlpha(1);
      // Capture the actual articulated silhouette along the lunge, not a recolored substitute.
      while(strike.ghosts.length<3&&progress>=[.15,.45,.75][strike.ghosts.length]){
        const fraction=[.15,.45,.75][strike.ghosts.length];
        const ghost=this.s.add.sprite(Phaser.Math.Linear(strike.sx,strike.ex,fraction),strike.sy,strike.mech.texture.key,3+strike.ghosts.length)
          .setScale(2).setFlipX(strike.facing<0).setDepth(48).setAlpha(.32);
        strike.ghosts.push({sprite:ghost,at:220+fraction*90});this.objects.push(ghost);
      }
      for(const ghost of strike.ghosts){
        if(!ghost.sprite.active)continue;
        const opacity=.32*Math.max(0,1-(t-ghost.at)/150);
        ghost.sprite.setAlpha(opacity);if(opacity===0)ghost.sprite.destroy();
      }
      if(!strike.hit&&t<340){
        const p=this.s.player.body,line=new Phaser.Geom.Line(strike.previous,strike.sy+55,x+strike.facing*40,strike.sy+55);
        if(Phaser.Geom.Intersects.LineToRectangle(line,new Phaser.Geom.Rectangle(p.x-12,p.y-22,p.width+24,p.height+44))){strike.hit=true;this.contact('Slaughter');if(!this.action)return;}
      }
      strike.previous=x;
      if(t>=310){
        const alpha=Math.max(0,1-(t-310)/150);strike.mech.setAlpha(alpha*.6);strike.slash.setAlpha(alpha);
        // Fading original silhouette, with the same proportions and palette, is the afterimage.
        if(t>=460){strike.mech.setVisible(false);strike.slash.setVisible(false);}
      }
    }
    if(sequenceAge>=a.strikeCount*460+260)this.finish();
  }
}
