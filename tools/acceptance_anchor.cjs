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
const out = path.join(root, 'artifacts/acceptance/boss-anchor', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit Central Dock positioning and held unrelated attacks; real movement and jump dodge, airborne crate collision, persistent landing and region interruption are observed in the formal scene.'};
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



  await step('fixture-Dock-warning-lock',async()=>{
   await page.locator('[data-combat]').click();
   report.lock=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');s.place(s.player,14830,5408);s.place(s.boss,13980,5380);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=0;a.readyAt=0;window.__anchorBox=s.crateSprites.find(b=>b.x===14300&&b.y+b.h===5408);if(!a.start())throw Error('Dock anchor fixture refused');return {x:a.action.x,y:a.action.y,direction:a.action.direction,boxX:window.__anchorBox.x,boxY:window.__anchorBox.y,hp:e.hp,bossHp:e.bossHp};});
   assert.equal(report.lock.direction,1);assert.equal(await page.evaluate(()=>!!window.__anchorBox.anchorFlying),false);
  });
  await step('real-D-dodge-and-outward-flight',async()=>{
   await page.keyboard.down('d');try{await wait(()=>window.__acceptance.read().x>15150,null,4000);}finally{await page.keyboard.up('d');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.anchorSweep.action.direction),report.lock.direction);
   await wait(y=>window.__acceptance.scene().encounter.pressure.anchorSweep.flights.some(f=>f.b.y<y-2),report.lock.boxY,4000);
   report.flight=await page.evaluate(()=>{const s=window.__acceptance.scene(),f=s.encounter.pressure.anchorSweep.flights[0];return {x:f.b.x,y:f.b.y,vx:f.vx,bodyEnabled:f.b.obj.body.enable,hp:s.encounter.hp,bossHp:s.encounter.bossHp};});
   assert(report.flight.vx>0);assert(report.flight.y<report.lock.boxY);assert.equal(report.flight.bodyEnabled,false);assert.equal(report.flight.bossHp,report.lock.bossHp);
  });
  await step('landing-persists-and-real-jump-stands-on-box',async()=>{
   await wait(()=>!window.__anchorBox.anchorFlying,null,7000);
   report.landed=await page.evaluate(()=>{const b=window.__anchorBox,s=window.__acceptance.scene();return {x:b.x,y:b.y,w:b.w,h:b.h,bodyX:b.obj.body.x,bodyY:b.obj.body.y,enabled:b.obj.body.enable,nav:s.arena.allRects.includes(b.values),hp:s.encounter.hp,bossHp:s.encounter.bossHp};});
   assert(report.landed.x>report.lock.boxX+70);assert.equal(report.landed.y,report.lock.boxY);assert(report.landed.enabled&&report.landed.nav);assert(Math.abs(report.landed.bodyX-report.landed.x)<1);assert.equal(report.landed.hp,2000);assert.equal(report.landed.bossHp,report.lock.bossHp);
   const target=report.landed.x+report.landed.w/2;await page.keyboard.down('a');await tap('Space');
   try{await wait(()=>window.__acceptance.read().vy>=-150,null,2000);await tap('Space');await wait(x=>window.__acceptance.read().x<x,target+10,4000);}finally{await page.keyboard.up('a');}
   await wait(y=>Math.abs(window.__acceptance.read().y-y)<4&&window.__acceptance.read().grounded,report.landed.y,4000);
  });
  await step('fixture-direct-sweep-damage-capped',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');s.place(s.player,16700,6848);s.place(s.boss,16400,6830);s.bossTraversal.phasing=false;e.stunUntil=0;a.readyAt=0;if(!a.start())throw Error('Direct hit fixture refused');});
   await wait(()=>window.__acceptance.read().hp<1900,null,4000);await wait(()=>!window.__acceptance.scene().encounter.pressure.anchorSweep.action,null,5000);
   report.directHits=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='player-hit'&&r.source==='锚链横扫'));
   assert.equal(report.directHits.length,1);assert.equal(report.directHits[0].amount,200);
  });
  await step('fixture-released-crate-survives-environment-interruption',async()=>{
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');s.place(s.player,15100,5408);s.place(s.boss,14150,5380);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=0;a.readyAt=0;window.__anchorBox=s.crateSprites.find(b=>b.x===14300&&b.y+b.h===5408);if(!a.start())throw Error('Release fixture refused');});
   await wait(()=>window.__acceptance.scene().encounter.pressure.anchorSweep.flights.length>0,null,4000);
   const at=await page.evaluate(()=>{const s=window.__acceptance.scene();s.encounter.damageBoss(1,'验收：环境命中接口');return {x:window.__anchorBox.x,flights:s.encounter.pressure.anchorSweep.flights.length,action:s.encounter.pressure.anchorSweep.action};});
   assert.equal(at.flights,1);assert.equal(at.action,null);await wait(()=>!window.__anchorBox.anchorFlying,null,7000);assert(await page.evaluate(x=>window.__anchorBox.x>x,at.x));
  });
  await step('real-region-exit-cancels-unreleased-sweep',async()=>{
   const ready=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');s.place(s.player,11300,6272);s.place(s.boss,12100,6080);s.bossTraversal.phasing=false;e.stunUntil=0;a.readyAt=0;if(!a.start())throw Error('Boundary fixture refused');return a.readyAt;});
   await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<11230,null,4000);}finally{await page.keyboard.up('a');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.anchorSweep.action),null);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.anchorSweep.readyAt),ready);
  });
  await step('retry-clears-flight-and-restores-layout',async()=>{
   report.audit=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene();return !s.encounter.pressure.anchorSweep.flights.length&&!s.crateSprites.some(b=>b.anchorFlying)&&s.crateSprites.some(b=>b.x===14300&&b.y+b.h===5408);}));
  });
  report.status='PASS';console.log('PASS Boss anchor acceptance');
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
