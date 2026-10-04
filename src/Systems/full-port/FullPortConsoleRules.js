import {worldNow,uiNow} from './FullPortTime.js';

const freeze=Object.freeze;
// Recommended costs/ranges are centralized here; effects register separately.
export const CONSOLE_TUNING=freeze({
 capacity:100,regenPerSecond:1,interactionRange:190,interactionBaseTolerance:100,
 costs:freeze({'1':20,'2':70,'3':15,'4':50,'5':30,'6':30,orbital:40,platform:10}),
 powerRouteCost:5,powerRouteCount:3,heatCosts:freeze({low:30,medium:50,high:70}),
 orbital:freeze({warningMs:1500,radius:300,energyFraction:.02}),
 platform:freeze({maxLength:800,maxAngle:35*Math.PI/180,durationMs:60000,maxCount:3}),
 emp:freeze({stunMs:3000,rageFactor:.5}),
 portHeat:freeze({riseMs:8000,holdMs:6000,coolMs:10000,peaks:freeze({low:.5,medium:.7,high:.9}),highHoldMultiplier:2}),
 gate:freeze({durationMs:30000,reentryMs:1000,width:120,height:180,
  fallback:freeze({west:freeze({x:2210,y:6272}),east:freeze({x:30400,y:6272})})}),
 decoy:freeze({firstMs:6000,minMs:2000,stepMs:1000,revealRadius:140})
});
export const CONSOLE_KEYS=freeze([
 freeze({key:1,name:'TURRET',cost:20}),freeze({key:2,name:'EMP PULSE',cost:70}),
 freeze({key:3,name:'PORT POWER',cost:15}),freeze({key:4,name:'PORT HEAT',cost:50}),
 freeze({key:5,name:'GATE',cost:30}),freeze({key:6,name:'DECOY',cost:30})
]);
const knownKeys=[...CONSOLE_KEYS.map(row=>row.key),'orbital','platform'];
const keyOf=value=>knownKeys.find(key=>String(key)===String(value));
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const validReasons=new Set(['manual','hit','offline']);
const reasonOf=value=>validReasons.has(value)?value:value==='emp'?'offline':'manual';

