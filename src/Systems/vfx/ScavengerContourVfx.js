export const CONTOUR_SCALE=25/12;
/** Clip authoritative path distance, never project the 900 budget onto horizontal X. */
export function contourParts(contour,spread=1){
 const front=450*Math.max(0,Math.min(1,spread));
 return (contour?.segments||[]).flatMap(s=>{
  if(![s.x1,s.y1,s.x2,s.y2,s.from,s.to,s.length,s.nx,s.ny].every(Number.isFinite)||s.length<=0)return [];
  const length=Math.max(0,Math.min(s.length,front-s.from));if(!length)return [];
  const t=length/s.length;return [{...s,x2:s.x1+(s.x2-s.x1)*t,y2:s.y1+(s.y2-s.y1)*t,length,to:s.from+length}];
 });
}
/** Axis-aligned crops of existing pixel artwork. Slopes use short pixel steps, no texture stretch/rotation. */
export function contourTiles(contour,spread=1,warning=false){
 const tiles=[],S=CONTOUR_SCALE;
 for(const s of contourParts(contour,spread)){
  const dx=s.x2-s.x1,dy=s.y2-s.y1,horizontal=Math.abs(dx)>=Math.abs(dy),dominant=Math.max(Math.abs(dx),Math.abs(dy));
  const sloped=Math.abs(dx)>.001&&Math.abs(dy)>.001;
  const step=(sloped?6:warning?24:168)*S;
  for(let a=0;a<dominant-.001;a+=step){
   const b=Math.min(dominant,a+step),t0=a/dominant,t1=b/dominant;
   const x0=s.x1+dx*t0,x1=s.x1+dx*t1,y0=s.y1+dy*t0,y1=s.y1+dy*t1;
   tiles.push({horizontal,normal:horizontal?s.ny:s.nx,x:horizontal?Math.min(x0,x1):(x0+x1)/2,y:horizontal?(y0+y1)/2:Math.min(y0,y1),size:(b-a)/S,phase:a/S,from:s.from+s.length*t0,side:s.side});
  }
 }
 return tiles;
}
export default class ScavengerContourVfx {
 constructor(assets,depth,warning=false){this.assets=assets;this.depth=depth;this.warning=warning;this.pool=new Map();}
 render(contour,spread,age,alpha=1,brightFront=450){
  const used=new Map();
  for(const t of contourTiles(contour,spread,this.warning)){
   const id=this.warning?(t.horizontal?'range-strip':'beam'):(t.horizontal?(t.normal>0?'surface-bottom-loop':'surface-flat-loop'):'surface-wall-loop');
   const spec=this.assets.sheets.get(id);if(!spec)continue;
   const n=used.get(id)||0;used.set(id,n+1);let list=this.pool.get(id);if(!list)this.pool.set(id,list=[]);
   if(!list[n])list[n]=this.assets.create(id,0,0,this.depth);const sprite=list[n];
   if(this.warning)sprite.setFrame(Math.floor(age/100)%4).setVisible(true);else this.assets.sample(sprite,id,age);
   const flip=!this.warning&&!t.horizontal&&t.normal<0;
   this.assets.place(sprite,id,t.x,t.y,flip);sprite.setAlpha(alpha*(t.from<=brightFront?1:.22));
   if(t.horizontal){
    const offset=this.warning?0:Math.floor(t.phase)%spec.frameWidth;
    // Each repeated tile begins at a full frame boundary; sloped crops sample successive pixels.
    const start=Math.min(offset,spec.frameWidth-t.size);
    sprite.setPosition(t.x-start*CONTOUR_SCALE,t.y).setCrop(start,0,t.size,spec.frameHeight);
   }else if(this.warning){
    sprite.setPosition(t.x,t.y+spec.frameHeight*CONTOUR_SCALE).setCrop(0,0,spec.frameWidth,t.size);
   }else{
    const start=Math.min(Math.floor(t.phase)%spec.frameHeight,spec.frameHeight-t.size);
    sprite.setPosition(t.x,t.y-start*CONTOUR_SCALE).setCrop(0,start,spec.frameWidth,t.size);
   }
  }
  for(const [id,list]of this.pool)for(let i=used.get(id)||0;i<list.length;i++)list[i].setVisible(false);
 }
 hide(){for(const list of this.pool.values())for(const s of list)s.setVisible(false);}
 destroy(){for(const list of this.pool.values())for(const s of list)s.destroy();this.pool.clear();}
}
