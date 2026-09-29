/** Stage 1 only. Subscribe to core events without replacing its later fallback cues. */
export const CALL_FRAMES=[0,140,210,280,400,483,620,800];
export function callFrame(age,launched=true){let frame=0;for(let i=1;i<CALL_FRAMES.length;i++)if(age>=CALL_FRAMES[i])frame=i;return launched?frame:Math.min(3,frame);}
export const poseCenterY=b=>b.body?.bottom!==undefined?b.body.bottom-48*(25/6):b.y;
export const muzzlePosition=(boss,scale=25/6)=>({x:boss.x+(boss.flipX?1:-1)*10*scale,y:poseCenterY(boss)-31*scale});
export function contactGround(s,b){
 const feet=b.body?.bottom??b.y+47*(25/6),ys=[];
 for(const r of s.arena?.allRects||[])if(b.x>=r[0]&&b.x<=r[0]+r[2])ys.push(r[1]);
 for(const r of s.layout?.stairs||[])if(!(r.requiresB&&!s.facilities?.returnUnlocked)&&b.x>=Math.min(r.x1,r.x2)&&b.x<=Math.max(r.x1,r.x2))ys.push(r.y1+(r.y2-r.y1)*(b.x-r.x1)/(r.x2-r.x1));
 return ys.find(y=>Math.abs(y-feet)<=28)??null;
}
export default class ScavengerCall {
 static preload(s){s.load.spritesheet('scavenger-call','assets/vfx/scavenger/call-frames.png',{frameWidth:128,frameHeight:128});s.load.image('scavenger-arm-smear','assets/vfx/scavenger/arm-smear.png');s.load.spritesheet('scavenger-muzzle','assets/vfx/scavenger/signal-muzzle.png',{frameWidth:80,frameHeight:80});}
 constructor(s,vfx){this.s=s;this.vfx=vfx;this.event=p=>vfx.play('scavenger.'+p.type,p);s.events.on('scavenger-vfx',this.event);this.installCapture();}
 installCapture(){
  if(typeof location==='undefined'||!new URLSearchParams(location.search).has('scavengerCapture'))return;
  const s=this.s;this.captureButton=document.createElement('button');this.captureButton.textContent='记录下一次自然清道夫起手';this.captureStatus=document.createElement('output');this.captureStatus.setAttribute('aria-label','清道夫起手记录');s.panel.append(this.captureButton,this.captureStatus);this.urls=[];
  this.captureButton.onclick=()=>{this.captureArmed=true;this.captureStatus.textContent='等待自然施法';};
 }
 captureFrame(name){
  const s=this.s;s.game.events.once('postrender',()=>s.game.canvas.toBlob(blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);this.urls.push(a.href);a.download=name;a.textContent=name;s.panel.append(a);a.click();this.captureStatus.textContent='已保存 '+name;}));
 }
 play(type,p){
  if(type==='call'){
   this.clear();this.recording=this.captureArmed;this.captureArmed=false;this.raiseSaved=false;this.fireSaved=false;this.castId=p.castId;this.at=p.at;this.launchedAt=null;this.wasVisible=this.s.boss.visible;
   this.actor=this.s.add.sprite(0,0,'scavenger-call',0).setScale(25/6).setDepth(this.s.boss.depth);
   this.smear=this.s.add.image(0,0,'scavenger-arm-smear').setScale(25/6).setDepth(this.s.boss.depth-.1).setAlpha(.28).setVisible(false);
   this.vfx.sound('tumie_servo_warning_clean',.12);
  }else if(type==='launch'&&p.castId===this.castId){
   this.launchedAt=p.at;const b=this.s.boss,q=muzzlePosition(b);this.muzzle=this.s.add.sprite(q.x,q.y,'scavenger-muzzle',0).setScale(25/12).setDepth(446).setBlendMode(Phaser.BlendModes.ADD);
   const ground=contactGround(this.s,b);if(ground!==null)for(const side of [-1,1]){const f=this.vfx.spawn('dust',b.x+side*45,ground,{castId:p.castId,life:650,alpha:.3,vx:side*65,depth:29,group:'smoke'});f?.sprite.setCrop(0,0,128,64);}
   this.vfx.sound('destruction_fire_clean',.12);
  }else if(type==='cancel'&&p.castId===this.castId)this.clear();
 }
 update(){
  if(!this.actor)return;const s=this.s,b=s.boss,clock=s.encounter.clock;
  if(s.inspection||s.encounter.result){this.clear();return;}
  const age=this.launchedAt===null?clock-this.at:400+clock-this.launchedAt;
  if(age>=900){this.clear();return;}
  if(this.recording&&!this.raiseSaved&&age>=280){this.raiseSaved=true;this.captureFrame('scavenger-call-raised.png');}
  if(this.recording&&!this.fireSaved&&age>=430&&this.launchedAt!==null){this.fireSaved=true;this.captureFrame('scavenger-call-fired.png');}
  this.actor.setPosition(b.x,poseCenterY(b)).setFlipX(b.flipX).setFrame(callFrame(age,this.launchedAt!==null));b.setVisible(false);
  this.smear.setPosition(b.x,poseCenterY(b)).setFlipX(b.flipX).setVisible(age>=210&&age<280);
  const cue=s.encounter.pressure.skills.action?.cue;if(cue&&age<400)cue.flare.setVisible(false);
  if(this.muzzle){const since=clock-this.launchedAt;if(since>=250){this.muzzle.destroy();this.muzzle=null;}else{const q=muzzlePosition(b);this.muzzle.setPosition(q.x,q.y).setFrame(Math.min(5,Math.floor(since*24/1000)));}}
 }
 clear(){if(this.actor){this.actor.destroy();this.s.boss?.setVisible(this.wasVisible);}this.smear?.destroy();this.muzzle?.destroy();this.actor=null;this.smear=null;this.muzzle=null;this.castId=null;}
 destroy(){this.captureButton?.remove();this.captureStatus?.remove();this.urls?.forEach(URL.revokeObjectURL);this.clear();this.s.events.off('scavenger-vfx',this.event);}
}
