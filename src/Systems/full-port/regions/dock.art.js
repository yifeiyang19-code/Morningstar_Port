import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';
import captureFullPort from '../FullPortCapture.js';
import {COMBAT_ZOOM} from '../../CombatView.js';
import {CABIN,pointInPolygon} from './dock.js';
import {refreshRepairTerrain} from '../FullPortRepairTerrain.js';
import * as dockRepairList from './dock.repair.js';

import {REPAIR_TUNING} from '../FullPortRepairSquad.js';
const EPS=.01;
const inside=(b,r)=>b.center.x>=r.x&&b.center.x<=r.x+r.w&&b.center.y>=r.y&&b.center.y<=r.y+r.h;
const rectPolygon=r=>[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]];
function overlapsPolygon(body,polygon){
 const other=[[body.x,body.y],[body.x+body.width,body.y],[body.x+body.width,body.y+body.height],[body.x,body.y+body.height]];
 const axes=[[1,0],[0,1]];
 for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length];axes.push([-(b[1]-a[1]),b[0]-a[0]]);}
 for(const [ax,ay] of axes){
  if(Math.abs(ax)+Math.abs(ay)<EPS)continue;
  const p=polygon.map(([x,y])=>x*ax+y*ay),q=other.map(([x,y])=>x*ax+y*ay);
  if(Math.min(Math.max(...p),Math.max(...q))-Math.max(Math.min(...p),Math.min(...q))<=EPS)return false;
 }
 return true;
}
function addedAreas(target){
 const a=target.initial,b=target.repaired,areas=[];
 if(target.kind==='platform'){
  if(b.x<a.x-EPS)areas.push(rectPolygon({x:b.x,y:b.y,w:a.x-b.x,h:b.h}));
  if(b.x+b.w>a.x+a.w+EPS)areas.push(rectPolygon({x:a.x+a.w,y:b.y,w:b.x+b.w-a.x-a.w,h:b.h}));
 }else{
  const lo=Math.min(a.x1,a.x2),hi=Math.max(a.x1,a.x2),nlo=Math.min(b.x1,b.x2),nhi=Math.max(b.x1,b.x2);
  const y=x=>b.y1+(b.y2-b.y1)*(x-b.x1)/(b.x2-b.x1);
  for(const [x,end] of [[nlo,lo],[hi,nhi]])if(end>x+EPS)areas.push([[x,y(x)],[end,y(end)],[end,y(end)+40],[x,y(x)+40]]);
 }
 return areas;
}
function validTarget(t){
 if(!['A','B'].includes(t.phase)||!['platform','stairs'].includes(t.kind))return false;
 for(const r of [t.initial,t.repaired]){
  const points=t.kind==='platform'?[[r.x,r.y],[r.x+r.w,r.y+r.h]]:[[r.x1,r.y1],[r.x2,r.y2]];
  if(points.some(p=>p.some(v=>!Number.isFinite(v))||p[0]<13580-EPS||p[0]>17000+EPS||p[1]<5408-EPS||p[1]>6474+EPS))return false;
 }
 if(t.kind==='platform')return t.initial.w>0&&t.initial.h>0&&t.repaired.y===t.initial.y&&t.repaired.h===t.initial.h&&t.repaired.x<=t.initial.x+EPS&&t.repaired.x+t.repaired.w>=t.initial.x+t.initial.w-EPS;
 const a=t.initial,b=t.repaired;
 if(Math.abs(a.x2-a.x1)<EPS||Math.abs(b.x2-b.x1)<EPS)return false;
 const y=x=>b.y1+(b.y2-b.y1)*(x-b.x1)/(b.x2-b.x1);
 return Math.min(b.x1,b.x2)<=Math.min(a.x1,a.x2)+EPS&&Math.max(b.x1,b.x2)>=Math.max(a.x1,a.x2)-EPS&&Math.abs(y(a.x1)-a.y1)<EPS&&Math.abs(y(a.x2)-a.y2)<EPS;
}

