import {CONSOLE_TUNING} from './FullPortConsoleRules.js';
import {WORLD} from './FullPortLayout.js';
import {worldNow} from './FullPortTime.js';

export const validConsolePoint=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=WORLD.width&&p.y>=0&&p.y<=WORLD.height;
export function consolePlatformLine(from,to){
 if(!validConsolePoint(from)||!validConsolePoint(to))return null;
 const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy),t=CONSOLE_TUNING.platform;
 if(!length||Math.abs(dy)>Math.abs(dx)*Math.tan(t.maxAngle)+1e-7)return null;
 const ratio=Math.min(1,t.maxLength/length);
 return {from:{...from},to:{x:from.x+dx*ratio,y:from.y+dy*ratio},clipped:ratio<1};
}

/** World rules only. Presentation subscribes to events, never owns collision. */
export default class FullPortConsoleSkyEffects {
 constructor(scene,rules){this.s=scene;this.rules=rules;this.orbital=null;this.platforms=[];this.nextId=0;this.disposers=[];this.destroyed=false;}
 register(){
  this.disposers.push(this.rules.registerEffect('orbital',{availability:()=>({enabled:!this.orbital,remainingMs:this.orbital?Math.max(0,this.orbital.until-worldNow(this.s)):0}),fire:params=>this.fireOrbital(params)}));
  this.disposers.push(this.rules.registerEffect('platform',{availability:()=>{const active=this.platformSurfaces();return {enabled:active.length<CONSOLE_TUNING.platform.maxCount,remainingMs:active.length>=CONSOLE_TUNING.platform.maxCount?Math.min(...active.map(p=>p.until-worldNow(this.s))):0};},fire:params=>this.firePlatform(params)}));
  return this;
 }
 fireOrbital(params={}){
  if(this.destroyed||this.orbital||!validConsolePoint(params.target)||Object.keys(params).some(k=>k!=='target'))return false;
  const commandId='console-orbital-'+(++this.nextId),target={x:params.target.x,y:params.target.y},t=CONSOLE_TUNING.orbital;
  this.orbital={commandId,target,radius:t.radius,warningMs:t.warningMs,until:worldNow(this.s)+t.warningMs};
  this.rules.emit('console-orbital-lock',{commandId,target:{...target},radius:t.radius,warningMs:t.warningMs});
  return {commandId,target:{...target},radius:t.radius,warningMs:t.warningMs};
 }
 orbitalHazards(){return this.orbital?[{...this.orbital,target:{...this.orbital.target}}]:[];}
 firePlatform(params={}){
  if(this.destroyed||this.rules.rage||Object.keys(params).some(k=>!['from','to'].includes(k))||this.platformSurfaces().length>=CONSOLE_TUNING.platform.maxCount)return false;
  const line=consolePlatformLine(params.from,params.to);if(!line)return false;
  const platformId='console-platform-'+(++this.nextId),durationMs=CONSOLE_TUNING.platform.durationMs;
  const row={id:platformId,platformId,x1:line.from.x,y1:line.from.y,x2:line.to.x,y2:line.to.y,until:worldNow(this.s)+durationMs};
  this.platforms.push(row);
  const result={platformId,...line,durationMs};this.rules.emit('console-platform-create',result);return result;
 }
 platformSurfaces(){const now=worldNow(this.s);return this.platforms.filter(p=>p.until>now).map(p=>({...p}));}
 update(){
  const s=this.s,e=s.encounter;if(this.destroyed||s.clocks?.worldPaused||s.inspection)return;
  if(e?.result){this.clear('encounter');return;}
  const now=worldNow(s),a=this.orbital;
  if(a&&now>=a.until){
   this.orbital=null;const b=s.boss?.body,hit=e?.energy?.canAttack!==false&&!!s.boss?.active&&b?.enable!==false&&!!b&&b.x+b.width>=a.target.x-a.radius&&b.x<=a.target.x+a.radius;
   this.rules.emit('console-orbital-strike',{commandId:a.commandId,target:{...a.target},radius:a.radius,hitBoss:hit});
   if(hit){
    e.environmentHit('console-orbital',{commandId:a.commandId,playerAttack:true});e.interruptBoss('console-orbital',0,{commandId:a.commandId,playerAttack:true});
    const removedEnergy=e.energy.consumePrimaryFraction(CONSOLE_TUNING.orbital.energyFraction,'console-orbital');
    e.handleEnergyEvents(e.energy.drainEvents());
    this.rules.emit('console-orbital-hit',{commandId:a.commandId,x:b.center.x,y:b.center.y,removedEnergy});
   }
   this.rules.emit('console-orbital-end',{commandId:a.commandId,reason:'complete'});
  }
  for(const p of [...this.platforms])if(now>=p.until){this.platforms.splice(this.platforms.indexOf(p),1);this.rules.emit('console-platform-end',{platformId:p.platformId,reason:'expired'});}
 }
 clear(reason){
  if(this.orbital)this.rules.emit('console-orbital-end',{commandId:this.orbital.commandId,reason});this.orbital=null;
  for(const p of this.platforms)this.rules.emit('console-platform-end',{platformId:p.platformId,reason});this.platforms=[];
 }
 destroy(){if(this.destroyed)return;this.clear('shutdown');for(const dispose of this.disposers)dispose();this.disposers=[];this.destroyed=true;}
}
