import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';
import captureFullPort from '../FullPortCapture.js';
import {COMBAT_ZOOM} from '../../CombatView.js';
import {CABIN,pointInPolygon,DOCK_REPAIR_SUPPORTS} from './dock.js';
import {DOCK_REPAIR_SEGMENTS} from './dock.repair.js';
import {refreshRepairTerrain} from '../FullPortRepairTerrain.js';
import {resolveDockRepairList} from './dock.repair.compat.js';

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
// Keep existing scene sprites and textures alive while repainting a local fragment.
function refreshDockTargetArt(s,art,target,image,layers=['front']){
 const a=art.bounds({...image,...target.initial}),b=art.bounds({...image,...target.repaired});
 const dirty={x:Math.floor(Math.min(a.x,b.x)),y:Math.floor(Math.min(a.y,b.y))};
 dirty.w=Math.ceil(Math.max(a.x+a.w,b.x+b.w))-dirty.x;
 dirty.h=Math.ceil(Math.max(a.y+a.h,b.y+b.h))-dirty.y;
 const intersects=(p,q)=>p.x+p.w>q.x&&p.x<q.x+q.w&&p.y+p.h>q.y&&p.y<q.y+q.h;
 const before=[...art.chunks].map(([key,entry])=>({key,entry,sprite:entry.sprite,texture:s.textures.get(entry.key)}));
 const overviewKey=art.overviewTexture;
 const overviewBefore=s.textures.exists(overviewKey)?s.textures.get(overviewKey):null;
 const consumers=[s.miniMap,...(s.overview?.list||[]).filter(o=>o.type==='Image'&&o.texture?.key===overviewKey)].filter(Boolean);
 let frontChunks=0,backChunks=0;
 const selectedLayers=new Set(layers.filter(layer=>layer==='back'||layer==='front'));
 // Repaint only selected, intersecting CanvasTextures; retain their consumers.
 for(const {key,entry,texture} of before){
  const layer=key.endsWith('-back')?'back':key.endsWith('-front')?'front':null;
  if(!selectedLayers.has(layer))continue;
  const view={x:entry.sprite.x,y:entry.sprite.y,w:art.chunkSize,h:art.chunkSize};
  if(!intersects(dirty,view))continue;
  const c=texture.context;
  c.save();
  try{
   c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
   c.clearRect(0,0,art.chunkSize,art.chunkSize);
   c.translate(-view.x,-view.y);art.render(c,view,layer);
  }finally{c.restore();}
  texture.refresh();if(layer==='front')frontChunks++;else backChunks++;
 }
 let overviewUpdated=false;
 if(overviewBefore?.context){
  const t=overviewBefore,c=t.context,canvas=t.getSourceImage(),k=canvas.width/s.layout.width;
  const px=Math.floor(dirty.x*k)-1,py=Math.floor(dirty.y*k)-1;
  const pw=Math.ceil((dirty.x+dirty.w)*k)+1-px,ph=Math.ceil((dirty.y+dirty.h)*k)+1-py;
  // Cover every world object which can contribute inside the rounded pixel mask.
  const view={x:px/k,y:py/k,w:pw/k,h:ph/k};
  const oldOverviewRendering=art.overviewRendering;
  c.save();
  try{
   c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
   c.beginPath();c.rect(px,py,pw,ph);c.clip();c.clearRect(px,py,pw,ph);
   c.fillStyle='#092a40';c.fillRect(px,py,pw,ph);c.scale(k,k);
   art.overviewRendering=true;art.render(c,view,'back');
   // Preserve makeOverview(true)'s established draw order and material bindings.
   for(const box of art.d.crates){
    if(!intersects(box,view))continue;
    if(box.graybox){c.fillStyle='#a28d67';c.fillRect(box.x,box.y,box.w,box.h);}
    else art.part(c,['boxBlue','boxRed','boxYellow'][box.color%3],box.x,box.y,box.h/275);
   }
   for(const object of s.children.list){
    const key=object.texture?.key;
    if(!object.active||!object.visible||!key||!(key.startsWith('port-part-')||key.startsWith('full-turret-')||key.startsWith('cargo-c3-')))continue;
    c.save();
    try{
     c.translate(object.x,object.y);c.rotate(object.rotation);c.scale(object.scaleX,object.scaleY);
     c.globalAlpha=object.alpha;c.drawImage(object.texture.getSourceImage(),-object.displayOriginX,-object.displayOriginY);
    }finally{c.restore();}
   }
   art.render(c,view,'front');
  }finally{art.overviewRendering=oldOverviewRendering;c.restore();}
  t.refresh();overviewUpdated=true;
 }
 const check={target:target.id,frontChunks,backChunks,chunkCountBefore:before.length,chunkCountAfter:art.chunks.size,
  chunkEntriesStable:before.every(q=>art.chunks.get(q.key)===q.entry),
  chunkSpritesStable:before.every(q=>art.chunks.get(q.key)?.sprite===q.sprite&&q.sprite.active!==false),
  chunkTexturesStable:before.every(q=>s.textures.exists(q.key)&&s.textures.get(q.key)===q.texture),
  overviewTextureStable:!!overviewBefore&&s.textures.get(overviewKey)===overviewBefore,
  overviewConsumersStable:consumers.every(o=>o.texture===overviewBefore),overviewUpdated};
 if(s.dockRuntime)s.dockRuntime.lastRepairRender=check;
 return check;
}

