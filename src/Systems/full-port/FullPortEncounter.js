import CargoEncounter from '../CargoEncounter.js';
import ReworkBossPressure from '../ReworkBossPressure.js';
export default class FullPortEncounter {
 constructor(scene){
   this.scene=scene;this.clock=0;this.hp=6;this.bossHp=120;this.maxBossHp=120;this.result=null;this.logs=[];this.audit=[];
   this.traceCombat=new URLSearchParams(location.search).get('combatLog')==='1';
   this.action=null;this.demolition=null;this.stunUntil=0;this.nextAttack=5000;this.hits=0;this.parries=0;
   this.parryStart=-Infinity;this.parryUntil=0;this.parryReady=0;this.invulnerableUntil=0;this.hurtUntil=0;this.successAt=-Infinity;this.effects=[];
   this.parryFx=scene.add.graphics().setDepth(5500);this.parryLabel=scene.add.text(0,0,'PARRY',{fontSize:'34px',color:'#ffffff'}).setDepth(5501).setVisible(false);
   this.banner=scene.add.text(scene.scale.width/2,scene.scale.height/2,'',{fontSize:'30px',color:'#ffffff',backgroundColor:'#102332',padding:{x:18,y:12}}).setOrigin(.5).setScrollFactor(0).setDepth(7000).setVisible(false);
   this.keyE=scene.input.keyboard.addKey('E');this.keyF=scene.input.keyboard.addKey('F');this.message='按 M 查看完整地图；靠近设备时按 E。';this.messageUntil=6000;
   CargoEncounter.prototype.createActions.call(this);this.pressure=new ReworkBossPressure(this);
 }
 log(kind,data={}){const row={at:Math.round(this.clock),kind,...data};if(this.traceCombat)row.view={inside:this.scene.canBossAttack(),zoom:this.scene.cameras.main.zoom,canvas:[this.scene.scale.width,this.scene.scale.height]};this.logs.push(row);this.audit.push(row);if(this.audit.length>3000)this.audit.shift();if(this.combatOutput)this.combatOutput.textContent=this.audit.slice(-80).map(r=>JSON.stringify(r)).join('\n');}
 say(message){this.message=message;this.messageUntil=this.clock+5500;}
 sound(key){if(this.scene.cache.audio.exists(key))this.scene.sound.play(key,{volume:.25});}
 canBossAttack(){const b=this.scene.boss.body;return !this.scene.inspection&&!this.scene.bossTraversal.phasing&&!this.scene.bossTraversal.blocked(b.center.x,b.center.y)&&this.scene.canBossAttack();}
 nearby(o,r=160){const p=this.scene.player.body;return Math.hypot(p.center.x-(o.x+(o.width??o.w??64)/2),p.bottom-(o.y+(o.height??o.h??0)))<r;}
 interaction(){return this.scene.facilities?.interaction();}
 dropCargo(){this.scene.facilities?.interactNearest();}
 covered(){return false;}
 refreshGeometry(){this.scene.arena.sync();}
 hurt(source){if(this.scene.inspection||this.scene.playerLiftInvulnerable)return;CargoEncounter.prototype.hurt.call(this,source);}
 damageBoss(amount,source,context={}){this.scene.facilities?.cancelLink('environment hit');this.pressure.cancel('environment hit');CargoEncounter.prototype.damageBoss.call(this,amount,source);this.log('environment-damage',{amount,source,...context});}
 impactEffect(...args){return CargoEncounter.prototype.impactEffect.apply(this,args);}
 parrySuccess(){return CargoEncounter.prototype.parrySuccess.call(this);}
 finish(result){this.pressure.cancel('encounter ended');CargoEncounter.prototype.finish.call(this,result);this.banner.setVisible(true).setText(result==='victory'?'Boss 能源耗尽 · R 重新开始':'信号丢失 · R 重新开始');}
 update(delta){
   if(this.result)return;this.clock+=Math.min(delta,50);
   if(Phaser.Input.Keyboard.JustDown(this.keyE))this.dropCargo();
   if(Phaser.Input.Keyboard.JustDown(this.keyF)&&this.clock>=this.parryReady){this.parryStart=this.clock;this.parryUntil=this.clock+270;this.parryReady=this.clock+1100;}
   if(this.scene.inspection){this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText('巡览 · Boss 待机');}
   else if(this.clock<this.stunUntil)this.scene.boss.setVelocity(0,0);
   else if(!this.scene.facilities?.updateBoss(delta)&&!this.pressure.update(delta))this.scene.bossTraversal.update(delta);
   CargoEncounter.prototype.presentPlayerAction.call(this);CargoEncounter.prototype.drawParryFeedback.call(this);
 }
}
