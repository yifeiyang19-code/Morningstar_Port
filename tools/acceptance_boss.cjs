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
const out = path.join(root, 'artifacts/acceptance/boss-skills', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Natural scavenger/piercing with real dodge keys; explicit isolated phantom/missile/view fixtures.'};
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
  await step('boot-health-and-retired-skill',async()=>{
   await frames(5);assert.equal((await read()).hp,2000);
   assert.equal(await page.evaluate(()=>Object.hasOwn(window.__acceptance.scene().encounter.pressure.arsenal.ready,'current')),false);
  });
  await step('natural-scavenger-warning',async()=>{
   await page.locator('[data-combat]').click();
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.kind==='scavenger',null,45000);
  });
  await step('natural-scavenger-jump-and-resolve',async()=>{
   const before=await read();await tap('Space');await page.keyboard.down('d');
   try{await wait(x=>window.__acceptance.read().x>x+120,before.x,5000);}finally{await page.keyboard.up('d');}
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='scavenger-impact'),null,10000);
   assert(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length===1));
  });
  await step('natural-piercing-lock',async()=>{
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.kind==='piercing',null,75000);
   const a=await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.action);report.lockedRay=a.ray;report.piercingCast=a.id;
  });
  await step('piercing-fixed-ray-real-dodge',async()=>{
   const before=await read();await page.keyboard.down('a');await tap('Space');
   try{await wait(x=>window.__acceptance.read().x<x-160,before.x,5000);}finally{await page.keyboard.up('a');}
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='skill-ended'&&r.attack==='piercing'),null,15000);
   const shots=await page.evaluate(id=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='piercing-fired'&&r.castId===id),report.piercingCast);
   assert.equal(shots.length,3);assert.deepEqual(shots[0].ray,report.lockedRay);
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length),0);
  });
  await step('fixture-phantom-six-and-single-parry',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('test-fixture');s.place(s.player,2210,6272);s.place(s.boss,2600,6272);s.bossTraversal.phasing=false;e.stunUntil=0;e.nextAttack=Infinity;e.parryReady=0;e.parryPending=false;window.phantomStart=e.clock;window.parryBefore=e.parries;if(!e.pressure.arsenal.start('slaughter'))throw Error('Fixture cannot start phantom');});
   await wait(()=>{const s=window.__acceptance.scene(),q=s.encounter.pressure.arsenal.action?.strikes[0];if(!q?.released||q.hit)return false;const remaining=q.facing*(s.player.body.center.x-q.previous)-65;return remaining>100&&remaining<260;});await tap('f');
   await wait(()=>window.__acceptance.scene().encounter.parries>window.parryBefore,null,3000);
   assert(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.arsenal.action?.kind==='slaughter'));
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.stunUntil),0);
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='arsenal-ended'&&r.attack==='slaughter'&&r.at>=window.phantomStart),null,10000);
   const strikes=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='slash-strike'&&r.at>=window.phantomStart));assert.equal(strikes.length,6);
   for(let i=1;i<strikes.length;i++)assert(Math.abs(strikes[i].at-strikes[i-1].at-700)<55);
  });
  await step('fixture-missile-salvo',async()=>{
   await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;e.nextAttack=Infinity;window.missileStart=e.clock;if(!e.pressure.arsenal.start('missiles'))throw Error('Fixture cannot start missiles');});
   await tap('Space');
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='arsenal-ended'&&r.attack==='missiles'&&r.at>=window.missileStart),null,15000);
   const shots=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='missile-fired'&&r.at>=window.missileStart));assert.equal(shots.length,16);
  });
  await step('fixture-offscreen-warning-cancels',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.nextAttack=Infinity;if(!e.pressure.skills.start('piercing'))throw Error('Cannot start piercing fixture');window.cancelCast=e.pressure.skills.action.id;s.place(s.player,30000,6272);});
   await frames(5);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.action),null);
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='piercing-fired'&&r.castId===window.cancelCast).length),0);
  });
  report.combatLog=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);
  await step('restart-health-and-hazard-cleanup',async()=>{await tap('r');await wait(()=>{const s=window.__acceptance.scene();return s.ready&&s.encounter.hp===2000&&!s.encounter.pressure.skills.fields.length&&!s.encounter.pressure.skills.action;});});
  report.status='PASS';console.log('PASS Boss skills acceptance');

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

