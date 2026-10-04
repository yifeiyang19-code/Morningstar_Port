import CargoCraneMotion,{CRANE_RELEASE_SECONDS} from './CargoCraneMotion.js';
import CargoCraneC1Art from './CargoCraneC1Art.js';
import CargoCraneC2Art from './CargoCraneC2Art.js';
import {updatePlayerCratePush,updateCrateFall} from './CratePush.js';
import PortMechanisms from '../PortMechanisms.js';
import {EngineHeatStudy,heatTuning} from '../port-mechanisms/EngineHeat.js';
import {FireControlStudy} from '../port-mechanisms/FireControl.js';
import {gunPivot,intersects} from '../port-mechanisms/Layout.js';
import {FLOORS} from './FullPortLayout.js';
import {advanceLift,liftDestination,canSelectLift,selectLiftDirection,pushLiftToTop,callLift,updateLiftExit,G_POWER_SECONDS,LIFT_SPEED,LIFT_DOOR_SECONDS} from './LiftMotion.js';
import LiftPresentation from './LiftPresentation.js';
import FullPortPlayerTurret from './FullPortPlayerTurret.js';
import {notifyBossAttack} from './RepairAttackGeometry.js';
import {rayBox} from '../port-mechanisms/FireControl.js';
import {LEARNING_TUNING} from './FullPortLearning.js';
import WestLiftShaftGuard from './WestLiftShaftGuard.js';
import {engineHeatGeometry,bodyInEngineRegion} from './FullPortEngineRegion.js';
import FullPortEngineHeatState from './FullPortEngineHeatState.js';
import FullPortThermalApplication,{globalHeatScope,globalHeatSource} from './FullPortThermalApplication.js';
import FullPortEngineAirflow from './FullPortEngineAirflow.js';
import {worldNow} from './FullPortTime.js';
import {WORLD,REGIONS} from './regions/shared.js';

// Confirmed functional envelopes only; no layout, art or collision is changed.
// Temporary data source while map-owned layout.dockHeatZones is absent.
const approvedEngineZones=[{"id":"P","boxes":[[17780,6336,2940,1472]]},{"id":"S1","boxes":[[17240,4144,3480,2128],[12180,6320,5540,1488]]},{"id":"S2","boxes":[[14680,4144,2560,2128]],"propagation":"bottom-up"},{"id":"S3","boxes":[[12180,4144,2500,2176]]},{"id":"S4","boxes":[[12180,3856,8540,240],[19400,2560,1000,1536]]}];
const heatIds=['P','S1','S2','S3','S4'];
const copyHeatBody=body=>({x:body.x,y:body.y,width:body.width,height:body.height,enable:body.enable!==false});
const heatAirborne=body=>!body.blocked?.down&&!body.touching?.down&&!body.onFloor?.();
export function formalEngineHeatOptions(layout){
 const spec=layout?.ship?.dockGreybox,room=spec?.room;
 if(spec?.version!==3||!room||room.x!==17780||room.y!==6336||room.w!==2940||room.h!==1472)return null;
 const supplied=layout.dockHeatZones,hasSource=Object.hasOwn(layout,'dockHeatZones');
 // An explicit invalid/empty source must not silently use approved fallback.
 const zones=!hasSource?approvedEngineZones:Array.isArray(supplied)?supplied:supplied?.zones;
 const invalid=()=>{throw new TypeError('formal v3 engine requires valid layout.dockHeatZones; explicit metadata was not replaced');};
 if(!Array.isArray(zones)||zones.length!==5||new Set(zones.map(z=>z?.id)).size!==5||!heatIds.every(id=>zones.some(z=>z?.id===id)))return invalid();
 if(!zones.every(z=>Array.isArray(z.boxes)&&z.boxes.length&&z.boxes.every(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>0&&r[3]>0))||zones.find(z=>z.id==='S2').boxes.length!==1)return invalid();
 return {version:3,zones:zones.map(z=>({...z,boxes:z.boxes.map(r=>[...r])}))};
}

