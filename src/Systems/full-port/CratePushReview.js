import {pushStack,pushSpeed} from './CratePush.js';
// A fixture only places the player next to a real existing box; movement uses held A/D.
export default class CratePushReview{
 constructor(review){this.r=review;this.s=review.s;this.active=null;
  for(const [label,x,y]of [['入口箱',3550,6016],['货架小箱',5300,5584],['小箱',6470,6864],['码头箱',11440,6048],['大箱',7750,5888],['叠箱',6400,6016]]){
   const button=document.createElement('button');button.textContent=`实测推箱：${label}（局部起点）`;button.onclick=()=>this.start(label,x,y);review.box.append(button);
  }
 }
 start(label,x,y){const s=this.s;this.r.stop();if(!s.inspection||s.overviewOpen)return;s.clearHeldKeys();
  const b=s.crateSprites.find(b=>b.hp>0&&b.loose&&Math.abs(b.x-x)<2&&Math.abs(b.y-y)<2);
  if(!b){this.r.out.textContent='真实箱子已移动或不存在，请按 R 重置后重试。';return;}
  const group=pushStack(s,b);s.place(s.player,b.x-s.player.body.width/2-2,b.y+b.h);
  this.active={label,b,group,at:s.time.now,x:b.x,px:s.player.body.center.x,speed:pushSpeed(group),samples:[],orig:group.map(c=>({id:c.id,x:c.x,w:c.w,h:c.h})),measured:null};this.r.hold(1);
 }
 update(){const a=this.active;if(!a)return;const s=this.s,t=(s.time.now-a.at)/1000,state=s.cratePushState,p=s.player.body;
  a.samples.push({t,playerX:p.center.x,boxX:a.b.x,playerVx:p.velocity.x,state});
  this.r.out.textContent=`${a.label}推箱 · ${(a.b.x-a.x).toFixed(1)} 世界单位 · 目标 ${a.speed.toFixed(1)}/秒`;
  if(t<3.5)return;this.r.hold(0);this.active=null;
  const rows=a.samples.filter(r=>r.state?.crate===a.b.id&&!r.state.blocked&&r.t>.3),duration=rows.length>1?rows.at(-1).t-rows[0].t:0;
  const measured=duration?(rows.at(-1).boxX-rows[0].boxX)/duration:0,playerSpeed=duration?(rows.at(-1).playerX-rows[0].playerX)/duration:0;
  const shift=a.b.x-a.x,stackAligned=a.group.every((b,i)=>Math.abs((b.x-a.orig[i].x)-shift)<.01);
  const pass=duration>1&&Math.abs(measured-a.speed)<2&&Math.abs(playerSpeed-a.speed)<2&&stackAligned;
  this.r.download(`Crate-push-${a.label}.json`,JSON.stringify({pass,source:'local fixture at existing box; real A/D movement; boxes unmodified',expected:a.speed,measured,playerSpeed,stoppedByEdgeOrObstacle:a.samples.at(-1).state?.blocked===true,stackAligned,group:a.orig,samples:a.samples}),'application/json');
  this.r.out.textContent=`${a.label}推箱 ${pass?'通过':'未通过'}：箱体 ${measured.toFixed(1)}/秒，玩家 ${playerSpeed.toFixed(1)}/秒，叠箱 ${stackAligned?'同步':'不同步'}`;
 }
}
