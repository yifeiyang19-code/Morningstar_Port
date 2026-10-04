// Cropped from the user's approved left-tower camera concepts, 2026-10-03.
// Raster presentation only. Geometry and route ownership remain in regions/west.js.
export const WEST_MATERIAL_SCALE=25/12;
const NAMES=['beam','beam-belly','brace-left','brace-right','wall','rear-rib'];
export const WEST_TOWER_MATERIAL_ASSETS=NAMES.map(name=>({order:18,type:'image',key:'west-material-'+name,url:`assets/images/regions/west/approved-material/${name}.png`}));
const hit=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h;
const supported=(o)=>o.westGrey&&o.kind==='westBlock'&&!o.shaftWall&&o.w>0&&o.h>=40&&o.h<=80&&(
 /^West atrium /.test(o.name)||/ bay$/.test(o.name)||/^West crown .* landing$/.test(o.name)||/^West (A2 threshold|2F wind exit approach|roof threshold)$/.test(o.name));
export default class WestTowerMaterialArt {
 constructor(s,d){this.s=s;this.d=d;this.surfaces=d.art.filter(supported);}
 raster(name){return this.s.textures.get('west-material-'+name).getSourceImage();}
 // Repeat/crop pixels at one fixed scale. Never resize either axis to fit geometry.
 tile(c,name,r,anchorX=r.x,anchorY=r.y){
  const im=this.raster(name),S=WEST_MATERIAL_SCALE,tw=im.width*S,th=im.height*S;
  const left=anchorX+Math.floor((r.x-anchorX)/tw)*tw,top=anchorY+Math.floor((r.y-anchorY)/th)*th;
  c.save();c.imageSmoothingEnabled=false;c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();
  for(let y=top;y<r.y+r.h;y+=th)for(let x=left;x<r.x+r.w;x+=tw)c.drawImage(im,x,y,tw,th);
  c.restore();
 }
 image(c,name,x,y){const im=this.raster(name),S=WEST_MATERIAL_SCALE;c.save();c.imageSmoothingEnabled=false;c.drawImage(im,x,y,im.width*S,im.height*S);c.restore();}
 drawObject(c,o,view){
  if(!o.westGrey)return false;
  if(o.kind==='stairs'){
   const a=o.x1<o.x2?[o.x1,o.y1]:[o.x2,o.y2],b=o.x1<o.x2?[o.x2,o.y2]:[o.x1,o.y1];
   const length=Math.hypot(b[0]-a[0],b[1]-a[1]),angle=Math.atan2(b[1]-a[1],b[0]-a[0]),im=this.raster('beam'),S=WEST_MATERIAL_SCALE;
   c.save();c.beginPath();c.moveTo(o.x1,o.y1);c.lineTo(o.x2,o.y2);c.lineTo(o.x2,o.y2+40);c.lineTo(o.x1,o.y1+40);c.closePath();c.clip();
   c.translate(a[0],a[1]);c.rotate(angle);c.imageSmoothingEnabled=false;
   for(let x=0;x<length;x+=im.width*S)c.drawImage(im,x,0,im.width*S,im.height*S);
   c.restore();return true;
  }
  if(o.name==='West balcony bracket')return true; // replaced by visible diagonal wall supports.
  if(o.name==='West floor grate')return true; // no fixed shaft-jet surface fixtures
  if(!o.w||!o.h||!hit(o,view))return o.kind==='westBlock';
  if(o.name==='West grey interior'){this.tile(c,'wall',o,160,128);return true;}
  if(o.name==='West frame'){
   c.save();c.globalAlpha*=.22;this.tile(c,'rear-rib',o,o.x,128);c.restore();return true;
  }
  if(o.name==='West slab underside pipe'){this.tile(c,'beam-belly',o);return true;}
  if(o.shaftWall){this.tile(c,'rear-rib',o);return true;}
  if(supported(o)){this.tile(c,'beam',o);return true;}
  return false;
 }
 // Hook after the generic back-layer rendering. Supports remain behind the player.
 drawSupportsBack(c,view){
  for(const o of this.surfaces){
   const box={x:o.x,y:o.y+o.h,w:o.w,h:120};if(!hit(box,view))continue;
   const S=WEST_MATERIAL_SCALE,left=this.raster('brace-left'),right=this.raster('brace-right');
   this.image(c,'brace-left',o.x,o.y+o.h-2);
   if(o.w>220)this.image(c,'brace-right',o.x+o.w-right.width*S,o.y+o.h-2);
   // W21's one bracket is attached to the rear wall, not a new collision post.
  }
 }
}
