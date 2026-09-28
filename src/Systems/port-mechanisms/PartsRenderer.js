// Runtime atlas clipping preserves approved source pixels and their proportions.
export default class PartsRenderer {
  static preload(s){
    s.load.json('port-production-parts','assets/images/rework/production-study-v1/parts.json');
    for(const [key,file] of Object.entries({steel:'steel-atlas',stairs:'stairs-atlas',turret:'turret-atlas','turret-mount':'turret-outrigger-v2',engine:'engine-atlas-v1','engine-buttons':'engine-buttons-v1'}))
      s.load.image(`production-${key}`,`assets/images/rework/production-study-v1/${file}.png`);
  }
  constructor(s){this.s=s;this.parts=s.cache.json.get('port-production-parts').parts;}
  draw(c,id,x,y,scale=1){
    const p=this.parts[id],r=p.rect,image=this.s.textures.get(`production-${p.atlas}`).getSourceImage();
    c.save();c.translate(x,y);c.scale(scale,scale);
    if(p.polygon){c.beginPath();p.polygon.forEach(([px,py],i)=>c[i?'lineTo':'moveTo'](px-r[0],py-r[1]));c.closePath();c.clip();}
    c.drawImage(image,...r,0,0,r[2],r[3]);c.restore();
  }
  sprite(id,x,y,scale,depth=-18){
    const key=`port-part-${id}`,p=this.parts[id];
    if(!this.s.textures.exists(key)){const t=this.s.textures.createCanvas(key,p.rect[2],p.rect[3]);this.draw(t.context,id,0,0);t.refresh();}
    return this.s.add.image(x,y,key).setOrigin(0).setScale(scale).setDepth(depth);
  }
  canvas(key,w,h,x,y,scale,depth){
    if(this.s.textures.exists(key))this.s.textures.remove(key);
    const texture=this.s.textures.createCanvas(key,w,h),sprite=this.s.add.image(x,y,key).setOrigin(0).setScale(scale).setDepth(depth);
    return {texture,sprite,c:texture.context};
  }
  turret(canvas,t,seconds){
    const c=canvas.c;c.clearRect(0,0,c.canvas.width,c.canvas.height);c.save();c.translate(t.renderPad||0,0);const part=(...args)=>this.draw(c,...args),dir=t.dir,angle=t.angle;
    const age=seconds-t.shotAt,recoil=age<0||age>1.2?0:age<.1?age/.1:Math.pow(1-(age-.1)/1.1,2),travel=36*recoil;
    part('column',751,458,.34);
    c.save();c.translate(820,450);c.rotate(Math.PI/2);part('beam',0,0,200/737);c.restore();
    part('outriggerBase',622,559,.45);
    const extension=(t.armExtension||0)/(t.scale||.6);
    c.save();c.translate(800,450);c.scale(dir,1);for(let x=0;x<extension;x+=180)part('beam',x,-27,.30);part('outriggerArm',extension-35.1,-38.88,.27);c.restore();
    const px=800+dir*(325.35+extension);
    if(extension){const length=Math.hypot(px-800,140);c.save();c.translate(800,590);c.rotate(Math.atan2(-140,px-800));c.beginPath();c.rect(0,-16,length,32);c.clip();for(let x=0;x<length;x+=170)part('beam',x,-16,.23);c.restore();}
    c.save();c.translate(px,450);c.scale(dir*.72,.72);c.rotate(-angle*Math.PI/180);
    part('turretBarrel',184-travel,-21.45-81*.53,.53);
    const raw=(r,x,y,s)=>c.drawImage(this.s.textures.get('production-turret').getSourceImage(),...r,x,y,r[2]*s,r[3]*s);
    raw([787,204,62,107],280-travel,-3,.67);raw([33,989,400,114],12,44,.45);raw([433,989,237,114],192-travel,44,.45);
    part('turretReceiver',-167*.55,-140*.55,.55);c.restore();
    part('outriggerCover',px-183*.2,450-178*.2,.2);c.restore();canvas.texture.refresh();
  }
  engine(canvas,heat,seconds){
    if(!this.engineBuffer){this.engineBuffer=document.createElement('canvas');this.engineBuffer.width=1600;this.engineBuffer.height=1040;}
    const b=this.engineBuffer.getContext('2d'),c=canvas.c,part=(...args)=>this.draw(b,...args);
    b.clearRect(0,0,1600,1040);b.fillStyle='#142c39';b.fillRect(250,145,1100,785);
    for(let x=260;x<1350;x+=180){b.strokeStyle='#2c4856';b.lineWidth=3;b.strokeRect(x,160,150,750);}
    part('truss',285,180,1.38);part('column',272,520,.88);part('column',1130,520,.88);
    part('enginePipes',365,636,.5);part('engineFoundation',506,768,1.07);part('engineBody',550,603,.7);
    part('column',664,510,.25);part('column',846,510,.25);
    const stator=this.parts.engineStator,rotor=this.parts.engineRing;
    part('engineStator',780-stator.pivot[0]*.65,428-stator.pivot[1]*.65,.65);
    b.save();b.translate(780,428);b.rotate(heat.ringAngle);part('engineRing',-rotor.pivot[0]*.55,-rotor.pivot[1]*.55,.55);b.restore();
    part('engineGauge',984,459,.37);b.save();b.translate(984+161*.37,459+163*.37);b.rotate(-2.35+heat.temperature*4.7);b.strokeStyle=heat.dangerous?'#ee643c':'#233a46';b.lineWidth=4;b.beginPath();b.moveTo(0,0);b.lineTo(0,-43);b.stroke();b.restore();
    part(heat.startPressed?'engineStartDown':'engineStartUp',365,827,.15);part(heat.safetyPressed?'engineSafetyDown':'engineSafetyUp',1090,808,.15);
    // Optical displacement stays within the machine room; shell and ring remain separate draws.
    c.clearRect(0,0,1600,1040);c.drawImage(this.engineBuffer,0,0);
    const strength=Math.max(0,heat.temperature-.15)/.85;
    if(strength){c.save();c.beginPath();c.rect(254,149,1092,777);c.clip();for(let y=149;y<926;y+=4){const dx=strength*(Math.sin(y*.046+seconds*4.2)*5+Math.sin(y*.012-seconds*2)*3);c.drawImage(this.engineBuffer,254+dx,y,1092,4,254,y,1092,4);}c.restore();}
    c.fillStyle=`rgba(210,39,22,${heat.temperature*.3})`;c.fillRect(254,149,1092,777);canvas.texture.refresh();
  }
}
