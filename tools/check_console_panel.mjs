import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {CONSOLE_REGIONS,CONSOLE_UI,CONSOLE_KEYS,consolePanelLayout,nextConsoleRegion,consoleRegionAtPoint,clampConsoleView,zoomConsoleView,panConsoleView} from '../src/Systems/full-port/FullPortConsoleLayout.js';
import FullPortConsole from '../src/Systems/full-port/FullPortConsole.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let groups=0;
const check=(name,run)=>{try{run();groups++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const near=(actual,expected,tolerance=1e-7)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const expectedIds=['west','underWest','cargo','dock','defense','east','bridge'];
const expectedNames=['WEST TOWER','UNDER WEST','CARGO','CENTRAL DOCK','DEFENSE','EAST TOWER','BRIDGE'];
const clone=value=>JSON.parse(JSON.stringify(value));
function inside(region,view){const [x,y,w,h]=region.bounds;assert(view.x>=x-1e-6);assert(view.y>=y-1e-6);assert(view.x+view.width<=x+w+1e-6);assert(view.y+view.height<=y+h+1e-6);assert(Number.isFinite(view.zoom)&&view.zoom>0);}
check('seven west-to-east region panels, including clamped endpoints',()=>{
 assert.deepEqual(CONSOLE_REGIONS.map(r=>r.id),expectedIds);assert.deepEqual(CONSOLE_REGIONS.map(r=>r.name),expectedNames);
 let index=0;for(let i=1;i<7;i++){index=nextConsoleRegion(index,1);assert.equal(index,i);}assert.equal(nextConsoleRegion(6,1),6,'East end does not wrap');
 for(let i=5;i>=0;i--){index=nextConsoleRegion(index,-1);assert.equal(index,i);}assert.equal(nextConsoleRegion(0,-1),0,'West end does not wrap');assert.equal(nextConsoleRegion(3,0),3);
 assert.equal(CONSOLE_UI.switchMs,150,'Panel transitions use 150 real ms, not world time');
});
check('panel geometry scales with canvas resolution and stays on-canvas',()=>{
 const base=consolePanelLayout(1920,1080);
 for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[1080,1080]]){
  const layout=consolePanelLayout(w,h);assert.equal(layout.width,w);assert.equal(layout.height,h);
  for(const name of ['main','room','left','right','guardian','log','tabs','power','world']){
   const r=layout[name];assert(r.width>0&&r.height>0);assert(r.x>=0&&r.y>=0&&r.x+r.width<=w+1e-8&&r.y+r.height<=h+1e-8,name+' stays visible');
   near(r.x/w,base[name].x/1920);near(r.y/h,base[name].y/1080);near(r.width/w,base[name].width/1920);near(r.height/h,base[name].height/1080);
  }
  assert.equal(layout.keys.length,6);assert(layout.room.y>layout.main.y+layout.main.height,'ROOM remains separate from main feed');
 }
});
check('six Stage A keys expose approved labels and costs, all disabled',()=>{
 assert.deepEqual(CONSOLE_KEYS.map(k=>k.key),[1,2,3,4,5,6]);assert.deepEqual(CONSOLE_KEYS.map(k=>k.name),['TURRET','EMP PULSE','PORT POWER','PORT HEAT','GATE','DECOY']);assert.deepEqual(CONSOLE_KEYS.map(k=>k.cost),[20,70,5,50,30,30]);assert(CONSOLE_KEYS.every(k=>/DISABLED/.test(k.state)));
});
check('Boss-position region selection defaults to the correct seven-panel feed',()=>{
 assert.equal(consoleRegionAtPoint(2500,6272).id,'west');assert.equal(consoleRegionAtPoint(7000,5000).id,'cargo');assert.equal(consoleRegionAtPoint(20000,5000).id,'dock');assert.equal(consoleRegionAtPoint(26000,4000).id,'defense');assert.equal(consoleRegionAtPoint(31000,5500).id,'east');assert.equal(consoleRegionAtPoint(31000,7808).id,'east','Control-room Boss still maps to EAST TOWER, not an eighth panel');assert.equal(consoleRegionAtPoint(6000,7000).id,'underWest');assert.equal(consoleRegionAtPoint(15000,400).id,'bridge');
});
check('view clamp keeps every camera inside its region at extreme pan/zoom inputs',()=>{
 const viewport=consolePanelLayout(1920,1080).main;
 for(const region of CONSOLE_REGIONS){const original=clone(region);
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
});
check('preview lifecycle API exists without world-time, battery or audio mutation code',()=>{
 for(const name of ['handleInteraction','handleEscape','show','close','setState','updateUI','snapshot','destroy'])assert.equal(typeof FullPortConsole.prototype[name],'function',name);
 const files=['FullPortConsole.js','FullPortConsoleView.js'];
 const sources=files.filter(file=>fs.existsSync(path.join(root,'src/Systems/full-port',file))).map(file=>fs.readFileSync(path.join(root,'src/Systems/full-port',file),'utf8'));
 const source=sources.join('\n');assert(/PREVIEW DATA/.test(source),'Preview status is visible to the player');assert(/previewData/.test(source),'Snapshots distinguish display values from real state');
 for(const forbidden of [/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:physics\.world|scene\.time|\.s\.time|scene\.tweens|\.s\.tweens)\.[\w.]*timeScale\s*=/,/\.sound\.(?:rate|detune)\s*=/,/\.(?:setGlobalTimeScale|setRate|setDetune)\(/,/(?:scene|this\.s)\.(?:battery|consoleBattery)\s*=/,/import[^;]*FullPortTime/])assert(!forbidden.test(source),'UI preview cannot own skill-core state: '+forbidden);
 assert(!/\.emit\s*\(\s*['"]console-key-fire['"]/.test(source),'Stage A must not emit a gameplay fire event');
});
check('current Scene integration changes do not introduce time/battery mutations',()=>{
 const files=['src/Controllers/PlayerController.js','src/Scenes/FullPortScene.js','src/Systems/full-port/FullPortEncounter.js','src/Systems/full-port/FullPortFacilities.js'];
 const diff=execFileSync('git',['diff','--no-ext-diff','--unified=0','main','--',...files],{cwd:root,encoding:'utf8'});
 const added=diff.split(/\r?\n/).filter(line=>line.startsWith('+')&&!line.startsWith('+++')).join('\n');
 for(const forbidden of [/timeScale\s*=/,/(?:encounter|\.e)\.clock\s*(?:[+*\/-]?=|\+\+|--)/,/(?:consoleBattery|\.battery)\s*(?:[+*\/-]?=|\+\+|--)/,/new FullPortTime/])assert(!forbidden.test(added),'Integration must leave real clock/battery to skill-core: '+forbidden);
});
console.log(`PASS UI preview structural checks: ${groups} groups.`);
console.log('PENDING real world ×0.20, 200ms recovery, closed-world battery regeneration, open/offline battery freeze, and music/world audio domains. Preview 100/.20 is not evidence of those rules.');
console.log('Real E/D/S/A route, seven-region inputs, live camera rendering, actual hit close, cleanup, video and ten-second FPS are checked by acceptance_console_panel.cjs.');
