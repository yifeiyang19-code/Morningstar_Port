import BossTraversalPlanner from "./BossTraversalPlanner.js";
import {worldNow} from './full-port/FullPortTime.js';

const intersects = (a,b) => a.x < b.x+b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y;
export default class CargoEncounter {
  constructor(scene) {
    this.scene=scene; this.clock=0; this.hp=3; this.bossHp=3; this.result=null;
    this.logs=[]; this.action=null; this.stunUntil=0; this.nextAttack=2800;
    this.parryUntil=0; this.parryReady=0; this.invulnerableUntil=0;
    this.craneState="ready"; this.craneAt=0; this.crateV=0; this.crateHit=false;
    this.hits=0; this.parries=0; this.shelterAlive=true; this.coverTime=0;
    const objects=scene.arena.readObjectLayer("DYNAMIC");
    const read=t=>{const o=objects.find(o=>o.type===t);if(!o)throw new Error(`Missing ${t}`);return {...o};};
    this.crane=read("p3_crane"); this.console=read("p3_console"); this.shelter=read("p3_shelter");
    this.floor=this.console.y+this.console.height; this.crateY=this.crane.y;
    const r=this.shelter;
    this.roofRect=[r.x,r.y,r.width,r.height];
    scene.arena.solidRects.push(this.roofRect);
    this.roofBody=scene.arena.createStaticRect("p3_shelter_roof",...this.roofRect,scene.solidBodies,{kind:"solid"});
    this.refreshGeometry();
    this.graphics=scene.add.graphics().setDepth(35);
    this.parryFx=scene.add.graphics().setDepth(5500);
    this.parryLabel=scene.add.text(0,0,"PARRY!",{fontFamily:"monospace",fontSize:"28px",fontStyle:"bold",color:"#ffffff",stroke:"#123e50",strokeThickness:6}).setOrigin(0.5,1).setDepth(5501).setVisible(false);
    this.banner=scene.add.text(scene.scale.width/2,scene.scale.height-160,"",{fontFamily:"monospace",fontSize:"25px",color:"#f8dfae",backgroundColor:"#14212b",padding:{x:16,y:12},align:"center"}).setOrigin(0.5).setScrollFactor(0).setDepth(7000);
    this.keyE=scene.input.keyboard.addKey("E"); this.keyF=scene.input.keyboard.addKey("F");
    this.message="E near the console: drop cargo. Lure the guardian into the amber lane.";
    this.messageUntil=6000;
    this.parryStart=-Infinity;this.successAt=-Infinity;this.hurtUntil=0;this.effects=[];
    this.createActions();
  }
  createActions() {
    const s=this.scene;
    const clips=[
      ["p3_parry_raise","player_defend",[0],20],
      ["p3_parry_hold","player_defend",[1],1000/220],
      ["p3_parry_recover","player_defend",[3,4],1000/75],
      ["p3_parry_success","player_defend",[2,3,4],10],
      ["p3_boss_fire","boss_attack",[2,3,4,5],12]
    ];
    for(const [key,texture,frames,frameRate] of clips){
      if(!s.anims.exists(key))s.anims.create({key,frames:frames.map(frame=>({key:texture,frame})),frameRate,repeat:0});
    }
    const fsm=s.playerController.animationStateMachine;
    fsm.stateDefinitions={...fsm.stateDefinitions};
    for(const [key] of clips.filter(c=>c[0].startsWith("p3_parry")))fsm.stateDefinitions[key]={animation:key,layer:"action"};
  }
  presentPlayerAction() {
    const s=this.scene,fsm=s.playerController.animationStateMachine;
    if(this.result)return;
    let key=null,remaining=0;
    const elapsed=this.clock-this.parryStart,successElapsed=this.clock-this.successAt;
    if(this.clock<this.hurtUntil){key="hurt";remaining=this.hurtUntil-this.clock;}
    else if(successElapsed<300){key="p3_parry_success";remaining=300-successElapsed;}
    else if(elapsed<420){
      key=elapsed<50?"p3_parry_raise":elapsed<270?"p3_parry_hold":"p3_parry_recover";
      remaining=420-elapsed;
    }
    if(key){
      if(fsm.actionLayer!==key)fsm.requestAction(key,{lockMs:remaining,ignoreIfPlaying:false});
      else fsm.actionLockedUntil=worldNow(s)+remaining;
      if(key.startsWith("p3_parry")&&!s.playerController.directionalDash.isDashing&&!s.playerController.blinkAbility.isBlinking)s.player.setVelocityX(s.player.body.velocity.x*0.35);
    }
  }
  impactEffect(x,y) {
    const effect=this.scene.add.sprite(x,y,"boss_attack2_effect").setScale(2.25).setDepth(45);
    effect.play("boss_attack2_effect_anim");effect.once("animationcomplete",()=>effect.destroy());
    this.effects.push(effect);this.effects=this.effects.filter(e=>e.active);
    return effect;
  }
  refreshGeometry() {
    const s=this.scene;
    s.arena.allRects=[...s.arena.solidRects,...s.arena.platformRects];
    s.bossTraversal.planner=new BossTraversalPlanner(s.map.widthInPixels,s.map.heightInPixels,s.arena.solidRects,s.boss.body.width,s.boss.body.height,s.arena.platformRects);
    s.bossTraversal.path=[]; s.bossTraversal.goal=null;
  }
  log(kind,data={}) {this.logs.push({at:Math.round(this.clock),kind,...data});if(this.logs.length>500)this.logs.shift();}
  say(message) {this.message=message;this.messageUntil=this.clock+2600;}
  sound(key) {if(this.scene.cache.audio.exists(key))this.scene.sound.play(key,{volume:0.35});}
  nearConsole() {return Math.hypot(this.scene.player.body.center.x-(this.console.x+24),this.scene.player.body.bottom-this.floor)<260;}
  covered() {
    const p=this.scene.player.body,r=this.shelter;
    return this.shelterAlive && p.center.x>r.x && p.center.x<r.x+r.width && p.top>r.y+r.height && p.bottom<=this.floor+8;
  }
  hurt(source) {
    if(this.result || this.clock<this.invulnerableUntil)return;
    this.hp--;this.invulnerableUntil=this.clock+950;
    this.hurtUntil=this.clock+250;this.parryStart=-Infinity;this.parryUntil=0;this.successAt=-Infinity;
    this.scene.playerController.animationStateMachine.requestAction("hurt",{lockMs:250,ignoreIfPlaying:false});
    this.log("player-hit",{source,hp:this.hp});this.say(`${source} hit — move out of the marked area.`);
    this.sound("player_hurt_clean");this.scene.cameras.main.flash(90,140,30,35);
    if(this.hp<=0)this.finish("defeat");
  }
  finish(result) {
    this.result=result;this.log(result,{hits:this.hits,parries:this.parries});
    this.scene.playerController.directionalDash.interrupt();
    this.scene.playerController.blinkAbility.interrupt();
    this.scene.gameOver=true;this.scene.controlsLocked=true;
    this.scene.player.setVelocity(0,0);this.scene.player.body.allowGravity=false;
    this.scene.boss.setVelocity(0,0);this.action=null;
    this.scene.bossTraversal.fx.clear();
    this.scene.bossTraversal.cue.setText(result==='victory'?'DISABLED':'SIGNAL LOST');
    if(result==="defeat")this.scene.playerController.animationStateMachine.requestAction("dead",{lockMs:999999,ignoreIfPlaying:false});
    else this.scene.boss.play("blue_die",false);
    this.sound(result==="victory"?"boss_core_shutdown_clean":"player_hurt_clean");
  }
  dropCargo() {
    if(this.craneState!=="ready"){this.say("Winch reloading — cargo will be ready again.");return;}
    if(!this.nearConsole()){this.say("Move beside the green console to operate the crane.");return;}
    this.craneState="armed";this.craneAt=this.clock;this.crateHit=false;
    this.log("crane-armed");this.say("CARGO RELEASE — leave the amber lane!");this.sound("turret_deploy_clean");
  }
  damageBoss(amount,source) {
    if(this.result)return;
    this.bossHp=Math.max(0,this.bossHp-amount);this.hits++;this.action=null;this.stunUntil=this.clock+2300;
    this.nextAttack=this.stunUntil+400;this.scene.boss.setVelocity(0,0);
    this.scene.boss.play("boss_hurt_anim",false);
    this.log(source,{bossHp:this.bossHp,parries:this.parries});
    this.sound("boss_landing_impact_clean");this.scene.cameras.main.shake(160,0.008);
    if(this.bossHp<=0)this.finish("victory");
  }
  updateCrane(dt) {
    const c=this.crane;
    if(this.craneState==="armed" && this.clock-this.craneAt>=600){this.craneState="falling";this.crateV=0;this.log("cargo-drop");}
    if(this.craneState==="falling") {
      const previous=this.crateY;this.crateV+=1300*dt;this.crateY=Math.min(this.floor-c.height,this.crateY+this.crateV*dt);
      const swept={x:c.x,y:previous,width:c.width,height:this.crateY-previous+c.height};
      if(!this.crateHit && intersects(swept,this.scene.boss.body)) {
        this.crateHit=true;this.bossHp--;this.hits++;this.action=null;this.stunUntil=this.clock+2300;
        this.nextAttack=this.stunUntil+400;this.scene.boss.setVelocity(0,0);
        this.scene.boss.play("boss_hurt_anim",false);
        this.log("cargo-hit",{bossHp:this.bossHp,parries:this.parries});this.say("DIRECT HIT — guardian staggered. The winch will reload.");
        this.sound("boss_landing_impact_clean");this.scene.cameras.main.shake(160,0.008);
        if(this.bossHp<=0)this.finish("victory");
      }
      if(intersects(swept,this.scene.player.body))this.hurt("Cargo");
      if(this.crateY>=this.floor-c.height){this.craneState="reload";this.craneAt=this.clock;this.log("cargo-land",{hit:this.crateHit});if(!this.crateHit)this.say("MISS — lure the guardian beneath the cargo before release.");}
    }
    if(this.craneState==="reload") {
      this.crateY=Phaser.Math.Linear(this.floor-c.height,c.y,Math.min(1,(this.clock-this.craneAt)/4000));
      if(this.clock-this.craneAt>=4000){this.craneState="ready";this.crateY=c.y;this.log("crane-ready");}
    }
  }
  canBossAttack() {return this.scene.canBossAttack?.()===true;}
  startAttack(kind) {
    if(!this.canBossAttack())return false;
    const b=this.scene.boss.body,p=this.scene.player.body,r=this.shelter;
    const targetX=kind==="breach"?r.x+r.width/2:p.center.x;
    const dir=targetX>=b.center.x?1:-1;
    const zone=kind==="breach"?{x:r.x-48,y:r.y-32,width:r.width+96,height:this.floor-r.y+32}
      :{x:dir>0?b.center.x-36:b.center.x-284,y:p.center.y-100,width:320,height:200};
    this.action={kind,zone,at:this.clock,windup:kind==="breach"?1400:900,resolved:false};
    this.scene.boss.setFlipX(dir<0);this.scene.boss.anims.stop();this.scene.boss.setTexture("boss_attack",0);
    this.scene.boss.setVelocity(0,0);this.log("attack-warning",{attack:kind,zone});
    this.say(kind==="breach"?"SHELTER TARGETED — artillery will destroy the roof. Move out!":"PULSE LOCKED — dodge the red zone or tap F as it strikes.");
    this.sound("destruction_charge_clean");
  }
  resolveAttack(a) {
    if(!this.canBossAttack())return;
    a.resolved=true;this.sound("destruction_fire_clean");
    this.scene.boss.play("p3_boss_fire",false);
    const impact=this.impactEffect(a.zone.x+a.zone.width/2,a.zone.y+a.zone.height/2);
    const p=this.scene.player.body;
    if(a.kind==="breach") {
      this.shelterAlive=false;this.roofBody.destroy();
      this.scene.arena.solidRects=this.scene.arena.solidRects.filter(r=>r!==this.roofRect);
      this.refreshGeometry();this.log("shelter-destroyed");this.say("SHELTER BREACHED — both ground exits remain open.");
      this.sound("tree_barrier_break_clean");this.scene.cameras.main.shake(200,0.006);
      if(intersects(a.zone,p))this.hurt("Breach");
    } else if(intersects(a.zone,p)) {
      const from=this.scene.boss.body.center;
      const line=new Phaser.Geom.Line(from.x,from.y,p.center.x,p.center.y);
      const blocked=this.scene.arena.solidRects.some(([x,y,w,h])=>Phaser.Geom.Intersects.LineToRectangle(line,new Phaser.Geom.Rectangle(x,y,w,h)));
      if(blocked){this.log("cover-block");this.say("Cover blocked the pulse.");}
      else if(this.clock>=this.parryStart+50 && this.clock<=this.parryUntil) {
        impact.destroy();
        this.parrySuccess();
      } else if(this.scene.playerController.blinkAbility.isBlinking){this.log("blink-evade");}
      else this.hurt("Pulse");
    } else this.log("attack-evaded");
  }
  parrySuccess() {
    const p=this.scene.player.body,from=this.scene.boss.body.center;
    this.parries++;this.stunUntil=this.clock+2300;this.action=null;this.nextAttack=this.stunUntil+500;
    this.successAt=this.clock;this.scene.boss.play('boss_hurt_anim',false);
    this.parryImpact={x:p.center.x+(from.x>=p.center.x?28:-28),y:p.center.y-8};
    this.scene.bossTraversal.fx.clear();this.scene.cameras.main.shake(110,0.003);
    this.log('parry-success');this.say('PARRY — guardian exposed. Use the environment!');this.sound('tree_barrier_raise_clean');
  }
  update(delta) {
    if(this.result){this.draw();return;}
    const dt=Math.min(delta,50)/1000;this.clock+=dt*1000;
    if(Phaser.Input.Keyboard.JustDown(this.keyE))this.dropCargo();
    if(Phaser.Input.Keyboard.JustDown(this.keyF) && this.clock>=this.parryReady) {
      this.parryStart=this.clock;this.parryUntil=this.clock+270;this.parryReady=this.clock+1100;this.log("parry-attempt");
    }
    this.updateCrane(dt);
    if(this.result){this.draw();return;}
    if(this.covered())this.coverTime+=dt*1000;
    this.updateBoss(delta);
    this.presentPlayerAction();this.draw();
  }
  updateBoss(delta) {
    if(!this.canBossAttack()){
      if(this.action){this.log('attack-view-cancelled',{attack:this.action.kind});this.action=null;this.nextAttack=Math.max(this.nextAttack,this.clock+1000);}
      if(this.clock<this.stunUntil)this.scene.boss.setVelocity(0,0);
      else this.scene.bossTraversal.update(delta);
      return;
    }
    if(this.clock<this.stunUntil){this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText("STAGGERED");}
    else if(this.action) {
      const a=this.action;this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.fx.clear();
      this.scene.bossTraversal.cue.setText(a.resolved?"RECOVERING":a.kind==="breach"?"BREACH":"PULSE");
      if(!a.resolved)this.scene.boss.setFrame(this.clock-a.at>a.windup*0.6?1:0);
      else if(this.clock-a.at>a.windup+400)this.scene.boss.play("blue_idle_anim",true);
      if(!a.resolved && this.clock-a.at>=a.windup)this.resolveAttack(a);
      if(this.action && this.clock-a.at>=a.windup+1500){this.action=null;this.nextAttack=this.clock+1300;}
    } else {
      this.scene.bossTraversal.update(delta);
      const b=this.scene.boss.body,p=this.scene.player.body;
      const distance=Phaser.Math.Distance.Between(b.center.x,b.center.y,p.center.x,p.center.y);
      if(this.clock>=this.nextAttack){
        if(this.shelterAlive && (this.hits>0 || this.coverTime>2500) && Math.abs(b.center.x-(this.shelter.x+176))<1000)this.startAttack("breach");
        else if(distance<270)this.startAttack("pulse");
      }
    }
  }
  draw() {
    const g=this.graphics,c=this.crane,r=this.shelter,p=this.scene.player.body;
    g.clear();
    if(this.scene.reworkPhase!=='P7'){g.lineStyle(12,0x657b89).lineBetween(c.x-120,c.y-80,c.x+c.width+160,c.y-80);
    g.lineStyle(5,0xa8bbc2).lineBetween(c.x+c.width/2,c.y-80,c.x+c.width/2,this.crateY);
    const warning=this.craneState==="armed"||this.craneState==="falling";
    g.fillStyle(0xffb63f,warning?0.2:0.035).fillRect(c.x,c.y,c.width,this.floor-c.y);
    g.fillStyle(0x374c5c).fillRect(c.x,this.crateY,c.width,c.height);
    g.lineStyle(4,0xffc260).strokeRect(c.x,this.crateY,c.width,c.height);
    for(let x=c.x+16;x<c.x+c.width;x+=32)g.lineBetween(x,this.crateY+16,x,this.crateY+c.height-16);
    g.fillStyle(this.craneState==="ready"?0x75e2b2:0x8d7450).fillRect(this.console.x,this.console.y,48,64);
    if(this.shelterAlive){g.fillStyle(0x486575).fillRect(r.x,r.y,r.width,r.height);g.lineStyle(4,0x9ce0e6).lineBetween(r.x,r.y,r.x+r.width,r.y);}
    else {g.fillStyle(0x49525a,0.6);for(let x=r.x;x<r.x+r.width;x+=64)g.fillTriangle(x,this.floor,x+42,this.floor-12,x+55,this.floor);}
    }
    if(this.scene.reworkPhase==='P7'&&['armed','falling'].includes(this.craneState)){g.fillStyle(0xffb63f,.2).fillRect(c.x,c.y,c.width,this.floor-c.y);g.lineStyle(2,0xffc260).strokeRect(c.x,c.y,c.width,this.floor-c.y);}
    if(this.action){const a=this.action,z=a.zone;g.fillStyle(a.resolved?0x829eab:a.kind==="breach"?0xff983f:0xff4d68,a.resolved?0.04:0.15).fillRect(z.x,z.y,z.width,z.height);g.lineStyle(a.resolved?1:3,a.resolved?0x829eab:0xff6779).strokeRect(z.x,z.y,z.width,z.height);if(!a.resolved)g.fillStyle(0xffc0a0).fillRect(z.x,z.y-12,z.width*Math.min(1,(this.clock-a.at)/a.windup),6);}
    if(this.clock>=this.parryStart+50&&this.clock<this.parryUntil){g.lineStyle(5,0x85f8ff).strokeCircle(p.center.x,p.center.y,65);}
    this.drawParryFeedback();
    this.scene.hud.setText([
      `CARGO DROP TRIAL   HEALTH ${this.hp}/3   GUARDIAN ${this.bossHp}/3`,
      "A/D move | SPACE jump | double-tap direction: dash | Q blink",
      "E console: release cargo | F timed parry | R retry | M map",
      `CRANE ${this.craneState.toUpperCase()}  |  SHELTER ${this.shelterAlive?"INTACT":"DESTROYED"}  |  PARRY ${this.clock>=this.parryReady?"READY":"RECHARGING"}`,
      this.clock<this.messageUntil?this.message:"Lure the guardian into the amber drop lane. Attacks lock before striking."
    ]);
    this.banner.setText(this.result ? (this.result==="victory"?"GUARDIAN DISABLED\nCargo encounter complete — R to replay":"SIGNAL LOST\nR to retry") : "");
    this.banner.setVisible(Boolean(this.result));
  }

