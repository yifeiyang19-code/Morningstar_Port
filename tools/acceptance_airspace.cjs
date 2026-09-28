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
const out = path.join(root, 'artifacts/acceptance/boss-airspace', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit right-tower ground positioning; real A/D enter and escape mine rings. Delayed damage, persistence, pause and retry observed in formal scene; not full-map traversal.'};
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



  async function fixture(){
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,31000,6272);s.place(s.boss,30580,6150);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=Infinity;e.pressure.airspace.readyAt=0;});
   await frames(4);
   return page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.airspace;e.stunUntil=0;e.nextAttack=0;e.pressure.update(16);e.nextAttack=Infinity;if(!a.action)throw Error('Right tower selector refused: '+JSON.stringify({p:s.player.body.center,b:s.boss.body.center,visible:e.canBossAttack(),mines:a.mines.length}));return {id:a.cast.id,at:a.cast.at,ready:a.readyAt,hp:e.hp,geometry:JSON.stringify(s.arena.allRects.filter(r=>r[0]+r[2]>=29376&&r[0]<32448)),positions:a.mines.map(m=>[m.x,m.y])};});
  }
  await step('fixture-east-normal-selector-and-visible-mines',async()=>{
   await page.locator('[data-combat]').click();report.cast=await fixture();
   assert.equal(report.cast.positions.length,3);
   assert(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.airspace.mines.every(m=>m.stage==='revealed'&&m.sprite.visible&&m.label.visible)));
  });
  await step('staged-arming-and-no-contact-damage',async()=>{
   await wait(()=>{const m=window.__acceptance.scene().encounter.pressure.airspace.mines;return m[0]?.stage==='armed'&&m[1]?.stage==='revealed';},null,4000);
   assert.equal((await read()).hp,2000);
   await wait(()=>window.__acceptance.scene().encounter.pressure.airspace.mines.some(m=>m.index===1&&m.stage==='triggered'),null,4000);
   assert.equal((await read()).hp,2000);
   report.trigger=await page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.airspace;return a.mines.map(m=>({index:m.index,stage:m.stage,x:m.x,y:m.y,explodeAt:m.explodeAt}));});
  });
  await step('M-pauses-countdown',async()=>{
   await tap('m');await wait(()=>window.__acceptance.read().overview);const clock=(await read()).clock;
   await frames(20);assert.equal((await read()).clock,clock);await tap('m');await wait(()=>!window.__acceptance.read().overview);
  });
  await step('real-D-retreat-avoids-delayed-explosions',async()=>{
   await page.keyboard.down('d');try{await wait(()=>window.__acceptance.read().x>31490,null,5000);}finally{await page.keyboard.up('d');}
   await wait(()=>{const a=window.__acceptance.scene().encounter.pressure.airspace;return !a.mines.some(m=>m.stage==='triggered')&&window.__acceptance.scene().encounter.audit.some(l=>l.kind==='airspace-exploded');},null,6000);
   assert.equal((await read()).hp,2000);assert(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.airspace.mines.some(m=>m.index===0&&m.stage==='armed')));
   assert.equal(await page.evaluate(()=>JSON.stringify(window.__acceptance.scene().arena.allRects.filter(r=>r[0]+r[2]>=29376&&r[0]<32448))),report.cast.geometry);
  });
  await step('persistent-slot-interlocks-and-environment-interrupt',async()=>{
   report.interlocks=await page.evaluate(()=>{const e=window.__acceptance.scene().encounter,p=e.pressure;const result={scavenger:p.skills.start('scavenger'),barrier:p.barrier.start({x:31000,y:6272}),gravity:p.start('gravity')};e.damageBoss(1,'验收：环境命中接口');e.nextAttack=Infinity;result.remaining=p.airspace.mines.map(m=>m.stage);return result;});
   assert.equal(report.interlocks.scavenger,false);assert.equal(report.interlocks.barrier,false);assert.equal(report.interlocks.gravity,false);assert.deepEqual(report.interlocks.remaining,['armed']);
  });
  await step('real-A-entry-delays-then-deals-200',async()=>{
   await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<30830,null,5000);}finally{await page.keyboard.up('a');}
   assert.equal((await read()).hp,2000);
   await wait(()=>window.__acceptance.scene().encounter.audit.some(l=>l.kind==='player-hit'&&l.source==='空域封锁'),null,5000);
   report.hits=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(l=>l.kind==='player-hit'&&l.source==='空域封锁'));
   assert.equal(report.hits.length,1);assert.equal(report.hits[0].amount,200);assert.equal(report.hits[0].castId,report.cast.id);
   assert(await page.evaluate(()=>!window.__acceptance.scene().encounter.pressure.airspace.occupied()));
  });
  await step('retry-clears-active-deployment',async()=>{
   await fixture();await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   assert(await page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.airspace;return !a.occupied()&&!a.cast&&!a.effects.length;}));assert.equal((await read()).hp,2000);
  });
  report.status='PASS';console.log('PASS Boss airspace acceptance');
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
