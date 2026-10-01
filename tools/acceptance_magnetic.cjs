const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '..');
// Prefer project dependency; Codex's bundled Playwright is a supported fallback.
function playwright() {
  try { return require('playwright'); } catch (error) {
    const bundled = path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
    if (fs.existsSync(bundled)) return createRequire(bundled)('playwright');
    throw new Error('Playwright missing: install devDependencies with npm install.', {cause:error});
  }
}
const out = path.join(root, 'artifacts/acceptance/boss-magnetic', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Cargo fixtures position player/Boss and isolate a single real cast; cargo geometry, health and time remain untouched. All dodges, Parry, Blink and region exit use actual keys. Placeholder attack animation; VFX package pending.'};
const sources=new Map();
function snapshot(dir) { for(const item of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,item.name);if(item.isDirectory())snapshot(p);else if(/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));} }
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let videoFile,videoStart; let browser, context, page, server, current='setup';
const write = () => fs.writeFileSync(path.join(out,'result.json'), JSON.stringify(report,null,2));
const read = () => page.evaluate(() => window.__acceptance.read());
const wait = (fn,arg,timeout=15000) => page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2) {
  const frame = (await read()).frame;
  await wait(n => window.__acceptance.read().frame >= n, frame+n);
}
async function tap(key) { await page.keyboard.down(key); await frames(3); await page.keyboard.up(key); await frames(2); }
async function step(name, action) {
  if(process.argv.some(a=>a.startsWith('--only='))&&!name.includes(process.argv.find(a=>a.startsWith('--only=')).slice(7)))return;
  current=name; console.log('RUN '+name); const start=Date.now();
  await action();
  assert.deepEqual(report.errors, [], 'Browser errors / failed resources');
  const state=await read();
  await page.screenshot({path:path.join(out, `${String(report.steps.length+1).padStart(2,'0')}-${name}.png`)});
  report.steps.push({name,status:'PASS',ms:Date.now()-start,state}); write(); console.log('PASS '+name);
}
(async()=>{
 try {
  server=http.createServer((req,res)=>{
   let file;
   try { file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname)); } catch {res.writeHead(400).end();return;}
   if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
   if(file===root)file=path.join(root,'index.html');
   const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);};
   if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
  });
  await new Promise(resolve=>server.listen(8003,'127.0.0.1',resolve));
  const {chromium}=playwright();
  browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL || 'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,recordVideo:{dir:path.join(out,'video'),size:{width:1920,height:1080}}});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});
  page=await context.newPage();videoStart=Date.now(); page.setDefaultTimeout(20000);
  page.on('pageerror',e=>report.errors.push(e.stack||String(e)));
  page.on('console',m=>{report.console.push({type:m.type(),text:m.text()});if(m.type()==='error')report.errors.push(m.text());});
  page.on('requestfailed',r=>report.errors.push(`${r.url()}: ${r.failure()?.errorText}`));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
  // Test-only hook: no production file changes, query-string-safe route, fail if marker drifts.
  await page.route('**/src/main.js*',async route=>{
   const response=await route.fetch(), source=await response.text(), marker='new Phaser.Game(config);';
   if(source.split(marker).length!==2)throw new Error('Acceptance hook marker changed');
   await route.fulfill({response,body:source.replace(marker,`const acceptanceGame = new Phaser.Game(config);
window.__acceptance = {
 scene: () => acceptanceGame.scene.getScene('FullPortScene'),
 read() {
  const s=this.scene(), b=s?.player?.body, f=s?.facilities, e=s?.encounter;
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-30)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);


  async function fresh({playerX=9000,feet=5760,bossX=7800,bossFeet=5980,rage=false}={}){
   for(const key of ['a','d','Space','f','q'])await page.keyboard.up(key);
   await page.goto(`http://127.0.0.1:8003/?scene=rework&area=cargo&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);await frames(5);
   await page.evaluate(({playerX,feet,bossX,bossFeet,rage})=>{
    const s=window.__acceptance.scene(),e=s.encounter;s.place(s.player,playerX,feet);s.place(s.boss,bossX,bossFeet);s.bossTraversal.phasing=false;
    e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
    if(rage){e.energy.phase='berserk';e.energy.phaseAt=e.clock;}
    window.__railEvents=[];window.__railSamples=[];window.__railCrossings=[];window.__bossStart={...s.boss.body.center};
    for(const type of ['gather','lock','fire','hit','magnetize','home','demagnetize','reflect','reflect-hit','end'])s.events.on('magnetic-'+type,data=>window.__railEvents.push({type,at:e.clock,...JSON.parse(JSON.stringify(data))}));
    s.events.on('postupdate',()=>{const m=e.pressure.magnetic,p=s.player.body;for(const f of m.flights.filter(f=>f.phase==='shot'))for(const r of s.arena.allRects)if(r!==f.b.values&&f.b.x<r[0]+r[2]&&f.b.x+f.b.w>r[0]&&f.b.y<r[1]+r[3]&&f.b.y+f.b.h>r[1])if(!window.__railCrossings.some(o=>o.crateId===f.b.id&&o.rect.toString()===r.toString()))window.__railCrossings.push({at:e.clock,crateId:f.b.id,rect:[...r]});window.__railSamples.push({at:e.clock,hp:e.hp,x:p.center.x,y:p.center.y,boss:{...s.boss.body.center},blink:s.playerController.blinkAbility.isBlinking,dash:s.playerController.directionalDash.isDashing,stage:m.action?.stage,magnetized:!!m.magnetized,flights:m.presentationState().crates});});
   },{playerX,feet,bossX,bossFeet,rage});
   await page.evaluate(async()=>{window.__railSweep=(await import('./src/Systems/full-port/FullPortAnchorSweep.js')).anchorSweepFraction;});
   await page.locator('[data-combat]').click();await page.evaluate(()=>{window.__acceptance.scene().panel.style.display='none';});await frames(6);
  }
  const state=()=>page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,m=e.pressure.magnetic;return {clock:e.clock,hp:e.hp,boss:{...s.boss.body.center},player:{...s.player.body.center},readyAt:m.readyAt,view:e.canBossAttack(),presentation:m.presentationState(),events:window.__railEvents,crossings:window.__railCrossings,logs:e.audit.filter(o=>['player-hurt','environment-energy-hit','magnetic-player-hit','magnetic-boss-hit'].includes(o.kind)),samples:window.__railSamples};});
  async function cast(ids){return page.evaluate(async ids=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic,{magneticCandidates}=await import('./src/Systems/full-port/FullPortMagnetic.js'),crates=magneticCandidates(s,s.boss.body.center,1200).filter(b=>!ids||ids.includes(b.id));m.readyAt=0;if(!m.start({crates}))throw Error('No eligible cast: '+JSON.stringify({boss:s.boss.body.center,crates:crates.map(b=>({id:b.id,x:b.x,y:b.y})),view:s.encounter.canBossAttack()}));return {boss:{...s.boss.body.center},count:m.action.group.length,crates:m.action.group.map(b=>b.id),lockMs:m.action.lockMs,readyAt:m.readyAt};},ids);}
  const ended=()=>wait(()=>{const m=window.__acceptance.scene().encounter.pressure.magnetic;return !m.action&&!m.hasDangerousFlights()&&!m.magnetized;},null,15000);
  async function hold(key,predicate,arg,timeout=8000){await page.keyboard.down(key);try{await wait(predicate,arg,timeout);}finally{await page.keyboard.up(key);}}
  const shot=()=>wait(()=>window.__railEvents.some(e=>e.type==='fire'));
  async function blink(){const pos=await page.evaluate(()=>{const s=window.__acceptance.scene(),p=s.player.body.center,c=s.cameras.main;return {x:(p.x+650-c.scrollX)*c.zoom,y:(p.y-300-c.scrollY)*c.zoom};});await page.mouse.move(pos.x,pos.y);await tap('q');}
  const mag=()=>wait(()=>!!window.__acceptance.scene().encounter.pressure.magnetic.magnetized);
  function stationary(s,boss){for(const sample of s.samples.filter(s=>s.stage))assert(Math.hypot(sample.boss.x-boss.x,sample.boss.y-boss.y)<2,'Boss remains stationary/exposed through cast');}
  await step('gather-array-full-cast-and-real-hit-home',async()=>{
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5});report.fullClip={start:(Date.now()-videoStart)/1000};report.cast=await cast();assert.equal(report.cast.count,5);await wait(()=>window.__railEvents.some(e=>e.type==='lock'));
   await page.screenshot({path:path.join(out,'array-lock.png')});await mag();
   await wait(()=>window.__acceptance.scene().encounter.pressure.magnetic.flights.some(f=>f.phase==='home'));
   await page.screenshot({path:path.join(out,'magnetized-home.png')});await ended();report.fullClip.end=(Date.now()-videoStart)/1000;report.full=await state();stationary(report.full,report.cast.boss);
   assert.equal(report.full.events.filter(e=>e.type==='magnetize').length,1);assert(report.full.events.some(e=>e.type==='home'));assert(report.full.logs.some(e=>e.kind==='magnetic-player-hit'&&e.amount===120));
   const locks=report.full.events.filter(e=>e.type==='lock'),fires=report.full.events.filter(e=>e.type==='fire');assert.equal(fires.length,report.cast.count);
   for(const fire of fires){assert(fire.at-locks.find(l=>l.crateId===fire.crateId).at>=600);assert.equal(fire.speed,3200);}
   const damage=report.full.logs.filter(e=>e.kind==='magnetic-player-hit').reduce((n,e)=>n+e.amount,0);assert(damage<=480);assert(report.full.hp>1500);
   assert(report.full.events.some(e=>e.type==='end'&&e.reason==='complete'));
  });
  await step('actual-Q-immediately-clears-magnetize',async()=>{
   await fresh();await cast();await mag();const before=await state();await blink();await frames(2);report.blink=await state();
   assert(report.blink.events.some(e=>e.type==='demagnetize'&&e.reason==='blink'));assert.equal(report.blink.presentation.magnetized,null);assert(!report.blink.presentation.crates.some(f=>['home','home-windup'].includes(f.mode)));assert(report.blink.samples.some(s=>s.blink));const demag=report.blink.events.find(e=>e.type==='demagnetize'&&e.reason==='blink'),sample=report.blink.samples.find(s=>s.blink&&s.at>=before.clock);assert(sample&&Math.abs(demag.at-sample.at)<51,'Cleared on actual Blink frame');await ended();
  });
  await step('actual-F-reflects-crate-and-hits-Boss',async()=>{
   await fresh();await cast();await shot();
   await wait(()=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic,p=s.player.body;return m.flights.some(f=>f.phase==='shot'&&window.__railSweep(f.b.values,f.vx*.18,f.vy*.18,[p.left,p.top,p.width,p.height])!==null);});
   await tap('f');await wait(()=>window.__railEvents.some(e=>e.type==='reflect'));await wait(()=>window.__railEvents.some(e=>e.type==='reflect-hit'));report.reflect=await state();assert(!report.reflect.events.slice(0,report.reflect.events.findIndex(e=>e.type==='reflect')+1).some(e=>e.type==='magnetize'));
   assert(report.reflect.logs.some(e=>e.kind==='magnetic-boss-hit'));await page.screenshot({path:path.join(out,'parry-reflect-boss.png')});await ended();
  });
  await step('real-A-Cargo-exit-cancels-future-shots',async()=>{
   await fresh({playerX:3280,feet:6272,bossX:3800,bossFeet:5980});const start=await cast();await hold('a',()=>window.__acceptance.read().x<3210);await frames(6);report.exit=await state();assert.equal(report.exit.presentation.castId,null);assert.equal(report.exit.readyAt,start.readyAt);assert.equal(report.exit.events.filter(e=>e.type==='fire').length,0);assert(report.exit.events.some(e=>e.type==='end'&&e.reason==='cancel'));await frames(70);assert.equal((await state()).events.filter(e=>e.type==='fire').length,0);
  });
  await step('real-double-Dash-and-Space-dodge-entire-volley',async()=>{
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:4500});const start=await cast([122,123]);await shot();await page.keyboard.down('Space');await page.keyboard.down('d');await frames(1);await page.keyboard.up('d');await frames(1);await page.keyboard.down('d');await page.keyboard.up('Space');try{await wait(()=>window.__railSamples.some(s=>s.dash)&&!window.__acceptance.scene().playerController.directionalDash.isDashing);await tap('Space');await wait(()=>window.__railEvents.filter(e=>e.type==='fire').length>=2);await blink();await ended();}finally{await page.keyboard.up('d');}report.dodge=await state();assert(report.dodge.samples.some(s=>s.dash),'Actual double-tap Dash');assert.equal(report.dodge.events.filter(e=>e.type==='fire').length,start.count);assert.equal(report.dodge.events.filter(e=>e.type==='hit'&&e.target==='player').length,0);assert.equal(report.dodge.events.filter(e=>e.type==='magnetize').length,0);

  });
  await step('terrain-cover-cannot-stop-real-hit',async()=>{
   await fresh({playerX:4800,feet:6016,bossX:5400,bossFeet:5980});await cast();await mag();report.wall=await state();assert(report.wall.events.some(e=>e.type==='hit'&&e.target==='player'&&report.wall.crossings.some(c=>c.crateId===e.crateId&&c.at<=e.at)),'Actual flying body crossed existing terrain before actual player hit');assert(report.wall.logs.some(e=>e.kind==='magnetic-player-hit'&&e.amount===120));await ended();
  });
  await step('real-movement-guides-tracking-crate-into-Boss',async()=>{
   await fresh({playerX:7100,feet:5760,bossX:6890,bossFeet:5980});await cast([94,106]);await mag();const before=await read();await page.keyboard.down('a');try{await wait(x=>window.__acceptance.read().x<x-60,before.x,3000);await wait(()=>window.__railEvents.some(e=>e.type==='reflect-hit'),null,4000);}finally{await page.keyboard.up('a');}report.guide=await state();assert(report.guide.events.some(e=>e.type==='reflect-hit')&&!report.guide.events.some(e=>e.type==='reflect'),'Unreflected tracking crate strikes exposed Boss');assert(report.guide.logs.some(e=>e.kind==='environment-energy-hit'&&e.reflected===false));await ended();

  });
  await step('rage-six-crates-350ms-interval-400ms-lock',async()=>{
   await fresh({rage:true,bossX:8250,bossFeet:5162.5,playerX:9350,feet:4224});const start=await cast();await ended();report.rage=await state();assert.equal(start.count,6);assert.equal(start.lockMs,400);const locks=report.rage.events.filter(e=>e.type==='lock');assert.equal(locks.length,6);for(let i=1;i<locks.length;i++)assert(Math.abs(locks[i].at-locks[i-1].at-350)<55);stationary(report.rage,start.boss);assert(report.rage.hp>1500);
  });
  await step('map-pause-freezes-gather-and-R-clears-flights',async()=>{
   await fresh();await cast();await tap('m');const before=await state();await frames(20);const after=await state();assert.equal(after.clock,before.clock);assert.deepEqual(after.presentation,before.presentation);await tap('m');await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);assert(await page.evaluate(()=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic;return !m.action&&!m.flights.length&&!m.magnetized&&!s.crateSprites.some(b=>b.magneticLocked||b.anchorFlying)&&s.crateSprites.some(b=>b.x===4700&&b.y+b.h===6272);}));
  });
  report.status='PASS';
 }catch(error){
  report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
  if(page){
   try{report.failureState=await read();report.failureRail=await page.evaluate(()=>({events:window.__railEvents,samples:window.__railSamples,logs:window.__acceptance.scene().encounter.audit,view:window.__acceptance.scene().encounter.canBossAttack()}));}catch(e){report.stateReadError=String(e);}
   // Boot failures may have no hook; still preserve the visible error panel.
   try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}
  }
 }
 finally{
  if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}
  if(page)videoFile=page.video()?.path();if(context)await context.close();if(videoFile)report.video=await videoFile;if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
  if(report.fullClip?.end&&report.video){
   try{
    const cache=path.join(process.env.LOCALAPPDATA||'','ms-playwright'),encoder=process.env.FFMPEG_PATH||path.join(cache,fs.readdirSync(cache).filter(n=>/^ffmpeg-\d+$/.test(n)).sort((a,b)=>Number(b.split('-')[1])-Number(a.split('-')[1]))[0],'ffmpeg-win64.exe');
    report.fullVideo=path.join(out,'full-cast.webm');report.slowVideo=path.join(out,'full-cast-quarter-speed.webm');
    const input=['-hide_banner','-loglevel','error','-y','-ss',String(report.fullClip.start),'-i',report.video,'-t',String(report.fullClip.end-report.fullClip.start),'-an'];
    execFileSync(encoder,[...input,'-c:v','libvpx','-b:v','2M',report.fullVideo],{stdio:'pipe'});
    execFileSync(encoder,['-hide_banner','-loglevel','error','-y','-itsscale','4','-i',report.fullVideo,'-an','-c:v','copy',report.slowVideo],{stdio:'pipe'});
   }catch(error){report.videoError=String(error);report.status='FAIL';report.failedStep??='record-full-and-quarter-speed';process.exitCode=1;console.error('FAIL video export: '+error.message);}
  }
  report.finished=new Date().toISOString();write();console.log(report.status+' Boss magnetic v2 acceptance'+(report.failedStep?': '+report.failedStep:''));console.log('Evidence: '+out);
 }
})();
