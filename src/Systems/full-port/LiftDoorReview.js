import captureFullPort from './FullPortCapture.js';
// Local starting fixtures are explicit. Boarding, riding and exiting use the
// same E interaction, A/D input and lift state machine as ordinary play.
export default class LiftDoorReview {
 constructor(review){
  this.r=review;this.s=review.s;
  for(const [id,name] of [['west','普通货梯'],['crown','天台梯'],['east','右塔梯']])for(const direction of ['W','S']){
   const b=document.createElement('button');b.textContent=`验收电梯选层：${name} ${direction}（局部起点）`;b.onclick=()=>this.start(id,direction);review.box.append(b);
  }
 }
 start(id,direction){
  const s=this.s;if(!s.inspection||s.exporting)return;
  this.r.stop();s.clearHeldKeys();
  if(id==='crown'&&!s.facilities.gDone){s.place(s.player,2280,6272);s.facilities.interactNearest();}
  const l=s.facilities.lifts.find(l=>l.id===id),stop=l.ys.indexOf(direction==='W'?Math.max(...l.ys):Math.min(...l.ys));
  if(l.passenger||l.moving)return;
  const callX=l.callX??l.x+l.w+100,side=callX<l.x+l.w/2?-1:1;
  s.place(s.player,callX,l.ys[stop]);s.facilities.interactNearest();
  this.active={l,direction,side,callX,at:s.time.now,samples:[],boarded:false,captured:false,initialY:l.ys[stop],expectedY:direction==='W'?Math.min(...l.ys):Math.max(...l.ys),targetY:null};
 }
 update(){
  const a=this.active,s=this.s;if(!a||s.exporting)return;
  const l=a.l,b=s.player.body,t=s.time.now-a.at;
  const row={t,phase:l.phase,door:l.door,waiting:l.awaitingChoice,carY:l.y,playerFeet:b.bottom,playerX:b.center.x,animation:s.player.anims.currentAnim?.key,paused:s.player.anims.isPaused,playerVisible:s.player.visible,playerDepth:s.player.depth,doorDepth:l.left.depth,immune:s.playerLiftInvulnerable,recall:!!a.recall};
  a.samples.push(row);
  this.r.out.textContent=`门遮挡验收 ${l.id} · ${l.phase} · 门 ${l.door.toFixed(2)} · ${row.animation} · 保护 ${row.immune?'开':'关'}`;
  if(l.phase==='open'&&!a.boarded){this.r.hold(a.side*(b.center.x-l.x-l.w/2)>10?-a.side:0);if(l.awaitingChoice){a.waitAt??=t;if(t-a.waitAt>=600)this.r.out.textContent=`${l.id} 已进舱，门保持开启，等待实际按 ${a.direction} 选择楼层。`;}}
  if(l.passenger){a.boarded=true;a.targetY=l.ys[l.target];this.r.hold(a.side);}
  if(a.boarded&&!l.passenger){
   this.r.hold(a.side*(b.center.x-a.callX)<0?a.side:0);
   if(l.phase==='idle'&&l.door===0&&a.side*(b.center.x-a.callX)>=0){
    a.parkedAt??=t;
    if(!a.captured){a.captured=true;captureFullPort(s,{bounds:[l.x+l.w/2-2000,l.y-1125,4000,2250],zoom:.48,filename:`Lift-${l.id}-${a.direction}-live.png`});}
    if(t-a.parkedAt>=1200&&!a.recall){a.recall=true;s.facilities.interactNearest();}
   }
   if(a.recall&&l.phase==='open')this.finish(true);
  }
  if(t>90000&&this.active)this.finish(false);
 }
 finish(completed){
  const a=this.active,s=this.s;this.active=null;
  const riding=a.samples.filter(r=>r.phase==='riding'),released=a.samples.filter(r=>r.phase==='unloading');
  const parked=a.samples.filter(r=>r.phase==='idle'&&!r.recall),move=riding.length>1?Math.abs(riding.at(-1).carY-riding[0].carY)/((riding.at(-1).t-riding[0].t)/1000):0;
  const checks={completed,realMotion:riding.length>10&&new Set(riding.map(r=>r.carY)).size>10,fastMotion:move>1000&&move<1200,closedThroughout:riding.every(r=>r.door===0),idleThroughout:riding.every(r=>r.animation==='player_idle_anim'&&r.paused),frontOcclusion:riding.every(r=>r.doorDepth>r.playerDepth&&r.playerVisible),rideProtection:riding.every(r=>r.immune),releaseProtection:released.some(r=>!r.immune),animationResumes:!s.player.anims.isPaused,autoClosed:parked.length>0&&parked.every(r=>r.door===0),stayedClosed:parked.length>1&&parked.at(-1).t-parked[0].t>=1100,openedOnBell:!!a.recall&&a.l.phase==='open'};
  const pass=Object.values(checks).every(Boolean);
  const waiting=a.samples.filter(r=>r.waiting&&r.phase==='open'&&!r.recall);checks.waitsForDirection=waiting.length>1&&waiting.at(-1).t-waiting[0].t>=500&&waiting.every(r=>r.carY===a.initialY&&r.door===1&&!r.immune);checks.correctEndpoint=a.l.y===a.expectedY;
  const allPassed=pass&&checks.waitsForDirection&&checks.correctEndpoint;
  this.r.stop();this.r.out.textContent=`${a.l.id} ${a.direction} 选层验收 ${allPassed?'完成':'未通过'}：${JSON.stringify(checks)}`;
  this.r.download(`Lift-${a.l.id}-${a.direction}-input.json`,JSON.stringify({pass:allPassed,checks,measuredSpeed:move,source:'explicit local start; E call and A/D boarding, browser W/S or equivalent input-buffer button choice, A/D exit and bell recall',samples:a.samples}),'application/json');
 }
}
