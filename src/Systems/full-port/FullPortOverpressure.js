import { REGIONS } from './FullPortLayout.js';
import { buildSteamFlow } from './FullPortSteamFlow.js';
// Trial cadence; the 80/s and 480 total damage are confirmed.
export const OVERPRESSURE_TUNING=Object.freeze({warning:1800,stagger:600,duration:3600,cooldown:32000,speed:400,range:1104,spread:240,cell:24,count:3,tick:250});
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
export function overpressurePlacement(s){
 const p=s.player.body,x=p.center.x,y=p.bottom,rects=s.arena.allRects;
 const floor=rects.find(r=>Math.abs(r[1]-y)<5&&r[0]<=x-740&&r[0]+r[2]>=x+100);
 if(!floor)return null;
 const retreat=[x-730,y-p.height-16,750,p.height+15];
 if(rects.some(r=>r!==floor&&overlap(retreat,r)))return null;
 if((s.layout.lifts||[]).some(l=>overlap(retreat,[l.x,y-200,l.w,201])))return null;
 const nozzles=Array.from({length:3},(_,i)=>({x:x-440+i*240,y:y-48,direction:1}));
 if(nozzles.some(n=>rects.some(r=>overlap([n.x-24,n.y-24,48,48],r))))return null;
 return {x,y,floor,left:x-730,nozzles};
}
export default class FullPortOverpressure {
 constructor(owner){this.owner=owner;this.e=owner.e;this.s=owner.scene;this.action=null;this.cast=null;this.readyAt=20000;this.serial=0;if(this.s.anims&&!this.s.anims.exists('fullport_steam_anim'))this.s.anims.create({key:'fullport_steam_anim',frames:this.s.anims.generateFrameNumbers('fullport_steam',{start:0,end:5}),frameRate:10,repeat:-1});this.fx=this.s.add.graphics().setDepth(450);this.s.events.once('shutdown',()=>this.cancel('shutdown'));}
 occupied(){return !!this.cast;}
 inRegion(){const p=this.s.player.body;return REGIONS.filter(r=>r.id==='underWest').some(r=>{const[x,y,w,h]=r.bounds;return p.center.x>=x&&p.center.x<x+w&&p.bottom>=y&&p.bottom<=y+h;});}
 blocked(){const o=this.owner;return !!(o.skills?.fields?.length||o.skills?.action?.kind==='scavenger'||o.action?.kind==='gravity'||o.barrier?.action||o.barrier?.barrier||o.airspace?.occupied());}
 choose(){return !this.occupied()&&!this.blocked()&&this.e.clock>=this.readyAt&&this.inRegion()&&this.e.canBossAttack()&&!!overpressurePlacement(this.s);}
 start(){if(!this.choose())return false;const proof=overpressurePlacement(this.s),t=OVERPRESSURE_TUNING,now=this.e.clock,id=`overpressure-${++this.serial}`;
  this.cast={...proof,id,at:now,nextDamage:now,nozzles:proof.nozzles.map((n,i)=>({...n,index:i,stage:'warning',fireAt:now+t.warning+i*t.stagger,stopAt:now+t.warning+i*t.stagger+t.duration,cells:[],arrivals:new Map(),sprites:[],nozzleSprite:this.s.add.image(n.x,n.y,'fullport_steam_nozzle').setOrigin(.5,0).setRotation(Math.PI/2).setScale(25/12).setDepth(449),maskGraphic:this.s.add.graphics().setVisible(false),label:this.s.add.text(n.x,n.y-110,`${i+1} 蒸汽预警`,{fontSize:'26px',color:'#fff0b0',backgroundColor:'#142333'}).setOrigin(.5,1).setDepth(452)}))};
  this.action={id,at:now};this.readyAt=now+t.cooldown;this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();this.s.boss.play('boss_attack_anim',true);this.e.log('overpressure-warning',{castId:id,nozzles:proof.nozzles,left:proof.left,warningMs:t.warning});this.e.say('管网超压：喷口依序向右喷发；向左撤离，箱后漏流到达才受伤！');this.e.sound('destruction_charge_clean');this.draw();return true;
 }
 update(){if(!this.action)return false;if(!this.inRegion()||!this.e.canBossAttack()){this.cancel('region/view changed');return false;}this.s.boss.setVelocity(0,0);this.s.bossTraversal?.fx.clear();if(this.e.clock>=this.action.at+OVERPRESSURE_TUNING.warning+2*OVERPRESSURE_TUNING.stagger){this.action=null;this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+800);}return true;}
 flow(n){const t=OVERPRESSURE_TUNING,now=this.e.clock,cells=buildSteamFlow(this.s.arena.allRects,n,t),next=new Map();
  for(const c of cells){const old=n.arrivals.get(c.key),parent=next.get(c.parentKey),oldParent=n.arrivals.get(c.parentKey);const stable=old&&old.parent===c.parentKey&&(!c.parentKey||parent?.arrival===oldParent?.arrival);const arrival=stable?old.arrival:(n.built?now:n.fireAt)+c.distance/t.speed*1000;next.set(c.key,{parent:c.parentKey,arrival});c.arrival=arrival;}
  n.built=true;n.arrivals=next;n.cells=cells.filter(c=>now>=c.arrival&&now<n.stopAt+c.distance/t.speed*1000);
 }
 tick(){if(this.s.inspection||this.e.result){this.cancel('inactive');return;}if(!this.cast)return;const now=this.e.clock,t=OVERPRESSURE_TUNING;
  if(this.action&&!this.e.canBossAttack())this.cancel('outside-view');if(!this.cast)return;
  if(!this.inRegion())this.cancel('region-left');if(!this.cast)return;
  const cast=this.cast;
  for(const n of [...cast.nozzles]){
   if(n.stage==='warning'&&now>=n.fireAt){n.stage='active';this.e.log('overpressure-fired',{castId:cast.id,index:n.index,x:n.x,y:n.y});this.e.sound('destruction_fire_clean');}
   if(n.stage==='active'){this.flow(n);if(now>=n.stopAt+t.range/t.speed*1000+100){this.remove(n);continue;}}
  }
  if(this.s.clocks?.worldDelta!==0&&cast.repairAt!==now){cast.repairAt=now;for(const n of cast.nozzles)for(const cell of n.cells)if(cell.arrival<=now&&now<n.stopAt+cell.distance/t.speed*1000)this.s.repairSquad?.bossHit({source:'boss',castId:cast.id,attackId:`overpressure-${n.index}`,geometry:{type:'rect',rect:[cell.x,cell.y,cell.w,cell.h]}});}
  while(now>=cast.nextDamage){const damageAt=cast.nextDamage;cast.nextDamage+=t.tick;const p=this.s.player.body,hit=cast.nozzles.some(n=>n.cells.some(c=>c.arrival<=damageAt&&damageAt<n.stopAt+c.distance/t.speed*1000&&overlap([p.x,p.y,p.width,p.height],[c.x,c.y,c.w,c.h])));
   if(hit&&!this.s.playerController?.blinkAbility?.isBlinking)this.e.hurt('管网超压',{amount:20,cap:480,castId:cast.id,dot:true});if(this.cast!==cast)return;
  }
  if(this.cast===cast&&!cast.nozzles.length)this.clear('complete');else this.draw();
 }
 draw(){this.fx.clear();const cast=this.cast;if(!cast)return;const now=this.e.clock;
  for(const n of cast.nozzles){const warning=n.stage==='warning';n.label.setText(warning?`${n.index+1} 蒸汽 ${(Math.max(0,n.fireAt-now)/1000).toFixed(1)} 秒 →`:'高温蒸汽 →').setVisible(warning||now<n.stopAt);
   // These are danger footprints, not replacement environment art. Damage uses these exact cells.
   if(warning)this.fx.lineStyle(4,0xffd369,.9).strokeRect(n.x,n.y-24,120,48);
   for(const c of n.cells)this.fx.fillStyle(c.leak?0x9eeaff:0xffdcb0,.32+.13*Math.sin(now/100+c.distance/30)).fillRect(c.x,c.y,c.w,c.h);
   n.maskGraphic.clear().fillStyle(0xffffff,1);for(const c of n.cells)n.maskGraphic.fillRect(c.x,c.y,c.w,c.h);if(!n.mask)n.mask=n.maskGraphic.createGeometryMask();
   const samples=n.cells.filter((_,i)=>i%8===0);
   while(n.sprites.length>samples.length)n.sprites.pop().destroy();
   samples.forEach((c,i)=>{let sprite=n.sprites[i];if(!sprite){sprite=n.sprites[i]=this.s.add.sprite(0,0,'fullport_steam',0).setDepth(451).setScale(25/12).setTint(0xffe4bd).setAlpha(.65).setMask(n.mask).play('fullport_steam_anim');}sprite.setPosition(c.x+c.w/2,c.y+c.h/2);if(sprite.anims&&!sprite.anims.isPlaying)sprite.play('fullport_steam_anim');});
  }
 }
 remove(n){n.label.destroy();n.nozzleSprite.destroy();n.maskGraphic.destroy();n.mask?.destroy();n.sprites.forEach(s=>s.destroy());const a=this.cast?.nozzles;if(a&&a.includes(n))a.splice(a.indexOf(n),1);}
 clear(reason){const c=this.cast;if(c){for(const n of [...c.nozzles])this.remove(n);this.e.damage?.clearCast(c.id);this.e.log('overpressure-ended',{castId:c.id,reason});}this.cast=null;this.action=null;this.fx.clear();}
 cancel(reason='interrupted'){if(!this.cast)return;if(['inspection','inactive','restart','encounter ended','shutdown'].includes(reason)){this.clear(reason);return;}this.action=null;for(const n of [...this.cast.nozzles]){if(n.stage==='warning')this.remove(n);else n.stopAt=Math.min(n.stopAt,this.e.clock);}if(!this.cast.nozzles.length)this.clear(reason);this.draw();}
}
