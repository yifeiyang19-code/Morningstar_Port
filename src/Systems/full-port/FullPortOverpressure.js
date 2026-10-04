import { notifyBossAttack } from './RepairAttackGeometry.js';
import { REGIONS } from './FullPortLayout.js';
import { buildSteamFlow } from './FullPortSteamFlow.js';
// Trial cadence; the 80/s and 480 total damage are confirmed.
export const OVERPRESSURE_TUNING=Object.freeze({warning:1800,stagger:600,duration:3600,cooldown:32000,speed:400,range:1104,spread:240,cell:24,count:3,tick:250});
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
// Map data owns the mouth separately from the friendly steam footprint.
// Old point fixtures remain compatible until they supply explicit origins.
const mouth=n=>({...n,x:n.mouthX??n.x,y:n.mouthY??n.y});
export function overpressurePlacement(s){
 const p=s.player.body,x=p.center.x,y=p.bottom,rects=s.arena.allRects;
 const floor=rects.find(r=>Math.abs(r[1]-y)<5&&r[0]<=x-740&&r[0]+r[2]>=x+100);
 if(!floor)return null;
 const retreat=[x-730,y-p.height-16,750,p.height+15];
 if(rects.some(r=>r!==floor&&overlap(retreat,r)))return null;
 if((s.layout.lifts||[]).some(l=>overlap(retreat,[l.x,y-200,l.w,201])))return null;
 const groups=(s.westValves?.bossGroups?.()??[]).filter(g=>g.id!==undefined&&g.vents?.length===OVERPRESSURE_TUNING.count&&g.vents.every(n=>Number.isFinite(mouth(n).x)&&Number.isFinite(mouth(n).y)&&[1,-1].includes(n.direction)));
 const distance=g=>Math.min(...g.vents.map(mouth).map(n=>Math.hypot(n.x-x,n.y-y)));
 groups.sort((a,b)=>distance(a)-distance(b)||String(a.id).localeCompare(String(b.id)));
 const group=groups.find(g=>!g.vents.map(mouth).some(n=>rects.some(r=>overlap([n.x-24,n.y-24,48,48],r))));
 if(!group)return null;
 return {x,y,floor,left:x-730,groupId:group.id,vents:group.vents.map(n=>({...n})),nozzles:group.vents.map(mouth)};
}
export default class FullPortOverpressure {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.cast=null;this.readyAt=20000;this.serial=0;if(this.s.anims&&!this.s.anims.exists('fullport_steam_anim'))this.s.anims.create({key:'fullport_steam_anim',frames:this.s.anims.generateFrameNumbers('fullport_steam',{start:0,end:5}),frameRate:10,repeat:-1});this.fx=this.s.add.graphics().setDepth(450);this.s.events.once('shutdown',()=>this.cancel('shutdown'));}
 emitVent(name,n,extra={}){
  const cast=this.cast;if(!cast)return;
  const data={castId:cast.id,groupId:cast.groupId,ventId:n.id??`${cast.groupId}-${n.index+1}`,index:n.index,x:n.x,y:n.y,direction:n.direction,
   worldMs:this.s.clocks?.worldNow??this.e.clock,temporary:this.s.westValves?.temporary??this.s.westValves?.snapshot?.().temporary??true,owner:'boss',...extra};
  this.s.events.emit?.(name,data);this.e.log(name,data);return data;
 }
 occupied(){return !!this.cast;}
 inRegion(){const p=this.s.player.body;return REGIONS.filter(r=>r.id==='underWest').some(r=>{const[x,y,w,h]=r.bounds;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h;});}
 blocked(){const o=this.owner;return !!(o.skills?.fields?.length||o.skills?.action?.kind==='scavenger'||o.action?.kind==='gravity'||o.barrier?.action||o.barrier?.barrier||o.airspace?.occupied());}
 choose(){return !this.occupied()&&!this.blocked()&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!!overpressurePlacement(this.s);}
 start(){if(!this.choose())return false;const proof=overpressurePlacement(this.s),t=OVERPRESSURE_TUNING,now=this.e.clock,id=`overpressure-${++this.serial}`;
  this.cast={...proof,id,at:now,vents:proof.vents.map(n=>({...n})),nextDamage:now,nozzles:proof.nozzles.map((n,i)=>({...n,index:i,stage:'warning',fireAt:now+t.warning+i*t.stagger,stopAt:now+t.warning+i*t.stagger+t.duration,cells:[],arrivals:new Map(),sprites:[],nozzleSprite:this.s.add.image(n.x,n.y,'fullport_steam_nozzle').setOrigin(.5,0).setRotation(n.direction*Math.PI/2).setScale(25/12).setDepth(449),maskGraphic:this.s.add.graphics().setVisible(false),label:this.s.add.text(n.x,n.y-110,`${i+1} 蒸汽预警`,{fontSize:'26px',color:'#fff0b0',backgroundColor:'#142333'}).setOrigin(.5,1).setDepth(452)}))};
  for(const n of this.cast.nozzles)this.emitVent('vent-warning',n,{warningMs:n.fireAt-now,fireAt:n.fireAt,stopAt:n.stopAt});
  this.action={id,at:now};this.readyAt=now+t.cooldown;this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();this.s.boss.play('boss_attack_anim',true);this.e.log('overpressure-warning',{castId:id,groupId:proof.groupId,nozzles:proof.nozzles,left:proof.left,warningMs:t.warning});this.e.say('管网超压：封闭管组的喷口依序喷发；离开蒸汽，打开支线阀可立即停止该组！');this.e.sound('destruction_charge_clean');this.draw();return true;
 }
 groupClosed(id){return (this.s.westValves?.bossGroups?.()??[]).some(g=>g.id===id);}
 update(){if(!this.action)return false;if(!this.groupClosed(this.cast?.groupId)){this.clear('valve-open');return false;}if(!this.inRegion()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();if(this.e.clock>=this.action.at+OVERPRESSURE_TUNING.warning+2*OVERPRESSURE_TUNING.stagger){this.action=null;this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+800);}return true;}
 flow(n){const t=OVERPRESSURE_TUNING,now=this.e.clock,cells=buildSteamFlow(this.s.arena.allRects,n,t),next=new Map();
  for(const c of cells){const old=n.arrivals.get(c.key),parent=next.get(c.parentKey),oldParent=n.arrivals.get(c.parentKey);const stable=old&&old.parent===c.parentKey&&(!c.parentKey||parent?.arrival===oldParent?.arrival);const arrival=stable?old.arrival:(n.built?now:n.fireAt)+c.distance/t.speed*1000;next.set(c.key,{parent:c.parentKey,arrival});c.arrival=arrival;}
  n.built=true;n.arrivals=next;n.cells=cells.filter(c=>now>=c.arrival&&now<n.stopAt+c.distance/t.speed*1000);
 }
 tick(){if(this.s.inspection||this.e.result){this.cancel('inactive');return;}if(!this.cast)return;const now=this.e.clock,t=OVERPRESSURE_TUNING;
  if(this.action&&!this.e.canBossAttack())this.cancel('outside-view');if(!this.cast)return;
  if(!this.inRegion())this.cancel('region-left');if(!this.cast)return;
  const cast=this.cast;if(!this.groupClosed(cast.groupId)){this.clear('valve-open');return;}
  for(const n of [...cast.nozzles]){
   if(n.stage==='warning'&&now>=n.fireAt){n.stage='active';this.emitVent('vent-erupt',n,{durationMs:n.stopAt-n.fireAt});if(!cast.burstEmitted){cast.burstEmitted=true;const data={groupId:cast.groupId,vents:cast.vents.map(v=>({...v})),owner:'boss'};this.s.events.emit?.('vent-burst',data);this.e.log('vent-burst',data);}this.e.log('overpressure-fired',{castId:cast.id,groupId:cast.groupId,index:n.index,x:n.x,y:n.y});this.e.sound('destruction_fire_clean');}
   if(n.stage==='active'){this.flow(n);if(now>=n.stopAt+t.range/t.speed*1000+100){this.remove(n);continue;}}
  }
  if(this.s.clocks?.worldDelta!==0&&cast.repairAt!==now){cast.repairAt=now;for(const n of cast.nozzles)for(const cell of n.cells)if(cell.arrival<=now&&now<n.stopAt+cell.distance/t.speed*1000)notifyBossAttack(this.s,{source:'boss',castId:cast.id,attackId:`overpressure-${n.index}`,geometry:{type:'rect',rect:[cell.x,cell.y,cell.w,cell.h]}});}
  // An actual steam impact can itself complete a valve; ownership changes
  // before this frame's player damage, without retaining a hostile steam tail.
  if(!this.groupClosed(cast.groupId)){this.clear('valve-open');return;}
  while(now>=cast.nextDamage){const damageAt=cast.nextDamage;cast.nextDamage+=t.tick;const p=this.s.player.body,hit=cast.nozzles.some(n=>n.cells.some(c=>c.arrival<=damageAt&&damageAt<n.stopAt+c.distance/t.speed*1000&&overlap([p.x,p.y,p.width,p.height],[c.x,c.y,c.w,c.h])));
   if(hit&&!this.s.playerController?.blinkAbility?.isBlinking)this.e.hurt('管网超压',{amount:20,cap:480,castId:cast.id,dot:true});if(this.cast!==cast)return;
  }
  if(this.cast===cast&&!cast.nozzles.length)this.clear('complete');else this.draw();
 }
 draw(){this.fx.clear();const cast=this.cast;if(!cast)return;const now=this.e.clock;
  for(const n of cast.nozzles){const warning=n.stage==='warning',arrow=n.direction===1?'→':'←';n.label.setText(warning?`${n.index+1} 蒸汽 ${(Math.max(0,n.fireAt-now)/1000).toFixed(1)} 秒 ${arrow}`:`高温蒸汽 ${arrow}`).setVisible(warning||now<n.stopAt);
   // These are danger footprints, not replacement environment art. Damage uses these exact cells.
   if(warning)this.fx.lineStyle(4,0xffd369,.9).strokeRect(n.x+(n.direction===1?0:-120),n.y-24,120,48);
   for(const c of n.cells)this.fx.fillStyle(c.leak?0x9eeaff:0xffdcb0,.32+.13*Math.sin(now/100+c.distance/30)).fillRect(c.x,c.y,c.w,c.h);
   n.maskGraphic.clear().fillStyle(0xffffff,1);for(const c of n.cells)n.maskGraphic.fillRect(c.x,c.y,c.w,c.h);if(!n.mask)n.mask=n.maskGraphic.createGeometryMask();
   const samples=n.cells.filter((_,i)=>i%8===0);
   while(n.sprites.length>samples.length)n.sprites.pop().destroy();
   samples.forEach((c,i)=>{let sprite=n.sprites[i];if(!sprite){sprite=n.sprites[i]=this.s.add.sprite(0,0,'fullport_steam',0).setDepth(451).setScale(25/12).setTint(0xffe4bd).setAlpha(.65).setMask(n.mask).play('fullport_steam_anim');}sprite.setPosition(c.x+c.w/2,c.y+c.h/2);if(sprite.anims&&!sprite.anims.isPlaying)sprite.play('fullport_steam_anim');});
  }
 }
 remove(n,reason=n.endReason??'complete'){if(!n.endEmitted){n.endEmitted=true;this.emitVent('vent-end',n,{reason});}n.label.destroy();n.nozzleSprite.destroy();n.maskGraphic.destroy();n.mask?.destroy();n.sprites.forEach(s=>s.destroy());const a=this.cast?.nozzles;if(a&&a.includes(n))a.splice(a.indexOf(n),1);}
 clear(reason){const c=this.cast;if(c){for(const n of [...c.nozzles])this.remove(n,reason);this.e.damage?.clearCast(c.id);this.e.log('overpressure-ended',{castId:c.id,reason});}this.cast=null;this.action=null;this.fx.clear();}
 cancel(reason='interrupted'){if(!this.cast)return;if(['inspection','inactive','restart','encounter ended','shutdown'].includes(reason)){this.clear(reason);return;}this.action=null;for(const n of [...this.cast.nozzles]){if(n.stage==='warning')this.remove(n,reason);else {n.endReason??=reason;n.stopAt=Math.min(n.stopAt,this.e.clock);}}if(!this.cast.nozzles.length)this.clear(reason);this.draw();}
}
