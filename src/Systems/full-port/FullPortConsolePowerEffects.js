import {worldNow} from './FullPortTime.js';
import {CONSOLE_TUNING} from './FullPortConsoleRules.js';
import {AUTO_TURRET} from './FullPortPlayerTurret.js';

export const CONSOLE_POWER_ROUTES=Object.freeze(['g','lifts','shuttle']);
const busy=(remainingMs=0)=>({enabled:false,status:'busy',remainingMs:Math.max(0,remainingMs)});
const ready=()=>({enabled:true,status:'ready',remainingMs:0});
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const tap=params=>record(params)&&Object.keys(params).length===0;
const turretFree=t=>!!t?.model&&!t.model.owner&&t.model.state!=='linking'&&!(t.model.remaining>0)&&Number.isFinite(t.x)&&Number.isFinite(t.roof);

function selectedRoutes(params){
 if(!record(params)||Object.keys(params).some(key=>key!=='routes'))return null;
 if(!Object.hasOwn(params,'routes'))return [...CONSOLE_POWER_ROUTES];
 if(!Array.isArray(params.routes)||!params.routes.length||params.routes.some(route=>!CONSOLE_POWER_ROUTES.includes(route)))return null;
 const selected=new Set(params.routes);return CONSOLE_POWER_ROUTES.filter(route=>selected.has(route));
}

/** Numeric console commands reuse existing devices. UI/input remain separate. */
export default class FullPortConsolePowerEffects {
 constructor(scene,rules){
  this.s=scene;this.rules=rules;this.disposers=[];this.destroyed=false;
  this.onShutdown=()=>this.destroy();scene.events?.once('shutdown',this.onShutdown);
 }
 get encounter(){return this.s.encounter;}
 get facilities(){return this.s.facilities;}
 live(){return !this.destroyed&&!this.rules.destroyed&&!this.s.inspection&&!this.s.gameOver&&!this.encounter?.result&&!!this.encounter;}
 register(){
  if(this.destroyed||this.disposers.length)return this;
  for(const [key,availability,fire] of [
   [1,params=>this.turretState(params),params=>this.startTurret(params)],
   [2,params=>this.empState(params),params=>this.pulseBoss(params)],
   [3,params=>this.powerState(params),params=>this.powerPort(params)]
  ])this.disposers.push(this.rules.registerEffect(key,{availability,fire}));
  return this;
 }
 turretState(params={}){
  const f=this.facilities,b=this.s.boss?.body?.center;
  if(!this.live()||!tap(params)||!f?.playerTurret||typeof f.startValveTurret!=='function'||!Number.isFinite(b?.x)||!Number.isFinite(b?.y))return busy();
  const turrets=f.turrets??[];if(turrets.some(turretFree))return ready();
  const now=worldNow(this.s),leases=turrets.flatMap(t=>[t.playerUntil,t.powerUntil]).filter(until=>Number.isFinite(until)&&until>now);
  return busy(leases.length?Math.min(...leases)-now:0);
 }
 startTurret(params={}){
  if(!this.turretState(params).enabled)return false;
  const f=this.facilities,id=f.startValveTurret();if(id===null||id===undefined||id===false)return false;
  const t=f.turrets.find(t=>t.id===id),until=t?.playerUntil;
  return {turretId:id,durationMs:Number.isFinite(until)?Math.max(0,until-worldNow(this.s)):AUTO_TURRET.durationMs};
 }
 empState(params={}){
  const e=this.encounter;
  if(!this.live()||!tap(params)||!e.energy?.canAttack||typeof e.interruptBoss!=='function'||typeof e.environmentHit!=='function')return busy();
  const remaining=Math.max(0,(e.stunUntil||0)-worldNow(this.s));return remaining?busy(remaining):ready();
 }
 pulseBoss(params={}){
  if(!this.empState(params).enabled)return false;
  const e=this.encounter,t=CONSOLE_TUNING.emp,stunMs=t.stunMs*(this.rules.rage?t.rageFactor:1);
  const context={consoleId:this.rules.consoleId,playerAttack:true};
  if(!e.interruptBoss('console-emp',stunMs,context))return false;
  if(!e.environmentHit('console-emp',context))return false;
  return {stunMs};
 }
 powerState(params={}){
  const routes=selectedRoutes(params),f=this.facilities;
  if(!this.live()||this.rules.rage||!routes||typeof f?.consolePowerState!=='function'||typeof f?.startConsolePower!=='function')return busy();
  return f.consolePowerState(routes);
 }
 powerPort(params={}){
  if(!this.powerState(params).enabled)return false;
  const result=this.facilities.startConsolePower(selectedRoutes(params));if(!result)return false;
  return {routes:[...result.routes],durationMs:result.durationMs};
 }
 // Device lifetimes already advance on the world clock. Reading availability
 // must never extend leases, restart devices, or advance a second timer.
 update(){}
 destroy(){
  if(this.destroyed)return;this.destroyed=true;
  for(const dispose of this.disposers)dispose();this.disposers=[];
  this.s.events?.off?.('shutdown',this.onShutdown);
 }
}
