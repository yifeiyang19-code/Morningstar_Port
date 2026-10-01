// Side-view boxes share a common depth, so width * height is proportional to volume.
export const PUSH_TUNING=Object.freeze({referenceArea:544*256,speed:48,minSpeed:20,maxSpeed:96});
const hit=(a,b)=>a[0]<b[0]+b[2]-.01&&a[0]+a[2]>b[0]+.01&&a[1]<b[1]+b[3]-.01&&a[1]+a[3]>b[1]+.01;
export function pushSpeed(group){
 const area=group.reduce((n,b)=>n+Math.max(1,b.w)*Math.max(1,b.h),0);
 return Math.max(PUSH_TUNING.minSpeed,Math.min(PUSH_TUNING.maxSpeed,PUSH_TUNING.speed*Math.sqrt(PUSH_TUNING.referenceArea/Math.max(1,area))));
}
export function pushStack(s,base){
 if(!base?.loose||base.fixed||base.hp<=0||base.magneticLocked||base.anchorFlying)return [];
 const group=[base];let changed=true;
 while(changed){changed=false;for(const b of s.crateSprites){if(b.hp<=0||group.includes(b))continue;
  if(group.some(a=>Math.abs(b.y+b.h-a.y)<3&&b.x<a.x+a.w-2&&b.x+b.w>a.x+2)){
   if(b.fixed||b.magneticLocked||b.anchorFlying)return [];group.push(b);changed=true;
  }
 }}return group;
}
export function pushTravel(s,group,dx){
 let free=Math.abs(dx);const dir=Math.sign(dx),own=new Set(group.map(b=>b.values));
 const obstacles=[...s.arena.allRects];const boss=s.boss?.body;if(boss)obstacles.push([boss.x,boss.y,boss.width,boss.height]);
 for(const b of group)for(const a of obstacles){if(own.has(a)||a[1]>=b.y+b.h-.01||a[1]+a[3]<=b.y+.01)continue;
  if(hit(b.values,a))return 0;
  const gap=dir>0?a[0]-b.x-b.w:b.x-a[0]-a[2];if(gap>=-.01)free=Math.min(free,Math.max(0,gap));
 }
 // Support affects gravity, never horizontal permission: a box can leave a shelf or another box.
 return dir*free;
}
export function updatePlayerCratePush(s,dt){
 s.cratePushState=null;const p=s.player.body,dir=(s.keyD?.isDown?1:0)-(s.keyA?.isDown?1:0);
 if(!dir||s.controlsLocked||s.playerLiftInvulnerable||p.velocity.y<-1||!(p.blocked.down||p.touching.down)||s.playerController?.directionalDash?.isDashing||s.playerController?.blinkAbility?.isBlinking)return;
 for(const b of s.crateSprites){
  if(!b.loose||b.hp<=0||Math.abs(p.bottom-b.y-b.h)>8||Math.abs(b.vy||0)>1)continue;
  const gap=dir>0?b.x-p.right:p.left-b.x-b.w;if(gap<-.5||gap>8)continue;
  const group=pushStack(s,b);if(!group.length)continue;
  const speed=pushSpeed(group),seconds=Math.min(.05,Math.max(0,dt)),dx=pushTravel(s,group,dir*speed*seconds);
  for(const c of group){c.x+=dx;c.sprite.x=c.x;c.values[0]=c.x;c.obj.setPosition(c.x+c.w/2,c.y+c.h/2);c.obj.body.updateFromGameObject();}
  s.arena.sync();s.player.setVelocityX(seconds?dx/seconds:0);
  s.cratePushState={crate:b.id,group:group.map(c=>c.id),area:group.reduce((n,c)=>n+c.w*c.h,0),speed,moved:dx,blocked:Math.abs(dx)<.001};return s.cratePushState;
 }
}

// Swept vertical landing uses the same live rectangles as horizontal pushing and player collision.
export function updateCrateFall(s,dt){
 const seconds=Math.min(.05,Math.max(0,dt));
 for(const b of s.crateSprites.filter(b=>b.hp>0).sort((a,b)=>b.y-a.y)){
  if(b.magneticLocked||b.anchorFlying)continue;
  const bottom=b.y+b.h;
  const floor=s.arena.allRects.filter(r=>r!==b.values&&r[0]<b.x+b.w-.01&&r[0]+r[2]>b.x+.01&&r[1]>=bottom-.01).reduce((y,r)=>Math.min(y,r[1]),8120);
  if(floor-bottom<.01){b.vy=0;b.fallHit=false;continue;}
  b.vy=Math.min(1000,(b.vy||0)+1000*seconds);const old=b.y;
  b.y=Math.min(floor-b.h,b.y+b.vy*seconds);
  if(b.vy>220){const sweep=[b.x,old,b.w,b.y-old+b.h],p=s.player.body,boss=s.boss?.body;
   if(hit(sweep,[p.x,p.y,p.width,p.height]))s.encounter.hurt('下落货箱');
   if(!b.fallHit&&boss&&hit(sweep,[boss.x,boss.y,boss.width,boss.height])){b.fallHit=true;s.encounter.damageBoss(4,'箱堆坠落');}
  }
  if(b.y+b.h>=floor-.01)b.vy=0;
  b.values[1]=b.y;b.sprite.y=b.y;b.obj.setPosition(b.x+b.w/2,b.y+b.h/2);b.obj.body.updateFromGameObject();
 }
}
