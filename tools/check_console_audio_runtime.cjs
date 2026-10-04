const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process'),{createRequire}=require('node:module');
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const prefix=process.env.AUDIO_CONSOLE_PREFIX||'console-1004-';
assert.match(prefix,/^[a-zA-Z0-9-]+$/);
const out=path.resolve(__dirname,'../artifacts/audio'),file=name=>path.join(out,prefix+name),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const name of ['runtime-check.json','audio-core-live.webm','audio-core-live.json'])assert(!fs.existsSync(file(name)),'Never overwrite existing console evidence');
const production=['src/Scenes/FullPortScene.js','src/Systems/audio/UnifiedAudioSystem.js','src/Systems/audio/ConsoleAudioAdapter.js','src/Systems/audio/PortAudioDirector.js','src/Systems/audio/AdaptiveBgmEngine.js','src/Systems/full-port/FullPortTime.js','src/Systems/full-port/FullPortConsole.js','src/Systems/full-port/FullPortConsoleRules.js','src/Systems/full-port/FullPortConsoleSkyEffects.js'];
const report={status:'FAIL',startedUtc:new Date().toISOString(),scope:'Formal FullPortScene native Console/audio; initial area=underEast at existing entry is a starting fixture, not travel. Only actual A/D, E, numeric keys, main-feed mouse, M, Escape and R. No forced skill, scene event, clock, battery, HP, targeting API or mock registration.',head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),toolSha256:hash(fs.readFileSync(__filename)),sourceHashes:Object.fromEntries(production.map(p=>[p,hash(fs.readFileSync(path.resolve(__dirname,'..',p)))])),steps:[],errors:[]};
const write=()=>fs.writeFileSync(file('runtime-check.json'),JSON.stringify(report,null,2)+'\n');
(async()=>{
const browser=await chromium.launch({headless:true,channel:'msedge'});let page;
try{
 page=await browser.newPage({viewport:{width:1920,height:1080}}),downloads=[],names=new Set();
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('download',d=>{names.add(d.suggestedFilename());const job=d.saveAs(file(d.suggestedFilename()));job.catch(()=>{});downloads.push(job);});
 await page.route('**/src/main.js*',async route=>{const response=await route.fetch(),source=await response.text(),marker='new Phaser.Game(config);';assert.equal(source.split(marker).length,2);await route.fulfill({response,body:source.replace(marker,'window.__consoleAudioGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8010/?scene=rework&area=underEast&combatLog=1&audioReview=1',{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.__consoleAudioGame?.scene.getScene('FullPortScene')?.ready,null,{timeout:90000});
 const served=await page.evaluate(async paths=>{const out={};for(const file of paths){const b=await(await fetch('/'+file,{cache:'no-store'})).arrayBuffer();out[file]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(n=>n.toString(16).padStart(2,'0')).join('');}return out;},production);
 assert.deepEqual(served,report.sourceHashes,'8010 must serve these exact owner production bytes');
 await page.evaluate(()=>{
  const s=window.__consoleAudioGame.scene.getScene('FullPortScene');
  window.__consoleAudioEvents=[];window.__consoleAudioInputs=[];
  const events=['console-open','console-close','console-region','console-key-begin','console-key-fire','console-key-reject','console-key-cancel','console-orbital-lock','console-orbital-strike','console-orbital-hit','console-orbital-end'];
  for(const type of events)s.events.on(type,p=>{
   window.__consoleAudioEvents.push({type,...JSON.parse(JSON.stringify(p)),audio:JSON.parse(JSON.stringify(s.audioSystem.state)),bgm:JSON.parse(JSON.stringify(s.bgm.snapshot()))});
  });
  for(const type of ['keydown','keyup','mousedown','mouseup'])document.addEventListener(type,e=>window.__consoleAudioInputs.push({type,key:e.key,button:e.button,at:performance.now()}),{passive:true});
 });
 const read=()=>page.evaluate(()=>{const s=window.__consoleAudioGame.scene.getScene('FullPortScene');return {ready:s.ready,player:{x:s.player.body.center.x,feet:s.player.body.bottom,hp:s.encounter.hp},inspection:s.inspection,overview:s.overviewOpen,clocks:s.clocks.snapshot(),console:s.consoleRules.snapshot(),audio:s.audioSystem.state,bgm:s.bgm.snapshot(),events:window.__consoleAudioEvents,inputs:window.__consoleAudioInputs,panel:{open:s.consolePanel.open,region:s.consolePanel.region.id,main:{...s.consolePanel.view.layout.main},rect:(()=>{const r=s.game.canvas.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()},owned:{count:s.consoleAudio.owned.size,loops:s.consoleAudio.orbitalLoops.size}};});
 const wait=(fn,arg,timeout=10000)=>page.waitForFunction(fn,arg,{timeout});
 // Match the existing native Console harness: sample held input for two real game frames.
 const frames=async()=>{const f=await page.evaluate(()=>window.__consoleAudioGame.loop.frame);await wait(f=>window.__consoleAudioGame.loop.frame>=f,f+2);};
 const tap=async key=>{await page.keyboard.down(key);await frames();await page.keyboard.up(key);await frames();};
 const event=(state,type)=>state.events.filter(e=>e.type===type).at(-1);
 const uiCue=(e,type)=>{
  assert(e&&e.source==='core'&&e.previewData===false&&e.consoleId==='underEast-console','Actual authoritative Console event');
  const key=type==='console-key-reject'?'cc0_ui_error':'cc0_ui_confirm';
  const voices=e.audio.voices.filter(v=>v.category==='console:'+e.consoleId+':'+type);
  assert.equal(voices.length,1,'One actual owned voice for '+type);assert.equal(voices[0].key,key);assert.equal(voices[0].bus,'ui');assert.equal(voices[0].clockDomain,'ui');assert.equal(voices[0].rate,1);assert.equal(voices[0].paused,false);return voices[0];
 };
 const step=async(name,action)=>{console.log('RUN '+name);await action();assert.deepEqual(report.errors,[]);const state=await read();report.steps.push({name,status:'PASS',state});write();console.log('PASS '+name);};
 await page.locator('canvas').click({position:{x:1000,y:540}});
 await step('actual-short-A-D-within-console-range',async()=>{
  const before=await read();assert(before.inspection);assert(Math.abs(before.player.x-30480)<2);
  await page.keyboard.down('a');await page.waitForTimeout(100);await page.keyboard.up('a');const left=await read();assert(left.player.x<before.player.x-5);
  await page.keyboard.down('d');await page.waitForTimeout(100);await page.keyboard.up('d');const right=await read();assert(right.player.x>left.player.x+5);assert(Math.abs(right.player.feet-7808)<5);
 });
 await page.locator('[data-record]').click();
 await page.locator('canvas').click({position:{x:1000,y:540}});
 await step('native-E-inspection-reject-and-UI-rate-in-real-bullet-time',async()=>{
  await tap('e');await wait(()=>window.__consoleAudioGame.scene.getScene('FullPortScene').consoleRules.isOpen);
  let state=await read();assert.equal(state.clocks.worldScale,.2);uiCue(event(state,'console-open'),'console-open');
  await tap('1');state=await read();const reject=event(state,'console-key-reject');assert.equal(reject.reason,'busy');uiCue(reject,'console-key-reject');assert.equal(state.console.power,100);
  await tap('e');await wait(()=>!window.__consoleAudioGame.scene.getScene('FullPortScene').consoleRules.isOpen);uiCue(event(await read(),'console-close'),'console-close');
 });
 await page.locator('[data-combat]').click();await page.locator('canvas').click({position:{x:1000,y:540}});
 await wait(()=>window.__consoleAudioGame.scene.getScene('FullPortScene').audioSystem.state.voices.some(v=>v.bus==='music'));
 await step('native-E-actual-world-slow-and-region-confirm-with-original-speed-music',async()=>{
  await tap('e');await wait(()=>window.__consoleAudioGame.scene.getScene('FullPortScene').consoleRules.isOpen);
  let state=await read();assert.equal(state.console.previewData,false);assert.equal(state.clocks.worldScale,.2);uiCue(event(state,'console-open'),'console-open');
  assert(state.audio.voices.some(v=>v.bus==='music'));for(const v of state.audio.voices.filter(v=>v.bus==='music')){assert.equal(v.clockDomain,'ui');assert.equal(v.rate,1);}
  const world=state.audio.voices.filter(v=>v.bus==='ambience');assert(world.length>0);for(const v of world){assert.equal(v.clockDomain,'world');assert(v.rate>0&&v.rate<=.2+1e-6);}
  const expected=state.panel.region==='bridge'?'a':'d';await tap(expected);uiCue(event(await read(),'console-region'),'console-region');
  await tap('m');state=await read();assert(state.console.isOpen&&!state.overview&&!state.audio.paused,'M follows native panel ownership');
 });
 await step('main-feed-mouse-actual-orbital-warning-duck-and-natural-strike',async()=>{
  const state=await read(),r=state.panel.rect,m=state.panel.main;
  const x=r.x+(m.x+m.width*.5)/1920*r.width,y=r.y+(m.y+m.height*.5)/1080*r.height;
  await page.mouse.click(x,y);
  await wait(()=>window.__consoleAudioEvents.some(e=>e.type==='console-orbital-lock'));
  const lock=event(await read(),'console-orbital-lock');assert(lock.source==='core'&&!lock.previewData);
  const voice=lock.audio.voices.find(v=>v.category==='console:'+lock.consoleId+':console-orbital-lock:'+lock.commandId);
  assert(voice&&voice.bus==='warning'&&voice.clockDomain==='world'&&voice.loop);assert(voice.rate>0&&voice.rate<=.2+1e-6);assert(Math.abs(20*Math.log10(lock.audio.duckGain)+6)<.0001);
  const fire=event(await read(),'console-key-fire');assert.equal(fire.key,'orbital');assert.equal(fire.cost,40);uiCue(fire,'console-key-fire');
  await page.screenshot({path:file('orbital-warning.png')});
  await wait(()=>window.__consoleAudioEvents.some(e=>e.type==='console-orbital-strike'),null,15000);
  const after=await read(),strike=event(after,'console-orbital-strike');assert.equal(strike.commandId,lock.commandId);assert(strike.worldMs-lock.worldMs>=1500&&strike.worldMs-lock.worldMs<1560);
  const strikeVoice=strike.audio.voices.find(v=>v.category==='console:'+strike.consoleId+':console-orbital-strike');assert(strikeVoice&&strikeVoice.key==='cc0_energy_launch'&&strikeVoice.clockDomain==='world');
  assert(!after.audio.voices.some(v=>v.category==='console:'+lock.consoleId+':console-orbital-lock:'+lock.commandId),'Actual strike/end owns loop cleanup');
  report.orbital={lockWorldMs:lock.worldMs,strikeWorldMs:strike.worldMs,worldElapsedMs:strike.worldMs-lock.worldMs,uiElapsedMs:strike.uiMs-lock.uiMs,hitBoss:strike.hitBoss};
 });
 await step('actual-power-reject-without-specialist-EMP-body',async()=>{
  await tap('2');const state=await read(),reject=event(state,'console-key-reject');assert.equal(reject.key,2);assert.equal(reject.reason,'power');uiCue(reject,'console-key-reject');
 });
 await step('Escape-closes-native-panel-and-recovers-world-rate',async()=>{
  await tap('Escape');await wait(()=>!window.__consoleAudioGame.scene.getScene('FullPortScene').consoleRules.isOpen);
  uiCue(event(await read(),'console-close'),'console-close');await wait(()=>window.__consoleAudioGame.scene.getScene('FullPortScene').clocks.worldScale===1);
  assert.equal((await read()).audio.paused,false);
 });
 await page.locator('[data-record]').click();await wait(()=>document.querySelectorAll('a[download]').length>=2);
 const deadline=Date.now()+20000;while(names.size<2){assert(Date.now()<deadline);await page.waitForTimeout(100);}await Promise.all(downloads);assert.deepEqual([...names].sort(),['audio-core-live.json','audio-core-live.webm']);
 await step('R-real-open-console-owned-shutdown-and-fresh-restart',async()=>{
  await tap('e');await wait(()=>window.__consoleAudioGame.scene.getScene('FullPortScene').consoleRules.isOpen);
  await page.evaluate(()=>{const s=window.__consoleAudioGame.scene.getScene('FullPortScene');window.__oldConsoleAudio=s.consoleAudio;window.__oldConsoleMixer=s.audioSystem;});
  await tap('r');await wait(()=>{const s=window.__consoleAudioGame.scene.getScene('FullPortScene');return s.ready&&s.audioSystem!==window.__oldConsoleMixer;},null,20000);
  const cleanup=await page.evaluate(()=>({adapterDestroyed:window.__oldConsoleAudio.destroyed,owned:window.__oldConsoleAudio.owned.size,loops:window.__oldConsoleAudio.orbitalLoops.size,listeners:window.__oldConsoleAudio.listeners.size,mixerDestroyed:window.__oldConsoleMixer.destroyed,voices:window.__oldConsoleMixer.state.voices.length}));
  assert.deepEqual(cleanup,{adapterDestroyed:true,owned:0,loops:0,listeners:0,mixerDestroyed:true,voices:0});report.cleanup=cleanup;
  const state=await read();assert(state.inspection&&!state.console.isOpen);assert.equal(state.audio.duckGain,1);assert(state.audio.voices.every(v=>v.bus==='ambience'));
 });
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.head);for(const [p,h]of Object.entries(report.sourceHashes))assert.equal(hash(fs.readFileSync(path.resolve(__dirname,'..',p))),h);
 report.status='PASS';report.endedUtc=new Date().toISOString();write();console.log('PASS native Console audio: '+report.steps.length+' steps; world x0.20, UI/music original rate, native orbital/duck/cleanup, real M/E/Escape/R');
} catch(e){report.failure=String(e.stack||e);if(page)report.failureState=await page.evaluate(()=>{const s=window.__consoleAudioGame?.scene.getScene('FullPortScene');return {focus:document.activeElement?.tagName,inputs:window.__consoleAudioInputs,events:window.__consoleAudioEvents,nearConsole:s?.consoleRules?.nearConsole(),console:s?.consoleRules?.snapshot(),audio:s?.audioSystem?.state,clocks:s?.clocks?.snapshot(),keyE:s?.encounter?.keyE?{isDown:s.encounter.keyE.isDown,isUp:s.encounter.keyE.isUp,justDown:s.encounter.keyE._justDown}:null};}).catch(error=>({readError:String(error)}));report.endedUtc=new Date().toISOString();write();throw e;} finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
