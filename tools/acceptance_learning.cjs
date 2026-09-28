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
const out = path.join(root, 'artifacts/acceptance/boss-learning', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit Underport positioning and held-boss fixture; all learning evidence comes from real keyboard laps. Fixed random seed permits prediction hit; real changed action and jump escape.'};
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
  await step('boot-empty-learning',async()=>{
   await frames(5);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.learning.predict()),null);
  });
  await step('fixture-real-key-training-underport',async()=>{
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,3400,7040);s.place(s.boss,4100,7040);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=Infinity;});
   await frames(8);
   for(let lap=0;lap<5;lap++){
    await page.keyboard.down('d');try{await wait(()=>window.__acceptance.read().x>=4300,null,6000);}finally{await page.keyboard.up('d');}await frames(3);
    await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<=3400,null,6000);}finally{await page.keyboard.up('a');}await frames(3);
   }
   report.learned=await page.evaluate(()=>window.__acceptance.scene().encounter.learning.snapshot());
   assert(report.learned.events>=10&&report.learned.events<=12,'Held movement is one episode, including high refresh displays');assert(report.learned.prediction?.effectiveSamples>=2.5);assert(report.learned.routes.some(r=>r.score>=2.5));
   assert(Math.abs(report.learned.prediction.dx)>500,'Prediction learns completed travel, not render-frame displacement');
   assert(report.learned.prediction.confidence>0&&report.learned.prediction.confidence<=1);
  });
  await step('fixture-learned-prediction-lock',async()=>{
   report.prediction=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.stunUntil=0;s.bossTraversal.phasing=false;e.pressure.prediction.seed=1;if(!e.pressure.prediction.start())throw Error('Learned prediction not eligible');const a=e.pressure.prediction.action;return {id:a.id,target:{...a.target},prediction:a.prediction,canHit:a.canHit};});
   assert(report.prediction.canHit,'Fixed test seed permits a genuine damaging shot');
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.prediction;return m.action.ghost.depth>s.facilities.dark.depth&&m.label.depth>s.facilities.dark.depth;}),'Prediction warning remains visible above Underport darkness');
  });
  await step('changed-action-evades-fixed-prediction',async()=>{
   const key=report.prediction.prediction.dx>0?'a':'d',before=(await read()).x;
   await page.keyboard.down(key);try{await wait(p=>Math.abs(window.__acceptance.read().x-p)>=140,before,4000);}finally{await page.keyboard.up(key);}
   await wait(id=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='prediction-ended'&&r.castId===id),report.prediction.id,12000);
   const events=await page.evaluate(id=>window.__acceptance.scene().encounter.audit.filter(r=>r.castId===id),report.prediction.id);
   assert.deepEqual(events.find(r=>r.kind==='prediction-fired').target,report.prediction.target);assert(!events.some(r=>r.kind==='player-hit'));report.predictionEvents=events;
  });
  await step('historical-route-barrier-forms',async()=>{
   report.barrier=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;const module=e.pressure.barrier;e.nextAttack=Infinity;s.bossTraversal.phasing=false;if(!module.choose()||!module.start())throw Error('No safe learned route candidate');return {id:module.action.id,x:module.action.x,y:module.action.y,key:module.action.key,hp:e.hp};});
   assert(report.learned.routes.some(r=>r.key===report.barrier.key));
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene();return s.encounter.pressure.barrier.action.sprites.every(o=>o.depth>s.facilities.dark.depth);}),'Barrier warning remains visible above Underport darkness');
   await page.screenshot({path:path.join(out,'barrier-forming-live.png')});
   await wait(()=>!!window.__acceptance.scene().encounter.pressure.barrier.barrier,null,8000);
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene(),b=s.encounter.pressure.barrier.barrier;return s.arena.solidRects.includes(b.rect)&&b.obj.body.enable;}));
  });
  await step('pause-freezes-barrier-lifetime',async()=>{
   await tap('m');const clock=(await read()).clock;await frames(20);assert.equal((await read()).clock,clock);assert(await page.evaluate(()=>!!window.__acceptance.scene().encounter.pressure.barrier.barrier));await tap('m');
  });
  await step('real-single-jump-out-and-return-over-barrier',async()=>{
   const {x,y}=report.barrier;
   const now=(await read()).x;
   if(Math.abs(now-(x-285))>15){const key=now<x-285?'d':'a';await page.keyboard.down(key);try{await wait(({x,key})=>key==='d'?window.__acceptance.read().x>=x-285:window.__acceptance.read().x<=x-285,{x,key},4000);}finally{await page.keyboard.up(key);}}
   await page.keyboard.down('d');await tap('Space');
   try{await wait(x=>window.__acceptance.read().x>=x+270,x,5000);}finally{await page.keyboard.up('d');}
   assert(await page.evaluate(()=>!!window.__acceptance.scene().encounter.pressure.barrier.barrier),'Barrier must still be solid during crossing');
   await wait(y=>Math.abs(window.__acceptance.read().y-y)<3,y,4000);
   await page.screenshot({path:path.join(out,'barrier-jump-live.png')});
   await page.keyboard.down('a');await tap('Space');
   try{await wait(x=>window.__acceptance.read().x<=x-90,x,4000);}finally{await page.keyboard.up('a');}
   assert(await page.evaluate(()=>!!window.__acceptance.scene().encounter.pressure.barrier.barrier),'Return crosses while barrier still exists');
   assert((await read()).hp>=report.barrier.hp,'Barrier never hurts player');
  });
  await step('barrier-expires-and-restart-clears-memory',async()=>{
   await wait(()=>!window.__acceptance.scene().encounter.pressure.barrier.barrier,null,10000);
   report.learningLog=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.learning.snapshot().events),0);
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.learning.routeCandidates().length),0);
  });
  report.status='PASS';console.log('PASS Boss learning acceptance');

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
