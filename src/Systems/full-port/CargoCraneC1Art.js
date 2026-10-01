import {cranePoint} from './CargoCraneMotion.js';
// Approved C1 material presentation only. Does not own movement, damage or collision.
const S=25/12;
const names=['gantry-beam','post','hoist','spreader','jaw-left','jaw-right','rope','load','wall'];
export default class CargoCraneC1Art{
 static preload(s){for(const n of names)s.load.image('cargo-c1-'+n,`assets/images/rework/cargo-c1-final/${n}.png`);}
 constructor(f,c,spec){
  this.s=f.s;this.c=c;this.ropes=[];this.items=[];this.open=0;
  c.claw.destroy();c.box.destroy();
  c.claw=this.image('spreader',c.x-40,c.clawY,12).setOrigin(0,-20/(26*S));
  c.box=this.loadSprite(c.x,c.y,c.loadW,c.loadH);
  this.left=this.image('jaw-left',0,0,13).setOrigin(.5,.13);this.right=this.image('jaw-right',0,0,13).setOrigin(.5,.13);
  this.image('hoist',c.loadX+c.loadW/2-110*S,c.top+85,-4);
  this.image('gantry-beam',spec.x,c.top,24);
  for(const x of [spec.x,spec.x+spec.w-64]){
   const stop=x<7232?1856:3350;
   this.tile('post',x,c.top+112,64,stop-c.top-112,-48);
   this.s.add.image(x+32,c.top+186,'cargo-final-halo').setScale(S).setAlpha(.15).setDepth(-47);
   this.s.add.image(x+32,c.top+186,'cargo-final-lamp').setScale(S).setDepth(-46);
  }
  this.tile('wall',6400,1100,4000,2250,-77);
 }
 image(n,x,y,depth){const o=this.s.add.image(x,y,'cargo-c1-'+n).setOrigin(0).setScale(S).setDepth(depth);this.items.push(o);return o;}
 tile(n,x,y,w,h,depth){const im=this.s.textures.get('cargo-c1-'+n).getSourceImage();for(let dy=0;dy<h;dy+=im.height*S)for(let dx=0;dx<w;dx+=im.width*S)this.image(n,x+dx,y+dy,depth).setCrop(0,0,Math.min(im.width,(w-dx)/S),Math.min(im.height,(h-dy)/S));}
 loadSprite(x,y,w,h){const im=this.s.textures.get('cargo-c1-load').getSourceImage(),o=this.image('load',x,y,-8);return o.setOrigin((im.width*S-w)/(2*im.width*S),(im.height*S-h)/(im.height*S));}
 update(){
  const c=this.c,a=c.angle,point=(x,y)=>cranePoint(c,x,y);
  this.open+=(Number(c.phase!=='suspended')-this.open)*.12;
  if(c.phase==='suspended')c.box.setPosition(...point(40,74)).setRotation(a);
  this.left.setPosition(...point(24,30)).setRotation(a+this.open*.55);
  this.right.setPosition(...point(c.loadW+56,30)).setRotation(a-this.open*.55);
  const start=[c.loadX+c.loadW/2,c.top+225],end=point(c.loadW/2+40,20),dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)-Math.PI/2,segment=this.s.textures.get('cargo-c1-rope').getSourceImage().height*S,n=Math.ceil(len/segment);
  while(this.ropes.length<n)this.ropes.push(this.image('rope',0,0,-5).setOrigin(.5,0));
  this.ropes.forEach((o,i)=>{o.setVisible(i<n);if(i<n)o.setPosition(start[0]+dx*i*segment/len,start[1]+dy*i*segment/len).setRotation(angle).setCrop(0,0,4,Math.min(segment,len-i*segment)/S);});
 }
}
