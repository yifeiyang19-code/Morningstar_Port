// Approved eastern Cargo material slice. Presentation only: layout and physics stay locked.
export const CARGO_EAST_ART_SCOPE={x:7232,y:4096,w:4000,h:2250};
export const CARGO_EAST_C2_KEEP={x:9100,y:3350,w:2214,h:1180};
const S=25/12,Z=12/25;
const LIGHTING_MODULES=['crate-blue','crate-red','crate-yellow','crate-damaged','crate-blue-tall','crate-red-tall','crate-yellow-tall','crate-damaged-tall','beam','joint','east-wall'];
function tileRaster(c,im,sx,sy,sw,sh,x,y,w,h){
 for(let dy=0;dy<h;dy+=sh)for(let dx=0;dx<w;dx+=sw){const cw=Math.min(sw,w-dx),ch=Math.min(sh,h-dy);c.drawImage(im,sx,sy,cw,ch,x+dx,y+dy,cw,ch);}
}
function frameRaster(c,im,w,h,b){
 const iw=im.width,ih=im.height;b=Math.min(b,Math.floor(w/3),Math.floor(h/3));
 const xs=[0,b,iw-b],ys=[0,b,ih-b],sw=[b,iw-b*2,b],sh=[b,ih-b*2,b],dx=[0,b,w-b],dy=[0,b,h-b],dw=[b,w-b*2,b],dh=[b,h-b*2,b];
 for(let row=0;row<3;row++)for(let col=0;col<3;col++)tileRaster(c,im,xs[col],ys[row],sw[col],sh[row],dx[col],dy[row],dw[col],dh[row]);
}
const hit=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h;
const COLORS={F12:'yellow',F13:'yellow',F14:'red',F15:'blue',F16:'blue',F18:'blue',F19:'yellow',F20:'red',F27:'yellow',F28:'blue',F29:'red',F30:'yellow',F31:'yellow',F32:'red',F33:'yellow',F54:'yellow',F57:'blue',F58:'yellow',F59:'red',F60:'yellow',F61:'red',F62:'red',F63:'yellow',F64:'yellow',F65:'red',F66:'blue',F67:'yellow',F68:'red',F70:'yellow',F71:'red'};
const intersection=(a,b)=>({x:Math.max(a.x,b.x),y:Math.max(a.y,b.y),w:Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h:Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)});
// Rectangular raster crops retain approved C2 pixels and all pixels outside this screen.
function fragments(r){
 const a=intersection(r,CARGO_EAST_ART_SCOPE);if(a.w<=0||a.h<=0)return [];
 const b=intersection(a,CARGO_EAST_C2_KEEP);if(b.w<=0||b.h<=0)return [a];
 return [{x:a.x,y:a.y,w:a.w,h:b.y-a.y},{x:a.x,y:b.y+b.h,w:a.w,h:a.y+a.h-b.y-b.h},{x:a.x,y:b.y,w:b.x-a.x,h:b.h},{x:b.x+b.w,y:b.y,w:a.x+a.w-b.x-b.w,h:b.h}].filter(p=>p.w>0&&p.h>0);
}
export default class CargoEastArt{
 static preload(s){for(const n of LIGHTING_MODULES)s.load.image('cargo-east-lit-'+n,`assets/images/rework/cargo-east-final/lighting/${n}.png`);}
 constructor(s,d,builder){this.s=s;this.d=d;this.builder=builder;this.scope=CARGO_EAST_ART_SCOPE;this.objects=[];this.rebuild();s.events.once('shutdown',()=>this.objects.forEach(o=>o.destroy()));}
 texture(name,w,h){
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));const key=`cargo-east-built-${name}-${w}-${h}`;
  if(!this.s.textures.exists(key)){
   const t=this.s.textures.createCanvas(key,w,h),c=t.context,im=this.s.textures.get('cargo-east-lit-'+name).getSourceImage();c.imageSmoothingEnabled=false;
   frameRaster(c,im,w,h,name==='beam'?3:13);t.refresh();
  }
  return key;
 }
 exclude(c,view){
  c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);
  for(const r of fragments(this.scope))c.rect(r.x,r.y,r.w,r.h);
  c.clip('evenodd');
 }
 image(key,x,y,depth,alpha=1){
  const im=this.s.textures.get(key).getSourceImage();
  for(const r of fragments({x,y,w:im.width*S,h:im.height*S})){
   const o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(depth).setAlpha(alpha);
   o.setCrop((r.x-x)/S,(r.y-y)/S,r.w/S,r.h/S);this.objects.push(o);
  }
 }
 tile(key,r,anchorX,anchorY,depth,alpha=1){
  const im=this.s.textures.get(key).getSourceImage(),tw=im.width*S,th=im.height*S;
  const left=anchorX+Math.floor((r.x-anchorX)/tw)*tw,top=anchorY+Math.floor((r.y-anchorY)/th)*th;
  for(let y=top;y<r.y+r.h;y+=th)for(let x=left;x<r.x+r.w;x+=tw){
   const box=intersection({x,y,w:tw,h:th},r);
   for(const q of fragments(box)){
    const o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(depth).setAlpha(alpha);
    o.setCrop((q.x-x)/S,(q.y-y)/S,q.w/S,q.h/S);this.objects.push(o);
   }
  }
 }
 crate(b){
  if(!b.graybox||b.cluster!=='cargo'||!hit(b,this.scope))return null;
  // Moving front loads are whole sprites. Never bake them into a cropped background.
  const w=Math.round(b.w*Z),h=Math.round(b.h*Z),color=COLORS[b.tag]??['blue','red','yellow'][b.color%3],suffix=b.h>256?'-tall':'';
  b.artDamageKey=this.texture('crate-damaged'+suffix,w,h);
  return this.s.add.image(b.x,b.y,this.texture('crate-'+color+suffix,w,h)).setScale(S).setDepth(-12).setOrigin((w*S-b.w)/(2*w*S),(h*S-b.h)/(h*S));
 }
 drawRamps(c,view){
  const R=this.scope;c.save();c.beginPath();c.rect(R.x,R.y,R.w,R.h);c.clip();c.imageSmoothingEnabled=false;
  for(const r of this.d.stairs)if(r.tag==='E'){
   const box={x:Math.min(r.x1,r.x2),y:Math.min(r.y1,r.y2),w:Math.abs(r.x2-r.x1),h:Math.abs(r.y2-r.y1)+40};
   if(!hit(box,R)||!hit(box,view))continue;
   const length=Math.hypot(r.x2-r.x1,r.y2-r.y1),key=this.texture('beam',Math.round(length*Z),Math.round(40*Z)),im=this.s.textures.get(key).getSourceImage();
   c.save();c.translate(r.x1,r.y1);c.rotate(Math.atan2(r.y2-r.y1,r.x2-r.x1));c.scale(S,S);c.drawImage(im,0,0);c.restore();
  }
  c.restore();
 }
 rebuild(){
  this.objects.forEach(o=>o.destroy());this.objects=[];const R=this.scope;
  // Share C1/C2's bitmap and world grid; fragments preserve the approved C2 rectangle.
  this.tile('cargo-c1-wall',R,6400,1100,-75);
  for(const b of this.d.cargoMass.rear)if(hit(b,R)){
   const w=Math.round(b.w*Z),h=Math.round(b.h*Z);
   this.image(this.texture('crate-blue',w,h),b.x+(b.w-w*S)/2,b.y+b.h-h*S,-65,.025);
  }
  for(const p of this.d.cargoMass.posts)if(hit(p,R)){
   // P5 already has C2's original shaft down to 4530. Continue that exact pixel grid.
   if(p.tag==='P5')this.tile('cargo-c1-post',{x:p.x,y:4530,w:p.w,h:p.y+p.h-4530},p.x,1392,-50);
   else this.tile('cargo-final-post',{x:p.x,y:p.y,w:p.w,h:p.h},p.x,p.y,-50);
   this.image('cargo-final-foot',p.x+(p.w-42*S)/2,p.y+p.h-7*S,-49);
  }
  const beams=this.d.art.filter(o=>o.layer>8&&o.w>300&&o.h<=112&&hit(o,R)&&['cargoBlock','deck','sampleDeck'].includes(o.kind));
  for(const b of beams){
   this.image(this.texture('beam',Math.round(b.w*Z),Math.round(b.h*Z)),b.x,b.y,24);
   for(const p of this.d.cargoMass.posts)if(p.x>=b.x&&p.x<b.x+b.w&&p.y<=b.y+b.h&&p.y+p.h>=b.y){
    this.image('cargo-east-lit-joint',p.x+(p.w-46*S)/2,b.y,25);
    if(['P4','P5'].includes(p.tag)&&b.y<6000){const x=p.x+p.w/2,y=b.y+b.h+58;
     this.image('cargo-final-halo',x-64*S,y-64*S,-48,.13);
     this.image('cargo-final-lamp',x-15*S,y-15*S,-47);
    }
   }
  }
 }
}
