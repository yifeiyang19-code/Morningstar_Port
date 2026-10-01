// Approved material direction, 2026-09-29. Image-only assembly, no geometry mutations.
export const CARGO_ART_SCOPE={x:3232,y:4096,w:4000,h:2250};
export const CARGO_UPPER_ART_SCOPE={x:3232,y:1856,w:4000,h:2240};
export const CARGO_PIXEL_SCALE=25/12;
const Z=12/25,S=CARGO_PIXEL_SCALE;
const names=['crate-blue','crate-red','crate-yellow','crate-damaged','beam','joint','wall','post','foot','lamp','halo'];
const intersects=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h;
function tile(c,im,sx,sy,sw,sh,x,y,w,h){for(let dy=0;dy<h;dy+=sh)for(let dx=0;dx<w;dx+=sw){const cw=Math.min(sw,w-dx),ch=Math.min(sh,h-dy);c.drawImage(im,sx,sy,cw,ch,x+dx,y+dy,cw,ch);}}
// Repeat, never stretch, the panels between fixed-size corners and frame strips.
function framed(c,im,w,h,b=13){const iw=im.width,ih=im.height;b=Math.min(b,Math.floor(w/3),Math.floor(h/3));
 const xs=[0,b,iw-b],ys=[0,b,ih-b],sw=[b,iw-b*2,b],sh=[b,ih-b*2,b],dx=[0,b,w-b],dy=[0,b,h-b],dw=[b,w-b*2,b],dh=[b,h-b*2,b];
 for(let row=0;row<3;row++)for(let col=0;col<3;col++)tile(c,im,xs[col],ys[row],sw[col],sh[row],dx[col],dy[row],dw[col],dh[row]);
}
export default class CargoSliceArt{
 static preload(s){for(const name of names)s.load.image('cargo-final-'+name,`assets/images/rework/cargo-lower-final/${name}.png`);for(const name of ['portal-beam','portal-left','portal-right','upper-wall','upper-post','upper-yellow-large'])s.load.image('cargo-final-'+name,`assets/images/rework/cargo-upper-final/${name}.png`);}
 constructor(s,d,scope=CARGO_ART_SCOPE){this.s=s;this.d=d;this.scope=scope;this.upper=scope===CARGO_UPPER_ART_SCOPE;this.objects=[];this.rebuild();s.events.once('shutdown',()=>this.objects.forEach(o=>o.destroy()));}
 exclude(c,view){const R=this.scope;c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);c.rect(R.x,R.y,R.w,R.h);c.clip('evenodd');}
 texture(name,w,h,mode='frame'){
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));const key=`cargo-final-built-${name}-${w}-${h}-${mode}`;
  if(!this.s.textures.exists(key)){const t=this.s.textures.createCanvas(key,w,h),c=t.context,im=this.s.textures.get('cargo-final-'+name).getSourceImage();c.imageSmoothingEnabled=false;
   if(mode==='tile')tile(c,im,0,0,im.width,im.height,0,0,w,h);else framed(c,im,w,h,name==='beam'?3:13);t.refresh();
  }return key;
 }
 image(key,x,y,depth,alpha=1,clip=true){
  const R=this.scope,im=this.s.textures.get(key).getSourceImage(),o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(depth).setAlpha(alpha);
  if(clip){const l=Math.max(0,Math.round((R.x-x)*Z)),t=Math.max(0,Math.round((R.y-y)*Z)),r=Math.min(im.width,Math.round((R.x+R.w-x)*Z)),b=Math.min(im.height,Math.round((R.y+R.h-y)*Z));o.setCrop(l,t,Math.max(0,r-l),Math.max(0,b-t));}
  this.objects.push(o);return o;
 }
 tileWall(r,anchorX,anchorY,depth){
  const key='cargo-c1-wall',im=this.s.textures.get(key).getSourceImage(),tw=im.width*S,th=im.height*S;
  const firstX=anchorX+Math.floor((r.x-anchorX)/tw)*tw,firstY=anchorY+Math.floor((r.y-anchorY)/th)*th;
  for(let y=firstY;y<r.y+r.h;y+=th)for(let x=firstX;x<r.x+r.w;x+=tw){
   const l=Math.max(0,(r.x-x)/S),t=Math.max(0,(r.y-y)/S),right=Math.min(im.width,(r.x+r.w-x)/S),bottom=Math.min(im.height,(r.y+r.h-y)/S);
   const o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(depth);
   o.setCrop(l,t,right-l,bottom-t);this.objects.push(o);
  }
 }
 crate(b){
  const R=this.scope;
  if(!b.graybox||b.x<R.x||b.x+b.w>R.x+R.w||b.y<R.y||b.y+b.h>(this.upper?R.y+R.h+1:6273))return null;
  const w=Math.round(b.w*Z),h=Math.round(b.h*Z);
  const approvedColor=this.upper?(b.bearing==='R6'?({4650:'yellow',5250:'red',6750:'blue'})[b.x]:b.bearing==='R7'&&b.x===6760?'yellow':null):null;
  const color=approvedColor??['blue','red','yellow'][b.color%3];
  const material=this.upper&&b.w===512&&b.h===512&&color==='yellow'?'upper-yellow-large':'crate-'+color;
  b.artDamageKey=this.texture('crate-damaged',w,h);
  const sprite=this.s.add.image(b.x,b.y,this.texture(material,w,h)).setScale(S).setDepth(-12);
  // Position remains the physics top-left even when the visible raster rounds by <1 world unit.
  sprite.setOrigin((w*S-b.w)/(2*w*S),(h*S-b.h)/(h*S));return sprite;
 }
 rebuild(){
  const R=this.scope;
  this.objects.forEach(o=>o.destroy());this.objects=[];
  // Continue the same C1/C2 wall grid in both approved slices, cropped to their own scopes.
  this.tileWall(R,6400,1100,-75);
  for(const b of this.d.cargoMass.rear)if(!this.upper&&intersects(b,R)){
   const w=Math.round(b.w*Z),h=Math.round(b.h*Z);this.image(this.texture('crate-blue',w,h),b.x+(b.w-w*S)/2,b.y+b.h-h*S,-65,.10);
  }
  for(const p of this.d.cargoMass.posts)if(intersects(p,R)){
   const y=Math.max(R.y,p.y),h=Math.min(p.y+p.h,R.y+R.h)-y;
   this.image(this.texture(this.upper?'upper-post':'post',Math.round(p.w*Z),Math.round(h*Z),'tile'),p.x,y,-50);
   this.image('cargo-final-foot',p.x+(p.w-42*S)/2,p.y+p.h-7*S,-49);
  }
  const beams=this.d.art.filter(o=>o.layer>8&&o.w>300&&o.h<=112&&intersects(o,R)&&!(this.upper&&o.tag==='D')&&['cargoBlock','deck','sampleDeck'].includes(o.kind));
  for(const b of beams){
   this.image(this.texture('beam',Math.round(b.w*Z),Math.round(b.h*Z)),b.x,b.y,24);
   for(const p of this.d.cargoMass.posts)if(p.x>=b.x&&p.x<b.x+b.w&&p.y<=b.y+b.h&&p.y+p.h>=b.y){
    this.image('cargo-final-joint',p.x+(p.w-46*S)/2,b.y,25);
    if([4350,7050].includes(p.x)&&b.y<6000){const x=p.x+p.w/2,y=b.y+b.h+58;
     this.image('cargo-final-halo',x-64*S,y-64*S,-48,.13);
     this.image('cargo-final-lamp',x-15*S,y-15*S,-47);
    }
   }
  }
  if(this.upper){
   // The small summit portal is extracted as full-height parts, not repeated generic tiles.
   const frame=this.d.cargoMass.features.find(f=>f.tag==='D');
   if(frame&&this.d.art.some(o=>o.tag==='D')){
    const legs=this.d.art.filter(o=>o.tag==='DP1'||o.tag==='DP2');
    this.image('cargo-final-portal-beam',frame.x,frame.y,24);
    for(const p of legs){
     const key=p.tag==='DP1'?'portal-left':'portal-right';
     this.image('cargo-final-'+key,p.x,p.y,-49);
     this.image('cargo-final-halo',p.x+p.w/2-64*S,p.y+80-64*S,-50,.10);
    }
   }
  }
 }
}
