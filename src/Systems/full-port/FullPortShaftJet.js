import { REGIONS,FLOORS } from './FullPortLayout.js';

// Trial timing/width; the 300 damage and lift destinations are confirmed design.
export const SHAFT_JET_TUNING=Object.freeze({warning:1800,active:900,recover:700,cooldown:30000,width:180});
export function shaftJetHits(a,b){return b.right>a.x-a.width/2&&b.left<a.x+a.width/2&&b.bottom>a.top&&b.top<a.bottom;}
export default class FullPortShaftJet {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.readyAt=14000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.label=this.s.add.text(0,0,'',{fontSize:'38px',color:'#fff0b0',backgroundColor:'#10151f',padding:{x:12,y:8},stroke:'#10151f',strokeThickness:3,align:'center'}).setOrigin(.5,1).setDepth(452).setVisible(false);
  this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='west').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h+3;}
 penetratingBusy(){const f=this.s.facilities,k=this.owner.skills;return k?.action?.kind==='piercing'||!!k?.beams?.length||!!f.beams?.length||f.turrets?.some(t=>t.model.owner==='boss'||t.model.state==='linking');}
 choose(){return !this.action&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!this.penetratingBusy();}
 start(){if(!this.choose())return false;const t=SHAFT_JET_TUNING,p=this.s.player.body,[left,,w]=REGIONS.find(r=>r.id==='west').bounds;
  const a=this.action={kind:'shaftJet',id:`shaft-jet-${++this.serial}`,x:Math.max(left+t.width/2,Math.min(left+w-t.width/2,p.center.x)),width:t.width,top:FLOORS.T,bottom:FLOORS.G,at:this.e.clock,stage:'warning',hit:false,lifts:new Set(),sprites:[]};
  this.readyAt=this.e.clock+t.cooldown;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.e.log('shaft-jet-warning',{castId:a.id,x:a.x,width:a.width,top:a.top,bottom:a.bottom,warningMs:t.warning});this.e.sound('destruction_charge_clean');this.e.say('井道喷流：整列已锁定！左右离开黄框；穿楼板，不能格挡。Boss 原地暴露。');this.draw(a);return true;
 }
 draw(a){const now=this.e.clock,warning=a.stage==='warning',active=a.stage==='active';this.fx.clear();if(!warning&&!active){this.label.setVisible(false);return;}
  const x=a.x-a.width/2,h=a.bottom-a.top,color=warning?0xffd369:0x9debff;
  // The exact damaging footprint stays visible through every floor and dark overlay.
  this.fx.fillStyle(color,warning?.13+.09*Math.min(1,(now-a.at)/SHAFT_JET_TUNING.warning):.24).fillRect(x,a.top,a.width,h).lineStyle(5,color,.95).strokeRect(x,a.top,a.width,h);
  for(let y=a.top+70;y<a.bottom;y+=180)this.fx.lineStyle(3,color,.8).lineBetween(a.x-22,y+20,a.x,y).lineBetween(a.x,y,a.x+22,y+20);
  const labelY=this.s.player.body.top-75;this.label.setVisible(true).setPosition(a.x,labelY).setText(warning?`井道喷流 ${(Math.max(0,SHAFT_JET_TUNING.warning-now+a.at)/1000).toFixed(1)} 秒\n← 离开黄框 → · 穿透楼板`:'井道喷流 · 喷发中\n离开光柱 · 不能格挡');
 }
 update(){const a=this.action;if(!a)return false;const e=this.e,s=this.s,t=SHAFT_JET_TUNING,now=e.clock;
  if(!this.inRegion()||!e.canBossAttack()||this.penetratingBusy()){this.cancel('region/view/penetrating changed');return false;}
  s.boss.body.setVelocity(0,0);s.bossTraversal.fx.clear();s.bossTraversal.cue?.setText('井道喷流 · 实体暴露');
  if(a.stage==='warning'&&now-a.at>=t.warning){a.stage='active';a.releasedAt=now;
   // Reuse the original animated energy sheet, never repaint the mech or stretch art.
   for(let y=a.top+40;y<a.bottom;y+=96)a.sprites.push(s.add.sprite(a.x,y,'pathbreaker_energy',0).setDepth(451).setScale(.8).setTint(0xb1f5ff).play('pathbreaker_arc_loop'));
   e.log('shaft-jet-fired',{castId:a.id,x:a.x,width:a.width});e.sound('destruction_fire_clean');
  }
  if(a.stage==='active'){
   if(now-a.releasedAt>=t.active){a.stage='recover';a.recoverAt=now;for(const sprite of a.sprites)sprite.destroy();a.sprites=[];}
   else {
    for(const l of s.facilities.lifts||[]){const b={left:l.x,right:l.x+l.w,top:l.y-369*l.scale,bottom:l.y+22};if(!a.lifts.has(l)&&shaftJetHits(a,b)){a.lifts.add(l);s.facilities.pushLiftByJet(l);e.log('shaft-jet-lift',{castId:a.id,lift:l.id});}}
    if(!a.hit&&shaftJetHits(a,s.player.body)&&!s.playerController.blinkAbility.isBlinking){a.hit=true;e.hurt('井道喷流',{amount:300,cap:300,castId:a.id});if(this.action!==a)return true;}
   }
  }else if(a.stage==='recover'&&now-a.recoverAt>=t.recover){this.cancel('complete');return true;}
  this.draw(a);return true;
 }
 cancel(reason='interrupted'){const a=this.action;if(a){for(const sprite of a.sprites)sprite.destroy();this.e.damage?.clearCast(a.id);this.e.log('shaft-jet-ended',{castId:a.id,reason});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);}this.action=null;this.fx.clear();this.label.setVisible(false);}
}
