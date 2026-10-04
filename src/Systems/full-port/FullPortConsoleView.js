import {WORLD} from './FullPortLayout.js';
import {CONSOLE_REGIONS,CONSOLE_KEYS,CONSOLE_UI,consolePanelLayout,consoleFrameFor,consoleThumbnailRect,consoleThumbnailStripRect,consoleNavigator,consoleWorldToThumbnail,consoleViewToThumbnail} from './FullPortConsoleLayout.js';

let nextInstance=0;
const contains=(r,x,y)=>x>=r.x&&y>=r.y&&x<=r.x+r.width&&y<=r.y+r.height;
const cameraSnapshot=c=>({id:c.id,name:c.name,visible:c.visible,viewport:{x:c.x,y:c.y,width:c.width,height:c.height},worldView:{x:c.worldView.x,y:c.worldView.y,width:c.worldView.width,height:c.worldView.height},zoom:c.zoom,scrollX:c.scrollX,scrollY:c.scrollY,renderCount:c.renderList?.length||0});

// A separate UI view. It reads live scene objects; it never changes world state.
export default class FullPortConsoleView {
 constructor(scene,panel){
  this.s=scene;this.panel=panel;this.instance=++nextInstance;this.layout=consolePanelLayout(scene.scale.width,scene.scale.height);
  this.objects=new Set();this.uiObjects=new Set();this.previewObjects=new Set();this.chunks=new Map();this.fans=new Map();this.routed=new WeakSet();this.texturePrefix=`console-preview-${this.instance}-`;this.terrainRevision=0;this.renderedTerrainRevision=0;this.terrainDirty=false;this.terrainDrawCount=0;this.lastTerrainDrawFrame=-1;this.lastTerrainDrawPhase=null;this.thumbnailTerrain=null;this.thumbnailRenderCount=0;this.thumbnailTextureKey=`console-thumbnail-${this.instance}`;this.lastDirtySource=null;this.lastDirtyFrame=-1;this.terrainObservers=[];this.chunkSize=scene.art.chunkSize;this.originalWidth=this.layout.width;this.originalHeight=this.layout.height;this.baseLayout=this.layout;this.disposed=false;this.feedCache={};this.requestedMainView=null;this.coveredCameras=[];this.coveredTemporarilyReleased=false;this.coveredViewFrame=-1;this.filteredTextObjects=new Set();this.originalFanObjects=new Set((scene.art.fans||[]).flatMap(f=>[f.housing,f.rotor,f.grille]));
  this.rasterPixelSpan=0;this.rasterScale=0;this.maxFeedZoom=0;this.rasterGeneration=0;this.terrainSignaturePending=false;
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
  scene.clocks?.register(this.backRoot,{domain:'ui'});scene.clocks?.register(this.frontRoot,{domain:'ui'});
  this.objects.add(this.backRoot);this.objects.add(this.frontRoot);this.uiObjects.add(this.backRoot);this.uiObjects.add(this.frontRoot);
  this.backGraphics=scene.add.graphics();this.frontGraphics=scene.add.graphics();this.backRoot.add(this.backGraphics);this.frontRoot.add(this.frontGraphics);
  this.texts=[];this.buildFeeds();this.buildUI();this.route();this.setVisible(false);this.observeTerrain();
 }
 // Feed cameras only describe the view. Dynamic textures perform the expensive passes.
 buildFeeds(){
  for(const name of ['main','room']){
   const r=this.layout[name],key=`console-feed-${this.instance}-${name}`,texture=this.s.textures.addDynamicTexture(key,Math.ceil(r.width),Math.ceil(r.height));
   texture.camera.id=this[`${name}Camera`].id;texture.camera.roundPixels=true;
   const image=this.s.add.image(r.x,r.y,key).setOrigin(0).setDisplaySize(r.width,r.height);this.frontRoot.addAt(image,0);
   this.feedCache[name]={texture,image,key,renderCount:0,reusedFrames:0,lastRenderRealMs:-Infinity,nextRenderRealMs:-Infinity,lastRenderFrame:-1,lastForceReason:null,viewSignature:null,preparedViewSignature:null,terrainRevision:-1,actorPoints:null,pixelScale:0};
  }
 }
 suspendCoveredCameras(){
  if(!this.coveredCameras.length)for(const [name,camera] of [['world',this.s.cameras.main],['worldUI',this.s.uiCamera]])if(camera&&!this.coveredCameras.some(c=>c.camera===camera))this.coveredCameras.push({name,camera,originalVisible:camera.visible});
  for(const c of this.coveredCameras)c.camera.setVisible(false);this.coveredTemporarilyReleased=false;
 }
 releaseCoveredCameras(preserveUI=false){
  // Keep ownership through export. Capture controls its own UI visibility during the batch.
  for(const c of this.coveredCameras)if(!preserveUI||c.name!=='worldUI')c.camera.setVisible(c.originalVisible);
  this.coveredTemporarilyReleased=!!this.coveredCameras.length;
 }
 resumeCoveredCameras(){for(const c of this.coveredCameras)c.camera.setVisible(c.originalVisible);this.coveredCameras.length=0;this.coveredTemporarilyReleased=false;}
 maintainCoveredViews(){
  // CameraManager skips preRender when hidden. Keep follow/worldView at the usual render phase.
  for(const c of this.coveredCameras)if(c.originalVisible)c.camera.preRender();
  if(this.coveredCameras.length)this.coveredViewFrame=this.s.game.loop.frame;
 }
 showCameras(){this.suspendCoveredCameras();this.backgroundCamera.setVisible(true);this.foregroundCamera.setVisible(true);this.mainCamera.setVisible(false);this.roomCamera.setVisible(false);}
 realNow(){return globalThis.performance?.now?.()??this.s.game.loop.time;}
 prepareFeedViews(){
  this.applyView(this.requestedMainView);this.applyRoom();
  return ['main','room'].map(name=>{
   const feed=this.feedCache[name],texture=feed.texture,c=texture.camera,r=this.layout[name],v=this[`${name}Camera`].worldView;
   const width=Math.max(1,Math.ceil(r.width)),height=Math.max(1,Math.ceil(r.height));
   if(texture.width!==width||texture.height!==height){texture.setSize(width,height);feed.image.setTexture(feed.key);feed.preparedViewSignature=null;}
   const display=this.baseLayout[name];feed.image.setDisplaySize(display.width,display.height);
   const signature=[v.x,v.y,v.width,v.height,width,height].join('|');
   // Preparing an unchanged view must not clear the retained 20Hz renderList.
   if(feed.preparedViewSignature!==signature){c.setZoom(width/v.width,height/v.height).centerOn(v.x+v.width/2,v.y+v.height/2);c.preRender();feed.preparedViewSignature=signature;feed.viewSignature=null;}
   const actual=c.worldView;feed.pixelScale=Math.max(width/actual.width,height/actual.height);
   return {name,x:actual.x,y:actual.y,width:actual.width,height:actual.height,pixelScale:feed.pixelScale};
  });
 }
 refreshFeeds(terrainChanged=false){
  if(this.disposed||!this.panel.open||!this.requestedMainView)return;
  const views=this.prepareFeedViews();this.ensureChunks(views);this.syncFans(views);this.route();
  const now=this.realNow();
  for(const v of views){
   const name=v.name,feed=this.feedCache[name],r=this.layout[name];
   const signature=[v.x,v.y,v.width,v.height,r.width,r.height].join('|');
   const reason=terrainChanged||feed.terrainRevision!==this.terrainRevision?'terrain':feed.viewSignature!==signature?'view':null;
   if(!reason&&now<feed.nextRenderRealMs){feed.reusedFrames++;continue;}
   const texture=feed.texture,c=texture.camera;c.preRender();
   // Arrays bypass DynamicTexture's willRender check, so filter explicitly before drawing.
   const entries=this.s.children.list.filter(o=>!this.uiObjects.has(o)&&o.type!=='Text'&&o.type!=='BitmapText'&&!this.originalFanObjects.has(o)&&!o.getData?.('westScaleReference')&&o.willRender?.(c));
   const visible=entries.filter(o=>{if((o.type!=='Image'&&o.type!=='Sprite')||o.scrollFactorX!==1||o.scrollFactorY!==1)return true;const b=o.getBounds();return b.right>=v.x&&b.x<=v.x+v.width&&b.bottom>=v.y&&b.y<=v.y+v.height;});
   texture.clear();texture.draw(visible);
   // Advance the fixed real-time phase past missed slots; never render catch-up frames.
   const next=feed.nextRenderRealMs,interval=CONSOLE_UI.feedRefreshMs;
   feed.nextRenderRealMs=reason||!Number.isFinite(next)?now+interval:next+interval*(Math.floor((now-next)/interval)+1);
   feed.renderCount++;feed.lastRenderRealMs=now;feed.lastRenderFrame=this.s.game.loop.frame;feed.lastForceReason=reason;feed.viewSignature=signature;feed.terrainRevision=this.terrainRevision;
   const point=o=>{const p=o?.body?.center||o;return p?{x:p.x,y:p.y}:null;};feed.actorPoints={player:point(this.s.player),boss:point(this.s.boss)};
  }
 }
 renderTerrain(context,view,layer){
  const art=this.s.art,object=art.object;
  // Scope filtering to this synchronous panel copy; original world chunks keep their labels.
  art.object=function(c,o,v){if(o.kind!=='label'&&o.kind!=='westNote')return object.call(this,c,o,v);};
  try{art.render(context,view,layer);}finally{art.object=object;}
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
  this.previewLabel=this.text(l.width*.405,l.height*.073,'LIVE LINK // ONLINE',.75,'#e2b271');
  this.tabTexts=CONSOLE_REGIONS.map((r,i)=>this.text(l.tabs.x+i*l.tabs.width/7,l.tabs.y,r.name,.62));
  this.leftText=this.text(l.left.x+u,l.left.y+u,'',.83);
  this.rightText=this.text(l.right.x+u,l.right.y+u,'',.83);
  this.mainLabel=this.text(l.main.x+u,l.main.y+u,'LIVE WORLD',.85,'#c4e5df');
  this.text(l.room.x,l.room.y-u*1.5,'ROOM // LIVE',1,'#b4f2eb');
  this.text(l.guardian.x+u,l.guardian.y+u,'GUARDIAN',1,'#b4f2eb');
  this.guardianText=this.text(l.guardian.x+u,l.guardian.y+u*3,'',.72);
  this.text(l.log.x+u,l.log.y+u,'LOG',1,'#b4f2eb');
  this.logText=this.text(l.log.x+u,l.log.y+u*3,'',.67);
  this.keyTexts=new Map();
  for(const k of l.keys){
   this.text(k.x+u,k.y+u,`${k.key}  ${k.name}`,.85,'#96aeb3');
   this.keyTexts.set(k.key,this.text(k.x+u,k.y+u*2.8,`${k.costLabel}\n${k.state}`,.65,'#657a83'));
  }
  this.inputHint=this.text(l.main.x,l.height*.618,'A/D REGION | WHEEL ZOOM | RMB PAN | LMB ORBITAL | DRAG PLATFORM | 1-5 TAP | 6 DECOY POINT',.62);
  this.text(l.width*.335,l.height*.956,'E / ESC CLOSE - PLAYER REMAINS EXPOSED',.75,'#a3b6ba');
  this.transitionGraphics=this.s.add.graphics();this.frontRoot.add(this.transitionGraphics);
  this.thumbnailTexture=this.s.textures.createCanvas(this.thumbnailTextureKey,1,1);this.thumbnailImage=this.s.add.image(0,0,this.thumbnailTextureKey).setOrigin(0);this.frontRoot.add(this.thumbnailImage);
  this.thumbnailBackground=this.s.add.graphics();this.frontRoot.addAt(this.thumbnailBackground,this.frontRoot.getIndex(this.thumbnailImage));this.thumbnailGraphics=this.s.add.graphics();this.frontRoot.add(this.thumbnailGraphics);this.thumbnailLabel=this.text(0,0,'AREA / VIEW',.58,'#9ecbd0').setOrigin(1,1);this.navigatorStart=this.text(0,0,'',.55,'#9ecbd0');this.navigatorEnd=this.text(0,0,'',.55,'#9ecbd0').setOrigin(1,0);this.miniMap=null;
  this.interactionGraphics=this.s.add.graphics();this.frontRoot.add(this.interactionGraphics);
 }
 setVisible(visible){if(visible)this.showCameras();else{for(const c of this.cameras)c.setVisible(false);this.resumeCoveredCameras();}this.backRoot.setVisible(visible);this.frontRoot.setVisible(visible);if(!visible){this.clearChunks();this.clearFans();for(const f of Object.values(this.feedCache))f.viewSignature=null;}}
 owns(object){return this.objects.has(object)||this.uiObjects.has(object)||this.previewObjects.has(object);}
 route(){
  if(this.disposed)return;
  for(const o of this.filteredTextObjects)if(!o.scene)this.filteredTextObjects.delete(o);
  const roots=new Set(this.s.uiRoots||[]);
  const filterText=o=>{if(this.uiObjects.has(o))return;if(o.type==='Text'||o.type==='BitmapText'){o.cameraFilter=(o.cameraFilter||0)|this.mainCamera.id|this.roomCamera.id;this.filteredTextObjects.add(o);}for(const child of o.list||[])filterText(child);};
  for(const o of this.s.children.list){
   filterText(o);if(this.routed.has(o))continue;this.routed.add(o);
   // Only new camera bits are changed. Existing main/UI filters remain untouched.
   o.cameraFilter=(o.cameraFilter||0)&~this.cameraBits;
   if(o===this.backRoot){o.cameraFilter|=this.cameraBits&~this.backgroundCamera.id;this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);}
   else if(o===this.frontRoot){o.cameraFilter|=this.cameraBits&~this.foregroundCamera.id;this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);}
   else if(this.previewObjects.has(o)){
    o.cameraFilter|=this.cameraBits&~(this.mainCamera.id|this.roomCamera.id);this.s.cameras.main.ignore(o);this.s.uiCamera?.ignore(o);
   }else{
    o.cameraFilter|=this.backgroundCamera.id|this.foregroundCamera.id;
    if(roots.has(o)||o.type==='Text'||o.type==='BitmapText'||(o.scrollFactorX===0&&o.scrollFactorY===0))o.cameraFilter|=this.mainCamera.id|this.roomCamera.id;
    if(o.texture?.key?.startsWith('full-art-'))o.cameraFilter|=this.mainCamera.id|this.roomCamera.id;
   }
  }
 }
 resize(){
  this.layout=consolePanelLayout(this.s.scale.width,this.s.scale.height);
  const l=this.layout;this.backgroundCamera.setViewport(0,0,l.width,l.height);this.foregroundCamera.setViewport(0,0,l.width,l.height);
  this.mainCamera.setViewport(l.main.x,l.main.y,l.main.width,l.main.height);this.roomCamera.setViewport(l.room.x,l.room.y,l.room.width,l.room.height);
  // Scale UI groups uniformly with the canvas; all layout/input coordinates remain ratio based.
  this.backRoot.setScale(l.width/this.originalWidth,l.height/this.originalHeight);this.frontRoot.setScale(l.width/this.originalWidth,l.height/this.originalHeight);
  for(const name of ['main','room']){
   const feed=this.feedCache[name],actual=l[name],r=this.baseLayout[name],width=Math.ceil(actual.width),height=Math.ceil(actual.height);
   if(feed.texture.width!==width||feed.texture.height!==height){feed.texture.setSize(width,height);feed.image.setTexture(feed.key);}
   // Parent roots apply the canvas ratio; image dimensions stay in the original UI coordinates.
   feed.image.setPosition(r.x,r.y).setDisplaySize(r.width,r.height);feed.viewSignature=null;feed.preparedViewSignature=null;
  }
 }
 applyView(view){this.mainCamera.setZoom(view.zoom);this.mainCamera.centerOn(view.centerX,view.centerY);this.mainCamera.preRender();}
 applyRoom(){
  const room=this.s.layout?.underEastControlRoom||this.s.arena?.d?.underEastControlRoom||this.s.arena?.data?.underEastControlRoom||this.s.art?.d?.underEastControlRoom;
  const b=room?.bounds||{x:29376,y:6744,w:3072,h:1144},r=this.layout.room;
  this.roomCamera.setZoom(Math.min(r.width/b.w,r.height/b.h));this.roomCamera.centerOn(b.x+b.w/2,b.y+b.h/2);this.roomCamera.preRender();
 }
 update(uiNow,model){
  if(this.disposed)return;
  this.route();if(!this.panel.open)return;
  this.requestedMainView=model.mainView;const views=this.prepareFeedViews();this.ensureChunks(views);this.syncFans(views);this.route();
  const region=CONSOLE_REGIONS[model.regionIndex],l=this.baseLayout,u=l.unit;
  this.powerText.setText(`POWER ${Math.round(model.state.power)}`);
  this.worldText.setText(`WORLD TIME\nx${Number(model.state.worldScale).toFixed(2)}`);
  this.previewLabel.setText(model.state.online?'LIVE LINK // ONLINE':'LIVE LINK // OFFLINE');
  for(const key of model.state.keys||[]){const remaining=key.remainingMs>0?` ${Math.ceil(key.remainingMs/1000)}s`:'';const cost=key.key===3?`5 / LINE (${key.cost} ALL)`:`${key.cost} POWER`;this.keyTexts.get(key.key)?.setText(`${cost}\n${String(key.status).toUpperCase()}${remaining}`).setColor(key.enabled?'#96d8ba':'#657a83');}
  this.powerBar.clear().fillStyle(0x183943,1).fillRect(l.power.x,l.power.y+u*1.9,l.power.width,u*.4).fillStyle(0x79c8c2,1).fillRect(l.power.x,l.power.y+u*1.9,l.power.width*Math.max(0,Math.min(1,model.state.power/100)),u*.4);
  this.tabTexts.forEach((t,i)=>t.setColor(i===model.regionIndex?'#d3fcf4':'#507682'));
  this.leftText.setText(model.regionIndex?`${CONSOLE_REGIONS[model.regionIndex-1].name}\n\nADJACENT FEED\nPREVIEW STRIP`:'WEST LIMIT');
  this.rightText.setText(model.regionIndex<6?`${CONSOLE_REGIONS[model.regionIndex+1].name}\n\nADJACENT FEED\nPREVIEW STRIP`:'EAST LIMIT');
  this.mainLabel.setText(`${region.name} // LIVE${model.interaction?.pendingAim?' // SELECT DECOY FOOT POINT':''}`);
  this.guardianText.setText(`REGION\n${model.bossRegion.name}\n\nPHASE ${model.state.phase}\nRAGE ${model.state.rage?'YES':'NO'}`);
  this.logText.setText(model.logs.slice(-5).map(x=>x.label).join('\n\n'));
  const p=model.transitionProgress;this.transitionGraphics.clear();
  if(p<1){this.transitionGraphics.fillStyle(0x09343e,(1-p)*.72).fillRect(l.main.x,l.main.y,l.main.width,l.main.height);this.feedCache.main.image.setAlpha(Math.max(.2,p));}else this.feedCache.main.image.setAlpha(1);
  this.updateThumbnail(region,model.mainView,model.playerPoint,model.bossPoint);
  this.updateInteraction(uiNow,model);
 }
 updateInteraction(uiNow,model){
  const l=this.baseLayout,r=l.main,u=l.unit,g=this.interactionGraphics,interaction=model.interaction||{},gesture=interaction.gesture,feedback=interaction.feedback;
  const v=this.feedCache.main.texture.camera.worldView;
  const project=p=>({x:r.x+(p.x-v.x)*r.width/v.width,y:r.y+(p.y-v.y)*r.height/v.height});
  const cross=(p,color)=>{const q=project(p),arm=u*.35;g.lineStyle(Math.max(1,u*.08),color,1).lineBetween(Math.max(r.x,q.x-arm),q.y,Math.min(r.x+r.width,q.x+arm),q.y).lineBetween(q.x,Math.max(r.y,q.y-arm),q.x,Math.min(r.y+r.height,q.y+arm));};
  g.clear();
  for(const k of l.keys)this.keyTexts.get(k.key)?.setPosition(k.x+u,k.y+u*2.8);
  this.inputHint.setPosition(l.main.x,l.height*.618).setColor('#8bcbd4').setText(interaction.pendingAim?'DECOY: CLICK A FOOT POINT | A/D, WHEEL, RMB OR CLOSE CANCEL':'A/D REGION | WHEEL ZOOM | RMB PAN | LMB ORBITAL | DRAG PLATFORM | 1-5 TAP | 6 DECOY POINT');
  if(gesture){
   if(gesture.mode==='platform'){
    const a=project(gesture.from),b=project(gesture.to),line=gesture.platformLine,available=model.state.functionStates?.platform?.enabled;
    g.lineStyle(Math.max(1,u*.1),line?(available?0x81d4b4:0x657a83):0xdf866f,.95).lineBetween(a.x,a.y,b.x,b.y);
    if(line?.clipped){const end=project(line.to);g.lineStyle(Math.max(1,u*.1),0xdf866f,.95).lineBetween(end.x,end.y,b.x,b.y);}
    cross(gesture.from,0x81d4b4);cross(line?.to||gesture.to,line?0x81d4b4:0xdf866f);
    this.inputHint.setText(line?`PLATFORM: 10 POWER${line.clipped?' | END CLIPPED TO 800 WORLD UNITS':''}`:'PLATFORM: INVALID ANGLE OR ENDPOINT');
   }else cross(gesture.to,gesture.mode==='decoy'?0x81d4b4:0xe2b271);
  }
  if(feedback){
   const t=Math.max(0,Math.min(1,(uiNow-feedback.startedAt)/CONSOLE_UI.rejectUiMs)),shake=Math.sin(t*Math.PI*10)*u*.16*(1-t),key=l.keys.find(k=>k.key===feedback.key);
   if(key){g.fillStyle(0x657a83,(1-t)*.25).fillRect(key.x,key.y,key.width,key.height);this.keyTexts.get(key.key)?.setPosition(key.x+u+shake,key.y+u*2.8).setColor('#657a83');}
   this.inputHint.setPosition(l.main.x+shake,l.height*.618).setColor('#96aeb3').setText(`REJECT ${String(feedback.key).toUpperCase()} // ${String(feedback.reason).toUpperCase()}`);
  }
 }
 updateThumbnail(region,view,player,boss){
  const actual=consoleThumbnailRect(region,this.layout.main),strip=consoleThumbnailStripRect(this.layout.main),sx=this.layout.width/this.baseLayout.width,sy=this.layout.height/this.baseLayout.height;
  const rect={x:actual.x/sx,y:actual.y/sy,width:actual.width/sx,height:actual.height/sy},indicator=consoleViewToThumbnail(region,rect,view),g=this.thumbnailGraphics,u=this.baseLayout.unit;
  this.thumbnailImage.setPosition(rect.x,rect.y).setDisplaySize(rect.width,rect.height);
  this.thumbnailBackground.clear().fillStyle(0x06141d,1).fillRect(strip.x/sx,strip.y/sy,strip.width/sx,strip.height/sy);
  g.clear().lineStyle(Math.max(1,u*.05),0x426777,.9).strokeRect(strip.x/sx,strip.y/sy,strip.width/sx,strip.height/sy);
  g.fillStyle(0x4db8c9,.25).fillRect(indicator.x,indicator.y,indicator.width,indicator.height).lineStyle(Math.max(1,u*.075),0x8cf0ef,1).strokeRect(indicator.x,indicator.y,indicator.width,indicator.height);
  for(const [point,color] of [[player,0x72e6ff],[boss,0xee74c5]])if(point){const p=consoleWorldToThumbnail(region,rect,point);if(p.visible)g.fillStyle(color,1).fillRect(p.x-u*.12,p.y-u*.12,u*.24,u*.24);}
  this.thumbnailLabel.setPosition((strip.x+strip.width)/sx-u*.3,strip.y/sy+u*.7);
  const navigator=consoleNavigator(region,strip,view,player,boss),navY=(strip.y+strip.height*.58)/sy;
  g.lineStyle(Math.max(1,u*.07),0x416c7a,1).lineBetween(strip.x/sx,navY,(strip.x+strip.width)/sx,navY);
  g.fillStyle(0x63c8d3,.65).fillRect(navigator.viewport.x/sx,navY-u*.15,navigator.viewport.width/sx,u*.3);
  for(const [point,color] of [[navigator.player,0x72e6ff],[navigator.boss,0xee74c5]])if(point.visible)g.fillStyle(color,1).fillRect(point.x/sx-u*.12,navY-u*.35,u*.24,u*.7);
  this.navigatorStart.setText(navigator.endpoints[0]).setPosition(strip.x/sx+u*.3,navY+u*.45);this.navigatorEnd.setText(navigator.endpoints[1]).setPosition((strip.x+strip.width)/sx-u*.3,navY+u*.45);
  const map=point=>consoleWorldToThumbnail(region,actual,point||{x:NaN,y:NaN});
  this.miniMap={rect:actual,stripRect:strip,projection:'aspect-fit',navigator,frameBounds:consoleFrameFor(region).bounds,viewport:consoleViewToThumbnail(region,actual,view),player:map(player),boss:map(boss),terrain:this.thumbnailTerrain};
 }
 refreshThumbnailTerrain(region){
  if(this.disposed||!this.panel.open)return false;
  const frame=consoleFrameFor(region),[x,y,w,h]=frame.bounds,rect=consoleThumbnailRect(region,this.layout.main),width=Math.max(1,Math.ceil(rect.width)),height=Math.max(1,Math.ceil(rect.height));
  if(this.thumbnailTerrain?.regionId===region.id&&this.thumbnailTerrain.revision===this.terrainRevision&&this.thumbnailTerrain.width===width&&this.thumbnailTerrain.height===height)return false;
  if(this.thumbnailTexture.width!==width||this.thumbnailTexture.height!==height){this.s.textures.remove(this.thumbnailTextureKey);this.thumbnailTexture=this.s.textures.createCanvas(this.thumbnailTextureKey,width,height);this.thumbnailImage.setTexture(this.thumbnailTextureKey);}
  const c=this.thumbnailTexture.context,art=this.s.art,wasOverview=art.overviewRendering;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);c.fillStyle='#06141d';c.fillRect(0,0,width,height);c.save();c.scale(width/w,height/h);c.translate(-x,-y);
  try{art.overviewRendering=true;this.renderTerrain(c,{x,y,w,h},'back');this.renderTerrain(c,{x,y,w,h},'front');}finally{art.overviewRendering=wasOverview;c.restore();}
  this.thumbnailTexture.refresh();this.thumbnailRenderCount++;this.thumbnailImage.setDisplaySize(rect.width/(this.layout.width/this.baseLayout.width),rect.height/(this.layout.height/this.baseLayout.height));
  this.thumbnailTerrain={regionId:region.id,revision:this.terrainRevision,drawFrame:this.s.game?.loop?.frame??-1,renderCount:this.thumbnailRenderCount,width,height,textureKey:this.thumbnailTextureKey,source:'dedicated-terrain'};
  if(this.miniMap)this.miniMap.terrain=this.thumbnailTerrain;return true;
 }
 ensureChunks(views){
  const n=this.chunkSize,needed=new Set(),maxX=WORLD.width,maxY=WORLD.height;
  this.maxFeedZoom=Math.max(...views.map(view=>view.pixelScale));
  const pixelSpan=Math.max(1,Math.min(n,Math.ceil(n*this.maxFeedZoom))),pixelScale=pixelSpan/n;
  if(pixelSpan!==this.rasterPixelSpan){
   // CanvasTexture.setSize retains its old imageData buffer; destroy every copy.
   this.clearChunks();this.rasterPixelSpan=pixelSpan;this.rasterScale=pixelScale;this.rasterGeneration++;
   for(const feed of Object.values(this.feedCache))feed.viewSignature=null;
  }
  for(const view of views)for(let ix=Math.max(0,Math.floor(view.x/n));ix<=Math.min(Math.ceil(maxX/n)-1,Math.ceil((view.x+view.width)/n)-1);ix++)for(let iy=Math.max(0,Math.floor(view.y/n));iy<=Math.min(Math.ceil(maxY/n)-1,Math.ceil((view.y+view.height)/n)-1);iy++)for(const layer of ['back','front']){
   const key=`${this.texturePrefix}${ix}-${iy}-${layer}`;needed.add(key);
   if(this.chunks.has(key))continue;
   const x=ix*n,y=iy*n,w=Math.min(n,maxX-x),h=Math.min(n,maxY-y);
   const rasterWidth=Math.ceil(w*pixelScale),rasterHeight=Math.ceil(h*pixelScale),rasterX=x*pixelScale,rasterY=y*pixelScale;
   const texture=this.s.textures.createCanvas(key,rasterWidth,rasterHeight);texture.setFilter(1);
   const sprite=this.s.add.image(x,y,key).setOrigin(0).setDisplaySize(w,h).setDepth(layer==='back'?-80:24);
   this.objects.add(sprite);this.previewObjects.add(sprite);const chunk={key,sprite,texture,x,y,w,h,layer,pixelScale,rasterX,rasterY,rasterWidth,rasterHeight,nativeBuffer:true};this.chunks.set(key,chunk);this.drawChunk(chunk);
  }
  for(const [key,chunk] of this.chunks)if(!needed.has(key))this.removeChunk(key,chunk);
  // Terrain notifications are coalesced into this frame's visible copied chunks.
  if(!this.terrainDirty)this.renderedTerrainRevision=this.terrainRevision;
 }
 drawChunk(chunk,phase='creation'){
  const c=chunk.texture.context;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,chunk.rasterWidth,chunk.rasterHeight);c.imageSmoothingEnabled=false;c.save();c.scale(chunk.pixelScale,chunk.pixelScale);c.translate(-chunk.x,-chunk.y);this.renderTerrain(c,{x:chunk.x,y:chunk.y,w:chunk.w,h:chunk.h},chunk.layer);c.restore();chunk.texture.refresh();chunk.terrainRevision=this.terrainRevision;this.terrainDrawCount++;this.lastTerrainDrawFrame=this.s.game?.loop?.frame??-1;this.lastTerrainDrawPhase=phase;
 }
 removeChunk(key,chunk){chunk.sprite.destroy();this.objects.delete(chunk.sprite);this.previewObjects.delete(chunk.sprite);this.s.textures.remove(key);this.chunks.delete(key);}
 flushTerrain(){
  if(this.disposed||!this.panel.open||!this.terrainDirty)return false;
  for(const chunk of this.chunks.values())if(chunk.terrainRevision!==this.terrainRevision)this.drawChunk(chunk,'prerender');
  this.terrainDirty=false;this.renderedTerrainRevision=this.terrainRevision;return true;
 }
 // A region may append art later in the same mutation event. Capture its final
 // source once at prerender, including while the panel's textures are hidden.
 refreshPendingTerrainSignature(){
  if(this.disposed||!this.terrainSignaturePending)return false;
  this.terrainSignature=this.staticTerrainSignature();this.terrainSignaturePending=false;return true;
 }
 staticTerrainSignature(){return JSON.stringify(this.s.art?.d?.art||[]);}
 observeTerrain(){
  this.terrainSignature=this.staticTerrainSignature();
  const observe=(target,name,changed)=>{
   const original=target?.[name];if(typeof original!=='function')return;
   const owner=this,wrapper=function(...args){const result=original.apply(this,args);if(!owner.disposed)changed();return result;};
   target[name]=wrapper;this.terrainObservers.push({target,name,original,wrapper});
  };
  observe(this.s.art,'invalidate',()=>{this.terrainSignature=this.staticTerrainSignature();this.invalidateTerrain('art.invalidate');});
  observe(this.s.arena,'sync',()=>{const signature=this.staticTerrainSignature();if(signature!==this.terrainSignature){this.terrainSignature=signature;this.invalidateTerrain('arena.sync:static-art');}});
 }
 invalidateTerrain(source){this.terrainRevision++;this.terrainDirty=true;this.terrainSignaturePending=true;this.lastDirtySource=source;this.lastDirtyFrame=this.s.game?.loop?.frame??-1;}
 stopObservingTerrain(){
  for(const {target,name,original,wrapper} of this.terrainObservers.reverse())if(target[name]===wrapper)target[name]=original;
  this.terrainObservers.length=0;this.terrainSignature=null;this.terrainSignaturePending=false;
 }
 clearChunks(){for(const [key,c] of this.chunks)this.removeChunk(key,c);}
 syncFans(views){
  const visible=new Set();
  for(const fan of this.s.art.fans||[]){if(!views.some(view=>contains({x:view.x,y:view.y,width:view.width,height:view.height},fan.x,fan.y)))continue;visible.add(fan);
   if(!this.fans.has(fan)){
    const copies=['housing','rotor','grille'].map(part=>{const o=fan[part],copy=this.s.add.image(o.x,o.y,o.texture.key,o.frame.name).setOrigin(o.originX,o.originY).setScale(o.scaleX,o.scaleY).setDepth(o.depth).setAlpha(o.alpha);this.objects.add(copy);this.previewObjects.add(copy);return copy;});this.fans.set(fan,copies);
   }
   this.fans.get(fan).forEach((copy,i)=>{const original=fan[['housing','rotor','grille'][i]];copy.setRotation(original.rotation).setPosition(original.x,original.y);});
  }
  for(const [fan,copies] of this.fans)if(!visible.has(fan)){copies.forEach(o=>{o.destroy();this.objects.delete(o);this.previewObjects.delete(o);});this.fans.delete(fan);}
 }
 clearFans(){for(const copies of this.fans.values())copies.forEach(o=>{o.destroy();this.objects.delete(o);this.previewObjects.delete(o);});this.fans.clear();}
 terrainCacheSnapshot(){
  let rasterCanvasBytes=0,readbackBytes=0,copiedWorldPixels=0,uniqueWorldPixels=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const footprints=new Set(),chunks=[];
  for(const chunk of this.chunks.values()){
   const {key,x,y,w,h,layer,pixelScale,rasterX,rasterY,nativeBuffer}=chunk,canvas=chunk.texture.context.canvas,bounds=chunk.sprite.getBounds();
   const canvasBytes=canvas.width*canvas.height*4;
   // imageData, data and pixels share this same retained readback buffer.
   const bufferBytes=chunk.texture.imageData?.data?.byteLength??chunk.texture.data?.byteLength??chunk.texture.buffer?.byteLength??0;
   rasterCanvasBytes+=canvasBytes;readbackBytes+=bufferBytes;copiedWorldPixels+=w*h;
   const footprint=[x,y,w,h].join('|');if(!footprints.has(footprint)){footprints.add(footprint);uniqueWorldPixels+=w*h;}
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+w);bottom=Math.max(bottom,y+h);
   chunks.push({key,x,y,w,h,layer,pixelScale,rasterX,rasterY,rasterWidth:canvas.width,rasterHeight:canvas.height,nativeBuffer,rasterCanvasBytes:canvasBytes,readbackBytes:bufferBytes,spriteScaleX:chunk.sprite.scaleX,spriteScaleY:chunk.sprite.scaleY,spriteBounds:{x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height}});
  }
  return {strategy:'shared-feed-raster',chunkSize:this.chunkSize,pixelSpan:this.rasterPixelSpan,pixelScale:this.rasterScale,maxFeedZoom:this.maxFeedZoom,generation:this.rasterGeneration,chunkCount:chunks.length,rasterCanvasBytes,readbackBytes,worldCanvasBytes:copiedWorldPixels*4,worldFootprint:{worldWidth:WORLD.width,worldHeight:WORLD.height,copiedWorldPixels,uniqueWorldPixels,bounds:chunks.length?{x:left,y:top,width:right-left,height:bottom-top}:null},chunks};
 }
 snapshot(){
  const main=cameraSnapshot(this.mainCamera),room=cameraSnapshot(this.roomCamera);
  const actors=name=>{const c=this.feedCache[name].texture.camera;return {player:c.renderList?.includes(this.s.player)||false,boss:c.renderList?.includes(this.s.boss)||false};};
  const feeds=Object.fromEntries(Object.entries(this.feedCache).map(([name,f])=>[name,{textureKey:f.key,renderCount:f.renderCount,reusedFrames:f.reusedFrames,lastRenderRealMs:f.lastRenderRealMs,nextRenderRealMs:f.nextRenderRealMs,lastRenderFrame:f.lastRenderFrame,lastForceReason:f.lastForceReason,terrainRevision:f.terrainRevision,width:f.texture.width,height:f.texture.height,pixelScale:f.pixelScale,worldView:{x:f.texture.camera.worldView.x,y:f.texture.camera.worldView.y,width:f.texture.camera.worldView.width,height:f.texture.camera.worldView.height},renderListCount:f.texture.camera.renderList.length,actorPoints:f.actorPoints,debugTextCount:f.texture.camera.renderList.filter(o=>o.type==='Text'||o.type==='BitmapText').length}]));
  const terrainCache=this.terrainCacheSnapshot();
  return {coveredWorld:{active:!!this.coveredCameras.length&&!this.coveredTemporarilyReleased,temporarilyReleased:this.coveredTemporarilyReleased,maintainViewFrame:this.coveredViewFrame,cameras:this.coveredCameras.map(c=>({name:c.name,id:c.camera.id,originalVisible:c.originalVisible,currentVisible:c.camera.visible}))},opaquePanel:{rect:{x:0,y:0,width:this.layout.width,height:this.layout.height},visible:this.backRoot.visible&&this.backgroundCamera.visible,alpha:this.backRoot.alpha,fillAlpha:1},feedCache:{refreshMs:CONSOLE_UI.feedRefreshMs,cadence:'fixed-phase-skip-missed',source:'DynamicTexture',...feeds},debugLabels:{terrainFiltered:true,worldTextFiltered:true},terrainCache,terrain:{revision:this.terrainRevision,renderedRevision:this.renderedTerrainRevision,lastDrawFrame:this.lastTerrainDrawFrame,lastDrawPhase:this.lastTerrainDrawPhase,flushPhase:'prerender',preRenderListener:!this.disposed,drawCount:this.terrainDrawCount,pendingDirty:this.terrainDirty,lastDirtySource:this.lastDirtySource,lastDirtyFrame:this.lastDirtyFrame,observerCount:this.terrainObservers.length},miniMap:this.miniMap?{...this.miniMap,rect:{...this.miniMap.rect},stripRect:{...this.miniMap.stripRect},navigator:{...this.miniMap.navigator,range:[...this.miniMap.navigator.range],rect:{...this.miniMap.navigator.rect},viewport:{...this.miniMap.navigator.viewport},player:{...this.miniMap.navigator.player},boss:{...this.miniMap.navigator.boss},endpoints:[...this.miniMap.navigator.endpoints]},frameBounds:[...this.miniMap.frameBounds],viewport:{...this.miniMap.viewport},player:{...this.miniMap.player},boss:{...this.miniMap.boss},terrain:this.thumbnailTerrain?{...this.thumbnailTerrain}:null}:null,cameras:{main,room,background:cameraSnapshot(this.backgroundCamera),ui:cameraSnapshot(this.foregroundCamera)},renderActors:{main:actors('main'),room:actors('room')},objects:{total:this.objects.size,cachedFeeds:Object.keys(this.feedCache).length,previewChunks:this.chunks.size,fanCopies:this.fans.size*3,uiTexts:this.texts.length},ownedCameraBits:this.cameraBits,layout:this.layout};
 }
 destroy(){
  if(this.disposed)return;this.disposed=true;this.resumeCoveredCameras();this.stopObservingTerrain();this.clearChunks();this.clearFans();
  for(const o of [...this.s.children.list,...this.filteredTextObjects])o.cameraFilter=(o.cameraFilter||0)&~this.cameraBits;this.filteredTextObjects.clear();this.originalFanObjects.clear();
  this.backRoot.destroy(true);this.frontRoot.destroy(true);for(const f of Object.values(this.feedCache))this.s.textures.remove(f.key);this.feedCache={};this.s.textures.remove(this.thumbnailTextureKey);this.thumbnailTexture=null;this.thumbnailTerrain=null;this.terrainDirty=false;this.objects.clear();
  for(const c of this.cameras)this.s.cameras.remove(c,true);
 }
}
