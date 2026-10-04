import {CONSOLE_TUNING} from './FullPortConsoleRules.js';
import {worldNow} from './FullPortTime.js';
import {REGIONS,WORLD} from './regions/shared.js';

const underground=REGIONS.filter(region=>region.id==='underWest'||region.id==='underEast');
const center=body=>({x:body?.center?.x??body?.x+body?.width/2,y:body?.center?.y??body?.y+body?.height/2});
const pointValid=point=>point&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&point.x>=0&&point.x<=WORLD.width&&point.y>=0&&point.y<=WORLD.height;
const cloneEndpoints=endpoints=>({west:{...endpoints.west},east:{...endpoints.east}});
const validParams=(params,keys)=>params!==null&&typeof params==='object'&&!Array.isArray(params)&&
 (Object.getPrototypeOf(params)===Object.prototype||Object.getPrototypeOf(params)===null)&&Reflect.ownKeys(params).every(key=>keys.includes(key));

/** State-only console effects. Facilities owns the single combined heat application. */
export default class FullPortConsoleEnvironmentEffects {
 constructor(scene,rules){
  this.s=scene;this.rules=rules;this.heat=null;this.gate=null;this.reentryUntil=0;
  this.destroyed=false;this.disposers=[];this.registered=false;
  this.onShutdown=()=>this.destroy();scene.events?.once?.('shutdown',this.onShutdown);
 }
 register(){
  if(this.destroyed||this.registered)return this;
  this.disposers.push(this.rules.registerEffect(4,{availability:params=>this.heatAvailability(params),fire:params=>this.startHeat(params)}));
  this.disposers.push(this.rules.registerEffect(5,{availability:params=>this.gateAvailability(params),fire:params=>this.openGate(params)}));
  this.registered=true;return this;
 }
 paused(){return !!(this.destroyed||this.s.ready===false||this.s.clocks?.worldPaused||this.s.overviewOpen||this.s.exporting||this.s.gameOver||this.s.encounter?.result);}
 heatState(now=worldNow(this.s)){
  const heat=this.heat;
  if(!heat)return {phase:'idle',tier:null,temperature:0,remainingMs:0};
  const elapsed=Math.max(0,now-heat.startedAt),remainingMs=Math.max(0,heat.endsAt-now);
  let phase='idle',temperature=0;
  if(elapsed<heat.riseMs){phase='heating';temperature=heat.peak*elapsed/heat.riseMs;}
  else if(elapsed<heat.riseMs+heat.holdMs){phase='hot';temperature=heat.peak;}
  else if(elapsed<heat.durationMs){phase='cooling';temperature=heat.peak*(1-(elapsed-heat.riseMs-heat.holdMs)/heat.coolMs);}
  return {...heat,phase,temperature,remainingMs};
 }
 heatAvailability(params={}){
  const remainingMs=this.heatState().remainingMs;
  const valid=validParams(params,['tier'])&&(!Object.hasOwn(params,'tier')||typeof params.tier==='string'&&Object.hasOwn(CONSOLE_TUNING.portHeat.peaks,params.tier));
  return {enabled:valid&&!this.paused()&&remainingMs===0,remainingMs};
 }
 heatPayload(heat){const {tier,peak,riseMs,holdMs,coolMs,durationMs}=heat;return {tier,peak,riseMs,holdMs,coolMs,durationMs};}
 startHeat(params={}){
  if(!this.heatAvailability(params).enabled)return false;
  const tier=params.tier??'medium';
  this.expire(worldNow(this.s));
  const tune=CONSOLE_TUNING.portHeat,holdMs=tune.holdMs*(tier==='high'?tune.highHoldMultiplier:1);
  const startedAt=worldNow(this.s),durationMs=tune.riseMs+holdMs+tune.coolMs;
  this.heat={tier,peak:tune.peaks[tier],riseMs:tune.riseMs,holdMs,coolMs:tune.coolMs,durationMs,startedAt,endsAt:startedAt+durationMs};
  const payload=this.heatPayload(this.heat);this.rules.emit('console-heat-start',payload);return payload;
 }
 temperatureAt(body){
  if(this.destroyed||!body||body.enable===false)return 0;
  const point=center(body);if(!pointValid(point))return 0;
  if(underground.some(({bounds:[x,y,w,h]})=>point.x>=x&&point.x<=x+w&&point.y>=y&&point.y<=y+h))return 0;
  return this.heatState().temperature;
 }
 configuredGate(){
  const config=this.s.layout?.consolePortals,placeholder=config==null;
  const endpoints=placeholder?CONSOLE_TUNING.gate.fallback:(config.endpoints??config);
  if(!pointValid(endpoints?.west)||!pointValid(endpoints?.east)||endpoints.west.x===endpoints.east.x&&endpoints.west.y===endpoints.east.y)return null;
  return {gateId:config?.gateId??config?.id??'console-gate',endpoints:cloneEndpoints(endpoints),placeholder};
 }
 gateAvailability(params={}){
  const remainingMs=Math.max(0,(this.gate?.endsAt??0)-worldNow(this.s));
  return {enabled:validParams(params,[])&&!this.paused()&&!this.rules.rage&&remainingMs===0&&!!this.configuredGate(),remainingMs};
 }
 gatePayload(gate){return {gateId:gate.gateId,endpoints:cloneEndpoints(gate.endpoints),durationMs:gate.durationMs,placeholder:gate.placeholder};}
 openGate(params={}){
  if(!this.gateAvailability(params).enabled)return false;
  this.expire(worldNow(this.s));
  const config=this.configuredGate(),startedAt=worldNow(this.s),durationMs=CONSOLE_TUNING.gate.durationMs;
  this.gate={...config,durationMs,startedAt,endsAt:startedAt+durationMs};
  const payload=this.gatePayload(this.gate);this.rules.emit('console-portal-open',payload);return payload;
 }
 expire(now){
  if(this.heat&&now>=this.heat.endsAt){const heat=this.heat;this.heat=null;this.rules.emit('console-heat-end',{...this.heatPayload(heat),reason:'complete'});}
  if(this.gate&&now>=this.gate.endsAt){const gate=this.gate;this.gate=null;this.rules.emit('console-portal-close',{...this.gatePayload(gate),reason:'complete'});}
 }
 canPass(){
  const s=this.s,player=s.player,body=player?.body;
  return !this.paused()&&!s.inspection&&player?.active!==false&&body&&body.enable!==false&&pointValid(center(body))&&
   !s.controlsLocked&&!s.consoleControlsLocked&&!s.craneControlsLocked&&!s.facilities?.playerLift&&!s.facilities?.playerTurret?.active&&
   !(s.encounter?.clock<(s.encounter?.guardBreakUntil??0))&&typeof s.place==='function';
 }
 touchingGate(body,point){
  const {width,height}=CONSOLE_TUNING.gate;
  return Number.isFinite(body.x)&&Number.isFinite(body.y)&&Number.isFinite(body.width)&&body.width>0&&Number.isFinite(body.height)&&body.height>0&&
   body.x<point.x+width/2&&body.x+body.width>point.x-width/2&&body.y<point.y&&body.y+body.height>point.y-height;
 }
 update(){
  if(this.s.gameOver||this.s.encounter?.result){this.destroy();return;}
  if(this.paused())return;
  const now=worldNow(this.s);this.expire(now);
  if(!this.gate||now<this.reentryUntil||!this.canPass())return;
  const body=this.s.player.body,from=['west','east'].find(id=>this.touchingGate(body,this.gate.endpoints[id]));
  if(!from)return;
  const to=from==='west'?'east':'west',point=this.gate.endpoints[to];
  this.s.playerController?.directionalDash?.interrupt?.();this.s.playerController?.blinkAbility?.interrupt?.();
  this.s.place(this.s.player,point.x,point.y);this.reentryUntil=now+CONSOLE_TUNING.gate.reentryMs;
  this.rules.emit('console-portal-pass',{gateId:this.gate.gateId,from,to,x:point.x,y:point.y});
 }
 snapshot(){
  const now=worldNow(this.s),gate=this.gate;
  return {heat:this.heatState(now),gate:gate?{...this.gatePayload(gate),remainingMs:Math.max(0,gate.endsAt-now),reentryRemainingMs:Math.max(0,this.reentryUntil-now)}:null};
 }
 destroy(){
  if(this.destroyed)return;this.destroyed=true;
  if(this.heat)this.rules.emit('console-heat-end',{...this.heatPayload(this.heat),reason:'cancel'});
  if(this.gate)this.rules.emit('console-portal-close',{...this.gatePayload(this.gate),reason:'cancel'});
  this.heat=null;this.gate=null;for(const dispose of this.disposers)dispose();this.disposers=[];
  this.s.events?.off?.('shutdown',this.onShutdown);
 }
}