/** Rules only: map-east owns panel rendering, camera and all input bindings. */
export default class FullPortConsoleRules {
 constructor(scene){
  this.s=scene;this.power=CONSOLE_TUNING.capacity;this._open=false;this.destroyed=false;
  this.offlineUntil=0;this.lastWorld=worldNow(scene);this.pending=null;
  this.selectedRegion=null;this.effects=new Map();this.priorControlLock=false;
  this.onShutdown=()=>this.destroy();scene.events?.once('shutdown',this.onShutdown);
 }
 get isOpen(){return this._open;}
 get consoleId(){return this.s.layout?.underEastControlRoom?.console?.id??'underEast-console';}
 get blockedUntil(){return Math.max(this.offlineUntil,this.s.consolePowerBlockedUntil||0);}
 get online(){return !this.destroyed&&worldNow(this.s)>=this.blockedUntil;}
 get rage(){const energy=this.s.encounter?.energy;return energy?.phase==='berserk'||!!energy?.routeInteractionsLocked;}
 emit(name,data={}){
  const payload={...data,consoleId:this.consoleId,source:'core',previewData:false,
   worldMs:worldNow(this.s),uiMs:uiNow(this.s)};
  this.s.events?.emit(name,payload);this.s.encounter?.log?.(name,payload);return payload;
 }
 nearConsole(){
  const node=this.s.layout?.underEastControlRoom?.console,b=this.s.player?.body;
  if(!node||!b||b.enable===false)return false;
  const x=b.center?.x??b.x+b.width/2,bottom=b.bottom??b.y+b.height;
  return Number.isFinite(x)&&Number.isFinite(bottom)&&Math.abs(x-node.x)<=CONSOLE_TUNING.interactionRange&&Math.abs(bottom-node.y)<=CONSOLE_TUNING.interactionBaseTolerance;
 }
 otherControlOwner(){
  const s=this.s,f=s.facilities;
  return !!(s.gameOver||s.encounter?.result||s.craneControlsLocked||f?.playerLift||f?.playerTurret?.active);
 }
 interruptPlayer(){
  this.s.playerController?.directionalDash?.interrupt?.();
  this.s.playerController?.blinkAbility?.interrupt?.();this.s.inputBuffer?.clear?.();
 }
 applyControlLock(){
  if(!this._open||this.destroyed)return false;
  this.s.consoleControlsLocked=true;this.s.controlsLocked=true;this.s.player?.body?.setVelocityX?.(0);return true;
 }
 applyLock(){return this.applyControlLock();}
 advancePower(){
  const now=worldNow(this.s),from=Math.min(now,this.lastWorld);this.lastWorld=now;
  if(this.destroyed||this._open)return;
  const elapsed=Math.max(0,now-Math.max(from,this.blockedUntil));
  const next=clamp(this.power+elapsed*CONSOLE_TUNING.regenPerSecond/1000,0,CONSOLE_TUNING.capacity);
  if(Math.abs(next-this.power)>1e-9){this.power=next;this.emit('console-power',{power:this.power});}
 }
 update(){
  if(this.destroyed)return;
  this.advancePower();
  if(this._open&&!this.online)this.close('offline');
  this.applyControlLock();
 }
 open(reason='manual'){
  if(this.destroyed)return false;this.advancePower();
  if(this._open)return true;
  if(!this.online){this.reject(null,'offline');return false;}
  if(!this.nearConsole()||this.s.overviewOpen||this.s.exporting||this.otherControlOwner()||this.s.controlsLocked){this.reject(null,'busy');return false;}
  this.priorControlLock=!!this.s.controlsLocked;this._open=true;this.pending=null;
  // A guard pressed before E must not protect the unattended player.
  if(this.s.encounter){this.s.encounter.parryPending=false;this.s.encounter.parryStart=-Infinity;this.s.encounter.parryUntil=0;}
  this.interruptPlayer();this.applyControlLock();this.s.clocks?.setBulletTime?.(true);
  this.emit('console-open',{reason:reasonOf(reason)});return true;
 }
 close(reason='manual'){
  if(this.destroyed||!this._open)return false;this.advancePower();
  this.cancelPending(reasonOf(reason));this._open=false;this.interruptPlayer();this.s.consoleControlsLocked=false;
  this.s.controlsLocked=this.priorControlLock||this.otherControlOwner();this.priorControlLock=false;
  this.s.clocks?.setBulletTime?.(false);this.emit('console-close',{reason:reasonOf(reason)});return true;
 }
 setOffline(durationMs){
  if(this.destroyed)return false;this.advancePower();
  const duration=Number(durationMs);if(!Number.isFinite(duration)||duration<0)return false;
  this.offlineUntil=Math.max(this.blockedUntil,worldNow(this.s)+duration);
  this.s.consolePowerBlockedUntil=this.offlineUntil;
  if(this._open&&!this.online)this.close('offline');return true;
 }
 cost(key,params={}){
  if(key===3){
   const count=Array.isArray(params.routes)?new Set(params.routes).size:CONSOLE_TUNING.powerRouteCount;
   return clamp(count,0,CONSOLE_TUNING.powerRouteCount)*CONSOLE_TUNING.powerRouteCost;
  }
  if(key===4)return CONSOLE_TUNING.heatCosts[params.tier]??CONSOLE_TUNING.costs['4'];
  return CONSOLE_TUNING.costs[String(key)];
 }
 availability(value,params={}){
  const invalid=params===null||typeof params!=='object'||Array.isArray(params);if(invalid)params={};
  const key=keyOf(value),cost=this.cost(key,params),base={key:key??value,cost:cost??0,enabled:false,status:'pending',reason:'busy',remainingMs:0};
  if(invalid)return {...base,status:'busy'};
  if(!this.online)return {...base,status:'offline',reason:'offline',remainingMs:Math.max(0,this.blockedUntil-worldNow(this.s))};
  const locked=this.s.clocks?.worldPaused||this.s.overviewOpen||this.s.exporting||this.s.inspection===true||this.s.gameOver||this.s.encounter?.result;
  if(this.rage&&(key===3||key===5||key==='platform'))return {...base,status:'rage',reason:'rage'};
  const effect=this.effects.get(key);
  if(!effect)return base;
  if(this.pending&&this.pending.key!==key)return {...base,status:'busy'};
  const state=effect.availability?.(params,this)??{};
  const remainingMs=Math.max(0,Number(state.remainingMs)||0);
  if(locked)return {...base,status:'busy',remainingMs};
  if(state.enabled===false||state.status==='busy'||remainingMs>0)return {...base,status:'busy',remainingMs};
  if(this.power+1e-9<cost)return {...base,status:'power',reason:'power'};
  return {...base,enabled:true,status:'ready',reason:null,remainingMs};
 }
 reject(key,reason){this.emit('console-key-reject',{key,reason});return false;}
 begin(value,{mode='tap'}={}){
  if(this.destroyed)return false;this.update();const key=keyOf(value),state=this.availability(value);
  if(!this._open||!state.enabled||this.pending)return this.reject(key??value,!this.online?'offline':!state.enabled?state.reason:'busy');
  if(mode!=='tap'&&mode!=='hold')return this.reject(key,'busy');
  this.pending={key,mode,progress:null};this.emit('console-key-begin',{key,mode});return true;
 }
 progress(value,progress){
  if(this.destroyed)return false;this.update();const key=keyOf(value);
  if(!this._open||!this.pending||this.pending.key!==key)return false;
  this.pending.progress=progress;this.emit('console-key-progress',{key,progress});return true;
 }
 // UI can abandon targeting without closing the panel or changing a live device.
 cancelPending(reason='manual'){
  if(this.destroyed||!this.pending)return false;
  const {key,mode}=this.pending;this.pending=null;
  this.emit('console-key-cancel',{key,mode,reason:String(reason)});return true;
 }
 fire(value,params={}){
  if(params===null||typeof params!=='object'||Array.isArray(params))return this.reject(keyOf(value)??value,'busy');
  if(this.destroyed)return false;this.update();const key=keyOf(value),state=this.availability(value,params);
  if(!this._open||!state.enabled)return this.reject(key??value,!this.online?'offline':!state.enabled?state.reason:'busy');
  const effect=this.effects.get(key),result=effect.fire(params,this);
  // Effects are synchronous commands; a false result never consumes the battery.
  if(result===false||result==null||typeof result?.then==='function')return this.reject(key,'busy');
  this.power=clamp(this.power-state.cost,0,CONSOLE_TUNING.capacity);this.pending=null;
  const resultParams=result===true?params:result;
  this.emit('console-power',{power:this.power});this.emit('console-key-fire',{key,cost:state.cost,params:resultParams});return true;
 }
 registerEffect(value,effect){
  const key=keyOf(value);
  if(this.destroyed||key===undefined||typeof effect?.fire!=='function')throw new TypeError('Console effect requires a known key and synchronous fire method');
  this.effects.set(key,effect);return ()=>{if(this.effects.get(key)===effect)this.effects.delete(key);};
 }
 selectRegion(from,to){
  if(this.destroyed||!this._open||from===to)return false;
  this.cancelPending('region');
  this.selectedRegion=to;this.emit('console-region',{from,to});return true;
 }
 snapshot(){
  const functionStates=Object.fromEntries(knownKeys.map(key=>[key,this.availability(key)]));
  return {consoleId:this.consoleId,isOpen:this._open,open:this._open,power:this.power,capacity:CONSOLE_TUNING.capacity,
   online:this.online,offline:!this.online,offlineRemainingMs:Math.max(0,this.blockedUntil-worldNow(this.s)),
   worldScale:this.s.clocks?.worldScale??1,worldMs:worldNow(this.s),uiMs:uiNow(this.s),
   phase:String(this.s.encounter?.energy?.phase??'normal').toUpperCase(),rage:this.rage,previewData:false,
   selectedRegion:this.selectedRegion,pending:this.pending?{...this.pending}:null,terrainRevision:this.s.terrainRevision||0,
   keys:CONSOLE_KEYS.map(row=>({...row,...functionStates[row.key]})),functionStates};
 }
 destroy(){
  if(this.destroyed)return;this.close('manual');this.destroyed=true;this.pending=null;this.effects.clear();
  this.s.events?.off?.('shutdown',this.onShutdown);
 }
}
