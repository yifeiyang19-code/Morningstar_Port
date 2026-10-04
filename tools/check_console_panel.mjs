import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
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
check('six Stage A keys expose approved labels and costs, all disabled',()=>{
 assert.deepEqual(CONSOLE_KEYS.map(k=>k.key),[1,2,3,4,5,6]);assert.deepEqual(CONSOLE_KEYS.map(k=>k.name),['TURRET','EMP PULSE','PORT POWER','PORT HEAT','GATE','DECOY']);assert.deepEqual(CONSOLE_KEYS.map(k=>k.cost),[20,70,5,50,30,30]);assert(CONSOLE_KEYS.every(k=>/DISABLED/.test(k.state)));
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
check('formal Stage A lifecycle delegates rules without world-time, battery or audio mutation code',()=>{
 for(const name of ['handleInteraction','handleEscape','show','close','setUiOpen','setState','updateUI','snapshot','destroy'])assert.equal(typeof FullPortConsole.prototype[name],'function',name);
 for(const name of ['suspendCoveredCameras','resumeCoveredCameras','maintainCoveredViews'])assert.equal(typeof FullPortConsoleView.prototype[name],'function',name);
 for(const worldVisible of [false,true])for(const uiVisible of [false,true]){const make=visible=>({visible,follow:{player:true},zoom:.48,draws:0,setVisible(value){this.visible=value;return this;},preRender(){this.draws++;}}),world=make(worldVisible),ui=make(uiVisible),view=Object.create(FullPortConsoleView.prototype);view.s={cameras:{main:world},uiCamera:ui,game:{loop:{frame:17}}};view.coveredCameras=[];view.coveredViewFrame=-1;view.disposed=false;view.suspendCoveredCameras();view.suspendCoveredCameras();assert.equal(view.coveredCameras.length,2);assert.equal(world.visible,false);assert.equal(ui.visible,false);view.maintainCoveredViews();assert.equal(world.draws,worldVisible?1:0);assert.equal(ui.draws,uiVisible?1:0);assert.equal(view.coveredViewFrame,17);assert.equal(world.zoom,.48);assert.deepEqual(world.follow,{player:true});view.resumeCoveredCameras();view.resumeCoveredCameras();assert.equal(world.visible,worldVisible);assert.equal(ui.visible,uiVisible);assert.equal(view.coveredCameras.length,0);}
 const files=['FullPortConsole.js','FullPortConsoleView.js'];
 const sources=files.filter(file=>fs.existsSync(path.join(root,'src/Systems/full-port',file))).map(file=>fs.readFileSync(path.join(root,'src/Systems/full-port',file),'utf8'));
 const source=sources.join('\n');assert(/A_CORE/.test(source),'UI snapshots identify the formal Stage A adapter');assert(/previewData/.test(source),'Snapshots explicitly identify real core data');assert(!/fakeState\s*[=(]/.test(source),'Formal UI has no fake battery/clock fallback');
 for(const forbidden of [/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:physics\.world|scene\.time|\.s\.time|scene\.tweens|\.s\.tweens)\.[\w.]*timeScale\s*=/,/\.sound\.(?:rate|detune)\s*=/,/\.(?:setGlobalTimeScale|setRate|setDetune|setBulletTime|setWorldScale)\(/,/(?:scene|this\.s)\.(?:battery|consoleBattery)\s*=/,/import[^;]*FullPortTime/])assert(!forbidden.test(source),'UI adapter cannot own skill-core state: '+forbidden);
 assert(!/\.emit\s*\(\s*['"]console-(?:open|close|region|power)['"]/.test(source),'Core owns the unique open/close/region/power events');
 assert(!/\.emit\s*\(\s*['"]console-key-fire['"]/.test(source),'Stage A must not emit a gameplay fire event');
});
check('Scene installs one core clock and one rules provider without direct time/battery mutations',()=>{
 const files=['src/Controllers/PlayerController.js','src/Scenes/FullPortScene.js','src/Systems/full-port/FullPortEncounter.js','src/Systems/full-port/FullPortFacilities.js'];
 const diff=execFileSync('git',['diff','--no-ext-diff','--unified=0','main','--',...files],{cwd:root,encoding:'utf8'});
 const added=diff.split(/\r?\n/).filter(line=>line.startsWith('+')&&!line.startsWith('+++')).join('\n');
 for(const forbidden of [/timeScale\s*=/,/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:consoleBattery|\.battery)\s*(?:[+*\/-]?=|\+\+|--)/])assert(!forbidden.test(added),'Integration must leave real clock/battery to skill-core: '+forbidden);
 const scene=fs.readFileSync(path.join(root,'src/Scenes/FullPortScene.js'),'utf8');assert.equal((scene.match(/new\s+FullPortTime\s*\(/g)||[]).length,1,'Scene installs the shared clock exactly once');assert.equal((scene.match(/new\s+FullPortConsoleRules\s*\(/g)||[]).length,1,'Scene installs console rules exactly once');assert(/new\s+FullPortConsole\s*\(\s*this\s*,\s*\{\s*provider\s*:\s*this\.consoleRules/.test(scene),'Panel reads the authoritative rules provider');assert.equal(TIME_TUNING.bulletScale,.2);assert.equal(TIME_TUNING.recoveryMs,200);
});
console.log(`PASS formal Stage A structural checks: ${groups} groups.`);
console.log('Real ×0.20 clock ratio, 200ms recovery, open/offline battery freeze, closed-world regeneration and unique core events require acceptance_console_panel.cjs.');
console.log('Real E/D/S/A route, seven-region inputs, live feeds, actual hit close, cleanup, capture and ten-second ≥55 FPS remain in the acceptance harness.');
