import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';
import captureFullPort from '../FullPortCapture.js';
import {COMBAT_ZOOM} from '../../CombatView.js';

const S=25/12,EPS=.001;
export const BRIDGE_CARGO_SCOPE=Object.freeze({x:3700,y:0,w:4000,h:1500});
const A1_JOIN_X=BRIDGE_CARGO_SCOPE.x;
export const BRIDGE_ART_SCOPE=Object.freeze({x:3232,y:0,w:4468,h:1500});
const A1_FILES=['armor-head','rear-head'];
const G02_FILES=['west-front','west-rear','east-front','east-rear'];
export const BRIDGE_G02_SCOPES=Object.freeze({
 west:Object.freeze({x:7700,y:195,w:770,h:500,root:Object.freeze([5510,320,2960,80]),start:Object.freeze([7900,320]),center:Object.freeze([8350,285])}),
 east:Object.freeze({x:12960,y:330,w:750,h:500,root:Object.freeze([12960,480,4180,80]),start:Object.freeze([13500,480]),center:Object.freeze([13210,445])}),
});
const FILES=['armor-west','armor-east','rear-parapet','original-end-left','original-end-right',
 'eroded-edge-left-front','eroded-edge-right-front','eroded-edge-left-rear','eroded-edge-right-rear',
 'hover-shell','hover-core','hover-glow','damaged-hover-shell','damaged-hover-core','damaged-hover-glow',
 'conduit-core','conduit-core-off','erosion-mask-narrow','erosion-mask-medium','erosion-mask-wide',
 'material-grains','powder-trail'];
