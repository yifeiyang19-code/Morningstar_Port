const SCALE=25/12;
// Presentation only: encounter age freezes with M and never changes missile aim.
export default class MissileTargetWindow {
 // Hand-off from warning to salvo: the monitor snaps shut onto the target instead of vanishing.
 static CLOSE_MS=180;
 static preload(s){for(const id of ['window','reticle','scan'])s.load.svg('missile_target_'+id,'assets/ui/missile-target-'+id+'.svg');s.load.image('missile-glow','assets/vfx/missile/glow.png');}
 constructor(s){
  this.frame=s.add.image(0,0,'missile_target_window').setScale(SCALE).setDepth(450);
  this.scan=s.add.image(0,0,'missile_target_scan').setScale(SCALE).setDepth(450.1);
  this.reticle=s.add.image(0,0,'missile_target_reticle').setScale(SCALE).setDepth(450.2);
  this.label=s.add.text(0,0,'invader targeted',{fontFamily:'monospace',fontSize:'30px',color:'#ffb087'}).setOrigin(.5,0).setDepth(451);
  this.objects=[this.frame,this.scan,this.reticle,this.label];
 }
 update(p,age){
  this.phase=age<350?'search':age<850?'align':'locked';
  this.frame.setPosition(p.x,p.y);this.label.setPosition(p.x,p.y-184);
  const convergence=Math.max(0,1-age/850)**2;
  this.reticle.setPosition(p.x+Math.cos(age/140)*100*convergence,p.y+Math.sin(age/190+1)*75*convergence);
  // Two sweeps inside the existing frame, stopping below its header.
  const sweep=1-Math.abs((age/450)%2-1);
  this.scan.setPosition(p.x,p.y-130+sweep*310).setAlpha(this.phase==='locked'?.12:.8);
  const pulse=this.phase==='locked'?(Math.floor((age-850)/60)%2?.6:1):.7+.2*Math.sin(age/110);
  this.reticle.setAlpha(pulse);this.frame.setAlpha(this.phase==='locked'?1:.9);
  this.label.setAlpha(this.phase==='locked'?pulse:1);
 }
 close(p,t){
  const k=Math.max(.04,(1-t)**2);
  this.phase='launch';this.scan.setVisible(false);
  this.frame.setPosition(p.x,p.y).setScale(SCALE*k).setAlpha(1);this.reticle.setPosition(p.x,p.y).setScale(SCALE*Math.max(.2,1-t)).setAlpha(1);
  this.label.setText('LAUNCH').setPosition(p.x,p.y-184*k-30).setAlpha(Math.floor(t*6)%2?.55:1);
 }
 hide(){for(const o of this.objects)o.setVisible(false);}
}
