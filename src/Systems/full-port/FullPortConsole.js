import FullPortConsoleView from './FullPortConsoleView.js';
import {CONSOLE_REGIONS,CONSOLE_KEYS,CONSOLE_UI,consoleRegionAtPoint,nextConsoleRegion,consoleDefaultView,clampConsoleView,zoomConsoleView,panConsoleView} from './FullPortConsoleLayout.js';
export {CONSOLE_REGIONS,CONSOLE_KEYS,CONSOLE_UI} from './FullPortConsoleLayout.js';

const validReason=reason=>reason==='hit'?'hit':reason==='offline'||reason==='emp'?'offline':'manual';
const inside=(r,p)=>p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.width&&p.y<=r.y+r.height;
const fakeState=()=>({power:100,worldScale:.2,phase:'PRIMARY',rage:false,previewData:true});

// Stage A UI adapter: state is displayed, never applied to the simulation.
export default class FullPortConsole {
 constructor(scene,{provider=null}={}){
  this.s=scene;this.provider=provider;this.state=fakeState();this._open=false;this.disposed=false;this.logs=[];this.regionIndex=0;this.transitionStartedAt=-Infinity;this.lastUiNow=-Infinity;this.lastPower=100;this.drag=null;
  this.view=new FullPortConsoleView(scene,this);this.view.originalWidth=this.view.layout.width;this.view.originalHeight=this.view.layout.height;
  this.mainView=clampConsoleView(CONSOLE_REGIONS[0],this.view.layout.main);
  this.onA=event=>{if(this.open&&!event.repeat)this.switchRegion(-1);};
  this.onD=event=>{if(this.open&&!event.repeat)this.switchRegion(1);};
  this.onWheel=(pointer,objects,dx,dy)=>{if(!this.open||!inside(this.view.layout.main,pointer)||!dy)return;this.mainView=zoomConsoleView(this.region,this.view.layout.main,this.mainView,dy,pointer);};
  this.onPointerDown=pointer=>{if(this.open&&pointer.rightButtonDown()&&inside(this.view.layout.main,pointer))this.drag={x:pointer.x,y:pointer.y};};
  this.onPointerMove=pointer=>{if(!this.open||!this.drag)return;if(!pointer.rightButtonDown()){this.drag=null;return;}this.mainView=panConsoleView(this.region,this.view.layout.main,this.mainView,pointer.x-this.drag.x,pointer.y-this.drag.y);this.drag={x:pointer.x,y:pointer.y};};
  this.onPointerUp=()=>{this.drag=null;};
  this.onContextMenu=event=>{if(this.open)event.preventDefault();};
  this.onPostUpdate=()=>this.updateUI(this.uiNow(),0);
  this.onPreRender=()=>{if(this.open&&!this.s.exporting&&!this.s.overviewOpen){this.view.maintainCoveredViews();const changed=this.view.flushTerrain();this.view.refreshThumbnailTerrain(this.region);this.view.refreshFeeds(changed);}};
  this.onResize=()=>{this.view.resize();this.mainView=clampConsoleView(this.region,this.view.layout.main,this.mainView);};
  this.onShutdown=()=>this.destroy();
  scene.input.keyboard.on('keydown-A',this.onA);scene.input.keyboard.on('keydown-D',this.onD);
  scene.input.on('wheel',this.onWheel);scene.input.on('pointerdown',this.onPointerDown);scene.input.on('pointermove',this.onPointerMove);scene.input.on('pointerup',this.onPointerUp);
  scene.game.canvas.addEventListener('contextmenu',this.onContextMenu);
  scene.events.on('postupdate',this.onPostUpdate);scene.events.on('prerender',this.onPreRender);scene.events.once('shutdown',this.onShutdown);scene.scale.on('resize',this.onResize);
  this.syncMarkers();
 }
 get open(){return this._open;}
 get isOpen(){return this._open;}
 get region(){return CONSOLE_REGIONS[this.regionIndex];}
 uiNow(){return Number(this.s.clocks?.uiNow??this.s.time?.now??this.s.sys?.game?.loop?.time??0);}
 worldNow(){return Number(this.s.clocks?.worldNow??this.s.encounter?.clock??0);}
 room(){return this.s.layout?.underEastControlRoom||this.s.art?.d?.underEastControlRoom;}
 nearConsole(){
  const c=this.room()?.console,b=this.s.player?.body;if(!c||!b)return false;
  return Math.abs(b.center.x-c.x)<=CONSOLE_UI.interactionRange&&Math.abs(b.bottom-c.y)<=100&&!this.s.facilities?.playerLift;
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
  this.readProvider();if(this.state.offline)return false;
  this.s.playerController?.directionalDash?.interrupt();this.s.playerController?.blinkAbility?.interrupt();this.clearInput();this.s.player?.body?.setVelocityX(0);
  this._open=true;this.drag=null;
  const boss=this.s.boss?.body?.center||this.s.boss||{x:0,y:0},region=consoleRegionAtPoint(boss.x,boss.y);
  this.regionIndex=CONSOLE_REGIONS.findIndex(r=>r.id===region.id);
  this.mainView=consoleDefaultView(region,this.view.layout.main,boss);
  this.transitionStartedAt=this.uiNow();this.lastUiNow=-Infinity;
  if(this.s.panel?.style){this.oldTourVisibility=this.s.panel.style.visibility;this.s.panel.style.visibility='hidden';}
  this.view.setVisible(true);this.addLog('CONSOLE OPEN');this.emit('console-open',{reason:validReason(reason)});this.syncMarkers();this.updateUI(this.uiNow(),0);return true;
 }
 close(reason='manual'){
  if(!this.open)return false;
  this._open=false;this.drag=null;this.clearInput();this.view.setVisible(false);
  if(this.s.panel?.style&&this.oldTourVisibility!==undefined){this.s.panel.style.visibility=this.oldTourVisibility;this.oldTourVisibility=undefined;}
  this.addLog(`CLOSE ${validReason(reason).toUpperCase()}`);this.emit('console-close',{reason:validReason(reason)});this.syncMarkers();return true;
 }
 readProvider(){
  if(!this.provider)return;
  const next=typeof this.provider==='function'?this.provider():this.provider.snapshot?.();
  if(next)this.setState(next);
 }
 setState(next={}){
  const previous=this.state;this.state={...previous,...next};
  this.state.power=Number.isFinite(Number(next.power??previous.power))?Math.max(0,Math.min(100,Number(next.power??previous.power))):100;
  this.state.worldScale=Number.isFinite(Number(next.worldScale??previous.worldScale))?Number(next.worldScale??previous.worldScale):.2;
  this.state.phase=String(this.state.phase||'PRIMARY');this.state.rage=!!this.state.rage;this.state.previewData=next.previewData===undefined?previous.previewData:!!next.previewData;
  if(this.state.power!==this.lastPower){this.lastPower=this.state.power;this.emit('console-power',{power:this.state.power,currentPower:this.state.power,previewData:this.state.previewData});}
  if(this.open&&this.state.offline)this.close('offline');this.syncMarkers();
 }
 switchRegion(direction){
  if(!this.open)return false;const index=nextConsoleRegion(this.regionIndex,direction);if(index===this.regionIndex)return false;
  const from=this.region.id;this.regionIndex=index;const boss=this.s.boss?.body?.center||this.s.boss;this.mainView=consoleDefaultView(this.region,this.view.layout.main,boss);
  this.transitionStartedAt=this.uiNow();this.lastUiNow=-Infinity;this.drag=null;this.addLog(`REGION ${this.region.name}`);this.emit('console-region',{from,to:this.region.id});this.syncMarkers();return true;
 }
 addLog(label){this.logs.push({label,uiMs:this.uiNow(),worldMs:this.worldNow()});if(this.logs.length>8)this.logs.shift();}
 emit(name,data){this.s.events.emit(name,{consoleId:this.room()?.console?.id||'underEast-console',...data,previewData:this.state.previewData,source:this.state.previewData?'preview':'core',uiMs:this.uiNow(),worldMs:this.worldNow()});}
 syncMarkers(){
  const canvas=this.s.game?.canvas;if(!canvas?.dataset)return;
  canvas.dataset.consoleRoot='stage-a-ui';canvas.dataset.consoleOpen=String(this.open);canvas.dataset.consoleRegion=this.region.id;canvas.dataset.consolePreviewData=String(this.state.previewData);
  if(this.view){canvas.dataset.consoleMain=JSON.stringify(this.view.layout.main);canvas.dataset.consoleRoom=JSON.stringify(this.view.layout.room);}
 }
 updateUI(time,delta){
  if(this.disposed)return;const uiNow=this.uiNow();
  this.view.route();
  if(this.s.exporting||this.s.overviewOpen){for(const c of this.view.cameras)c.setVisible(false);this.view.releaseCoveredCameras(!!this.s.exporting);return;}
  if(this.open)this.view.showCameras();
  if(uiNow===this.lastUiNow&&!this.view.terrainDirty)return;this.lastUiNow=uiNow;this.readProvider();
  if(!this.open)return;
  const boss=this.s.boss?.body?.center||this.s.boss||{x:0,y:0};
  const transitionProgress=Math.max(0,Math.min(1,(uiNow-this.transitionStartedAt)/CONSOLE_UI.switchMs));
  this.view.update(uiNow,{state:this.state,mainView:this.mainView,regionIndex:this.regionIndex,bossRegion:consoleRegionAtPoint(boss.x,boss.y),bossPoint:boss,playerPoint:this.s.player?.body?.center||this.s.player,logs:this.logs,transitionProgress});
 }
 snapshot(){
  if(this.disposed)return {destroyed:true,open:false,isOpen:false,stage:'A_UI_PREVIEW',previewData:this.state.previewData,listenerCount:0,objects:{total:0,previewChunks:0,fanCopies:0,uiTexts:0}};
  const now=this.uiNow(),view=this.view.snapshot();
  return {open:this.open,isOpen:this.open,stage:'A_UI_PREVIEW',previewData:this.state.previewData,previewPower:this.state.power,previewWorldScale:this.state.worldScale,displayedPower:this.state.power,displayedWorldScale:this.state.worldScale,state:{...this.state},uiNow:now,worldNow:this.worldNow(),regionId:this.region.id,regionIndex:this.regionIndex,regions:CONSOLE_REGIONS.map(r=>({id:r.id,name:r.name,bounds:[...r.bounds],frame:[...r.frame],defaultFocus:{...r.defaultFocus},facilityFocus:{...r.facilityFocus},facilityViewBounds:[...r.facilityViewBounds],fitAxis:r.fitAxis})),mainView:{...this.mainView},roomView:{...view.cameras.room.worldView,zoom:view.cameras.room.zoom,centerX:view.cameras.room.worldView.x+view.cameras.room.worldView.width/2,centerY:view.cameras.room.worldView.y+view.cameras.room.worldView.height/2},transitionUiMs:CONSOLE_UI.switchMs,transitionProgress:Math.max(0,Math.min(1,(now-this.transitionStartedAt)/CONSOLE_UI.switchMs)),keys:CONSOLE_KEYS.map(k=>({...k,enabled:false})),logs:this.logs.map(x=>({...x})),listenerCount:this.disposed?0:11,...view};
 }
 destroy(){
  if(this.disposed)return;this.close('manual');this.disposed=true;
  const s=this.s;s.input.keyboard.off('keydown-A',this.onA);s.input.keyboard.off('keydown-D',this.onD);
  s.input.off('wheel',this.onWheel);s.input.off('pointerdown',this.onPointerDown);s.input.off('pointermove',this.onPointerMove);s.input.off('pointerup',this.onPointerUp);s.game.canvas.removeEventListener('contextmenu',this.onContextMenu);
  s.events.off('postupdate',this.onPostUpdate);s.events.off('prerender',this.onPreRender);s.events.off('shutdown',this.onShutdown);s.scale.off('resize',this.onResize);this.view.destroy();
  for(const key of ['consoleRoot','consoleOpen','consoleRegion','consolePreviewData','consoleMain','consoleRoom'])delete s.game.canvas.dataset[key];
 }
}
