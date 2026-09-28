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
const out = path.join(root, 'artifacts/acceptance/boss-shaft-jet', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit left-tower setup holds unrelated Boss attacks; real A/D dodging and E call plus walk-in boarding, fixed warning, elevator impulse and protection are checked in the formal scene.'};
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


  await step('fixed-full-height-warning',async()=>{
   await page.locator('[data-combat]').click();
   report.warning=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,j=e.pressure.shaftJet;e.pressure.cancel('inspection');s.place(s.boss,2600,6050);s.bossTraversal.phasing=false;e.nextAttack=Infinity;j.readyAt=0;if(!j.start())throw Error('Jet fixture refused');const a=j.action;return {x:a.x,width:a.width,top:a.top,bottom:a.bottom,hp:e.hp,label:j.label.text,labelDepth:j.label.depth,fxDepth:j.fx.depth};});
   assert.equal(report.warning.width,180);assert.equal(report.warning.top,128);assert.equal(report.warning.bottom,6272);assert(report.warning.label.includes('穿透楼板'));assert(report.warning.fxDepth>400);
  });
  await step('pause-freezes-warning-and-real-D-evades',async()=>{
   await tap('m');const before=(await read()).clock;await frames(20);assert.equal((await read()).clock,before);await tap('m');
   await page.keyboard.down('d');try{await wait(x=>window.__acceptance.read().x>x+230,report.warning.x,4000);}finally{await page.keyboard.up('d');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.shaftJet.action.x),report.warning.x,'Aim cannot follow player');
   await wait(()=>window.__acceptance.scene().encounter.pressure.shaftJet.action?.stage==='active',null,4000);
   report.active=await page.evaluate(()=>{const s=window.__acceptance.scene(),a=s.encounter.pressure.shaftJet.action;return {x:a.x,sprites:a.sprites.length,anim:a.sprites[0].anims.isPlaying,hp:s.encounter.hp};});
   assert(report.active.sprites>20&&report.active.anim);assert.equal(report.active.hp,2000);
   await wait(()=>!window.__acceptance.scene().encounter.pressure.shaftJet.action,null,4000);assert.equal((await read()).hp,2000);
  });
  await step('standing-in-column-hits-once-after-warning',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,j=e.pressure.shaftJet;j.readyAt=0;if(!j.start())throw Error('Hit fixture refused');});
   assert.equal((await read()).hp,2000);await wait(()=>window.__acceptance.read().hp<1800,null,4000);
   await wait(()=>!window.__acceptance.scene().encounter.pressure.shaftJet.action,null,4000);
   report.hits=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.filter(r=>r.kind==='player-hit'&&r.source==='井道喷流'));
   assert.equal(report.hits.length,1);assert.equal(report.hits[0].amount,300);assert((await read()).hp>=1700);
  });
  await step('fixture-E-call-and-real-walk-in-boarding',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('inspection');e.stunUntil=Infinity;s.place(s.player,1000,6272);s.place(s.boss,1200,6050);s.bossTraversal.phasing=false;});await frames(5);await tap('e');
   await wait(()=>window.__acceptance.scene().facilities.lifts.find(l=>l.id==='west').phase==='open',null,13000);
   await page.keyboard.down('a');try{await wait(()=>!!window.__acceptance.scene().facilities.playerLift,null,4000);}finally{await page.keyboard.up('a');}
   report.board=await page.evaluate(()=>{const s=window.__acceptance.scene(),l=s.facilities.playerLift,e=s.encounter,j=e.pressure.shaftJet;e.stunUntil=0;s.bossTraversal.phasing=false;j.readyAt=0;if(!j.start())throw Error('Occupied lift jet refused');return {lift:l.id,y:l.y,target:l.stops[l.target],hp:e.hp,protected:s.playerLiftInvulnerable};});
   assert.equal(report.board.target,'1F');assert(report.board.protected);
  });
  await step('jet-redirects-occupied-car-continuously-to-5F',async()=>{
   await wait(()=>window.__acceptance.scene().facilities.lifts.find(l=>l.id==='west').jetDriven,null,5000);
   report.push=await page.evaluate(()=>{const s=window.__acceptance.scene(),l=s.facilities.playerLift;return {y:l.y,target:l.stops[l.target],protected:s.playerLiftInvulnerable,hp:s.encounter.hp};});
   assert.equal(report.push.target,'5F');assert(report.push.y>2560+300,'Car is not teleported to destination');assert(report.push.protected);assert(report.push.hp>=report.board.hp);
   await wait(()=>{const s=window.__acceptance.scene(),l=s.facilities.lifts.find(l=>l.id==='west');return l.phase==='unloading'&&!s.facilities.playerLift;},null,15000);
   const arrival=await page.evaluate(()=>{const s=window.__acceptance.scene(),l=s.facilities.lifts.find(l=>l.id==='west');return {y:l.y,feet:s.player.body.bottom,protected:s.playerLiftInvulnerable,enabled:s.player.body.enable,door:l.door};});
   assert.equal(arrival.y,2560);assert.equal(arrival.door,1);assert.equal(arrival.protected,false);assert(arrival.enabled);assert(Math.abs(arrival.feet-2560)<5);
   await page.keyboard.down('d');try{await wait(()=>window.__acceptance.read().x>940,null,4000);}finally{await page.keyboard.up('d');}
  });
  await step('fixture-unpowered-crown-pushes-to-T',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,j=e.pressure.shaftJet;e.pressure.cancel('inspection');s.place(s.player,2700,2560);s.place(s.boss,2300,2350);s.bossTraversal.phasing=false;e.stunUntil=0;j.readyAt=0;if(!j.start())throw Error('Crown jet refused');});
   // The locked column overlaps only the left edge of the crown car. Walk left to evade.
   await page.keyboard.down('a');try{await wait(()=>window.__acceptance.read().x<2520,null,4000);}finally{await page.keyboard.up('a');}
   await wait(()=>window.__acceptance.scene().facilities.lifts.find(l=>l.id==='crown').jetDriven,null,4000);
   assert.equal((await read()).g,false);
   await wait(()=>{const l=window.__acceptance.scene().facilities.lifts.find(l=>l.id==='crown');return l.y===128&&l.phase==='open';},null,10000);
   report.crown=await page.evaluate(()=>{const l=window.__acceptance.scene().facilities.lifts.find(l=>l.id==='crown');return {y:l.y,target:l.stops[l.target],jetDriven:l.jetDriven};});assert.equal(report.crown.target,'T');assert.equal(report.crown.jetDriven,false);
  });
  await step('real-region-exit-cancels-warning-and-retains-cooldown',async()=>{
   const ready=await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,j=e.pressure.shaftJet;e.pressure.cancel('inspection');s.place(s.player,3180,6272);s.place(s.boss,2900,6050);s.bossTraversal.phasing=false;e.stunUntil=0;j.readyAt=0;if(!j.start())throw Error('Exit fixture refused');return j.readyAt;});
   await page.keyboard.down('d');try{await wait(()=>window.__acceptance.read().x>3270,null,4000);}finally{await page.keyboard.up('d');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.shaftJet.action),null);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.shaftJet.readyAt),ready);
  });
  await step('retry-cleans-effects-and-impulse-state',async()=>{
   report.audit=await page.evaluate(()=>window.__acceptance.scene().encounter.audit);await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   assert(await page.evaluate(()=>{const s=window.__acceptance.scene();return !s.encounter.pressure.shaftJet.action&&!s.facilities.lifts.some(l=>l.jetDriven)&&!s.playerLiftInvulnerable;}));
  });
  report.status='PASS';console.log('PASS Boss shaft jet acceptance');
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
