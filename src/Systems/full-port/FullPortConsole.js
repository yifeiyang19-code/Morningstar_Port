import FullPortConsoleView from './FullPortConsoleView.js';
import {consolePlatformLine} from './FullPortConsoleSkyEffects.js';
import {CONSOLE_REGIONS,CONSOLE_KEYS,CONSOLE_UI,consoleRegionAtPoint,nextConsoleRegion,consoleDefaultView,clampConsoleView,zoomConsoleView,panConsoleView} from './FullPortConsoleLayout.js';
export {CONSOLE_REGIONS,CONSOLE_KEYS,CONSOLE_UI} from './FullPortConsoleLayout.js';

const validReason=reason=>reason==='hit'?'hit':reason==='offline'||reason==='emp'?'offline':'manual';
const inside=(r,p)=>p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.width&&p.y<=r.y+r.height;
const numberKeyNames=['ONE','TWO','THREE','FOUR','FIVE','SIX'];
// Input/display adapter. Rules own clocks, battery and gameplay events.
export default class FullPortConsole {
 constructor(scene,{provider=null}={}){
  this.s=scene;this.provider=provider||scene.consoleRules;
  if(!this.provider?.snapshot||!this.provider?.open||!this.provider?.close)throw new TypeError('Console UI requires the console rules interface');
  this.state=this.provider.snapshot();this._open=false;this.disposed=false;this.logs=[];this.regionIndex=0;this.transitionStartedAt=-Infinity;this.lastUiNow=-Infinity;this.drag=null;this.gesture=null;this.pendingAim=null;this.feedback=null;
  this.view=new FullPortConsoleView(scene,this);this.view.originalWidth=this.view.layout.width;this.view.originalHeight=this.view.layout.height;
  this.mainView=clampConsoleView(CONSOLE_REGIONS[0],this.view.layout.main);
  this.onA=event=>{if(this.inputAllowed()&&!event.repeat)this.switchRegion(-1);};
  this.onD=event=>{if(this.inputAllowed()&&!event.repeat)this.switchRegion(1);};
  this.onKeys=new Map(CONSOLE_KEYS.map(({key})=>[key,event=>{if(!event.repeat)this.handleKey(key);} ]));
  this.onR=()=>this.cancelInput('manual');
  this.onWheel=(pointer,objects,dx,dy)=>{if(!this.inputAllowed()||!inside(this.view.layout.main,pointer)||!dy)return;this.cancelInput('zoom');this.mainView=zoomConsoleView(this.region,this.view.layout.main,this.mainView,dy,pointer);};
  this.onPointerDown=pointer=>this.pointerDown(pointer);
  this.onPointerMove=pointer=>this.pointerMove(pointer);
  this.onPointerUp=pointer=>this.pointerUp(pointer);
  this.onPointerUpOutside=pointer=>{if(this.ownsPointer(pointer))this.cancelInput('target-rejected');};
  this.onContextMenu=event=>{if(this.open)event.preventDefault();};
  this.onPostUpdate=()=>this.updateUI(this.uiNow(),0);
  this.onPreRender=()=>{this.view.refreshPendingTerrainSignature();if(this.open&&!this.s.exporting&&!this.s.overviewOpen){this.view.maintainCoveredViews();const changed=this.view.flushTerrain();this.view.refreshThumbnailTerrain(this.region);this.view.refreshFeeds(changed);}};
  this.onResize=()=>{this.cancelInput('resize');this.view.resize();this.mainView=clampConsoleView(this.region,this.view.layout.main,this.mainView);};
  this.onShutdown=()=>this.destroy();
  this.onCoreOpen=event=>{if(this.isCoreEvent(event))this.setUiOpen(true,event.reason);};
  this.onCoreClose=event=>{if(this.isCoreEvent(event))this.setUiOpen(false,event.reason);};
  this.onCorePower=event=>{if(this.isCoreEvent(event))this.readProvider();};
  this.onCoreReject=event=>{if(!this.isCoreEvent(event))return;this.feedback={key:event.key,reason:event.reason,startedAt:this.uiNow()};this.addLog(`REJECT ${String(event.key).toUpperCase()} ${String(event.reason).toUpperCase()}`);this.lastUiNow=-Infinity;this.readProvider();};
  this.onCoreFire=event=>{if(!this.isCoreEvent(event))return;this.clearGesture();this.feedback=null;this.addLog(`FIRE ${String(event.key).toUpperCase()} -${event.cost}`);this.lastUiNow=-Infinity;this.readProvider();};
  this.onCoreCancel=event=>{if(!this.isCoreEvent(event))return;this.clearGesture();this.lastUiNow=-Infinity;this.readProvider();};
  scene.events.on('console-open',this.onCoreOpen);scene.events.on('console-close',this.onCoreClose);scene.events.on('console-power',this.onCorePower);
  scene.events.on('console-key-reject',this.onCoreReject);scene.events.on('console-key-fire',this.onCoreFire);scene.events.on('console-key-cancel',this.onCoreCancel);
  scene.input.keyboard.on('keydown-A',this.onA);scene.input.keyboard.on('keydown-D',this.onD);
  for(const [key,handler] of this.onKeys)scene.input.keyboard.on(`keydown-${numberKeyNames[key-1]}`,handler);scene.input.keyboard.on('keydown-R',this.onR);
  scene.input.on('wheel',this.onWheel);scene.input.on('pointerdown',this.onPointerDown);scene.input.on('pointermove',this.onPointerMove);scene.input.on('pointerup',this.onPointerUp);scene.input.on('pointerupoutside',this.onPointerUpOutside);
  scene.game.canvas.addEventListener('contextmenu',this.onContextMenu);
  scene.events.on('postupdate',this.onPostUpdate);scene.events.on('prerender',this.onPreRender);scene.events.once('shutdown',this.onShutdown);scene.scale.on('resize',this.onResize);
  this.syncMarkers();
 }
 get open(){return this._open;}
 get isOpen(){return this._open;}
 get region(){return CONSOLE_REGIONS[this.regionIndex];}
 inputAllowed(){return this.open&&!this.disposed&&!this.s.exporting&&!this.s.overviewOpen;}
 pointerId(pointer){return pointer?.id??pointer?.identifier??0;}
 ownsPointer(pointer){const owner=this.gesture||this.drag;return !!owner&&owner.pointerId===this.pointerId(pointer);}
 clearGesture(){this.drag=null;this.gesture=null;this.pendingAim=null;this.lastUiNow=-Infinity;}
 cancelInput(reason='manual'){this.clearGesture();if(!this.disposed)this.provider.cancelPending(reason);}
 handleKey(key){
  if(!this.inputAllowed())return false;this.cancelInput('manual');
  if(!this.provider.begin(key,{mode:'tap'})){this.readProvider();return false;}
  if(key===6){this.pendingAim={key:6,mode:'point'};this.lastUiNow=-Infinity;this.readProvider();return true;}
  const fired=this.provider.fire(key,{});if(!fired)this.cancelInput('target-rejected');this.readProvider();return fired;
 }
 feedSignature(){const f=this.view.feedCache.main,c=f.texture.camera,v=c.worldView;return [v.x,v.y,v.width,v.height,f.texture.width,f.texture.height].join('|');}
 worldPoint(pointer){
  const r=this.view.layout.main,f=this.view.feedCache.main;
  // The retained feed is rendered by this DynamicTexture camera, including each axis' rounded backing size.
  const p=f.texture.camera.getWorldPoint((pointer.x-r.x)*f.texture.width/r.width,(pointer.y-r.y)*f.texture.height/r.height);
  return {x:p.x,y:p.y};
 }
 cssPoint(pointer){
  const event=pointer.event,touch=Array.from(event?.changedTouches||[]).find(t=>t.identifier===pointer.identifier);
  if(Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY))return {x:event.clientX,y:event.clientY};
  if(touch)return {x:touch.clientX,y:touch.clientY};
  const r=this.s.game.canvas.getBoundingClientRect();return {x:r.left+pointer.x*r.width/this.s.scale.width,y:r.top+pointer.y*r.height/this.s.scale.height};
 }
 pointerDown(pointer){
  if(!this.inputAllowed())return;
  if((this.gesture||this.drag)&&!this.ownsPointer(pointer))return;
  if(pointer.rightButtonDown()){this.cancelInput('pan');if(inside(this.view.layout.main,pointer))this.drag={x:pointer.x,y:pointer.y,pointerId:this.pointerId(pointer)};return;}
  if(!pointer.leftButtonDown())return;
  if(!inside(this.view.layout.main,pointer)){this.cancelInput('manual');return;}
  if(this.drag)return;
  const targetKey=this.pendingAim?.key;
  if(!targetKey)this.cancelInput('manual');
  const p=this.worldPoint(pointer),css=this.cssPoint(pointer);
  this.gesture={pointerId:this.pointerId(pointer),mode:targetKey===6?'decoy':'orbital',from:p,to:{...p},cssStart:css,cssCurrent:{...css},distanceCss:0,dragged:false,feedSignature:this.feedSignature()};this.lastUiNow=-Infinity;
 }
 pointerMove(pointer){
  if(!this.inputAllowed()||!this.ownsPointer(pointer))return;
  if(this.drag){if(!pointer.rightButtonDown()){this.drag=null;return;}this.mainView=panConsoleView(this.region,this.view.layout.main,this.mainView,pointer.x-this.drag.x,pointer.y-this.drag.y);this.drag={x:pointer.x,y:pointer.y,pointerId:this.pointerId(pointer)};this.lastUiNow=-Infinity;return;}
  if(!this.gesture)return;
  if(!pointer.leftButtonDown()||!inside(this.view.layout.main,pointer)||this.gesture.feedSignature!==this.feedSignature()){this.cancelInput('target-rejected');return;}
  this.moveGesture(pointer);
 }
 moveGesture(pointer){
  const g=this.gesture;g.to=this.worldPoint(pointer);g.cssCurrent=this.cssPoint(pointer);g.distanceCss=Math.max(g.distanceCss,Math.hypot(g.cssCurrent.x-g.cssStart.x,g.cssCurrent.y-g.cssStart.y));
  g.dragged=g.dragged||g.distanceCss>=CONSOLE_UI.dragCssPx;if(g.dragged&&g.mode!=='decoy')g.mode='platform';this.lastUiNow=-Infinity;
 }
 pointerUp(pointer){
  if(!this.ownsPointer(pointer))return;
  const button=pointer?.event?.button??pointer?.button;
  if(button!==undefined&&button!==0){if(button===2)this.drag=null;return;}
  if(pointer?.rightButtonReleased?.()){this.drag=null;return;}
  if(!this.gesture)return;
  if(!this.inputAllowed()||!pointer||!inside(this.view.layout.main,pointer)||this.gesture.feedSignature!==this.feedSignature()){this.cancelInput('target-rejected');return;}
  this.moveGesture(pointer);const g=this.gesture,key=g.mode==='decoy'?6:g.dragged?'platform':'orbital';
  if(key===6&&g.dragged){this.cancelInput('target-rejected');return;}
  const params=key==='platform'?{from:{...g.from},to:{...g.to}}:{target:{...g.to}};
  // No pending orbital is created on mouse-down: a drag can still become a platform.
  if(key!==6&&!this.provider.begin(key,{mode:'tap'})){this.clearGesture();this.readProvider();return;}
  const fired=this.provider.fire(key,params);if(!fired)this.cancelInput('target-rejected');else this.clearGesture();this.readProvider();
 }
 interactionSnapshot(){
  const g=this.gesture,feedback=this.feedback&&this.uiNow()-this.feedback.startedAt<CONSOLE_UI.rejectUiMs?{...this.feedback}:null;
  return {dragCssPx:CONSOLE_UI.dragCssPx,pendingAim:this.pendingAim?{...this.pendingAim}:null,gesture:g?{...g,from:{...g.from},to:{...g.to},cssStart:{...g.cssStart},cssCurrent:{...g.cssCurrent},platformLine:g.mode==='platform'?consolePlatformLine(g.from,g.to):null}:null,feedback};
 }
 uiNow(){return Number(this.s.clocks?.uiNow??this.s.time?.now??this.s.sys?.game?.loop?.time??0);}
 worldNow(){return Number(this.s.clocks?.worldNow??this.s.encounter?.clock??0);}
 room(){return this.s.layout?.underEastControlRoom||this.s.art?.d?.underEastControlRoom;}
 nearConsole(){
  return !!this.provider.nearConsole();
 }
 handleInteraction(){if(this.open){this.close('manual');return true;}if(!this.nearConsole())return false;this.show('manual');return true;}
 handleEscape(){if(!this.open)return false;this.close('manual');return true;}
 clearInput(){
  const controller=this.s.playerController;controller?.inputBuffer?.clear();
  for(const name of ['A','D','W','S','Q','F','SPACE']){
   const key=this.s.input.keyboard.keys?.[globalThis.Phaser?.Input?.Keyboard?.KeyCodes?.[name]];
   if(key){key.isDown=false;key.isUp=true;key._justDown=false;key._justUp=false;}
  }
 }
 show(reason='manual'){
  if(this.disposed||this.open||this.s.exporting||this.s.overviewOpen||!this.nearConsole())return false;
  return this.provider.open(validReason(reason));
 }
 close(reason='manual'){
  if(this.disposed||!this.open)return false;
  this.cancelInput(validReason(reason));
  return this.provider.close(validReason(reason));
 }
 isCoreEvent(event){return event?.source==='core'&&event.consoleId===this.room()?.console?.id;}
 setUiOpen(open,reason='manual'){
  if(this.disposed||this.open===open)return false;
  this.readProvider();this.clearInput();
  if(!open){
   this._open=false;this.clearGesture();this.view.setVisible(false);
   if(this.s.panel?.style&&this.oldTourVisibility!==undefined){this.s.panel.style.visibility=this.oldTourVisibility;this.oldTourVisibility=undefined;}
   this.addLog(`CLOSE ${validReason(reason).toUpperCase()}`);this.syncMarkers();return true;
  }
  this._open=true;this.clearGesture();this.feedback=null;
  const boss=this.s.boss?.body?.center||this.s.boss||{x:0,y:0},region=consoleRegionAtPoint(boss.x,boss.y);
  this.regionIndex=CONSOLE_REGIONS.findIndex(r=>r.id===region.id);
  this.mainView=consoleDefaultView(region,this.view.layout.main,boss);
  this.transitionStartedAt=this.uiNow();this.lastUiNow=-Infinity;
  if(this.s.panel?.style){this.oldTourVisibility=this.s.panel.style.visibility;this.s.panel.style.visibility='hidden';}
  this.view.setVisible(true);this.addLog('CONSOLE OPEN');this.syncMarkers();this.updateUI(this.uiNow(),0);return true;
 }
 readProvider(){
  const next=this.provider.snapshot();
  if(next)this.setState(next);
 }
 setState(next={}){
  const previous=this.state;this.state={...previous,...next};
  this.state.power=Number.isFinite(Number(next.power??previous.power))?Math.max(0,Math.min(100,Number(next.power??previous.power))):100;
  this.state.worldScale=Number.isFinite(Number(next.worldScale??previous.worldScale))?Number(next.worldScale??previous.worldScale):1;
  this.state.phase=String(this.state.phase||'PRIMARY');this.state.rage=!!this.state.rage;this.state.previewData=next.previewData===undefined?previous.previewData:!!next.previewData;
  this.syncMarkers();
 }
 switchRegion(direction){
  if(!this.inputAllowed())return false;const index=nextConsoleRegion(this.regionIndex,direction);if(index===this.regionIndex)return false;this.cancelInput('region');
  const from=this.region.id;this.regionIndex=index;const boss=this.s.boss?.body?.center||this.s.boss;this.mainView=consoleDefaultView(this.region,this.view.layout.main,boss);
  this.transitionStartedAt=this.uiNow();this.lastUiNow=-Infinity;this.drag=null;this.addLog(`REGION ${this.region.name}`);this.provider.selectRegion(from,this.region.id);this.syncMarkers();return true;
 }
 addLog(label){this.logs.push({label,uiMs:this.uiNow(),worldMs:this.worldNow()});if(this.logs.length>8)this.logs.shift();}
 syncMarkers(){
  const canvas=this.s.game?.canvas;if(!canvas?.dataset)return;
  canvas.dataset.consoleRoot='stage-b-tap-core';canvas.dataset.consoleOpen=String(this.open);canvas.dataset.consoleRegion=this.region.id;canvas.dataset.consolePreviewData=String(this.state.previewData);
  if(this.view){canvas.dataset.consoleMain=JSON.stringify(this.view.layout.main);canvas.dataset.consoleRoom=JSON.stringify(this.view.layout.room);}
 }
 updateUI(time,delta){
  if(this.disposed)return;const uiNow=this.uiNow();
  this.view.route();
  if(this.s.exporting||this.s.overviewOpen){this.cancelInput('manual');for(const c of this.view.cameras)c.setVisible(false);this.view.releaseCoveredCameras(!!this.s.exporting);return;}
  if(this.open)this.view.showCameras();
  if(uiNow===this.lastUiNow&&!this.view.terrainDirty)return;this.lastUiNow=uiNow;this.readProvider();
  if(!this.open)return;
  const boss=this.s.boss?.body?.center||this.s.boss||{x:0,y:0};
  const transitionProgress=Math.max(0,Math.min(1,(uiNow-this.transitionStartedAt)/CONSOLE_UI.switchMs));
  this.view.update(uiNow,{state:this.state,mainView:this.mainView,regionIndex:this.regionIndex,bossRegion:consoleRegionAtPoint(boss.x,boss.y),bossPoint:boss,playerPoint:this.s.player?.body?.center||this.s.player,logs:this.logs,transitionProgress,interaction:this.interactionSnapshot()});
 }
 snapshot(){
  if(this.disposed)return {destroyed:true,open:false,isOpen:false,stage:'B_TAP_CORE',previewData:false,pendingAim:null,interaction:null,listenerCount:0,objects:{total:0,previewChunks:0,fanCopies:0,uiTexts:0}};
  const now=this.uiNow(),view=this.view.snapshot();
  const feed=this.view.feedCache.main.texture,v=feed.camera.worldView,interaction=this.interactionSnapshot();
  return {open:this.open,isOpen:this.open,stage:'B_TAP_CORE',previewData:false,displayedPower:this.state.power,displayedWorldScale:this.state.worldScale,state:{...this.state},uiNow:now,worldNow:this.worldNow(),regionId:this.region.id,regionIndex:this.regionIndex,regions:CONSOLE_REGIONS.map(r=>({id:r.id,name:r.name,bounds:[...r.bounds],frame:[...r.frame],defaultFocus:{...r.defaultFocus},facilityFocus:{...r.facilityFocus},facilityViewBounds:[...r.facilityViewBounds],fitAxis:r.fitAxis})),mainView:{...this.mainView},mainFeedView:{x:v.x,y:v.y,width:v.width,height:v.height,textureWidth:feed.width,textureHeight:feed.height},roomView:{...view.cameras.room.worldView,zoom:view.cameras.room.zoom,centerX:view.cameras.room.worldView.x+view.cameras.room.worldView.width/2,centerY:view.cameras.room.worldView.y+view.cameras.room.worldView.height/2},transitionUiMs:CONSOLE_UI.switchMs,transitionProgress:Math.max(0,Math.min(1,(now-this.transitionStartedAt)/CONSOLE_UI.switchMs)),keys:this.state.keys.map(k=>({...k})),logs:this.logs.map(x=>({...x})),pendingAim:interaction.pendingAim,interaction,listenerCount:25,...view};
 }
 destroy(){
  if(this.disposed)return;this.close('manual');this.disposed=true;
  const s=this.s;s.input.keyboard.off('keydown-A',this.onA);s.input.keyboard.off('keydown-D',this.onD);
  for(const [key,handler] of this.onKeys)s.input.keyboard.off(`keydown-${numberKeyNames[key-1]}`,handler);s.input.keyboard.off('keydown-R',this.onR);
  s.events.off('console-open',this.onCoreOpen);s.events.off('console-close',this.onCoreClose);s.events.off('console-power',this.onCorePower);
  s.events.off('console-key-reject',this.onCoreReject);s.events.off('console-key-fire',this.onCoreFire);s.events.off('console-key-cancel',this.onCoreCancel);
  s.input.off('wheel',this.onWheel);s.input.off('pointerdown',this.onPointerDown);s.input.off('pointermove',this.onPointerMove);s.input.off('pointerup',this.onPointerUp);s.input.off('pointerupoutside',this.onPointerUpOutside);s.game.canvas.removeEventListener('contextmenu',this.onContextMenu);
  s.events.off('postupdate',this.onPostUpdate);s.events.off('prerender',this.onPreRender);s.events.off('shutdown',this.onShutdown);s.scale.off('resize',this.onResize);this.view.destroy();
  for(const key of ['consoleRoot','consoleOpen','consoleRegion','consolePreviewData','consoleMain','consoleRoom'])delete s.game.canvas.dataset[key];
 }
}
