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
const out = path.join(root, 'artifacts/acceptance/boss-overpressure', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit Underport positioning; real A/D retreat and Space double-jump over existing crate. Observe sequential nozzles, cover then actual gap leakage, shared DOT budget, interlocks and R cleanup. Not whole-map traversal or free-combat balance.'};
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



  async function fixture(x=23600){
   await page.evaluate(x=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,x,7808);s.place(s.boss,x-450,7700);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=Infinity;e.pressure.overpressure.readyAt=0;},x);await frames(4);
   return page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,o=e.pressure.overpressure;e.stunUntil=0;e.nextAttack=0;e.pressure.update(16);e.nextAttack=Infinity;if(!o.cast)throw Error('Underport selector refused: '+JSON.stringify({p:s.player.body.center,b:s.boss.body.center,visible:e.canBossAttack()}));return {id:o.cast.id,at:o.cast.at,ready:o.readyAt,nozzles:o.cast.nozzles.map(n=>({x:n.x,y:n.y,fireAt:n.fireAt,stopAt:n.stopAt})),hp:e.hp};});
  }
  await step('fixture-underport-visible-sequential-warning',async()=>{
   await page.locator('[data-combat]').click();report.cast=await fixture();assert.equal(report.cast.nozzles.length,3);assert.equal(report.cast.nozzles[1].fireAt-report.cast.nozzles[0].fireAt,600);
   assert(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.overpressure.cast.nozzles.every(n=>n.stage==='warning'&&!n.cells.length&&n.nozzleSprite.visible)));assert.equal((await read()).hp,2000);
  });
  await step('real-A-retreat-avoids-steam',async()=>{
   await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<23090,null,5000);}finally{await page.keyboard.up('a');}
   await wait(()=>window.__acceptance.scene().encounter.pressure.overpressure.cast?.nozzles.every(n=>n.stage==='active'),null,5000);assert.equal((await read()).hp,2000);
   report.fired=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(l=>l.kind==='overpressure-fired'));assert.deepEqual(report.fired.map(l=>l.index),[0,1,2]);
  });
  await step('persistent-slot-reverse-interlocks-and-M-pause',async()=>{
   report.interlocks=await page.evaluate(()=>{const p=window.__acceptance.scene().encounter.pressure;return [p.skills.start('scavenger'),p.barrier.start({x:23500,y:7808}),p.start('gravity'),p.airspace.blocked()];});assert.deepEqual(report.interlocks,[false,false,false,true]);
   await tap('m');await wait(()=>window.__acceptance.read().overview);const clock=(await read()).clock;await frames(12);assert.equal((await read()).clock,clock);await tap('m');await wait(()=>!window.__acceptance.read().overview);
   await wait(()=>!window.__acceptance.scene().encounter.pressure.overpressure.occupied(),null,12000);assert.equal((await read()).hp,2000);
  });
  await step('real-D-Space-double-jump-over-existing-cover',async()=>{
   report.boxCast=await fixture(24100);
   report.box=await page.evaluate(()=>{const b=window.__acceptance.scene().crateSprites.find(b=>b.x===24200);return {x:b.x,y:b.y,w:b.w,h:b.h};});
   await page.keyboard.down('d');await tap('Space');try{await wait(()=>window.__acceptance.read().vy>=-120,null,2500);await tap('Space');await wait(()=>window.__acceptance.read().x>24715,null,4500);}finally{await page.keyboard.up('d');}
   await wait(()=>Math.abs(window.__acceptance.read().y-7808)<4&&window.__acceptance.read().grounded,null,5000);
   assert.equal((await read()).hp,2000);report.coverAt=(await read()).clock;
  });
  await step('visible-real-gap-leak-arrives-before-DOT',async()=>{
   await wait(()=>{const s=window.__acceptance.scene(),p=s.player.body,o=s.encounter.pressure.overpressure;return o.cast?.nozzles.some(n=>n.cells.some(c=>c.leak&&c.x<p.right&&c.x+c.w>p.left&&c.y<p.bottom&&c.y+c.h>p.top));},null,7000);
   report.leak=await page.evaluate(()=>{const s=window.__acceptance.scene(),o=s.encounter.pressure.overpressure,p=s.player.body;return {clock:s.encounter.clock,cells:o.cast.nozzles.flatMap(n=>n.cells.filter(c=>c.leak&&c.x<p.right&&c.x+c.w>p.left&&c.y<p.bottom&&c.y+c.h>p.top).map(c=>({x:c.x,y:c.y,arrival:c.arrival,distance:c.distance}))),insideBox:o.cast.nozzles.some(n=>n.cells.some(c=>c.x<24676.5091&&c.x+c.w>24200&&c.y<7808&&c.y+c.h>7584))};});
   assert.equal(report.leak.insideBox,false);assert(report.leak.clock>report.coverAt);assert(report.leak.cells.every(c=>c.arrival<=report.leak.clock));
   await wait(()=>window.__acceptance.scene().encounter.audit.some(l=>l.kind==='player-hit'&&l.source==='管网超压'),null,4000);
   report.firstHit=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.find(l=>l.kind==='player-hit'&&l.source==='管网超压'));assert.equal(report.firstHit.amount,20);assert.equal(report.firstHit.dot,true);assert(report.firstHit.at>=Math.min(...report.leak.cells.map(c=>c.arrival))-1);
  });
  await step('DOT-stays-within-shared-480-budget-and-expires',async()=>{
   await wait(()=>!window.__acceptance.scene().encounter.pressure.overpressure.occupied(),null,10000);
   report.hits=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(l=>l.kind==='player-hit'&&l.source==='管网超压'));
   assert(report.hits.length>1);assert(report.hits.every(l=>l.amount===20&&l.castId===report.boxCast.id));assert(report.hits.reduce((n,l)=>n+l.amount,0)<=480);
   assert(await page.evaluate(()=>!window.__acceptance.scene().encounter.damage.casts.has(window.__acceptance.scene().encounter.audit.find(l=>l.kind==='player-hit'&&l.source==='管网超压').castId)));
  });
  await step('R-clears-pending-steam-and-restores-health',async()=>{
   await fixture(23600);await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);assert.equal((await read()).hp,2000);assert(await page.evaluate(()=>!window.__acceptance.scene().encounter.pressure.overpressure.occupied()));
  });
  report.status='PASS';console.log('PASS Boss overpressure acceptance');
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
