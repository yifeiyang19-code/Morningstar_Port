import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {CONSOLE_REGIONS,CONSOLE_UI,CONSOLE_KEYS,consolePanelLayout,nextConsoleRegion,consoleRegionAtPoint,clampConsoleView,zoomConsoleView,panConsoleView,consoleFrameFor,consoleDefaultView,consoleWorldToThumbnail,consoleViewToThumbnail,consoleThumbnailRect,consoleThumbnailStripRect,consoleNavigator} from '../src/Systems/full-port/FullPortConsoleLayout.js';
import FullPortConsole from '../src/Systems/full-port/FullPortConsole.js';
import FullPortConsoleView from '../src/Systems/full-port/FullPortConsoleView.js';
import FullPortConsoleRules,{CONSOLE_KEYS as CORE_KEYS,CONSOLE_TUNING} from '../src/Systems/full-port/FullPortConsoleRules.js';
import {TIME_TUNING} from '../src/Systems/full-port/FullPortTime.js';
import {REGIONS,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
import {CONSOLE_FRAMES} from '../src/Systems/full-port/FullPortConsoleFrames.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let groups=0;
const check=(name,run)=>{try{run();groups++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const near=(actual,expected,tolerance=1e-7)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const expectedIds=['west','underWest','cargo','dock','defense','east','bridge'];
const expectedNames=['WEST TOWER','UNDER WEST','CARGO','CENTRAL DOCK','DEFENSE','EAST TOWER','BRIDGE'];
const clone=value=>JSON.parse(JSON.stringify(value));
function inside(region,view){const [x,y,w,h]=consoleFrameFor(region).bounds;assert(view.x>=x-1e-6);assert(view.y>=y-1e-6);assert(view.x+view.width<=x+w+1e-6);assert(view.y+view.height<=y+h+1e-6);assert(Number.isFinite(view.zoom)&&view.zoom>0);}
check('seven west-to-east region panels, including clamped endpoints',()=>{
 assert.deepEqual(CONSOLE_REGIONS.map(r=>r.id),expectedIds);assert.deepEqual(CONSOLE_REGIONS.map(r=>r.name),expectedNames);
 let index=0;for(let i=1;i<7;i++){index=nextConsoleRegion(index,1);assert.equal(index,i);}assert.equal(nextConsoleRegion(6,1),6,'East end does not wrap');
 for(let i=5;i>=0;i--){index=nextConsoleRegion(index,-1);assert.equal(index,i);}assert.equal(nextConsoleRegion(0,-1),0,'West end does not wrap');assert.equal(nextConsoleRegion(3,0),3);
 assert.equal(CONSOLE_UI.switchMs,150,'Panel transitions use 150 real ms, not world time');assert.equal(CONSOLE_UI.feedRefreshMs,50,'Cached main and ROOM refresh on a 50-real-ms schedule');assert.deepEqual(FLOORS,{T:128,'5F':1152,'4F':2176,'3F':3200,'2F':4224,'1F':5248,G:6272,B1:7040,B2:7808},'The new main left-tower floor rules remain locked');
 for(const region of CONSOLE_REGIONS){const original=REGIONS.find(r=>r.id===region.id),frame=CONSOLE_FRAMES[region.id];assert(frame,'Dedicated frame exists for '+region.id);assert.deepEqual(region.bounds,original.bounds,'Panel framing never changes world region ownership');assert.deepEqual(region.entry,original.entry,'Panel framing never changes region entry geometry');assert.deepEqual(region.frame,frame.bounds);assert.deepEqual(consoleFrameFor(region).bounds,frame.bounds);assert.deepEqual(region.defaultFocus,frame.focus);assert.deepEqual(region.facilityFocus,frame.facilityFocus);assert.deepEqual(region.facilityViewBounds,frame.facilityViewBounds);assert(frame.facilityViewBounds.every(Number.isFinite));assert(frame.facilityViewBounds[2]>0&&frame.facilityViewBounds[3]>0);assert.equal(region.fitAxis,frame.fitAxis);assert(frame.bounds.every(Number.isFinite));assert(frame.bounds[2]>0&&frame.bounds[3]>0);}
 assert.equal(CONSOLE_FRAMES.west.fitAxis,'width');assert.equal(CONSOLE_FRAMES.east.fitAxis,'width');assert.equal(CONSOLE_FRAMES.bridge.fitAxis,'height');
});
check('panel geometry scales with canvas resolution and stays on-canvas',()=>{
 const base=consolePanelLayout(1920,1080);
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[1080,1080]]){
  const layout=consolePanelLayout(w,h);assert.equal(layout.width,w);assert.equal(layout.height,h);
  for(const name of ['main','thumbnail','room','left','right','guardian','log','tabs','power','world']){
   const r=layout[name];assert(r.width>0&&r.height>0);assert(r.x>=0&&r.y>=0&&r.x+r.width<=w+1e-8&&r.y+r.height<=h+1e-8,name+' stays visible');
   near(r.x/w,base[name].x/1920);near(r.y/h,base[name].y/1080);near(r.width/w,base[name].width/1920);near(r.height/h,base[name].height/1080);
  }
  assert(layout.thumbnail.y>layout.main.y+layout.main.height,'Full-width mini navigation sits outside and below the main feed');near(layout.thumbnail.x,layout.main.x);near(layout.thumbnail.width,layout.main.width);assert(layout.thumbnail.y+layout.thumbnail.height<layout.room.y,'External mini strip stays above ROOM');assert.equal(layout.keys.length,6);assert(layout.room.y>layout.main.y+layout.main.height,'ROOM remains separate from main feed');
 }
});
check('six UI keys expose labels/costs and unregistered Rules stays pending',()=>{
 assert.deepEqual(CONSOLE_KEYS.map(k=>k.key),[1,2,3,4,5,6]);assert.deepEqual(CONSOLE_KEYS.map(k=>k.name),['TURRET','EMP PULSE','PORT POWER','PORT HEAT','GATE','DECOY']);assert.deepEqual(CONSOLE_KEYS.map(k=>k.cost),[20,70,5,50,30,30]);assert(CONSOLE_KEYS.every(k=>/LINK PENDING/.test(k.state)));
 assert.deepEqual(CORE_KEYS.map(k=>k.key),CONSOLE_KEYS.map(k=>k.key));assert.deepEqual(CORE_KEYS.map(k=>k.name),CONSOLE_KEYS.map(k=>k.name));assert.equal(CONSOLE_TUNING.powerRouteCost,5,'PORT POWER displays per-line cost while core charges the selected routes');assert.equal(CONSOLE_TUNING.capacity,100);assert.equal(CONSOLE_TUNING.regenPerSecond,1);
 const rules=new FullPortConsoleRules({clocks:{worldNow:0,uiNow:0,worldScale:1}}),state=rules.snapshot();assert.equal(state.previewData,false);assert.equal(state.keys.length,6);assert(state.keys.every(k=>!k.enabled&&k.status==='pending'&&k.reason==='busy'),'Unregistered Stage A functions are pending core availability, never fake gameplay');rules.destroy();
});
check('Boss-position region selection defaults to the correct seven-panel feed',()=>{
 assert.equal(consoleRegionAtPoint(2500,6272).id,'west');assert.equal(consoleRegionAtPoint(7000,5000).id,'cargo');assert.equal(consoleRegionAtPoint(20000,5000).id,'dock');assert.equal(consoleRegionAtPoint(26000,4000).id,'defense');assert.equal(consoleRegionAtPoint(31000,5500).id,'east');assert.equal(consoleRegionAtPoint(31000,7808).id,'east','Control-room Boss still maps to EAST TOWER, not an eighth panel');assert.equal(consoleRegionAtPoint(6000,7000).id,'underWest');assert.equal(consoleRegionAtPoint(15000,400).id,'bridge');const east=CONSOLE_REGIONS.find(r=>r.id==='east'),belowFrame=consoleDefaultView(east,consolePanelLayout(1920,1080).main,{x:30480,y:7808});assert.equal(belowFrame.focusSource,'facility','Control-room alias cannot drag the east feed below its dedicated G boundary');assert.deepEqual(belowFrame.defaultFocus,east.facilityFocus);near(belowFrame.zoom,clampConsoleView(east,consolePanelLayout(1920,1080).main,{zoom:Math.max(consolePanelLayout(1920,1080).main.width/east.facilityViewBounds[2],consolePanelLayout(1920,1080).main.height/east.facilityViewBounds[3])}).zoom);
});
check('view clamp keeps every camera inside its dedicated frame at extreme pan/zoom inputs',()=>{
 const viewport=consolePanelLayout(1920,1080).main;
 for(const region of CONSOLE_REGIONS){const original=clone(region);
  const frame=consoleFrameFor(region).bounds,axis=region.fitAxis,expectedMin=axis==='width'?viewport.width/frame[2]:axis==='height'?viewport.height/frame[3]:Math.max(viewport.width/frame[2],viewport.height/frame[3]);const defaultView=clampConsoleView(region,viewport);near(defaultView.minZoom,expectedMin);if(axis==='width')near(defaultView.width,frame[2]);if(axis==='height')near(defaultView.height,frame[3]);
  for(const centerX of [-1e7,0,1e7])for(const centerY of [-1e7,0,1e7])for(const zoom of [-10,0,1e6]){
   const view=clampConsoleView(region,viewport,{centerX,centerY,zoom});inside(region,view);assert(view.zoom>=view.minZoom-1e-7&&view.zoom<=view.maxZoom+1e-7);
  }
  assert.deepEqual(region,original,'Helpers do not change approved regional geometry');
 }
});
check('wheel zoom preserves its world anchor and RMB pan uses remote-view coordinates',()=>{
 const region=CONSOLE_REGIONS[2],viewport=consolePanelLayout(1920,1080).main;
 const original=clampConsoleView(region,viewport),view=clampConsoleView(region,viewport,{...original,zoom:original.minZoom*2});
 const input=clone(view),anchor={x:viewport.x+viewport.width*.6,y:viewport.y+viewport.height*.4};
 const beforeWorld={x:view.x+(anchor.x-viewport.x)/view.zoom,y:view.y+(anchor.y-viewport.y)/view.zoom};
 const zoomed=zoomConsoleView(region,viewport,view,-1,anchor);assert(zoomed.zoom>view.zoom);inside(region,zoomed);
 near(zoomed.x+(anchor.x-viewport.x)/zoomed.zoom,beforeWorld.x);near(zoomed.y+(anchor.y-viewport.y)/zoomed.zoom,beforeWorld.y);
 const panned=panConsoleView(region,viewport,zoomed,50,-25);inside(region,panned);near(panned.centerX,zoomed.centerX-50/zoomed.zoom);near(panned.centerY,zoomed.centerY+25/zoomed.zoom);
 assert.deepEqual(view,input,'Mouse helpers do not mutate the source/main camera view');
 for(let i=0;i<100;i++)inside(region,panConsoleView(region,viewport,panned,1e6,-1e6));
 for(const item of CONSOLE_REGIONS){
  const before=clone(item),frame=consoleFrameFor(item).bounds,strip=consoleThumbnailStripRect(viewport),thumbnail=consoleThumbnailRect(item,viewport);assert(thumbnail.width>0&&thumbnail.height>0);near(thumbnail.width/thumbnail.height,frame[2]/frame[3]);near(strip.x,viewport.x);near(strip.width,viewport.width);assert(strip.y>viewport.y+viewport.height,'Navigation strip is outside and below main feed');assert(thumbnail.x>=strip.x-1e-7&&thumbnail.y>=strip.y-1e-7&&thumbnail.x+thumbnail.width<=strip.x+strip.width+1e-7&&thumbnail.y+thumbnail.height<=strip.y+strip.height+1e-7,'Unstretched full-area terrain is aspect-fit inside the wider navigation strip');
  const center={x:frame[0]+frame[2]/2,y:frame[1]+frame[3]/2},marker=consoleWorldToThumbnail(item,thumbnail,center);near(marker.x,thumbnail.x+thumbnail.width/2);near(marker.y,thumbnail.y+thumbnail.height/2);assert.equal(marker.visible,true);const outside=consoleWorldToThumbnail(item,thumbnail,{x:frame[0]-1,y:frame[1]-1});assert.equal(outside.visible,false);
  const view=clampConsoleView(item,viewport),projection=consoleViewToThumbnail(item,thumbnail,view);near(projection.x,thumbnail.x+(view.x-frame[0])/frame[2]*thumbnail.width);near(projection.y,thumbnail.y+(view.y-frame[1])/frame[3]*thumbnail.height);near(projection.width,view.width/frame[2]*thumbnail.width);near(projection.height,view.height/frame[3]*thumbnail.height);
  const defaultFocus={x:item.defaultFocus.x,y:item.defaultFocus.y},fresh=consoleDefaultView(item,viewport,defaultFocus);inside(item,fresh);assert(/boss|facility/i.test(fresh.focusSource));assert.deepEqual(fresh.defaultFocus,defaultFocus);const facility=consoleDefaultView(item,viewport,{x:-1e6,y:-1e6});inside(item,facility);assert.equal(facility.focusSource,'facility');assert.deepEqual(facility.defaultFocus,item.facilityFocus);assert.deepEqual(facility.facilityViewBounds,item.facilityViewBounds);const subjectZoom=Math.max(viewport.width/item.facilityViewBounds[2],viewport.height/item.facilityViewBounds[3]);near(facility.zoom,clampConsoleView(item,viewport,{zoom:subjectZoom}).zoom);const boss=consoleDefaultView(item,viewport,center);if(consoleRegionAtPoint(center.x,center.y).id===item.id){assert.equal(boss.focusSource,'boss');near(boss.zoom,boss.minZoom);if(item.fitAxis==='width')near(boss.width,frame[2]);if(item.fitAxis==='height')near(boss.height,frame[3]);}
  const changed=panConsoleView(item,viewport,zoomConsoleView(item,viewport,fresh,-1),1e6,1e6);const reset=consoleDefaultView(item,viewport,defaultFocus);assert.deepEqual(reset,fresh,'Fresh default ignores earlier zoom/pan state');const nav=consoleNavigator(item,strip,facility,center,{x:frame[0]-1,y:frame[1]-1}),axis=['underWest','bridge'].includes(item.id)?'x':'y',lo=axis==='x'?frame[0]:frame[1],length=axis==='x'?frame[2]:frame[3];assert.equal(nav.axis,axis);assert.deepEqual(nav.range,[lo,lo+length]);assert.deepEqual(nav.rect,strip);near(nav.player.x,strip.x+strip.width/2);assert(nav.player.visible&&!nav.boss.visible);near(nav.viewport.x,strip.x+(nav.viewport.start-lo)/length*strip.width);near(nav.viewport.width,(nav.viewport.end-nav.viewport.start)/length*strip.width);assert.deepEqual(nav.endpoints,axis==='x'?['WEST','EAST']:['TOP','BOTTOM']);const limits=[-1,1].map(sign=>consoleNavigator(item,strip,panConsoleView(item,viewport,facility,axis==='x'?sign*1e6:0,axis==='y'?sign*1e6:0),center,center));assert(limits.some(changedNav=>Math.abs(changedNav.viewport.x-nav.viewport.x)>1||Math.abs(changedNav.viewport.width-nav.viewport.width)>1),'Full-width navigation segment changes with the real pan axis');assert.deepEqual(item,before,'Projection/default helpers preserve owner data');
 }
});
check('formal UI lifecycle delegates rules without world-time, battery or audio mutation code',()=>{
 for(const name of ['handleInteraction','handleEscape','show','close','setUiOpen','setState','updateUI','snapshot','destroy'])assert.equal(typeof FullPortConsole.prototype[name],'function',name);
 for(const name of ['suspendCoveredCameras','resumeCoveredCameras','maintainCoveredViews'])assert.equal(typeof FullPortConsoleView.prototype[name],'function',name);
 for(const worldVisible of [false,true])for(const uiVisible of [false,true]){const make=visible=>({visible,follow:{player:true},zoom:.48,draws:0,setVisible(value){this.visible=value;return this;},preRender(){this.draws++;}}),world=make(worldVisible),ui=make(uiVisible),view=Object.create(FullPortConsoleView.prototype);view.s={cameras:{main:world},uiCamera:ui,game:{loop:{frame:17}}};view.coveredCameras=[];view.coveredViewFrame=-1;view.disposed=false;view.suspendCoveredCameras();view.suspendCoveredCameras();assert.equal(view.coveredCameras.length,2);assert.equal(world.visible,false);assert.equal(ui.visible,false);view.maintainCoveredViews();assert.equal(world.draws,worldVisible?1:0);assert.equal(ui.draws,uiVisible?1:0);assert.equal(view.coveredViewFrame,17);assert.equal(world.zoom,.48);assert.deepEqual(world.follow,{player:true});view.resumeCoveredCameras();view.resumeCoveredCameras();assert.equal(world.visible,worldVisible);assert.equal(ui.visible,uiVisible);assert.equal(view.coveredCameras.length,0);}
 const files=['FullPortConsole.js','FullPortConsoleView.js'];
 const sources=files.filter(file=>fs.existsSync(path.join(root,'src/Systems/full-port',file))).map(file=>fs.readFileSync(path.join(root,'src/Systems/full-port',file),'utf8'));
 const source=sources.join('\n');assert(/B_TAP_CORE/.test(source),'UI snapshots identify the formal B short-tap adapter');assert(/previewData/.test(source),'Snapshots explicitly identify real core data');assert(!/fakeState\s*[=(]/.test(source),'Formal UI has no fake battery/clock fallback');
 for(const forbidden of [/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:physics\.world|scene\.time|\.s\.time|scene\.tweens|\.s\.tweens)\.[\w.]*timeScale\s*=/,/\.sound\.(?:rate|detune)\s*=/,/\.(?:setGlobalTimeScale|setRate|setDetune|setBulletTime|setWorldScale)\(/,/(?:scene|this\.s)\.(?:battery|consoleBattery)\s*=/,/import[^;]*FullPortTime/])assert(!forbidden.test(source),'UI adapter cannot own skill-core state: '+forbidden);
 assert(!/\.emit\s*\(\s*['"]console-(?:open|close|region|power)['"]/.test(source),'Core owns the unique open/close/region/power events');
 assert(!/\.emit\s*\(\s*['"]console-key-fire['"]/.test(source),'UI never emits core gameplay fire events');
});
check('Scene installs one core clock and one rules provider without direct time/battery mutations',()=>{
 const files=['src/Controllers/PlayerController.js','src/Scenes/FullPortScene.js','src/Systems/full-port/FullPortEncounter.js','src/Systems/full-port/FullPortFacilities.js'];
 const diff=execFileSync('git',['diff','--no-ext-diff','--unified=0','main','--',...files],{cwd:root,encoding:'utf8'});
 const added=diff.split(/\r?\n/).filter(line=>line.startsWith('+')&&!line.startsWith('+++')).join('\n');
 for(const forbidden of [/timeScale\s*=/,/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:consoleBattery|\.battery)\s*(?:[+*\/-]?=|\+\+|--)/])assert(!forbidden.test(added),'Integration must leave real clock/battery to skill-core: '+forbidden);
 const scene=fs.readFileSync(path.join(root,'src/Scenes/FullPortScene.js'),'utf8');assert.equal((scene.match(/new\s+FullPortTime\s*\(/g)||[]).length,1,'Scene installs the shared clock exactly once');assert.equal((scene.match(/new\s+FullPortConsoleRules\s*\(/g)||[]).length,1,'Scene installs console rules exactly once');assert(/new\s+FullPortConsole\s*\(\s*this\s*,\s*\{\s*provider\s*:\s*this\.consoleRules/.test(scene),'Panel reads the authoritative rules provider');assert.equal(TIME_TUNING.bulletScale,.2);assert.equal(TIME_TUNING.recoveryMs,200);
});
check('numeric input uses Phaser 3.80.1 named key events and pairs disposal',()=>{
 const source=fs.readFileSync(path.join(root,'src/Systems/full-port/FullPortConsole.js'),'utf8');assert(/ONE/.test(source)&&/TWO/.test(source)&&/THREE/.test(source)&&/FOUR/.test(source)&&/FIVE/.test(source)&&/SIX/.test(source),'Phaser number KeyMap uses ONE through SIX');assert(!/`keydown-\$\{key\}`/.test(source),'Numeric key value is not a Phaser event name');assert(/dragCssPx:20/.test(fs.readFileSync(path.join(root,'src/Systems/full-port/FullPortConsoleLayout.js'),'utf8')));const b=fs.readFileSync(path.join(root,'tools/acceptance_console_panel_b.cjs'),'utf8');new vm.Script(b,{filename:'console-panel-b.cjs'});assert(!/page\.goto/.test(b),'B R retains the original recording canvas');assert(!/keyboard\.on|addEventListener/.test(b),'Acceptance adds no input listeners');
});
check('native terrain sampling clips world bounds onto the actual shared raster',()=>{
 const source=fs.readFileSync(path.join(root,'tools/acceptance_console_panel.cjs'),'utf8'),start=source.indexOf('function nativeTerrainSampleRect('),end=source.indexOf('function pngSamples(',start);assert(start>=0&&end>start);
 const sample=vm.runInNewContext('('+source.slice(start,end).trim()+')'),scale=635/2048,world={x:2048,y:4096,w:2048,h:2048,pixelScale:scale},canvas={width:635,height:635};
 const injected=source.match(/source\.replace\(marker,`([\s\S]*?)`\);report\.testResponseHashes/);assert(injected,'Actual test-only browser response exists');new vm.Script(injected[1].replace('${nativeTerrainSampleRect.toString()}',source.slice(start,end).trim()),{filename:'console-panel-test-response.js'});
 assert.deepEqual(clone(sample(world,{x:2040,y:4100,w:32,h:48},canvas)),{worldRect:{x:2048,y:4100,w:24,h:48},rasterRect:{x:0,y:1,w:8,h:16},pixelScale:scale,canvasSize:[635,635]});
 assert.deepEqual(clone(sample(world,{x:4095.75,y:6143.75,w:1,h:1},canvas)).rasterRect,{x:634,y:634,w:1,h:1},'Fractional edge changes retain their last actual pixel and never read outside canvas');
 assert.equal(sample(world,{x:4096,y:6144,w:10,h:10},canvas),null);assert.equal(sample(world,{x:0,y:0,w:1,h:1},canvas),null);
 assert.deepEqual(clone(sample({...world,pixelScale:1},{x:2052,y:4100,w:16,h:24},{width:2048,height:2048})).rasterRect,{x:4,y:4,w:16,h:24},'World resolution still maps to its original exact pixel rectangles');
 assert.throws(()=>sample(world,{x:2050,y:4100,w:16,h:24},{width:0,height:635}),/real positive/);
});
check('native chunk lifecycle preserves world geometry, shares a grid and destroys old raster generations',()=>{
 const textures=new Map(),created=[],removed=[],draws=[],view=Object.create(FullPortConsoleView.prototype);
 view.chunkSize=2048;view.texturePrefix='native-check-';view.chunks=new Map();view.objects=new Set();view.previewObjects=new Set();view.feedCache={main:{viewSignature:'main'},room:{viewSignature:'room'}};view.rasterPixelSpan=0;view.rasterScale=0;view.rasterGeneration=0;view.terrainRevision=0;view.renderedTerrainRevision=0;view.terrainDirty=false;view.terrainDrawCount=0;
 view.s={game:{loop:{frame:1}},textures:{createCanvas(key,width,height){assert(!textures.has(key),'Old texture must be removed before a same-key replacement');const canvas={width,height},data=new Uint8ClampedArray(width*height*4),operations=[],context={canvas,imageSmoothingEnabled:true,operations,setTransform(...args){operations.push(['setTransform',...args]);},clearRect(...args){operations.push(['clearRect',...args]);},save(){operations.push(['save']);},scale(...args){operations.push(['scale',...args]);},translate(...args){operations.push(['translate',...args]);},restore(){operations.push(['restore']);}};const texture={key,context,imageData:{data},data,buffer:data.buffer,pixels:new Uint32Array(data.buffer),source:[{width,height}],filter:null,setFilter(value){this.filter=value;return this;},refresh(){this.refreshed=(this.refreshed||0)+1;}};textures.set(key,texture);created.push(texture);return texture;},remove(key){const texture=textures.get(key);assert(texture);texture.destroyed=true;removed.push(texture);textures.delete(key);}},add:{image(x,y,key){const texture=textures.get(key),sprite={x,y,active:true,scene:view.s,texture,scaleX:1,scaleY:1,setOrigin(){return this;},setDisplaySize(w,h){this.displayWidth=w;this.displayHeight=h;this.scaleX=w/texture.context.canvas.width;this.scaleY=h/texture.context.canvas.height;return this;},setDepth(depth){this.depth=depth;return this;},getBounds(){return {x:this.x,y:this.y,width:this.displayWidth,height:this.displayHeight};},destroy(){this.active=false;this.scene=null;}};return sprite;}}};
 view.renderTerrain=(context,world,layer)=>draws.push({world,layer,operations:[...context.operations],smoothing:context.imageSmoothingEnabled});
 const views=[{x:0,y:0,width:2048,height:2048,pixelScale:.2},{x:2048,y:0,width:2048,height:2048,pixelScale:.31}];view.ensureChunks(views);const first=[...view.chunks.values()],snapshot=view.terrainCacheSnapshot();assert.equal(first.length,4);assert.equal(snapshot.pixelSpan,635);assert.equal(snapshot.generation,1);
 for(const q of first){assert.equal(q.pixelScale,635/2048);assert.equal(q.rasterWidth,635);assert.equal(q.rasterHeight,635);assert.equal(q.texture.filter,1);assert.equal(q.texture.context.imageSmoothingEnabled,false);assert.deepEqual(q.sprite.getBounds(),{x:q.x,y:q.y,width:2048,height:2048});assert.equal(q.rasterX,q.x*q.pixelScale);assert(Number.isInteger(q.rasterX)&&Number.isInteger(q.rasterY));}
 assert.equal(snapshot.rasterCanvasBytes,first.reduce((n,q)=>n+q.texture.context.canvas.width*q.texture.context.canvas.height*4,0));assert.equal(snapshot.readbackBytes,snapshot.rasterCanvasBytes,'ImageData/data/buffer/pixels aliases count one real allocation');assert.equal(snapshot.worldCanvasBytes,first.reduce((n,q)=>n+q.w*q.h*4,0));assert(snapshot.rasterCanvasBytes<snapshot.worldCanvasBytes);near(snapshot.rasterCanvasBytes/snapshot.worldCanvasBytes,(635/2048)**2);
 assert(draws.every(q=>q.smoothing===false&&q.operations.some(o=>o[0]==='scale'&&o[1]===635/2048&&o[2]===635/2048)));assert(draws.every(q=>q.operations.some(o=>o[0]==='translate'&&o[1]===-q.world.x&&o[2]===-q.world.y)));
 const drawCount=view.terrainDrawCount;view.ensureChunks(views);assert.equal(view.terrainDrawCount,drawCount,'Stable feeds reuse their existing native terrain');assert(first.every(q=>view.chunks.get(q.key)===q));assert.equal(view.rasterGeneration,1);
 view.s.game.loop.frame++;view.ensureChunks(views.map(q=>({...q,pixelScale:.36})));assert.equal(view.rasterGeneration,2);assert.equal(view.rasterPixelSpan,738);assert(first.every(q=>!q.sprite.active&&!q.sprite.scene&&q.texture.destroyed&&view.chunks.get(q.key)!==q&&textures.get(q.key)!==q.texture));assert.equal(removed.length,first.length);assert.equal(view.feedCache.main.viewSignature,null);assert.equal(view.feedCache.room.viewSignature,null);
 view.ensureChunks([{x:2047.999,y:0,width:.002,height:1,pixelScale:.18}]);assert.equal(view.chunks.size,4,'Even a .001-world-unit overlap keeps both adjacent layers');assert([...view.chunks.values()].some(q=>q.x===0)&&[...view.chunks.values()].some(q=>q.x===2048));
 view.ensureChunks([{x:0,y:0,width:1,height:1,pixelScale:1.2}]);assert.equal(view.rasterPixelSpan,2048);assert.equal(view.rasterScale,1,'Zoom above one retains native world resolution without growing buffers');const full=view.terrainCacheSnapshot();assert.equal(full.rasterCanvasBytes,full.worldCanvasBytes);
 view.clearChunks();assert.equal(view.chunks.size,0);assert.equal(view.objects.size,0);assert.equal(view.previewObjects.size,0);assert.equal(textures.size,0);assert(created.every(t=>t.destroyed));const empty=view.terrainCacheSnapshot();assert.equal(empty.rasterCanvasBytes,0);assert.equal(empty.readbackBytes,0);assert.equal(empty.worldCanvasBytes,0);assert.equal(empty.worldFootprint.bounds,null);
});
check('prerender consumes late art signatures once while preserving closed and capture draw guards',()=>{
 const scene={game:{loop:{frame:40}},art:{d:{art:[]},invalidate(){return 'art';}},arena:{sync(){return 'arena';}},exporting:false,overviewOpen:false};
 const panel={open:false,s:scene,region:{id:'dock'}},view=Object.create(FullPortConsoleView.prototype);panel.view=view;
 Object.assign(view,{s:scene,panel,disposed:false,terrainRevision:0,renderedTerrainRevision:0,terrainDirty:false,terrainSignaturePending:false,terrainObservers:[],chunks:new Map([['back',{layer:'back',terrainRevision:0}],['front',{layer:'front',terrainRevision:0}]])});
 const originals={invalidate:scene.art.invalidate,sync:scene.arena.sync},draws=[],feeds=[],thumbnails=[];let signatureReads=0,maintained=0;
 const signature=FullPortConsoleView.prototype.staticTerrainSignature;
 view.staticTerrainSignature=function(){signatureReads++;return signature.call(this);};
 view.drawChunk=function(chunk,phase){assert.equal(phase,'prerender');draws.push({layer:chunk.layer,frame:scene.game.loop.frame,art:clone(scene.art.d.art)});chunk.terrainRevision=this.terrainRevision;};
 view.maintainCoveredViews=()=>maintained++;view.refreshThumbnailTerrain=r=>thumbnails.push(r);view.refreshFeeds=changed=>feeds.push(changed);
 // Execute the production callback itself, including its outer visibility guard.
 const source=fs.readFileSync(path.join(root,'src/Systems/full-port/FullPortConsole.js'),'utf8'),callback=source.match(/this\.onPreRender=(\(\)=>\{[^\r\n]+\});/);assert(callback);
 const prerender=vm.runInNewContext('(function(){return '+callback[1]+';})').call(panel);
 view.observeTerrain();assert.equal(view.terrainObservers.length,2);assert.equal(signatureReads,1);
 scene.art.d.art.push({id:'surface',layer:11});assert.equal(scene.arena.sync(),'arena');assert.equal(view.terrainRevision,1);assert(view.terrainSignaturePending);
 scene.art.d.art.push({id:'late-support',layer:7});assert.notEqual(view.terrainSignature,JSON.stringify(scene.art.d.art));
 prerender();assert.equal(view.terrainSignature,JSON.stringify(scene.art.d.art),'Closed-panel prerender captures art appended after the actual arena sync');assert.equal(signatureReads,3);assert(!view.terrainSignaturePending);assert(view.terrainDirty);assert.equal(view.renderedTerrainRevision,0);assert.equal(draws.length,0);assert.equal(maintained,0);assert.equal(feeds.length,0);assert.equal(thumbnails.length,0);
 scene.game.loop.frame++;prerender();assert.equal(signatureReads,3,'Next closed frame performs no repeated JSON sampling');
 scene.arena.sync();assert.equal(view.terrainRevision,1,'No changed static art means no extra terrain revision');assert(!view.terrainSignaturePending);prerender();assert.equal(signatureReads,4);
 panel.open=true;prerender();assert.equal(draws.length,2);assert(draws.every(d=>d.frame===41&&d.art.some(a=>a.id==='late-support')),'Open dirty chunks redraw from the final source in this same actual prerender');assert(!view.terrainDirty);assert.equal(view.renderedTerrainRevision,1);assert.deepEqual(feeds,[true]);assert.equal(thumbnails.length,1);assert.equal(maintained,1);
 scene.art.d.art.push({id:'another-surface',layer:11});scene.arena.sync();scene.art.d.art.push({id:'later-support',layer:7});scene.exporting=true;scene.game.loop.frame++;prerender();assert.equal(view.terrainSignature,JSON.stringify(scene.art.d.art));assert.equal(signatureReads,6);assert.equal(draws.length,2,'Export still protects all texture and camera work');assert.equal(maintained,1);assert(view.terrainDirty);
 scene.exporting=false;scene.overviewOpen=true;prerender();assert.equal(signatureReads,6);assert.equal(draws.length,2,'Overview retains the original drawing protection');assert.equal(maintained,1);
 scene.overviewOpen=false;prerender();assert.equal(draws.length,4);assert(draws.slice(2).every(d=>d.frame===42));assert.equal(view.renderedTerrainRevision,2);assert(!view.terrainDirty);assert.deepEqual(feeds,[true,true]);
 scene.art.d.art.push({id:'event-only-without-observed-mutation',layer:7});prerender();assert.equal(signatureReads,6);assert.notEqual(view.terrainSignature,JSON.stringify(scene.art.d.art),'This contract still requires an observed sync/invalidate; event-only changes are not silently claimed as supported');
 assert.equal(scene.art.invalidate(),'art');assert(view.terrainSignaturePending);view.stopObservingTerrain();assert.equal(scene.art.invalidate,originals.invalidate);assert.equal(scene.arena.sync,originals.sync);assert.equal(view.terrainObservers.length,0);assert.equal(view.terrainSignature,null);assert(!view.terrainSignaturePending);
 view.disposed=true;const reads=signatureReads;assert.equal(view.refreshPendingTerrainSignature(),false);assert.equal(signatureReads,reads,'Destroyed observers do not sample or render again');
});
check('scene Escape keeps production export exclusive and uses the core open state',()=>{
 const source=fs.readFileSync(path.join(root,'src/Scenes/FullPortScene.js'),'utf8'),callback=source.match(/this\.onEscapeKey=(\(\)=>\{[^\r\n]+\});/);assert(callback);
 const calls=[],scene={exporting:true,consoleRules:{isOpen:true,close(reason){calls.push(['close',reason]);}},overviewOpen:false,toggleOverview(){calls.push(['overview']);},scene:{start(name){calls.push(['scene',name]);}}};
 const escape=vm.runInNewContext('(function(){return '+callback[1]+';})').call(scene);
 escape();assert.equal(calls.length,0,'Exporting must prevent core close and camera restoration');
 scene.exporting=false;escape();assert.equal(JSON.stringify(calls),JSON.stringify([['close','manual']]));calls.length=0;
 scene.consoleRules.isOpen=false;scene.overviewOpen=true;escape();assert.equal(JSON.stringify(calls),JSON.stringify([['overview']]));calls.length=0;
 scene.overviewOpen=false;escape();assert.equal(JSON.stringify(calls),JSON.stringify([['scene','MenuScene']]));
});
console.log(`PASS formal console structural checks: ${groups} groups.`);
console.log('Real ×0.20 clock ratio, 200ms recovery, open/offline battery freeze, closed-world regeneration and unique core events require acceptance_console_panel.cjs.');
console.log('Real E/D/S/A route, seven-region inputs, live feeds, actual hit close, cleanup, capture and ten-second ≥55 FPS remain in the acceptance harness.');
