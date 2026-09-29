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
const out = path.join(root, 'artifacts/acceptance/scavenger-cues', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit B1/B2 arena and single skill fixture (other automatic casts disabled). Real D/Space avoidance; no damage or clock override. Screenshots verify cue stages, not full-map traversal or AI balance.'};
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



  async function fixture(feet) {
   await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);
   await page.evaluate(feet=>{const s=window.__acceptance.scene();s.place(s.player,6500,feet);s.place(s.boss,5950,feet);s.encounter.nextAttack=Infinity;s.encounter.pressure.selectAttack=()=>false;},feet);
   await frames(5);await page.locator('[data-combat]').click();
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.start('scavenger')),true);
  }
  async function age(ms){await wait(ms=>{const s=window.__acceptance.scene(),a=s.encounter.pressure.skills.action;return a&&s.encounter.clock-a.at>=ms;},ms);}
  async function capture(name){await page.screenshot({path:path.join(out,name+'.png')});}
  await step('B2-call-ascent-fall-impact',async()=>{
   await fixture(7808);const initialHp=(await read()).hp;
   await age(100);await capture('01-call');
   await age(900);await capture('02-ascent');
   await age(2050);await capture('03-locked-warning');
   assert((await read()).hp>=initialHp,'Warning cannot cause damage');
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.stage==='falling');
   await frames(10);await capture('04-falling');
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length>0);
   await capture('05-impact-field');
   report.stationary=await page.evaluate(()=>{const s=window.__acceptance.scene();return {hp:s.encounter.hp,events:s.encounter.audit,fields:s.encounter.pressure.skills.fields.map(f=>({until:f.until,x:f.x}))};});
   assert(report.stationary.events.some(e=>e.kind==='scavenger-impact'));
  });
  await step('B1-darkness-warning-and-real-escape',async()=>{
   await fixture(7040);const before=await read();
   await age(900);await capture('06-B1-dark-warning');
   await page.keyboard.down('d');await tap('Space');
   await wait(x=>window.__acceptance.read().x>x+600,before.x,7000);
   await page.keyboard.up('d');await capture('07-real-key-escape');
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='scavenger-impact'));
   const impactClock=(await read()).clock;
   await wait(at=>window.__acceptance.read().clock>=at+6500,impactClock,15000);
   report.escape=await read();
   assert(report.escape.hp>=before.hp,'Real movement avoids the locked impact and electric field');
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length),0,'Electric surface ends after six seconds');
  });
  if(report.steps.some(s=>s.status!=='PASS'))throw new Error('One or more cue checks failed');
  report.status='PASS';console.log('PASS scavenger cue acceptance');
 }catch(error){report.failedStep??=current;report.failure=error.stack||String(error);process.exitCode=1;console.error('FAIL '+current+': '+error.message);if(page)try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch{}}
 finally{if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch{}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();

