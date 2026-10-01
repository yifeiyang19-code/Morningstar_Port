// Approved four-crate gap slice only. Raster presentation leaves all physics untouched.
export const CARGO_EAST_GAP_ART_SCOPE={x:7232,y:3350,w:1868,h:746};
export const CARGO_EAST_GAP_CRATE_TAGS=['F10','F51','F52','F53'];
const S=25/12;
export default class CargoEastGapArt{
 static preload(s){
  for(const tag of CARGO_EAST_GAP_CRATE_TAGS)for(const suffix of ['', '-damaged'])s.load.image('cargo-east-gap-crate-'+tag+suffix,`assets/images/rework/cargo-east-gap-final/crate-${tag}${suffix}.png`);
 }
 constructor(s){this.s=s;this.scope=CARGO_EAST_GAP_ART_SCOPE;this.objects=[];this.rebuild();s.events.once('shutdown',()=>this.objects.forEach(o=>o.destroy()));}
 exclude(c,view){
  const r=this.scope;c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);c.rect(r.x,r.y,r.w,r.h);c.clip('evenodd');
 }
 crate(b){
  if(!b.graybox||b.cluster!=='cargo'||!CARGO_EAST_GAP_CRATE_TAGS.includes(b.tag))return null;
  const key='cargo-east-gap-crate-'+b.tag,im=this.s.textures.get(key).getSourceImage(),w=im.width*S,h=im.height*S;
  b.artDamageKey=key+'-damaged';
  // Whole independent sprites remain owned by the existing move/fall/damage systems.
  return this.s.add.image(b.x,b.y,key).setScale(S).setDepth(-12).setOrigin((w-b.w)/(2*w),(h-b.h)/h);
 }
 rebuild(){
  this.objects.forEach(o=>o.destroy());this.objects=[];const r=this.scope,key='cargo-c1-wall',im=this.s.textures.get(key).getSourceImage();
  // Share C1/C2's bitmap and world grid. Only the original gap rectangle is visible.
  const tw=im.width*S,th=im.height*S,anchorX=6400,anchorY=1100;
  const firstX=anchorX+Math.floor((r.x-anchorX)/tw)*tw,firstY=anchorY+Math.floor((r.y-anchorY)/th)*th;
  for(let y=firstY;y<r.y+r.h;y+=th)for(let x=firstX;x<r.x+r.w;x+=tw){
   const l=Math.max(0,(r.x-x)/S),t=Math.max(0,(r.y-y)/S),right=Math.min(im.width,(r.x+r.w-x)/S),bottom=Math.min(im.height,(r.y+r.h-y)/S);
   const o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(-75);
   o.setCrop(l,t,right-l,bottom-t);this.objects.push(o);
  }
 }
}
