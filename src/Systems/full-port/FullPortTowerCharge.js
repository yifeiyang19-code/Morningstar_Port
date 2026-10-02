import TowerChargeState,{TOWER_TUNING} from './TowerChargeState.js';
import FullPortGlobalEMP from './FullPortGlobalEMP.js';
import {LIFT_PIXEL_SCALE} from './LiftPresentation.js';

export function initialTowerDirection(spec,index){
 const left=spec.centerX-spec.minCenterX,right=spec.maxCenterX-spec.centerX;
 const clearance=(spec.maxCenterX-spec.minCenterX)*TOWER_TUNING.initialDirectionClearanceFraction;
 const preferred=index%2?-1:1;
 return (preferred>0?right:left)>=clearance?preferred:(left>=right?-1:1);
}
export function towerPlatformColor(state,charge){
 const empty=0xa6bac4,full=0x57e6c8;
 if(state==='charged')return full;
 if(state==='charging')return 0xa18ae8;
 if(state!=='decaying')return empty;
 const blend=(shift)=>Math.round(((empty>>shift)&255)*(1-charge)+((full>>shift)&255)*charge);
 return (blend(16)<<16)|(blend(8)<<8)|blend(0);
}

// The authored geometry stays under map-east/map-art ownership. This adapter
// moves the same surface used by collision and navigation, never a visual copy.
export function advanceTowerPlatform(p,distance){
 const min=p.minCenterX-p.width/2,max=p.maxCenterX-p.width/2,span=max-min;
 if(span<=0||!p.motionEnabled||distance<=0)return p.x;
 const phase=p.direction>0?p.x-min:2*span-(p.x-min);
 const wrapped=((phase+distance)%(2*span)+2*span)%(2*span);
 p.direction=wrapped<span?1:-1;
 p.x=min+(wrapped<=span?wrapped:2*span-wrapped);return p.x;
}
const overlaps=(a,b)=>a.x<b[0]+b[2]&&a.x+a.width>b[0]&&a.y<b[1]+b[3]&&a.y+a.height>b[1];

