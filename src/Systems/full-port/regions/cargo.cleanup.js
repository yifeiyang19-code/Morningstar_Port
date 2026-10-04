// Regional presentation policy: no wall/scenery artwork in Cargo and the west tower.
// Clipping paths below are masks only, never visible painted environment assets.
const END_X=11264,GROUND_Y=6272,S=25/12;
const backgroundNames=new Set(['Cargo quiet backdrop','Cargo distant silhouette','Cargo rear stack','West enclosed interior']);
const backgroundTextures=new Set(['cargo-c1-wall','cargo-c3-warehouse','cargo-wall-sample','cargo-west-neighbor-wall']);
export function isRemovedCargoBackdrop(o){return backgroundNames.has(o.name);}
export default function installCargoCleanup(art,s,data){
 const drawWall=art.wall,drawObject=art.object,invalidate=art.invalidate;
 art.wall=function(c,o,view){
  c.save();c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);
  c.rect(96,0,END_X-96,GROUND_Y);c.clip('evenodd');drawWall.call(this,c,o,view);c.restore();
 };
 art.object=function(c,o,view){
  if(isRemovedCargoBackdrop(o))return;
  // Remove lamps that were attached solely to the deleted west interior walls.
  if(o.kind==='part'&&o.part==='lamp'&&o.x>=960&&o.x<3232&&o.y<GROUND_Y)return;
  c.save();if(this.cargoRightEdge?.replaces(o))this.cargoRightEdge.exclude(c,view,o);
  drawObject.call(this,c,o,view);c.restore();
 };
 const sync=()=>{
  for(const o of s.children.list){
   const key=o.texture?.key;
   if(backgroundTextures.has(key)||o.depth===-65&&(key?.startsWith('cargo-final-built-crate-')||key?.startsWith('cargo-east-built-crate-')))o.setVisible(false);
   if(key==='full-port-night'){
    const source=o.texture.getSourceImage(),right=o.x+source.width*o.scaleX;
    if(right<=END_X)o.setVisible(false);
    else if(o.x<END_X){const left=(END_X-o.x)/o.scaleX;o.setCrop(left,0,source.width-left,source.height);}
   }
  }
  const gate=s.facilities?.chuteDoor;
  if(gate?.texture?.key==='cargo-greybox'&&art.cargoEast){
   const r=data.chuteGate,w=Math.round(r.w/S),h=Math.round(r.h/S);
   gate.setTexture(art.cargoEast.texture('beam',w,h)).clearTint().setScale(S)
    .setOrigin((w*S-r.w)/(2*w*S),(h*S-r.h)/(h*S));
  }
 };
 art.invalidate=function(){invalidate.call(this);sync();};
 sync();s.events.on('postupdate',sync);
 s.events.once('shutdown',()=>s.events.off('postupdate',sync));
 return {sync};
}
