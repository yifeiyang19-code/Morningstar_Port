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
const out = path.join(root, 'artifacts/acceptance/boss-magnetic', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit Cargo fixtures select a known stack and hold unrelated Boss attacks. Real A/D/Space movement, rider transport, pause, region exit, interruption and restart are checked against live Phaser bodies.'};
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

  await step('boot-and-real-cargo-jump',async()=>{
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,3330,6272);s.place(s.boss,5400,5980);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=Infinity;});
   await frames(8);await page.keyboard.down('d');await tap('Space');
   try{await wait(()=>window.__acceptance.read().vy>=-150,null,2500);await tap('Space');await wait(()=>window.__acceptance.read().x>=3650,null,5000);}finally{await page.keyboard.up('Space');await page.keyboard.up('d');}
   await wait(()=>Math.abs(window.__acceptance.read().y-6016)<3&&window.__acceptance.read().grounded,null,5000);
  });
  await step('fixture-lock-single-box-and-direction',async()=>{
   report.single=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,m=e.pressure.magnetic,b=s.crateSprites.find(b=>b.x===4700&&b.y+b.h===6272);s.place(s.player,4800,b.y);s.place(s.boss,5400,5980);s.bossTraversal.phasing=false;e.stunUntil=0;m.readyAt=0;if(!m.start({base:b,direction:1}))throw Error('Magnetic fixture refused');window.__magneticBox=b;return {x:b.x,y:b.y,id:b.id,playerX:s.player.body.center.x,bossX:s.boss.body.center.x,bossY:s.boss.body.center.y,readyAt:m.readyAt};});
   await frames(4);assert.equal(await page.evaluate(()=>window.__magneticBox.x),report.single.x,'Warning does not move box');
  });
  await step('map-pause-freezes-warning',async()=>{
   await tap('m');const before=await page.evaluate(()=>({clock:window.__acceptance.scene().encounter.clock,x:window.__magneticBox.x}));await frames(20);
   const after=await page.evaluate(()=>({clock:window.__acceptance.scene().encounter.clock,x:window.__magneticBox.x}));assert.deepEqual(after,before);await tap('m');
  });
  await step('real-static-body-and-rider-move-together',async()=>{
   await wait(()=>window.__magneticBox.x>=4800,null,6000);
   report.moving=await page.evaluate(()=>{const s=window.__acceptance.scene(),b=window.__magneticBox;return {x:b.x,rectX:b.values[0],bodyX:b.obj.body.x,spriteX:b.sprite.x,playerX:s.player.body.center.x,playerFeet:s.player.body.bottom,bossX:s.boss.body.center.x,bossY:s.boss.body.center.y};});
   assert(Math.abs(report.moving.x-report.moving.bodyX)<1);assert.equal(report.moving.rectX,report.moving.x);assert.equal(report.moving.spriteX,report.moving.x);
   assert(Math.abs((report.moving.playerX-report.single.playerX)-(report.moving.x-report.single.x))<6,'Rider inherits real crate displacement');assert(Math.abs(report.moving.playerFeet-report.single.y)<4);
   assert(Math.abs(report.moving.bossX-report.single.bossX)<1&&Math.abs(report.moving.bossY-report.single.bossY)<1,'Casting Boss stays exposed');
  });
  await step('real-jump-leaves-moving-box',async()=>{
   const before=await read();await page.keyboard.down('a');await tap('Space');
   try{await wait(x=>window.__acceptance.read().x<x-100,before.x,4000);assert((await read()).y<before.y-40);}finally{await page.keyboard.up('a');}
   await wait(()=>!window.__acceptance.scene().encounter.pressure.magnetic.action,null,8000);
   report.completed=await page.evaluate(()=>{const s=window.__acceptance.scene(),b=window.__magneticBox;return {x:b.x,locked:!!b.magneticLocked,hp:s.encounter.hp,logs:s.encounter.audit.filter(x=>String(x.kind).startsWith('magnetic'))};});
   assert(report.completed.x>report.single.x+200);assert.equal(report.completed.locked,false);assert(report.completed.hp>1990);
  });
  await step('fixture-stack-stays-aligned-and-hit-interrupts',async()=>{
   report.stack=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,m=e.pressure.magnetic,b=s.crateSprites.find(b=>b.x===5770&&b.y+b.h===6272),upper=s.crateSprites.find(c=>c.x===5770&&c.y+c.h===b.y);e.pressure.cancel('inspection');s.place(s.player,5600,6272);s.place(s.boss,5400,5980);s.bossTraversal.phasing=false;e.stunUntil=0;m.readyAt=0;if(!m.start({base:b,direction:-1}))throw Error('Stack fixture refused');window.__stack=[b,upper];return {x:b.x,y:b.y,upperY:upper.y};});
   await wait(()=>window.__stack[0].x<5700,null,6000);
   const actual=await page.evaluate(()=>window.__stack.map(b=>({x:b.x,y:b.y,rectX:b.values[0],bodyX:b.obj.body.x})));
   assert.equal(actual[0].x,actual[1].x);assert.equal(actual[0].y,report.stack.y);assert.equal(actual[1].y,report.stack.upperY);
   await page.evaluate(()=>window.__acceptance.scene().encounter.damageBoss(1,'验收：环境命中接口'));
   const stopped=await page.evaluate(()=>({x:window.__stack[0].x,locked:window.__stack.some(b=>b.magneticLocked),action:!!window.__acceptance.scene().encounter.pressure.magnetic.action}));
   assert.equal(stopped.action,false);assert.equal(stopped.locked,false);await frames(15);assert.equal(await page.evaluate(()=>window.__stack[0].x),stopped.x);
  });
  await step('real-region-exit-cancels-and-keeps-cooldown',async()=>{
   const ready=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,m=e.pressure.magnetic,b=s.crateSprites.find(b=>b.x===3490&&b.y+b.h===6272);e.pressure.cancel('inspection');s.place(s.player,3280,6272);s.place(s.boss,5100,5980);s.bossTraversal.phasing=false;e.stunUntil=0;m.readyAt=0;if(!m.start({base:b,direction:-1}))throw Error('Boundary fixture refused');return m.readyAt;});
   await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<3210,null,4000);}finally{await page.keyboard.up('a');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.magnetic.action),null);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.magnetic.readyAt),ready);
  });
  await step('retry-clears-locks-and-restores-original-boxes',async()=>{
   report.audit=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene();return !s.crateSprites.some(b=>b.magneticLocked)&&s.crateSprites.some(b=>b.x===4700&&b.y+b.h===6272)&&!s.encounter.pressure.magnetic.action;}));
  });
  await step('normal-selector-starts-regional-skill',async()=>{
   await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');s.place(s.player,4800,6016);s.place(s.boss,5400,5980);s.bossTraversal.phasing=false;e.stunUntil=0;e.nextAttack=e.clock;e.pressure.magnetic.readyAt=0;});
   await wait(()=>!!window.__acceptance.scene().encounter.pressure.magnetic.action,null,4000);
   report.selected=await page.evaluate(()=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic;return {stage:m.action.stage,crates:m.action.group.map(b=>b.id),direction:m.action.direction,view:s.encounter.canBossAttack()};});
   assert.equal(report.selected.stage,'warning');assert(report.selected.view);assert(report.selected.crates.length>0);
  });
  report.status='PASS';console.log('PASS Boss magnetic acceptance');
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
