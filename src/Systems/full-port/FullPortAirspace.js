import { notifyBossAttack } from './RepairAttackGeometry.js';
import { REGIONS } from './FullPortLayout.js';
import PlayerAbilityConfig from '../../PlayerAbilities/PlayerAbilityConfig.js';
import { segmentRectFraction } from './FullPortArsenal.js';

// Trial timing and placement; only 200 per mine / 600 per cast are confirmed.
export const AIRSPACE_TUNING=Object.freeze({reveal:1200,stagger:500,countdown:2500,lifetime:12000,cooldown:32000,triggerRadius:150,blastRadius:170,count:3,spacing:180,escapeHalf:600});
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
const distance=(m,p)=>Math.hypot(m.x-Math.max(p.x,Math.min(m.x,p.x+p.width)),m.y-Math.max(p.y,Math.min(m.y,p.bottom)));
// One continuous floor, clear standing-height corridor and two destinations
// beyond every explosion. No jump, Dash, lift or destructible route is assumed.
export function airspacePlacement(s,candidate=null){
 const p=s.player.body,t=AIRSPACE_TUNING,x=candidate?.x??p.center.x,y=candidate?.y??p.bottom;
 const half=t.escapeHalf,w=p.width,h=Math.max(p.height+16,120),speed=(s.playerController?.config||PlayerAbilityConfig).runSpeed;
 // Nearest safe side is at most this far away even from between the mines.
 // Reserve a full second for reaction / falling, without relying on Dash.
 const retreat=t.spacing+t.blastRadius+w/2+32;
 if(!Number.isFinite(x)||!Number.isFinite(y)||speed<=0||retreat/speed+1>t.countdown/1000)return null;
 const floor=s.arena.allRects.find(r=>Math.abs(r[1]-y)<4&&r[0]<=x-half-w&&r[0]+r[2]>=x+half+w);
 if(!floor)return null;
 const corridor=[x-half-w/2,floor[1]-h,2*half+w,h-1];
 if(s.arena.allRects.some(r=>r!==floor&&overlap(corridor,r)))return null;
 if((s.layout.lifts||[]).some(l=>x+half+w>l.x&&x-half-w<l.x+l.w))return null;
 // Reject a ramp crossing the walking envelope, not its whole bounding box.
 for(const r of s.layout.stairs||[]){const lo=Math.max(corridor[0],Math.min(r.x1,r.x2)),hi=Math.min(corridor[0]+corridor[2],Math.max(r.x1,r.x2));if(lo>hi)continue;const at=v=>r.y1+(r.y2-r.y1)*(v-r.x1)/(r.x2-r.x1);if(Math.max(at(lo),at(hi))>floor[1]-h&&Math.min(at(lo),at(hi))<floor[1]+8)return null;}
 return {x,y:floor[1],floor,left:x-half,right:x+half};
}

