// Read-only evidence contract. These limits bound storage, not gameplay or AI choices.
export const PLAYER_PROFILE_TUNING=Object.freeze({halfLife:60000,maxBuckets:64,maxResolvedIds:64,minWeight:.01,maxLabelLength:128});
const finite=Number.isFinite;
const directionOf=action=>/^(?:move|dash)-(left|right|up|down)$/.exec(action)?.[1]??null;
const label=value=>typeof value==='string'&&value.length&&value.length<=PLAYER_PROFILE_TUNING.maxLabelLength?value:
 typeof value==='number'&&finite(value)?String(value):null;
const copy=value=>JSON.parse(JSON.stringify(value));

/** Records already observed events; reading a profile never advances learning or RNG. */
export default class FullPortPlayerProfile {
 constructor(encounter){this.e=encounter;this.buckets=new Map();this.pending=null;this.resolvedIds=new Set();this.destroyed=false;}
 now(){return finite(this.e.clock)?Math.max(0,this.e.clock):0;}
 observable(row){
  const s=this.e.scene;
  // lift-board is logged after the facility grants its travel protection, while
  // the player has actually entered and the same line-of-sight check still applies.
  if(!s||s.inspection||s.gameOver||s.overviewOpen||s.exporting||s.playerLiftInvulnerable&&row.kind!=='lift-board'||s.clocks?.worldPaused||this.e.result||row.previewData||row.observable===false||row.view?.inside===false)return false;
  // Reuse the existing read-only line-of-sight check. No key, target or future route reads.
  return typeof this.e.learning?.visible==='function'&&this.e.learning.visible()===true;
 }
 threat(){
  const p=this.e.pressure;if(!p)return null;
  const slots=[['pressure',p],...['support','prediction','magnetic','shaftJet','anchorSweep','airspace','fracture','overpressure','barrier','skills','arsenal'].map(key=>[key,p[key]])];
  for(const [module,owner] of slots){
   const a=owner?.action;if(!a)continue;
   const skill=label(a.kind)??module,stage=label(a.stage)??'unknown';
   const stageAt=stage==='warning'?(a.warningAt??a.at):stage==='rush'?a.rushAt:stage==='recover'?a.recoverAt:
    stage==='turn'?a.stageAt:stage==='volley'?a.volleyAt:stage==='scan'?a.scanAt:stage==='alert'?a.alertAt:stage==='active'?a.releasedAt:null;
   return {skill,stage,stageAt:finite(stageAt)?stageAt:null,castAt:finite(a.at)?a.at:null};
  }
  if(p.support?.bombs?.length||p.support?.bullets?.length)return {skill:'support',stage:'projectiles',stageAt:null,castAt:null};
  if(p.prediction?.projectile)return {skill:'prediction',stage:'projectile',stageAt:null,castAt:null};
  if(p.magnetic?.flights?.some(f=>f.phase==='shot'||f.phase==='home'))return {skill:'magnetic',stage:'projectiles',stageAt:null,castAt:null};
  if(p.anchorSweep?.flights?.some(f=>!f.harmless&&!f.visualOnly&&!f.hit))return {skill:'anchorSweep',stage:'projectiles',stageAt:null,castAt:null};
  if(p.skills?.fields?.length)return {skill:'scavenger',stage:'field',stageAt:null,castAt:null};
  return null;
 }
 weight(row,now){return row.weight*2**(-Math.max(0,now-row.at)/PLAYER_PROFILE_TUNING.halfLife);}
 add(key,data,{delay=null,sinceCast=null}={}){
  const now=this.now();let row=this.buckets.get(key);
  if(!row){row={...data,count:0,weight:0,at:now,delayWeight:0,delaySum:0,castWeight:0,castSum:0};this.buckets.set(key,row);}
  const decay=2**(-Math.max(0,now-row.at)/PLAYER_PROFILE_TUNING.halfLife);
  row.weight=row.weight*decay+1;row.count=Math.min(Number.MAX_SAFE_INTEGER,row.count+1);row.at=now;
  row.delayWeight*=decay;row.delaySum*=decay;row.castWeight*=decay;row.castSum*=decay;
  if(finite(delay)&&delay>=0){row.delayWeight++;row.delaySum+=delay;}
  if(finite(sinceCast)&&sinceCast>=0){row.castWeight++;row.castSum+=sinceCast;}
  while(this.buckets.size>PLAYER_PROFILE_TUNING.maxBuckets)this.buckets.delete(this.buckets.keys().next().value);
 }
 rememberResolved(id){this.resolvedIds.add(id);while(this.resolvedIds.size>PLAYER_PROFILE_TUNING.maxResolvedIds)this.resolvedIds.delete(this.resolvedIds.values().next().value);}
 resolve(row,outcome){
  const a=this.pending;if(!a||row.attemptId!=null&&String(row.attemptId)!==a.id)return false;
  // A success/hit after the observed guard window cannot be credited to an old F press.
  if(row.kind!=='parry-expired'&&finite(a.until)&&this.now()>a.until){this.pending=null;return false;}
  this.pending=null;this.rememberResolved(a.id);this.add('parry:'+outcome,{type:'parry',outcome});return true;
 }
 observe(row){
  if(this.destroyed||!row||typeof row.kind!=='string')return false;
  // Filter before the full-port visibility ray test: ordinary combat/VFX logs
  // neither sample evidence nor alter the pending guard's state.
  const kind=row.kind;
  if(kind==='defeat'||kind==='victory'){this.pending=null;return false;}
  if(kind==='console-close'&&row.source==='core'&&row.previewData===false){this.pending=null;return false;}
  const action=kind==='learning-evidence'?(label(row.action)??(typeof row.key==='string'&&row.key.startsWith('action:')?row.key.slice(7):null)):null;
  const direction=directionOf(action??'');
  const terminal=kind==='parry-success'||kind==='parry-expired'||kind==='anchor-guard-break'||kind==='player-hit'&&!row.dot&&row.amount>0;
  let type,id;
  if(kind==='lift-board'){type='lift';id=label(row.lift);}
  else if(kind==='turret-player-start'){type='turret';id=label(row.id);}
  else if(kind==='console-open'&&row.source==='core'&&row.previewData===false){type='console';id=label(row.consoleId);this.pending=null;}
  else if(kind==='valve-turn'&&row.source==='dash'){type='valve';id=label(row.valveId);}
  if(!(kind==='parry-attempt'||terminal&&this.pending||kind==='learning-evidence'&&(direction||action==='blink')||type&&id))return false;
  if(!this.observable(row)){this.pending=null;return false;}
  if(kind==='parry-attempt'){
   const id=label(row.attemptId)??`at:${this.now()}`;
   if(this.resolvedIds.has(id)||this.pending?.id===id)return false;
   const until=finite(row.until)?row.until:finite(this.e.parryUntil)?this.e.parryUntil:null;
   this.pending={id,startedAt:this.now(),until};return true;
  }
  if(kind==='parry-success')return this.resolve(row,'success');
  if(terminal)return this.resolve(row,'failure');
  if(kind==='learning-evidence'){
   const threat=this.threat();
   if(direction&&threat){this.add('escape:'+direction,{type:'escape',direction});return true;}
   if(action==='blink'){
    const current=threat??{skill:'none',stage:'idle',stageAt:null,castAt:null},now=this.now();
    this.add(`blink:${current.skill}:${current.stage}`,{type:'blink',skill:current.skill,stage:current.stage},
     {delay:finite(current.stageAt)?now-current.stageAt:null,sinceCast:finite(current.castAt)?now-current.castAt:null});return true;
   }
   return false;
  }
  if(type&&id){this.add(`facility:${type}:${id}`,{type:'facility',facility:type,id});return true;}
  return false;
 }
 snapshot(){
  const now=this.now(),rows=[...this.buckets.values()].map(row=>({...row,effectiveSamples:this.weight(row,now)}))
   .filter(row=>row.effectiveSamples>=PLAYER_PROFILE_TUNING.minWeight);
  const total=list=>list.reduce((sum,row)=>sum+row.effectiveSamples,0),count=list=>list.reduce((sum,row)=>sum+row.count,0);
  const escape=rows.filter(row=>row.type==='escape'),blink=rows.filter(row=>row.type==='blink'),facilities=rows.filter(row=>row.type==='facility'),parry=rows.filter(row=>row.type==='parry');
  const escapeTotal=total(escape),facilityTotal=total(facilities),resolved=total(parry),successes=total(parry.filter(row=>row.outcome==='success')),failures=total(parry.filter(row=>row.outcome==='failure'));
  const best=list=>[...list].sort((a,b)=>b.effectiveSamples-a.effectiveSamples)[0]??null;
  const preferredEscape=best(escape),preferredFacility=best(facilities);
  return copy({worldMs:now,halfLifeMs:PLAYER_PROFILE_TUNING.halfLife,source:'observed-events',destroyed:this.destroyed,
   escape:{status:escapeTotal?'known':'unknown',preferred:preferredEscape?.direction??null,effectiveSamples:escapeTotal,
    directions:Object.fromEntries(['left','right','up','down'].map(direction=>{const row=escape.find(value=>value.direction===direction);return [direction,{count:row?.count??0,effectiveSamples:row?.effectiveSamples??0,share:escapeTotal?(row?.effectiveSamples??0)/escapeTotal:0}];}))},
   blink:{status:blink.length?'known':'unknown',count:count(blink),effectiveSamples:total(blink),stages:blink.map(row=>({skill:row.skill,stage:row.stage,count:row.count,effectiveSamples:row.effectiveSamples,
    meanStageDelayMs:row.delayWeight?row.delaySum/row.delayWeight:null,meanSinceCastMs:row.castWeight?row.castSum/row.castWeight:null}))},
   facilities:{status:facilityTotal?'known':'unknown',preferred:preferredFacility?{type:preferredFacility.facility,id:preferredFacility.id}:null,effectiveSamples:facilityTotal,
    items:facilities.map(row=>({type:row.facility,id:row.id,count:row.count,effectiveSamples:row.effectiveSamples,share:facilityTotal?row.effectiveSamples/facilityTotal:0}))},
   parry:{status:resolved?'known':'unknown',successRate:resolved?successes/resolved:null,effectiveResolved:resolved,effectiveSuccesses:successes,effectiveFailures:failures,
    resolved:count(parry),successes:count(parry.filter(row=>row.outcome==='success')),failures:count(parry.filter(row=>row.outcome==='failure')),
    pending:this.pending?{attemptId:this.pending.id,startedAt:this.pending.startedAt,until:this.pending.until,active:!finite(this.pending.until)||now<=this.pending.until}:null}});
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;this.pending=null;this.buckets.clear();this.resolvedIds.clear();}
}