function applyTarget(s,art,target){
 const arena=s.arena,rows=target.kind==='platform'?s.layout.platforms:s.layout.stairs;
 const row=rows.find(r=>r.id===target.id),image=s.layout.art.find(r=>r.id===target.id);
 if(!row||!image)return false;
 if(target.kind==='platform'){
  const object=arena.bindings.get(target.id),rect=arena.rectBindings.get(target.id);
  if(!object?.body||!rect||!arena.platformRects.includes(rect))return false;
  Object.assign(row,target.repaired);Object.assign(image,target.repaired);
  rect.splice(0,4,row.x,row.y,row.w,row.h);
  object.setSize(row.w,row.h);object.geom?.setSize?.(row.w,row.h);object.updateData?.();
  object.setPosition(row.x+row.w/2,row.y+row.h/2);object.body.setSize(row.w,row.h);object.body.updateFromGameObject();
  object.cullBounds?.setTo(row.x,row.y,row.w,row.h);
 }else{
  Object.assign(row,target.repaired);Object.assign(image,target.repaired);
 }
 arena.sync();
 const check=refreshRepairTerrain(s,art,target,image);
 s.dockRuntime.renderChecks.push(check);
 return true;
}
function installDockWalkReview(s,panel,onKey,repair){
 const output=document.createElement('output');output.setAttribute('aria-label','码头走法核对');output.style.cssText='display:block;white-space:pre-line';panel.append(output);
 const route=(name,x,y,extra={})=>({name,x,y,...extra});
 const routes={
  engine:[route('穿过H1下入口',17200,6432),route('到机舱固定梯底',18040,6432),route('沿固定梯上行',17340,5888),route('跨机舱中层落脚台',17120,5888),route('穿过H2上入口',16880,5888),route('从中层断口落回下层',16540,6432),route('沿下层返回正常起点',14500,6432)],
  repair:[route('走到T控制点',14600,6432,{pressE:true}),route('等待A/B加固完成',14600,6432,{waitRepair:true,timeout:REPAIR_TUNING.dockMs*26+45000}),route('回到正常起点',14500,6432)],
  stairs:[route('到C1下梯底',15220,6432),route('C1下梯上行',14500,5888,{stairs:'C1 lower broken stair'}),route('通过中层转接',14300,5888),route('C1上梯上行',13580,5408,{stairs:'C1 upper broken stair'}),route('C1上梯下行',14300,5888,{stairs:'C1 upper broken stair'}),route('通过中层转接返回',14500,5888),route('C1下梯下行返回下层',15220,6432,{stairs:'C1 lower broken stair'}),route('沿下层回到起点',14500,6432)],
  c3:[route('到C1下梯底',15220,6432),route('C1下梯上行',14500,5888,{stairs:'C1 lower broken stair'}),route('跨中层到C3梯底',15420,5888,{platform:'Cold middle fragment'}),route('C3上梯上行',16120,5408,{stairs:'C3 upper broken stair'}),route('跨甲板残段',16930,5408,{platform:'Cold roof fragment'}),route('沿甲板返回C3',16120,5408,{platform:'Cold roof fragment'}),route('C3下行到中层',15420,5888,{stairs:'C3 upper broken stair'}),route('跨中层返回C1',14500,5888,{platform:'Cold middle fragment'}),route('C1下梯返回下层',15220,6432,{stairs:'C1 lower broken stair'}),route('沿下层回到起点',14500,6432)]
 };
 let active=null;
 const hold=dir=>{for(const [name,n] of [['A',-1],['D',1]]){s['key'+name].isDown=dir===n;s['key'+name].isUp=dir!==n;}};
 function finish(pass,reason){
  const a=active;if(!a)return;hold(0);active=null;
  const result={pass,reason,route:a.title,source:'normal dock spawn; real A/D and Space jump buffer; no teleport, velocity override, Dash or Blink',repair:repair.state,checkpoints:a.checkpoints,samples:a.samples};
  output.dataset.route=JSON.stringify(result);s.dockRuntime.walkResult=result;
  output.textContent=pass?a.title+'核对完成。':a.title+'核对未完成：'+reason+'；保留实际位置。';
 }
 function start(kind,title){
  if(active)finish(false,'已停止');
  const b=s.player.body;
  if(!s.inspection||s.overviewOpen||s.exporting||Math.abs(b.center.x-14500)>30||Math.abs(b.bottom-6432)>8){output.textContent='请从码头正常起点开始（14500,6432）；本项不会定位玩家。';return;}
  s.walkReview?.stop();s.clearHeldKeys();
  active={title,route:routes[kind],index:0,elapsed:0,stepMs:0,lastClock:s.encounter.clock,jumps:new Set(),checkpoints:[],samples:[]};
  s.dockRuntime.walkResult=null;output.textContent=title+'核对开始，按停止可中止。';
 }
 for(const [title,kind] of [['核对：机舱两口往返','engine'],['核对：T启动与A/B加固','repair'],['核对：C1断梯往返','stairs'],['核对：C3与残台往返','c3']]){
  const b=document.createElement('button');b.textContent=title;b.onclick=()=>start(kind,title.replace('核对：',''));panel.append(b);
 }
 const stop=document.createElement('button');stop.textContent='停止码头核对';stop.onclick=()=>finish(false,'用户停止');panel.append(stop);
 function tick(){
  const a=active;if(!a)return;
  const clock=s.encounter.clock,dt=Math.max(0,Math.min(50,clock-a.lastClock));a.lastClock=clock;
  if(s.exporting||s.overviewOpen){hold(0);return;}
  if(!s.inspection||s.encounter.result||s.walkReview?.active){finish(false,'已退出码头核对');return;}
  const b=s.player.body,step=a.route[a.index],grounded=b.blocked.down||b.touching.down;
  a.elapsed+=dt;a.stepMs+=dt;
  const dx=step.x-b.center.x,dir=Math.abs(dx)>7?Math.sign(dx):0;
  if(a.hop){
   if(!grounded)a.hop.airborne=true;
   if(a.hop.airborne&&grounded)a.hop=null;
  }
  if((step.stairs||step.platform)&&grounded&&dir&&!a.hop){
   const spans=(step.stairs?s.layout.stairs.filter(r=>r.name.startsWith(step.stairs+' ')):s.layout.platforms.filter(r=>r.name.startsWith(step.platform+' ')).map(r=>({x1:r.x,x2:r.x+r.w,y1:r.y,y2:r.y}))).sort((x,y)=>Math.min(x.x1,x.x2)-Math.min(y.x1,y.x2));
   for(let i=0;i<spans.length-1;i++){
    const left=Math.max(spans[i].x1,spans[i].x2),right=Math.min(spans[i+1].x1,spans[i+1].x2);
    const surface=(p,x)=>p.y1+(p.y2-p.y1)*(x-p.x1)/(p.x2-p.x1);
    const rise=dir>0?surface(spans[i],left)-surface(spans[i+1],right):surface(spans[i+1],right)-surface(spans[i],left);
    if(right-left<=b.width+12&&rise<=18&&(step.platform||step.y>b.bottom+10))continue;
    const edge=dir>0?left:right,remaining=(edge-b.center.x)*dir,id=a.index+':'+i;
    if((step.x-edge)*dir<1)continue;
    if(remaining>=-6&&remaining<=36&&!a.jumps.has(id)){
     a.jumps.add(id);a.hop={x:dir>0?right+36:left-36,airborne:false};s.playerController.inputBuffer.push('jump',{},140);
    }
   }
  }
  const moveTo=a.hop?.x??step.x,move=moveTo-b.center.x;
  hold(step.waitRepair?0:Math.abs(move)>7?Math.sign(move):0);
  const arrived=Math.abs(dx)<14&&Math.abs(b.bottom-step.y)<10&&grounded;
  if(arrived&&step.pressE&&!a.pressed){
   s.input.keyboard.emit('keydown-E',{key:'e',code:'KeyE',repeat:false});a.pressed=true;
  }
  const done=arrived&&(!step.waitRepair||repair.state==='complete')&&(!step.pressE||repair.state!=='idle');
  a.samples.push({t:a.elapsed,step:a.index,x:b.center.x,feet:b.bottom,grounded,contact:s.rampContact,keys:{A:s.keyA.isDown,D:s.keyD.isDown},repair:repair.state});
  output.textContent=a.title+' '+(a.index+1)+'/'+a.route.length+' · '+step.name+' · '+Math.round(b.center.x)+','+Math.round(b.bottom);
  output.dataset.route=JSON.stringify({active:true,title:a.title,step:a.index,x:b.center.x,feet:b.bottom,repair:repair.state});
  if(done){
   a.checkpoints.push({name:step.name,t:a.elapsed,actual:[b.center.x,b.bottom]});a.index++;a.stepMs=0;a.pressed=false;
   if(a.index===a.route.length)finish(true);
  }else if(a.stepMs>(step.timeout||20000)||a.elapsed>180000)finish(false,step.name+'停滞');
 }
 s.events.on('preupdate',tick);
 s.events.once('shutdown',()=>{s.events.off('preupdate',tick);if(active)hold(0);});
}

