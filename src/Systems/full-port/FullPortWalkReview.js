import CargoCraneCombatReview from './CargoCraneCombatReview.js';
import CrateDropReview from './CrateDropReview.js';
import CargoCollisionReview from './CargoCollisionReview.js';
import {CARGO_EAST_ROUTE} from './CargoEastRoute.js';
import CratePushReview from './CratePushReview.js';
import {CARGO_MASS_ROUTE,CARGO_MASS_VIEW} from './CargoMassBlockout.js';
import {CARGO_BAY_ROUTE,CARGO_BAY_VIEW} from './CargoBayRoute.js';
import {CARGO_WEST_ROUTE,CARGO_WEST_SLICE} from './CargoWestSlice.js';
import captureFullPort,{captureFacilityState} from './FullPortCapture.js';
import {westTowerRoute} from './WestTowerRoute.js';
import LiftDoorReview from './LiftDoorReview.js';
// Development review controls drive the same movement keys and real Arcade bodies.
// Only each isolated test's starting location is placed; travel is never teleported.
export default class FullPortWalkReview {
 constructor(s){
  this.s=s;this.results=[];this.active=null;this.samples=[];
  const box=document.createElement('details'),summary=document.createElement('summary');summary.textContent='通行与电梯验证';box.append(summary);s.panel.append(box);this.box=box;
  for(const [title,fn] of [['实测：全图斜坡',()=>this.startRamps()],['实测：B1 解锁后坡道',()=>this.startRamps(true)],['实测：左塔中庭往返',()=>this.startTower()],['实测：Cargo 攀登与 A2',()=>this.startCargoMass()],['实测：电梯升降录像',()=>this.startLift()],['停止实测',()=>this.stop()]]){const b=document.createElement('button');b.textContent=title;b.onclick=fn;box.append(b);}
  const slice=document.createElement('button');slice.textContent='连续核对：Cargo—左塔首层';slice.onclick=()=>this.startSlice();if(!s.layout.cargoMass)box.append(slice);
  const tower=document.createElement('button');tower.textContent='连续核对：左塔 G—天台 往返';tower.onclick=()=>this.startTower();box.append(tower);
  const plates=document.createElement('button');plates.textContent='连续核对：中庭＋塌板 往返';plates.onclick=()=>this.startTower('plates');box.append(plates);
  const cargo=document.createElement('button');cargo.textContent='连续核对：Cargo 首台吊机往返';cargo.onclick=()=>this.startCargoBay();if(!s.layout.cargoMass)box.append(cargo);
  const cargoView=document.createElement('button');cargoView.textContent='导出 Cargo 首台吊机下层';cargoView.onclick=()=>captureFullPort(s,CARGO_BAY_VIEW);if(!s.layout.cargoMass)box.append(cargoView);
  const mass=document.createElement('button');mass.textContent='连续核对：Cargo 整座箱山与 A2';mass.onclick=()=>this.startCargoMass();box.append(mass);
  const east=document.createElement('button');east.textContent='连续核对：Cargo 东侧到码头往返';east.onclick=()=>{this.startCargoMass();if(this.active){this.sliceRoute=CARGO_EAST_ROUTE;this.sliceTitle='Cargo 东侧—码头往返';this.sliceFile='Cargo-east-roundtrip.json';}};box.append(east);
  const massView=document.createElement('button');massView.textContent='导出整座 Cargo 灰盒全景';massView.onclick=()=>captureFullPort(s,CARGO_MASS_VIEW);box.append(massView);
  const materialRoute=document.createElement('button');materialRoute.textContent='连续核对：Cargo 下层材质切片';materialRoute.onclick=()=>{this.startCargoMass();if(this.active){this.sliceRoute=CARGO_MASS_ROUTE.slice(0,CARGO_MASS_ROUTE.findIndex(p=>p.name==='沿 A2 返回 Cargo')+1);this.sliceTitle='Cargo 下层材质切片';this.sliceFile='Cargo-lower-material-route.json';}};box.append(materialRoute);
  const artView=document.createElement('button');artView.textContent='导出 Cargo 终稿下层一屏';artView.onclick=()=>captureFullPort(s,{bounds:[3232,4096,4000,2250],zoom:.48,filename:'Cargo-lower-art-base-live.png'});box.append(artView);
  const eastArtView=document.createElement('button');eastArtView.textContent='导出 Cargo 东侧箱山一屏';eastArtView.onclick=()=>captureFullPort(s,{bounds:[7232,4096,4000,2250],zoom:.48,filename:'Cargo-east-base-live.png'});box.append(eastArtView);
  const eastGapView=document.createElement('button');eastGapView.textContent='导出 Cargo 上方箱堆衔接一屏';eastGapView.onclick=()=>captureFullPort(s,{bounds:[7232,2560,4000,2250],zoom:.48,filename:'Cargo-east-gap-base-live.png'});box.append(eastGapView);
  const gapStart=document.createElement('button');gapStart.textContent='巡览：上方箱堆右端（仅局部起点）';gapStart.onclick=()=>{this.stop();if(!s.inspection||s.exporting)return;if(s.overviewOpen)s.toggleOverview();s.clearHeldKeys();s.playerController.directionalDash.interrupt();s.playerController.blinkAbility.interrupt();s.player.body.allowGravity=true;s.place(s.player,8490,4096);s.art.nextChunks=0;s.currentArea='上方箱堆局部起点';};box.append(gapStart);
  const upperLook=document.createElement('button');upperLook.textContent='巡览：Cargo 上层（仅定位）';upperLook.onclick=()=>{this.stop();if(s.inspection){s.clearHeldKeys();s.place(s.player,6447,2560);}};box.append(upperLook);
  const cargoUpper=document.createElement('button');cargoUpper.textContent='导出 Cargo 上层一屏';cargoUpper.onclick=()=>captureFullPort(s,{bounds:[3232,1856,4000,2250],zoom:.48,filename:'Cargo-upper-base-live.png'});box.append(cargoUpper);
  const craneView=document.createElement('button');craneView.textContent='导出 C1 吊机同镜头一屏';craneView.onclick=()=>captureFullPort(s,{bounds:[6400,1100,4000,2250],zoom:.48,filename:'Cargo-C1-base-live.png'});box.append(craneView);
  const c2View=document.createElement('button');c2View.textContent='导出 C2 吊机同镜头一屏';c2View.onclick=()=>captureFullPort(s,{bounds:[9100,2280,4000,2250],zoom:.48,filename:'Cargo-C2-base-live.png'});box.append(c2View);
  const c3View=document.createElement('button');c3View.textContent='导出 C3 岸桥主桅同镜头一屏';c3View.onclick=()=>captureFullPort(s,{bounds:[9000,240,4000,2250],zoom:.48,filename:'Cargo-C3-base-live.png'});box.append(c3View);
  for(const id of ['C1','C2']){
   const craneState=document.createElement('output');craneState.setAttribute('aria-label',id+' 机制状态');craneState.style.display='block';box.append(craneState);
   const craneRead=()=>{const m=s.facilities?.cranes.find(c=>c.id===id)?.motion;if(!m)return;const q=m.snapshot();craneState.dataset.state=JSON.stringify(q);craneState.textContent=`${id} ${q.phase} · ${q.progress.toFixed(2)} / 15 秒 · ${q.standing?'站在吊爪':'离开吊爪'} · 脚底偏差 ${q.footError.toFixed(2)} · 中断 ${q.stats.interruptions} · 跳回 ${q.stats.relands}`;};s.events.on('postupdate',craneRead);s.events.once('shutdown',()=>s.events.off('postupdate',craneRead));
   const craneLog=document.createElement('button');craneLog.textContent=`导出 ${id} 实际操作记录`;craneLog.onclick=()=>this.download(`Cargo-${id}-mechanics-input.json`,JSON.stringify(s.facilities.cranes.find(c=>c.id===id).motion?.samples||[]),'application/json');box.append(craneLog);
  }
  const graph=document.createElement('button');graph.textContent='导出 Cargo 承重数据';graph.onclick=()=>this.download('Cargo-whole-bearing.json',JSON.stringify(s.layout.cargoMass,null,2),'application/json');box.append(graph);
  const upper=document.createElement('button');upper.textContent='导出左塔上层一屏';upper.onclick=()=>captureFullPort(s,{bounds:[960,2350,4000,2250],zoom:.48,filename:'West-tower-upper-live.png'});box.append(upper);
  const broken=document.createElement('button');broken.textContent='实测：断桥移除后落下（测试定位）';broken.onclick=()=>this.startBrokenBridge();box.append(broken);
  this.out=document.createElement('output');this.out.setAttribute('aria-label','通行实测');this.out.style.display='block';box.append(this.out);
  this.liftDoors=new LiftDoorReview(this);this.pushReview=new CratePushReview(this);this.cargoCollision=new CargoCollisionReview(this);this.crateDrop=new CrateDropReview(this);this.craneCombat=new CargoCraneCombatReview(this);
  s.events.once('shutdown',()=>this.stop());
 }
 hold(dir){for(const [key,n] of [['A',-1],['D',1]]){this.s['key'+key].isDown=dir===n;this.s['key'+key].isUp=dir!==n;}}
 startSlice(){
  this.stop();const s=this.s,b=s.player.body;
  if(!s.inspection||s.overviewOpen||Math.abs(b.center.x-2210)>30||Math.abs(b.bottom-6272)>5){this.out.textContent='请按 R 从出生点重新开始巡览，再运行连续核对；本项不会传送玩家。';return;}
  s.clearHeldKeys();this.mode='slice';this.samples=[];this.results=[];this.sliceRoute=CARGO_WEST_ROUTE;this.sliceTitle='一屏';this.sliceFile='Cargo-west-continuous-route.json';
  this.sliceInitial=captureFacilityState(s);this.active={at:s.time.now,index:0,stepAt:s.time.now,entered:false};this.record('Cargo-west-continuous-route.webm');
 }
 startTower(mode='atrium'){
  this.stop();const s=this.s,b=s.player.body;
  if(!s.inspection||s.overviewOpen||Math.abs(b.center.x-2210)>30||Math.abs(b.bottom-6272)>5){this.out.textContent='请从正常出生点启动左塔往返；本项不传送、不改供电或机关状态。';return;}
  s.clearHeldKeys();this.mode='slice';this.samples=[];this.results=[];this.sliceRoute=westTowerRoute(mode);this.sliceTitle=mode==='plates'?'左塔中庭与塌板':'左塔中庭';
  this.sliceFile=`West-tower-${mode}-${s.facilities.gDone?'power-cycle':'initial'}-route.json`;
  this.sliceInitial=captureFacilityState(s);this.active={at:s.time.now,index:0,stepAt:s.time.now,entered:false};
 }
 startCargoBay(){
  this.stop();const s=this.s,b=s.player.body;
  if(!s.inspection||s.overviewOpen||Math.abs(b.center.x-2210)>30||Math.abs(b.bottom-6272)>5){this.out.textContent='请从正常出生点启动 Cargo 往返；本项不传送、不改机关。';return;}
  s.clearHeldKeys();this.mode='slice';this.samples=[];this.results=[];this.sliceRoute=CARGO_BAY_ROUTE;this.sliceTitle='Cargo 首台吊机';
  this.sliceFile='Cargo-bay-continuous-route.json';this.sliceInitial=captureFacilityState(s);this.active={at:s.time.now,index:0,stepAt:s.time.now,entered:false};
 }
 startCargoMass(){
  this.stop();const s=this.s,b=s.player.body;
  if(!s.inspection||Math.abs(b.center.x-2210)>30||Math.abs(b.bottom-6272)>5){this.out.textContent='请按 R 回到正常出生点，本项不用传送定位。';return;}
  s.clearHeldKeys();this.mode='slice';this.samples=[];this.results=[];this.sliceRoute=CARGO_MASS_ROUTE;this.sliceTitle='Cargo 整座箱山与 A2';this.sliceFile='Cargo-whole-continuous-route.json';this.sliceInitial=captureFacilityState(s);this.active={at:s.time.now,index:0,stepAt:s.time.now,entered:false};
 }
 startBrokenBridge(){
  this.stop();const s=this.s;if(!s.inspection||s.overviewOpen)return;
  s.clearHeldKeys();s.gotoRegion('bridge');const b=s.player.body;
  const surface=s.layout.platforms.find(r=>r.breakable&&b.center.x>r.x&&b.center.x<r.x+r.w&&Math.abs(b.bottom-r.y)<5);
  if(!surface){this.out.textContent='当前桥段已移除；请按R重试。';return;}
  this.mode='brokenBridge';this.samples=[];const row=s.arena.rectBindings.get(surface.id);
  this.active={at:s.time.now,surface,row,feet:b.bottom,initial:captureFacilityState(s)};s.arena.open(surface);
 }
 updateBrokenBridge(a,b,elapsed){
  const s=this.s;this.samples.push({t:elapsed,x:b.center.x,y:b.bottom,vy:b.velocity.y});
  this.out.textContent=`断桥局部测试（起点使用测试定位）· 实际下落 ${Math.round(b.bottom-a.feet)} 世界单位`;
  if(b.bottom-a.feet<500&&elapsed<4000)return;
  const pass=b.bottom-a.feet>=500&&!s.arena.allRects.includes(a.row)&&!s.arena.bindings.has(a.surface.id)&&!s.layout.art.some(o=>o.id===a.surface.id);
  this.download('Broken-bridge-local-state.json',JSON.stringify({pass,source:'fixture start on bridge, then actual gravity; not full-map traversal',initial:a.initial,final:captureFacilityState(s),surface:a.surface,samples:this.samples}),'application/json');
  this.stop();this.out.textContent=pass?'断桥局部测试通过：实际下落超过500，图像、物理和导航表面均已移除；不计作全图通行。':'断桥局部测试未通过，已保留实际数据。';
  captureFullPort(s,{bounds:[20800,0,4000,2250],zoom:.48,filename:'Broken-bridge-removed-live.png'});
 }
 updateSlice(a,b,elapsed){
  const s=this.s,route=this.sliceRoute,step=route[a.index],grounded=b.blocked.down||b.touching.down;
  // Hidden-tab stalls do not advance Arcade by the full wall-clock gap.
  const activeDelta=Math.min(50,s.game.loop.delta||1000/60);a.simulationMs=(a.simulationMs||0)+activeDelta;
  if(!a.entered){a.entered=true;a.stepAt=s.time.now;a.stepSimulationMs=0;a.second=false;a.jumpAt=null;a.airborne=false;a.clearedEdge=false;a.startY=b.bottom;a.minY=b.bottom;
   if(step.drop){s.keyS.isDown=true;s.keyS.isUp=false;a.dropAt=s.time.now;}
  }
  a.stepSimulationMs+=activeDelta;
  if(a.dropAt!=null&&s.time.now-a.dropAt>180){s.keyS.isDown=false;s.keyS.isUp=true;a.dropAt=null;}
  const pushDef=step.push&&s.layout.cargoMass.front.find(c=>c.x===step.push.x&&c.y+c.h===step.push.base);
  const pushBox=pushDef&&s.crateSprites.find(c=>c.id===pushDef.id),pushDone=pushBox&&Math.abs(pushBox.x-step.push.to)<1.2;
  if(step.jump==='around'&&a.jumpAt!==null&&b.bottom<=step.y-4)a.clearedEdge=true;
  const target=step.jump==='around'&&!a.clearedEdge?step.edge:step.jump&&a.jumpAt===null&&step.takeoff!=null?step.takeoff:step.x;
  this.hold(step.push?(pushDone?0:Math.sign(step.push.to-pushBox.x)):Math.abs(target-b.center.x)>3?Math.sign(target-b.center.x):0);
  const atTakeoff=step.jump==='around'?Math.abs(step.edge-b.center.x)<8:grounded&&(step.takeoff==null||Math.abs(step.takeoff-b.center.x)<12);
  if(step.jump&&a.jumpAt===null&&atTakeoff){s.playerController.inputBuffer.push('jump',{},140);a.jumpAt=s.time.now;}
  if(step.jump!=='single'&&a.jumpAt!==null&&!a.second&&s.time.now-a.jumpAt>=(step.doubleAfter??(step.jump==='around'?680:500))&&!grounded){s.playerController.inputBuffer.push('jump',{},140);a.second=true;}
  if(a.jumpAt!==null&&!grounded)a.airborne=true;a.minY=Math.min(a.minY,b.bottom);
  this.samples.push({t:elapsed,step:a.index,x:b.center.x,y:b.bottom,vx:b.velocity.x,vy:b.velocity.y,grounded,ceiling:b.blocked.up||b.touching.up,contact:s.rampContact,jumps:s.jumpCount,input:{A:s.keyA.isDown,D:s.keyD.isDown,S:s.keyS.isDown},dash:s.playerController.directionalDash.isDashing,blink:s.playerController.blinkAbility.isBlinking,gPower:s.facilities.gDone,gRemaining:s.facilities.gRemaining});
  this.out.textContent=`${this.sliceTitle}连续核对 ${a.index+1}/${route.length} · ${step.name} · ${b.center.x.toFixed(0)},${b.bottom.toFixed(0)} → ${step.push?'箱体 '+step.push.to:step.x+','+step.y}`;
  if(pushDone||Math.abs(step.x-b.center.x)<14&&Math.abs(step.y-b.bottom)<8&&grounded&&(!step.jump||a.airborne)&&a.startY-a.minY>=(step.minRise??0)){
   this.results.push({name:step.name,t:elapsed,actual:[b.center.x,b.bottom],rise:a.startY-a.minY,pass:true});a.index++;a.entered=false;
   if(a.index===route.length)this.finishSlice(true);
  }else if(a.stepSimulationMs>(step.timeout??10000)||a.simulationMs>240000)this.finishSlice(false,step.name);
 }
 finishSlice(pass,failedStep){
  const report={pass,failedStep,source:'FullPortScene / real Arcade movement, normal A/D/S and jump input buffer',start:'normal west spawn; no place(), teleport, Dash or Blink',slice:this.sliceTitle==='一屏'?CARGO_WEST_SLICE:undefined,route:this.sliceRoute,initial:this.sliceInitial,final:captureFacilityState(this.s),checkpoints:this.results,samples:this.samples};
  this.stop();this.out.textContent=pass?`${this.sliceTitle}连续核对完成：${this.results.length}/${this.sliceRoute.length} 点；无传送、Dash 或 Blink。`:`${this.sliceTitle}连续核对未通过：${failedStep}；已保存真实停滞位置。`;
  this.download(this.sliceFile,JSON.stringify(report),'application/json');
 }
 startRamps(gatedOnly=false){
  this.stop();this.results=[];if(gatedOnly){this.s.facilities.bDone=true;this.s.arena.unlockReturn();}
  this.queue=this.s.layout.stairs.filter(r=>gatedOnly?!!r.requiresB:!r.requiresB).flatMap(r=>[{r,up:true},{r,up:false}]);this.mode='ramps';this.next();
 }
 next(){
  const test=this.queue.shift();if(!test){this.hold(0);this.active=null;this.out.textContent=`完成：${this.results.filter(r=>r.pass).length}/${this.results.length} 段通过`;this.download('ramp-live-results.json',JSON.stringify(this.results,null,2),'application/json');return;}
  const {r,up}=test,a=r.y1>r.y2?[r.x1,r.y1]:[r.x2,r.y2],z=r.y1>r.y2?[r.x2,r.y2]:[r.x1,r.y1];
  const start=up?a:z,end=up?z:a;this.s.clearHeldKeys();this.s.playerController.directionalDash.interrupt();this.s.playerController.blinkAbility.interrupt();this.s.place(this.s.player,start[0],start[1]);
  // place() sets physical center/feet and resets the previous frame as well as the body.
  this.active={...test,start,end,at:this.s.time.now,minY:start[1],maxY:start[1],contacts:0};this.hold(Math.sign(end[0]-start[0]));
 }
 startRoute(){this.startTower();}
 record(name){try{const stream=this.s.game.canvas.captureStream(30);this.stream=stream;this.video=[];this.recorder=new MediaRecorder(stream,{mimeType:'video/webm'});this.recorder.ondataavailable=e=>{if(e.data.size)this.video.push(e.data);};this.recorder.onstop=()=>{this.download(name,new Blob(this.video,{type:'video/webm'}),'video/webm');stream.getTracks().forEach(t=>t.stop());};this.recorder.start();}catch(e){this.out.textContent='录像不可用：'+e.message;}}
 startCargo(){this.startCargoBay();}
 startLift(){
  this.stop();this.s.clearHeldKeys();this.mode='lift';this.samples=[];
  this.s.place(this.s.player,2280,6272);this.s.facilities.interactNearest();
  this.s.place(this.s.player,1000,6272);this.s.facilities.interactNearest();
  this.active={at:this.s.time.now,boarded:false};this.record('West-lift-ride.webm');
 }
 updateLift(a,b,elapsed){
  const l=this.s.facilities.lifts.find(l=>l.id==='west');this.samples.push({t:elapsed,x:b.center.x,y:b.bottom,carY:l.y,phase:l.phase,door:l.door,immune:!!this.s.playerLiftInvulnerable,hp:this.s.encounter.hp,power:this.s.facilities.gRemaining});
  this.out.textContent=`电梯 ${l.phase} · Y ${l.y.toFixed(0)} · 乘梯保护 ${this.s.playerLiftInvulnerable?'开启':'关闭'}`;
  if(l.phase==='open'&&!a.boarded)this.hold(-1);
  if(l.awaitingChoice&&!a.boarded)this.s.playerController.inputBuffer.push('dash:W',{},140);
  if(l.passenger){a.boarded=true;this.hold(0);}
  if(a.boarded&&l.phase==='unloading')this.hold(1);
  if(a.boarded&&l.phase==='idle'&&b.center.x>l.x+l.w+20&&Math.abs(b.bottom-Math.min(...l.ys))<5){this.stop();this.out.textContent='呼叫→进舱按 W→关门升降→5F 开门离舱完成';this.download('West-lift-ride.json',JSON.stringify(this.samples),'application/json');}
  else if(elapsed>25000){this.stop();this.out.textContent='乘梯实测未通过';this.download('West-lift-ride.json',JSON.stringify(this.samples),'application/json');}
 }
 download(name,data,type){const a=document.createElement('a');a.textContent='下载 '+name;a.download=name;const blob=data instanceof Blob?data:new Blob([data],{type});a.href=URL.createObjectURL(blob);a.style.marginRight='12px';this.box.append(a);const reader=new FileReader();reader.onload=()=>{a.dataset.localArtifact=reader.result;};reader.readAsDataURL(blob);if(type==='application/json'){const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent=name+' 数据';pre.textContent=data;details.append(summary,pre);this.box.append(details);}}
 stop(){this.hold(0);this.s.keyS.isDown=false;this.s.keyS.isUp=true;this.active=null;if(this.liftDoors)this.liftDoors.active=null;if(this.pushReview)this.pushReview.active=null;if(this.cargoCollision)this.cargoCollision.active=null;if(this.crateDrop)this.crateDrop.active=null;if(this.recorder?.state==='recording')this.recorder.stop();}
 update(){
  this.liftDoors.update();this.pushReview.update();this.cargoCollision.update();this.crateDrop.update();
  const a=this.active;if(!a)return;const b=this.s.player.body,elapsed=this.s.time.now-a.at;
  if(this.mode==='brokenBridge'){this.updateBrokenBridge(a,b,elapsed);return;}
  if(this.mode==='slice'){this.updateSlice(a,b,elapsed);return;}
  if(this.mode==='lift'){this.updateLift(a,b,elapsed);return;}
  if(this.mode==='route'){
   const [x,y]=this.route[a.index];this.hold(Math.sign(x-b.center.x));
   if(a.dropAt&&this.s.time.now-a.dropAt>200){this.s.keyS.isDown=false;this.s.keyS.isUp=true;}
   this.out.textContent=`连续往返 ${a.index+1}/${this.route.length} · 玩家 ${b.center.x.toFixed(0)},${b.bottom.toFixed(0)} · 斜坡 ${this.s.rampContact??'无'}`;
   this.samples.push({t:elapsed,x:b.center.x,y:b.bottom,contact:this.s.rampContact});
   if(Math.abs(b.center.x-x)<12&&Math.abs(b.bottom-y)<8){a.index++;if(a.index===this.route.length){this.stop();this.out.textContent='连续 G→1F→G 往返完成（A/D 行走）';this.download('West-cargo-natural-walk.json',JSON.stringify(this.samples),'application/json');}}
   else if(elapsed>32000){this.stop();this.out.textContent='连续往返未通过，检查停滞位置';this.download('West-cargo-natural-walk.json',JSON.stringify(this.samples),'application/json');}
   return;
  }
  a.minY=Math.min(a.minY,b.bottom);a.maxY=Math.max(a.maxY,b.bottom);if(this.s.rampContact===a.r.id)a.contacts++;
  const near=Math.abs(b.center.x-a.end[0])<16&&Math.abs(b.bottom-a.end[1])<24;
  this.out.textContent=`${this.results.length+1} / ${this.results.length+this.queue.length+1} · ${a.r.name} ${a.up?'上坡':'下坡'} · ${b.center.x.toFixed(0)},${b.bottom.toFixed(0)}`;
  if(near||elapsed>Math.abs(a.end[0]-a.start[0])/380*1000+2200){this.results.push({name:a.r.name,id:a.r.id,up:a.up,pass:near&&a.contacts>5,start:a.start,target:a.end,actual:[b.center.x,b.bottom],contacts:a.contacts,elapsed});this.next();}
 }
}
