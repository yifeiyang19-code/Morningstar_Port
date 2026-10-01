export default class FullPortPursuit {
 constructor(s){this.s=s;this.phasing=false;this.canDrop=true;this.fx=s.add.graphics().setDepth(29);this.cue=s.add.text(0,0,'',{fontSize:'22px',color:'#a4e7fc',backgroundColor:'#152635'}).setOrigin(.5,1).setDepth(5100);s.boss.body.allowGravity=false;
   // Local line checks avoid rebuilding a 262k-cell global grid for every moved crate.
   this.planner={
     // Slash spawns and pursuit paths use the same whole-body, live-solid check.
     clearAt:(x,y)=>!this.blocked(x,y),
     clearSegment:(a,b)=>{const n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/28);for(let i=0;i<=n;i++){const t=i/Math.max(1,n);if(!this.planner.clearAt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;}
   };
 }
 blocked(x,y){const b=this.s.boss.body;return this.s.arena.solidRects.some(([rx,ry,w,h])=>x+b.width/2>rx&&x-b.width/2<rx+w&&y+b.height/2>ry&&y-b.height/2<ry+h);}
 hasGroundSupport(){const b=this.s.boss.body;return this.s.arena.allRects.some(([x,y,w])=>b.center.x>=x&&b.center.x<=x+w&&y-b.bottom>=-4&&y-b.bottom<35);}
 pursuitTarget(){
   const b=this.s.boss.body,p=this.s.player.body,target={x:p.center.x,y:p.bottom-b.height/2};
   if(!this.blocked(target.x,target.y))return {...target,staging:false};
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
   // Idle pursuit can evade a sustained visible aim ray; active casts never enter here.
   const turret=this.s.facilities?.playerTurret,boss=this.s.boss.body;
   if(turret?.aimLockMs>1000&&turret.ray){
    const [dx,dy]=turret.ray.unit;
    for(const side of [-1,1]){const target={x:boss.center.x-dy*side*140,y:boss.center.y+dx*side*140};if(this.planner.clearSegment(boss.center,target)){boss.setVelocity(-dy*side*420,dx*side*420);this.phasing=false;this.s.boss.setAlpha(1).play('blue_fly_up_anim',true);this.cue.setPosition(boss.center.x,boss.top-25).setText('规避火线');return;}}
   }
   // Match feet rather than centers: the larger body must not sink into the
   // player's floor. Probe only as far as the actual target, never past it.
   const s=this.s,b=s.boss.body,target=this.pursuitTarget(),dx=target.x-b.center.x,dy=target.y-b.center.y,dist=Math.hypot(dx,dy),probe=Math.min(90,dist)/Math.max(dist,1);
   this.phasing=this.blocked(b.center.x,b.center.y)||!this.planner.clearSegment(b.center,{x:b.center.x+dx*probe,y:b.center.y+dy*probe});
   const berserk=s.encounter?.energy?.phase==='berserk';
   if(dist<(target.staging?35:340)&&!this.phasing){b.setVelocity(0,0);s.boss.play('blue_idle_anim',true);}else{
    const speed=this.phasing?(berserk?3000:1400):(berserk?2400:1050),acceleration=berserk?11000:5000,step=acceleration*Math.min(delta,50)/1000;
    const vx=dx/Math.max(dist,1)*speed,vy=dy/Math.max(dist,1)*speed;
    const approach=(from,to)=>from+Math.sign(to-from)*Math.min(Math.abs(to-from),step);
    b.setVelocity(approach(b.velocity.x,vx),approach(b.velocity.y,vy));s.boss.setFlipX(dx<0).play(this.hasGroundSupport()?'boss_walk_anim':'blue_fly_up_anim',true);
   }
   s.boss.setAlpha(this.phasing?.2+Math.abs(Math.sin(s.time.now*.028))*.55:1);this.cue.setPosition(b.center.x,b.top-25).setText(this.phasing?'量子穿越 · 禁止攻击':'追踪');
 }
}