export default class FullPortAirspace {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.mines=[];this.effects=[];this.cast=null;this.readyAt=18000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 occupied(){return !!this.action||this.mines.length>0;}
 inRegion(){const [x,y,w,h]=REGIONS.find(r=>r.id==='east').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h+3;}
 blocked(){const o=this.owner;return !!(o.skills?.fields?.length||o.skills?.action?.kind==='scavenger'||o.barrier?.action||o.barrier?.barrier||o.action?.kind==='gravity'||o.overpressure?.occupied());}
 choose(){return !this.occupied()&&!this.blocked()&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!!airspacePlacement(this.s);}
 start(){if(!this.choose())return false;const proof=airspacePlacement(this.s),t=AIRSPACE_TUNING,now=this.e.clock,id=`airspace-${++this.serial}`;
  this.cast={...proof,id,at:now};this.action={id,at:now,stage:'deploy'};this.readyAt=now+t.cooldown;
  for(let i=0;i<t.count;i++){const x=proof.x+(i-1)*t.spacing,y=proof.y-95;
   const sprite=this.s.add.sprite(x,y,'purge_bomb',0).setScale(2).setDepth(451).setTint(0x9edfff).setAlpha(.55).play('purge_bomb_spin_anim');
   const label=this.s.add.text(x,y-65,'显形',{fontSize:'28px',color:'#ffffff',backgroundColor:'#142333',padding:{x:6,y:3}}).setOrigin(.5,1).setDepth(452);
   this.mines.push({id,index:i,x,y,stage:'revealed',armAt:now+t.reveal+i*t.stagger,expires:now+t.reveal+i*t.stagger+t.lifetime,sprite,label});
  }
  this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.e.log('airspace-warning',{castId:id,x:proof.x,y:proof.y,left:proof.left,right:proof.right});this.e.say('空域封锁：浮游雷分批武装；进入黄圈后倒计时，左右走出红圈！');this.e.sound('drone_locking_beep_clean');this.draw();return true;
 }
 update(){if(!this.action)return false;if(!this.inRegion()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();if(this.e.clock-this.action.at>=AIRSPACE_TUNING.reveal+(AIRSPACE_TUNING.count-1)*AIRSPACE_TUNING.stagger){this.action=null;this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+800);}return true;}
 remove(m,reason){if(!this.mines.includes(m))return;m.sprite.destroy();m.label.destroy();this.mines.splice(this.mines.indexOf(m),1);this.e.log('airspace-ended',{castId:m.id,index:m.index,reason});}
 tick(){if(this.s.inspection||this.e.result){this.cancel('inactive');return;}const now=this.e.clock,t=AIRSPACE_TUNING;
  // Encounter ticks hazards before updating the Boss action. Recheck visibility
  // here so a lost-view deployment cannot arm a batch on its deadline frame.
  if(this.action&&!this.e.canBossAttack())this.cancel('outside-view');
  for(const f of [...this.effects])if(now>=f.until){f.sprite.destroy();this.effects.splice(this.effects.indexOf(f),1);}
  if(this.cast){const proof=airspacePlacement(this.s,this.cast);if(!proof||Math.abs(proof.y-this.cast.y)>.1){this.cancel('escape-changed');return;}}
  for(const m of [...this.mines]){
   if(!this.inRegion()&&m.stage!=='triggered'){this.remove(m,'region-left');continue;}
   if(m.stage!=='triggered'&&now>=m.expires){this.remove(m,'expired');continue;}
   if(m.stage==='revealed'&&now>=m.armAt){m.stage='armed';m.sprite.setAlpha(1).setTint(0xffd369);this.e.log('airspace-armed',{castId:m.id,index:m.index});}
   const p=this.s.player.body;
   if(m.stage==='armed'&&distance(m,p)<=t.triggerRadius){
    // Airborne entries must still be able to land in the proven clear corridor.
    if(p.bottom<this.cast.y-180||p.bottom>this.cast.y+8||p.center.x<this.cast.left||p.center.x>this.cast.right){this.remove(m,'unsafe-entry');continue;}
    m.stage='triggered';m.explodeAt=now+t.countdown;m.sprite.setTint(0xff6752);this.e.log('airspace-triggered',{castId:m.id,index:m.index,x:m.x,y:m.y,explodeAt:m.explodeAt});this.e.sound('drone_locking_beep_clean');
   }
   if(m.stage==='triggered'&&now>=m.explodeAt){
    this.e.log('airspace-exploded',{castId:m.id,index:m.index,x:m.x,y:m.y});
    notifyBossAttack(this.s,{source:'boss',castId:m.id,attackId:`airspace-${m.index}`,geometry:{type:'circle',x:m.x,y:m.y,radius:t.blastRadius,occlusion:{origin:[m.x,m.y],rows:'all'}}});
    const tx=Math.max(p.x,Math.min(m.x,p.x+p.width)),ty=Math.max(p.y,Math.min(m.y,p.bottom));
    const covered=this.s.arena.allRects.some(r=>segmentRectFraction(m.x,m.y,tx,ty,r)!==null);
    const hit=distance(m,p)<=t.blastRadius&&!covered&&!this.s.playerController?.blinkAbility?.isBlinking;
    const sprite=this.s.add.sprite(m.x,m.y,'pathbreaker_energy',0).setScale(2).setDepth(451).setTint(0xffb36d).play('pathbreaker_arc_loop');this.effects.push({sprite,until:now+260});
    this.remove(m,'exploded');this.e.sound('drone_bomb_explosion_clean');if(hit)this.e.hurt('空域封锁',{amount:200,cap:600,castId:m.id});if(this.e.result)break;
   }
  }
  this.cleanupCast();this.draw();
 }
 cleanupCast(){if(this.cast&&!this.mines.length&&!this.action){this.e.damage?.clearCast(this.cast.id);this.cast=null;}}
 draw(){this.fx.clear();const t=AIRSPACE_TUNING;for(const m of this.mines){const triggered=m.stage==='triggered',color=triggered?0xff6752:m.stage==='armed'?0xffd369:0x9edfff,r=triggered?t.blastRadius:t.triggerRadius;
   this.fx.lineStyle(triggered?5:3,color,.85).strokeCircle(m.x,m.y,r);m.label.setText(triggered?`${Math.max(0,(m.explodeAt-this.e.clock)/1000).toFixed(1)} 秒`:m.stage==='armed'?'警戒圈':'显形 · 未武装');
  }}
 cancel(reason='interrupted'){this.action=null;const clear=['shutdown','inactive','inspection','result','restart','encounter ended','escape-changed'].includes(reason);
  for(const m of [...this.mines])if(clear||(m.stage==='revealed'&&reason!=='console-emp'))this.remove(m,reason);
  if(clear){for(const f of this.effects)f.sprite.destroy();this.effects=[];}this.cleanupCast();this.draw();
 }
}
