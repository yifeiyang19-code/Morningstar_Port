import CargoEncounter from '../CargoEncounter.js';
import FullPortPressure from './FullPortPressure.js';
import FullPortDamage from './FullPortDamage.js';
import FullPortLearning from './FullPortLearning.js';
export default class FullPortEncounter {
 constructor(scene){
   this.scene=scene;this.clock=0;this.damage=new FullPortDamage();this.maxHp=this.damage.maxHp;
   Object.defineProperty(this,'hp',{get:()=>this.damage.hp,set:value=>{this.damage.hp=Math.max(0,Math.min(this.maxHp,value));}});
   this.bossHp=120;this.maxBossHp=120;this.result=null;this.logs=[];this.audit=[];
   this.traceCombat=new URLSearchParams(location.search).get('combatLog')==='1';
   this.action=null;this.demolition=null;this.stunUntil=0;this.nextAttack=5000;this.hits=0;this.parries=0;
   this.parryStart=-Infinity;this.parryUntil=0;this.parryReady=0;this.parryPending=false;this.parryGraceUntil=0;this.invulnerableUntil=0;this.hurtUntil=0;this.successAt=-Infinity;this.effects=[];
   this.parryFx=scene.add.graphics().setDepth(5500);this.parryLabel=scene.add.text(0,0,'PARRY',{fontSize:'34px',color:'#ffffff'}).setDepth(5501).setVisible(false);
   this.banner=scene.add.text(scene.scale.width/2,scene.scale.height/2,'',{fontSize:'30px',color:'#ffffff',backgroundColor:'#102332',padding:{x:18,y:12}}).setOrigin(.5).setScrollFactor(0).setDepth(7000).setVisible(false);
   this.keyE=scene.input.keyboard.addKey('E');this.keyF=scene.input.keyboard.addKey('F');this.message='按 M 查看完整地图；靠近设备时按 E。';this.messageUntil=6000;
   this.learning=new FullPortLearning(this);
   CargoEncounter.prototype.createActions.call(this);this.pressure=new FullPortPressure(this);
 }
 log(kind,data={}){const row={at:Math.round(this.clock),kind,...data};if(this.traceCombat)row.view={inside:!!(this.scene.player?.body&&this.scene.boss?.body&&this.scene.cameras?.main&&this.scene.canBossAttack()),zoom:this.scene.cameras?.main?.zoom??null,canvas:[this.scene.scale?.width??0,this.scene.scale?.height??0]};this.logs.push(row);if(this.logs.length>3000)this.logs.shift();this.audit.push(row);if(this.audit.length>3000)this.audit.shift();if(this.combatOutput)this.combatOutput.textContent=this.audit.slice(-80).map(r=>JSON.stringify(r)).join('\n');}
 say(message){this.message=message;this.messageUntil=this.clock+5500;}
 sound(key){if(this.scene.cache.audio.exists(key))this.scene.sound.play(key,{volume:.25});}
 canBossAttack(){const b=this.scene.boss.body;return !this.scene.inspection&&!this.scene.bossTraversal.phasing&&!this.scene.bossTraversal.blocked(b.center.x,b.center.y)&&this.scene.canBossAttack();}
 nearby(o,r=160){const p=this.scene.player.body;return Math.hypot(p.center.x-(o.x+(o.width??o.w??64)/2),p.bottom-(o.y+(o.height??o.h??0)))<r;}
 interaction(){return this.scene.facilities?.interaction();}
 dropCargo(){this.scene.facilities?.interactNearest();}
 covered(){return false;}
 refreshGeometry(){this.scene.arena.sync();}
 hurt(source,options={}){
   if(this.result||this.scene.inspection||this.scene.playerLiftInvulnerable||(!options.dot&&this.clock<this.parryGraceUntil))return 0;
   const legacy={Rush:250,Missile:60,Slaughter:90,Pulse:150,Breach:150,'吊箱坠落':300,'下落货箱':300,'货箱爆炸':250,'主机舱高温':50,'炮台穿墙激光':250,'炮台炮弹':150};
   const amount=this.damage.take({amount:legacy[source]??150,...options},this.clock);this.invulnerableUntil=this.damage.invulnerableUntil;
   if(!amount)return 0;
   if(!options.dot){this.hurtUntil=this.clock+200;this.parryStart=-Infinity;this.parryUntil=0;this.parryPending=false;this.scene.playerController.animationStateMachine.requestAction('hurt',{lockMs:200,ignoreIfPlaying:false});this.sound('player_hurt_clean');}
   this.log('player-hit',{source,amount,hp:this.hp,castId:options.castId,dot:!!options.dot});
   if(!options.dot)this.learning.receivedHit(source,{amount});
   if(this.hp<=0)this.finish('defeat');return amount;
 }
 damageBoss(amount,source,context={}){if(!this.result)this.learning.recordWeaponHit(source,{amount,...context});this.scene.facilities?.cancelLink('environment hit');this.pressure.cancel('environment hit');CargoEncounter.prototype.damageBoss.call(this,amount,source);this.log('environment-damage',{amount,source,...context});}
 impactEffect(...args){return CargoEncounter.prototype.impactEffect.apply(this,args);}
 parrySuccess({phantom=false}={}){
   if(!phantom)CargoEncounter.prototype.parrySuccess.call(this);
   else{const p=this.scene.player.body,from=this.scene.boss.body.center;this.parries++;this.successAt=this.clock;this.parryImpact={x:p.center.x+(from.x>=p.center.x?28:-28),y:p.center.y-8};this.log('parry-success',{phantom:true});this.sound('tree_barrier_raise_clean');}
   this.parryReady=this.clock;this.parryPending=false;this.parryUntil=0;this.parryGraceUntil=this.clock+100;
 }
 finish(result){this.pressure.cancel('encounter ended');CargoEncounter.prototype.finish.call(this,result);this.banner.setVisible(true).setText(result==='victory'?'Boss 能源耗尽 · R 重新开始':'信号丢失 · R 重新开始');}
 update(delta){
   if(this.result)return;const dt=Math.min(delta,50);this.clock+=dt;
   if(!this.scene.inspection)this.damage.update(dt);
   if(this.parryPending&&this.clock>this.parryUntil){this.parryPending=false;this.parryReady=this.clock+300;}
   if(Phaser.Input.Keyboard.JustDown(this.keyE))this.dropCargo();
   if(Phaser.Input.Keyboard.JustDown(this.keyF)&&this.clock>=this.parryReady&&!this.parryPending){this.parryStart=this.clock-50;this.parryUntil=this.clock+170;this.parryReady=this.parryUntil;this.parryPending=true;}
   this.learning.tick();
   this.pressure.skills.tick();
   this.pressure.support.tick(delta);
   this.pressure.prediction.tick(delta);
   this.pressure.barrier.tick(delta);
   this.pressure.anchorSweep.tick(delta);
   this.pressure.airspace.tick(delta);
   this.pressure.overpressure.tick(delta);
   if(this.result)return;
   if(this.scene.inspection){this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText('巡览 · Boss 待机');}
   else if(this.clock<this.stunUntil)this.scene.boss.setVelocity(0,0);
   else if(this.pressure.skills.action||this.pressure.support.action||this.pressure.support.bombs.length||this.pressure.support.bullets.length||this.pressure.prediction.action||this.pressure.prediction.projectile||this.pressure.barrier.action||this.pressure.magnetic.action||this.pressure.shaftJet.action||this.pressure.anchorSweep.action||this.pressure.anchorSweep.hasDangerousFlights()||this.pressure.airspace.action||this.pressure.fracture.action||this.pressure.overpressure.action)this.pressure.update(delta);
   else if(!this.scene.facilities?.updateBoss(delta)&&!this.pressure.update(delta))this.scene.bossTraversal.update(delta);
   CargoEncounter.prototype.presentPlayerAction.call(this);CargoEncounter.prototype.drawParryFeedback.call(this);
 }
}
