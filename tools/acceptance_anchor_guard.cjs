const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '..');
const verifyVfx = process.argv.includes('--vfx');
// Prefer project dependency; Codex's bundled Playwright is a supported fallback.
function playwright() {
  try { return require('playwright'); } catch (error) {
    const bundled = path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
    if (fs.existsSync(bundled)) return createRequire(bundled)('playwright');
    throw new Error('Playwright missing: install devDependencies with npm install.', {cause:error});
  }
}
const out = path.join(root, 'artifacts/acceptance/boss-anchor-guard', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Isolated existing Dock arena and single anchor cast, other automatic casts disabled. Real F parry attempt, then real A/D/Space/Q/F input during guard break; no health or damage overrides. Does not cover A1-A3 design changes.'};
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
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-30)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);



  await step('real-F-cannot-parry-anchor-and-break-locks-input',async()=>{
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{
    const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;
    e.pressure.cancel('inspection');s.place(s.player,16700,6848);s.place(s.boss,16400,6848);s.bossTraversal.phasing=false;
    e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;e.stunUntil=0;a.readyAt=0;
    window.__guardFrames=[];window.__guardLearning=[];window.__guardFailures=[];window.__guardVelocity=[];const failed=e.learning.failedParry.bind(e.learning);e.learning.failedParry=(...args)=>{window.__guardFailures.push({at:e.clock,args});return failed(...args);};
    const receive=e.learning.receivedHit.bind(e.learning);e.learning.receivedHit=(...args)=>{window.__guardLearning.push({at:e.clock,args});return receive(...args);};
    const body=s.player.body,velocity=body.setVelocity.bind(body);body.setVelocity=(...args)=>{window.__guardVelocity.push({at:e.clock,args});return velocity(...args);};
    for(const axis of ['X','Y']){const method='setVelocity'+axis,original=body[method].bind(body);body[method]=value=>{window.__guardVelocity.push({at:e.clock,axis,value});return original(value);};}
    s.events.on('postupdate',()=>{if(e.guardBreakUntil>0)window.__guardFrames.push({at:e.clock,hp:e.hp,vx:body.velocity.x,vy:body.velocity.y,jumps:s.jumpCount,blink:s.playerController.blinkAbility.isBlinking,dash:s.playerController.directionalDash.isDashing,parryPending:e.parryPending,parryUntil:e.parryUntil,guardBreakUntil:e.guardBreakUntil,parryReady:e.parryReady});});
    window.__shieldFrame=null;window.__landingFrame=null;
    const capture=()=>{const effects=s.anchorGuardBreakVfx?.effects||[],shield=effects.find(f=>f.kind==='shield'),landing=effects.find(f=>f.kind==='landing');if(!window.__shieldFrame&&shield&&e.clock-shield.at>=50)window.__shieldFrame=s.game.canvas.toDataURL('image/png');if(!window.__landingFrame&&landing&&e.clock-landing.at>=400)window.__landingFrame=s.game.canvas.toDataURL('image/png');if(window.__shieldFrame&&window.__landingFrame)s.game.events.off('postrender',capture);};
    s.game.events.on('postrender',capture);s.events.once('shutdown',()=>s.game.events.off('postrender',capture));
    if(!a.start())throw Error('Anchor guard fixture refused');
   });
   await wait(()=>{const s=window.__acceptance.scene(),a=s.encounter.pressure.anchorSweep.action;return a&&s.encounter.clock-a.at>=1490;});
   await page.keyboard.down('f');await frames(1);await page.keyboard.up('f');
   report.before=await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;return {clock:e.clock,hp:e.hp,pending:e.parryPending,until:e.parryUntil};});
   assert(report.before.pending,'Real F opens parry before impact');
   await wait(()=>window.__acceptance.scene().encounter.guardBreakUntil>window.__acceptance.scene().encounter.clock);
   report.hit=await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;return {clock:e.clock,guardBreakUntil:e.guardBreakUntil,parryReady:e.parryReady,logs:e.audit.slice()};});
   for(const key of ['a','d','Space','q','f'])await page.keyboard.down(key);
   await frames(5);
   for(const key of ['a','d','Space','q','f'])await page.keyboard.up(key);
   const samples=await page.evaluate(()=>window.__guardFrames);
   const locked=samples.filter(s=>s.at<s.guardBreakUntil);
   assert(locked.length>=5,'Observe at least five actual guard-break frames');
   assert(locked.every(s=>!s.blink&&!s.dash&&!s.parryPending),'Locked Q/Dash/F cannot start');
   assert(locked.every(s=>s.jumps===locked[0].jumps),'Locked Space cannot jump');
   assert(locked.every(s=>s.vx>600),'A/D cannot cancel outward knockback during operation lock');
   report.locked=locked;
   await page.screenshot({path:path.join(out,'guard-break-real-input.png')});
   if(verifyVfx){
    report.vfxBreak=await page.evaluate(()=>{const v=window.__acceptance.scene().anchorGuardBreakVfx;return v?{metrics:{...v.metrics},effects:v.effects.length}:null;});
    assert(report.vfxBreak,'Guard-break renderer is installed');
    assert.equal(report.vfxBreak.metrics.breaks,1,'Exactly one shield break');
    assert(report.vfxBreak.effects>0,'Shield fragments/trail remain visible');
    const shieldFrame=await page.evaluate(()=>window.__shieldFrame);
    assert(shieldFrame,'Captured actual shield crack frame');
    fs.writeFileSync(path.join(out,'guard-break-shield.png'),Buffer.from(shieldFrame.split(',')[1],'base64'));
    await tap('m');
    const paused=await page.evaluate(()=>{const s=window.__acceptance.scene();return {clock:s.encounter.clock,effects:s.anchorGuardBreakVfx.effects.length};});
    await frames(10);
    assert.deepEqual(await page.evaluate(()=>{const s=window.__acceptance.scene();return {clock:s.encounter.clock,effects:s.anchorGuardBreakVfx.effects.length};}),paused,'Map pause freezes visual lifetime');
    await tap('m');
   }
  });
  await step('damage-learning-once-and-F-recovers-after-six-hundred-ms',async()=>{
   const until=report.hit.parryReady;
   await wait(t=>window.__acceptance.read().clock>=t+30,until,4000);
   await tap('f');
   report.after=await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;return {clock:e.clock,parryPending:e.parryPending,parryStart:e.parryStart,logs:e.audit,learning:window.__guardLearning,failures:window.__guardFailures,learnedCount:e.learning.memory.entries.get('parry-failure:anchorSweep')?.count,velocities:window.__guardVelocity};});
   assert(report.after.parryPending,'F recovers after guard-break recovery');
   const hits=report.after.logs.filter(e=>e.kind==='player-hit'&&e.source==='锚链横扫');
   assert.equal(hits.length,1);assert.equal(hits[0].amount,200);
   assert.equal(report.after.logs.filter(e=>e.kind==='parry-success').length,0,'Anchor must not report successful parry');
   assert.equal(report.after.learning.filter(e=>e.args[0]==='锚链横扫').length,1,'Hit learned once');assert.equal(report.after.failures.length,1,'Guard failure learned exactly once');assert.equal(report.after.failures[0].args[0],'anchorSweep');assert.equal(report.after.learnedCount,1);
   assert(report.hit.parryReady>=hits[0].at+599,'F recovery lasts at least 600ms');
   assert(Math.abs(report.hit.guardBreakUntil-hits[0].at-400)<2,'Operation lock is 400ms');
   for(const [axis,value] of [['X',650],['Y',-420]])assert(report.after.velocities.some(v=>Math.abs(v.at-hits[0].at)<2&&v.axis===axis&&v.value===value),'Exact knockback applied on impact '+axis);const event=report.after.logs.find(e=>e.kind==='anchor-guard-break');assert.equal(event.vx,650);assert.equal(event.vy,-420);
  });
  if(verifyVfx)await step('guard-break-VFX-landing-and-restart',async()=>{
   await wait(()=>window.__acceptance.scene().anchorGuardBreakVfx.metrics.landings===1);
   report.vfxLanding=await page.evaluate(()=>({...window.__acceptance.scene().anchorGuardBreakVfx.metrics}));
   assert.equal(report.vfxLanding.breaks,1);
   assert(report.vfxLanding.sounds>=1,'Guard-break audio playback requested');
   await wait(()=>!!window.__landingFrame);
   const landingFrame=await page.evaluate(()=>window.__landingFrame);
   fs.writeFileSync(path.join(out,'guard-break-landing.png'),Buffer.from(landingFrame.split(',')[1],'base64'));
   await tap('r');await wait(()=>window.__acceptance?.read().ready);
   const clean=await page.evaluate(()=>{const v=window.__acceptance.scene().anchorGuardBreakVfx;return {effects:v.effects.length,breaks:v.metrics.breaks,landings:v.metrics.landings};});
   assert.deepEqual(clean,{effects:0,breaks:0,landings:0},'Restart removes old effects and listeners');
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{
    const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;
    e.pressure.cancel('inspection');s.place(s.player,16700,6848);s.place(s.boss,16400,6848);s.bossTraversal.phasing=false;
    e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;e.stunUntil=0;a.readyAt=0;
    if(!a.start())throw Error('Ordinary-hit comparison fixture refused');
   });
   await wait(()=>window.__acceptance.scene().encounter.audit.some(e=>e.kind==='player-hit'&&e.source==='锚链横扫'));
   const ordinary=await page.evaluate(()=>({...window.__acceptance.scene().anchorGuardBreakVfx.metrics}));
   assert.equal(ordinary.breaks,0,'Ordinary damage does not display broken shield');
   assert.equal(ordinary.sounds,0,'Ordinary damage does not play guard-break audio');
  });
  report.status='PASS';console.log('PASS Boss anchor guard-break acceptance');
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
