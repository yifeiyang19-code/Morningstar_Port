import {centeredCombatView,bossInsideCombatView} from '../CombatView.js';
import {perceivedBossBody} from './FullPortConsoleDecoy.js';
import {worldNow} from './FullPortTime.js';
import {WORLD} from './regions/shared.js';
export const APPROACH_TUNING=Object.freeze({speed:5600,minMs:180,maxMs:1000,settleMs:350,trailMs:180,preferredDistance:480});
export default class FullPortPursuit {
 constructor(s){this.s=s;this.phasing=false;this.canDrop=true;this.fx=s.add.graphics().setDepth(29);this.cue=s.add.text(0,0,'',{fontSize:'22px',color:'#a4e7fc',backgroundColor:'#152635'}).setOrigin(.5,1).setDepth(5100);s.boss.body.allowGravity=false;
   // Local line checks avoid rebuilding a 262k-cell global grid for every moved crate.
   this.planner={
     // Slash spawns and pursuit paths use the same whole-body, live-solid check.
     clearAt:(x,y)=>!this.blocked(x,y),
     clearSegment:(a,b)=>{const n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/28);for(let i=0;i<=n;i++){const t=i/Math.max(1,n);if(!this.planner.clearAt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;}
   };
   this.approach=null;this.readyPoint=null;this.readySupport=null;this.settlingUntil=0;this.trails=[];this.light=null;
   s.events?.once('shutdown',()=>this.cancelApproach('shutdown'));
 }
 blocked(x,y){const b=this.s.boss.body;return this.s.arena.solidRects.some(([rx,ry,w,h])=>x+b.width/2>rx&&x-b.width/2<rx+w&&y+b.height/2>ry&&y-b.height/2<ry+h);}
 hasGroundSupport(){const b=this.s.boss.body;return this.s.arena.allRects.some(([x,y,w])=>b.center.x>=x&&b.center.x<=x+w&&y-b.bottom>=-4&&y-b.bottom<35);}
 visibleAt(point){
   const s=this.s,b=s.boss.body,c=s.cameras?.main;if(!c)return true;
   const view=centeredCombatView(s.player.body.center.x,s.player.body.center.y,c.width,c.height,c.zoom);
   const bounds={x:point.x-b.width/2,y:point.y-b.height/2,width:b.width,height:b.height};
   if(!bossInsideCombatView(bounds,view))return false;
   const sprite=s.boss.getBounds?.();
   return !sprite||bossInsideCombatView({x:sprite.x+point.x-b.center.x,y:sprite.y+point.y-b.center.y,width:sprite.width,height:sprite.height},view);
 }
 stableSurface(rect){
   const crate=this.s.crateSprites?.find(q=>q.values===rect);
   return !crate||(crate.hp>0&&!crate.anchorFlying&&!crate.magneticLocked&&Math.abs(crate.vy||0)<1);
 }
 nearPlayer(point){const p=perceivedBossBody(this.s);return Math.hypot(point.x-p.center.x,point.feet-p.bottom)<=1500&&Math.abs(point.feet-p.bottom)<=1000;}
 standingAt(point){
   const b=this.s.boss.body,feet=point.feet??point.y+b.height/2,left=point.x-b.width/2,right=point.x+b.width/2,top=feet-b.height;
   if(![point.x,feet].every(Number.isFinite)||!this.visibleAt({x:point.x,y:feet-b.height/2}))return false;
   const rows=this.s.arena.allRects||[];
   if(rows.some(([x,y,w,h])=>right>x+.05&&left<x+w-.05&&feet>y+.05&&top<y+h-.05))return false;
   const spans=rows.filter(r=>Math.abs(r[1]-feet)<.1&&this.stableSurface(r)).map(r=>[r[0],r[0]+r[2]]).sort((a,c)=>a[0]-c[0]);
   let end=left;for(const [a,c] of spans){if(a>end+.1)break;if(c>=end)end=c;if(end>=right-.1)return true;}return false;
 }
 landingSupport(point){
   const b=this.s.boss.body,feet=point.feet??point.y+b.height/2,left=point.x-b.width/2,right=point.x+b.width/2;
   // Retain a real navigation row only when it supports the complete footprint.
   // Joined tops without one complete supporting row keep fixed-point validation.
   const rect=(this.s.arena.allRects||[]).find(r=>Math.abs(r[1]-feet)<.1&&this.stableSurface(r)&&left>=r[0]-.1&&right<=r[0]+r[2]+.1);
   return rect?{rect,x:point.x-rect[0],feet:feet-rect[1]}:null;
 }
 liveLanding(point,support){
   if(!support)return point;
   const r=support.rect;
   if(!(this.s.arena.allRects||[]).includes(r)||!this.stableSurface(r))return null;
   const feet=r[1]+support.feet;
   // Replace the point instead of mutating the object retained by start logs.
   return {x:r[0]+support.x,y:feet-this.s.boss.body.height/2,feet};
 }
 attackPosition(){
   const b=this.s.boss.body,p=perceivedBossBody(this.s),options=[],seen=new Set(),half=b.width/2;
   const surfaces=[];
   for(const r of [...(this.s.arena.allRects||[])].filter(q=>this.stableSurface(q)).sort((a,c)=>a[1]-c[1]||a[0]-c[0])){
     const previous=surfaces.at(-1);
     if(previous&&Math.abs(previous[1]-r[1])<.001&&r[0]<=previous[0]+previous[2]+.1)previous[2]=Math.max(previous[0]+previous[2],r[0]+r[2])-previous[0];
     else surfaces.push([...r]);
   }
   for(const r of surfaces){
     if(r[2]<b.width||Math.abs(r[1]-p.bottom)>1000)continue;
     const lo=r[0]+half+.1,hi=r[0]+r[2]-half-.1;if(lo>hi)continue;
     // Subtract whole-body obstacle intervals, rather than missing a usable
     // landing because a handful of preferred sample points hit narrow columns.
     let gaps=[[lo,hi]];
     for(const [x,y,w,h] of this.s.arena.allRects||[]){
       if(r[1]<=y+.05||r[1]-b.height>=y+h-.05)continue;
       const left=x-half-.1,right=x+w+half+.1;
       gaps=gaps.flatMap(([a,c])=>right<=a||left>=c?[[a,c]]:[...(left>a?[[a,left]]:[]),...(right<c?[[right,c]]:[])]);
       if(!gaps.length)break;
     }
     for(const [start,end] of gaps){
     for(const offset of [-480,480,-720,720,-300,300,0]){
       const x=Math.max(start,Math.min(end,p.center.x+offset)),feet=r[1],point={x,y:feet-b.height/2,feet},key=`${x}:${feet}`;
       if(seen.has(key)||!this.nearPlayer(point)||Math.hypot(x-p.center.x,feet-p.bottom)<half+80)continue;seen.add(key);
       if(this.standingAt(point))options.push(point);
     }
     }
   }
   const score=q=>Math.abs(Math.abs(q.x-p.center.x)-APPROACH_TUNING.preferredDistance)+Math.abs(q.feet-p.bottom)*1.4+Math.hypot(q.x-b.center.x,q.y-b.center.y)*.08+(this.s.encounter?.learning?.valveAvoidanceAt?.(q)??0);
   return options.sort((a,c)=>score(a)-score(c))[0]||null;
 }
 blueSprite(alpha=1){
   const s=this.s,b=s.boss;
   return s.add.sprite(b.x,b.y,'blue_fly_up',Math.floor((s.encounter?.clock||0)/70)%4).setOrigin(b.originX??.5,b.originY??.5).setScale(b.scaleX||25/6,b.scaleY||25/6).setFlipX(b.flipX).setTintFill(0x66ccff).setBlendMode('ADD').setDepth(710).setAlpha(alpha);
 }
 tickPresentation(){
   const now=this.s.encounter?.clock||0;
   this.trails=this.trails.filter(q=>{const alpha=.45*(1-(now-q.at)/APPROACH_TUNING.trailMs);if(alpha<=0){q.sprite.destroy();return false;}q.sprite.setAlpha(alpha);return true;});
   if(this.light)this.light.setPosition(this.s.boss.x,this.s.boss.y).setFrame(Math.floor(now/70)%4);
 }
 cancelApproach(reason='cancel'){
   const moving=!!this.approach;this.approach=null;this.readyPoint=null;this.readySupport=null;this.settlingUntil=0;
   this.light?.destroy();this.light=null;for(const q of this.trails)q.sprite.destroy();this.trails=[];
   // Phaser destroys display bodies before user shutdown listeners run.
   if(moving&&reason!=='shutdown'){
     if(this.s.boss?.body)this.s.boss.setVisible(true).setAlpha(1).setVelocity(0,0);
     this.s.encounter?.log('boss-approach-cancelled',{reason});
   }
 }
 consumeAttackReady(){this.readyPoint=null;this.readySupport=null;this.settlingUntil=0;}
 prepareAttack(delta){
   const s=this.s,b=s.boss.body,now=s.encounter.clock;this.phasing=false;
   if(this.readyPoint){
     const point=this.liveLanding(this.readyPoint,this.readySupport);
     if(point&&this.nearPlayer(point)&&this.standingAt(point)){this.readyPoint=point;s.place(s.boss,point.x,point.feet);return now>=this.settlingUntil;}
     this.cancelApproach('landing changed');
   }
   if(this.approach){
     const point=this.liveLanding(this.approach.to,this.approach.support);
     if(point&&this.nearPlayer(point)&&this.standingAt(point))this.approach.to=point;
     else this.cancelApproach('landing changed');
   }
   if(!this.approach){
     const to=this.attackPosition();if(!to){this.update(delta);return false;}
     const from={x:b.center.x,y:b.center.y},distance=Math.hypot(to.x-from.x,to.y-from.y);
     this.approach={from,to,support:this.landingSupport(to),at:now,duration:Math.max(APPROACH_TUNING.minMs,Math.min(APPROACH_TUNING.maxMs,distance/APPROACH_TUNING.speed*1000)),trailAt:now};
     s.boss.setVelocity(0,0).setAlpha(1).setFlipX(to.x<from.x).play('blue_fly_up_anim',true);
     this.light=this.blueSprite();s.boss.setVisible(false);
     s.encounter.log('boss-approach-start',{from,to,duration:this.approach.duration});
   }
   const a=this.approach,t=Math.min(1,Math.max(0,(now-a.at)/a.duration));
   s.place(s.boss,a.from.x+(a.to.x-a.from.x)*t,a.from.y+(a.to.y-a.from.y)*t+b.height/2);
   this.cue.setPosition(b.center.x,b.top-25).setText('蓝光接近');
   if(now-a.trailAt>=45){this.trails.push({sprite:this.blueSprite(.45),at:now});a.trailAt=now;}
   this.tickPresentation();
   if(t<1)return false;
   this.light.destroy();this.light=null;this.approach=null;this.readyPoint=a.to;this.readySupport=a.support;this.settlingUntil=now+APPROACH_TUNING.settleMs;
   s.boss.setVisible(true).setAlpha(1).play('blue_idle_anim',true);this.cue.setText('出招准备');
   s.encounter.log('boss-approach-arrived',{...a.to,settlingUntil:this.settlingUntil});return false;
 }
 pursuitTarget(){
   const b=this.s.boss.body,p=perceivedBossBody(this.s),target={x:p.center.x,y:p.bottom-b.height/2};
   if(!this.blocked(target.x,target.y))return {...target,staging:!!p.decoyId};
   // A large body cannot materialize inside a player's narrow cargo gap.
   // Find a nearby full-body-clear position; never shrink the body or attack phased.
   const options=[];
   for(const rise of [0,180,360])for(const offset of [-300,300,-500,500,-700,700]){
     const point={x:target.x+offset,y:target.y-rise,staging:true};
     if(!this.blocked(point.x,point.y))options.push(point);
   }
   return options.sort((a,c)=>Math.hypot(a.x-b.center.x,a.y-b.center.y)-Math.hypot(c.x-b.center.x,c.y-b.center.y))[0]||{...target,staging:false};
 }
 update(delta=1000/60){
   if(this.evadeOrbital(delta))return;
   // Idle pursuit can evade a sustained visible aim ray; active casts never enter here.
   const turret=this.s.facilities?.playerTurret,boss=this.s.boss.body;
   const automatic=this.s.westValves?.turretMultiplier()>1?this.s.facilities?.turrets.find(t=>t.automatic&&t.automaticRay?.hitBoss):null;
   const evadeRay=automatic?.automaticRay??(turret?.aimLockMs>1000?turret.ray:null);
   if(evadeRay){
    const [dx,dy]=evadeRay.unit;
    for(const side of [-1,1]){const target={x:boss.center.x-dy*side*140,y:boss.center.y+dx*side*140};if(this.planner.clearSegment(boss.center,target)){boss.setVelocity(-dy*side*420,dx*side*420);this.phasing=false;this.s.boss.setAlpha(1).play('blue_fly_up_anim',true);this.cue.setPosition(boss.center.x,boss.top-25).setText('规避火线');return;}}
   }
   // Match feet; normal pursuit crosses obstacles without changing form.
   const s=this.s,b=s.boss.body,target=this.pursuitTarget(),dx=target.x-b.center.x,dy=target.y-b.center.y,dist=Math.hypot(dx,dy);
   this.phasing=false;
   const berserk=s.encounter?.energy?.phase==='berserk';
   if(dist<(target.staging?35:340)&&!this.blocked(b.center.x,b.center.y)){b.setVelocity(0,0);s.boss.play('blue_idle_anim',true);}else{
    const speed=berserk?2400:1050,acceleration=berserk?11000:5000,step=acceleration*Math.min(delta,50)/1000;
    const vx=dx/Math.max(dist,1)*speed,vy=dy/Math.max(dist,1)*speed;
    const approach=(from,to)=>from+Math.sign(to-from)*Math.min(Math.abs(to-from),step);
    b.setVelocity(approach(b.velocity.x,vx),approach(b.velocity.y,vy));s.boss.setFlipX(dx<0).play(this.hasGroundSupport()?'boss_walk_anim':'blue_fly_up_anim',true);
   }
   s.boss.setAlpha(1);this.cue.setPosition(b.center.x,b.top-25).setText('追踪');
 }
 evadeOrbital(delta){
   const s=this.s,e=s.encounter,b=s.boss.body;
   // Only idle movement may evade. No warning, release, recovery or stun is shortened.
   if(delta<=0||s.inspection||s.clocks?.worldPaused||e?.result||e?.pressure?.busy?.()||e?.action||e?.demolition||e?.clock<e?.stunUntil||this.approach||this.readyPoint||s.facilities?.turrets?.some(t=>t.model?.state==='linking'))return false;
   const now=worldNow(s),hazards=(s.consoleEffects?.orbitalHazards?.()??[]).filter(h=>h.until>now&&Math.abs(b.center.x-h.target.x)<=h.radius+b.width/2);
   for(const h of hazards){
    const points=[-1,1].map(side=>({x:h.target.x+side*(h.radius+b.width/2+1),y:b.center.y})).sort((a,c)=>Math.abs(a.x-b.center.x)-Math.abs(c.x-b.center.x));
    for(const p of points)if(p.x>=b.width/2&&p.x<=WORLD.width-b.width/2&&this.planner.clearSegment(b.center,p)){
     const dir=Math.sign(p.x-b.center.x),speed=e?.energy?.phase==='berserk'?2400:1050;
     // Stop at the safe point rather than overshooting through a nearby wall.
     b.setVelocity(dir*Math.min(speed,Math.abs(p.x-b.center.x)/(delta/1000)),0);this.phasing=false;
     s.boss.setAlpha(1).setFlipX(dir<0).play('blue_fly_up_anim',true);this.cue.setPosition(b.center.x,b.top-25).setText('规避天基锁定');return true;
    }
   }
   return false;
 }
}
