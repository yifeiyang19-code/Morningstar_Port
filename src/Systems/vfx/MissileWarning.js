// Historical warning-library preview only. These poses do not steer projectiles
// and are never imported by the production Arsenal; core owns its confirmed salvo.
const PREVIEW_FAN_DEGREES=[-65,45,-25,8,-45,65,-8,25];
function previewLaunchPose(body,action,index){
 const forward=action.dir<0?Math.PI:0;
 const aim=Math.atan2(Math.sin(action.angle-forward),Math.cos(action.angle-forward));
 const angle=forward+Math.max(-Math.PI/9,Math.min(Math.PI/9,aim))+PREVIEW_FAN_DEGREES[index%PREVIEW_FAN_DEGREES.length]*Math.PI/180;
 return {angle,x:body.center.x+action.dir*((body.width||100)*.45+30),y:body.center.y-(body.height||200)*.2+(index%3-1)*20};
}
/** Historical pixel-library fan, explicitly previewed; never a production warning or damage rule. */
export default class MissileWarning {
 constructor(s,action){
  this.s=s;this.action=action;this.active=true;
  this.sprites=PREVIEW_FAN_DEGREES.map(()=>s.add.sprite(0,0,'vfx-missile-0',0).setScale(25/12).setTint(0xff491f).setDepth(700));
  this.label=s.add.text(0,0,'',{fontFamily:'monospace',fontSize:'44px',fontStyle:'bold',color:'#ff491f',stroke:'#130c13',strokeThickness:6,backgroundColor:'#160e1fee',padding:{x:14,y:8},align:'center'}).setOrigin(.5,1).setDepth(701);
  this.update(0);
 }
 update(age){
  const a=this.action,b=this.s.boss.body,duration=a.warningMs||1400;
  const progress=Math.min(1,age/duration),pulse=.75+.25*Math.sin(age*.025);
  this.label.setPosition(b.center.x,b.top-45).setText(`导弹群预警 ${(Math.max(0,duration-age)/1000).toFixed(1)}s\n即将分散发射 → 追踪`).setAlpha(1);
  for(let i=0;i<this.sprites.length;i++){
   const pose=previewLaunchPose(b,a,i),frame=((Math.round(pose.angle*180/Math.PI/5)%72)+72)%72;
   // Fixed pixel scale; outward progression communicates the launch directions.
   const reach=220+progress*170;
   this.sprites[i].setTexture('vfx-missile-'+(Math.floor(age/90)%4),frame).setPosition(pose.x+Math.cos(pose.angle)*reach,pose.y+Math.sin(pose.angle)*reach).setAlpha(pulse);
  }
 }
 destroy(){this.active=false;for(const sprite of this.sprites)sprite.destroy();this.label.destroy();}
}