function installDockRuntime(art,s,data){
 const spec=data.ship?.dockGreybox,f=s.facilities;
 if(!spec?.approved||!f||s.dockRuntime)return;
 const repair=spec.repair,targets=[...(repair.targets||[])].sort((a,b)=>a.phase===b.phase?0:a.phase==='A'?-1:1);
 const ownNodes=f.interactables.filter(n=>n.kind==='start'||n.kind==='safety');
 if(ownNodes.length!==2){s.encounter.log('dock-runtime-unavailable',{reason:'engine nodes missing'});return;}
 const controls=spec.engineControls;
 for(const n of ownNodes){
  const desired=controls[n.kind],dx=desired-(n.x+45),dy=controls.feet-(n.y+100);
  n.x+=dx;n.y+=dy;
  for(const object of [n.up,n.down,n.lamp,n.label])if(object)object.setPosition(object.x+dx,object.y+dy);
 }
 f.interactables=f.interactables.filter(n=>!ownNodes.includes(n));
 const insurancePreview=[...s.panel.querySelectorAll('button')].find(b=>b.textContent==='巡览：保险按钮');
 if(insurancePreview)insurancePreview.onclick=()=>{if(!s.inspection||s.exporting)return;s.walkReview?.stop();s.clearHeldKeys();if(s.overviewOpen)s.toggleOverview();s.place(s.player,controls.safety,controls.feet);s.currentArea='保险按钮（仅定位）';};
 const terminal=f.node('dockRepair','T · 修复小队',spec.terminal.x,spec.terminal.y,'engineStartUp',.2);
 terminal.down=f.renderer.sprite('engineStartDown',spec.terminal.x-45,spec.terminal.y-90,.2,15).setVisible(false);
 f.interactables=f.interactables.filter(n=>n!==terminal);
 const runtime={active:false,index:0,elapsed:0,lastClock:s.encounter.clock,completed:[],bridgeState:'待桥梁恢复接口',waiting:null,renderChecks:[]};
 s.dockRuntime=runtime;
 repair.state='idle';repair.completed=runtime.completed;repair.bridgeState=runtime.bridgeState;
 const supplied=typeof dockRepairList.default==='function'?dockRepairList.default(data):dockRepairList.default;
 const entries=[...(supplied||[])].filter(r=>r.native===false&&Array.isArray(r.rect)&&r.rect.length===4&&r.rect.every(Number.isFinite)&&r.rect[2]>0&&r.rect[3]>0).sort((a,b)=>(a.order||0)-(b.order||0));
 const targetById=new Map(targets.map(t=>[String(t.id),t]));
 const pending=entry=>{
  const t=targetById.get(String(entry.id));if(!t||!validTarget(t))return null;
  const row=(t.kind==='platform'?s.layout.platforms:s.layout.stairs).find(r=>r.id===t.id);
  if(row&&Object.entries(t.repaired).every(([key,value])=>Math.abs(row[key]-value)<EPS))return null;
  return {id:entry.id,region:'dock',bounds:[...entry.rect],order:entry.order,phase:t.phase,target:t,
   necessary:true,nativeGap:false,temporary:!!dockRepairList.temporary,durationMs:Number.isFinite(entry.seconds)&&entry.seconds>0?entry.seconds*1000:REPAIR_TUNING.dockMs};
 };
 const provider={jobs:()=>entries.map(pending).filter(Boolean),
  occupied:job=>[s.player,s.boss].some(actor=>actor?.active&&actor.body?.enable!==false&&actor.body&&addedAreas(job.target).some(p=>overlapsPolygon(actor.body,p))),
  apply:job=>{if(!applyTarget(s,art,job.target))return false;if(!runtime.completed.includes(job.id))runtime.completed.push(job.id);return true;}};
 s.dockRepairProvider=provider;s.repairSquad.registerProvider('dock',provider);
 runtime.temporary=!!dockRepairList.temporary;
 const objects=[terminal.up,terminal.down,terminal.lamp,terminal.label];
 const label=(x,y,text)=>{const o=f.label(x,y,text,24);objects.push(o);return o;};
 label(13910,5260,'C1 · 船舱出入口');
 label(15880,5260,'C3 · 楼梯出入口');
 label(16710,6195,'H1 · 下入口');
 label(16710,5650,'H2 · 上入口');
 label(spec.room.x+260,spec.room.y+80,'封闭机舱 · 热区');
 const legacy=new Set(['port-part-enginePipes','port-part-engineBody','port-part-engineFoundation','port-part-engineStator','port-part-engineGauge']);
 for(const o of s.children.list)if(legacy.has(o.texture?.key))o.setVisible(false);
 f.ring.setVisible(false);
 const panel=document.createElement('div');panel.dataset.dockReview='';panel.style.cssText='border-top:1px solid #395763;margin-top:7px;padding-top:7px';
 const output=document.createElement('output');output.setAttribute('aria-label','码头状态');output.style.cssText='display:block;white-space:pre-line';
 panel.append(output);
 for(const [name,center,file] of [['冷舱',[15120,5910],'cold'],['机舱',[18320,5910],'engine']]){
  const button=document.createElement('button');button.textContent='导出'+name+'实机（一屏）';
  button.onclick=()=>{const w=s.game.canvas.width,h=s.game.canvas.height;captureFullPort(s,{bounds:[center[0]-w/COMBAT_ZOOM/2,center[1]-h/COMBAT_ZOOM/2,w/COMBAT_ZOOM,h/COMBAT_ZOOM],zoom:COMBAT_ZOOM,filename:'MorningstarPort-dock-'+file+'-live-'+w+'x'+h+'.png'}).catch(error=>{s.encounter.say('实机导出未完成，请重试。');console.error(error);});};
  panel.append(button);
 }
 const details=document.createElement('details'),summary=document.createElement('summary'),route=document.createElement('div');
 summary.textContent='查看键盘走法';route.style.cssText='max-width:760px;white-space:pre-line';
 route.textContent='初始：下层 → C1下梯 → 中层转接 → C1上梯 → 西甲板，再原路返回。\nC3路线：中层残段 → C3上行 → 甲板残段 → 机舱屋顶 → 东登船坡，再返回。\n机舱：H1进舱 → 内部固定梯 → H2出舱；双向都走。\nA/D沿踏步走，空格跨断缝。修复前后重复相同路线，起步后不使用巡览定位。';
 details.append(summary,route);panel.append(details);s.panel?.append(panel);
 const message=(state,text)=>{if(runtime.messageState!==state){runtime.messageState=state;s.encounter.say(text);}};
 const available=()=>s.ready&&!s.exporting&&!s.overviewOpen&&!s.encounter.result&&!s.controlsLocked;
 function onKey(event){
  if(event.repeat||!available()||s.encounter.clock<(s.encounter.guardBreakUntil||0))return;
  const body=s.player.body,zone=spec.terminal.activation;
  if(inside(body,zone)&&Math.abs(body.bottom-spec.terminal.y)<18&&(body.blocked.down||body.touching.down)){
   if(s.repairSquad.activated){s.encounter.say('修复小队已激活，持续施工或待命。');return;}
   if(s.encounter.energy.routeInteractionsLocked){s.encounter.say('狂暴中无法启动修复小队。');return;}
   s.repairSquad.activate('dock-terminal');runtime.active=true;
   s.encounter.say('修复小队已激活：船舱优先，完工后持续修复被切桥段。');
   return;
  }
  const n=ownNodes.filter(o=>s.encounter.nearby(o,190)).sort((a,b)=>Math.abs(a.x-s.player.x)-Math.abs(b.x-s.player.x))[0];
  if(!n)return;
  if(!pointInPolygon(body.center.x,body.center.y,CABIN)||Math.abs(body.bottom-controls.feet)>18||!(body.blocked.down||body.touching.down))return;
  if(f.heat.phase!=='idle'){s.encounter.say('主机正在运行或冷却，请等待。');return;}
  if(n.kind==='safety'&&!f.heat.startPressed){s.encounter.say('请先按启动按钮，再按保险按钮。');return;}
  if(f.heat.press(n.kind)){
   s.encounter.log('dock-engine-button',{kind:n.kind,phase:f.heat.phase});
   s.encounter.say(f.heat.phase==='heating'?'双按钮已闭合：仅机舱开始升温。':'主机启动已按下，请前往保险按钮。');
  }
 }
 s.input.keyboard.on('keydown-E',onKey);
 installDockWalkReview(s,panel,onKey,repair);
 function update(){
  runtime.lastClock=s.encounter.clock;
  if(s.exporting||s.overviewOpen||!s.ready)return;
  for(const n of ownNodes){const on=!!f.heat[n.kind+'Pressed'];n.up.setVisible(!on);n.down?.setVisible(on);n.lamp.setTint(on?0x83ffbf:0x8b919c);n.label.setText((n.kind==='start'?'I1 · 启动':'I2 · 保险')+' · '+(on?'已按下':'E'));}
  terminal.up.setVisible(!runtime.active&&repair.state!=='complete');terminal.down.setVisible(runtime.active||repair.state==='complete');terminal.lamp.setTint(runtime.active||repair.state==='complete'?0x83ffbf:0x8b919c);
  const crew=s.repairSquad.snapshot(),job=crew.current?.job,remaining=provider.jobs().length;
  runtime.active=crew.activated;runtime.elapsed=crew.current?.elapsedMs||0;runtime.waiting=crew.state==='waiting'?job?.id:null;
  runtime.bridgeState=crew.current?.region==='bridge'?'施工中':crew.queued.bridge.length?'待修 '+crew.queued.bridge.length+' 段':crew.activated?'持续待命':'未激活';
  repair.bridgeState=runtime.bridgeState;
  repair.state=!crew.activated?'idle':remaining===0?'complete':crew.state==='paused'?'paused':crew.state==='waiting'?'waiting':job?.region==='dock'?job.phase:'A';
  if(crew.activated&&job?.region==='dock')message(repair.state,'修复小队正在加固'+(job.phase==='A'?'中层与下梯。':'甲板与上梯。'));
  const state={idle:'未启动',A:'加固中层与下梯',B:'加固甲板与上梯',waiting:'等待净空',paused:'狂暴暂停',complete:'船舱完成 · 持续待命',unavailable:'暂未就绪'}[repair.state]||'未启动';
  terminal.label.setText('T · 修复小队 · '+state);
  output.textContent=(runtime.temporary?'临时修复清单 · ':'')+'码头修复：'+state+'（'+runtime.completed.length+'/'+entries.length+'）\n主机：'+Math.round(f.heat.temperature*100)+'% · 桥梁：'+runtime.bridgeState;
  output.dataset.dock=JSON.stringify({repair:repair.state,temporary:runtime.temporary,completed:[...runtime.completed],pending:job?.region==='dock'?job.id:provider.jobs()[0]?.id??null,waiting:runtime.waiting,engine:{start:f.heat.startPressed,safety:f.heat.safetyPressed,temperature:f.heat.temperature},bridge:runtime.bridgeState,renderChecks:runtime.renderChecks});
 }
 s.events.on('postupdate',update);
 s.events.once('shutdown',()=>{
  s.input.keyboard.off('keydown-E',onKey);s.events.off('postupdate',update);panel.remove();objects.forEach(o=>o.active&&o.destroy());delete s.dockRuntime;delete s.dockRepairProvider;
 });
 update();
}

