// Keep scene sprites and textures alive while repairing a front-layer fragment.
export function refreshRepairTerrain(s,art,target,image,{layers=['front']}={}){
 const a=art.bounds({...image,...target.initial}),b=art.bounds({...image,...target.repaired});
 const dirty={x:Math.floor(Math.min(a.x,b.x)),y:Math.floor(Math.min(a.y,b.y))};
 dirty.w=Math.ceil(Math.max(a.x+a.w,b.x+b.w))-dirty.x;
 dirty.h=Math.ceil(Math.max(a.y+a.h,b.y+b.h))-dirty.y;
 const intersects=(p,q)=>p.x+p.w>q.x&&p.x<q.x+q.w&&p.y+p.h>q.y&&p.y<q.y+q.h;
 const before=[...art.chunks].map(([key,entry])=>({key,entry,sprite:entry.sprite,texture:s.textures.get(entry.key)}));
 const overviewKey=art.overviewTexture;
 const overviewBefore=s.textures.exists(overviewKey)?s.textures.get(overviewKey):null;
 const consumers=[s.miniMap,...(s.overview?.list||[]).filter(o=>o.type==='Image'&&o.texture?.key===overviewKey)].filter(Boolean);
 let frontChunks=0;
 // Platforms and stair fragments are front-layer geometry. Repaint existing
 // CanvasTextures without removing any sprite or creating camera consumers.
 for(const {key,entry,texture} of before){
  const layer=key.endsWith('-front')?'front':'back';if(!layers.includes(layer))continue;
  const view={x:entry.sprite.x,y:entry.sprite.y,w:art.chunkSize,h:art.chunkSize};
  if(!intersects(dirty,view))continue;
  const c=texture.context;
  c.save();
  try{
   c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
   c.clearRect(0,0,art.chunkSize,art.chunkSize);
   c.translate(-view.x,-view.y);art.render(c,view,layer);
  }finally{c.restore();}
  texture.refresh();frontChunks++;
 }
 let overviewUpdated=false;
 if(overviewBefore?.context){
  const t=overviewBefore,c=t.context,canvas=t.getSourceImage(),k=canvas.width/s.layout.width;
  const px=Math.floor(dirty.x*k)-1,py=Math.floor(dirty.y*k)-1;
  const pw=Math.ceil((dirty.x+dirty.w)*k)+1-px,ph=Math.ceil((dirty.y+dirty.h)*k)+1-py;
  // Cover every world object which can contribute inside the rounded pixel mask.
  const view={x:px/k,y:py/k,w:pw/k,h:ph/k};
  const oldOverviewRendering=art.overviewRendering;
  c.save();
  try{
   c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
   c.beginPath();c.rect(px,py,pw,ph);c.clip();c.clearRect(px,py,pw,ph);
   c.fillStyle='#092a40';c.fillRect(px,py,pw,ph);c.scale(k,k);
   art.overviewRendering=true;art.render(c,view,'back');
   // Preserve makeOverview(true)'s established draw order and material bindings.
   for(const box of art.d.crates){
    if(!intersects(box,view))continue;
    if(box.graybox){c.fillStyle='#a28d67';c.fillRect(box.x,box.y,box.w,box.h);}
    else art.part(c,['boxBlue','boxRed','boxYellow'][box.color%3],box.x,box.y,box.h/275);
   }
   for(const object of s.children.list){
    const key=object.texture?.key;
    if(!object.active||!object.visible||!key||!(key.startsWith('port-part-')||key.startsWith('full-turret-')||key.startsWith('cargo-c3-')))continue;
    c.save();
    try{
     c.translate(object.x,object.y);c.rotate(object.rotation);c.scale(object.scaleX,object.scaleY);
     c.globalAlpha=object.alpha;c.drawImage(object.texture.getSourceImage(),-object.displayOriginX,-object.displayOriginY);
    }finally{c.restore();}
   }
   art.render(c,view,'front');
  }finally{art.overviewRendering=oldOverviewRendering;c.restore();}
  t.refresh();overviewUpdated=true;
 }
 const check={target:target.id,frontChunks,chunkCountBefore:before.length,chunkCountAfter:art.chunks.size,
  chunkEntriesStable:before.every(q=>art.chunks.get(q.key)===q.entry),
  chunkSpritesStable:before.every(q=>art.chunks.get(q.key)?.sprite===q.sprite&&q.sprite.active!==false),
  chunkTexturesStable:before.every(q=>s.textures.exists(q.key)&&s.textures.get(q.key)===q.texture),
  overviewTextureStable:!!overviewBefore&&s.textures.get(overviewKey)===overviewBefore,
  overviewConsumersStable:consumers.every(o=>o.texture===overviewBefore),overviewUpdated};
 if(s.dockRuntime)s.dockRuntime.lastRepairRender=check;
 return check;
}

