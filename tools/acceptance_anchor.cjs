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
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Dock isolated casts, real A/D/Space/F inputs; no movement/damage overrides. Timing probe sets learning profile per cast. Stress adds 16 fixture crates. VFX presentation pending separate agent.'};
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
  await page.evaluate(()=>{const s=window.__acceptance.scene();for(const p of window.__events||[]){const c=p.groundContact;if(!c)continue;if(p.name!=='anchor-endpoint'||!p.grounded||!Array.isArray(c.surfaceRef)||c.y!==c.surfaceRef[1]||c.x<=c.surfaceRef[0]||c.x>=c.surfaceRef[0]+c.surfaceRef[2])throw Error('Invalid anchor visual ground contact');}});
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




  async function fixture(distance=600,warning=1000,mode='plain'){
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);await page.locator('[data-combat]').click();
   await page.evaluate(({distance,warning,mode})=>{
    const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');
    const bx=mode==='cargo'?13980:15300,feet=5408;
    s.place(s.player,bx+distance,feet);s.place(s.boss,bx,feet-18);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=0;a.readyAt=0;
    if(mode==='stress')for(let i=0;i<16;i++)s.addCargo(bx+450+(i%4)*140,feet-160-Math.floor(i/4)*100,80,i%3,{loose:true,w:120});
    window.__events=[];window.__samples=[];window.__dashCalls=[];const dash=s.playerController.directionalDash,originalDash=dash.tryDash.bind(dash);dash.tryDash=(...args)=>{const result=originalDash(...args);window.__dashCalls.push({at:e.clock,result,args,lastTap:{...dash.lastTap},target:dash.findSafeDashTarget(-1,0,320),x:s.player.x,y:s.player.y});return result;};
    for(const name of ['anchor-windup','anchor-release','anchor-hit','anchor-guard-break','anchor-cargo-launch','anchor-endpoint','anchor-end']){const listener=d=>window.__events.push({name,clock:e.clock,...d});s.events.on(name,listener);s.events.once('shutdown',()=>s.events.off(name,listener));}
    const sample=()=>window.__samples.push({at:e.clock,x:s.player.body.center.x,y:s.player.body.bottom,hp:e.hp,fps:s.game.loop.actualFps,time:s.time.now,lastTap:s.playerController.directionalDash.lastTap.A,stage:a.action?.stage,dash:s.playerController.directionalDash.isDashing});s.events.on('postupdate',sample);s.events.once('shutdown',()=>s.events.off('postupdate',sample));
   },{distance,warning,mode});
   await frames(60);
   return page.evaluate(({distance,warning,mode})=>{
    const s=window.__acceptance.scene(),e=s.encounter,a=e.pressure.anchorSweep,bx=mode==='cargo'?13980:15300,feet=5408;
    s.place(s.boss,bx,feet-18);s.bossTraversal.phasing=false;
    // Isolated timing probe: override only this cast's learning profile, never movement or damage.
    const old=e.learning.predict;e.learning.predict=()=>({effectiveSamples:8*(1600-warning)/600});
    if(!a.start())throw Error('Anchor fixture refused '+JSON.stringify({region:a.inRegion(),attack:e.canBossAttack(),ready:a.readyAt,action:a.action,flights:a.flights.length,boss:{x:s.boss.body.center.x,y:s.boss.body.center.y},blocked:s.bossTraversal.blocked(s.boss.body.center.x,s.boss.body.center.y),phasing:s.bossTraversal.phasing,energy:e.energy.canAttack}));e.learning.predict=old;
    window.__cast=a.action.id;return {bossX:bx,feet,center:{x:a.action.x,y:a.action.y},warningMs:a.action.warningMs,hp:e.hp};
   },{distance,warning,mode});
  }
  async function finished(){await wait(()=>window.__events.some(e=>e.name==='anchor-end'),null,6500);}
  async function capture(){return page.evaluate(()=>({events:window.__events,samples:window.__samples,dashCalls:window.__dashCalls}));}
  report.dodge=[];
  for(const [distance,warning] of [[300,1600],[600,1600],[900,1600]])await step(`dash-${distance}-${warning}ms`,async()=>{
   const initial=await fixture(distance,warning);await page.keyboard.down('a');await wait(()=>window.__acceptance.scene().playerController.directionalDash.lastTap.A>0);await page.keyboard.up('a');await frames(1);await page.keyboard.down('a');
   try{await finished();}finally{await page.keyboard.up('a');}
   const data=await capture(),release=data.events.find(e=>e.name==='anchor-release'),sample=data.samples.find(s=>s.at>=release.clock);
   report.initial=initial;report.lastDodge=data;assert(data.samples.some(s=>s.dash),'Real double-A must trigger Dash');
   if(distance===900)assert(data.events.some(e=>e.name==='anchor-hit'),'Rotated down-strike covers the former single-Dash behind-Boss route');else assert(!data.events.some(e=>e.name==='anchor-hit'),'Shorter real Dash route leaves the rotated semicircle');
   report.dodge.push({distance,warning:initial.warningMs,escaped:!data.events.some(e=>e.name==='anchor-hit'),xAtRelease:sample.x,bossX:initial.bossX,...data});
  });
  await step('inside-direct-hit',async()=>{await fixture(600,1600);await wait(()=>window.__events.some(e=>e.name==='anchor-hit'));const d=await capture();assert.equal(d.events.find(e=>e.name==='anchor-hit').amount,200);report.direct=d;});
  await step('real-double-jump-high-hit',async()=>{await fixture(600,1600);await wait(()=>{const a=window.__acceptance.scene().encounter.pressure.anchorSweep;return a.e.clock-a.action.at>1050;});await tap('Space');await frames(5);await tap('Space');await wait(()=>window.__events.some(e=>e.name==='anchor-hit'));const d=await capture();assert(d.samples.at(-1).y<5260,'Player is airborne above original floor');report.high=d;});
  await step('real-D-radius-escape',async()=>{const initial=await fixture(1200,1600);await page.keyboard.down('d');try{await finished();}finally{await page.keyboard.up('d');}const d=await capture();assert(!d.events.some(e=>e.name==='anchor-hit'));assert(d.samples.some(s=>s.x>initial.center.x+1428+34));report.outside=d;});
  await step('dock-cargo-all-launch',async()=>{await fixture(950,1600,'cargo');report.expectedCargo=await page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.anchorSweep;return a.s.crateSprites.filter(b=>a.launchable(b,a.action)).map(b=>b.id);});await wait(()=>window.__events.some(e=>e.name==='anchor-cargo-launch'));assert.equal(await page.evaluate(()=>window.__events.filter(e=>e.name==='anchor-cargo-launch').length),report.expectedCargo.length);assert(report.expectedCargo.length>0);report.cargo=await capture();});
  await step('sixteen-cargo-FPS-and-collision-cap',async()=>{await fixture(1100,1600,'stress');await wait(()=>window.__events.filter(e=>e.name==='anchor-cargo-launch').length>=16);report.stress=await page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.anchorSweep;return {flights:a.flights.length,colliding:a.flights.filter(f=>!f.visualOnly).length,visual:a.flights.filter(f=>f.visualOnly).length,events:window.__events};});assert(report.stress.flights>=16);assert.equal(report.stress.colliding,12);await page.screenshot({path:path.join(out,'stress-at-launch.png')});await finished();report.stress.samples=(await capture()).samples;});
  await step('real-F-guard-break',async()=>{await fixture(600,1600);await wait(()=>{const a=window.__acceptance.scene().encounter.pressure.anchorSweep;return a.action&&a.e.clock-a.action.at>=a.action.warningMs-110;});await tap('f');await wait(()=>window.__events.some(e=>e.name==='anchor-guard-break'));report.guard=await capture();assert.equal(report.guard.events.find(e=>e.name==='anchor-guard-break').amount,200);});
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
