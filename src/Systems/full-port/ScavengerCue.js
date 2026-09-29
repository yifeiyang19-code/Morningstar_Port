const SCALE=25/12;
export const SCAVENGER_CALL=400,SCAVENGER_ASCENT=500;
export function signalPosition(origin,target,age){
 const t=Math.max(0,Math.min(1,(age-SCAVENGER_CALL)/SCAVENGER_ASCENT));
 return {x:origin.x,y:origin.y+(target.y-origin.y)*t*t,stage:age<SCAVENGER_CALL?'呼叫':t<1?'信号弹升空':'天空接收'};
}
// Temporary cue renderer. Full artwork and the approved arm poses belong to boss-vfx.
// External VFX can replace this through scene.scavengerVfx.play(type, payload).
export default class ScavengerCue {
 constructor(scene,action){
  this.s=scene;this.a=action;this.markers=[];this.trail=[];
  const viewTop=scene.cameras?.main?.worldView?.y;
  this.sky={x:action.origin.x,y:Number.isFinite(viewTop)?viewTop-120:action.origin.y-900};
  for(const [key,frames,rate,repeat] of [
   ['scavenger_signal',Array.from({length:8},(_,i)=>({key:'pathbreaker_energy',frame:16+i})),18,-1],
   ['scavenger_drop',Array.from({length:8},(_,i)=>({key:'pathbreaker_energy',frame:8+i})),16,-1],
   ['scavenger_burst',Array.from({length:8},(_,i)=>({key:'pathbreaker_energy',frame:16+i})),20,0]
  ])if(!scene.anims.exists(key))scene.anims.create({key,frames,frameRate:rate,repeat});
  this.flare=scene.add.sprite(action.origin.x,action.origin.y,'pathbreaker_energy',16).setScale(SCALE).setDepth(451).setTintFill(0xd9a1ff).play('scavenger_signal');
  this.label=scene.add.text(action.x,action.y-90,'',{fontSize:'32px',color:'#fff4dc',stroke:'#271008',strokeThickness:7,align:'center'}).setOrigin(.5,1).setDepth(453);
  for(let i=0;i<5;i++)this.trail.push(scene.add.sprite(0,0,'pathbreaker_energy',16).setScale(SCALE).setDepth(450).setTintFill(0xc781ff).play('scavenger_signal').setVisible(false));
 }
 update(now,span,remaining){
  const a=this.a,age=now-a.at,phase=a.phase||'call',showTarget=phase==='search'||phase==='locked'||a.stage==='falling';
  if(span&&showTarget){
   const count=Math.max(2,Math.ceil((span.right-span.left)/80)+1);
   while(this.markers.length<count)this.markers.push(this.s.add.sprite(0,0,'pathbreaker_energy',0).setScale(SCALE).setDepth(452).setTintFill(0xff5128).play('pathbreaker_arc_loop'));
   this.markers.forEach((sprite,i)=>{const x=span.left+(span.right-span.left)*i/(count-1),left=Math.max(0,48-(x-span.left)/SCALE),right=Math.min(96,48+(span.right-x)/SCALE);sprite.setVisible(i<count).setPosition(x,span.y(x)-14).setCrop(left,0,Math.max(0,right-left),96).setAlpha(phase==='search'?.45:.65+.3*Math.sin(now*.012+i));});
  }else this.markers.forEach(sprite=>sprite.setVisible(false));
  if(a.stage==='warning'){
   const origin=this.signalOrigin??a.origin,p=signalPosition(origin,this.sky,age);
   this.flare.setVisible(age<900).setPosition(p.x,p.y).setRotation(-Math.PI/2);
   this.trail.forEach((sprite,i)=>{const q=signalPosition(origin,this.sky,age-(i+1)*70);sprite.setVisible(age>SCAVENGER_CALL&&age<2200).setPosition(q.x,q.y).setRotation(-Math.PI/2).setAlpha(Math.max(0,(.5-i*.08)*Math.min(1,(2200-age)/1300)));});
   this.label.setText(phase==='locked'?`清道夫 · 落点已锁定\n${remaining.toFixed(1)} 秒后冲击 · 离开橙红电面`:phase==='search'?'清道夫 · 寻找目标（尚未锁定）':`清道夫 · ${p.stage}`);
  }else{
   if(!this.dropping){this.dropping=true;this.flare.setTexture('pathbreaker_energy',8).clearTint().play('scavenger_drop').setRotation(0);}
   this.trail.forEach(sprite=>sprite.setVisible(false));
   const t=Math.max(0,Math.min(1,(now-a.releasedAt)/a.fallMs));
   this.flare.setVisible(true).setPosition(a.x,a.fallTop+(a.y-a.fallTop)*t);
   this.label.setText(`电流下降 · ${remaining.toFixed(1)} 秒\n离开橙红落区`);
  }
  this.label.setPosition(a.x,a.y-100);
 }
 destroy(){this.flare.destroy();this.label.destroy();for(const sprite of [...this.markers,...this.trail])sprite.destroy();}
}
