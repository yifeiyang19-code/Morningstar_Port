import PortMechanisms from '../PortMechanisms.js';
import {EngineHeatStudy} from '../port-mechanisms/EngineHeat.js';
import {FireControlStudy} from '../port-mechanisms/FireControl.js';
import {gunPivot,intersects} from '../port-mechanisms/Layout.js';
import {CABIN,bodyInCabin,FLOORS} from './FullPortLayout.js';
import {advanceLift,liftDestination,pushLiftToTop,G_POWER_SECONDS} from './LiftMotion.js';
import FullPortPlayerTurret from './FullPortPlayerTurret.js';

const overlap=(a,b)=>intersects({x:a.x,y:a.y,width:a.width??a.w,height:a.height??a.h},b);
export default class FullPortFacilities {
 constructor(s){
  this.s=s;this.e=s.encounter;this.d=s.layout;this.renderer=s.art.parts;this.heat=new EngineHeatStudy();this.units=new Set();this.exposure=new Map();this.shots=[];this.beams=[];this.turrets=[];this.interactables=[];this.nextHijack=5000;this.defenseRegion=[22016,2400,7360,3872];this.gDone=false;this.aDone=false;this.bDone=false;this.qte=null;this.dialProgress={A:0,B:0};this.nextPaint=0;
  this.fx=s.add.graphics().setDepth(55);this.cables=s.add.graphics().setDepth(-5);this.progress=s.add.graphics().setDepth(80);this.dark=s.add.graphics().setDepth(400);
  this.createControls();this.createLifts();this.createCranes();this.createEngine();this.createTurrets();this.createShuttle();
  this.returnUnlocked=false;this.playerTurret=new FullPortPlayerTurret(this);
  this.registerUnit({actor:s.player,character:true});
  this.registerUnit({actor:s.boss,character:true});
  this.status='';this.prompt='';s.events.once('shutdown',()=>{s.controlsLocked=false;s.playerThermalSlow=1;this.units.clear();});
 }
 label(x,y,text,size=28){return PortMechanisms.prototype.label.call(this,x,y,text,size);}
 node(kind,id,x,feet,part='engineStartUp',scale=.15){
  const n={kind,id,name:id,x:x-45,y:feet-100,width:90,height:100};n.up=this.renderer.sprite(part,x-45,feet-90,scale,15);n.lamp=this.renderer.sprite('lamp',x-16,feet-150,.32,16);n.label=this.label(x-80,feet-210,id,24);this.interactables.push(n);return n;
 }
 createControls(){
  this.gRemaining=0;this.playerLift=null;
  for(const c of this.d.controls){const n=this.node(c.kind,c.id,c.x,c.y);n.spec=c;if(c.id==='G')n.down=this.renderer.sprite('engineStartDown',c.x-45,c.y-90,.15,15).setVisible(false);}
  this.chuteDoor=this.renderer.sprite('sampleBeam',this.d.chuteGate.x,this.d.chuteGate.y,this.d.chuteGate.w/754,24);
 }
 createLifts(){
  this.lifts=this.d.lifts.map(spec=>{
   const l={...spec,at:spec.stops.indexOf(spec.initial),moving:false,target:null,ready:false,phase:'idle',door:0,passenger:false};l.y=spec.ys[l.at];l.scale=spec.w/591;
   l.car=this.renderer.sprite('cabin',l.x,l.y-369*l.scale,l.scale,-4);l.left=this.renderer.sprite('doorLeft',l.x+70*l.scale,l.y-359*l.scale,l.scale*.88,26);l.right=this.renderer.sprite('doorRight',l.x+307*l.scale,l.y-359*l.scale,l.scale*.88,26);
   l.floor=this.s.arena.createStaticRect(spec.id+' car floor',l.x,l.y,l.w,22,this.s.platformBodies,{kind:'platform',oneWay:true});l.floorValues=[l.x,l.y,l.w,22];this.s.arena.platformRects.push(l.floorValues);
   for(let y=Math.min(...l.ys)-220;y<Math.max(...l.ys);y+=430*l.scale)this.renderer.sprite('rail',l.x+l.w*.35,y,l.scale,-20);
   spec.stops.forEach((f,i)=>{const n=this.node('lift',`${spec.id} ${f}`,l.x+l.w+90,l.ys[i]);n.lift=l;n.stop=i;});return l;
  });
 }
 createCranes(){
  this.cranes=this.d.cranes.map(c=>{
   const a={...c,phase:'suspended',progress:0,releaseSeconds:18,angle:0,vy:0,x:c.loadX,y:c.loadY};
   a.claw=this.renderer.sprite('clawClosed',a.x-40,c.clawY,625/1267,12);a.box=this.renderer.sprite('boxYellow',a.x,a.y,c.loadH/275,-8);a.label=this.label(a.x,c.clawY-105,'站上吊爪 · 按住 E 放箱',25);
   a.body=this.s.arena.createStaticRect(c.id+' claw',a.x,c.clawY+20,545,22,this.s.platformBodies,{kind:'platform',oneWay:true});a.values=[a.x,c.clawY+20,545,22];this.s.arena.platformRects.push(a.values);return a;
  });this.s.arena.sync();
 }
 createEngine(){
  const r=this.renderer;
  r.sprite('enginePipes',16920,6000,1.1,-15);r.sprite('engineFoundation',17670,6250,1.1,9);r.sprite('engineBody',17600,5840,1.65,10);
  const p=r.parts.engineStator,q=r.parts.engineRing;
  r.sprite('engineStator',18500-p.pivot[0]*1.14,5665-p.pivot[1]*1.14,1.14,9);
  this.ring=r.sprite('engineRing',18500,5665,1,10).setOrigin(q.pivot[0]/q.rect[2],q.pivot[1]/q.rect[3]);r.sprite('engineGauge',19000,5990,.7,9);
  this.engineLabel=this.label(17600,5790,'主机 / 待机',27);
  for(const [kind,x,part] of [['start',17200,'engineStartUp'],['safety',19500,'engineSafetyUp']]){const n=this.node(kind,kind==='start'?'主机启动':'保险确认',x,6432,part,.2);n.down=r.sprite(kind==='start'?'engineStartDown':'engineSafetyDown',x-45,6342,.2,15).setVisible(false);}
  // An isolated engine module is suspended in the loading portal as shipyard scenery.
  r.sprite('engineBody',15770,4310,1.9,-8);r.sprite('engineFoundation',15870,4820,2,-8);
  // Heat tint and optical displacement share the exact hull polygon.
  this.heatCanvas=r.canvas('full-cabin-heat',3650,540,13430,5390,2,32);
  this.heatBack=document.createElement('canvas');this.heatBack.width=3650;this.heatBack.height=540;
  const c=this.heatBack.getContext('2d');c.scale(.5,.5);c.translate(-13430,-5390);this.s.art.render(c,{x:13430,y:5390,w:7300,h:1080},'back');
 }
 createTurrets(){
  for(const spec of this.d.turrets){
   const t={...spec,angle:0,dir:-1,shotAt:-Infinity,powerUntil:0,model:new FireControlStudy(),locked:null};
   t.canvas=this.renderer.canvas('full-turret-'+t.id,2600,900,t.x-1300*t.scale,t.roof-650*t.scale,t.scale,-6);t.console=this.node('turret','炮台 '+t.id,t.x,t.roof);t.console.turret=t;t.label=t.console.label;this.turrets.push(t);this.renderer.turret(t.canvas,t,0);
  }
 }
 createShuttle(){const a=this.d.shuttle;this.shuttle={...a,active:false,direction:1,values:[a.x,a.y,a.w,24]};this.shuttle.sprite=this.renderer.sprite('sampleBeam',a.x,a.y,a.w/754,12);this.shuttle.body=this.s.arena.createStaticRect('shuttle',a.x,a.y,a.w,24,this.s.platformBodies,{kind:'platform',oneWay:true});this.s.arena.platformRects.push(this.shuttle.values);this.s.arena.sync();}
 interaction(){return this.interactables.filter(n=>this.e.nearby(n,190)).sort((a,b)=>Math.abs(a.x-this.s.player.x)-Math.abs(b.x-this.s.player.x))[0];}
 interactNearest(){
  if(this.playerLift)return;
  if(this.qte){this.pauseDial();return;}
  if(this.playerTurret.active){this.playerTurret.stop('exit');return;}
  const n=this.interaction();if(!n)return;
  if(this.e.energy.routeInteractionsLocked&&['power','shuttle','lift'].includes(n.kind)){this.e.say('狂暴中无法启动通路设备；炮台与发动机仍可用。');return;}
  if(n.kind==='turret'&&this.playerTurret.interact(n.turret))return;
  if(n.kind==='power'){if(!this.gDone){this.gDone=true;this.gRemaining=G_POWER_SECONDS;this.s.arena.setGateOpen(this.d.chuteGate,true);this.e.say(`G 层供电开启 ${G_POWER_SECONDS} 秒：检修口与天台梯已激活。`);}else this.e.say(`G 层剩余供电 ${Math.ceil(this.gRemaining)} 秒。`);}
  else if(n.kind==='dial'){
   if(n.id==='B'&&!this.aDone){this.e.say('先完成 B2 总闸判定，恢复 B1 照明。');return;}
   if(n.id==='A'&&this.aDone)return;
   this.dialProgress??={A:0,B:0};this.qte={node:n,index:this.dialProgress[n.id]||0,cycle:0,sequence:['A','D','A']};this.s.controlsLocked=true;this.s.playerController?.directionalDash?.interrupt();this.s.playerController?.blinkAbility?.interrupt();this.e.say('亮区按 A/D；E 退出或空格/Q 躲避，成功进度保留。');
  }else if(n.kind==='shuttle'){this.shuttle.active=true;this.shuttle.sprite.setAlpha(1);if(!this.s.arena.platformRects.includes(this.shuttle.values))this.s.arena.platformRects.push(this.shuttle.values);this.s.arena.sync();this.e.say('往返平台已启动；被毁后可在两侧站点重启。');}
  else if(n.kind==='lift'){
   const l=n.lift;if(l.requiresG&&!this.gDone){this.e.say('天台电梯需要先开启 G 层电源。');return;}
   if(l.jetDriven||l.passenger||l.phase==='closing'||l.phase==='riding'||l.phase==='unloading'){this.e.say('电梯正在运行，请等候。');return;}
   l.target=n.stop;l.ready=false;l.moving=true;l.door=0;l.phase='calling';this.e.say('电梯正在到达当前楼层；开门后进入，关门后升降。');
  }else this.interact(n);
 }
 pauseDial(){
  const q=this.qte;if(!q)return;
  this.dialProgress??={A:0,B:0};this.dialProgress[q.node.id]=q.index;
  q.node.label?.setText(`${q.node.id} · ${q.index}/3 已保留 · E 继续`);
  this.qte=null;this.s.controlsLocked=!!this.e.result||!!this.playerTurret?.active;
 }
 moveBody(obj,x,y,w,h){obj.setPosition(x+w/2,y+h/2);obj.body.updateFromGameObject();}
 updateControls(dt){
  this.updatePower(dt);if(this.playerLift)return;
  const p=this.s.player.body,n=this.interaction();this.prompt=n?`E · ${n.id}`:'';
  if(n?.kind==='power')this.prompt=this.gDone?`G 层供电 ${Math.ceil(this.gRemaining)} 秒`:'E · 开启 G 层供电（90 秒）';
  if(this.qte){const q=this.qte;if(!this.e.nearby(q.node,210)){this.pauseDial();return;}const input=this.s.inputState;if(input?.jumpPressed||input?.blinkPressed||input?.dashTap?.W||input?.dashTap?.S){this.pauseDial();if(input.jumpPressed)this.s.inputBuffer?.push('jump',{},140);if(input.blinkPressed)this.s.inputBuffer?.push('blink',{},140);for(const key of ['W','S'])if(input.dashTap?.[key])this.s.inputBuffer?.push('dash:'+key,{},140);return;}this.s.controlsLocked=true;p.setVelocityX(0);q.cycle=(q.cycle+dt*.55)%1;
   const expected=q.sequence[q.index];this.prompt=`${q.node.id} 总闸 ${q.index}/3 · 亮区按 ${expected} · E退出·进度保留`;
   const a=this.s.inputState?.dashTap.A,d=this.s.inputState?.dashTap.D;
   if(a||d){if(a!==d&&(a?'A':'D')===expected&&q.cycle>=.38&&q.cycle<=.655){q.index++;q.cycle=0;}else{q.cycle=0;}this.dialProgress??={A:0,B:0};this.dialProgress[q.node.id]=q.index;}
   if(q.index>=3){if(q.node.id==='A'){this.aDone=true;this.e.say('B2 总闸闭合：B1 照明恢复。');}else{this.bDone=true;if(!this.e.energy.routeInteractionsLocked)this.s.arena.unlockReturn();this.supplyOne();this.dialProgress.B=0;}q.node.label?.setText(`${q.node.id} · 完成`);this.qte=null;this.s.controlsLocked=!!this.e.result;}
  }
  for(const n of this.interactables){if(n.kind==='turret')continue;const on=n.kind==='power'?this.gDone:n.kind==='dial'?(n.id==='A'?this.aDone:this.bDone):n.kind==='shuttle'?this.shuttle.active:n.kind==='lift'?(!n.lift.requiresG||this.gDone):this.heat[n.kind+'Pressed'];n.lamp.setTint(on?0x83ffbf:0x8b919c);if(n.down){n.down.visible=!!on;n.up.visible=!on;}}
 }
 updatePower(dt){
  if(this.gDone){this.gRemaining=Math.max(0,this.gRemaining-dt);if(this.gRemaining===0){this.gDone=false;this.e.say('G 层供电结束；返回按钮可再次开启。');for(const l of this.lifts)if(l.requiresG&&!l.passenger&&!l.jetDriven){l.ready=false;l.moving=false;l.door=0;l.phase='idle';}}}
  if(!this.gDone){const gate=this.d.chuteGate,p=this.s.player.body;if(!overlap(p,{x:gate.x-10,y:gate.y-20,width:gate.w+20,height:gate.h+40}))this.s.arena.setGateOpen(gate,false);}
  if(this.chuteDoor)this.chuteDoor.visible=this.s.arena.bindings.get(this.d.chuteGate.id)?.body.enable!==false;
 }
 pushLiftByJet(l){
  if(!pushLiftToTop(l))return false;
  const p=this.s.player.body,inside=p.center.x>l.x+45&&p.center.x<l.x+l.w-45&&Math.abs(p.bottom-l.y)<32;
  if(inside&&!this.playerLift){l.passenger=true;this.playerLift=l;this.s.clearHeldKeys?.();this.s.playerController?.directionalDash.interrupt();this.s.playerController?.blinkAbility.interrupt();this.s.ramps?.reset();this.s.playerLiftInvulnerable=true;}
  this.e.log?.('lift-jet-push',{lift:l.id,to:l.stops[l.target],passenger:l.passenger});return true;
 }
 updateLifts(dt){
  for(const l of this.lifts){
   const p=this.s.player.body,inside=p.center.x>l.x+45&&p.center.x<l.x+l.w-45&&Math.abs(p.bottom-l.y)<120;
   if(l.jetDriven&&l.phase==='closing'&&inside&&Math.abs(p.bottom-l.y)<32&&!l.passenger&&!this.playerLift){l.passenger=true;this.playerLift=l;this.s.clearHeldKeys?.();this.s.playerLiftInvulnerable=true;}
   if(l.phase==='open'&&inside&&(!l.requiresG||this.gDone)&&!this.e.energy.routeInteractionsLocked){
    l.target=liftDestination(l);l.ready=false;l.passenger=true;l.phase='closing';this.playerLift=l;this.s.clearHeldKeys?.();this.s.playerController?.directionalDash.interrupt();this.s.playerController?.blinkAbility.interrupt();this.s.ramps?.reset();this.e.log?.('lift-board',{lift:l.id,from:l.stops[l.at],to:l.stops[l.target]});
   }
   advanceLift(l,dt);
   if(l.passenger){
    this.s.controlsLocked=true;this.s.playerLiftInvulnerable=true;p.enable=false;p.allowGravity=false;p.setVelocity(0,0);
    this.s.place(this.s.player,l.x+l.w/2,l.y);this.s.player.x+=l.x+l.w/2-p.center.x;p.updateFromGameObject();
    this.prompt=`电梯 ${l.phase==='closing'?'关门':l.phase==='opening'?'开门':'运行'} → ${l.stops[l.target]} · 乘梯保护`;
   }
   if(l.justReleased){
    l.passenger=false;this.playerLift=null;this.s.playerLiftInvulnerable=false;this.s.controlsLocked=false;p.enable=true;p.allowGravity=true;
    this.e.log?.('lift-arrival',{lift:l.id,floor:l.stops[l.at]});this.e.say(`电梯到达 ${l.stops[l.at]}，已开门。`);
   }
   if(l.phase==='unloading'&&!inside)l.phase='idle';
   if(l.floor){this.moveBody(l.floor,l.x,l.y,l.w,22);l.floorValues[1]=l.y;}
   l.car.y=l.y-369*l.scale;l.left.y=l.right.y=l.y-359*l.scale;l.left.x=l.x+(70-65*l.door)*l.scale;l.right.x=l.x+(307+103*l.door)*l.scale;
  }
 }
 standingOnCrane(c){const p=this.s.player.body;return p.center.x>=c.x-10&&p.center.x<=c.x+545+10&&Math.abs(p.bottom-(c.cy+20))<25&&p.velocity.y>=-20;}
 updateCranes(dt){
  const p=this.s.player.body,t=this.e.clock/1000;
  for(const c of this.cranes){
   const prevX=c.x,prevY=c.cy??c.clawY,standing=c.phase==='suspended'&&this.standingOnCrane(c);c.x=c.loadX+Math.sin(t*1.4)*130+Math.sin(t*2.7)*32;c.cy=c.clawY+Math.sin(t*2.8)*20;c.angle=Math.sin(t*1.4)*.13;
   c.claw.setPosition(c.x-40,c.cy).setRotation(c.angle);c.label.setPosition(c.x,c.cy-110);
   if(c.phase==='suspended'){
    c.y=c.cy+74;c.box.setPosition(c.x,c.y).setRotation(c.angle*.65);this.moveBody(c.body,c.x,c.cy+20,545,22);c.values[0]=c.x;c.values[1]=c.cy+20;
    if(standing){this.s.player.x+=c.x-prevX+Math.sin(c.angle)*190*dt;this.s.player.y+=c.cy-prevY;p.updateFromGameObject();}
    if(this.standingOnCrane(c)&&this.e.keyE.isDown){this.s.controlsLocked=true;p.setVelocityX(0);c.progress=Math.min(c.releaseSeconds,c.progress+dt);if(c.progress>=c.releaseSeconds){c.phase='falling';c.body.body.enable=false;this.s.arena.platformRects=this.s.arena.platformRects.filter(r=>r!==c.values);this.s.arena.sync();c.vy=0;c.claw.setTexture(this.renderer.sprite('clawOpen',0,0,1).setVisible(false).texture.key);}}
    c.label.setText(`吊箱 ${Math.floor(c.progress/c.releaseSeconds*100)}% · 按住 E`);
   }else if(c.phase==='falling'){
    const old=c.y;c.vy+=1150*dt;c.y+=c.vy*dt;const swept={x:c.x,y:old,width:545,height:c.y-old+256};
    if(!c.hitBoss&&overlap(swept,this.s.boss.body)){c.hitBoss=true;this.e.damageBoss(12,'吊箱坠落');}if(overlap(swept,p))this.e.hurt('吊箱坠落');
    const floor=this.s.arena.allRects.filter(r=>r[0]<c.x+545&&r[0]+r[2]>c.x&&r[1]>=old+250).reduce((y,r)=>Math.min(y,r[1]),6272);
    if(c.y+256>=floor){c.y=floor-256;c.phase='landed';c.label.setText('吊箱已落地');this.s.addCargo(c.x,c.y,256,2);c.box.destroy();}
    else c.box.setPosition(c.x,c.y).setRotation(c.angle*.7);
   }
   this.cables.lineStyle(4,0x8a9a9e).lineBetween(c.loadX+272,c.top+90,c.x+260,c.cy+22);
  }
 }
 updateShuttle(dt){const a=this.shuttle;if(!a.active)return;const old=a.x;a.x+=a.direction*240*dt;if(a.x>a.max||a.x<a.min){a.x=Math.max(a.min,Math.min(a.max,a.x));a.direction*=-1;}const p=this.s.player.body;if(p.center.x>=old&&p.center.x<=old+a.w&&Math.abs(p.bottom-a.y)<24){this.s.player.x+=a.x-old;p.updateFromGameObject();}a.sprite.x=a.x;a.values[0]=a.x;this.moveBody(a.body,a.x,a.y,a.w,24);a.body.body.enable=true;}
 damageTerrain(x,y,r=160){
  for(const b of this.s.crateSprites)if(b.hp>0&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h){b.hp=0;b.sprite.setTexture('port-part-boxDamaged').setAlpha(.5);b.obj.destroy();this.s.arena.solidRects=this.s.arena.solidRects.filter(v=>v!==b.values);if(b.explosive){this.e.impactEffect(b.x+b.w/2,b.y+b.h/2);if(Math.hypot(this.s.boss.x-b.x,this.s.boss.y-b.y)<600)this.e.damageBoss(8,'易爆货箱');if(Math.hypot(this.s.player.x-b.x,this.s.player.y-b.y)<300)this.e.hurt('货箱爆炸');}}
  const a=this.shuttle;if(a.body.body.enable&&Math.hypot(x-a.x-a.w/2,y-a.y)<r+150){a.active=false;a.body.body.enable=false;a.sprite.setAlpha(.3);this.s.arena.platformRects=this.s.arena.platformRects.filter(v=>v!==a.values);}
  this.s.arena.sync();
 }
 updateCrates(dt){
  const p=this.s.player.body;
  for(const b of this.s.crateSprites.filter(b=>b.hp>0).sort((a,b)=>b.y-a.y)){
   if(b.magneticLocked||b.anchorFlying)continue;
   const bottom=b.y+b.h,floor=this.s.arena.allRects.filter(r=>r!==b.values&&r[0]<b.x+b.w-4&&r[0]+r[2]>b.x+4&&r[1]>=bottom-3).reduce((y,r)=>Math.min(y,r[1]),8120);
   if(floor-bottom<3){b.vy=0;b.fallHit=false;continue;}b.vy=Math.min(1000,(b.vy||0)+1000*dt);const old=b.y;b.y=Math.min(floor-b.h,b.y+b.vy*dt);
   if(b.vy>220){const sweep={x:b.x,y:old,w:b.w,h:b.y-old+b.h};if(overlap(sweep,p))this.e.hurt('下落货箱');if(!b.fallHit&&overlap(sweep,this.s.boss.body)){b.fallHit=true;this.e.damageBoss(4,'箱堆坠落');}}
   b.values[1]=b.y;b.sprite.y=b.y;this.moveBody(b.obj,b.x,b.y,b.w,b.h);
  }
  const dir=(this.s.keyD?.isDown?1:0)-(this.s.keyA?.isDown?1:0);if(!dir||this.s.controlsLocked)return;
  for(const b of this.s.crateSprites){if(b.magneticLocked||b.anchorFlying||!b.loose||b.hp<=0||Math.abs(p.bottom-b.y-b.h)>55)continue;const touching=dir>0?Math.abs(p.right-b.x)<12:Math.abs(p.left-b.x-b.w)<12;if(!touching)continue;
   const dx=dir*48*dt,next={x:b.x+dx,y:b.y,width:b.w,height:b.h};if(this.s.arena.solidRects.some(r=>r!==b.values&&overlap({x:r[0],y:r[1],w:r[2],h:r[3]}, {x:next.x+.5,y:next.y+.5,width:next.width-1,height:next.height-1})))continue;
   b.x+=dx;b.sprite.x=b.x;b.values[0]=b.x;this.moveBody(b.obj,b.x,b.y,b.w,b.h);
  }
 }
 updateHeat(dt){
  this.heat.update(dt);this.ring.rotation=this.heat.ringAngle;
  for(const u of this.units){if(!u.actor?.active||!u.actor.body)continue;const effect=this.heat.effects({inside:bodyInCabin(u.actor.body),character:u.character});
   effect.speed=bodyInCabin(u.actor.body)&&u.character?1-.9*this.heat.temperature:1;
   if(effect.speed<1){u.actor.body.velocity.x*=effect.speed;if(u.actor===this.s.boss)u.actor.body.velocity.y*=effect.speed;}if(u.actor===this.s.player)this.s.playerThermalSlow=effect.speed;
   let exposure=effect.damageRate&&!this.s.inspection&&this.e.energy.canAttack?(this.exposure.get(u)||0)+dt:0;
   const interval=u.actor===this.s.boss?3:.25;
   while(exposure+1e-9>=interval){exposure-=interval;if(u.actor===this.s.boss)this.e.environmentHit('主机舱高温',{interval:3});else this.e.hurt('主机舱高温',{amount:12.5,dot:true});}
   this.exposure.set(u,Math.max(0,exposure));
  }
  this.engineLabel.setText(`主机 / ${{idle:'待机',heating:'蓄压升温',hot:'高温',cooling:'泄压冷却'}[this.heat.phase]} ${Math.round(this.heat.temperature*100)}% · ${Math.round(this.heat.ringSpeed*60/(2*Math.PI))} RPM`);
 }
 drawHeat(){
  const temp=this.heat.temperature,can=this.heatCanvas,c=can.c;can.sprite.visible=temp>0;if(!temp)return;c.clearRect(0,0,3650,540);c.save();c.beginPath();CABIN.forEach(([x,y],i)=>c[i?'lineTo':'moveTo']((x-13430)/2,(y-5390)/2));c.closePath();c.clip();
  c.globalAlpha=.18*temp;for(let y=0;y<540;y+=3){const dx=Math.sin(y*.07+this.e.clock*.005)*temp*5;c.drawImage(this.heatBack,0,y,3650,3,dx,y,3650,3);}c.globalAlpha=1;c.fillStyle=`rgba(224,49,23,${temp*.3})`;c.fillRect(0,0,3650,540);c.restore();can.texture.refresh();
 }
 draw(){
  const g=this.fx;g.clear();this.progress.clear();
  for(const t of this.turrets){const m=t.model,p=gunPivot(t,t.dir),color=m.owner==='boss'||m.state==='linking'?0xff5879:m.owner==='player'?0x68eeef:0x667686;t.console.lamp.setTint(color);
   if(m.state==='linking'||m.owner==='boss'){const b=this.s.boss.body.center;g.lineStyle(4,color,.75).lineBetween(b.x,b.y,...p);}
   if(t.locked)this.drawRay(g,t.locked,this.trace(t.locked),t.locked.laser?0xd77aff:0xffb650,3,.75);
   if(m.countering)this.progress.fillStyle(0x78fcd7).fillRect(t.x-80,t.roof-120,160*m.counter/2,9);
  }
  for(const b of this.beams)this.drawRay(g,b,b.distance,b.laser?0xe49cff:0xffd5a0,b.laser?12:5,1);for(const b of this.shots)this.drawRay(g,b,35,0xffd3a4,7,1);
  for(const c of this.cranes)if(c.phase==='suspended'){this.progress.fillStyle(0x16252e).fillRect(c.x,c.cy-25,545,15);this.progress.fillStyle(0xdbab60).fillRect(c.x,c.cy-25,545*c.progress/c.releaseSeconds,15);}
  const n=this.interaction();if(n?.kind==='power'&&this.gDone){n.label.setText(`G · ${Math.ceil(this.gRemaining)}s`);}else{const g=this.interactables.find(o=>o.id==='G');g?.label.setText(this.gDone?`G · ${Math.ceil(this.gRemaining)}s`:'G · E 开启');}
  if(this.qte){const q=this.qte,x=q.node.x+40,y=q.node.y-190,r=110;g.lineStyle(12,0x283b44).strokeCircle(x,y,r);g.lineStyle(13,0x8ddab7).beginPath().arc(x,y,r,-Math.PI+Math.PI*.76,-Math.PI+Math.PI*1.31).strokePath();const a=-Math.PI+q.cycle*Math.PI*2;g.lineStyle(6,0xffd691).lineBetween(x,y,x+Math.cos(a)*92,y+Math.sin(a)*92);q.node.label.setText(`${q.index}/3 · ${q.sequence[q.index]}\nE退出·进度保留`);}
  this.dark.clear();const p=this.s.player.body;if(!this.aDone&&p.center.x<10944&&p.center.y>6376&&p.center.y<7090){const v=this.s.cameras.main.worldView,rr=140;this.dark.fillStyle(0x020609,.98);for(let y=v.y;y<v.bottom;y+=10){const dy=y-p.center.y,cut=Math.abs(dy)<rr?Math.sqrt(rr*rr-dy*dy):0;this.dark.fillRect(v.x,y,Math.max(0,p.center.x-cut-v.x),10);this.dark.fillRect(p.center.x+cut,y,Math.max(0,v.right-p.center.x-cut),10);}}
  if(this.e.clock>=this.nextPaint){this.nextPaint=this.e.clock+66;this.drawHeat();const v=this.s.cameras.main.worldView;for(const t of this.turrets)if(t.x>v.x-2000&&t.x<v.right+2000)this.renderer.turret(t.canvas,t,this.e.clock/1000);}
 }
 update(delta){
  const dt=Math.min(delta,50)/1000;this.s.controlsLocked=!!this.e.result||!!this.playerTurret.active||this.e.clock<(this.e.guardBreakUntil||0);this.cables.clear();if(!this.e.result){this.updateControls(dt);this.updateLifts(dt);this.updateCranes(dt);this.updateShuttle(dt);this.updateCrates(dt);this.updateTurrets(dt);this.playerTurret.update(dt);this.updateHeat(dt);}this.draw();
  this.status=`G ${this.gDone?Math.ceil(this.gRemaining)+' 秒':'关闭 / E 开启'} · B2 ${this.aDone?'已供电':'离线'} · B1 ${this.bDone?'已供电':'离线'} · 主机 ${Math.round(this.heat.temperature*100)}% · ${this.turrets.map(t=>t.id+':'+t.model.state).join(' / ')}\n电梯 ${this.lifts.map(l=>l.id+':'+({idle:l.stops[l.at],calling:'到站中',open:'已开门',closing:'关门',riding:'运行→'+l.stops[l.target],opening:'开门',unloading:'请出舱'}[l.phase]||l.phase)).join(' / ')}${this.playerLift?' · 乘梯无敌':''}`;
 }
}
// Shared weapon state, ray collision and finite-ammo rules. No legacy map construction.
for(const name of ['registerUnit','interact','supplyOne','cancelLink','updateBoss','lock','trace','targetHit','fire','updateTurrets','drawRay'])FullPortFacilities.prototype[name]=function(...args){return PortMechanisms.prototype[name].apply(this,args);};
