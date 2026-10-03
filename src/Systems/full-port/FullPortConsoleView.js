import {WORLD} from './FullPortLayout.js';
import {CONSOLE_REGIONS,CONSOLE_KEYS,consolePanelLayout} from './FullPortConsoleLayout.js';

let nextInstance=0;
const contains=(r,x,y)=>x>=r.x&&y>=r.y&&x<=r.x+r.width&&y<=r.y+r.height;
const cameraSnapshot=c=>({id:c.id,name:c.name,visible:c.visible,viewport:{x:c.x,y:c.y,width:c.width,height:c.height},worldView:{x:c.worldView.x,y:c.worldView.y,width:c.worldView.width,height:c.worldView.height},zoom:c.zoom,scrollX:c.scrollX,scrollY:c.scrollY,renderCount:c.renderList?.length||0});

// A separate UI view. It reads live scene objects; it never changes world state.
export default class FullPortConsoleView {
 constructor(scene,panel){
  this.s=scene;this.panel=panel;this.instance=++nextInstance;this.layout=consolePanelLayout(scene.scale.width,scene.scale.height);
  this.objects=new Set();this.uiObjects=new Set();this.previewObjects=new Set();this.chunks=new Map();this.fans=new Map();this.routed=new WeakSet();this.texturePrefix=`console-preview-${this.instance}-`;this.lastChunkRefresh=-Infinity;this.chunkSize=scene.art.chunkSize;this.originalWidth=this.layout.width;this.originalHeight=this.layout.height;this.baseLayout=this.layout;this.disposed=false;
  const {width,height}=this.layout;
  this.backgroundCamera=scene.cameras.add(0,0,width,height,false,`console-background-${this.instance}`).setScroll(0,0);
  const a=this.layout.main,b=this.layout.room;
  this.mainCamera=scene.cameras.add(a.x,a.y,a.width,a.height,false,`console-main-${this.instance}`);
  this.roomCamera=scene.cameras.add(b.x,b.y,b.width,b.height,false,`console-room-${this.instance}`);
  this.foregroundCamera=scene.cameras.add(0,0,width,height,false,`console-ui-${this.instance}`).setScroll(0,0);
  this.cameras=[this.backgroundCamera,this.mainCamera,this.roomCamera,this.foregroundCamera];
  this.cameraBits=this.cameras.reduce((bits,c)=>bits|c.id,0);
  this.backRoot=scene.add.container(0,0).setDepth(19000);
  this.frontRoot=scene.add.container(0,0).setDepth(19001);
  this.objects.add(this.backRoot);this.objects.add(this.frontRoot);this.uiObjects.add(this.backRoot);this.uiObjects.add(this.frontRoot);
  this.backGraphics=scene.add.graphics();this.frontGraphics=scene.add.graphics();this.backRoot.add(this.backGraphics);this.frontRoot.add(this.frontGraphics);
  this.texts=[];this.buildUI();this.route();this.setVisible(false);
 }
 text(x,y,value,size=1,color='#8bcbd4',root=this.frontRoot){
  const o=this.s.add.text(x,y,value,{fontFamily:'Consolas, monospace',fontSize:Math.max(10,this.layout.unit*size),color,lineSpacing:this.layout.unit*.25});root.add(o);this.texts.push(o);return o;
 }
 buildUI(){
  const l=this.layout,g=this.frontGraphics,u=l.unit;
  this.backGraphics.fillStyle(0x030c13,1).fillRect(0,0,l.width,l.height);
  this.backGraphics.fillStyle(0x071a24,1);
  for(const r of [l.left,l.right,l.guardian,l.log,...l.keys])this.backGraphics.fillRect(r.x,r.y,r.width,r.height);
  g.lineStyle(Math.max(1,u*.1),0x397e8d,.8);
  for(const r of [l.main,l.room,l.left,l.right,l.guardian,l.log,...l.keys])g.strokeRect(r.x,r.y,r.width,r.height);
  this.powerText=this.text(l.power.x,l.power.y,'POWER 100',1.15,'#b4f2eb');
  this.powerBar=this.s.add.graphics();this.frontRoot.add(this.powerBar);
  this.worldText=this.text(l.world.x,l.world.y,'WORLD TIME\nx0.20',.9,'#b4f2eb');
  this.previewLabel=this.text(l.width*.405,l.height*.073,'PREVIEW DATA - NO EFFECTS',.75,'#e2b271');
  this.tabTexts=CONSOLE_REGIONS.map((r,i)=>this.text(l.tabs.x+i*l.tabs.width/7,l.tabs.y,r.name,.62));
  this.leftText=this.text(l.left.x+u,l.left.y+u,'',.83);
  this.rightText=this.text(l.right.x+u,l.right.y+u,'',.83);
  this.mainLabel=this.text(l.main.x+u,l.main.y+u,'LIVE WORLD',.85,'#c4e5df');
  this.text(l.room.x,l.room.y-u*1.5,'ROOM // LIVE',1,'#b4f2eb');
  this.text(l.guardian.x+u,l.guardian.y+u,'GUARDIAN',1,'#b4f2eb');
  this.guardianText=this.text(l.guardian.x+u,l.guardian.y+u*3,'',.72);
  this.text(l.log.x+u,l.log.y+u,'LOG',1,'#b4f2eb');
  this.logText=this.text(l.log.x+u,l.log.y+u*3,'',.67);
  for(const k of l.keys){
   this.text(k.x+u,k.y+u,`${k.key}  ${k.name}`,.85,'#96aeb3');
   this.text(k.x+u,k.y+u*2.8,`${k.costLabel}\n${k.state}`,.65,'#657a83');
  }
  this.text(l.main.x,l.height*.565,'A / D SWITCH REGION  |  WHEEL ZOOM  |  RMB PAN',.76);
  this.text(l.main.x,l.height*.598,'LMB STRIKE -40 / DRAG PLATFORM -10 : STAGE A DISABLED',.65,'#657a83');
  this.text(l.width*.335,l.height*.956,'E / ESC CLOSE - PLAYER REMAINS EXPOSED',.75,'#a3b6ba');
  this.transitionGraphics=this.s.add.graphics();this.frontRoot.add(this.transitionGraphics);
 }
 setVisible(visible){for(const c of this.cameras)c.setVisible(visible);this.backRoot.setVisible(visible);this.frontRoot.setVisible(visible);if(!visible){this.clearChunks();this.clearFans();}}
 owns(object){return this.objects.has(object)||this.uiObjects.has(object)||this.previewObjects.has(object);}
 route(){
  if(this.disposed)return;
  const roots=new Set(this.s.uiRoots||[]);
  for(const o of this.s.children.list){
   if(this.routed.has(o))continue;this.routed.add(o);
   // Only new camera bits are changed. Existing main/UI filters remain untouched.
   o.cameraFilter=(o.cameraFilter||0)&~this.cameraBits;
   if(o===this.backRoot){o.cameraFilter|=this.cameraBits&~this.backgroundCamera.id;this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);}
   else if(o===this.frontRoot){o.cameraFilter|=this.cameraBits&~this.foregroundCamera.id;this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);}
   else if(this.previewObjects.has(o)){
    o.cameraFilter|=this.cameraBits&~this.mainCamera.id;this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);
   }else{
    o.cameraFilter|=this.backgroundCamera.id|this.foregroundCamera.id;
    if(roots.has(o)||(o.scrollFactorX===0&&o.scrollFactorY===0))o.cameraFilter|=this.mainCamera.id|this.roomCamera.id;
    if(o.texture?.key?.startsWith('full-art-'))o.cameraFilter|=this.mainCamera.id;
   }
  }
 }
 resize(){
  this.layout=consolePanelLayout(this.s.scale.width,this.s.scale.height);
  const l=this.layout;this.backgroundCamera.setViewport(0,0,l.width,l.height);this.foregroundCamera.setViewport(0,0,l.width,l.height);
  this.mainCamera.setViewport(l.main.x,l.main.y,l.main.width,l.main.height);this.roomCamera.setViewport(l.room.x,l.room.y,l.room.width,l.room.height);
  // Scale UI groups uniformly with the canvas; all layout/input coordinates remain ratio based.
  this.backRoot.setScale(l.width/this.originalWidth,l.height/this.originalHeight);this.frontRoot.setScale(l.width/this.originalWidth,l.height/this.originalHeight);
 }
 applyView(view){this.mainCamera.setZoom(view.zoom);this.mainCamera.centerOn(view.centerX,view.centerY);}
 applyRoom(){
  const room=this.s.layout?.underEastControlRoom||this.s.arena?.d?.underEastControlRoom||this.s.arena?.data?.underEastControlRoom||this.s.art?.d?.underEastControlRoom;
  const b=room?.bounds||{x:29376,y:6744,w:3072,h:1144},r=this.layout.room;
  this.roomCamera.setZoom(Math.min(r.width/b.w,r.height/b.h));this.roomCamera.centerOn(b.x+b.w/2,b.y+b.h/2);
 }
 update(uiNow,model){
  if(this.disposed)return;
  this.route();if(!this.panel.open)return;
  this.applyView(model.mainView);this.applyRoom();this.ensureChunks(model.mainView,uiNow);this.syncFans(model.mainView);this.route();
  const region=CONSOLE_REGIONS[model.regionIndex],l=this.baseLayout,u=l.unit;
  this.powerText.setText(`POWER ${Math.round(model.state.power)}`);
  this.worldText.setText(`WORLD TIME\nx${Number(model.state.worldScale).toFixed(2)}`);
  this.previewLabel.setText(model.state.previewData?'PREVIEW DATA - NO EFFECTS':'CORE DATA - STAGE A UI');
  this.powerBar.clear().fillStyle(0x183943,1).fillRect(l.power.x,l.power.y+u*1.9,l.power.width,u*.4).fillStyle(0x79c8c2,1).fillRect(l.power.x,l.power.y+u*1.9,l.power.width*Math.max(0,Math.min(1,model.state.power/100)),u*.4);
  this.tabTexts.forEach((t,i)=>t.setColor(i===model.regionIndex?'#d3fcf4':'#507682'));
  this.leftText.setText(model.regionIndex?`${CONSOLE_REGIONS[model.regionIndex-1].name}\n\nADJACENT FEED\nPREVIEW STRIP`:'WEST LIMIT');
  this.rightText.setText(model.regionIndex<6?`${CONSOLE_REGIONS[model.regionIndex+1].name}\n\nADJACENT FEED\nPREVIEW STRIP`:'EAST LIMIT');
  this.mainLabel.setText(`${region.name} // LIVE`);
  this.guardianText.setText(`REGION\n${model.bossRegion.name}\n\nPHASE ${model.state.phase}\nRAGE ${model.state.rage?'YES':'NO'}\n\n${model.state.previewData?'PREVIEW DATA':'CORE DATA'}`);
  this.logText.setText(model.logs.slice(-5).map(x=>x.label).join('\n\n'));
  const p=model.transitionProgress;this.transitionGraphics.clear();
  if(p<1){this.transitionGraphics.fillStyle(0x09343e,(1-p)*.72).fillRect(l.main.x,l.main.y,l.main.width,l.main.height);this.mainCamera.setAlpha(Math.max(.2,p));}else this.mainCamera.setAlpha(1);
 }
 ensureChunks(view,uiNow){
  const n=this.chunkSize,needed=new Set(),maxX=WORLD.width,maxY=WORLD.height;
  for(let ix=Math.max(0,Math.floor(view.x/n));ix<=Math.min(Math.ceil(maxX/n)-1,Math.floor((view.x+view.width-.01)/n));ix++)for(let iy=Math.max(0,Math.floor(view.y/n));iy<=Math.min(Math.ceil(maxY/n)-1,Math.floor((view.y+view.height-.01)/n));iy++)for(const layer of ['back','front']){
   const key=`${this.texturePrefix}${ix}-${iy}-${layer}`;needed.add(key);
   if(this.chunks.has(key))continue;
   const x=ix*n,y=iy*n,w=Math.min(n,maxX-x),h=Math.min(n,maxY-y);
   const texture=this.s.textures.createCanvas(key,w,h);
   const sprite=this.s.add.image(x,y,key).setOrigin(0).setDepth(layer==='back'?-80:24);
   this.objects.add(sprite);this.previewObjects.add(sprite);const chunk={key,sprite,texture,x,y,w,h,layer};this.chunks.set(key,chunk);this.drawChunk(chunk);
  }
  for(const [key,chunk] of this.chunks)if(!needed.has(key))this.removeChunk(key,chunk);
  // Only the copied terrain is refreshed; live actor/device sprites render every frame.
  // Stagger raster refresh to avoid a full remote region redraw in one game frame.
  if(uiNow-this.lastChunkRefresh>=100){const chunks=[...this.chunks.values()];if(chunks.length){this.refreshIndex=((this.refreshIndex||0)+1)%chunks.length;this.drawChunk(chunks[this.refreshIndex]);}this.lastChunkRefresh=uiNow;}
 }
 drawChunk(chunk){
  const c=chunk.texture.context;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,chunk.w,chunk.h);c.save();c.translate(-chunk.x,-chunk.y);this.s.art.render(c,{x:chunk.x,y:chunk.y,w:chunk.w,h:chunk.h},chunk.layer);c.restore();chunk.texture.refresh();
 }
 removeChunk(key,chunk){chunk.sprite.destroy();this.objects.delete(chunk.sprite);this.previewObjects.delete(chunk.sprite);this.s.textures.remove(key);this.chunks.delete(key);}
 clearChunks(){for(const [key,c] of this.chunks)this.removeChunk(key,c);}
 syncFans(view){
  const visible=new Set();
  for(const fan of this.s.art.fans||[]){if(!contains({x:view.x,y:view.y,width:view.width,height:view.height},fan.x,fan.y))continue;visible.add(fan);
   if(!this.fans.has(fan)){
    const copies=['housing','rotor','grille'].map(part=>{const o=fan[part],copy=this.s.add.image(o.x,o.y,o.texture.key,o.frame.name).setOrigin(o.originX,o.originY).setScale(o.scaleX,o.scaleY).setDepth(o.depth).setAlpha(o.alpha);this.objects.add(copy);this.previewObjects.add(copy);return copy;});this.fans.set(fan,copies);
   }
   this.fans.get(fan).forEach((copy,i)=>{const original=fan[['housing','rotor','grille'][i]];copy.setRotation(original.rotation).setPosition(original.x,original.y);});
  }
  for(const [fan,copies] of this.fans)if(!visible.has(fan)){copies.forEach(o=>{o.destroy();this.objects.delete(o);this.previewObjects.delete(o);});this.fans.delete(fan);}
 }
 clearFans(){for(const copies of this.fans.values())copies.forEach(o=>{o.destroy();this.objects.delete(o);this.previewObjects.delete(o);});this.fans.clear();}
 snapshot(){
  const main=cameraSnapshot(this.mainCamera),room=cameraSnapshot(this.roomCamera);
  const actors=c=>({player:c.renderList?.includes(this.s.player)||false,boss:c.renderList?.includes(this.s.boss)||false});
  return {cameras:{main,room,background:cameraSnapshot(this.backgroundCamera),ui:cameraSnapshot(this.foregroundCamera)},renderActors:{main:actors(this.mainCamera),room:actors(this.roomCamera)},objects:{total:this.objects.size,previewChunks:this.chunks.size,fanCopies:this.fans.size*3,uiTexts:this.texts.length},ownedCameraBits:this.cameraBits,layout:this.layout};
 }
 destroy(){
  if(this.disposed)return;this.disposed=true;this.clearChunks();this.clearFans();
  for(const o of this.s.children.list)o.cameraFilter=(o.cameraFilter||0)&~this.cameraBits;
  this.backRoot.destroy(true);this.frontRoot.destroy(true);this.objects.clear();
  for(const c of this.cameras)this.s.cameras.remove(c,true);
 }
}
