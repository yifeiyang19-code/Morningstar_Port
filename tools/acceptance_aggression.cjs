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
const out = path.join(root, 'artifacts/acceptance/boss-aggression', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Natural AI run uses real A/D Space F and unchanged health. Initial B2 position is an arena fixture, not route verification. Separate frequency fixtures suppress damage only and set berserk phase; AI, cooldowns, readiness and start methods are untouched. Not survival or full combat balance certification.'};
const sources=new Map();
function snapshot(dir) { for(const item of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,item.name);if(item.isDirectory())snapshot(p);else if(/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));} }
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser, context, page, server, current='setup';
const write = () => fs.writeFileSync(path.join(out,'result.json'), JSON.stringify(report,null,2));
const read = () => page.evaluate(() => window.__acceptance.read());
const wait = (fn,arg,timeout=15000) => page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2) {
  const frame = (await read()).frame;
  await wait(n => window.__acceptance.read().frame >= n, frame+n);
}
async function tap(key) { await page.keyboard.down(key); await frames(3); await page.keyboard.up(key); await frames(2); }
async function step(name, action) {
  current=name; console.log('RUN '+name); const start=Date.now();
  try { await action();
  assert.deepEqual(report.errors, [], 'Browser errors / failed resources');
  const state=await read();
  await page.screenshot({path:path.join(out, `${String(report.steps.length+1).padStart(2,'0')}-${name}.png`)});
  report.steps.push({name,status:'PASS',ms:Date.now()-start,state}); write(); console.log('PASS '+name); }catch(error){report.steps.push({name,status:'FAIL',failure:error.stack||String(error)});report.failedStep??=name;await page.screenshot({path:path.join(out,'FAIL-'+name+'.png')});write();console.error('FAIL '+name+': '+error.message);}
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
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {chromium}=playwright();
  browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL || 'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});
  page=await context.newPage(); page.setDefaultTimeout(20000);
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
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],result:e?.result,energy:e?.energy?{phase:e.energy.phase,remaining:e.energy.remaining,drainMultiplier:e.energy.drainMultiplier}:null,bossX:s?.boss?.body?.center.x,bossY:s?.boss?.body?.center.y,logs:e?.audit?.slice(-30)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);



  async function reset(frequency=false,phase='primary') {
   await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);
   await page.evaluate(({frequency,phase})=>{
    const s=window.__acceptance.scene(),e=s.encounter;
    // Initial placement fixture only: broad existing B2 corridor; not traversal evidence.
    s.place(s.player,6500,7808);s.place(s.boss,5800,7808);
    if(frequency){e.hurt=(source)=>{e.log('measurement-damage',{source});return 0;};e.energy.phase=phase;}
   },{frequency,phase});
   await frames(6);await page.locator('[data-combat]').click();
  }
  async function observe(duration) {
   const start=(await read()).clock,samples=[];let held=null,lastParry=-Infinity, captured=false;
   const deadline=Date.now()+duration*2+15000;
   while(Date.now()<deadline) {
    const v=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,b=s.boss.body,p=s.player.body;return {clock:e.clock,hp:e.hp,result:e.result,x:p.center.x,bossX:b.center.x,bossVX:b.velocity.x,action:!!(e.action||e.pressure.action||e.pressure.arsenal.action||e.pressure.skills.action),phase:e.energy.phase,phantomVisible:!!e.pressure.arsenal.action?.strikes?.some(t=>t.mech?.active&&t.mech.alpha>.6)};});
    if(!captured&&v.phantomVisible){await page.screenshot({path:path.join(out,current+'-combat.png')});captured=true;}
    samples.push(v);if(v.result||v.clock-start>=duration)break;
    // Keep a playable gap using actual key events; no frame-by-frame position writes.
    let key=v.x<4300?'d':v.x>7400?'a':Math.abs(v.x-v.bossX)<500?(v.x>v.bossX?'d':'a'):Math.abs(v.x-v.bossX)>700?(v.x>v.bossX?'a':'d'):null;
    if(key!==held){if(held)await page.keyboard.up(held);if(key)await page.keyboard.down(key);held=key;}
    if(v.clock-lastParry>540){await tap('f');lastParry=v.clock;}
    await frames(5);
   }
   if(held)await page.keyboard.up(held);
   const events=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);
   const casts=events.filter(e=>['arsenal-warning','pressure-warning','skill-warning','barrier-warning','support-warning','airspace-warning','anchor-warning','fracture-warning','overpressure-warning','magnetic-warning','shaft-jet-warning','prediction-locked'].includes(e.kind));
   const speeds=samples.filter(s=>!s.action).map(s=>Math.abs(s.bossVX));
   return {duration:samples.at(-1).clock-start,samples,events,casts:casts.length,castsPerMinute:casts.length*60000/(samples.at(-1).clock-start),maxPursuitSpeed:Math.max(0,...speeds)};
  }
  await step('default-twelve-minute-energy-and-confirmed-boss-size',async()=>{
   report.defaults=await page.evaluate(()=>{const s=window.__acceptance.scene();return {primaryMs:s.encounter.energy.primaryMs,scale:s.boss.scaleX,body:{height:s.boss.body.height,width:s.boss.body.width,offset:s.boss.body.offset},sprite:{height:s.boss.height,displayHeight:s.boss.displayHeight,originY:s.boss.originY}};});
   assert.equal(report.defaults.primaryMs,720000);assert(Math.abs(report.defaults.scale-25/6)<1e-8);
  });
  await step('stale-short-debug-link-still-twelve-minutes',async()=>{
   await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&debugEnergySeconds=60`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.energy.primaryMs),720000);
  });
  if(!process.argv.includes('--frequency-only')) {
  await reset();
  await step('real-input-natural-slaughter-and-scare',async()=>{
   await tap('Space');
   report.natural=await observe(40000);
   const e=report.natural.events;
   assert(e.some(r=>r.kind==='arsenal-warning'&&r.attack==='slaughter'),'Natural phantom warning');
   assert(e.some(r=>r.kind==='slash-strike'),'Natural phantom actual slash');
   assert(e.some(r=>r.kind==='pressure-active'&&r.attack==='scare'),'Natural scare actual rush');
   report.naturalSurvival=report.natural.samples.at(-1).hp>0;
  });
  }
  if(!process.argv.includes('--natural-only')) {
  await reset(true,'primary');
  await step('frequency-fixture-primary-no-damage',async()=>{report.primary=await observe(40000);assert(report.primary.duration>=39000);});
  await reset(true,'berserk');
  await step('frequency-fixture-berserk-no-damage',async()=>{
   report.berserk=await observe(40000);assert(report.berserk.duration>=39000);
   assert(report.berserk.castsPerMinute>=report.primary.castsPerMinute*1.5,'Berserk must cast at least 50% more often in equal-duration identical initial fixtures');
   assert(report.berserk.maxPursuitSpeed>report.primary.maxPursuitSpeed*1.5,'Berserk pursuit must surge above normal');
  });
  }
  await reset(true,'primary');
  await step('fixture-narrow-crate-gap-rematerializes-and-attacks',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene();s.place(s.player,8407,7808);s.place(s.boss,8000,7808);});
   await wait(()=>{const s=window.__acceptance.scene();return !s.bossTraversal.phasing&&s.encounter.audit.some(r=>r.kind==='slash-strike'||r.kind==='pressure-active'||r.kind==='missile-fired');},null,35000);
   report.narrowGap=await page.evaluate(()=>{const s=window.__acceptance.scene();return {phasing:s.bossTraversal.phasing,bossX:s.boss.body.center.x,playerX:s.player.body.center.x,events:s.encounter.audit};});
  });
  report.mode=process.argv.includes('--frequency-only')?'frequency-only':process.argv.includes('--natural-only')?'natural-only':'full';
  if(report.steps.some(s=>s.status==='FAIL'))throw Error('One or more independent acceptance steps failed; see steps');
  report.status='PASS';console.log('PASS Boss aggression acceptance '+report.mode);
 }catch(error){
  report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
  if(page){
   try{report.failureState=await read();}catch(e){report.stateReadError=String(e);}
   // Boot failures may have no hook; still preserve the visible error panel.
   try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}
  }
 }
 finally{
  if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}
  if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
  report.finished=new Date().toISOString();write();console.log('Evidence: '+out);
 }
})();











