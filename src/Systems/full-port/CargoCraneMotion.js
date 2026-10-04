// Shared C1/C2 mechanics authorized 2026-09-29. Visuals and contact share this rigid transform.
export const CRANE_RELEASE_SECONDS=15;
export function cranePoint(c,x,y){const a=c.angle;return [c.x-40+Math.cos(a)*x-Math.sin(a)*y,c.cy+Math.sin(a)*x+Math.cos(a)*y];}
export function craneSurface(c,x){const [ax,ay]=cranePoint(c,40,c.standY??20),[bx,by]=cranePoint(c,40+c.loadW,c.standY??20);return {left:ax,right:bx,y:ay+(x-ax)*(by-ay)/(bx-ax)};}
export function craneCanOperate(c,standing,held,clock,hurtUntil){return c.phase==='suspended'&&standing&&held&&clock>=hurtUntil;}
export function advanceCraneProgress(c,dt,eligible){if(c.phase!=='suspended'||!eligible)return false;c.progress=Math.min(CRANE_RELEASE_SECONDS,c.progress+dt);return c.progress>=CRANE_RELEASE_SECONDS-1e-8;}
export function clippedCraneFall(c,dt,rects){
 const vy=c.vy+1150*dt,next=c.y+vy*dt,oldBottom=c.y+c.loadH;
 const floor=rects.filter(r=>r!==c.values&&r[0]<c.fallX+c.loadW&&r[0]+r[2]>c.fallX&&r[1]>=oldBottom-1&&r[1]<=next+c.loadH).reduce((y,r)=>Math.min(y,r[1]),Infinity);
 const y=Number.isFinite(floor)?floor-c.loadH:next;
 return {vy,y,landed:Number.isFinite(floor),floor,swept:{x:c.fallX,y:c.y,width:c.loadW,height:y-c.y+c.loadH}};
}
export function craneSweepHits(a,b){return b.x<a.x+a.width&&b.x+b.width>a.x&&b.y<a.y+a.height&&b.y+b.height>a.y;}
export default class CargoCraneMotion{
 constructor(f,c){
  this.f=f;this.s=f.s;this.c=c;this.contact=false;this.clock=f.e.clock/1000;this.samples=[];this.stats={maxContactError:0,contacts:0,jumpDepartures:0,relands:0,interruptions:0};
  c.cy=c.clawY;c.standY=c.id==='C2'?0:20;this.cables=[];c.releaseSeconds=CRANE_RELEASE_SECONDS;c.body.body.enable=false;
  const world=this.s.physics.world;this.onStep=dt=>this.step(dt);world.on('worldstep',this.onStep);this.s.events.once('shutdown',()=>world.off('worldstep',this.onStep));
 }
 point(x,y){return cranePoint(this.c,x,y);}
 standing(){const b=this.s.player.body,r=craneSurface(this.c,b.center.x);return this.contact&&b.center.x>=r.left&&b.center.x<=r.right&&Math.abs(b.bottom-r.y)<5&&b.velocity.y>=-20;}
 operating(){const e=this.f.e;return craneCanOperate(this.c,this.standing(),e.keyE.isDown,e.clock,e.hurtUntil);}
 step(dt){
  const s=this.s,c=this.c,b=s.player.body,f=this.f;
  if(s.exporting||s.overviewOpen||f.e.result||!Number.isFinite(dt))return;
  const old={...c},prevX=b.prev.x+b.halfWidth,prevBottom=b.prev.y+b.height,prevSurface=craneSurface(old,prevX);
  this.clock+=dt;c.x=c.loadX+Math.sin(this.clock*1.4)*130+Math.sin(this.clock*2.7)*32;c.cy=c.clawY+Math.sin(this.clock*2.8)*20;c.angle=Math.sin(this.clock*1.4)*.13;
  const airborne=!b.enable||b.velocity.y<-20||s.playerController.directionalDash.isDashing||s.playerController.blinkAbility.isBlinking;
  const teleported=Math.abs(b.center.x-prevX)>180||Math.abs(b.bottom-prevBottom)>220;
  let carry=this.contact&&!airborne&&!teleported&&Math.abs(prevBottom-prevSurface.y)<24&&prevX>=prevSurface.left&&prevX<=prevSurface.right;
  if(this.contact&&airborne){this.stats.jumpDepartures++;this.wasAirborne=true;}
  this.contact=false;
  if(carry){
   const [ox]=cranePoint(old,40,old.standY??20),u=(b.center.x-ox)/Math.cos(old.angle);
   const [nx]=cranePoint(c,40+u,c.standY);b.position.x+=nx-b.center.x+Math.sin(c.angle)*190*dt;b.updateCenter();
  }
  const line=craneSurface(c,b.center.x),within=b.center.x>=line.left&&b.center.x<=line.right;
  const crossed=prevX>=prevSurface.left-12&&prevX<=prevSurface.right+12&&prevBottom<=prevSurface.y+8&&b.bottom>=line.y-3&&b.bottom<=line.y+100;
  if(!airborne&&!teleported&&within&&(carry||crossed)){
   const blocked=s.arena.solidRects.some(([x,y,w,h])=>b.right-2>x&&b.left+2<x+w&&line.y-2>y&&line.y-b.height+2<y+h);
   if(!blocked){b.position.y=line.y-b.height;b.updateCenter();b.setVelocityY(0);b.blocked.down=b.touching.down=true;b.blocked.none=b.touching.none=false;s.jumpCount=0;this.contact=true;this.stats.contacts++;this.stats.maxContactError=Math.max(this.stats.maxContactError,Math.abs(b.bottom-line.y));if(this.wasAirborne){this.stats.relands++;this.wasAirborne=false;}}
  }
  // Grounding elsewhere ends a jump attempt; later review positioning is not a relanding.
  if(!this.contact&&b.blocked.down)this.wasAirborne=false;
  const working=this.operating();if(this.wasWorking&&!working&&c.phase==='suspended')this.stats.interruptions++;this.wasWorking=working;
  if(working){b.setVelocityX(0);s.controlsLocked=true;s.craneControlsLocked=true;}
  if(c.phase==='suspended'){
   c.y=this.point(40,74)[1];
   if(advanceCraneProgress(c,dt,working)){c.progress=CRANE_RELEASE_SECONDS;c.phase='falling';[c.fallX,c.y]=this.point(40,74);c.vy=0;this.contactAtRelease=this.contact;f.e.log?.(`cargo-${c.id.toLowerCase()}-release`,{seconds:c.progress,standing:this.contact});}
  }else if(c.phase==='falling'){
   const fall=clippedCraneFall(c,dt,s.arena.allRects);c.y=fall.y;c.vy=fall.vy;
   // Clip to the first physical surface before considering any unit below it.
   if(!c.hitBoss&&craneSweepHits(fall.swept,s.boss.body)){c.hitBoss=true;f.e.damageBoss(12,'吊箱坠落');f.e.log?.(`cargo-${c.id.toLowerCase()}-hit`,{target:'boss',amount:12});}
   if(!c.hitPlayer&&craneSweepHits(fall.swept,b)){const amount=f.e.hurt('吊箱坠落');if(amount>0){c.hitPlayer=true;f.e.log?.(`cargo-${c.id.toLowerCase()}-hit`,{target:'player',amount});}}
   if(fall.landed){c.phase='landed';s.addCargo(c.fallX,c.y,c.loadH,2,{w:c.loadW,h:c.loadH,graybox:true,cluster:'cargo',craneMaterial:c.presentation?c.id:null});c.box.destroy();f.e.log?.(`cargo-${c.id.toLowerCase()}-landed`,{x:c.fallX,y:c.y,floor:fall.floor});}
  }
  const [left,ly]=this.point(40,c.standY),[right,ry]=this.point(40+c.loadW,c.standY);c.values[0]=left;c.values[1]=Math.min(ly,ry);c.values[2]=right-left;c.values[3]=Math.abs(ry-ly)+22;
  if(this.clock>=(this.nextSample||0)){this.nextSample=this.clock+.2;this.samples.push(this.snapshot());if(this.samples.length>900)this.samples.shift();}
 }
 present(){
  const c=this.c;c.claw.setPosition(c.x-40,c.cy).setRotation(c.angle);c.label.setPosition(c.x,c.cy-110);
  if(c.phase==='suspended')c.box.setPosition(...this.point(40,74)).setRotation(c.angle);
  else if(c.phase==='falling')c.box.setPosition(c.fallX,c.y).setRotation(0);
  if(c.presentation)c.presentation.update();else this.presentCable();
 }
 presentCable(){
  // C2 keeps its blockout parts; its cable reuses an existing sprite strip.
  const c=this.c,S=25/12,start=[c.loadX+c.loadW/2,c.top+90],end=this.point(c.loadW/2+40,c.standY),dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)-Math.PI/2;
  const image=this.s.textures.get('cargo-c1-rope').getSourceImage(),segment=image.height*S,n=Math.ceil(len/segment);
  while(this.cables.length<n)this.cables.push(this.s.add.image(0,0,'cargo-c1-rope').setOrigin(.5,0).setScale(S).setDepth(-5));
  this.cables.forEach((o,i)=>{o.setVisible(i<n);if(i<n)o.setPosition(start[0]+dx*i*segment/len,start[1]+dy*i*segment/len).setRotation(angle).setCrop(0,0,image.width,Math.min(segment,len-i*segment)/S);});
 }
 snapshot(){const b=this.s.player.body,r=craneSurface(this.c,b.center.x);return {craneId:this.c.id,t:this.clock,phase:this.c.phase,progress:this.c.progress,releaseSeconds:this.c.releaseSeconds,angle:this.c.angle,standing:this.standing(),footError:b.bottom-r.y,player:[b.center.x,b.bottom],surface:[r.left,r.right,r.y],holdingE:this.f.e.keyE.isDown,controlsLocked:this.s.controlsLocked,emptyStandable:true,playerHp:this.f.e.hp,bossHp:this.f.e.bossHp,hurtUntil:this.f.e.hurtUntil,encounterTime:this.f.e.clock,hitPlayer:!!this.c.hitPlayer,hitBoss:!!this.c.hitBoss,stats:{...this.stats}};}
}
