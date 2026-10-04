import {resolveDockRepairList} from './regions/dock.repair.compat.js';
import {REPAIR_TUNING} from './FullPortRepairSquad.js';
import {refreshRepairTerrain} from './FullPortRepairTerrain.js';

const EPS=.001;
const surfaceId=id=>`dock-repair-${id}`;
const matches=(rect,row)=>rect.every((value,index)=>Math.abs(value-[row.x,row.y,row.w,row.h][index])<=EPS);

/** Formal six-segment adapter; the old 26-target runtime remains independently owned. */
export default class FullPortDockRepair {
 constructor(scene){
  this.s=scene;this.destroyed=false;this.registered=false;this.unregister=null;this.lastRepairRender=null;
  const data=scene.layout??scene.arena?.data;this.spec=data?.ship?.dockGreybox;
  this.formal=Array.isArray(this.spec?.repairSegments);
  const seen=new Set();
  this.segments=this.formal?resolveDockRepairList(data).entries.filter(row=>{const id=String(row.id);if(seen.has(id))return false;seen.add(id);return true;}):[];
  this.provider={jobs:()=>this.jobs(),occupied:job=>this.occupied(job),apply:job=>this.restore(job)};
  if(this.formal&&typeof scene.repairSquad?.registerProvider==='function'){
   this.unregister=scene.repairSquad.registerProvider('dock',this.provider);this.registered=true;
  }
  this.onTerminalSync=()=>this.syncTerminal();
  this.onTerminalProbe=()=>{
   if(!this.terminalNode()||!this.s.dockProduction)return;
   // Art registers its waiting-label callback when ready. Add ours afterwards,
   // leaving that callback's ownership and cleanup completely unchanged.
   this.s.events?.off?.('postupdate',this.onTerminalProbe);
   this.s.events?.on?.('postupdate',this.onTerminalSync);
  };
  if(this.formal)scene.events?.on?.('postupdate',this.onTerminalProbe);
  this.onShutdown=()=>this.destroy();scene.events?.once?.('shutdown',this.onShutdown);
 }
 terminalNode(){
  const terminal=this.spec?.terminal;if(!terminal)return null;
  return this.s.facilities?.interactables?.find(node=>node.kind==='dockRepair'&&Math.abs(node.x+node.width/2-terminal.x)<=EPS&&Math.abs(node.y+node.height-terminal.y)<=EPS)??null;
 }
 interact(node){
  const s=this.s,e=s.encounter,body=s.player?.body,zone=this.spec?.terminal?.activation;
  if(this.destroyed||!this.formal||!this.registered||node!==this.terminalNode()||!body||body.enable===false||s.ready===false||s.exporting||s.overviewOpen||s.gameOver||e?.result||s.clocks?.worldPaused||
   s.controlsLocked||s.consoleControlsLocked||s.craneControlsLocked||s.facilities?.playerLift||s.facilities?.playerTurret?.active||e?.clock<(e?.guardBreakUntil??0))return false;
  if(!zone||![zone.x,zone.y,zone.w,zone.h,body.center?.x,body.center?.y,body.bottom].every(Number.isFinite)||zone.w<=0||zone.h<=0||
   body.center.x<zone.x||body.center.x>zone.x+zone.w||body.center.y<zone.y||body.center.y>zone.y+zone.h||Math.abs(body.bottom-this.spec.terminal.y)>18||!(body.blocked?.down||body.touching?.down)||!e?.nearby?.(node,190))return false;
  if(s.repairSquad.activated){e?.say?.('修复小队已激活，持续施工或待命。');return true;}
  if(e?.energy?.routeInteractionsLocked){e?.say?.('狂暴中无法启动修复小队。');return false;}
  if(!this.activate())return false;
  e?.say?.('修复小队已激活：船舱优先，完工后持续修复被切桥段。');return true;
 }
 syncTerminal(){
  if(this.destroyed||!this.formal)return;
  const node=this.terminalNode();if(!node||!this.s.dockProduction)return;
  const snapshot=this.snapshot(),active=snapshot.activated;
  node.up?.setVisible?.(!active);node.down?.setVisible?.(active);node.lamp?.setTint?.(active?0x83ffbf:0x8b919c);
  const state=!active?'E 激活':snapshot.pending.length===0?snapshot.current?.region==='bridge'?'断桥施工':'船舱完成 · 持续待命':snapshot.state==='paused'?'狂暴暂停':snapshot.state==='waiting'?'等待净空':
   snapshot.current?.region==='dock'?`施工 ${snapshot.current.segmentId} · ${Math.ceil(snapshot.remainingMs/1000)}s`:'已激活 · 待命';
  node.label?.setText?.('T · 修复小队 · '+state);
  this.s.dockProduction.repair=!active?'idle':snapshot.pending.length===0?'complete':snapshot.state;
  this.s.dockProduction.repairMechanismImplemented=true;
 }
 segment(id){return this.segments.find(row=>String(row.id)===String(id));}
 live(segment){
  const arena=this.s.arena,data=this.s.layout??arena?.data;
  const row=data?.platforms?.find(row=>row.dockRepairId!==undefined&&String(row.dockRepairId)===String(segment.id)||row.id===surfaceId(segment.id));
  if(!row||!matches(segment.rect,row))return null;
  const object=arena?.bindings?.get(row.id),rect=arena?.rectBindings?.get(row.id);
  return object?.body&&object.body.enable!==false&&Array.isArray(rect)&&rect.length===4&&arena.platformRects?.includes(rect)&&rect.every((value,index)=>Number.isFinite(value)&&Math.abs(value-segment.rect[index])<=EPS)?row:null;
 }
 jobs(){
  if(this.destroyed||!this.formal||this.spec.state==='intact')return [];
  return this.segments.filter(segment=>!this.live(segment)).map(segment=>{
   const [x,y,w,h]=segment.rect;
   // Authored rect is the finished collision, never the construction envelope.
   // The source's 8/4/... seconds are an unconfirmed trial; retain the 15s rule.
   return {id:segment.id,segmentId:segment.id,region:'dock',rect:[...segment.rect],bounds:[x,y-REPAIR_TUNING.worksiteHeight,w,h+REPAIR_TUNING.worksiteHeight],
    order:segment.order,durationMs:REPAIR_TUNING.dockMs,authoredSeconds:segment.seconds,necessary:true,nativeGap:false,temporary:false};
  });
 }
 paused(){return !!(this.destroyed||this.s.ready===false||this.s.overviewOpen||this.s.exporting||this.s.clocks?.worldPaused||this.s.gameOver||this.s.encounter?.result||this.s.encounter?.energy?.routeInteractionsLocked);}
 activate(){
  if(!this.formal||!this.registered||this.paused())return false;
  return this.s.repairSquad.activate('dock-terminal');
 }
 validJob(job){
  const segment=this.segment(job?.segmentId??job?.id);
  return segment&&job?.region==='dock'&&job.nativeGap!==true&&job.necessary===true&&String(job.id)===String(segment.id)&&
   Array.isArray(job.rect)&&job.rect.length===4&&job.rect.every((value,index)=>Number.isFinite(value)&&Math.abs(value-segment.rect[index])<=EPS)?segment:null;
 }
 occupied(job){
  const segment=this.validJob(job);if(!segment)return true;
  const [x,y,w,h]=segment.rect;
  return [this.s.player,this.s.boss].some(actor=>{
   const body=actor?.body;if(actor?.active===false||!body||body.enable===false)return false;
   const left=body.x??body.left,top=body.y??body.top;
   if(![left,top,body.width,body.height].every(Number.isFinite))return true;
   return left+body.width>x+EPS&&left<x+w-EPS&&top+body.height>y+EPS&&top<y+h-EPS;
  });
 }
 restore(job){
  const segment=this.validJob(job),arena=this.s.arena,data=this.s.layout??arena?.data;
  if(!segment||this.paused()||this.spec.state==='intact'||!this.formal||!this.registered||this.live(segment)||this.occupied(job))return false;
  if(!this.s.platformBodies||!arena?.bindings||!arena.rectBindings||!Array.isArray(arena.platformRects)||!Array.isArray(data?.platforms)||!Array.isArray(data?.art)||typeof arena.createStaticRect!=='function'||typeof arena.sync!=='function')return false;
  const id=surfaceId(segment.id);if(arena.bindings.has(id)||data.platforms.some(row=>row.id===id||String(row.dockRepairId)===String(segment.id)))return false;
  const [x,y,w,h]=segment.rect,row={id,name:'Repair '+segment.id,x,y,w,h,graybox:true,region:'dock',rail:false,fill:'#81b39b',dockRepairId:segment.id};
  const object=arena.createStaticRect(row.name,x,y,w,h,this.s.platformBodies,{kind:'platform',oneWay:true});
  if(!object?.body||object.body.enable===false){object?.destroy?.();return false;}
  const rect=[x,y,w,h],image={...row,kind:'deck',layer:11};
  data.platforms.push(row);data.art.push(image);arena.platformRects.push(rect);arena.rectBindings.set(id,rect);arena.bindings.set(id,object);arena.sync();
  const art=this.s.art;
  if(art?.chunks){
   const dirt={x,y,w,h};
   try{this.lastRepairRender=refreshRepairTerrain(this.s,art,{id,initial:dirt,repaired:dirt},image);}
   catch(error){this.lastRepairRender={target:id,error:String(error)};art.invalidate?.();this.s.encounter?.log?.('dock-repair-render-unavailable',{segmentId:segment.id,error:String(error)});}
  }else art?.invalidate?.();
  return true;
 }
 snapshot(){
  const crew=this.s.repairSquad?.snapshot?.(),completedIds=this.segments.filter(segment=>this.live(segment)).map(segment=>segment.id),pending=this.jobs();
  const current=crew?.current?{...crew.current,job:{...crew.current.job,...(crew.current.job?.rect?{rect:[...crew.current.job.rect]}:{})}}:null;
  return {formal:this.formal,temporary:false,available:this.formal&&this.registered&&!this.destroyed,activated:!!crew?.activated,
   state:this.destroyed?'destroyed':!this.formal?'unavailable':crew?.state??'unavailable',total:this.segments.length,completed:completedIds.length,
   completedIds,pending:pending.map(job=>({...job,rect:[...job.rect],bounds:[...job.bounds]})),current,
   remainingMs:crew?.current?.region==='dock'?Math.max(0,crew.current.durationMs-crew.current.elapsedMs):0,lastRepairRender:this.lastRepairRender};
 }
 destroy(){
  if(this.destroyed)return;this.destroyed=true;this.unregister?.();this.unregister=null;this.registered=false;
  this.s.events?.off?.('postupdate',this.onTerminalProbe);this.s.events?.off?.('postupdate',this.onTerminalSync);
  this.s.events?.off?.('shutdown',this.onShutdown);
 }
}
