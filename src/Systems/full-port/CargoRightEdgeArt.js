// Finish only the approved right-edge geometry with its existing raster materials.
const S=25/12,Z=12/25;
const P7_START=4530,MAST_START=2490;
export default class CargoRightEdgeArt{
 static preload(s){
  s.load.image('cargo-right-edge-mast-lower','assets/images/regions/cargo/right-edge/mast-lower.png');
  s.load.image('cargo-right-edge-p7-post','assets/images/regions/cargo/right-edge/p7-post-connected.png');
 }
 constructor(s,d,builder){
  this.s=s;this.items=[];this.cuts=new Map();
  const p7=d.cargoMass.posts.find(p=>p.tag==='P7');
  if(p7){
   const r={x:p7.x,y:P7_START,w:p7.w,h:p7.y+p7.h-P7_START};
   this.cuts.set(p7.id,r);
   // Match C2's original 317px phase; the local raster fills only transparent cap padding.
   this.tile('cargo-right-edge-p7-post',r,p7.x,p7.y+112,-48);
  }
  const mast=d.art.find(o=>o.tag==='CP');
  if(mast){
   this.cuts.set(mast.id,{x:mast.x,y:MAST_START,w:mast.w,h:mast.y+mast.h-MAST_START});
   // This dedicated part reuses the upper mast's exact 152px period and bolted plate.
   this.image('cargo-right-edge-mast-lower',mast.x,MAST_START,-53);
  }
  // The interface wall is real and unchanged. Tile the approved blue-steel
  // raster only inside its footprint, leaving the 320-wide chute unobstructed.
  const chuteWall=d.solids.find(r=>r.name==='Cargo chute right wall');
  if(chuteWall)this.tile('cargo-final-post',chuteWall,chuteWall.x,chuteWall.y,-49);
  const ramp=d.stairs.find(r=>r.tag==='E');
  if(ramp){
   this.cuts.set(ramp.id,{ramp});
   const length=Math.hypot(ramp.x2-ramp.x1,ramp.y2-ramp.y1);
   const key=builder.texture('beam',Math.round(length*Z),Math.round(40*Z));
   this.image(key,ramp.x1,ramp.y1,24).setRotation(Math.atan2(ramp.y2-ramp.y1,ramp.x2-ramp.x1));
  }
  const landing=d.art.find(o=>o.tag==='E landing');
  if(landing){
   this.cuts.set(landing.id,landing);
   this.image(builder.texture('beam',Math.round(landing.w*Z),Math.round(landing.h*Z)),landing.x,landing.y,24);
   // Reuse the approved native bolted plate; its outer edge meets the actual
   // landing end. This is a cap, not a new ledge or a collision extension.
   const capKey='cargo-east-lit-joint',cap=this.s.textures.get(capKey).getSourceImage();
   this.image(capKey,landing.x+landing.w-cap.width*S,landing.y,25);
  }
  s.events.once('shutdown',()=>this.items.forEach(o=>o.destroy()));
 }
 image(key,x,y,depth){const o=this.s.add.image(x,y,key).setOrigin(0).setScale(S).setDepth(depth);this.items.push(o);return o;}
 tile(key,r,anchorX,anchorY,depth){
  const im=this.s.textures.get(key).getSourceImage(),tw=im.width*S,th=im.height*S;
  const firstX=anchorX+Math.floor((r.x-anchorX)/tw)*tw,firstY=anchorY+Math.floor((r.y-anchorY)/th)*th;
  for(let y=firstY;y<r.y+r.h;y+=th)for(let x=firstX;x<r.x+r.w;x+=tw){
   const left=Math.max(0,(r.x-x)/S),top=Math.max(0,(r.y-y)/S);
   const right=Math.min(im.width,(r.x+r.w-x)/S),bottom=Math.min(im.height,(r.y+r.h-y)/S);
   this.image(key,x,y,depth).setCrop(left,top,right-left,bottom-top);
  }
 }
 replaces(o){return this.cuts.has(o.id);}
 exclude(c,view,o){
  const cut=this.cuts.get(o.id);if(!cut)return;
  c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);
  if(cut.ramp){
   // Collision data defines the crop; these paths are masks, never visible artwork.
   const r=cut.ramp;c.moveTo(r.x1,r.y1);c.lineTo(r.x2,r.y2);c.lineTo(r.x2,r.y2+40);c.lineTo(r.x1,r.y1+40);c.closePath();
  }else c.rect(cut.x,cut.y,cut.w,cut.h);
  c.clip('evenodd');
 }
}
