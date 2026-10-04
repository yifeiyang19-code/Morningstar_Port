import CargoEncounter from '../CargoEncounter.js';
import FullPortPressure from './FullPortPressure.js';
import FullPortDamage from './FullPortDamage.js';
import FullPortStatusEffects from './FullPortStatusEffects.js';
import FullPortLearning from './FullPortLearning.js';
import FullPortEnergy from './FullPortEnergy.js';
import FullPortEnergyView from './FullPortEnergyView.js';
import FullPortBossAPI from './FullPortBossAPI.js';
export default class FullPortEncounter {
 constructor(scene){
   this.scene=scene;this.clock=0;this.damage=new FullPortDamage();this.maxHp=this.damage.maxHp;
   Object.defineProperty(this,'hp',{get:()=>this.damage.hp,set:value=>{this.damage.hp=Math.max(0,Math.min(this.maxHp,value));}});
   const debugSeconds=Number(new URLSearchParams(location.search).get('debugEnergySeconds'));
   this.debugEnergy=new URLSearchParams(location.search).get('debug')==='1'&&debugSeconds===60;this.energy=new FullPortEnergy({primaryMs:this.debugEnergy?60000:720000});
   // Read-only compatibility for existing observation tools; Boss no longer has HP.
   Object.defineProperty(this,'bossHp',{get:()=>this.energy.remaining*100});this.maxBossHp=100;this.result=null;this.logs=[];this.audit=[];
   this.traceCombat=new URLSearchParams(location.search).get('combatLog')==='1';
   this.action=null;this.demolition=null;this.stunUntil=0;this.nextAttack=5000;this.hits=0;this.parries=0;
   this.parryStart=-Infinity;this.parryUntil=0;this.parryReady=0;this.parryPending=false;this.parryGraceUntil=0;this.invulnerableUntil=0;this.hurtUntil=0;this.successAt=-Infinity;this.effects=[];
   this.parryFx=scene.add.graphics().setDepth(5500);this.parryLabel=scene.add.text(0,0,'PARRY',{fontSize:'34px',color:'#ffffff'}).setDepth(5501).setVisible(false);
   this.banner=scene.add.text(scene.scale.width/2,scene.scale.height/2,'',{fontSize:'30px',color:'#ffffff',backgroundColor:'#102332',padding:{x:18,y:12}}).setOrigin(.5).setScrollFactor(0).setDepth(7000).setVisible(false);
   this.keyE=scene.input.keyboard.addKey('E');this.keyF=scene.input.keyboard.addKey('F');this.message='按 M 查看完整地图；靠近设备时按 E。';this.messageUntil=6000;
   this.statuses=new FullPortStatusEffects(this);
   this.learning=new FullPortLearning(this);
   CargoEncounter.prototype.createActions.call(this);this.pressure=new FullPortPressure(this);
   this.bossAPI=new FullPortBossAPI(this);scene.bossCore=this.bossAPI;
   this.energyView=new FullPortEnergyView(this);
 }
 log(kind,data={}){const row={at:Math.round(this.clock),kind,...data};if(this.traceCombat)row.view={inside:!!(this.scene.player?.body&&this.scene.boss?.body&&this.scene.cameras?.main&&this.scene.canBossAttack()),zoom:this.scene.cameras?.main?.zoom??null,canvas:[this.scene.scale?.width??0,this.scene.scale?.height??0]};this.logs.push(row);if(this.logs.length>3000)this.logs.shift();this.audit.push(row);if(this.audit.length>3000)this.audit.shift();this.bossAPI?.observe(row);if(this.combatOutput)this.combatOutput.textContent=this.audit.slice(-80).map(r=>JSON.stringify(r)).join('\n');}
 say(message){this.message=message;this.messageUntil=this.clock+5500;}
  sound(key){
   if(this.scene.skillAudio?.suppressDirect(key,{encounter:this}))return null;
   const last=this.logs.at(-1),parry=key==='tree_barrier_raise_clean'&&last?.kind==='parry-success'&&last.at===Math.round(this.clock);
   return this.scene.audioSystem?.playKey(key,{volume:.65,...(parry?{cueContext:'parry',category:'player:parry'}:{}),position:/^player_|^tree_/.test(key)?this.scene.player.body.center:this.scene.boss.body.center});
 }
 canBossAttack(){const b=this.scene.boss.body,t=this.scene.bossTraversal;return this.energy.canAttack&&!this.scene.inspection&&!t.approach&&this.clock>=(t.settlingUntil||0)&&!t.blocked(b.center.x,b.center.y)&&this.scene.canBossAttack();}
 // An already-powered weapon keeps its lease while the caster repositions.
 canBossSustainFire(){return this.energy.canAttack&&!this.scene.inspection&&this.scene.canBossAttack();}
 nearby(o,r=160){const p=this.scene.player.body;return Math.hypot(p.center.x-(o.x+(o.width??o.w??64)/2),p.bottom-(o.y+(o.height??o.h??0)))<r;}
 interaction(){return this.scene.facilities?.interaction();}
 dropCargo(){this.scene.facilities?.interactNearest();}
 covered(){return false;}
 refreshGeometry(){this.scene.arena.sync();}
 hurt(source,options={}){
   if(this.result||!this.energy.canAttack||this.scene.inspection||this.scene.playerLiftInvulnerable||(!options.dot&&this.clock<this.parryGraceUntil))return 0;
   const legacy={Rush:250,Missile:60,Slaughter:90,Pulse:150,Breach:150,'吊箱坠落':300,'下落货箱':300,'货箱爆炸':250,'主机舱高温':50,'炮台穿墙激光':250,'炮台炮弹':150};
   const amount=this.damage.take({amount:legacy[source]??150,...options},this.clock);this.invulnerableUntil=this.damage.invulnerableUntil;
   if(!amount)return 0;
   this.scene.consoleRules?.close('hit');
   if(!options.dot)this.scene.playerController.movement?.cancelJumpBurst();
   if(!options.dot){this.hurtUntil=this.clock+200;this.parryStart=-Infinity;this.parryUntil=0;this.parryPending=false;this.scene.playerController.animationStateMachine.requestAction('hurt',{lockMs:200,ignoreIfPlaying:false});this.sound('player_hurt_clean');}
   this.log('player-hit',{source,amount,hp:this.hp,castId:options.castId,dot:!!options.dot});
   if(!options.dot)this.learning.receivedHit(source,{amount});
   if(this.hp<=0)this.finish('defeat');return amount;
 }
 environmentHit(source,context={}){
   if(this.result||this.scene.inspection||!this.energy.canAttack)return false;
   const accelerated=this.energy.environmentHit();this.hits++;
   this.scene.consoleDecoy?.playerHit(source,context);
   this.log('environment-energy-hit',{source,accelerated,multiplier:this.energy.drainMultiplier,...context});return true;
 }
 damageBoss(amount,source,context={}){
   if(source==='turret-hit')return this.turretHit(context);
   if(!this.environmentHit(source,context))return;
   this.interruptBoss(source,source==='易爆货箱'?2500:2300,{amount,...context});
   this.log('environment-damage',{amount,source,...context});
 }
 interruptBoss(source,stunMs=2300,context={}){
   if(this.result||this.scene.inspection||!this.energy.canAttack)return false;
   const now=this.scene.clocks?.worldNow??this.clock;
   this.scene.bossTraversal.cancelApproach('environment hit');
   this.learning.recordWeaponHit(source,context);this.scene.facilities?.cancelLink('environment hit');this.pressure.cancel(source==='console-emp'?'console-emp':'environment hit');
   this.action=null;this.demolition=null;this.stunUntil=now+stunMs;this.nextAttack=this.stunUntil+400;
   this.scene.boss.setVelocity(0,0).play('boss_hurt_anim',false);this.sound('boss_landing_impact_clean');
   this.log('boss-interrupted',{source,stunMs,...context});return true;
 }
 turretHit(context={}){
   if(this.result||this.scene.inspection)return 0;
   const multiplier=(context.firepower??1)*(this.scene.westValves?.turretMultiplier()??1);
   const removed=this.energy.turretHit(multiplier);this.log('turret-energy-hit',{removed,multiplier,remaining:this.energy.remaining,...context});
   if(removed>0||this.energy.phase==='berserk')this.scene.consoleDecoy?.playerHit('turret-hit',context);
   this.handleEnergyEvents(this.energy.drainEvents());return removed;
 }
 handleEnergyEvents(events){
   for(const event of events){
     const phase=event.to;this.log('energy-phase',{phase,...event});
     if(phase==='transition'||phase==='scan'){
       this.scene.bossTraversal.cancelApproach('energy transition');
       this.pressure.cancel('encounter ended');this.action=null;this.demolition=null;this.scene.facilities?.cancelLink('energy transition');
       for(const t of this.scene.facilities?.turrets||[])if(t.model.owner==='boss'){t.model.finish();t.locked=null;}
       if(this.scene.facilities){this.scene.facilities.shots=[];this.scene.facilities.beams=[];}
       this.scene.boss.setVelocity(0,0).setAlpha(1);this.scene.bossTraversal.phasing=false;
     }
     if(phase==='transition'){this.scene.boss.play('boss_hurt_anim',false);this.say('主能源耗尽 · 应急储能启动中');this.sound('boss_core_shutdown_clean');}
     if(phase==='berserk'){this.pressure.onBerserk();this.stunUntil=this.clock;this.nextAttack=this.clock;this.scene.boss.clearTint().play('blue_activate',false);this.say('应急储能 60 秒 · 狂暴追击 · 武器仍可操作');}
     if(phase==='scan'){this.scene.boss.clearTint().play('blue_idle_anim',true);this.say('应急储能耗尽 · 正在扫描 Morningstar');}
     if(phase==='retreat'){this.scene.boss.setCollideWorldBounds(false).play('blue_fly_up_anim',true);this.say('扫描完成：需要修复 · Boss 撤离');}
     if(phase==='victory')this.finish('victory');
   }
 }
 impactEffect(...args){return CargoEncounter.prototype.impactEffect.apply(this,args);}
 parrySuccess({phantom=false}={}){
   if(!phantom)CargoEncounter.prototype.parrySuccess.call(this);
   else{const p=this.scene.player.body,from=this.scene.boss.body.center;this.parries++;this.successAt=this.clock;this.parryImpact={x:p.center.x+(from.x>=p.center.x?28:-28),y:p.center.y-8};this.log('parry-success',{phantom:true});this.sound('tree_barrier_raise_clean');}
   this.parryReady=this.clock;this.parryPending=false;this.parryUntil=0;this.parryGraceUntil=this.clock+100;
 }
 finish(result){
   if(this.result||result==='victory'&&this.energy.phase!=='victory')return;
   this.scene.consoleRules?.close('offline');
   this.statuses?.destroy(result==='defeat'?'death':'encounter ended');
   this.scene.bossTraversal.cancelApproach('encounter ended');
   this.pressure.cancel('encounter ended');this.scene.facilities?.playerTurret?.stop('encounter ended');
   this.scene.facilities?.playerTurret?.clearProjectiles();
   if(result==='defeat')CargoEncounter.prototype.finish.call(this,result);
   else{this.result=result;this.log(result,{hits:this.hits,parries:this.parries});this.scene.gameOver=true;this.scene.controlsLocked=true;this.scene.playerController.directionalDash.interrupt();this.scene.playerController.blinkAbility.interrupt();this.scene.player.setVelocity(0,0);this.scene.boss.setVelocity(0,0).setVisible(false);this.scene.bossTraversal.cue.setVisible(false);}
   this.banner.setVisible(true).setText(result==='victory'?'Boss 已撤离 · 生还胜利 · R 重新开始':'信号丢失 · R 重新开始');
 }
 update(delta){
   if(this.result)return;const dt=Math.min(delta,50);this.clock=this.scene.clocks?.worldNow??this.clock+dt;
   const regenBlocked=this.statuses?.regenBlocked;this.statuses?.update(dt,this.clock);if(this.result)return;
   if(!this.scene.inspection){if(!regenBlocked&&!this.statuses?.regenBlocked)this.damage.update(dt);this.handleEnergyEvents(this.energy.update(dt));}
   this.energyView.update(dt);this.scene.bossTraversal.tickPresentation();
   if(this.result)return;
   if(this.parryPending&&this.clock>this.parryUntil){this.log('parry-expired',{attemptId:this.parryAttemptId});this.parryPending=false;this.parryReady=this.clock+300;}
   if(Phaser.Input.Keyboard.JustDown(this.keyE)&&!(this.clock<this.guardBreakUntil))this.dropCargo();
   if(Phaser.Input.Keyboard.JustDown(this.keyF)&&!this.scene.consoleRules?.isOpen&&this.clock>=this.parryReady&&!this.parryPending){this.parryStart=this.clock-50;this.parryUntil=this.clock+170;this.parryReady=this.parryUntil;this.parryPending=true;this.parryAttemptId=(this.parryAttemptId??0)+1;this.log('parry-attempt',{attemptId:this.parryAttemptId,until:this.parryUntil});}
   if(!this.energy.canAttack){
     this.scene.boss.setVelocity(0,!this.scene.inspection&&this.energy.phase==='retreat'?-650:0);
     this.scene.bossTraversal.cue.setPosition(this.scene.boss.body.center.x,this.scene.boss.body.top-25).setText({transition:'应急储能启动',scan:'扫描 Morningstar · 需要修复',retreat:'撤离'}[this.energy.phase]||'');
     CargoEncounter.prototype.presentPlayerAction.call(this);CargoEncounter.prototype.drawParryFeedback.call(this);return;
   }
   this.learning.tick();
   this.pressure.skills.tick();
   this.pressure.magnetic.tick(delta);
   this.pressure.support.tick(delta);
   this.pressure.prediction.tick(delta);
   this.pressure.barrier.tick(delta);
   this.pressure.anchorSweep.tick(delta);
   this.pressure.airspace.tick(delta);
   this.pressure.overpressure.tick(delta);
   if(this.result)return;
   if(this.scene.inspection){this.scene.bossTraversal.cancelApproach('inspection');this.scene.boss.setVelocity(0,0);this.scene.bossTraversal.cue.setText('巡览 · Boss 待机');}
   else if(this.clock<this.stunUntil){
     if(this.scene.bossTraversal.approach||this.scene.bossTraversal.readyPoint)this.scene.bossTraversal.cancelApproach('stagger');
     // Released phantoms are independent of their stunned caster; no new slash can start.
     if(this.pressure.arsenal.action?.kind==='slaughter'&&this.pressure.arsenal.action.viewStopped)this.pressure.arsenal.update(delta);
     this.scene.boss.setVelocity(0,0);
   }
   else if(this.pressure.skills.action||this.pressure.support.action||this.pressure.support.bombs.length||this.pressure.support.bullets.length||this.pressure.prediction.action||this.pressure.prediction.projectile||this.pressure.barrier.action||this.pressure.magnetic.action||this.pressure.shaftJet.action||this.pressure.anchorSweep.action||this.pressure.anchorSweep.hasDangerousFlights()||this.pressure.airspace.action||this.pressure.fracture.action||this.pressure.overpressure.action)this.pressure.update(delta);
   else{
     const traversal=this.scene.bossTraversal,linking=this.scene.facilities?.turrets.some(t=>t.model.state==='linking');
     const preparing=!this.pressure.busy()&&!linking&&!this.action&&!this.demolition&&this.clock>=this.nextAttack;
     if(!preparing||traversal.prepareAttack(delta)){
       if(this.scene.facilities?.updateBoss(delta)||this.pressure.update(delta))traversal.consumeAttackReady();
       else if(!traversal.readyPoint)traversal.update(delta);
     }
   }
   CargoEncounter.prototype.presentPlayerAction.call(this);CargoEncounter.prototype.drawParryFeedback.call(this);
 }
}