// Hull/wheelhouse and engine atlases belong to the central dock cutaway.
export default {
 id:'dock',parts:{
 bow:{"atlas":"hull","rect":[12,119,620,524]},
 stern:{"atlas":"hull","rect":[662,130,415,515]},
 wheelhouse:{"atlas":"hull","rect":[1100,18,417,590]},
 keel:{"atlas":"hull","rect":[38,778,944,159]},
 keelSupport:{"atlas":"hull","rect":[1053,668,351,338]},
 ...WALL_PARTS,...RAMP_PARTS,
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.elevator,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":9,"type":"image","key":"production-engine","url":"assets/images/rework/production-study-v1/engine-atlas-v1.png"},
  {"order":10,"type":"image","key":"production-engine-buttons","url":"assets/images/rework/production-study-v1/engine-buttons-v1.png"},
  {"order":11,"type":"image","key":"production-hull","url":"assets/images/rework/full-port/hull-kit-v1.png"}],
 initialize(art,s,data){
  if(!data.ship?.dockGreybox?.approved)return;
  const ready=()=>{if(!s.ready||!s.facilities)return;s.events.off('postupdate',ready);installDockRuntime(art,s,data);};
  s.events.on('postupdate',ready);s.events.once('shutdown',()=>s.events.off('postupdate',ready));
 },
};
