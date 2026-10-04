import {CONSOLE_TUNING} from './FullPortConsoleRules.js';
import {LEARNING_TUNING} from './FullPortLearning.js';
import {worldNow} from './FullPortTime.js';
import {WORLD} from './regions/shared.js';

const MEMORY_KEY='console:decoy-success';
const supported=Object.freeze({pursuit:true,attackPosition:true,planning:Object.freeze(['scare','missiles']),releasedTracking:false});
const validPoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=0&&p.x<=WORLD.width&&p.y>=0&&p.y<=WORLD.height;

/** Planning only. Never assign this point to the real player or a collision body. */
export const perceivedBossBody=scene=>scene.consoleDecoy?.perceivedBody()??scene.player.body;

export default class FullPortConsoleDecoy {
 constructor(scene,rules){
  this.s=scene;this.rules=rules;this.serial=0;this.active=null;this.destroyed=false;
  this.unregister=rules.registerEffect(6,{fire:params=>this.fire(params),availability:()=>this.availability()});
  this.onShutdown=()=>this.destroy();scene.events?.once?.('shutdown',this.onShutdown);
 }
 get learning(){return this.s.encounter?.learning;}
 duration(){
  const memory=this.learning?.memory,now=worldNow(this.s),age=Math.max(0,now-(memory?.last??now));
  // A status read is observational; it never advances or creates learning evidence.
  const successes=(memory?.score?.(MEMORY_KEY)??0)*2**(-age/LEARNING_TUNING.halfLife);
  const t=CONSOLE_TUNING.decoy;return Math.max(t.minMs,t.firstMs-successes*t.stepMs);
 }
 availability(){const remainingMs=Math.max(0,(this.active?.until??0)-worldNow(this.s));return {enabled:!this.destroyed&&!this.active,busy:!!this.active,remainingMs};}
 fire(params={}){
  if(!params||typeof params!=='object'||Array.isArray(params)||Object.keys(params).some(key=>key!=='target'))return false;
  const target=params.target;
  if(!target||typeof target!=='object'||Array.isArray(target))return false;
  if(this.destroyed||this.active||!validPoint(target)||this.s.encounter?.result)return false;
  const point=Object.freeze({x:target.x,y:target.y}),durationMs=this.duration();
  this.active={decoyId:`console-decoy-${++this.serial}`,target:point,durationMs,until:worldNow(this.s)+durationMs,startedOutside:!this.near(this.s.boss?.body,point)};
  this.s.bossTraversal?.cancelApproach?.('decoy started');
  this.rules.emit('decoy-start',{decoyId:this.active.decoyId,target:{...point},durationMs,until:this.active.until});
  return {decoyId:this.active.decoyId,target:{...point},durationMs};
 }
 perceivedBody(){
  const a=this.active;if(!a||this.destroyed||worldNow(this.s)>=a.until)return null;
  const height=this.s.player?.body?.height??70;
  return {center:{x:a.target.x,y:a.target.y-height/2},bottom:a.target.y,velocity:{x:0,y:0},decoyId:a.decoyId};
 }
 near(body,target){return !!body?.center&&Number.isFinite(body.bottom)&&Math.hypot(body.center.x-target.x,body.bottom-target.y)<=CONSOLE_TUNING.decoy.revealRadius;}
 update(){
  const a=this.active;if(!a||this.destroyed)return;
  if(this.s.encounter?.result){this.cancel('encounter-ended');return;}
  if(worldNow(this.s)>=a.until){this.end('expired');return;}
  if(this.s.inspection||this.s.clocks?.worldPaused)return;
  if(this.near(this.s.boss?.body,a.target)&&!this.near(this.s.player?.body,a.target))this.reveal('arrived-empty');
 }
 playerHit(source,context={}){
  // Engine heat and Boss-origin attacks are not evidence of a player's attack.
  const weapon=context.playerAttack===true||context.reflected===true||['turret-hit','吊箱坠落'].includes(source);
  if(this.active&&weapon)this.reveal('player-hit',{weaponSource:source});
 }
 reveal(reason,extra={}){
  const a=this.active;if(!a)return false;
  const learned=reason==='arrived-empty'&&a.startedOutside&&typeof this.learning?.memory?.observe==='function';
  if(learned)this.learning?.memory?.observe?.(MEMORY_KEY,worldNow(this.s),{decoyId:a.decoyId,target:{...a.target},evidence:'arrived-empty'});
  this.rules.emit('decoy-revealed',{decoyId:a.decoyId,target:{...a.target},reason,learned,...extra});
  this.end('revealed');return true;
 }
 end(reason){
  const a=this.active;if(!a)return false;this.active=null;
  this.s.bossTraversal?.cancelApproach?.('decoy ended');
  this.rules.emit('decoy-end',{decoyId:a.decoyId,target:{...a.target},reason});return true;
 }
 cancel(reason='cancel'){return this.end(reason);}
 snapshot(){return {active:!!this.active,...this.active,target:this.active?{...this.active.target}:null,remainingMs:Math.max(0,(this.active?.until??0)-worldNow(this.s)),nextDurationMs:this.duration(),supported};}
 destroy(){if(this.destroyed)return;this.end('shutdown');this.destroyed=true;this.unregister?.();this.s.events?.off?.('shutdown',this.onShutdown);}
}
