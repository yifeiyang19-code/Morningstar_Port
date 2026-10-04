import {cranePoint} from './CargoCraneMotion.js';
// C2 approved presentation, 2026-09-29. Positions and mechanics remain owned by the layout/motion.
const S=25/12,Z=12/25;
export default class CargoCraneC2Art{
 static preload(s){for(const n of ['gantry-beam','hoist'])s.load.image('cargo-c2-'+n,`assets/images/rework/cargo-c2-final/${n}.png`);}
 static crate(s,b){
  if(s.art.reviewGrey||!b.graybox||b.cluster!=='cargo'||b.x+b.w<=9100||b.x>=11314||b.y+b.h<=3350||b.y>=4530)return null;
  const w=Math.round(b.w*Z),h=Math.round(b.h*Z),color=({8700:'blue',9310:'yellow',9370:'red'})[b.x]??['blue','red','yellow'][b.color%3];
  b.artDamageKey=s.art.cargoSlice.texture('crate-damaged',w,h);
  return s.add.image(b.x,b.y,s.art.cargoSlice.texture('crate-'+color,w,h)).setScale(S).setDepth(-12).setOrigin((w*S-b.w)/(2*w*S),(h*S-b.h)/(h*S));
 }
 constructor(f,c,spec){
  this.s=f.s;this.c=c;this.items=[];this.ropes=[];this.open=0;
  c.claw.destroy();c.box.destroy();
  // C2 contact is local y=0. Keep the raster top on that line instead of C1's +20 offset.
  c.claw=this.image('spreader',c.x-40,c.clawY,12);
  c.box=this.loadSprite(c.x,c.y,c.loadW,c.loadH);
  this.left=this.image('jaw-left',0,0,13).setOrigin(.5,.13);this.right=this.image('jaw-right',0,0,13).setOrigin(.5,.13);
  this.image('hoist',c.loadX+c.loadW/2-80*S,c.top+65,-4);
  this.image('gantry-beam',spec.x,c.top,24);
  // Continue the existing C1 wall grid behind this slice; overlap stays behind C1's approved art.
  this.tile('wall',{x:9100,y:2280,w:2214,h:2250},6400,1100,-78);
  this.tile('post',{x:spec.x,y:3350,w:64,h:1180},spec.x,1392,-48);
  this.tile('post',{x:spec.x+spec.w-64,y:c.top+112,w:64,h:4530-c.top-112},spec.x+spec.w-64,c.top+112,-48);
  for(const x of [spec.x+32,spec.x+spec.w-32]){
   this.s.add.image(x,c.top+166,'cargo-final-halo').setScale(S).setAlpha(.15).setDepth(-47);
   this.s.add.image(x,c.top+166,'cargo-final-lamp').setScale(S).setDepth(-46);
  }
 }
 image(n,x,y,depth){const prefix=['gantry-beam','hoist'].includes(n)?'cargo-c2-':'cargo-c1-',o=this.s.add.image(x,y,prefix+n).setOrigin(0).setScale(S).setDepth(depth);this.items.push(o);return o;}
 tile(n,r,anchorX,anchorY,depth){
  const im=this.s.textures.get('cargo-c1-'+n).getSourceImage(),tw=im.width*S,th=im.height*S;
  const firstX=anchorX+Math.floor((r.x-anchorX)/tw)*tw,firstY=anchorY+Math.floor((r.y-anchorY)/th)*th;
  for(let y=firstY;y<r.y+r.h;y+=th)for(let x=firstX;x<r.x+r.w;x+=tw){
   const l=Math.max(0,(r.x-x)/S),t=Math.max(0,(r.y-y)/S),right=Math.min(im.width,(r.x+r.w-x)/S),bottom=Math.min(im.height,(r.y+r.h-y)/S);
   this.image(n,x,y,depth).setCrop(l,t,right-l,bottom-t);
  }
 }
 loadSprite(x,y,w,h){const im=this.s.textures.get('cargo-c1-load').getSourceImage();return this.image('load',x,y,-8).setOrigin((im.width*S-w)/(2*im.width*S),(im.height*S-h)/(im.height*S));}
 update(){
  const c=this.c,a=c.angle,point=(x,y)=>cranePoint(c,x,y);this.open+=(Number(c.phase!=='suspended')-this.open)*.12;
  if(c.phase==='suspended')c.box.setPosition(...point(40,74)).setRotation(a);
  this.left.setPosition(...point(24,20)).setRotation(a+this.open*.55);
  this.right.setPosition(...point(c.loadW+56,20)).setRotation(a-this.open*.55);
  const start=[c.loadX+c.loadW/2,c.top+195],end=point(c.loadW/2+40,0),dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)-Math.PI/2,segment=this.s.textures.get('cargo-c1-rope').getSourceImage().height*S,n=Math.ceil(len/segment);
  while(this.ropes.length<n)this.ropes.push(this.image('rope',0,0,-5).setOrigin(.5,0));
  this.ropes.forEach((o,i)=>{o.setVisible(i<n);if(i<n)o.setPosition(start[0]+dx*i*segment/len,start[1]+dy*i*segment/len).setRotation(angle).setCrop(0,0,4,Math.min(segment,len-i*segment)/S);});
 }
}
