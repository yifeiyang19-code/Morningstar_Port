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
const out = path.join(root, 'artifacts/acceptance/missile-target', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Formal scene isolated missile cast; real D movement verifies square monitor follows player; search/align/locked converge; real M freezes all animation; normal 1100ms launch hides it; real R checks cleanup. No damage or timing overrides.'};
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





  await step('square-monitor-follows-real-D',async()=>{
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,15800,5408);s.place(s.boss,15100,5390);e.nextAttack=Infinity;});
   await frames(60);
   await page.evaluate(()=>{const s=window.__acceptance.scene();s.place(s.boss,15100,5390);s.bossTraversal.phasing=false;if(!s.encounter.pressure.arsenal.start('missiles'))throw Error('Missile fixture refused');window.__initialX=s.player.body.center.x;window.__targetSamples=[];const sample=()=>{const a=s.encounter.pressure.arsenal.action,w=a?.targetWindow;if(w)window.__targetSamples.push({clock:s.encounter.clock,age:s.encounter.clock-a.at,phase:w.phase,x:w.frame.x,y:w.frame.y,rx:w.reticle.x,ry:w.reticle.y,sy:w.scan.y,alpha:w.reticle.alpha});};s.events.on('postupdate',sample);s.events.once('shutdown',()=>s.events.off('postupdate',sample));});
   await wait(()=>!!window.__acceptance.scene().encounter.pressure.arsenal.action?.targetWindow);
   await page.keyboard.down('d');await frames(8);await page.keyboard.up('d');await frames(1);
   report.monitor=await page.evaluate(()=>{const s=window.__acceptance.scene(),a=s.encounter.pressure.arsenal.action,w=a.targetWindow;window.__monitor=w;return {text:w.label.text,width:w.frame.displayWidth,height:w.frame.displayHeight,x:w.frame.x,playerX:s.player.body.center.x,moved:s.player.body.center.x-window.__initialX,fired:a.fired,age:s.encounter.clock-a.at};});
   assert.equal(report.monitor.text,'invader targeted');assert.equal(report.monitor.width,report.monitor.height);assert.equal(report.monitor.width,400);assert(report.monitor.moved>20);assert(Math.abs(report.monitor.x-report.monitor.playerX)<1);assert.equal(report.monitor.fired,0);
  });
  await step('real-M-freezes-aim-animation',async()=>{
   await tap('m');assert((await read()).overview);
   const before=await page.evaluate(()=>{const w=window.__monitor;return {x:w.reticle.x,y:w.reticle.y,scanY:w.scan.y,alpha:w.reticle.alpha,clock:window.__acceptance.read().clock};});
   await frames(8);const after=await page.evaluate(()=>{const w=window.__monitor;return {x:w.reticle.x,y:w.reticle.y,scanY:w.scan.y,alpha:w.reticle.alpha,clock:window.__acceptance.read().clock};});assert.deepEqual(after,before);report.paused=before;
   await tap('m');assert(!(await read()).overview);
  });
  await step('aim-converges-and-locks',async()=>{
   await wait(()=>window.__monitor.phase==='locked');
   report.animation=await page.evaluate(()=>({samples:window.__targetSamples,phase:window.__monitor.phase,offset:Math.hypot(window.__monitor.reticle.x-window.__monitor.frame.x,window.__monitor.reticle.y-window.__monitor.frame.y)}));
   assert(report.animation.samples.some(s=>s.phase==='search'));assert(report.animation.samples.some(s=>s.phase==='align'));assert.equal(report.animation.phase,'locked');assert(report.animation.offset<.01);assert(new Set(report.animation.samples.map(s=>Math.round(s.sy-s.y))).size>10,'Scan line visibly travels');
  });
  await step('salvo-start-hides-monitor',async()=>{await wait(()=>window.__acceptance.scene().encounter.audit.some(e=>e.kind==='missile-fired'));assert.equal(await page.evaluate(()=>window.__monitor.phase),'launch','monitor snaps shut as the salvo starts');await wait(()=>window.__monitor.objects.every(o=>!o.visible),null,1000);report.fired=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(e=>e.kind==='missile-fired'));});
  await step('retry-cleans-monitor',async()=>{await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);assert(await page.evaluate(()=>window.__monitor.objects.every(o=>!o.active)));});
  report.status='PASS';console.log('PASS Missile target window acceptance');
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
