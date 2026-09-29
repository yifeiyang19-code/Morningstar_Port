import VfxAssetPackage from './VfxAssetPackage.js';
const PACKAGE='skill.scavenger',FLARE='signal-flare-loop',SMOKE='signal-smoke-puff';
export const SIGNAL={flightMs:500,holdMs:1000,fadeMs:1200,maxPuffs:24,spacing:90,depth:448};
export function cloudAnchor(s){const b=s.player.body;return {x:b.center.x,y:b.top-1000};}
export function signalPoint(origin,target,elapsed,duration=SIGNAL.flightMs){const t=Math.max(0,Math.min(1,elapsed/duration)),end=typeof target==='number'?{x:origin.x,y:target}:target;return {x:origin.x+(end.x-origin.x)*t*t,y:origin.y+(end.y-origin.y)*t*t};}
/** A visual flight only. Core launch/search events remain authoritative for skill timing. */
export default class ScavengerSignal {
 static preload(s){VfxAssetPackage.preload(s,PACKAGE,'assets/vfx/skills/scavenger');}
 constructor(s,vfx){this.s=s;this.vfx=vfx;this.assets=new VfxAssetPackage(s,PACKAGE);this.ended=new Set();}
 play(type,p){
  if(type==='call'){this.clear();this.ended.delete(p.castId);return;}
  if(type==='cancel'||type==='field-end'){if(this.state?.id===p.castId)this.clear();this.ended.add(p.castId);return;}
  if(type==='search-start'&&this.state?.id===p.castId){this.state.arrived=true;this.state.flare.setVisible(false);return;}
  if(type!=='launch'||this.state?.id===p.castId||this.ended.has(p.castId))return;
  this.clear();const call=this.vfx.scavengerCall,origin=call?.muzzleAt?.(4)??p.origin;
  if(!origin||!Number.isFinite(origin.x)||!Number.isFinite(origin.y))return;
  const anchor=cloudAnchor(this.s),top=anchor.y+250,duration=p.signalMs>0?p.signalMs:SIGNAL.flightMs;
  const count=Math.min(SIGNAL.maxPuffs,Math.max(4,Math.ceil(Math.abs(top-origin.y)/SIGNAL.spacing)));
  this.state={id:p.castId,at:p.at,origin:{...origin},top,target:{x:anchor.x,y:top},duration,count,next:1,puffs:[],arrived:false,flare:this.assets.create(FLARE,origin.x,origin.y,SIGNAL.depth+1),capture:!!call?.recording};
  this.render(p.at);
 }
 render(now){
  const q=this.state;if(!q)return;const age=Math.max(0,now-q.at),end=Math.min(age,q.duration);
  if(!q.arrived&&age<=q.duration){const anchor=cloudAnchor(this.s);q.target={x:anchor.x,y:anchor.y+250};q.top=q.target.y;}
  while(q.next<=q.count){const u=q.next/(q.count+1),born=q.duration*Math.sqrt(u);if(born>end)break;
   const phase=u*Math.PI*6,x=q.origin.x+(q.target.x-q.origin.x)*u+Math.sin(phase)*18,y=q.origin.y+(q.target.y-q.origin.y)*u;
   q.puffs.push({born:q.at+born,x,y,phase,sprite:this.assets.create(SMOKE,x,y,SIGNAL.depth)});q.next++;
  }
  const point=signalPoint(q.origin,q.target,age,q.duration);this.assets.sample(q.flare,FLARE,age);q.flare.setPosition(point.x,point.y).setVisible(!q.arrived&&age<q.duration);
  for(const puff of q.puffs){const elapsed=Math.max(0,now-puff.born),fade=Math.max(0,Math.min(1,(elapsed-SIGNAL.holdMs)/SIGNAL.fadeMs));
   this.assets.sample(puff.sprite,SMOKE,fade*(SIGNAL.fadeMs-1));puff.sprite.setPosition(puff.x+Math.sin(puff.phase)*elapsed*.009,puff.y-elapsed*.006).setAlpha(.9*(1-fade)).setVisible(fade<1);
  }
  if(q.capture){for(const [key,at] of [['launch',45],['flight',300],['residue',850]])if(age>=at&&!q[key+'Saved']){q[key+'Saved']=true;this.vfx.scavengerCall.captureFrame('scavenger-signal-'+key+'.png');}}
  if(age>q.duration+SIGNAL.holdMs+SIGNAL.fadeMs)this.clear();
 }
 update(){
  const s=this.s,now=s.encounter.clock;if(s.inspection||s.encounter.result||now<(this.lastClock??now)){this.clear();this.lastClock=now;return;}this.lastClock=now;
  const q=this.state;if(!q)return;const action=s.encounter.pressure.skills.action;
  if(action?.id===q.id){for(const sprite of action.cue?.trail||[])sprite.setVisible(false);if(action.stage==='warning')action.cue?.flare?.setVisible(false);}
  this.render(now);
 }
 clear(){const q=this.state;if(q){q.flare.destroy();q.puffs.forEach(p=>p.sprite.destroy());this.ended.add(q.id);}this.state=null;while(this.ended.size>32)this.ended.delete(this.ended.values().next().value);}
 destroy(){this.clear();this.ended.clear();}
}


