import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';
import captureFullPort from '../FullPortCapture.js';
import {COMBAT_ZOOM} from '../../CombatView.js';

const S=25/12,EPS=.001;
export const BRIDGE_CARGO_SCOPE=Object.freeze({x:3700,y:0,w:4000,h:1500});
const A1_JOIN_X=BRIDGE_CARGO_SCOPE.x;
export const BRIDGE_ART_SCOPE=Object.freeze({x:3232,y:0,w:4468,h:1500});
const A1_FILES=['armor-head','rear-head'];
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
function install(art,s,data){
 if(art.reviewGrey||art.bridgeCargo)return;
 const original={object:art.object,bounds:art.bounds,invalidate:art.invalidate,update:art.update};
 const roots=new Map();
 for(const r of data.platforms)if(r.bridgeStyle==='cargo-hover'){
  const name=r.bridgeSpanKey;
  if(!roots.has(name))roots.set(name,{...r,x:r.bridgeStartX,w:r.bridgeEndX-r.bridgeStartX,y:deckY(r)});
 }
 const state={dirty:false,sequence:0,effects:[],retained:new Map(),lastClock:0,recentRemoved:[],scope:BRIDGE_ART_SCOPE};
 art.bridgeCargo=state;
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
   .map(r=>[Math.max(r.x,BRIDGE_ART_SCOPE.x),Math.min(r.x+r.w,BRIDGE_ART_SCOPE.x+BRIDGE_ART_SCOPE.w)]));
 }
 for(const [name,root] of roots)state.retained.set(name,retained(root));
 function destroyEffect(e){
  for(const o of e.objects)o.destroy();s.textures.remove(e.key);
 }
 function clearEffects(){for(const e of state.effects)destroyEffect(e);state.effects=[];}
 function createEffect(root,left,right,clock){
  const width=Math.max(1,Math.ceil((right-left)/S)),height=216,top=root.y-48*S;
  const material=document.createElement('canvas');material.width=width;material.height=height;
  const c=material.getContext('2d');c.imageSmoothingEnabled=false;c.scale(1/S,1/S);c.translate(-left,-top);
  const cut={...root,x:left,w:right-left};
  // Capture only material actually removed. An original cap is a material
  // source, while newly produced thin cut edges are not copied into powder.
  draw(c,cut,'back',false);draw(c,cut,'front',false);
  const capName=spanName(root)==='west'?'right':'left',capX=capName==='right'?root.bridgeEndX-60*S:root.bridgeStartX;
  clipped(c,left,right,()=>{
   bitmap(c,'original-end-'+capName,capX,top);
   if(capName==='right'){
    bitmap(c,'damaged-hover-glow',capX,top+164*S);bitmap(c,'damaged-hover-shell',capX,top+128*S);bitmap(c,'damaged-hover-core',capX,top+152*S);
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
     for(let x=0;x<e.width;x+=maskWidth){
      c.save();c.beginPath();c.rect(x,0,Math.min(maskWidth,e.width-x),e.height);c.clip();
      c.drawImage(mask,maskFrame*maskWidth,0,maskWidth,216,x,0,maskWidth,216);c.restore();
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
export default {
 id:'bridge',parts:{safetyRail:WALL_PARTS.safetyRail,...RAMP_PARTS},
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.ramp,...FILES.map(name=>({order:18,type:'image',key:key(name),url:'assets/images/regions/bridge/cargo-hover/modules/'+name+'.png'})),
  ...A1_FILES.map(name=>({order:18,type:'image',key:key(name),url:'assets/images/regions/bridge/a1-head/'+name+'.png'}))],
 initialize:install,
};


