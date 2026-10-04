// Temporary placeholder: crop/repeat existing steel pixels at their native scale.
// Dedicated effects may replace this view; the rule surfaces remain independent.
const SCALE=25/12;
export default class FullPortConsoleSurfaces {
 constructor(scene){this.s=scene;this.views=new Map();}
 sync(surfaces){
  const s=this.s,ids=new Set(surfaces.map(row=>row.id));
  for(const [id,view] of this.views)if(!ids.has(id)){view.destroy();this.views.delete(id);}
  if(!surfaces.length)return;
  const key='port-part-sampleBeam';
  if(!s.textures.exists(key))s.art.parts.sprite('sampleBeam',0,0,SCALE,18).destroy();
  const texture=s.textures.get(key);
  if(!texture.has('console-tread'))texture.add('console-tread',0,0,0,texture.getSourceImage().width,12);
  for(const row of surfaces)if(!this.views.has(row.id)){
   const reverse=row.x2<row.x1,x=reverse?row.x2:row.x1,y=reverse?row.y2:row.y1;
   const dx=Math.abs(row.x2-row.x1),dy=reverse?row.y1-row.y2:row.y2-row.y1,length=Math.hypot(dx,dy);
   const view=s.add.tileSprite(x,y,length/SCALE,12,key,'console-tread')
    .setOrigin(0,0).setScale(SCALE).setRotation(Math.atan2(dy,dx)).setDepth(18);
   this.views.set(row.id,view);
  }
 }
 destroy(){for(const view of this.views.values())view.destroy();this.views.clear();}
}
