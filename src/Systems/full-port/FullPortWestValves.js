import {worldNow} from './FullPortTime.js';
import {repairIntersectsGeometry,repairGeometryVisible} from './FullPortRepairSquad.js';

// Recommended values from the 2026-10-03 valve-station brief.
export const WEST_VALVE_TUNING=Object.freeze({steps:3,holdMs:20000,decayMs:5000,openMs:40000,closingWarningMs:5000,burstPeriodMs:3000,burstMs:1000,environmentGapMs:6000,fogMs:2000,turretMultiplier:1.5});
const finite=Number.isFinite;
const rectValid=r=>r&&[r.x,r.y,r.width,r.height].every(finite)&&r.width>0&&r.height>0;
const copyVent=v=>({...v});

/** Rules only: map providers supply footprints; facilities own turret effects. */
export default class FullPortWestValves {
 constructor(scene,{valves=[],groups=[],temporary=false}={}){
  this.s=scene;this.temporary=!!temporary;this.destroyed=false;this.valves=new Map();this.groups=new Map();
  for(const g of groups){
   if(g?.id==null||this.groups.has(g.id)||!Array.isArray(g.vents)||!g.vents.length||!g.vents.every(rectValid))throw new TypeError('Valve group requires unique id and finite vent footprints');
   this.groups.set(g.id,{...g,vents:g.vents.map(copyVent),owner:'boss',active:false,burstUntil:0,fogUntil:0,lastEnvironmentHit:-Infinity});
  }
  const branchGroups=new Set();
  for(const v of valves){
   if(v?.id==null||this.valves.has(v.id)||!['branch','main'].includes(v.type)||!rectValid(v))throw new TypeError('Valve requires unique id, branch/main type and finite footprint');
   if(v.type==='branch'&&(!this.groups.has(v.groupId)||branchGroups.has(v.groupId)))throw new TypeError('Each branch valve requires its own existing group');
   if(v.type==='branch')branchGroups.add(v.groupId);
   this.valves.set(v.id,{...v,steps:0,open:false,everOpened:false,openUntil:0,closingEmitted:false,nextDecayAt:Infinity,nextBurstAt:Infinity,impulses:new Set()});
  }
  this.turretId=null;this.stairsUnlocked=false;this.stairPending=false;this.learningEvents=[];this.lastWorld=this.now();
  this.onShutdown=()=>this.destroy();scene.events?.once?.('shutdown',this.onShutdown);
 }
 now(){return this.s.clocks?worldNow(this.s):this.s.encounter?.clock??worldNow(this.s);}
 paused(){return !!(this.s.clocks?.worldPaused||this.s.overviewOpen||this.s.exporting);}
 inactive(){return this.destroyed||this.paused()||this.s.inspection||this.s.gameOver||this.s.encounter?.result;}
 emit(name,data={}){
  const row={...data,worldMs:this.now(),temporary:this.temporary};this.s.events?.emit?.(name,row);this.s.encounter?.log?.(name,row);return row;
 }
 learn(key,context){this.learningEvents.push({key,worldMs:this.now(),context});}
 drainLearningEvents(){return this.learningEvents.splice(0);}
 state(id){
  const v=this.valves.get(id);if(!v)return null;
  return {id:v.id,type:v.type,x:v.x,y:v.y,width:v.width,height:v.height,groupId:v.groupId,steps:v.steps,open:v.open,everOpened:v.everOpened,openUntil:v.openUntil,remainingMs:v.open?Math.max(0,v.openUntil-this.now()):0,nextDecayAt:Number.isFinite(v.nextDecayAt)?v.nextDecayAt:null};
 }
 status(id){return this.state(id);}
 snapshot(){
  return {temporary:this.temporary,destroyed:this.destroyed,worldMs:this.now(),valves:[...this.valves.keys()].map(id=>this.state(id)),groups:[...this.groups.values()].map(g=>({id:g.id,vents:g.vents.map(copyVent),owner:g.owner,active:g.active,burstUntil:g.burstUntil,fogUntil:g.fogUntil})),stairsUnlocked:this.stairsUnlocked,stairPending:this.stairPending,turretId:this.turretId,turretMultiplier:this.turretMultiplier()};
 }
 bossGroups(){return this.destroyed?[]:[...this.groups.values()].filter(g=>g.owner!=='player').map(g=>({id:g.id,vents:g.vents.map(copyVent)}));}
 turretMultiplier(){return !this.destroyed&&[...this.valves.values()].some(v=>v.type==='main'&&v.open)?WEST_VALVE_TUNING.turretMultiplier:1;}
 dashHit({dashId,geometry}={}){return this.hit('dash',dashId,geometry);}
 bossHit({source,castId,attackId,geometry}={}){return source==='boss'?this.hit('boss-skill',castId,geometry,{castId,attackId}):0;}
 hit(source,id,geometry,context={}){
  this.update();if(this.inactive()||this.s.clocks?.worldDelta===0||id==null||!geometry)return 0;
  let count=0;
  for(const v of this.valves.values()){
   const key=JSON.stringify([source,id]),footprint={bounds:[v.x,v.y,v.width,v.height]};
   if(v.open||v.impulses.has(key)||!repairIntersectsGeometry(footprint,geometry)||!repairGeometryVisible(footprint,geometry,this.s))continue;
   v.impulses.add(key);v.steps=Math.min(WEST_VALVE_TUNING.steps,v.steps+1);v.nextDecayAt=this.now()+WEST_VALVE_TUNING.holdMs+WEST_VALVE_TUNING.decayMs;count++;
   this.emit('valve-turn',{valveId:v.id,steps:v.steps,source});
   if(source==='boss-skill'){
    const evidence={valveId:v.id,...context,x:v.x+v.width/2,y:v.y+v.height/2};
    this.learn('valve:boss-hit',evidence);this.learn(`valve:boss-hit:${v.id}`,evidence);
   }
   if(v.steps===WEST_VALVE_TUNING.steps)this.openValve(v);
  }
  return count;
 }
 openValve(v){
  const now=this.now();v.open=true;v.everOpened=true;v.openUntil=now+WEST_VALVE_TUNING.openMs;v.closingEmitted=false;v.nextDecayAt=Infinity;
  if(v.type==='branch')this.groups.get(v.groupId).owner='player';
  this.emit('valve-open',{valveId:v.id,type:v.type});
  if(v.type==='branch'){
   const g=this.groups.get(v.groupId);v.nextBurstAt=now+WEST_VALVE_TUNING.burstPeriodMs;this.burst(g,now);
   this.tryStair();
  }else{
   this.turretId=this.s.facilities?.startValveTurret?.()??null;
   this.emit('turret-boost-start',{turretId:this.turretId});this.learn('valve:main-open',{valveId:v.id,turretId:this.turretId});
  }
 }
 closeValve(v,{silent=false}={}){
  if(!v.open)return;v.open=false;v.steps=0;v.openUntil=0;v.nextDecayAt=Infinity;v.nextBurstAt=Infinity;
  if(v.type==='branch'){
   const g=this.groups.get(v.groupId);g.owner='boss';g.active=false;g.burstUntil=0;
  }else{
   const id=this.turretId;this.s.facilities?.endValveBoost?.(id);this.turretId=null;
   if(!silent)this.emit('turret-boost-end',{turretId:id});
  }
  if(!silent)this.emit('valve-close',{valveId:v.id,type:v.type});
 }
 burst(g,at){
  g.active=true;g.burstUntil=at+WEST_VALVE_TUNING.burstMs;g.fogUntil=g.burstUntil+WEST_VALVE_TUNING.fogMs;
  this.emit('vent-burst',{groupId:g.id,vents:g.vents.map(copyVent),owner:'player'});
 }
 tryStair(){
  if(this.stairsUnlocked)return;
  const branches=[...this.valves.values()].filter(v=>v.type==='branch');
  if(branches.length!==3||!branches.every(v=>v.everOpened))return;
  this.stairPending=true;
  if(this.s.encounter?.energy?.routeInteractionsLocked||typeof this.s.arena?.unlockReturn!=='function')return;
  this.s.arena.unlockReturn();this.stairsUnlocked=true;this.stairPending=false;this.emit('west-stair-open');
 }
 hitBoss(g){
  const now=this.now(),body=this.s.boss?.body;
  if(!body||body.enable===false||now-g.lastEnvironmentHit<WEST_VALVE_TUNING.environmentGapMs)return;
  const footprint={bounds:[body.x,body.y,body.width,body.height]};
  const vent=g.vents.find(v=>repairIntersectsGeometry(footprint,{type:'rect',rect:[v.x,v.y,v.width,v.height]}));
  if(!vent)return;
  const x=Math.max(vent.x,Math.min(vent.x+vent.width,body.center?.x??body.x+body.width/2)),y=Math.max(vent.y,Math.min(vent.y+vent.height,body.center?.y??body.y+body.height/2));
  if(!this.s.encounter?.environmentHit?.('west-valve-steam',{groupId:g.id,x,y}))return;
  g.lastEnvironmentHit=now;this.emit('vent-hit-boss',{groupId:g.id,x,y});
 }
 update(){
  const now=this.now(),delta=now-this.lastWorld;this.lastWorld=now;
  if(this.inactive()||delta<=0||this.s.clocks?.worldDelta===0)return;
  for(const v of this.valves.values()){
   if(v.open){
    if(now>=v.openUntil){this.closeValve(v);continue;}
    if(!v.closingEmitted&&v.openUntil-now<=WEST_VALVE_TUNING.closingWarningMs){v.closingEmitted=true;this.emit('valve-closing',{valveId:v.id,remainingMs:v.openUntil-now});}
    if(v.type==='branch'){
     const g=this.groups.get(v.groupId);
     // Only the current burst can hit: missed frames do not retroactively hit a moved Boss.
     if(now>=v.nextBurstAt){const at=v.nextBurstAt+Math.floor((now-v.nextBurstAt)/WEST_VALVE_TUNING.burstPeriodMs)*WEST_VALVE_TUNING.burstPeriodMs;v.nextBurstAt=at+WEST_VALVE_TUNING.burstPeriodMs;if(now<at+WEST_VALVE_TUNING.burstMs)this.burst(g,at);}
     g.active=now<g.burstUntil;
     if(g.active)this.hitBoss(g);
    }
   }else while(v.steps>0&&now>=v.nextDecayAt){v.steps--;v.nextDecayAt+=WEST_VALVE_TUNING.decayMs;this.emit('valve-decay',{valveId:v.id,steps:v.steps});if(!v.steps)v.nextDecayAt=Infinity;}
  }
  this.tryStair();
 }
 destroy(){
  if(this.destroyed)return;for(const v of this.valves.values())this.closeValve(v,{silent:true});this.destroyed=true;
  this.s.events?.off?.('shutdown',this.onShutdown);this.learningEvents=[];for(const v of this.valves.values())v.impulses.clear();
 }
}