  drawParryFeedback() {
    const g=this.parryFx,age=this.clock-this.successAt,point=this.parryImpact;
    g.clear();
    this.parryLabel.setVisible(Boolean(point)&&age>=0&&age<700&&!this.result);
    if(!point || age<0 || this.result)return;
    const {x,y}=point;
    this.parryLabel.setPosition(x,y-88-Math.min(age,500)*0.035).setAlpha(Math.min(1,(700-age)/220));
    if(age>=480)return;
    const t=age/480,alpha=1-t;
    // Draw above both actors and the incoming pulse, centered on the shield impact.
    g.lineStyle(8,0x69edff,alpha).strokeCircle(x,y,30+108*t);
    g.lineStyle(3,0xffffff,alpha).strokeCircle(x,y,20+76*t);
    if(age<130){
      const radius=48*(1-age/180);
      g.fillStyle(0xffffff,1-age/150);
      g.fillTriangle(x-radius,y,x,y-radius,x+radius,y);
      g.fillTriangle(x-radius,y,x,y+radius,x+radius,y);
    }
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5+0.15;
      const inner=38+88*t,outer=inner+24*(1-t);
      g.lineStyle(i%2?4:6,i%2?0xffffff:0x8cf7ff,alpha);
      g.lineBetween(Math.round(x+Math.cos(angle)*inner),Math.round(y+Math.sin(angle)*inner),Math.round(x+Math.cos(angle)*outer),Math.round(y+Math.sin(angle)*outer));
    }
  }
}