const key=name=>'cargo-hover-'+name;
const own=o=>o.bridgeStyle==='cargo-hover'&&['deck','trussRun'].includes(o.kind);
const deckY=o=>o.bridgeDeckY??(o.kind==='trussRun'?o.y-86:o.y);
const spanName=o=>o.bridgeSpanKey==='cargo-hover-west'?'west':'east';
// Native coordinates stay rooted at the original span, including after a split.
export const BRIDGE_CARGO_ASSEMBLY={
 west:{conduits:[[389,43]],hover:[[230,108],[650,108]]},
 east:{conduits:[[236,43],[897,43]],hover:[[54,108],[397,108],[833,108]]}
};
export function mergeBridgeIntervals(rows){
 const result=[];
 for(const pair of rows.filter(p=>p[1]-p[0]>EPS).map(p=>[...p]).sort((a,b)=>a[0]-b[0])){
  const last=result[result.length-1];if(last&&pair[0]<=last[1]+EPS)last[1]=Math.max(last[1],pair[1]);else result.push(pair);
 }return result;
}
export function removedBridgeIntervals(before,after){
 const removed=[];after=mergeBridgeIntervals(after);
 for(const [left,right] of mergeBridgeIntervals(before)){
  let cursor=left;
  for(const [a,b] of after){if(b<=cursor||a>=right)continue;if(a>cursor)removed.push([cursor,Math.min(a,right)]);cursor=Math.max(cursor,b);if(cursor>=right)break;}
  if(cursor<right-EPS)removed.push([cursor,right]);
 }return removed;
}
function clipped(c,left,right,fn){
 if(right-left<=EPS)return;c.save();c.beginPath();c.rect(left,BRIDGE_ART_SCOPE.y,right-left,BRIDGE_ART_SCOPE.h);c.clip();fn();c.restore();
}
function installCargo(art,s,data){
 if(art.reviewGrey||art.bridgeCargo)return;
 const original={object:art.object,bounds:art.bounds,invalidate:art.invalidate,update:art.update};
 const roots=new Map();
 for(const r of data.platforms)if(r.bridgeStyle==='cargo-hover'){
  const name=r.bridgeSpanKey;
  if(!roots.has(name))roots.set(name,{...r,x:r.bridgeStartX,w:r.bridgeEndX-r.bridgeStartX,y:deckY(r)});
 }
 const state={dirty:false,sequence:0,effects:[],retained:new Map(),lastClock:0,recentRemoved:[],scope:BRIDGE_ART_SCOPE};
 art.bridgeCargo=state;
 // The formal renderer flushes committed cuts before the core refreshes this cache.
 state.flushPendingCuts=()=>sync(s.encounter?.clock??0);
 for(const [name,size,rows] of [['material-grains',12,3],['powder-trail',96,1]]){
  const t=s.textures.get(key(name));
  for(let row=0;row<rows;row++)for(let frame=0;frame<8;frame++){
   const id='bridge-'+row+'-'+frame;if(!t.has(id))t.add(id,0,frame*size,row*size,size,size);
  }
 }
 const source=name=>s.textures.get(key(name)).getSourceImage();
 function bitmap(c,name,x,y,rect){
  const im=source(name),r=rect??[0,0,im.width,im.height];
  c.drawImage(im,r[0],r[1],r[2],r[3],x,y,r[2]*S,r[3]*S);
 }
 function baseMaterial(c,o,layer,withEnds=true){
  const x=o.bridgeStartX,y=deckY(o),end=o.bridgeEndX,name=spanName(o),layout=BRIDGE_CARGO_ASSEMBLY[name];
  const part=(left,right,fn)=>clipped(c,Math.max(o.x,left),Math.min(o.x+o.w,right),fn);
  if(layer==='back'){
   if(name==='west')part(x,A1_JOIN_X,()=>bitmap(c,'rear-head',x,y-48*S));
   part(name==='west'?A1_JOIN_X:x,end,()=>{
    const im=source('rear-parapet'),step=im.width*S;
    for(let px=x+Math.floor((o.x-x)/step)*step;px<o.x+o.w;px+=step)bitmap(c,'rear-parapet',px,y-48*S);
   });
  }else{
   // A1 uses its approved short armor. The original body is drawn only east
   // of the join, so transparent head pixels cannot reveal legacy material.
   if(name==='west')part(x,A1_JOIN_X,()=>{
    bitmap(c,'armor-head',x,y-2*S);
    const hx=x+12*S,hy=y+108*S;
    bitmap(c,'hover-glow',hx,hy+29*S);bitmap(c,'hover-shell',hx,hy);bitmap(c,'hover-core',hx+24*S,hy+12*S);
   });
   part(name==='west'?A1_JOIN_X:x,end,()=>{
    bitmap(c,'armor-'+name,x,y-2*S);
    for(const [px,py] of layout.conduits)bitmap(c,'conduit-core',x+px*S,y+py*S);
    for(const [px,py] of layout.hover){
     const hx=x+px*S,hy=y+py*S;
     bitmap(c,'hover-glow',hx,hy+29*S);bitmap(c,'hover-shell',hx,hy);bitmap(c,'hover-core',hx+24*S,hy+12*S);
    }
   });
  }
  if(!withEnds)return;
  // The original damaged cap remains at its authored root location. Its teeth
  // are clipped by the same surviving x interval and do not add a support.
  const left=o.x,right=o.x+o.w,originalSide=name==='west'?'right':'left';
  const capX=name==='west'?end-60*S:x,capY=y-48*S;
  const cap='original-end-'+originalSide;
  if(layer==='back')bitmap(c,cap,capX,capY,[0,0,60,48]);
  else{
   bitmap(c,cap,capX,y,[0,48,60,144]);
   if(name==='west'){
    bitmap(c,'damaged-hover-glow',capX,capY+164*S);
    bitmap(c,'damaged-hover-shell',capX,capY+128*S);
    bitmap(c,'damaged-hover-core',capX,capY+152*S);
   }
  }
  const suffix=layer==='back'?'rear':'front',edgeY=layer==='back'?y-48*S:y;
  if(left>x+EPS)bitmap(c,'eroded-edge-left-'+suffix,left,edgeY);
  if(right<end-EPS)bitmap(c,'eroded-edge-right-'+suffix,right-12*S,edgeY);
 }
 function draw(c,o,layer,withEnds=true){
  const left=Math.max(o.x,BRIDGE_ART_SCOPE.x),right=Math.min(o.x+o.w,BRIDGE_ART_SCOPE.x+BRIDGE_ART_SCOPE.w);
  clipped(c,left,right,()=>{c.imageSmoothingEnabled=false;baseMaterial(c,o,layer,withEnds);});
 }
 function retained(root){
  return mergeBridgeIntervals(data.platforms.filter(r=>r.bridgeSpanKey===root.bridgeSpanKey&&r.breakable&&s.arena.bindings.has(r.id)&&s.arena.bindings.get(r.id)?.body?.enable!==false)
   .map(r=>[Math.max(r.x,root.bridgeStartX),Math.min(r.x+r.w,root.bridgeEndX)]));
 }
 for(const [name,root] of roots)state.retained.set(name,retained(root));
 // Core-owned repair keeps texture objects alive; refresh the cut cache immediately
 // so a same-frame re-cut sees restored material without resetting existing effects.
 state.restored=()=>{for(const [name,root] of roots)state.retained.set(name,retained(root));};
 function destroyEffect(e){
  for(const o of e.objects)o.destroy();s.textures.remove(e.key);
 }
 function clearEffects(){for(const e of state.effects)destroyEffect(e);state.effects=[];}
 function g02WestMaterial(c,o,layer,scope){
  const left=Math.max(o.x,scope.x),right=Math.min(o.x+o.w,scope.x+scope.w);if(right-left<=EPS)return;
  c.save();c.beginPath();c.rect(left,scope.y,right-left,scope.h);c.clip();
  // Match the authored staggered alpha entry without copying fresh cut edges.
  const joinRight=Math.min(right,scope.x+250);
  if(joinRight-left>EPS){
   c.save();c.beginPath();c.rect(left,scope.y,joinRight-left,scope.h);c.clip();
   const x=o.bridgeStartX,y=deckY(o);
   if(layer==='back'){
    const image=source('rear-parapet'),step=image.width*S;
    for(let px=x+Math.floor((left-x)/step)*step;px<joinRight;px+=step)bitmap(c,'rear-parapet',px,y-48*S);
   }else{
    bitmap(c,'armor-east',x,y-2*S);
    for(const [px,py] of BRIDGE_CARGO_ASSEMBLY.east.conduits){
     const cx=x+px*S;if(cx+source('conduit-core').width*S>left&&cx<joinRight)bitmap(c,'conduit-core',cx,y+py*S);
    }
   }
   c.restore();
  }
  const image=s.textures.get('g02-tear-west-'+(layer==='back'?'rear':'front')).getSourceImage();
  c.drawImage(image,scope.x,scope.y,image.width*S,image.height*S);c.restore();
 }
 function createEffect(root,left,right,clock){
  const west=BRIDGE_G02_SCOPES.west;
  const scope=root.bridgeSpanKey==='cargo-hover-east'&&new URLSearchParams(location.search).get('g02Legacy')!=='1'&&left<west.x+west.w&&right>west.x?west:null;
  const top=Math.min(root.y-48*S,scope?.y??Infinity),bottom=Math.max(root.y+168*S,scope?scope.y+scope.h:-Infinity);
  const width=Math.max(1,Math.ceil((right-left)/S)),height=scope?Math.ceil((bottom-top)/S):216;
  const material=document.createElement('canvas');material.width=width;material.height=height;
  const c=material.getContext('2d');c.imageSmoothingEnabled=false;c.scale(1/S,1/S);c.translate(-left,-top);
  const cut={...root,x:left,w:right-left};
  // Capture only material actually removed. An original cap is a material
  // source, while newly produced thin cut edges are not copied into powder.
  draw(c,cut,'back',false);draw(c,cut,'front',false);
  if(scope){g02WestMaterial(c,cut,'back',scope);g02WestMaterial(c,cut,'front',scope);}
  const capName=spanName(root)==='west'?'right':'left',capX=capName==='right'?root.bridgeEndX-60*S:root.bridgeStartX,capTop=root.y-48*S;
  clipped(c,left,right,()=>{
   bitmap(c,'original-end-'+capName,capX,capTop);
   if(capName==='right'){
    bitmap(c,'damaged-hover-glow',capX,capTop+164*S);bitmap(c,'damaged-hover-shell',capX,capTop+128*S);bitmap(c,'damaged-hover-core',capX,capTop+152*S);
   }
  });
  const pixels=material.getContext('2d').getImageData(0,0,width,height).data;
  const opaque=[];for(let py=0;py<height;py+=4)for(let px=0;px<width;px+=3){const i=(py*width+px)*4;if(pixels[i+3]>160)opaque.push([px,py,pixels[i],pixels[i+1],pixels[i+2]]);}
  if(!opaque.length)return;
  const textureKey='cargo-hover-erosion-'+(++state.sequence),texture=s.textures.createCanvas(textureKey,width,height);
  const sprite=s.add.image(left,top,textureKey).setOrigin(0).setScale(S).setDepth(25);
  const objects=[sprite],grains=[];
  const count=Math.min(18,Math.max(3,Math.ceil((right-left)/8)));
  for(let i=0;i<count;i++){
   const p=opaque[Math.floor((i+.5)*opaque.length/count)%opaque.length],row=p[4]>p[2]+45&&p[3]>p[2]+30?1:i%3===0?2:0;
   const o=s.add.image(left+p[0]*S-6*S,top+p[1]*S-6*S,key('material-grains'),'bridge-'+row+'-0').setOrigin(0).setScale(S).setDepth(26);
   objects.push(o);grains.push({o,row,x:o.x,y:o.y});
  }
  const dust=[];
  for(const py of [55,120,174]){
   const o=s.add.image((left+right)/2-48*S,top+(py-48)*S,key('powder-trail'),'bridge-0-0').setOrigin(0).setScale(S).setDepth(25).setAlpha(.7);
   objects.push(o);dust.push(o);
  }
  state.effects.push({key:textureKey,texture,material,sprite,objects,grains,dust,at:clock,maskFrame:-1,width,height,left,right});
 }
 function sync(clock){
  if(!state.dirty)return;state.dirty=false;state.recentRemoved=[];
  for(const [name,root] of roots){
   const next=retained(root),previous=state.retained.get(name)??next;
   for(const [left,right] of removedBridgeIntervals(previous,next)){
    state.recentRemoved.push({spanKey:name,left,right,at:clock});createEffect(root,left,right,clock);
   }
   state.retained.set(name,next);
  }
 }
 function updateEffects(clock){
  if(clock<state.lastClock){clearEffects();for(const [name,root] of roots)state.retained.set(name,retained(root));state.dirty=false;}
  state.lastClock=clock;
  for(const e of state.effects){
   const age=Math.max(0,clock-e.at),maskFrame=Math.min(7,Math.floor(age/120*8));
   if(maskFrame!==e.maskFrame){
    e.maskFrame=maskFrame;const c=e.texture.context;c.clearRect(0,0,e.width,e.height);
    if(age<120){
     c.drawImage(e.material,0,0);c.globalCompositeOperation='destination-in';
     const maskWidth=e.width<=12?12:e.width<=24?24:48,mask=source('erosion-mask-'+(maskWidth===12?'narrow':maskWidth===24?'medium':'wide'));
     for(let y=0;y<e.height;y+=216)for(let x=0;x<e.width;x+=maskWidth){
      c.save();c.beginPath();c.rect(x,y,Math.min(maskWidth,e.width-x),Math.min(216,e.height-y));c.clip();
      c.drawImage(mask,maskFrame*maskWidth,0,maskWidth,216,x,y,maskWidth,216);c.restore();
     }
     c.globalCompositeOperation='source-over';
    }e.texture.refresh();
   }
   const grainFrame=Math.min(7,Math.floor(age/200*8)),dustFrame=Math.min(7,Math.floor(age/400*8));
   e.sprite.setVisible(age<120);
   for(const g of e.grains){g.o.setVisible(age<200).setFrame('bridge-'+g.row+'-'+grainFrame).setPosition(g.x+age*.08,g.y+age*.045);}
   for(const d of e.dust)d.setFrame('bridge-0-'+dustFrame);
  }
  state.effects=state.effects.filter(e=>{if(clock-e.at<400)return true;destroyEffect(e);return false;});
 }
 art.bounds=function(o){
  if(!own(o))return original.bounds.call(this,o);
  return {x:o.x,y:deckY(o)-48*S,w:o.w,h:216*S};
 };
 art.object=function(c,o,view){
  if(!own(o))return original.object.call(this,c,o,view);
  // Preserve the previous renderer outside this approved single screen.
  c.save();c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);c.rect(BRIDGE_ART_SCOPE.x,BRIDGE_ART_SCOPE.y,BRIDGE_ART_SCOPE.w,BRIDGE_ART_SCOPE.h);c.clip('evenodd');
  original.object.call(this,c,o,view);c.restore();
  const b=this.bounds(o);if(b.x+b.w<=view.x||b.x>=view.x+view.w||b.y+b.h<=view.y||b.y>=view.y+view.h)return;
  draw(c,o,o.kind==='trussRun'?'back':'front');
 };
 art.invalidate=function(...args){
  // Arena.open invalidates before cutBridge has recreated remaining rows.
  // Compare once at the following update, after the whole mutation commits.
  state.dirty=true;return original.invalidate.apply(this,args);
 };
 art.update=function(time){
  const clock=s.encounter?.clock??0;
  if(!s.exporting){sync(clock);updateEffects(clock);}
  return original.update.call(this,time);
 };
 let panel;
 const ready=()=>{
  if(!s.ready||!s.panel)return;s.events.off('postupdate',ready);
  panel=document.createElement('div');panel.dataset.bridgeSlice='';
  const locate=document.createElement('button');locate.textContent='巡览：Cargo侧断桥（局部起点）';
  locate.onclick=()=>{
   if(!s.inspection||s.exporting)return;if(s.overviewOpen)s.toggleOverview();s.clearHeldKeys();
   s.playerController.directionalDash.interrupt();s.playerController.blinkAbility.interrupt();s.playerController.movement.stopClimbing?.(true);
   s.player.body.allowGravity=true;s.place(s.player,4900,128);art.nextChunks=0;s.currentArea='Cargo侧断桥（局部起点）';
  };
  const capture=document.createElement('button');capture.textContent='导出Cargo侧断桥实机';
  capture.onclick=()=>captureFullPort(s,{bounds:[3700,-840,4000,2250],zoom:COMBAT_ZOOM,filename:'MorningstarPort-bridge-cargo-live-1920x1080.png'}).catch(error=>console.error('Bridge capture',error));
  const a1Capture=document.createElement('button');a1Capture.textContent='导出A1桥头实机';
  a1Capture.onclick=()=>{
   const w=s.scale.width/COMBAT_ZOOM,h=s.scale.height/COMBAT_ZOOM;
   return captureFullPort(s,{bounds:[3177-w/2,93-h/2,w,h],zoom:COMBAT_ZOOM,filename:'MorningstarPort-bridge-a1-live-1920x1080.png'}).catch(error=>console.error('A1 bridge capture',error));
  };
  panel.append(locate,capture,a1Capture);s.panel.append(panel);
 };
 s.events.on('postupdate',ready);
 s.events.once('shutdown',()=>{
  s.events.off('postupdate',ready);panel?.remove();clearEffects();
  for(const [name,fn] of Object.entries(original))art[name]=fn;delete art.bridgeCargo;
 });
}
// Enable one original span at a time; other spans retain their prior renderer.
export const BRIDGE_FORMAL_ENABLED=Object.freeze(['bridge-formal-sp03','bridge-formal-sp04','bridge-formal-sp05','bridge-formal-sp06']);
function installFormal(art,s,data){
 if(art.reviewGrey||art.bridgeFormal)return;
 const original={object:art.object,bounds:art.bounds,invalidate:art.invalidate,update:art.update};
 const query=new URLSearchParams(location.search),legacy=query.get('bridgeFormalLegacy')==='1';
 const enabled=new Set(BRIDGE_FORMAL_ENABLED),roots=new Map();
 for(const r of data.platforms)if(r.bridgeStyle==='hover-formal'&&!roots.has(r.bridgeSpanKey)){
  roots.set(r.bridgeSpanKey,{...r,x:r.bridgeStartX,y:deckY(r),w:r.bridgeEndX-r.bridgeStartX});
 }
 const state={legacy,enabled,roots,dirty:false,sequence:0,effects:[],retained:new Map(),lastClock:0,recentRemoved:[]};
 const constructionRoots=new Map();
 for(const r of data.platforms)if(r.bridgeSpanKey&&r.bridgeRootId!==undefined&&!constructionRoots.has(r.bridgeRootId)){
  constructionRoots.set(r.bridgeRootId,{...r,x:r.bridgeStartX,y:deckY(r),w:r.bridgeEndX-r.bridgeStartX});
 }
 const construction={signature:'',sequence:0,items:[]};state.construction=construction;
 art.bridgeFormal=state;
 const source=name=>s.textures.get(key(name)).getSourceImage();
 const standard=()=>s.textures.get('bridge-formal-standard-front').getSourceImage();
 const owner=o=>!legacy&&enabled.has(o.bridgeSpanKey)&&o.bridgeStyle==='hover-formal'&&['deck','trussRun'].includes(o.kind)?roots.get(o.bridgeSpanKey):null;
 function clip(c,left,right,top,bottom,fn){
  if(right-left<=EPS)return;c.save();c.beginPath();c.rect(left,top,right-left,bottom-top);c.clip();fn();c.restore();
 }
 function bitmap(c,name,x,y,rect){
  const im=source(name),r=rect??[0,0,im.width,im.height];
  c.drawImage(im,r[0],r[1],r[2],r[3],x,y,r[2]*S,r[3]*S);
 }
 function retained(root){
  const rootId=root.bridgeRootId;
  return mergeBridgeIntervals(data.platforms.filter(r=>r.breakable&&(r.fractureRoot??r.id)===rootId&&s.arena.bindings.has(r.id)&&s.arena.bindings.get(r.id)?.body?.enable!==false)
   .map(r=>[Math.max(r.x,root.bridgeStartX),Math.min(r.x+r.w,root.bridgeEndX)]));
 }
 function clearConstruction(){
  for(const item of construction.items){item.sprite.destroy();s.textures.remove(item.key);}
  construction.items=[];construction.signature='';
 }
 function updateConstruction(){
  const current=s.repairSquad?.snapshot?.()?.current;
  const job=current?.region==='bridge'&&current.job?.nativeGap!==true?current.job:null;
  const ranges=new Map();
  if(job&&Array.isArray(job.gaps))for(const gap of job.gaps){
   const root=constructionRoots.get(gap.rootId);if(!root||![gap.left,gap.right].every(Number.isFinite))continue;
   const left=Math.max(gap.left,root.bridgeStartX),right=Math.min(gap.right,root.bridgeEndX);if(right-left<=EPS)continue;
   if(!ranges.has(gap.rootId))ranges.set(gap.rootId,[]);ranges.get(gap.rootId).push([left,right]);
  }
  const missing=[];
  for(const [rootId,requested] of ranges){
   const root=constructionRoots.get(rootId);
   // Stale worksite bounds cannot cover surviving or already restored deck.
   for(const [left,right] of removedBridgeIntervals(requested,retained(root)))missing.push({rootId,left,right});
  }
  missing.sort((a,b)=>a.left-b.left||a.right-b.right);
  const signature=missing.length?JSON.stringify([job.id??current.segmentId,missing]):'';
  if(signature===construction.signature)return;
  clearConstruction();construction.signature=signature;if(!missing.length)return;
  const image=s.textures.get('bridge-formal-construction-front').getSourceImage();
  for(const gap of missing){
   const root=constructionRoots.get(gap.rootId),left=(gap.left-root.bridgeStartX)/S,right=(gap.right-root.bridgeStartX)/S;
   const width=Math.max(1,Math.ceil(right-left)),textureKey='bridge-construction-'+(++construction.sequence);
   const texture=s.textures.createCanvas(textureKey,width,image.height),c=texture.context;
   c.imageSmoothingEnabled=false;c.save();c.beginPath();c.rect(0,0,right-left,image.height);c.clip();
   for(let px=Math.floor(left/image.width)*image.width;px<right;px+=image.width)c.drawImage(image,px-left,0);
   c.restore();texture.refresh();
   const sprite=s.add.image(gap.left,deckY(root)-2*S,textureKey).setOrigin(0).setScale(S).setDepth(25);
   construction.items.push({...gap,key:textureKey,sprite});
  }
 }
 for(const [name,root] of roots)if(enabled.has(name))state.retained.set(name,retained(root));
 state.restored=()=>{
  // Restoration only adds material. Flush other committed cuts before replacing
  // their baseline, without deleting existing particles or their original clock.
  sync(s.encounter?.clock??0);
  for(const [name,root] of roots)if(enabled.has(name))state.retained.set(name,retained(root));
  updateConstruction();
 };
 const cargoState=art.bridgeCargo,cargoRestored=cargoState?.restored;
 function restored(...args){
  cargoState?.flushPendingCuts?.();
  cargoRestored?.apply(cargoState,args);
  state.restored();
 }
 if(cargoState)cargoState.restored=restored;
 function nativeCaps(c,o,layer){
  const y=deckY(o),rear=layer==='back';
  for(const [side,condition] of [['left',o.bridgeOriginalStartState],['right',o.bridgeOriginalEndState]]){
   if(condition!=='native')continue;
   const x=side==='left'?o.bridgeStartX:o.bridgeEndX-60*S;
   bitmap(c,'original-end-'+side,x,rear?y-48*S:y,rear?[0,0,60,48]:[0,48,60,144]);
  }
 }
 function material(c,o,layer,withCutEdges=true){
  const root=roots.get(o.bridgeSpanKey),x=root.bridgeStartX,end=root.bridgeEndX,y=deckY(root);
  const severe=root.bridgeSpanKey==='bridge-formal-sp03',moderate=root.bridgeSpanKey==='bridge-formal-sp04';
  const left=Math.max(o.x,x),right=Math.min(o.x+o.w,end),top=y-48*S,bottom=y+180*S;
  clip(c,left,right,top,bottom,()=>{
   c.imageSmoothingEnabled=false;
   if(layer==='back'){
    const im=source('rear-parapet'),step=im.width*S;
    for(let px=x+Math.floor((left-x)/step)*step;px<right;px+=step)bitmap(c,'rear-parapet',px,top);
   }else{
    const im=standard(),step=im.width*S;
    for(let px=x+Math.floor((left-x)/step)*step;px<right;px+=step){
     c.drawImage(im,px,y-2*S,im.width*S,im.height*S);
     // Damage weakens eastward; the slots are visual state, not power rules.
     const dark=severe||moderate&&Math.floor((px-x)/step)%2===0;
     bitmap(c,dark?'conduit-core-off':'conduit-core',px+148*S,y+43*S,[90,0,150,36]);
    }
    const shellWidth=source('hover-shell').width*S;
    for(let index=Math.max(0,Math.floor((left-x-125-shellWidth)/500));x+125+index*500<right;index++){
     const hx=x+125+index*500,hy=y+108*S;
     if(hx+shellWidth>end)continue;
     const damaged=severe?index%3!==2:moderate?index%3===0:false;
     if(!damaged){
      bitmap(c,'hover-glow',hx,hy+29*S);bitmap(c,'hover-shell',hx,hy);bitmap(c,'hover-core',hx+24*S,hy+12*S);
     }else{
      // Use the existing deformed shell without an active core or glow.
      bitmap(c,'damaged-hover-shell',hx+30*S,hy);
     }
    }
   }
   if(layer==='front'&&root.bridgeOriginalEndState==='joined'){
    const image=s.textures.get('bridge-formal-tail-front').getSourceImage();
    c.drawImage(image,end-image.width*S,y-2*S,image.width*S,image.height*S);
   }
   nativeCaps(c,root,layer);
   if(!withCutEdges)return;
   const spans=retained(root),suffix=layer==='back'?'rear':'front',ey=layer==='back'?top:y;
   if(left>x+EPS&&spans.some(([a])=>Math.abs(a-left)<=EPS))bitmap(c,'eroded-edge-left-'+suffix,left,ey);
   if(right<end-EPS&&spans.some(([,b])=>Math.abs(b-right)<=EPS))bitmap(c,'eroded-edge-right-'+suffix,right-12*S,ey);
  });
 }
 function effectMaterial(c,o,layer){
  const scope=o.bridgeSpanKey==='bridge-formal-sp03'&&query.get('g02Legacy')!=='1'?BRIDGE_G02_SCOPES.east:null;
  if(!scope){material(c,o,layer,false);return;}
  // Capture the same actual G02 material and alpha-tail transition as the
  // live wrapper, rather than painting an intact deck through its torn holes.
  const top=Math.min(deckY(o)-48*S,scope.y),bottom=Math.max(deckY(o)+180*S,scope.y+scope.h);
  for(const [a,b] of [[o.x,Math.min(o.x+o.w,scope.x)],[Math.max(o.x,scope.x+scope.w),o.x+o.w]]){
   clip(c,a,b,top,bottom,()=>material(c,o,layer,false));
  }
  const left=Math.max(o.x,scope.x),right=Math.min(o.x+o.w,scope.x+scope.w);
  clip(c,Math.max(left,scope.x+scope.w-210),right,scope.y,scope.y+scope.h,()=>material(c,o,layer,false));
  clip(c,left,right,scope.y,scope.y+scope.h,()=>{
   const im=s.textures.get('g02-tear-east-'+(layer==='back'?'rear':'front')).getSourceImage();
   c.drawImage(im,scope.x,scope.y,im.width*S,im.height*S);
  });
 }
 function destroyEffect(e){for(const o of e.objects)o.destroy();s.textures.remove(e.key);}
 function clearEffects(){for(const e of state.effects)destroyEffect(e);state.effects=[];}
 function createEffect(root,left,right,clock){
  const scope=root.bridgeSpanKey==='bridge-formal-sp03'&&query.get('g02Legacy')!=='1'&&left<BRIDGE_G02_SCOPES.east.x+BRIDGE_G02_SCOPES.east.w?BRIDGE_G02_SCOPES.east:null;
  const top=Math.min(root.y-48*S,scope?.y??Infinity),bottom=Math.max(root.y+180*S,scope?scope.y+scope.h:-Infinity);
  const width=Math.max(1,Math.ceil((right-left)/S)),height=Math.ceil((bottom-top)/S);
  const materialCanvas=document.createElement('canvas');materialCanvas.width=width;materialCanvas.height=height;
  const c=materialCanvas.getContext('2d');c.imageSmoothingEnabled=false;c.scale(1/S,1/S);c.translate(-left,-top);
  const cut={...root,x:left,w:right-left};effectMaterial(c,cut,'back');effectMaterial(c,cut,'front');
  const pixels=materialCanvas.getContext('2d').getImageData(0,0,width,height).data,opaque=[];
  for(let py=0;py<height;py+=4)for(let px=0;px<width;px+=3){const i=(py*width+px)*4;if(pixels[i+3]>160)opaque.push([px,py,pixels[i],pixels[i+1],pixels[i+2]]);}
  if(!opaque.length)return;
  const textureKey='bridge-formal-erosion-'+(++state.sequence),texture=s.textures.createCanvas(textureKey,width,height);
  const sprite=s.add.image(left,top,textureKey).setOrigin(0).setScale(S).setDepth(25),objects=[sprite],grains=[];
  const count=Math.min(18,Math.max(3,Math.ceil((right-left)/8)));
  for(let i=0;i<count;i++){
   // Lit cyan cores stay distinct from brighter blue-steel armor.
   const p=opaque[Math.floor((i+.5)*opaque.length/count)%opaque.length];
   const cyan=p[4]>p[2]+45&&p[3]>p[2]+30&&(.2126*p[2]+.7152*p[3]+.0722*p[4])>=100;
   const row=cyan?1:i%3===0?2:0;
   const o=s.add.image(left+p[0]*S-6*S,top+p[1]*S-6*S,key('material-grains'),'bridge-'+row+'-0').setOrigin(0).setScale(S).setDepth(26);
   objects.push(o);grains.push({o,row,x:o.x,y:o.y});
  }
  const dust=[];
  for(const py of [55,120,174]){
   const o=s.add.image((left+right)/2-48*S,top+(py-48)*S,key('powder-trail'),'bridge-0-0').setOrigin(0).setScale(S).setDepth(25).setAlpha(.7);
   objects.push(o);dust.push(o);
  }
  state.effects.push({key:textureKey,texture,material:materialCanvas,sprite,objects,grains,dust,at:clock,maskFrame:-1,width,height,left,right});
 }
 function sync(clock){
  if(!state.dirty||legacy)return;state.dirty=false;state.recentRemoved=[];
  for(const [name,root] of roots)if(enabled.has(name)){
   const next=retained(root),previous=state.retained.get(name)??next;
   for(const [left,right] of removedBridgeIntervals(previous,next)){
    state.recentRemoved.push({spanKey:name,left,right,at:clock});createEffect(root,left,right,clock);
   }
   state.retained.set(name,next);
  }
 }
 function updateEffects(clock){
  if(clock<state.lastClock){clearEffects();state.restored();}state.lastClock=clock;
  for(const e of state.effects){
   const age=Math.max(0,clock-e.at),maskFrame=Math.min(7,Math.floor(age/120*8));
   if(maskFrame!==e.maskFrame){
    e.maskFrame=maskFrame;const c=e.texture.context;c.clearRect(0,0,e.width,e.height);
    if(age<120){
     c.drawImage(e.material,0,0);c.globalCompositeOperation='destination-in';
     const maskWidth=e.width<=12?12:e.width<=24?24:48,mask=source('erosion-mask-'+(maskWidth===12?'narrow':maskWidth===24?'medium':'wide'));
     for(let y=0;y<e.height;y+=216)for(let x=0;x<e.width;x+=maskWidth){
      c.save();c.beginPath();c.rect(x,y,Math.min(maskWidth,e.width-x),Math.min(216,e.height-y));c.clip();
      c.drawImage(mask,maskFrame*maskWidth,0,maskWidth,216,x,y,maskWidth,216);c.restore();
     }
     c.globalCompositeOperation='source-over';
    }e.texture.refresh();
   }
   const grainFrame=Math.min(7,Math.floor(age/200*8)),dustFrame=Math.min(7,Math.floor(age/400*8));
   e.sprite.setVisible(age<120);
   for(const g of e.grains)g.o.setVisible(age<200).setFrame('bridge-'+g.row+'-'+grainFrame).setPosition(g.x+age*.08,g.y+age*.045);
   for(const d of e.dust)d.setFrame('bridge-0-'+dustFrame);
  }
  state.effects=state.effects.filter(e=>{if(clock-e.at<400)return true;destroyEffect(e);return false;});
 }
 function bounds(o){
  if(!owner(o))return original.bounds.call(this,o);
  return {x:o.x,y:deckY(o)-48*S,w:o.w,h:228*S};
 }
 function object(c,o,view){
  if(!legacy&&o.kind==='trussRun'&&o.bridgeRoofLegacyOnly)return;
  const root=owner(o);if(!root)return original.object.call(this,c,o,view);
  const b=bounds.call(this,o);if(b.x+b.w<=view.x||b.x>=view.x+view.w||b.y+b.h<=view.y||b.y>=view.y+view.h)return;
  for(const [a,b] of retained(root)){
   const left=Math.max(a,o.x),right=Math.min(b,o.x+o.w);if(right-left<=EPS)continue;
   material(c,{...o,x:left,w:right-left},o.kind==='trussRun'?'back':'front');
  }
 }
 function invalidate(...args){state.dirty=true;return original.invalidate.apply(this,args);}
 function update(time){
  updateConstruction();
  if(!s.exporting){const clock=s.encounter?.clock??0;sync(clock);updateEffects(clock);}
  return original.update.call(this,time);
 }
 art.bounds=bounds;art.object=object;art.invalidate=invalidate;art.update=update;
 let panel;
 const ready=()=>{
  if(!s.ready||!s.panel)return;s.events.off('postupdate',ready);
  panel=document.createElement('div');panel.dataset.bridgeFormal='';
  for(const [name,root] of roots){
   const tag=name.replace('bridge-formal-','').toUpperCase(),locate=document.createElement('button'),capture=document.createElement('button');
   locate.textContent='巡览：'+tag+'正式桥段（仅定位）';
   locate.onclick=()=>{
    if(!s.inspection||s.exporting)return;if(s.overviewOpen)s.toggleOverview();s.clearHeldKeys();
    s.playerController.directionalDash.interrupt();s.playerController.blinkAbility.interrupt();s.playerController.movement.stopClimbing?.(true);
    s.player.body.allowGravity=true;s.place(s.player,Math.min(root.bridgeEndX-100,root.bridgeStartX+1040),root.y);art.nextChunks=0;s.currentArea=tag+'正式桥段（仅定位）';
   };
   capture.textContent='导出'+tag+'实机';capture.disabled=!enabled.has(name);
   capture.onclick=()=>{
    if(!enabled.has(name))return;
    const w=s.scale.width/COMBAT_ZOOM,h=s.scale.height/COMBAT_ZOOM,x=(root.bridgeStartX+root.bridgeEndX)/2,y=root.y-35;
    return captureFullPort(s,{bounds:[x-w/2,y-h/2,w,h],zoom:COMBAT_ZOOM,filename:'MorningstarPort-bridge-'+tag.toLowerCase()+'-'+(legacy?'before':'live')+'-'+s.scale.width+'x'+s.scale.height+'.png'})
     .catch(error=>console.error('Formal bridge capture',error));
   };
   panel.append(locate,capture);
  }
  s.panel.append(panel);
 };
 s.events.on('postupdate',ready);
 s.events.once('shutdown',()=>{
  s.events.off('postupdate',ready);panel?.remove();clearEffects();clearConstruction();
  if(art.object===object)art.object=original.object;if(art.bounds===bounds)art.bounds=original.bounds;
  if(art.invalidate===invalidate)art.invalidate=original.invalidate;if(art.update===update)art.update=original.update;
  if(cargoState?.restored===restored)cargoState.restored=cargoRestored;
  delete art.bridgeFormal;
 });
}

