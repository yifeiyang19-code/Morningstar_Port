import {REGIONS} from './FullPortLayout.js';
import {bridgeTarget,cutBridge} from './FullPortBridgeCut.js';
import { notifyBossAttack } from './RepairAttackGeometry.js';

// Trial cadence/footprint. Persistent unlimited bridge destruction and 300 damage are confirmed.
export const FRACTURE_TUNING=Object.freeze({warning:1800,cutting:1200,recover:800,cooldown:30000,length:700,chunk:80,above:180,below:80});
export function fractureHits(scene,a,left,right){
 const p=scene.player.body,top=a.y-FRACTURE_TUNING.above,bottom=a.y+FRACTURE_TUNING.below;
 if(p.right<=left||p.left>=right||p.bottom<=top||p.top>=bottom)return false;
 const x=Math.max(left+.01,Math.min(right-.01,p.center.x)),end=Math.min(bottom,p.center.y);
 const bridgeRows=new Set(scene.arena.data.platforms.filter(r=>r.breakable&&(r.fractureRoot??r.id)===a.target.rootId).map(r=>scene.arena.rectBindings?.get(r.id)??scene.arena.platformRects.find(v=>v[0]===r.x&&v[1]===r.y&&v[2]===r.w&&v[3]===r.h)));
 // The local blade stops at intervening terrain; it is not a floor-piercing column.
 return !(scene.arena.allRects||[]).some(r=>!bridgeRows.has(r)&&x>r[0]&&x<r[0]+r[2]&&r[1]<end&&r[1]+r[3]>top);
}
export default class FullPortFracture {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.readyAt=16000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.label=this.s.add.text(0,0,'',{fontSize:'34px',color:'#fff0b0',backgroundColor:'#10151f',padding:{x:10,y:6},stroke:'#10151f',strokeThickness:3,align:'center'}).setOrigin(.5,1).setDepth(452).setVisible(false);
  this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='bridge').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h;}
 target(){const p=this.s.player.body;return bridgeTarget(this.s,p.center.x,p.bottom);}
 choose(){return !this.action&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!!this.target();}
 start(){if(!this.choose())return false;const target=this.target();if(!target)return false;
  const t=FRACTURE_TUNING,r=target.rect,left=Math.max(r[0],Math.min(r[0]+r[2]-Math.min(t.length,r[2]),this.s.player.body.center.x-200)),right=Math.min(r[0]+r[2],left+t.length);
  const a=this.action={kind:'fracture',id:`fracture-${++this.serial}`,target,left,right,y:r[1],cursor:left,cutTo:left,at:this.e.clock,stage:'warning',hit:false,sprite:null,removed:0};
  this.readyAt=this.e.clock+t.cooldown;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.e.log('fracture-warning',{castId:a.id,left,right,y:a.y,warningMs:t.warning});this.e.sound('destruction_charge_clean');this.e.say('断层裁决：黄框锁定后向右切割！离开黄框或跳离光刃；断口永久保留。');this.draw(a);return true;
 }
 draw(a){const t=FRACTURE_TUNING,warning=a.stage==='warning';this.fx.clear();if(!warning&&a.stage!=='cutting'){this.label.setVisible(false);return;}
  const top=a.y-t.above,h=t.above+t.below,color=warning?0xffd369:0x9debff;
  this.fx.fillStyle(color,.12).fillRect(a.left,top,a.right-a.left,h).lineStyle(4,color,.95).strokeRect(a.left,top,a.right-a.left,h);
  for(let x=a.left+45;x<a.right-25;x+=100)this.fx.lineStyle(4,color,.9).lineBetween(x-12,a.y-36,x,a.y-24).lineBetween(x,a.y-24,x-12,a.y-12);
  this.fx.lineStyle(7,color,1).lineBetween(a.cursor,top,a.cursor,a.y+t.below);
  this.label.setVisible(true).setPosition((a.left+a.right)/2,top-18).setText(warning?`断层裁决 ${(Math.max(0,t.warning-this.e.clock+a.at)/1000).toFixed(1)} 秒\n→ 向右切割 · 离开黄框`:'断层裁决 → 切割中\n断口永久保留');
 }
 update(){const a=this.action;if(!a)return false;const e=this.e,s=this.s,t=FRACTURE_TUNING,now=e.clock;
  if(!this.inRegion()||!e.canBossAttack()){this.cancel('region/view changed');return false;}
  s.boss.body.setVelocity(0,0);s.bossTraversal.fx.clear();s.bossTraversal.cue?.setText('断层裁决 · 实体暴露');
  if(a.stage==='warning'&&now-a.at>=t.warning){a.stage='cutting';a.releasedAt=now;a.sprite=s.add.sprite(a.left,a.y-60,'pathbreaker_energy',0).setDepth(451).setScale(1).setTint(0xb1f5ff).play('pathbreaker_arc_loop');e.log('fracture-fired',{castId:a.id,left:a.left,right:a.right,y:a.y});e.sound('destruction_fire_clean');}
  if(a.stage==='cutting'){
   const next=Math.min(a.right,a.left+(a.right-a.left)*Math.max(0,now-a.releasedAt)/t.cutting),previous=a.cursor;
   if(!a.hit&&next>previous&&fractureHits(s,a,previous,next)&&!s.playerController.blinkAbility.isBlinking){a.hit=true;e.hurt('断层裁决',{amount:300,cap:300,castId:a.id});if(this.action!==a)return true;}
   if(next>previous)notifyBossAttack(s,{source:'boss',castId:a.id,attackId:'fracture',geometry:{type:'rect',rect:[previous,a.y-t.above,next-previous,t.above+t.below]}});
   a.cursor=next;a.sprite.setPosition(next,a.y-60);
   if(next-a.cutTo>=t.chunk||next>=a.right){const from=a.cutTo,removed=cutBridge(s,a.target,from,next);a.removed+=removed;a.cutTo=next;e.log('fracture-cut',{castId:a.id,left:from,right:next,removed,total:a.removed});}
   if(next>=a.right){a.stage='recover';a.recoverAt=now;a.sprite.destroy();a.sprite=null;}
  }else if(a.stage==='recover'&&now-a.recoverAt>=t.recover){this.cancel('complete');return true;}
  this.draw(a);return true;
 }
 cancel(reason='interrupted'){const a=this.action;if(a){
  // Flush only the already traversed tail, never future cuts. Shutdown must not create bodies.
  if(reason!=='shutdown'&&a.stage==='cutting'&&a.cursor>a.cutTo){a.removed+=cutBridge(this.s,a.target,a.cutTo,a.cursor);a.cutTo=a.cursor;}
  a.sprite?.destroy();this.e.damage?.clearCast(a.id);this.e.log('fracture-ended',{castId:a.id,reason,removed:a.removed});this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);
 }this.action=null;this.fx.clear();this.label.setVisible(false);}
}