const overlap=(a,b)=>intersects({x:a.x,y:a.y,width:a.width??a.w,height:a.height??a.h},b);
export default class FullPortFacilities {
 constructor(s){
  this.s=s;this.e=s.encounter;this.d=s.layout;this.renderer=s.art.parts;this.heatOptions=formalEngineHeatOptions(this.d);this.heat=this.heatOptions?new FullPortEngineHeatState(this.heatOptions):new EngineHeatStudy();this.units=new Set();this.exposure=new Map();this.shots=[];this.beams=[];this.turrets=[];this.interactables=[];this.nextHijack=5000;this.defenseRegion=[22016,2400,7360,3872];this.gDone=false;this.nextPaint=0;
  this.fx=s.add.graphics().setDepth(55);this.cables=s.add.graphics().setDepth(-5);this.progress=s.add.graphics().setDepth(80);
  this.createControls();this.createLifts();s.westLiftShaftGuard=new WestLiftShaftGuard(s,this.lifts);this.createCranes();this.createEngine();this.createTurrets();this.createShuttle();
  this.returnUnlocked=false;this.playerTurret=new FullPortPlayerTurret(this);
  this.registerUnit({actor:s.player,character:true});
  this.registerUnit({actor:s.boss,character:true});
  this.installFormalThermal();this.status='';this.prompt='';s.events.once('shutdown',()=>{this.destroyFormalThermal();s.controlsLocked=false;s.playerThermalSlow=1;this.units.clear();});
 }
 label(x,y,text,size=28){return PortMechanisms.prototype.label.call(this,x,y,text,size);}
 node(kind,id,x,feet,part='engineStartUp',scale=.15){
  const n={kind,id,name:id,x:x-45,y:feet-100,width:90,height:100};n.up=this.renderer.sprite(part,x-45,feet-90,scale,15);n.lamp=this.renderer.sprite('lamp',x-16,feet-150,.32,16);n.label=this.label(x-80,feet-210,id,24);this.interactables.push(n);return n;
 }
 createControls(){
  this.gRemaining=0;this.playerLift=null;
  for(const c of this.d.controls.filter(c=>c.kind!=='dial')){const n=this.node(c.kind,c.id,c.x,c.y);n.spec=c;if(c.id==='G')n.down=this.renderer.sprite('engineStartDown',c.x-45,c.y-90,.15,15).setVisible(false);}
  this.chuteDoor=this.d.cargoMass?this.s.add.image(this.d.chuteGate.x,this.d.chuteGate.y,'cargo-greybox').setOrigin(0).setDisplaySize(this.d.chuteGate.w,this.d.chuteGate.h).setTint(0xa6bac4).setDepth(24):this.renderer.sprite('sampleBeam',this.d.chuteGate.x,this.d.chuteGate.y,this.d.chuteGate.w/754,24);
 }
 createLifts(){
  this.lifts=this.d.lifts.map(spec=>{
   const l={...spec,at:spec.stops.indexOf(spec.initial),moving:false,target:null,ready:false,phase:'idle',door:0,passenger:false};l.y=spec.ys[l.at];l.scale=spec.w/591;
   l.view=new LiftPresentation(this.s,l);l.car=l.view.back;l.left=l.view.left;l.right=l.view.right;
   l.floor=this.s.arena.createStaticRect(spec.id+' car floor',l.x,l.y,l.w,22,this.s.platformBodies,{kind:'platform',oneWay:true});l.floorValues=[l.x,l.y,l.w,22];this.s.arena.platformRects.push(l.floorValues);
   for(let y=Math.min(...l.ys)-220;y<Math.max(...l.ys);y+=430*l.scale)this.renderer.sprite('rail',l.x+l.w*.35,y,l.scale,-20);
   spec.stops.forEach((f,i)=>{const n=this.node('lift',`${spec.id} ${f}`,spec.callX??l.x+l.w+90,l.ys[i]);n.lift=l;n.stop=i;});return l;
  });
 }
 createCranes(){
  this.cranes=this.d.cranes.map(c=>{
   const a={...c,phase:'suspended',progress:0,releaseSeconds:CRANE_RELEASE_SECONDS,angle:0,vy:0,x:c.loadX,y:c.loadY};
   a.claw=c.graybox?this.s.add.image(a.x-40,c.clawY,'cargo-greybox').setOrigin(0).setDisplaySize(c.loadW+80,70).setTint(0xaaa587).setDepth(12):this.renderer.sprite('clawClosed',a.x-40,c.clawY,625/1267,12);a.box=c.graybox?this.s.add.image(a.x,a.y,'cargo-greybox').setOrigin(0).setDisplaySize(c.loadW,c.loadH).setTint(0xb29b58).setDepth(-8):this.renderer.sprite('boxYellow',a.x,a.y,c.loadH/275,-8);a.label=this.label(a.x,c.clawY-105,'站上吊爪 · 按住 E 放箱',25);
   if(c.graybox)a.label.setVisible(false);
     a.body=this.s.arena.createStaticRect(c.id+' claw',a.x,c.clawY+20,c.loadW,22,this.s.platformBodies,{kind:'platform',oneWay:true});a.values=[a.x,c.clawY+20,c.loadW,22];this.s.arena.platformRects.push(a.values);if(!this.s.art.reviewGrey)a.presentation=c.id==='C1'?new CargoCraneC1Art(this,a,c):new CargoCraneC2Art(this,a,c);a.motion=new CargoCraneMotion(this,a);return a;
  });this.s.arena.sync();
 }
 createEngine(){
  const r=this.renderer;
  this.heatGeometry=engineHeatGeometry(this.d);
  r.sprite('enginePipes',16920,6000,1.1,-15);r.sprite('engineFoundation',17670,6250,1.1,9);r.sprite('engineBody',17600,5840,1.65,10);
  const p=r.parts.engineStator,q=r.parts.engineRing;
  r.sprite('engineStator',18500-p.pivot[0]*1.14,5665-p.pivot[1]*1.14,1.14,9);
  this.ring=r.sprite('engineRing',18500,5665,1,10).setOrigin(q.pivot[0]/q.rect[2],q.pivot[1]/q.rect[3]);r.sprite('engineGauge',19000,5990,.7,9);
  this.engineLabel=this.label(17600,5790,'主机 / 待机',27);
  const controls=this.d.ship?.dockGreybox?.engineControls??{start:17200,safety:19500,feet:6432};
  for(const [kind,x,part] of [['start',controls.start,'engineStartUp'],['safety',controls.safety,'engineSafetyUp']]){const n=this.node(kind,kind==='start'?'主机启动':'保险确认',x,controls.feet,part,.2);n.down=r.sprite(kind==='start'?'engineStartDown':'engineSafetyDown',x-45,controls.feet-90,.2,15).setVisible(false);}
  // An isolated engine module is suspended in the loading portal as shipyard scenery.
  r.sprite('engineBody',15770,4310,1.9,-8);r.sprite('engineFoundation',15870,4820,2,-8);
  // Heat tint and optical displacement share the exact hull polygon.
  const view=this.heatGeometry.bounds,width=Math.ceil(view.w/2),height=Math.ceil(view.h/2);
  this.heatCanvas=r.canvas('full-cabin-heat',width,height,view.x,view.y,2,32);
  this.heatBack=document.createElement('canvas');this.heatBack.width=width;this.heatBack.height=height;
  const c=this.heatBack.getContext('2d');c.scale(.5,.5);c.translate(-view.x,-view.y);this.s.art.render(c,view,'back');
 }
 createTurrets(){
  for(const spec of this.d.turrets){
   const t={...spec,angle:0,dir:-1,shotAt:-Infinity,powerUntil:0,model:new FireControlStudy(),locked:null};
   t.canvas=this.renderer.canvas('full-turret-'+t.id,2600,900,t.x-1300*t.scale,t.roof-650*t.scale,t.scale,-6);t.console=this.node('turret','炮台 '+t.id,t.x,t.roof);t.console.turret=t;t.label=t.console.label;this.turrets.push(t);this.renderer.turret(t.canvas,t,0);
  }
 }
 startValveTurret(){
  this.playerTurret.boostLeases();
  const boss=this.s.boss.body.center;
  const t=this.turrets.filter(t=>!t.model.owner&&t.model.state!=='linking'&&!(t.model.remaining>0)).sort((a,b)=>Math.hypot(a.x-boss.x,a.roof-boss.y)-Math.hypot(b.x-boss.x,b.roof-boss.y))[0];
  return t&&this.playerTurret.startAutomatic(t)?t.id:null;
 }
 endValveBoost(){this.playerTurret.boostLeases();}
 activateGPower(){
  if(this.gDone)return false;
  this.gDone=true;this.gRemaining=G_POWER_SECONDS;this.s.arena.setGateOpen(this.d.chuteGate,true);return true;
 }
 activateShuttle(){
  const a=this.shuttle;if(!a?.body?.body||!a.sprite)return false;
  a.active=true;a.body.body.enable=true;a.sprite.setAlpha(1);
  if(!this.s.arena.platformRects.includes(a.values))this.s.arena.platformRects.push(a.values);
  this.s.arena.sync();return true;
 }
 consolePowerState(routes){
  if(!Array.isArray(routes)||!routes.length||routes.some(r=>!['g','lifts','shuttle'].includes(r)))return {enabled:false,status:'busy',remainingMs:0};
  const selected=new Set(routes);let busy=false,remainingMs=0;
  if(selected.has('g')&&this.gDone){busy=true;remainingMs=Math.max(remainingMs,this.gRemaining*1000);}
  if(selected.has('shuttle')&&(!this.shuttle?.body?.body||!this.shuttle.sprite||this.shuttle.active)){busy=true;}
  if(selected.has('lifts')){
   if(!this.lifts?.length)return {enabled:false,status:'busy',remainingMs};
   for(const l of this.lifts){
    if(l.requiresG&&!this.gDone&&!selected.has('g'))busy=true;
    if(l.passenger||l.jetDriven||l.awaitingChoice||!['idle','open'].includes(l.phase)){
     busy=true;
     const y=l.ys?.[l.target],travel=Number.isFinite(y)?Math.abs(y-l.y)/LIFT_SPEED*1000:0;
     const close=['closing','call-closing','sealing'].includes(l.phase)?l.door*LIFT_DOOR_SECONDS*1000:0;
     const opening=l.phase==='opening'?(1-l.door)*LIFT_DOOR_SECONDS*1000:travel?LIFT_DOOR_SECONDS*1000:0;
     remainingMs=Math.max(remainingMs,travel+close+opening);
    }
   }
  }
  return {enabled:!busy,status:busy?'busy':'ready',remainingMs};
 }
 startConsolePower(routes){
  if(!this.consolePowerState(routes).enabled)return false;
  const selected=[...new Set(routes)],feet=this.s.player.body.bottom;
  const calls=selected.includes('lifts')?this.lifts.map(l=>({l,stop:l.ys.reduce((best,y,i)=>Math.abs(y-feet)<Math.abs(l.ys[best]-feet)?i:best,0)})):[];
  // Verify the native operation on copies before any selected route changes.
  if(calls.some(({l,stop})=>!callLift({...l},stop)))return false;
  if(selected.includes('g')&&!this.activateGPower())return false;
  if(selected.includes('shuttle')&&!this.activateShuttle())return false;
  for(const {l,stop} of calls)callLift(l,stop);
  return {routes:selected,durationMs:selected.includes('g')?G_POWER_SECONDS*1000:0};
 }
 updateBoss(){
  const main=[...(this.s.westValves?.valves.values()??[])].find(v=>v.type==='main'&&v.open);
  if(main&&this.lastMainLease!==main.openUntil){this.lastMainLease=main.openUntil;this.nextHijack=Math.min(this.nextHijack,this.e.clock+LEARNING_TUNING.valveHijackFirstMs);}
  const working=PortMechanisms.prototype.updateBoss.call(this);
  if(working&&main)this.nextHijack=Math.min(this.nextHijack,this.e.clock+LEARNING_TUNING.valveHijackGapMs);
  return working;
 }
 targetHit(shot,max){
  const actor=shot.owner==='boss'?this.s.player:this.s.boss,b=actor.body,d=rayBox(shot.origin,shot.unit,[b.x,b.y,b.width,b.height],max);
  if(d===null)return null;
  if(shot.owner==='boss'){
   if(!this.s.playerController.blinkAbility.isBlinking)this.e.hurt(shot.laser?'炮台穿墙激光':'炮台炮弹',{amount:(shot.laser?250:150)*(this.s.westValves?.turretMultiplier()??1)});
  }else this.e.turretHit({facility:shot.id});
  return d;
 }
 createShuttle(){const a=this.d.shuttle;this.shuttle={...a,active:false,direction:1,values:[a.x,a.y,a.w,24]};this.shuttle.sprite=a.graybox?this.s.add.image(a.x,a.y,'cargo-greybox').setOrigin(0).setDisplaySize(a.w,24).setTint(0xbfbaa1).setDepth(12):this.renderer.sprite('sampleBeam',a.x,a.y,a.w/754,12);this.shuttle.body=this.s.arena.createStaticRect('shuttle',a.x,a.y,a.w,24,this.s.platformBodies,{kind:'platform',oneWay:true});this.s.arena.platformRects.push(this.shuttle.values);this.s.arena.sync();}
 interaction(){return this.interactables.filter(n=>this.e.nearby(n,190)).sort((a,b)=>Math.abs(a.x-this.s.player.x)-Math.abs(b.x-this.s.player.x))[0];}
 interactNearest(){
  if(this.s.consoleRules?.isOpen){this.s.consoleRules.close('manual');return;}
  if(this.s.consoleRules?.nearConsole()){this.s.consoleRules.open('manual');return;}
  if(this.playerLift)return;
  if(this.playerTurret.active){this.playerTurret.stop('exit');return;}
  const n=this.interaction();if(!n)return;
  if(n.kind==='dockRepair'&&this.s.dockRepair?.formal){this.s.dockRepair.interact(n);return;}
  if(this.e.energy.routeInteractionsLocked&&['power','shuttle','lift'].includes(n.kind)){this.e.say('狂暴中无法启动通路设备；炮台与发动机仍可用。');return;}
  if(n.kind==='turret'&&this.playerTurret.interact(n.turret))return;
  if(n.kind==='power'){if(this.activateGPower())this.e.say(`G 层供电开启 ${G_POWER_SECONDS} 秒：检修口与天台梯已激活。`);else this.e.say(`G 层剩余供电 ${Math.ceil(this.gRemaining)} 秒。`);}
  else if(n.kind==='shuttle'){if(this.activateShuttle())this.e.say('往返平台已启动；被毁后可在两侧站点重启。');}
  else if(n.kind==='lift'){
   const l=n.lift;if(l.requiresG&&!this.gDone){this.e.say('天台电梯需要先开启 G 层电源。');return;}
   if(!callLift(l,n.stop)){this.e.say('电梯正在运行，请等候。');return;}
   this.e.say('已按铃：进舱后 W 到顶层 / S 到底层，选择后关门运行。');
  }else this.interact(n);
 }
 moveBody(obj,x,y,w,h){obj.setPosition(x+w/2,y+h/2);obj.body.updateFromGameObject();}
 updateControls(dt){
  this.updatePower(dt);if(this.playerLift)return;
  const p=this.s.player.body,n=this.interaction();this.prompt=n?`E · ${n.id}`:'';
  if(n?.kind==='dockRepair'&&this.s.dockRepair?.formal)this.prompt=n.label?.text??'E · T 修复小队';
  if(n?.kind==='power')this.prompt=this.gDone?`G 层供电 ${Math.ceil(this.gRemaining)} 秒`:'E · 开启 G 层供电（90 秒）';
  for(const n of this.interactables){if(n.kind==='turret')continue;const on=n.kind==='power'?this.gDone:n.kind==='shuttle'?this.shuttle.active:n.kind==='lift'?(!n.lift.requiresG||this.gDone):this.heat[n.kind+'Pressed'];n.lamp.setTint(on?0x83ffbf:0x8b919c);if(n.down){n.down.visible=!!on;n.up.visible=!on;}}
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
 handleCraneInput(){
  const active=this.cranes.some(c=>c.motion?.operating());
  if(active){this.s.controlsLocked=true;this.s.craneControlsLocked=true;this.s.player.body.setVelocityX(0);}
  else if(this.s.craneControlsLocked){this.s.craneControlsLocked=false;this.s.controlsLocked=!!this.playerLift;}
 }
 handleLiftInput(controller){
  const l=this.lifts.find(l=>canSelectLift(l,this.s.player.body));
  this.s.liftInputActive=!!l;
  if(!l)return;
  l.hasBoarded=true;l.awaitingChoice=true;
  const taps=this.s.inputState.dashTap,up=taps.W,down=taps.S;
  taps.W=taps.S=false;
  // Lift selection owns vertical taps before movement and dash consume them.
  for(const k of ['W','S'])controller.directionalDash.lastTap[k]=-Infinity;
  if(up===down)return;
  if(this.e.energy?.routeInteractionsLocked){this.e.say('狂暴中无法启动通路设备；炮台与发动机仍可用。');return;}
  if(l.requiresG&&!this.gDone){this.e.say('天台电梯需要先开启 G 层电源。');return;}
  const direction=up?'W':'S',target=liftDestination(l,direction);
  if(!selectLiftDirection(l,direction)){this.e.say(`已在${up?'最高':'最低'}停靠层 ${l.stops[target]}。`);return;}
  l.awaitingChoice=false;this.playerLift=l;this.s.clearHeldKeys?.();controller.directionalDash.interrupt();controller.blinkAbility.interrupt();this.s.ramps?.reset();
  this.s.controlsLocked=true;this.s.playerLiftInvulnerable=true;
  this.e.log?.('lift-board',{lift:l.id,from:l.stops[l.at],to:l.stops[l.target],direction});
 }
 updateLifts(dt){
  for(const l of this.lifts){
   const p=this.s.player.body,inside=p.center.x>l.x+45&&p.center.x<l.x+l.w-45&&Math.abs(p.bottom-l.y)<120;
   if(l.jetDriven&&l.phase==='closing'&&inside&&Math.abs(p.bottom-l.y)<32&&!l.passenger&&!this.playerLift){l.passenger=true;this.playerLift=l;this.s.clearHeldKeys?.();this.s.playerLiftInvulnerable=true;}
   l.awaitingChoice=canSelectLift(l,p);if(l.awaitingChoice){l.hasBoarded=true;this.prompt=`电梯 · W 上行至 ${l.stops[liftDestination(l,'W')]} / S 下行至 ${l.stops[liftDestination(l,'S')]} · A/D 离舱`;}
   updateLiftExit(l,p);advanceLift(l,dt);
   if(l.passenger){
    this.s.controlsLocked=true;this.s.playerLiftInvulnerable=true;p.enable=false;p.allowGravity=false;p.setVelocity(0,0);
    this.s.place(this.s.player,l.x+l.w/2,l.y);this.s.player.x+=l.x+l.w/2-p.center.x;p.updateFromGameObject();
    this.prompt=`电梯 ${l.phase==='closing'?'关门':l.phase==='opening'?'开门':'运行'} → ${l.stops[l.target]} · 乘梯保护`;
   }
   if(l.justReleased){
    l.passenger=false;this.playerLift=null;this.s.playerLiftInvulnerable=false;this.s.controlsLocked=false;p.enable=true;p.allowGravity=true;
    this.e.log?.('lift-arrival',{lift:l.id,floor:l.stops[l.at]});this.e.say(`电梯到达 ${l.stops[l.at]}，已开门。`);
   }
   if(l.floor){this.moveBody(l.floor,l.x,l.y,l.w,22);l.floorValues[1]=l.y;}
   l.view.update();
  }
  this.s.westLiftShaftGuard?.update();
 }
 standingOnCrane(c){if(c.motion)return c.motion.standing();const p=this.s.player.body;return p.center.x>=c.x-10&&p.center.x<=c.x+c.loadW+10&&Math.abs(p.bottom-(c.cy+20))<25&&p.velocity.y>=-20;}
 updateCranes(){
  for(const c of this.cranes){c.motion.present();if(c.motion.operating()){this.s.controlsLocked=true;this.s.craneControlsLocked=true;}}
 }

 updateShuttle(dt){const a=this.shuttle;if(!a.active)return;const old=a.x;a.x+=a.direction*240*dt;if(a.x>a.max||a.x<a.min){a.x=Math.max(a.min,Math.min(a.max,a.x));a.direction*=-1;}const p=this.s.player.body;if(p.center.x>=old&&p.center.x<=old+a.w&&Math.abs(p.bottom-a.y)<24){this.s.player.x+=a.x-old;p.updateFromGameObject();}a.sprite.x=a.x;a.values[0]=a.x;this.moveBody(a.body,a.x,a.y,a.w,24);a.body.body.enable=true;}
 damageTerrain(x,y,r=160,castId){
  notifyBossAttack(this.s,{source:'boss',castId:castId??`terrain-${this.e.clock}`,attackId:'missile-terrain-impact',geometry:{type:'rect',rect:[x-r,y-r,2*r,2*r]}});
  for(const b of this.s.crateSprites)if(b.hp>0&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h){b.hp=0;b.sprite.setTexture(b.artDamageKey||'port-part-boxDamaged').setAlpha(.5);b.obj.destroy();this.s.arena.solidRects=this.s.arena.solidRects.filter(v=>v!==b.values);if(b.explosive){this.e.impactEffect(b.x+b.w/2,b.y+b.h/2);if(Math.hypot(this.s.boss.x-b.x,this.s.boss.y-b.y)<600)this.e.damageBoss(8,'易爆货箱');if(Math.hypot(this.s.player.x-b.x,this.s.player.y-b.y)<300)this.e.hurt('货箱爆炸');}}
  const a=this.shuttle;if(a.body.body.enable&&Math.hypot(x-a.x-a.w/2,y-a.y)<r+150){a.active=false;a.body.body.enable=false;a.sprite.setAlpha(.3);this.s.arena.platformRects=this.s.arena.platformRects.filter(v=>v!==a.values);}
  this.s.arena.sync();
 }
 updateCrates(dt){
  updateCrateFall(this.s,dt);
  updatePlayerCratePush(this.s,dt);
 }
 installFormalThermal(){
  if(!this.heatOptions)return;
  this.thermal=new FullPortThermalApplication(this.heat,{worldMs:worldNow(this.s)});
  this.thermalAirflow=new FullPortEngineAirflow(this.s);this.thermalUnits=new Map();this.thermalSequence=0;
  this.thermalRelocated=new Set();this.thermalBlinkAt=this.s.playerController?.blinkAbility?.lastBlinkTime;
  this.thermalScope=globalHeatScope({width:WORLD.width,height:WORLD.height,underground:REGIONS.filter(r=>r.id==='underWest'||r.id==='underEast').map(r=>r.bounds)});
  this.thermalGlobalRecipe=null;
  // FullPortTime was created before Facilities: this listener runs after its
  // clock advance and before its update/Arcade callback. It never advances heat.
  this.onThermalPrePhysics=()=>this.prepareThermalAirflow();
  this.onThermalPortal=()=>this.thermalRelocated.add(this.s.player);
  this.s.events.on('preupdate',this.onThermalPrePhysics);this.s.events.on('console-portal-pass',this.onThermalPortal);
 }
 thermalPaused(){return !!(this.s.clocks?.worldPaused||this.s.overviewOpen||this.s.exporting||this.s.ready===false);}
 thermalCombat(){return !this.s.inspection&&!this.s.gameOver&&!this.e.result&&!!this.e.energy.canAttack;}
 thermalGlobalSource(){
  const environment=this.s.consoleEffects?.environment,start=this.heat.worldMs+this.thermal.offsetMs;
  if(environment?.destroyed)this.thermalGlobalRecipe=null;
  else if(environment?.heat)this.thermalGlobalRecipe={...environment.heat};
  else if(this.thermalGlobalRecipe&&start>=this.thermalGlobalRecipe.endsAt)this.thermalGlobalRecipe=null;
  // Keep an expired real recipe for its last frame, since ConsoleEffects.update
  // runs before Facilities. This is not a new heat lease or cooldown reset.
  return globalHeatSource(this.thermalGlobalRecipe,this.thermalScope);
 }
 thermalUnitRows(){
  const present=new Set(),rows=[];
  for(const unit of this.units){
   const actor=unit.actor,body=actor?.body;if(!actor?.active||!body)continue;
   present.add(unit);let entry=this.thermalUnits.get(unit);
   if(!entry){const role=actor===this.s.player?'player':actor===this.s.boss?'boss':'other';entry={id:role==='other'?'thermal-'+(++this.thermalSequence):role,role,actor,body};this.thermalUnits.set(unit,entry);}
   if(entry.body!==body){this.thermalAirflow.clear(entry.body);entry.body=body;this.thermalRelocated.add(actor);}
   const current=copyHeatBody(body),prior=this.thermal.records.get(entry.id)?.previous;
   // Real scene.place resets prevFrame to position. Do not turn that placement
   // into a swept path; ordinary motion may use its already-observed history.
   const reset=prior&&body.prevFrame&&body.position&&body.prevFrame.x===body.position.x&&body.prevFrame.y===body.position.y&&(prior.x!==current.x||prior.y!==current.y);
   const changedEnable=prior&&prior.enable!==current.enable;
   // Blink sets the GameObject immediately; Arcade may sync its body on the
   // next step. Keep its actual active flag discrete through that body sync.
   const blinking=actor===this.s.player&&this.s.playerController?.blinkAbility?.isBlinking;
   rows.push({...entry,body:current,from:this.thermalRelocated.has(actor)||blinking||reset||changedEnable||current.enable===false?current:undefined,airborne:this.thermalActorAirborne(actor,body),character:!!unit.character});
  }
  for(const [unit,entry] of this.thermalUnits)if(!present.has(unit)){this.thermalAirflow.clear(entry.body);this.thermalUnits.delete(unit);}
  return rows;
 }
 markThermalBlink(){
  const actual=this.s.playerController?.blinkAbility?.lastBlinkTime;
  if(actual!==this.thermalBlinkAt){this.thermalBlinkAt=actual;this.thermalRelocated.add(this.s.player);}
 }
 thermalActorAirborne(actor,body){return heatAirborne(body)&&!(actor===this.s.boss&&this.s.bossTraversal?.hasGroundSupport?.());}
 thermalAirflowAllowed(actor,body){
  if(!actor?.active||body?.enable===false||!this.thermalActorAirborne(actor,body)||this.thermalPaused()||!this.thermalCombat())return false;
  if(actor===this.s.player)return !this.playerLift&&!this.s.playerController?.directionalDash?.isDashing&&!this.s.playerController?.blinkAbility?.isBlinking;
  if(actor===this.s.boss){const pressure=this.e.pressure,casting=pressure?.busy?.()||pressure?.action||['arsenal','skills','magnetic','shaftJet','anchorSweep','airspace','fracture','overpressure','prediction','barrier','support','rush'].some(name=>pressure?.[name]?.action);
   return !this.s.bossTraversal?.approach&&!casting&&!this.e.action&&!this.e.demolition&&this.e.clock>=(this.e.stunUntil??0);}
  return false;
 }
 clearThermalModifiers(){
  this.s.playerThermalSlow=1;for(const body of [...this.thermalAirflow.owners.keys()])this.thermalAirflow.clear(body);
 }
 prepareThermalAirflow(){
  if(!this.thermal||this.thermal.destroyed)return;
  this.markThermalBlink();
  if(this.thermalPaused()||!this.thermalCombat()){this.clearThermalModifiers();return;}
  const global=this.thermalGlobalSource(),atMs=this.heat.worldMs+(this.s.clocks?.worldDelta??0);
  for(const unit of this.units){const actor=unit.actor,body=actor?.body;if(!body)continue;
   if(!this.thermalAirflowAllowed(actor,body)){this.thermalAirflow.clear(body);continue;}
   const sample=this.thermal.sample(body,global,{atMs,airborne:true,character:!!unit.character});
   this.thermalAirflow.apply(body,sample.upwardAcceleration,{allowFlying:actor===this.s.boss});
  }
  for(const body of [...this.thermalAirflow.owners.keys()])if(![...this.units].some(u=>u.actor?.active&&u.actor.body===body))this.thermalAirflow.clear(body);
 }
 emitThermalEvent(event){const {kind,...data}=event;this.s.events?.emit?.(kind,data);this.e.log?.(kind,data);}
 consumeThermalEvents(events){
  for(const event of events){
   if(event.kind==='engine-boss-dissipation'){
    // Encounter has already ticked energy; this additive rate applies next tick.
    if(this.thermalCombat()&&this.e.energy.addHeatDrainBonus(event.addedRate))this.emitThermalEvent(event);
   }else if(event.kind==='global-heat-environment-hit'){
    if(this.thermalCombat())this.e.environmentHit(event.source,{interval:event.intervalMs/1000});
   }else if(event.kind==='thermal-player-dot'){
    if(this.thermalCombat())this.e.hurt(event.source==='global'?'全港高温':'主机舱高温',{amount:event.amount,dot:true});
   }else this.emitThermalEvent(event);
  }
 }
 interact(node){
  if(!this.thermal||!['start','safety'].includes(node.kind))return PortMechanisms.prototype.interact.call(this,node);
  if(this.e.result||this.thermalPaused())return;
  // Encounter consumes real E before Facilities.update. Synchronize only state
  // and exposure first, so I2 starts at this exact clock tick, without applying
  // velocity before Encounter finishes its movement/cast ownership.
  this.updateFormalHeat(0,{apply:false});
  const accepted=this.heat.press(node.kind,{controlId:node.kind==='start'?'I1':'I2'});
  // Direct model presses return model-relative timestamps. Application.update
  // already maps its events; map only this immediate path to shared world time.
  this.consumeThermalEvents(this.heat.drainEvents().map(event=>({...event,worldMs:event.worldMs+this.thermal.offsetMs})));this.refreshFormalHeatLabel();
  if(accepted){this.e.log('engine-button',{button:node.kind});this.e.sound('turret_deploy_clean');this.e.say(node.kind==='safety'?'双按钮已闭合：主机预警 2 秒后升温。':'I1 已按下；还需要保险按钮 I2。');}
  else this.e.say(this.heat.startPressed?'主机正在工作或冷却，完全冷却后才能重新启动。':'请先按启动按钮 I1，再按保险按钮 I2。');
 }
 updateFormalHeat(dt,{apply=true}={}){
  this.markThermalBlink();const actors=this.thermalUnitRows(),global=this.thermalGlobalSource();
  // Normal dt*1000 has already arrived through the shared world clock. Use its
  // unconsumed difference; same-tick E sync makes the later update difference 0.
  const now=worldNow(this.s),remainingMs=Math.max(0,now-this.heat.worldMs-this.thermal.offsetMs);
  const result=this.thermal.update(remainingMs,{actors,global,paused:this.thermalPaused(),inspection:!!this.s.inspection,combatEnabled:this.thermalCombat()});
  if(result.advancedMs){this.thermalRelocated.clear();}
  this.consumeThermalEvents(result.events);this.ring.rotation=this.heat.ringAngle;
  if(apply&&!this.thermalPaused()&&this.thermalCombat()&&this.thermalAppliedAt!==now){
   this.thermalAppliedAt=now;
   this.s.playerThermalSlow=1;
   for(const sample of result.samples){const entry=actors.find(a=>a.id===sample.objectId),body=entry?.actor.body;if(!body||body.enable===false)continue;
    // Actual PlayerMovement sets unscaled walkSpeed; this is its one heat
    // multiplier. Boss axes likewise receive only this final source sample.
    if(sample.speed<1){body.velocity.x*=sample.speed;if(entry.role==='boss')body.velocity.y*=sample.speed;}
    if(entry.role==='player')this.s.playerThermalSlow=sample.speed;
   }
  }else if(!this.thermalPaused()&&!this.s.inspection&&!this.s.gameOver&&!this.e.result&&!this.e.energy.canAttack){
   // Transition/scan/retreat keep the old ambient player slowdown. The combat
   // ledger and DoT remain disabled; Boss movement belongs to its phase scene.
   if(apply&&this.thermalAppliedAt!==now){
    this.clearThermalModifiers();this.thermalAppliedAt=now;
    const entry=actors.find(actor=>actor.role==='player'),body=entry?.actor.body;
    if(body&&body.enable!==false){
     const sample=this.thermal.sample(copyHeatBody(body),global,{character:entry.character});
     if(sample.speed<1)body.velocity.x*=sample.speed;
     this.s.playerThermalSlow=sample.speed;
    }
   }
  }else if(this.thermalPaused()||!this.thermalCombat())this.clearThermalModifiers();
  for(const id of result.cleanupActorIds){const entry=actors.find(a=>a.id===id);if(entry)this.thermalAirflow.clear(entry.actor.body);}
  this.refreshFormalHeatLabel();
  return result;
 }
 refreshFormalHeatLabel(){this.engineLabel.setText(`主机 / ${{idle:'待机',warning:'危险预警',heating:'蓄压升温',hot:'高温',cooling:'泄压冷却'}[this.heat.phase]} ${Math.round(this.heat.temperature*100)}% · ${Math.round(this.heat.ringSpeed*60/(2*Math.PI))} RPM`);}
 destroyFormalThermal(){
  if(!this.thermal)return;
  this.s.events?.off?.('preupdate',this.onThermalPrePhysics);this.s.events?.off?.('console-portal-pass',this.onThermalPortal);
  this.clearThermalModifiers();this.thermal.destroy();this.thermalAirflow.destroy();this.thermalUnits.clear();this.thermalRelocated.clear();this.thermalGlobalRecipe=null;
 }
 updateHeat(dt){
  if(this.thermal)return this.updateFormalHeat(dt);
  this.heat.update(dt);this.ring.rotation=this.heat.ringAngle;
  for(const u of this.units){if(!u.actor?.active||!u.actor.body)continue;
   const engineTemp=bodyInEngineRegion(u.actor.body,this.heatGeometry)?this.heat.temperature:0,portTemp=this.s.consoleEffects?.temperatureAt(u.actor.body)??0;
   const temperature=Math.max(engineTemp,portTemp),source=portTemp>engineTemp?'全港高温':'主机舱高温';
   const effect={speed:u.character?1-.9*temperature:1,damageRate:temperature>=heatTuning.threshold?heatTuning.damagePerSecond:0};
   if(effect.speed<1){u.actor.body.velocity.x*=effect.speed;if(u.actor===this.s.boss)u.actor.body.velocity.y*=effect.speed;}if(u.actor===this.s.player)this.s.playerThermalSlow=effect.speed;
   let exposure=effect.damageRate&&!this.s.inspection&&this.e.energy.canAttack?(this.exposure.get(u)||0)+dt:0;
   const interval=u.actor===this.s.boss?3:.25;
   while(exposure+1e-9>=interval){exposure-=interval;if(u.actor===this.s.boss)this.e.environmentHit(source,{interval:3});else this.e.hurt(source,{amount:12.5,dot:true});}
   this.exposure.set(u,Math.max(0,exposure));
  }
  this.engineLabel.setText(`主机 / ${{idle:'待机',heating:'蓄压升温',hot:'高温',cooling:'泄压冷却'}[this.heat.phase]} ${Math.round(this.heat.temperature*100)}% · ${Math.round(this.heat.ringSpeed*60/(2*Math.PI))} RPM`);
 }
 drawHeat(){
  const temp=this.heat.temperature,can=this.heatCanvas,c=can.c;can.sprite.visible=temp>0;if(!temp)return;
  const {bounds,polygon}=this.heatGeometry,width=this.heatBack.width,height=this.heatBack.height;
  c.clearRect(0,0,width,height);c.save();c.beginPath();polygon.forEach(([x,y],i)=>c[i?'lineTo':'moveTo']((x-bounds.x)/2,(y-bounds.y)/2));c.closePath();c.clip();
  c.globalAlpha=.18*temp;for(let y=0;y<height;y+=3){const dx=Math.sin(y*.07+this.e.clock*.005)*temp*5;c.drawImage(this.heatBack,0,y,width,3,dx,y,width,3);}c.globalAlpha=1;c.fillStyle=`rgba(224,49,23,${temp*.3})`;c.fillRect(0,0,width,height);c.restore();can.texture.refresh();
 }
 draw(){
  const g=this.fx;g.clear();this.progress.clear();
  for(const t of this.turrets){const m=t.model,p=gunPivot(t,t.dir),color=m.owner==='boss'||m.state==='linking'?0xff5879:m.owner==='player'?0x68eeef:0x667686;t.console.lamp.setTint(color);
   if(m.state==='linking'||m.owner==='boss'){const b=this.s.boss.body.center;g.lineStyle(4,color,.75).lineBetween(b.x,b.y,...p);}
   if(t.locked)this.drawRay(g,t.locked,this.trace(t.locked),t.locked.laser?0xd77aff:0xffb650,3,.75);
   if(m.countering)this.progress.fillStyle(0x78fcd7).fillRect(t.x-80,t.roof-120,160*m.counter/2,9);
  }
  for(const b of this.beams)this.drawRay(g,b,b.distance,b.laser?0xe49cff:0xffd5a0,b.laser?12:5,1);for(const b of this.shots)this.drawRay(g,b,35,0xffd3a4,7,1);
  for(const c of this.cranes)if(c.phase==='suspended'){this.progress.fillStyle(0x16252e).fillRect(c.x,c.cy-25,c.loadW,15);this.progress.fillStyle(0xdbab60).fillRect(c.x,c.cy-25,c.loadW*c.progress/c.releaseSeconds,15);}
  const n=this.interaction();if(n?.kind==='power'&&this.gDone){n.label.setText(`G · ${Math.ceil(this.gRemaining)}s`);}else{const g=this.interactables.find(o=>o.id==='G');g?.label.setText(this.gDone?`G · ${Math.ceil(this.gRemaining)}s`:'G · E 开启');}
  if(this.e.clock>=this.nextPaint){this.nextPaint=this.e.clock+66;this.drawHeat();const v=this.s.cameras.main.worldView,remote=this.s.consolePanel?.open?this.s.consolePanel.mainView:null;for(const t of this.turrets)if((t.x>v.x-2000&&t.x<v.right+2000)||(remote&&t.x>remote.x-2000&&t.x<remote.x+remote.width+2000))this.renderer.turret(t.canvas,t,this.e.clock/1000);}
 }
 update(delta){
  const dt=Math.min(delta,50)/1000;this.s.controlsLocked=!!this.e.result||!!this.playerTurret.active||!!this.s.consoleRules?.isOpen||this.e.clock<(this.e.guardBreakUntil||0);this.cables.clear();if(!this.e.result){this.updateControls(dt);this.updateLifts(dt);this.updateCranes(dt);this.updateShuttle(dt);this.updateCrates(dt);this.updateTurrets(dt);this.playerTurret.update(dt);this.updateHeat(dt);}this.s.consoleRules?.applyLock();this.draw();
  this.status=`G ${this.gDone?Math.ceil(this.gRemaining)+' 秒':'关闭 / E 开启'} · 西阀 ${this.s.westValves?.snapshot().valves.map(v=>v.id+':'+(v.open?'开':v.steps+'/3')).join(' / ')||'待接入'} · 主机 ${Math.round(this.heat.temperature*100)}% · ${this.turrets.map(t=>t.id+':'+t.model.state).join(' / ')}\n电梯 ${this.lifts.map(l=>l.id+':'+(l.awaitingChoice?'W 顶层 / S 底层':({idle:l.stops[l.at]+' / 已关门',calling:'到站中','call-closing':'呼叫关门',sealing:'离舱关门',open:'已开门',closing:'关门',riding:'运行→'+l.stops[l.target],opening:'开门',unloading:'请出舱'}[l.phase]||l.phase))).join(' / ')}${this.playerLift?' · 乘梯无敌':''}`;
 }
}
// Shared weapon state, ray collision and finite-ammo rules. No legacy map construction.
for(const name of ['registerUnit','cancelLink','lock','trace','fire','updateTurrets','drawRay'])FullPortFacilities.prototype[name]=function(...args){return PortMechanisms.prototype[name].apply(this,args);};