// Completion is proved by the core's live one-way surface, not by an event alone.
function revealDockRepairSupports(s,art,data,runtime,change){
 if(runtime.shuttingDown||data.ship?.dockGreybox?.state==='intact'||change?.region!=='dock'||change.reason!=='repair')return false;
 const segment=DOCK_REPAIR_SEGMENTS.find(row=>row.id===change.segmentId);
 if(!segment)return false;
 const row=data.platforms.find(row=>row.region==='dock'&&row.dockRepairId===segment.id);
 if(!row||![row.x,row.y,row.w,row.h].every((value,index)=>value===segment.rect[index]))return false;
 const arena=s.arena,object=arena?.bindings?.get(row.id),rect=arena?.rectBindings?.get(row.id);
 if(object?.active===false||object?.body?.enable!==true||object.collisionKind!=='platform'||object.oneWayPlatform!==true||
  !Array.isArray(rect)||rect.length!==4||!arena.platformRects?.includes(rect)||!rect.every((value,index)=>value===segment.rect[index]))return false;
 const added=[];
 DOCK_REPAIR_SUPPORTS.forEach((template,index)=>{
  if(template.dockSupportId!==segment.id)return;
  const id=-38101-index;
  if(data.art.some(image=>image.id===id||Object.entries(template).every(([key,value])=>image[key]===value)))return;
  const image={id,...template};data.art.push(image);runtime.repairSupportRows.add(image);added.push(image);
 });
 if(!added.length)return false;
 const renderChecks=added.map(image=>refreshDockTargetArt(s,art,{id:image.id,initial:image,repaired:image},image,['back','front']));
 runtime.lastRepairSupportRender={segmentId:segment.id,supportIds:added.map(image=>image.id),renderChecks};
 return true;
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
 const {entries,temporary}=resolveDockRepairList(data);
 const targetById=new Map(targets.map(t=>[String(t.id),t]));
 const pending=entry=>{
  const t=targetById.get(String(entry.id));if(!t||!validTarget(t))return null;
  const row=(t.kind==='platform'?s.layout.platforms:s.layout.stairs).find(r=>r.id===t.id);
  if(row&&Object.entries(t.repaired).every(([key,value])=>Math.abs(row[key]-value)<EPS))return null;
  return {id:entry.id,region:'dock',bounds:[...entry.rect],order:entry.order,phase:t.phase,target:t,
   necessary:true,nativeGap:false,temporary,durationMs:Number.isFinite(entry.seconds)&&entry.seconds>0?entry.seconds*1000:REPAIR_TUNING.dockMs};
 };
 const provider={jobs:()=>entries.map(pending).filter(Boolean),
  occupied:job=>[s.player,s.boss].some(actor=>actor?.active&&actor.body?.enable!==false&&actor.body&&addedAreas(job.target).some(p=>overlapsPolygon(actor.body,p))),
  apply:job=>{if(!applyTarget(s,art,job.target))return false;if(!runtime.completed.includes(job.id))runtime.completed.push(job.id);return true;}};
 s.dockRepairProvider=provider;s.repairSquad.registerProvider('dock',provider);
 runtime.temporary=temporary;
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


// Review annotation only. No body, collision surface, art material or camera changes.
function createDockClearanceAudit(s,state){
 const graphics=s.add.graphics().setDepth(31),labels=[];
 const bounds={x:15740,y:5772,w:1500,h:500},floor=6272,rampTop=5901.333333333333,rampThickness=40;
 const data={purpose:'greybox review auxiliary, not an environment asset',rect:[bounds.x,bounds.y,bounds.w,bounds.h],
  repairedLongBoard:state==='repaired'?{rect:[15740,5880,640,48],visibleClearance:344}:null,
  lowerStair:{intrusionX:[16380,16634],visibleThickness:rampThickness,minimumVisibleClearance:Number((floor-rampTop-rampThickness).toFixed(2)),
   minimumAnalyticSupportClearance:Number((floor-rampTop).toFixed(2)),support:'analytic ramp line'},
  D2:{x:17240,doorY:[5792,6272],height:480,boundaryOnly:true,countsAsInteriorIntrusion:false}};
 const text=(x,y,value,color='#d0e9ef')=>{const t=s.add.text(x,y,value,{fontFamily:'Microsoft YaHei,sans-serif',fontSize:12/COMBAT_ZOOM,color}).setDepth(32);labels.push(t);return t;};
 text(15740,5570,`灰盒审查辅助 · 目标净高500
X15740–17240 / Y5772–6272`);
 text(16380,5650,'原梯40厚：可见包络侵入X16380–16634','#ffa079');
 text(16445,6050,`可见包络最低 ${data.lowerStair.minimumVisibleClearance}
解析承载线最低 ${data.lowerStair.minimumAnalyticSupportClearance}`,'#ffa079');
 if(state==='repaired')text(15750,5970,`修复长板48厚
板下可见净高344`,'#ffa079');
 text(17410,5900,`D2边界门洞480
右边界，不计框内侵入`);
 let lastZoom=null;
 const objects=[graphics,...labels];
 function refresh(){
  const zoom=s.cameras.main.zoom||COMBAT_ZOOM;if(lastZoom===zoom)return;lastZoom=zoom;
  graphics.clear().lineStyle(1/zoom,0x9dd5e2,.9).strokeRect(bounds.x,bounds.y,bounds.w,bounds.h);
  graphics.lineStyle(1/zoom,0xff793e,.95).fillStyle(0xff793e,.16);
  if(state==='repaired'){graphics.fillRect(15740,5880,640,48);graphics.strokeRect(15740,5880,640,48);}
  // Clip the actual 40-thick drawn envelope to the review rectangle's top, not to a physics rectangle.
  graphics.beginPath().moveTo(16380,rampTop).lineTo(16574,5772).lineTo(16634,5772).lineTo(16380,rampTop+rampThickness).closePath().fillPath().strokePath();
  const dimension=(x,y0,y1,color)=>{graphics.lineStyle(1/zoom,color,.9).lineBetween(x,y0,x,y1).lineBetween(x-12,y0,x+12,y0).lineBetween(x-12,y1,x+12,y1);};
  dimension(16415,rampTop+rampThickness,floor,0xff793e);
  graphics.lineBetween(16380,rampTop+rampThickness,16415,rampTop+rampThickness);
  dimension(17355,5792,6272,0x9dd5e2);
  for(const label of labels)label.setFontSize(12/zoom);
 }
 function setVisible(visible){for(const object of objects)object.setVisible(visible);}
 refresh();return {objects,data,refresh,setVisible};
}

// The default greybox keeps normal scene controls and delegates construction to the core.
function installDockProduction(art,s,data){
 const spec=data.ship?.dockGreybox,f=s.facilities;
 if(spec?.version!==3||!f||s.dockProduction)return;
 const controls=spec.engineControls,ownNodes=f.interactables.filter(n=>n.kind==='start'||n.kind==='safety');
 const engineReady=ownNodes.some(n=>n.kind==='start')&&ownNodes.some(n=>n.kind==='safety');
 if(!engineReady)s.encounter.log('dock-runtime-unavailable',{reason:'engine nodes missing',available:ownNodes.map(n=>n.kind)});
 const nodeSnapshots=ownNodes.map(node=>({node,x:node.x,y:node.y,id:node.id,name:node.name,
  objects:[node.up,node.down,node.lamp,node.label].filter(Boolean).map(object=>({object,x:object.x,y:object.y,text:object.text,visible:object.visible}))}));
 for(const node of ownNodes){
  const dx=controls[node.kind]-(node.x+45),dy=controls.feet-(node.y+100);
  node.x+=dx;node.y+=dy;node.id=node.name=node.kind==='start'?'I1 · 启动':'I2 · 保险';
  for(const object of [node.up,node.down,node.lamp,node.label])if(object)object.setPosition(object.x+dx,object.y+dy);
 }
 const terminal=f.node('dockRepair','T · 修复小队（等待核心）',spec.terminal.x,spec.terminal.y,'engineStartUp',.2);
 terminal.down=f.renderer.sprite('engineStartDown',spec.terminal.x-45,spec.terminal.y-90,.2,15).setVisible(false);
 const objects=[terminal.up,terminal.down,terminal.lamp,terminal.label],hidden=new Map();
 const hide=object=>{if(object&&!hidden.has(object)){hidden.set(object,object.visible);object.setVisible(false);}};
 const oldEngineTextures=new Set(['port-part-enginePipes','port-part-engineBody','port-part-engineFoundation','port-part-engineStator','port-part-engineRing','port-part-engineGauge']);
 for(const object of s.children.list)if(oldEngineTextures.has(object.texture?.key))hide(object);
 hide(f.ring);hide(f.engineLabel);
 const runtime={version:3,state:spec.state,repair:'waiting-core',repairMechanismImplemented:false,
  engineControls:{...controls},routeEntry:[...spec.routeEntry],initialEntryAdapted:false,repairSupportRows:new Set()};
 s.dockProduction=runtime;
 const repairSupportChange=change=>revealDockRepairSupports(s,art,data,runtime,change);
 s.events.on('terrain-changed',repairSupportChange);
 const marker=(id,x,y,text)=>{const object=f.label(x,y,text,24).setDepth(7);objects.push(object);return {id,x,y,text};};
 runtime.markers=[];
 const outerWalls=data.solids.filter(row=>row.name==='Ship outer wall upper').sort((a,b)=>a.x-b.x);
 outerWalls.forEach((row,index)=>{
  const id=index===0?'C1':'C2',bottom=row.y+row.h;
  runtime.markers.push(marker(id,row.x+(index===0?100:-250),bottom+180,id+' · 船侧入口 '+(spec.terminal.y-bottom)));
 });
 for(const row of data.solids){
  const match=/^(D[1-4]) lintel (\d+)$/.exec(row.name);
  if(match)runtime.markers.push(marker(match[1],row.x+row.w+20,row.y+row.h+210,match[1]+' · 门洞 480'));
 }
 const upperSeal=data.solids.find(row=>row.name==='Engine left upper seal'),middleSeal=data.solids.find(row=>row.name==='Engine left middle seal'),bottomSeal=data.solids.find(row=>row.name==='Engine left bottom seal');
 for(const [id,above,below] of [['H2',upperSeal,middleSeal],['H1',middleSeal,bottomSeal]])if(above&&below){
  const top=above.y+above.h;
  runtime.markers.push(marker(id,above.x-230,(top+below.y)/2-20,id+' · 人员口 '+(below.y-top)));
 }
 runtime.markers.push(marker('engine-room',spec.room.x+260,spec.room.y+80,'封闭主机舱 · 分区制热等待核心'));
 const captureViews=[
  {id:'explosion',label:'导出码头爆炸灰盒（一屏）',center:[16020,5196]},
  {id:'bow',label:'导出船头/码头（一屏）',center:[13460,6272]},
  {id:'stern',label:'导出船尾/码头（一屏）',center:[20670,6272]},
  {id:'cargo-interface',label:'导出Cargo/码头地下接口（一屏）',center:[11264,6272]},
  {id:'stern-lower-hull',label:'导出船尾下壳（一屏）',center:[20800,7067]}
 ];
 const captureButtons=captureViews.map(view=>{
  const captureButton=document.createElement('button');captureButton.dataset.dockCapture=view.id==='explosion'?'':view.id;
  captureButton.dataset.dockCaptureView=view.id;captureButton.textContent=view.label;
  s.panel.append(captureButton);
  captureButton.onclick=async()=>{
   if(s.exporting||runtime.capturing||runtime.shuttingDown)return;
   runtime.capturing=true;captureButton.disabled=true;
   const width=1920,height=1080,center=[...view.center],bounds=[center[0]-width/COMBAT_ZOOM/2,center[1]-height/COMBAT_ZOOM/2,width/COMBAT_ZOOM,height/COMBAT_ZOOM];
   const filename='MorningstarPort-dock-explosion-'+spec.state+(view.id==='explosion'?'':'-'+view.id)+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';
   try{
    await captureFullPort(s,{bounds,zoom:COMBAT_ZOOM,filename});
    if(runtime.shuttingDown)return;
    const link=[...s.panel.querySelectorAll('a[data-capture-file]')].find(a=>a.dataset.captureFile===filename);
    if(!link)throw new Error('未找到实机PNG下载链接');
    link.dataset.dockCaptureView=view.id;
    runtime.lastCapture={filename,view:view.id,center,bounds,zoom:COMBAT_ZOOM,source:'Phaser renderer.snapshotArea'};
    try{
     const blob=await(await fetch(link.dataset.localArtifact||link.href)).blob();
     if(runtime.shuttingDown)return;
     const response=await fetch('/__dock_artifact/'+encodeURIComponent(filename),{method:'POST',headers:{'Content-Type':blob.type},body:blob});
     if(!response.ok)throw new Error('HTTP '+response.status);
     const saved=await response.json();if(typeof saved.saved!=='string'||!saved.saved)throw new Error('本地保存未返回路径');
     link.dataset.localPath=saved.saved;runtime.lastCapture.localPath=saved.saved;
    }catch(error){link.dataset.localSaveError=error.message;runtime.lastCapture.localSaveError=error.message;}
   }catch(error){if(!runtime.shuttingDown)s.encounter.say('实机导出未完成，请重试。');console.error('Dock greybox capture:',error);}
   finally{runtime.capturing=false;if(!runtime.shuttingDown)captureButton.disabled=false;}
  };
  return captureButton;
 });
 const originalInteract=f.interact;
 function interactDock(node,...args){
  if(node!==terminal&&!ownNodes.includes(node))return originalInteract.call(this,node,...args);
  if(!s.ready||s.exporting||s.overviewOpen||s.encounter.result||s.controlsLocked||s.encounter.clock<(s.encounter.guardBreakUntil||0))return;
  const body=s.player.body;
  if(!s.encounter.nearby(node,190))return;
  if(node===terminal){
   if(!inside(body,spec.terminal.activation)||Math.abs(body.bottom-spec.terminal.y)>18||!(body.blocked.down||body.touching.down))return;
   s.encounter.say('修复小队等待核心接入，当前踏面不会开始施工。');
   return;
  }
  if(!engineReady){s.encounter.say('主机按钮尚未就绪。');return;}
  if(!pointInPolygon(body.center.x,body.center.y,CABIN)||Math.abs(body.bottom-controls.feet)>18||!(body.blocked.down||body.touching.down))return;
  if(f.heat.phase!=='idle'){s.encounter.say('主机正在运行或冷却，请等待。');return;}
  if(node.kind==='safety'&&!f.heat.startPressed){s.encounter.say('请先按启动按钮，再按保险按钮。');return;}
  return originalInteract.call(this,node,...args);
 }
 f.interact=interactDock;
 const originalGoto=s.gotoRegion;
 function gotoDockRegion(id,...args){
  const result=originalGoto.call(this,id,...args);
  if(id==='dock'&&this.inspection){this.place(this.player,...spec.routeEntry);art.nextChunks=0;}
  return result;
 }
 s.gotoRegion=gotoDockRegion;
 // Scene creation already selected its requested area before the art ready callback.
 const area=typeof location!=='undefined'?new URLSearchParams(location.search).get('area'):null;
 if(area==='dock'&&s.inspection){s.gotoRegion('dock');runtime.initialEntryAdapted=true;}
 function update(){
  for(const node of ownNodes){
   const on=!!f.heat[node.kind+'Pressed'];node.up.setVisible(!on);node.down?.setVisible(on);node.lamp.setTint(on?0x83ffbf:0x8b919c);
   node.label.setText(node.id+' · '+(on?'已按下':'E'));
  }
  terminal.label.setText('T · 修复小队（等待核心）');
 }
 s.events.on('postupdate',update);update();
 s.events.once('shutdown',()=>{
  runtime.shuttingDown=true;for(const captureButton of captureButtons){captureButton.onclick=null;captureButton.remove();}
  s.events.off('terrain-changed',repairSupportChange);
  for(const image of runtime.repairSupportRows){const index=data.art.indexOf(image);if(index>=0)data.art.splice(index,1);}
  runtime.repairSupportRows.clear();
  s.events.off('postupdate',update);
  if(f.interact===interactDock)f.interact=originalInteract;
  if(s.gotoRegion===gotoDockRegion)s.gotoRegion=originalGoto;
  f.interactables=f.interactables.filter(node=>node!==terminal);
  for(const snapshot of nodeSnapshots){
   Object.assign(snapshot.node,{x:snapshot.x,y:snapshot.y,id:snapshot.id,name:snapshot.name});
   for(const {object,x,y,text,visible} of snapshot.objects)if(object.active){object.setPosition(x,y).setVisible(visible);if(text!==undefined)object.setText(text);}
  }
  for(const [object,visible] of hidden)if(object.active)object.setVisible(visible);
  for(const object of objects)if(object.active)object.destroy();
  if(s.dockProduction===runtime)delete s.dockProduction;
 });
}

// Opt-in route evidence only: static geometry states, live renderer and ordinary input.
function installDockExplosionReview(art,s,data){
 const spec=data.ship.dockGreybox,query=new URLSearchParams(location.search);
 const state=spec.state||query.get('dockState')||'damaged';
 const route=query.get('dockRoute')==='drop'?'drop':'up';
 const initialPoint={x:route==='drop'?16950:14500,feet:route==='drop'?4096:6272,
  source:'review-only initial route setup before recording',request:route==='drop'?'URL dockRoute=drop; complete deck right bank':'default G-layer ascent'};
 const canvas=s.game.canvas,oldPanel=s.panel,oldDisplay=oldPanel.style.display,oldTabIndex=canvas.getAttribute('tabindex');
 oldPanel.style.display='none';
 const panel=document.createElement('section');panel.dataset.dockExplosionReview='';
 panel.setAttribute('aria-label','码头爆炸灰盒核对');
 panel.style.cssText='position:fixed;left:12px;top:155px;width:305px;max-height:calc(100vh - 175px);overflow:auto;z-index:11000;padding:9px;background:#071923e8;color:#d2e6ec;border:1px solid #607783;border-radius:5px;font:12px/1.45 Microsoft YaHei,sans-serif;box-sizing:border-box';
 const heading=document.createElement('strong');heading.textContent='码头爆炸灰盒 · '+(state==='repaired'?'修复后':'修复前')+' · '+(route==='drop'?'甲板下行':'G层上行');
 const note=document.createElement('div');note.textContent='静态修复对照；修复机制未接入。S按现有规则下穿斜坡；水平踏板需走边缘。';
 const buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin:6px 0';
 const status=document.createElement('output');status.setAttribute('aria-label','码头实时坐标');status.style.cssText='display:block;white-space:pre-line';
 const links=document.createElement('div');links.dataset.dockExplosionDownloads='';
 panel.append(heading,note,buttons,status,links);document.body.append(panel);
 const runtime={state,route,initialPoint,recording:false,virtualDirection:0,virtualSHeld:false,sPulseUntil:0,recorder:null,stream:null,startedAt:0,startedClock:0,
  samples:[],events:[],lastSample:-Infinity,lastUi:-Infinity,lastInputFrame:-1,lastDashActive:false,lastBlinkInput:null,initialPositionings:0,shuttingDown:false,urls:[]};
 s.dockExplosionReview=runtime;art.dockExplosionReview=runtime;
 const rounded=v=>Number.isFinite(v)?Math.round(v*100)/100:null;
 const keyState=()=>Object.fromEntries(['A','D','W','S'].map(k=>[k,!!s['key'+k]?.isDown]));
 function sample(){
  const b=s.player.body,contact=s.rampContact;
  return {wallMs:rounded(performance.now()-runtime.startedAt),clock:rounded(s.encounter.clock),recording:runtime.recording,
   x:rounded(b.center.x),y:rounded(b.center.y),feet:rounded(b.bottom),vx:rounded(b.velocity.x),vy:rounded(b.velocity.y),
   ground:!!(b.blocked.down||b.touching.down),blockedDown:!!b.blocked.down,touchingDown:!!b.touching.down,
   rampContact:contact?JSON.parse(JSON.stringify(contact)):null,keys:keyState(),route,virtualDirection:runtime.virtualDirection,virtualSHeld:runtime.virtualSHeld,sPulseMs:rounded(Math.max(0,runtime.sPulseUntil-s.time.now)),
   dashActive:!!s.playerController.directionalDash?.isDashing,inspection:s.inspection,
   lastBlinkInput:runtime.lastBlinkInput,blinkLastTime:rounded(s.playerController.blinkAbility?.lastBlinkTime),blinkActive:!!s.playerController.blinkAbility?.isBlinking,
   engine:{phase:s.facilities.heat.phase,temperature:rounded(s.facilities.heat.temperature)}};
 }
 const event=(kind,fields={})=>{if(runtime.recording)runtime.events.push({kind,...sample(),...fields});};
 const focus=()=>canvas.focus({preventScroll:true});
 canvas.tabIndex=0;
 function setHeld(direction,source='review-button-phaser-key'){
  runtime.virtualDirection=direction;
  for(const [name,sign] of [['A',-1],['D',1]]){
   const key=s['key'+name]||s.input.keyboard.addKey(name);
   key.isDown=direction===sign;key.isUp=direction!==sign;
  }
  event('held-direction',{source,direction});
  for(const [button,sign] of movementButtons)button.setAttribute('aria-pressed',String(direction===sign));
 }
 function button(title,handler){
  const b=document.createElement('button');b.textContent=title;b.style.cssText='font:inherit;padding:4px 7px;cursor:pointer';b.onclick=handler;buttons.append(b);return b;
 }
 const stateButtons=[],routeButtons=[];let sHoldButton=null,clearanceAudit=null;
 runtime.clearanceVisible=true;
 for(const [title,value] of [['修前','damaged'],['修后','repaired']])stateButtons.push(button(title,()=>{
  if(runtime.recording)return;
  releaseInputs('state-reload');const url=new URL(location.href);url.searchParams.set('dockReview','explosion');url.searchParams.set('dockState',value);url.searchParams.set('area','dock');location.assign(url.href);
 }));
 for(const [title,value] of [['甲板下行起点','drop'],['G层上行起点','up']])routeButtons.push(button(title,()=>{
  if(runtime.recording)return;
  releaseInputs('route-reload');const url=new URL(location.href);url.searchParams.set('dockReview','explosion');url.searchParams.set('dockRoute',value);url.searchParams.set('area','dock');location.assign(url.href);
 }));
 const movementButtons=[];
 for(const [title,direction] of [['A 左行',-1],['D 右行',1]]){
  const b=button(title,()=>{setHeld(direction);focus();});b.setAttribute('aria-pressed','false');movementButtons.push([b,direction]);
 }
 button('停止行走',()=>{releaseInputs('review-stop-inputs');focus();});
 const clearanceButton=button('500净高标注：开',()=>{
  if(runtime.recording)return;runtime.clearanceVisible=!runtime.clearanceVisible;
  clearanceAudit?.setVisible(runtime.clearanceVisible);clearanceButton.textContent='500净高标注：'+(runtime.clearanceVisible?'开':'关');
  clearanceButton.setAttribute('aria-pressed',String(runtime.clearanceVisible));focus();
 });clearanceButton.setAttribute('aria-pressed','true');
 const recordingButtons=[];
 const safeMime=()=>['video/webm;codecs=vp8','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
 const filename=extension=>'MorningstarPort-dock-explosion-'+state+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+extension;
 const asDataURL=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
 async function addDownload(blob,name,title,metadata){
  const url=URL.createObjectURL(blob);runtime.urls.push(url);
  const a=document.createElement('a');a.href=url;a.download=name;a.textContent=title;a.dataset.captureFile=name;
  a.style.cssText='display:block;color:#b9eee4;padding-top:4px;overflow-wrap:anywhere';
  if(metadata)a.dataset.capture=JSON.stringify(metadata);
  links.append(a);
  // Same-origin preview handler is loopback-only and writes capped, non-overwriting local artifacts.
  try{
   const response=await fetch('/__dock_artifact/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':blob.type},body:blob});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const saved=await response.json();if(typeof saved.saved!=='string'||!saved.saved)throw new Error('本地保存未返回路径');
   a.dataset.localPath=saved.saved;
  }catch(error){a.dataset.localSaveError=error.message;console.info('Dock review local artifact save unavailable:',error.message);}
  a.dataset.localArtifact=await asDataURL(blob);return a;
 }
 function setRecordingUi(){
  recordingButtons[0].disabled=runtime.recording;recordingButtons[1].disabled=!runtime.recording;
  [...stateButtons,...routeButtons,clearanceButton].forEach(b=>b.disabled=runtime.recording);
 }
 function startRecording(){
  if(runtime.recording)return;
  if(typeof MediaRecorder!=='function'||typeof canvas.captureStream!=='function'){note.textContent='当前浏览器不支持画布录像；请保留实机截图。';return;}
  const mimeType=safeMime();if(!mimeType){note.textContent='当前浏览器不支持WebM录像。';return;}
  let stream,recorder;
  try{stream=canvas.captureStream(30);recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:900000});}
  catch(error){stream?.getTracks().forEach(track=>track.stop());note.textContent='录像未开始：'+error.message;return;}
  const chunks=[];runtime.stream=stream;runtime.recorder=recorder;
  runtime.samples=[];runtime.events=[];runtime.lastSample=-Infinity;runtime.lastInputFrame=-1;
  runtime.startedAt=performance.now();runtime.startedClock=s.encounter.clock;runtime.recording=true;runtime.lastDashActive=!!s.playerController.directionalDash?.isDashing;
  const base=filename('webm').slice(0,-5);
  const metadata={source:'live FullPortScene canvas.captureStream(30) / MediaRecorder',scene:s.scene.key,
   state,route,initialPoint,staticGeometryComparison:true,repairMechanismImplemented:false,inputPolicy:'ordinary keyboard plus explicitly labelled Phaser-key holds; no position or velocity override during recording',
   shortKeyCompatibility:{scope:'explicit explosion review only',trustedSameFrameOnly:true,actions:['jump','dash:A','dash:D','dash:W','dash:S'],bufferMs:140,manualKeyEquivalentButtons:{source:'review-button-key-equivalent',actions:['jump','dash:A','dash:D','dash:S'],intentsPerClick:1,doubleTap:'two separate manual clicks; never generated automatically',S:'one normal dash:S intent plus actual Phaser S key flags; single pulse lasts 180ms for RampTraversal worldstep; hold has one initial intent and no repeats; ordinary traversal handles slope drop, horizontal one-way floors are unchanged'},delivery:'FIFO, at most one received DOM action per game frame, Scene UPDATE after Clock and before normal scene input polling',description:'preserve actual very short trusted DOM taps or individually clicked labelled key-equivalent intentions through the existing input buffer; keep original wall times and frames plus delivery frame; ordinary player controller performs actions; no generated extra taps or route automation'},
   clearanceAudit:{visible:runtime.clearanceVisible,...clearanceAudit?.data},initialPositionings:runtime.initialPositionings,canvas:[canvas.width,canvas.height],zoom:s.cameras.main.zoom,
   mimeType,videoBitsPerSecond:900000,requestedFrameRate:30,staticControlMarkers:runtime.staticControls,startedClock:runtime.startedClock,startedPerformanceMs:runtime.startedAt};
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onerror=e=>{note.textContent='录像错误：'+(e.error?.message||'请重新录制');};
  recorder.onstop=async()=>{
   stream.getTracks().forEach(track=>track.stop());runtime.stream=null;runtime.recorder=null;
   if(runtime.shuttingDown)return;
   runtime.recording=false;runtime.samples.push(sample());setRecordingUi();
   const report={...metadata,endedClock:s.encounter.clock,durationMs:rounded(performance.now()-runtime.startedAt),samples:runtime.samples,events:runtime.events};
   try{
    const videoLink=await addDownload(new Blob(chunks,{type:recorder.mimeType||mimeType}),base+'.webm','下载 '+(state==='repaired'?'修后':'修前')+'路线录像',metadata);
    const reportLink=await addDownload(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),base+'.json','下载同步坐标与输入记录',metadata);
    note.textContent=videoLink.dataset.localPath&&reportLink.dataset.localPath?'静态修复对照；修复机制未接入。录像已保存到本地artifacts。':'静态修复对照；修复机制未接入。本地保存未完成，请用下载链接保存录像和输入记录。';
   }catch(error){note.textContent='下载生成失败：'+error.message;}
  };
  try{recorder.start(1000);event('recording-start',{source:'review-record-button'});setRecordingUi();focus();}
  catch(error){runtime.recording=false;runtime.recorder=null;runtime.stream=null;stream.getTracks().forEach(track=>track.stop());setRecordingUi();note.textContent='录像未开始：'+error.message;}
 }
 function stopRecording(){
  if(!runtime.recording||runtime.recorder?.state==='inactive')return;
  event('recording-stop',{source:'review-record-button'});releaseInputs('review-record-stop');runtime.recorder.stop();
 }
 recordingButtons.push(button('开始录像',startRecording),button('停止保存',stopRecording));setRecordingUi();
 button('下载实机截图',()=>{
  // Read the current framebuffer immediately after a real render; never freeze or move the camera.
  s.game.events.once('postrender',()=>{
   if(runtime.shuttingDown)return;
   try{
    const name=filename('png'),metadata={source:'live canvas.toBlob after postrender',state,canvas:[canvas.width,canvas.height],zoom:s.cameras.main.zoom,clock:s.encounter.clock,physicsFrozen:false,...sample()};
    canvas.toBlob(async blob=>{
     if(runtime.shuttingDown)return;
     if(!blob){note.textContent='截图未导出：画布没有返回PNG。';return;}
     try{
      const link=await addDownload(blob,name,'下载实机截图 '+canvas.width+'×'+canvas.height,metadata);
      note.textContent=link.dataset.localPath?'静态修复对照；修复机制未接入。截图已保存到本地artifacts。':'本地截图保存未完成，请用下载链接保存。';
     }catch(error){note.textContent='截图未导出：'+error.message;}
    },'image/png');
   }catch(error){note.textContent='截图未导出：'+error.message;}
  });focus();
 });
 const lastKeyboard=new Map(),pendingKeyboard=new Map(),shortKeyQueue=[];
 let lastDeliveryFrame=-1,shortKeySequence=0,deliveredShortKey=null;
 runtime.shortKeyQueue=shortKeyQueue;
 console.info('Dock explosion review: actual trusted short taps or one labelled manual key intention per click queue FIFO, one per Scene UPDATE after Clock; ordinary 140ms controller buffer, no generated extra taps or route automation.');
 function queueKey(action,code,sMode){
  const at=performance.now(),frame=s.game.loop.frame;
  const pulse={sequence:++shortKeySequence,source:'review-button-key-equivalent',originalEvent:'click',intentsPerClick:1,code,action,sMode,
   keydownFrame:frame,keyupFrame:frame,originalKeydownPerformanceMs:at,originalKeyupPerformanceMs:at,
   originalKeydownWallMs:rounded(at-runtime.startedAt),originalKeyupWallMs:rounded(at-runtime.startedAt)};
  shortKeyQueue.push(pulse);event('short-key-queued',{...pulse,queueDepth:shortKeyQueue.length});focus();
 }
 function releaseS(source,cancelQueued=true){
  runtime.virtualSHeld=false;runtime.sPulseUntil=0;
  const key=s.keyS||s.input.keyboard.addKey('S');key.isDown=false;key.isUp=true;
  for(let i=shortKeyQueue.length-1;i>=0;i--)if(cancelQueued&&shortKeyQueue[i].code==='KeyS'){
   const [cancelled]=shortKeyQueue.splice(i,1);event('short-key-cancelled',{source,action:cancelled.action,sequence:cancelled.sequence});
  }
  sHoldButton?.setAttribute('aria-pressed','false');event('S-key-up',{source,code:'KeyS'});
 }
 function releaseInputs(source){setHeld(0,source);releaseS(source);}
 for(const [title,action,code] of [['空格：跳跃','jump','Space'],['A：点按','dash:A','KeyA'],['D：点按','dash:D','KeyD']])button(title,()=>queueKey(action,code));
 button('S：单次下穿斜坡',()=>{
  if(runtime.virtualSHeld){note.textContent='请先释放S保持，再单次下穿斜坡；水平踏板需走边缘。';return;}
  queueKey('dash:S','KeyS','pulse');
 });
 sHoldButton=button('S：保持／释放',()=>{
  if(runtime.virtualSHeld||shortKeyQueue.some(p=>p.sMode==='hold')){releaseS('review-button-S-release');focus();}
  else queueKey('dash:S','KeyS','hold');
 });sHoldButton.setAttribute('aria-pressed','false');
 function keyboard(eventObject){
  if(!['KeyA','KeyD','KeyW','KeyS','Space','KeyQ','KeyE'].includes(eventObject.code))return;
  // A real A/D press takes over from the optional review hold before normal Phaser input receives it.
  if(eventObject.type==='keydown'&&['KeyA','KeyD'].includes(eventObject.code)&&runtime.virtualDirection)setHeld(0,'real-keyboard-takeover');
  if(eventObject.type==='keydown'&&eventObject.code==='KeyS'&&(runtime.virtualSHeld||runtime.sPulseUntil))releaseS('real-keyboard-takeover');
  const source=eventObject.isTrusted?'trusted-browser-keyboard':'programmatic-keyboard',frame=s.game.loop.frame,at=performance.now();
  if(eventObject.type==='keydown'&&!eventObject.repeat)pendingKeyboard.set(eventObject.code,{frame,isTrusted:eventObject.isTrusted,at});
  lastKeyboard.set(eventObject.code,{source,at,type:eventObject.type,frame});
  event(eventObject.type,{source,code:eventObject.code,key:eventObject.key,repeat:eventObject.repeat,isTrusted:eventObject.isTrusted,frame,
   intent:eventObject.code==='Space'?'jump-key':eventObject.code==='KeyQ'?'blink-key':['KeyA','KeyD','KeyW','KeyS'].includes(eventObject.code)?'movement / normal directional-dash key':'interaction-key'});
  if(eventObject.type==='keyup'){
   const down=pendingKeyboard.get(eventObject.code);pendingKeyboard.delete(eventObject.code);
   // Preserve only a real complete same-frame pulse; held/cross-frame keys remain ordinary Phaser input.
   // Deliver after Clock advances so a blocked render cannot expire the pulse before the next input poll.
   if(down?.isTrusted&&eventObject.isTrusted&&down.frame===frame&&['Space','KeyA','KeyD','KeyW','KeyS','KeyQ'].includes(eventObject.code)){
    const pulse={sequence:++shortKeySequence,source:'trusted-browser-keyboard / received short-tap FIFO',originalEvent:'keydown / keyup',code:eventObject.code,action:eventObject.code==='Space'?'jump':eventObject.code==='KeyQ'?'blink':'dash:'+eventObject.code.slice(3),
     keydownFrame:down.frame,keyupFrame:frame,originalKeydownPerformanceMs:down.at,originalKeyupPerformanceMs:at,
     originalKeydownWallMs:rounded(down.at-runtime.startedAt),originalKeyupWallMs:rounded(at-runtime.startedAt)};
    shortKeyQueue.push(pulse);
    event('short-key-queued',{...pulse,queueDepth:shortKeyQueue.length});
   }
  }
 }
 function deliverShortKey(){
  if(runtime.shuttingDown||s.exporting||s.overviewOpen||!s.ready)return;
  if(runtime.sPulseUntil&&s.time.now>=runtime.sPulseUntil)releaseS('review-single-S-key-release',false);
  const frame=s.game.loop.frame,buffer=s.playerController.inputBuffer||s.inputBuffer;
  if(lastDeliveryFrame===frame||!shortKeyQueue.length||!buffer?.push)return;
  const pulse=shortKeyQueue.shift();lastDeliveryFrame=frame;
  if(pulse.sMode){
   runtime.virtualSHeld=pulse.sMode==='hold';runtime.sPulseUntil=pulse.sMode==='pulse'?s.time.now+180:0;
   const key=s.keyS||s.input.keyboard.addKey('S');key.isDown=true;key.isUp=false;
   sHoldButton?.setAttribute('aria-pressed',String(runtime.virtualSHeld));
   event('S-key-down',{source:pulse.source,code:'KeyS',sMode:pulse.sMode,sequence:pulse.sequence,deliveryFrame:frame,pulseMs:pulse.sMode==='pulse'?180:null});
  }
  buffer.push(pulse.action,{},140);deliveredShortKey={...pulse,deliveryFrame:frame};
  event('short-key-buffered',{...pulse,deliveryFrame:frame,deliveryClock:s.time.now,bufferMs:140,queueDepth:shortKeyQueue.length});
 }
 window.addEventListener('keydown',keyboard,true);window.addEventListener('keyup',keyboard,true);
 s.events.on('update',deliverShortKey);
 function update(){
  if(runtime.shuttingDown)return;clearanceAudit?.refresh();
  const now=performance.now(),frame=s.game.loop.frame,input=s.inputState;
  if(input?.blinkPressed)runtime.lastBlinkInput={frame,clock:rounded(s.time.now),source:deliveredShortKey?.deliveryFrame===frame&&deliveredShortKey.code==='KeyQ'?deliveredShortKey.source:'normal-phaser-input'};
  if(runtime.recording){
   if(frame!==runtime.lastInputFrame){
    runtime.lastInputFrame=frame;
    const sourceFor=code=>{if(deliveredShortKey?.deliveryFrame===frame&&deliveredShortKey.code===code)return deliveredShortKey.source;const last=lastKeyboard.get(code);return last&&now-last.at<250?last.source:'normal-phaser-input';};
    if(input?.jumpPressed)event('jump-input',{source:sourceFor('Space'),code:'Space',frame});
    if(input?.blinkPressed)event('blink-input',{source:sourceFor('KeyQ'),code:'KeyQ',frame});
    for(const direction of ['A','D','W','S'])if(input?.dashTap?.[direction])event('dash-tap-input',{source:sourceFor('Key'+direction),direction,frame});
   }
   const dashActive=!!s.playerController.directionalDash?.isDashing;
   if(dashActive!==runtime.lastDashActive){runtime.lastDashActive=dashActive;event(dashActive?'dash-start':'dash-end',{source:'normal-player-controller',frame});}
   if(now-runtime.lastSample>=1000/30){runtime.lastSample=now;runtime.samples.push(sample());}
  }
  if(now-runtime.lastUi>=100){
   runtime.lastUi=now;const q=sample();
   status.textContent='X '+q.x+' · 脚Y '+q.feet+' · 地面 '+(q.ground?'是':'否')+'\n速度 '+q.vx+', '+q.vy+' · '+(runtime.recording?'正在录像':'未录像')+'\n坡段 '+(q.rampContact?.name||q.rampContact?.id||q.rampContact||'无');
   status.dataset.dockTelemetry=JSON.stringify({...q,state});
  }
 }
 s.walkReview?.stop();s.clearHeldKeys();s.place(s.player,initialPoint.x,initialPoint.feet);runtime.initialPositionings++;art.nextChunks=0;focus();
 s.currentArea='码头爆炸灰盒（'+(state==='repaired'?'修后':'修前')+'）';
 const oldEngineTextures=new Set(['port-part-enginePipes','port-part-engineBody','port-part-engineFoundation','port-part-engineStator','port-part-engineRing','port-part-engineGauge']);
 const hidden=[],staticObjects=[];
 const hide=object=>{if(object?.visible){object.setVisible(false);hidden.push(object);}};
 for(const object of s.children.list)if(oldEngineTextures.has(object.texture?.key))hide(object);
 for(const object of [s.facilities.ring,s.facilities.engineLabel])hide(object);
 const legacyEngineNodes=s.facilities.interactables.filter(n=>n.kind==='start'||n.kind==='safety');
 for(const node of legacyEngineNodes)for(const object of [node.up,node.down,node.lamp,node.label])hide(object);
 // Static review markers never register with facilities or start the old heat study.
 s.facilities.interactables=s.facilities.interactables.filter(n=>!legacyEngineNodes.includes(n));
 runtime.staticControls=[{id:'T',x:16900,feet:6272,interactive:false},{id:'I1',x:18000,feet:7808,interactive:false},{id:'I2',x:20600,feet:7808,interactive:false}];
 for(const control of runtime.staticControls){
  const part=control.id==='I2'?'engineSafetyUp':'engineStartUp';
  const sprite=s.facilities.renderer.sprite(part,control.x-45,control.feet-90,.2,26);
  const text=control.id==='T'?'T · 修复终端（静态）':control.id==='I1'?'I1 · 启动（静态）':'I2 · 保险（静态）';
  const label=s.facilities.label(control.x-85,control.feet-205,text,24).setDepth(27);
  staticObjects.push(sprite,label);
 }
 clearanceAudit=createDockClearanceAudit(s,state);staticObjects.push(...clearanceAudit.objects);
 s.events.on('postupdate',update);update();
 s.events.once('shutdown',()=>{
  runtime.shuttingDown=true;releaseInputs('scene-shutdown');
  if(runtime.recorder&&runtime.recorder.state!=='inactive')runtime.recorder.stop();
  runtime.stream?.getTracks().forEach(track=>track.stop());runtime.urls.forEach(url=>URL.revokeObjectURL(url));
  window.removeEventListener('keydown',keyboard,true);window.removeEventListener('keyup',keyboard,true);
  s.events.off('update',deliverShortKey);s.events.off('postupdate',update);shortKeyQueue.length=0;pendingKeyboard.clear();panel.remove();oldPanel.style.display=oldDisplay;
  if(oldTabIndex===null)canvas.removeAttribute('tabindex');else canvas.setAttribute('tabindex',oldTabIndex);
  for(const object of staticObjects)if(object.active)object.destroy();
  for(const node of legacyEngineNodes)if(!s.facilities.interactables.includes(node))s.facilities.interactables.push(node);
  for(const object of hidden)if(object.active)object.setVisible(true);
  delete s.dockExplosionReview;delete art.dockExplosionReview;
 });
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
  const explosionReview=data.ship?.dockGreybox?.version===3&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('dockReview')==='explosion';
  if(explosionReview){
   const ready=()=>{if(!s.ready||!s.facilities||!s.panel)return;s.events.off('postupdate',ready);installDockExplosionReview(art,s,data);};
   s.events.on('postupdate',ready);s.events.once('shutdown',()=>s.events.off('postupdate',ready));return;
  }
  if(data.ship?.dockGreybox?.version===3){
   const ready=()=>{if(!s.ready||!s.facilities)return;s.events.off('postupdate',ready);installDockProduction(art,s,data);};
   s.events.on('postupdate',ready);s.events.once('shutdown',()=>s.events.off('postupdate',ready));return;
  }
  if(!data.ship?.dockGreybox?.approved)return;
  const ready=()=>{if(!s.ready||!s.facilities)return;s.events.off('postupdate',ready);installDockRuntime(art,s,data);};
  s.events.on('postupdate',ready);s.events.once('shutdown',()=>s.events.off('postupdate',ready));
 },
};
