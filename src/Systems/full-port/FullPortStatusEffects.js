/** World-clock status effects. Visuals subscribe to event snapshots. */
export default class FullPortStatusEffects {
 constructor(encounter){this.e=encounter;this.burns=new Map();this.slows=new Map();this.released=new Set();this.destroyed=false;this.shutdown=()=>this.destroy('shutdown');encounter.scene?.events?.once?.('shutdown',this.shutdown);}
 emit(kind,data){this.e.scene?.events?.emit?.(`player-status-${kind}`,{...data});}
 applyBurn({castId,source='灼烧',dps=50,duration=4000,interval=250,cap=300}){
  if(this.destroyed||this.e.result||!Number.isFinite(dps)||dps<0||!Number.isFinite(duration)||duration<=0||!Number.isFinite(interval)||interval<=0||!Number.isFinite(cap)||cap<0||castId==null)return false;
  const now=this.e.clock,old=this.burns.get(castId);
  if(old){old.until=now+duration;return true;}
  const burn={castId,source,dps,interval,cap,until:now+duration,nextTick:now+interval};this.burns.set(castId,burn);
  this.emit('burn',{castId,source,state:'start',durationMs:duration});return true;
 }
 applySlow({key,amount=.5,duration=2000}){
  if(this.destroyed||this.e.result||key==null||!Number.isFinite(amount)||!Number.isFinite(duration)||duration<=0)return false;
  const old=this.slows.get(key),now=this.e.clock,remaining=old?old.amount*Math.max(0,(old.until-now)/old.duration):0;
  const slow={key,amount:Math.max(remaining,Math.min(1,Math.max(0,amount))),duration,at:now,until:now+duration};this.slows.set(key,slow);
  if(!old)this.emit('slow',{key,state:'start',durationMs:duration,amount:slow.amount});return true;
 }
 get movementMultiplier(){let amount=0;for(const s of this.slows.values())amount=Math.max(amount,s.amount*Math.max(0,Math.min(1,(s.until-this.e.clock)/s.duration)));return 1-amount;}
 get regenBlocked(){return this.burns.size>0;}
 hasCast(id){return this.burns.has(id);}
 releaseCast(id){if(this.hasCast(id))this.released.add(id);else this.e.damage?.clearCast(id);}
 endBurn(burn,reason){if(this.burns.get(burn.castId)!==burn)return;this.burns.delete(burn.castId);if(this.released.delete(burn.castId))this.e.damage?.clearCast(burn.castId);this.emit('burn',{castId:burn.castId,source:burn.source,state:'end',durationMs:0,reason});}
 update(delta,clock=this.e.clock){
  if(this.destroyed)return;if(this.e.result||this.e.damage?.hp<=0){this.destroy('death');return;}
  for(const b of [...this.burns.values()]){
   while(b.nextTick<=clock&&b.nextTick<=b.until){
    b.nextTick+=b.interval;this.e.hurt(b.source,{amount:b.dps*b.interval/1000,cap:b.cap,castId:b.castId,dot:true});
    if(this.destroyed||this.e.result||this.burns.get(b.castId)!==b)return;
   }
   if(clock>=b.until)this.endBurn(b,'expired');
  }
  for(const [key,s] of this.slows)if(clock>=s.until){this.slows.delete(key);this.emit('slow',{key,state:'end',durationMs:0,amount:0,reason:'expired'});}
 }
 destroy(reason='reset'){
  if(this.destroyed)return;this.destroyed=true;this.e.scene?.events?.off?.('shutdown',this.shutdown);
  for(const b of [...this.burns.values()]){this.released.add(b.castId);this.endBurn(b,reason);}
  for(const [key] of this.slows)this.emit('slow',{key,state:'end',durationMs:0,amount:0,reason});
  this.slows.clear();this.released.clear();
 }
}
