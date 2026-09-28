import { REGIONS } from './FullPortLayout.js';

// Trial cadence and travel; the 250 damage budget is confirmed design.
export const MAGNETIC_TUNING=Object.freeze({warning:1400,speed:160,distance:320,recover:700,cooldown:26000,passage:48});
const overlap=(a,b)=>a[0]<b[0]+b[2]-.01&&a[0]+a[2]>b[0]+.01&&a[1]<b[1]+b[3]-.01&&a[1]+a[3]>b[1]+.01;
const rect=b=>[b.x,b.y,b.width,b.height];
export function cargoStack(scene,base){
 if(!base||!base.loose||base.fixed||base.cluster!=='cargo'||base.hp<=0)return [];
 const group=[base];let changed=true;
 while(changed){changed=false;for(const box of scene.crateSprites){if(box.hp<=0||group.includes(box))continue;
  if(group.some(b=>Math.abs(box.y+box.h-b.y)<3&&box.x<b.x+b.w-4&&box.x+box.w>b.x+4)){
   if(box.fixed||box.cluster!=='cargo')return [];group.push(box);changed=true;
  }
 }}return group;
}
export function supported(scene,group,dx=0){
 const own=new Set(group.map(b=>b.values));
 return group.every(b=>{
  const spans=scene.arena.allRects.filter(r=>Math.abs(r[1]-b.y-b.h)<3).map(r=>[r[0]+(own.has(r)?dx:0),r[0]+r[2]+(own.has(r)?dx:0)]).sort((a,b)=>a[0]-b[0]);
  let edge=b.x+dx+2;for(const [lo,hi] of spans){if(lo>edge+.1)break;if(hi>edge)edge=hi;}return edge>=b.x+dx+b.w-2;
 });
}
// Continuous horizontal sweep, preserving a usable gap beside external obstacles.
export function magneticTravel(scene,group,dx){
 let free=Math.abs(dx);const dir=Math.sign(dx),own=new Set(group.map(b=>b.values));
 for(const b of group)for(const r of scene.arena.allRects){if(own.has(r)||r[1]>=b.y+b.h-.1||r[1]+r[3]<=b.y+.1)continue;
  if(overlap(b.values,r))return 0;
  const gap=dir>0?r[0]-b.x-b.w:b.x-r[0]-r[2];if(gap>=-.1)free=Math.min(free,Math.max(0,gap-MAGNETIC_TUNING.passage));
 }
 // Sample support at small increments, so a narrow pit cannot be crossed by a long frame.
 for(let d=0;d<=free;d+=Math.min(4,free-d)||1){if(!supported(scene,group,dir*d))return dir*Math.max(0,d-4);if(d===free)break;}
 return dir*free;
}
export default class FullPortMagnetic {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.pending=null;this.readyAt=12000;this.serial=0;
  this.fx=this.s.add.graphics().setDepth(450);this.label=this.s.add.text(0,0,'',{fontSize:'25px',color:'#aaf5ff',stroke:'#102030',strokeThickness:5}).setOrigin(.5,1).setDepth(451).setVisible(false);
  this.s.events.once('shutdown',()=>this.cancel('shutdown'));
 }
 inCargo(){const [x,y,w,h]=REGIONS.find(r=>r.id==='cargo').bounds,p=this.s.player.body;return p.center.x>=x&&p.center.x<=x+w&&p.bottom>=y&&p.bottom<=y+h+3;}
 choose(){this.pending=null;if(this.action||this.e.clock<this.readyAt||!this.inCargo()||!this.e.canBossAttack())return false;
  const p=this.s.player.body;for(const base of [...this.s.crateSprites].sort((a,b)=>Math.abs(a.x-p.center.x)-Math.abs(b.x-p.center.x))){
   if(Math.abs(base.y+base.h-p.bottom)>600||Math.abs(base.x+base.w/2-p.center.x)>1800)continue;
   const group=cargoStack(this.s,base);if(!group.length)continue;
   const preferred=p.center.x>=base.x+base.w/2?1:-1;
   for(const direction of [preferred,-preferred])if(Math.abs(magneticTravel(this.s,group,direction*MAGNETIC_TUNING.distance))>=80){this.pending={base,direction};return true;}
  }return false;
 }
 start(plan=this.pending){if(this.action||this.e.clock<this.readyAt||!this.inCargo()||!this.e.canBossAttack())return false;if(!plan){if(!this.choose())return false;plan=this.pending;}
  const group=cargoStack(this.s,plan.base),direction=Math.sign(plan.direction);if(!group.length||!direction)return false;
  const distance=Math.abs(magneticTravel(this.s,group,direction*MAGNETIC_TUNING.distance));if(distance<80)return false;
  const a=this.action={id:`magnetic-${++this.serial}`,kind:'magnetic',group,direction,distance,moved:0,at:this.e.clock,stage:'warning',hit:false};this.readyAt=this.e.clock+MAGNETIC_TUNING.cooldown;this.pending=null;
  for(const b of group)b.magneticLocked=true;this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  this.e.log('magnetic-warning',{castId:a.id,crates:group.map(b=>b.id),direction,distance});this.e.sound('destruction_charge_clean');this.e.say('磁轨牵引：箭头方向已锁定；避开箱侧夹道，Boss 原地暴露。');return true;
 }
 actorShift(actor,dx,group){const p=actor.body,r=rect(p),own=new Set(group.map(b=>b.values));
  const sweep=[Math.min(r[0],r[0]+dx),r[1]+.1,r[2]+Math.abs(dx),r[3]-.2];
  if(this.s.arena.allRects.some(o=>!own.has(o)&&overlap(sweep,o)))return false;
  actor.x+=dx;p.updateFromGameObject();if(p.prev)p.prev.x+=dx;if(p.prevFrame)p.prevFrame.x+=dx;return true;
 }
 move(a,dx){
  const s=this.s,p=s.player.body,pr=rect(p),boss=rect(s.boss.body);
  if(a.group.some(b=>overlap([b.x+Math.min(0,dx),b.y,b.w+Math.abs(dx),b.h],boss)))return false;
  let shift=0,rider=false;
  for(const b of a.group){if(Math.abs(p.bottom-b.y)<4&&p.right>b.x+2&&p.left<b.x+b.w-2){shift=dx;rider=true;break;}
   if(overlap([b.x+Math.min(0,dx),b.y,b.w+Math.abs(dx),b.h],pr)){const needed=dx>0?b.x+b.w+dx-p.left:b.x+dx-p.right;shift=dx>0?Math.max(shift,needed):Math.min(shift,needed);}
  }
  if(shift&&!this.actorShift(s.player,shift,a.group)){
   // A carrier approaching a roof is stopped without damage. Only side compression is a squeeze.
   if(!rider&&!a.hit){a.hit=true;this.e.log('magnetic-pinch',{castId:a.id});this.e.hurt('磁轨牵引夹挤',{amount:250,cap:250,castId:a.id});}return false;
  }
  for(const b of a.group){b.x+=dx;b.sprite.x=b.x;b.values[0]=b.x;b.obj.setPosition(b.x+b.w/2,b.y+b.h/2);b.obj.body.updateFromGameObject();}s.arena.sync();a.moved+=Math.abs(dx);return true;
 }
 update(delta=16.667){const a=this.action;if(!a)return false;
  if(!this.inCargo()||!this.e.canBossAttack()||a.group.some(b=>b.hp<=0||!this.s.arena.allRects.includes(b.values))||!supported(this.s,a.group)){this.cancel('region/view/support changed');return false;}
  // A newly landed crate was not part of the visible lock. Never silently acquire it
  // or pull its supporting box away underneath it; release and let normal gravity resume.
  const liveGroup=cargoStack(this.s,a.group[0]);
  if(liveGroup.length!==a.group.length||liveGroup.some(b=>!a.group.includes(b))){this.cancel('stack changed');return false;}
  this.s.boss.body.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.bossTraversal.cue?.setText('磁轨牵引 · 实体暴露');this.fx.clear();const base=a.group[0],now=this.e.clock;
  this.label.setVisible(true).setPosition(base.x+base.w/2,Math.min(...a.group.map(b=>b.y))-35).setText(`磁轨牵引 ${a.direction>0?'→':'←'} · ${a.stage==='warning'?'方向锁定':a.stage==='pull'?'牵引':'收势'}`);
  for(const b of a.group){this.fx.lineStyle(4,0x73e8ff,.8).strokeRect(b.x,b.y,b.w,b.h);const x=b.x+b.w/2,y=b.y+b.h/2,end=x+a.direction*140;this.fx.lineBetween(x,y,end,y).lineBetween(end,y,end-a.direction*30,y-24).lineBetween(end,y,end-a.direction*30,y+24);}
  if(a.stage==='warning'&&now-a.at>=MAGNETIC_TUNING.warning){a.stage='pull';this.e.log('magnetic-pull',{castId:a.id});}
  if(a.stage==='pull'){
   const requested=a.direction*Math.min(a.distance-a.moved,MAGNETIC_TUNING.speed*Math.min(Math.max(delta,0),50)/1000),dx=magneticTravel(this.s,a.group,requested);
   if(Math.abs(dx)<.01||!this.move(a,dx)||a.moved>=a.distance-.01){if(this.action!==a)return true;a.stage='recover';a.recoverAt=now;this.e.log('magnetic-stopped',{castId:a.id,moved:a.moved});}
  }else if(a.stage==='recover'&&now-a.recoverAt>=MAGNETIC_TUNING.recover)this.cancel('complete');return true;
 }
 cancel(reason='interrupted'){const a=this.action;if(a){for(const b of a.group)b.magneticLocked=false;this.e.log('magnetic-ended',{castId:a.id,reason,moved:a.moved});this.e.damage?.clearCast(a.id);this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);}
  this.action=null;this.pending=null;this.fx.clear();this.label.setVisible(false);
 }
}