// G02 is a local replacement over existing bridge rows, never a new surface.
export function g02RetainedIntervals(data,arena,rootId,scope){
 return mergeBridgeIntervals(data.platforms.filter(r=>r.breakable&&(r.fractureRoot??r.id)===rootId&&arena.bindings.has(r.id)&&arena.bindings.get(r.id)?.body?.enable!==false)
  .map(r=>[Math.max(r.x,scope.x),Math.min(r.x+r.w,scope.x+scope.w)]));
}
function installG02(art,s,data){
 if(art.reviewGrey||art.bridgeG02)return;
 const original={object:art.object,bounds:art.bounds};
 const legacy=new URLSearchParams(location.search).get('g02Legacy')==='1',roots=new Map();
 for(const [name,scope] of Object.entries(BRIDGE_G02_SCOPES)){
  const [x,y,w,h]=scope.root,row=data.platforms.find(r=>r.breakable&&r.x===x&&r.y===y&&r.w===w&&r.h===h);
  if(!row)continue;
  const truss=data.art.find(o=>o.kind==='trussRun'&&o.x===x&&o.y===y+86&&o.w===w);
  roots.set(name,{name,scope,rootId:row.fractureRoot??row.id,trussId:truss?.id});
 }
 const state={legacy,roots,scopes:BRIDGE_G02_SCOPES};art.bridgeG02=state;
 function owner(o){
  if(o.kind!=='deck'&&o.kind!=='trussRun')return null;
  for(const root of roots.values()){
   if((o.kind==='deck'&&o.id===root.rootId)||(o.kind==='trussRun'&&root.trussId!==undefined&&o.id===root.trussId))return root;
   if(data.platforms.some(r=>(r.fractureRoot??r.id)===root.rootId&&(o.kind==='deck'?r.id===o.id:`${r.id}-truss`===o.id)))return root;
  }
  return null;
 }
 function bounds(o){
  const before=original.bounds.call(this,o);
  if(legacy)return before;
  // Core repair dirt is an anonymous deck envelope. It still has to include
  // the authored torn metal above the deck, especially for overview clipping.
  let root=owner(o);
  if(!root&&o.kind==='deck'&&o.id===undefined&&o.bridgeStyle===undefined&&o.bridgeSpanKey===undefined&&o.bridgeRootId===undefined){
   root=[...roots.values()].find(r=>Math.abs(o.y-r.scope.root[1])<=EPS&&o.x<r.scope.x+r.scope.w&&o.x+o.w>r.scope.x);
  }
  if(!root)return before;
  const scope=root.scope,left=Math.max(o.x,scope.x),right=Math.min(o.x+o.w,scope.x+scope.w);
  if(right-left<=EPS)return before;
  const x=Math.min(before.x,left),y=Math.min(before.y,scope.y);
  return {x,y,w:Math.max(before.x+before.w,right)-x,h:Math.max(before.y+before.h,scope.y+scope.h)-y};
 }
 function transition(c,o,root,view,left,right,rear){
  const scope=root.scope,band=root.name==='west'?[scope.x,scope.x+250]:[scope.x+scope.w-210,scope.x+scope.w];
  const lo=Math.max(left,band[0]),hi=Math.min(right,band[1]);if(hi-lo<=EPS)return;
  c.save();c.beginPath();c.rect(lo,scope.y,hi-lo,scope.h);c.clip();
  if(root.name==='west'){
   // Continue the approved material phase only east of Cargo's boundary.
   const [x,y]=scope.root,source=name=>s.textures.get(key(name)).getSourceImage();c.imageSmoothingEnabled=false;
   if(rear){
    const image=source('rear-parapet'),step=image.width*S;
    for(let px=x+Math.floor((lo-x)/step)*step;px<hi;px+=step)c.drawImage(image,px,y-48*S,image.width*S,image.height*S);
   }else{
    const image=source('armor-east');c.drawImage(image,x,y-2*S,image.width*S,image.height*S);
    // The existing long cyan core crosses x7700; retain its original phase.
    const core=source('conduit-core');
    for(const [px,py] of BRIDGE_CARGO_ASSEMBLY.east.conduits){
     const cx=x+px*S;if(cx+core.width*S>lo&&cx<hi)c.drawImage(core,cx,y+py*S,core.width*S,core.height*S);
    }
   }
  }else{
   // The authored alpha tail exposes the original deck and truss beneath it.
   original.object.call(this,c,o,view);
  }
  c.restore();
 }
 function cutEdges(c,root,left,right,rear){
  const [x,y,w]=root.scope.root;
  // Use the full root intervals: a clipped scope edge is not a new cut.
  const spans=g02RetainedIntervals(data,s.arena,root.rootId,{x,w});
  const suffix=rear?'rear':'front',ey=rear?y-48*S:y;
  for(const [side,edge,active] of [
   ['left',left,left>x+EPS&&spans.some(([a])=>Math.abs(a-left)<=EPS)],
   ['right',right,right<x+w-EPS&&spans.some(([,b])=>Math.abs(b-right)<=EPS)]]){
   if(!active)continue;
   const im=s.textures.get(key('eroded-edge-'+side+'-'+suffix)).getSourceImage();
   c.drawImage(im,side==='right'?edge-12*S:edge,ey,im.width*S,im.height*S);
  }
 }
 function object(c,o,view){
  const root=!legacy&&owner(o);
  if(!root)return original.object.call(this,c,o,view);
  const scope=root.scope;
  // Only this root's old deck, rail and truss are suppressed inside its scope.
  c.save();c.beginPath();c.rect(view.x-1,view.y-1,view.w+2,view.h+2);c.rect(scope.x,scope.y,scope.w,scope.h);c.clip('evenodd');
  original.object.call(this,c,o,view);c.restore();
  if(scope.x+scope.w<=view.x||scope.x>=view.x+view.w||scope.y+scope.h<=view.y||scope.y>=view.y+view.h)return;
  const rear=o.kind==='trussRun',image=s.textures.get(`g02-tear-${root.name}-${rear?'rear':'front'}`).getSourceImage();
  for(const [start,end] of g02RetainedIntervals(data,s.arena,root.rootId,scope)){
   const left=Math.max(start,o.x),right=Math.min(end,o.x+o.w);
   if(right-left<=EPS)continue;
   transition.call(this,c,o,root,view,left,right,rear);
   c.save();c.beginPath();c.rect(left,scope.y,right-left,scope.h);c.clip();c.imageSmoothingEnabled=false;
   // The complete front module includes rail, body and hover units from the
   // scope top; rear pieces share that origin and their authored direction.
   c.drawImage(image,scope.x,scope.y,image.width*S,image.height*S);cutEdges(c,root,left,right,rear);c.restore();
  }
 }
 art.bounds=bounds;art.object=object;
 let panel;
 const ready=()=>{
  if(!s.ready||!s.panel)return;s.events.off('postupdate',ready);
  panel=document.createElement('div');panel.dataset.bridgeG02='';
  for(const [name,scope] of Object.entries(BRIDGE_G02_SCOPES)){
   const side=name==='west'?'西端':'东端',locate=document.createElement('button'),capture=document.createElement('button');
   locate.textContent=`巡览：G02${side}（仅定位）`;
   locate.onclick=()=>{
    if(!s.inspection||s.exporting)return;if(s.overviewOpen)s.toggleOverview();s.clearHeldKeys();
    s.playerController.directionalDash.interrupt();s.playerController.blinkAbility.interrupt();s.playerController.movement.stopClimbing?.(true);
    s.player.body.allowGravity=true;s.place(s.player,...scope.start);art.nextChunks=0;s.currentArea=`G02${side}（仅定位）`;
   };
   capture.textContent=`导出G02${side}实机`;
   capture.onclick=()=>{
    const w=s.scale.width/COMBAT_ZOOM,h=s.scale.height/COMBAT_ZOOM,[x,y]=scope.center;
    return captureFullPort(s,{bounds:[x-w/2,y-h/2,w,h],zoom:COMBAT_ZOOM,filename:`MorningstarPort-bridge-g02-${name}-${legacy?'before':'live'}-${s.scale.width}x${s.scale.height}.png`})
     .catch(error=>console.error('G02 bridge capture',error));
   };
   panel.append(locate,capture);
  }
  const bothCapture=document.createElement('button');bothCapture.textContent='导出G02双端远景';
  bothCapture.onclick=()=>{
   const w=8000,zoom=s.scale.width/w,h=s.scale.height/zoom;
   return captureFullPort(s,{bounds:[7000,-700,w,h],zoom,filename:`MorningstarPort-bridge-g02-both-${legacy?'before':'live'}-${s.scale.width}x${s.scale.height}.png`})
    .catch(error=>console.error('G02 both bridge capture',error));
  };
  panel.append(bothCapture);
  s.panel.append(panel);
 };
 s.events.on('postupdate',ready);
 s.events.once('shutdown',()=>{
  s.events.off('postupdate',ready);panel?.remove();
  if(art.object===object)art.object=original.object;if(art.bounds===bounds)art.bounds=original.bounds;
  delete art.bridgeG02;
 });
}
function install(art,s,data){installCargo(art,s,data);installFormal(art,s,data);installG02(art,s,data);}
export default {
 id:'bridge',parts:{safetyRail:WALL_PARTS.safetyRail,...RAMP_PARTS},
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.ramp,{order:18,type:'image',key:'bridge-formal-standard-front',url:'assets/images/regions/bridge/formal/standard-front.png'},
  {order:18,type:'image',key:'bridge-formal-construction-front',url:'assets/images/regions/bridge/formal/construction-front.png'},
  {order:18,type:'image',key:'bridge-formal-tail-front',url:'assets/images/regions/bridge/formal/tail-front.png'},...FILES.map(name=>({order:18,type:'image',key:key(name),url:'assets/images/regions/bridge/cargo-hover/modules/'+name+'.png'})),
  ...A1_FILES.map(name=>({order:18,type:'image',key:key(name),url:'assets/images/regions/bridge/a1-head/'+name+'.png'})),
  ...G02_FILES.map(name=>({order:18,type:'image',key:'g02-tear-'+name,
   url:'assets/images/regions/bridge/g02-tear/'+name+(name.endsWith('-front')&&!(typeof location!=='undefined'&&new URLSearchParams(location.search).get('g02MaterialLegacy')==='1')?'-metal':'')+'.png?v=20261004-metal'}))],
 initialize:install,
};