export default class FullPortTowerCharge {
 constructor(s){
  this.s=s;this.e=s.encounter;this.lastClock=this.e.clock;this.riderId=null;this.dropUntil=0;this.dropPlatformId=null;this.jumpBoost=null;this.destroyed=false;
  this.globalEMP=new FullPortGlobalEMP(s);
  this.platforms=(s.layout.eastFloatingPlatforms||[]).map((spec,i)=>{
   const surface=s.layout.platforms.find(r=>r.id===spec.surfaceId),obj=s.arena.bindings.get(spec.surfaceId),values=s.arena.rectBindings.get(spec.surfaceId);
   if(!surface||!obj||!values)throw new Error('Missing tower collision surface '+spec.key);
   obj.towerPlatformKey=spec.key;
   const p={...spec,surface,obj,values,x:surface.x,y:surface.y,width:surface.w,height:surface.h,direction:initialTowerDirection(spec,i),motionEnabled:false};
   // Preserve the approved greybox while dedicated effects consume the events.
   p.sprite=s.add.rectangle(p.x,p.y,p.width,p.height,0xa6bac4).setOrigin(0).setDepth(24);
   p.motionEnabled=this.motionAllowed(p);return p;
  });
  const ids=new Set(this.platforms.map(p=>p.surfaceId));
  s.layout.art=s.layout.art.filter(o=>!ids.has(o.id));
  s.art.invalidate();s.art.makeOverview();
  this.model=new TowerChargeState(this.platforms.map(p=>p.key),{emit:(name,data,at)=>this.emit(name,data,at)});
  const world=s.physics.world;this.onStep=dt=>this.step(dt);world.on('worldstep',this.onStep);
  s.events.once('shutdown',()=>{world.off('worldstep',this.onStep);this.destroy();});
 }
 emit(name,data,worldMs=this.e.clock){
  const payload={...data,worldMs,uiMs:this.s.clocks?.uiNow??this.s.time.now};
  this.e.log(name,payload);this.s.events.emit(name,payload);
  if(name==='tower-emp-fired')this.globalEMP.start(payload);
 }
 motionAllowed(p){
  const left=p.minCenterX-p.width/2,right=p.maxCenterX+p.width/2;
  // Read the actual door geometry: P1 must not travel through the old lift.
  return !(this.s.facilities?.lifts||[]).some(l=>{
   const g=l.view?.g;if(!g)return true;
   const h=(g.floor-g.top)*LIFT_PIXEL_SCALE;
   return l.ys.some(y=>p.y+p.height>y-h&&p.y<y&&left<l.x+l.w&&right>l.x);
  });
 }
 standingPlatform(){
  const b=this.s.player?.body;if(!b?.enable||b.velocity.y<-20||this.s.playerLiftInvulnerable||this.s.playerController.directionalDash.isDashing||this.s.playerController.blinkAbility.isBlinking)return null;
  return this.platforms.find(p=>!this.ignoresPlatform(p.obj)&&b.center.x>=p.x&&b.center.x<=p.x+p.width&&Math.abs(b.bottom-p.y)<=TOWER_TUNING.footTolerance&&(b.blocked.down||b.touching.down))||null;
 }
 step(dt){
  const s=this.s,b=s.player?.body;if(this.destroyed||!b||!Number.isFinite(dt)||s.overviewOpen||s.exporting||this.e.result)return;
  const rider=this.standingPlatform();this.riderId=rider?.key??null;
  for(const p of this.platforms){
   p.motionEnabled=this.motionAllowed(p);const old=p.x;advanceTowerPlatform(p,this.model.speed*dt);const dx=p.x-old;
   p.surface.x=p.x;p.values[0]=p.x;p.obj.setPosition(p.x+p.width/2,p.y+p.height/2);p.obj.body.updateFromGameObject();p.sprite.x=p.x;
   if(rider===p&&dx){
    const next={x:b.x+dx,y:b.y,width:b.width,height:b.height};
    if(!s.arena.solidRects.some(r=>overlaps(next,r))){b.position.x+=dx;b.updateCenter();}
    else this.riderId=null;
   }
  }
 }
 handleInput(){
  if(!this.s.inputState?.dashTap.S||this.s.liftInputActive||!this.riderId)return;
  this.dropPlatformId=this.riderId;this.dropUntil=this.e.clock+TOWER_TUNING.dropThroughMs;this.riderId=null;
  const b=this.s.player.body;b.setVelocityY(150);b.position.y+=TOWER_TUNING.footTolerance+1;b.updateCenter();b.blocked.down=b.touching.down=false;
 }
 ignoresPlatform(obj){return !!obj?.towerPlatformKey&&obj.towerPlatformKey===this.dropPlatformId&&this.e.clock<this.dropUntil;}
 collect(p){
  if(!p||!this.model.touch(p.key))return false;
  this.jumpBoost={cycleId:this.model.cycleId,platformId:p.key,chargeSerial:this.model.platforms.get(p.key).chargeSerial};
  this.emit('tower-jump-ready',{cycleId:this.model.cycleId,platformId:p.key,x:this.s.player.body.center.x,y:p.y});
  return true;
 }
 jumpPower(basePower,launch=p=>p){
  if(!Number.isFinite(basePower)||basePower>=0)return basePower;
  // Pickup can happen on the landing/jump frame before Scene.update advances
  // the tower. Store it on the player, so walking off cannot lose the benefit.
  this.collect(this.standingPlatform());
  const boost=this.jumpBoost;if(!boost)return launch(basePower);this.jumpBoost=null;
  const power=launch(basePower*TOWER_TUNING.jumpVelocityMultiplier);
  this.emit('tower-platform-boost',{cycleId:boost.cycleId,platformId:boost.platformId,x:this.s.player.body.center.x,y:this.s.player.body.bottom,jumpVelocity:power});
  return power;
 }
 update(){
  if(this.destroyed)return;
  const dt=Math.max(0,this.e.clock-this.lastClock);this.lastClock=this.e.clock;this.model.advance(dt);
  const rider=this.standingPlatform();this.riderId=rider?.key??null;this.collect(rider);
  for(const p of this.platforms){
   const q=this.model.platforms.get(p.key);
   p.sprite.setFillStyle(towerPlatformColor(q.state,q.charge));
   p.sprite.setAlpha(q.state==='charging'?.7+.3*Math.sin(this.e.clock*.008)**2:1);
  }
  this.globalEMP.update();
 }
 snapshot(){
  return {clock:this.model.clock,progress:this.model.progress,capacity:TOWER_TUNING.capacity,speed:this.model.speed,readyAt:this.model.readyAt,cooldownUntil:this.model.cooldownUntil,nextChargeAt:this.model.nextChargeAt,cycleId:this.model.cycleId,riderId:this.riderId,dropUntil:this.dropUntil,boostPending:!!this.jumpBoost,boostSource:this.jumpBoost?{...this.jumpBoost}:null,
   platforms:this.platforms.map(p=>({...this.model.platforms.get(p.key),phase:this.model.platforms.get(p.key).state,key:p.key,x:p.x,y:p.y,width:p.width,height:p.height,direction:p.direction,motionEnabled:p.motionEnabled,minCenterX:p.minCenterX,maxCenterX:p.maxCenterX,bodyX:p.obj.body.x,surfaceX:p.surface.x,navX:p.values[0]}))};
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;this.globalEMP.destroy();for(const p of this.platforms)p.sprite.destroy();this.riderId=null;this.jumpBoost=null;}
}
