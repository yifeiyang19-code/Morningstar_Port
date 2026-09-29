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
const out = path.join(root, 'artifacts/acceptance/boss-energy', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Fixture-based energy accounting and interaction assertions are separate from the uninterrupted debugEnergySeconds=60 lifecycle run. The lifecycle uses actual A/D, Space and F input without invulnerability, disabled AI, energy writes or clock acceleration. Not a free-combat balance certification.'};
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
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],result:e?.result,energy:e?.energy?{phase:e.energy.phase,remaining:e.energy.remaining,drainMultiplier:e.energy.drainMultiplier}:null,bossX:s?.boss?.body?.center.x,bossY:s?.boss?.body?.center.y,logs:e?.audit?.slice(-30)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);



  await step('fixture-additive-environment-and-turret-energy-accounting',async()=>{
   report.accounting=await page.evaluate(()=>{
    const s=window.__acceptance.scene(),e=s.encounter,a=e.energy.remaining;s.inspection=false;
    e.environmentHit('acceptance-fixture');e.environmentHit('acceptance-fixture');
    const afterEnvironment=e.energy.remaining, multiplier=e.energy.drainMultiplier;
    e.turretHit({source:'acceptance-fixture'});
    s.inspection=true;return {a,afterEnvironment,multiplier,afterTurret:e.energy.remaining,result:e.result};
   });
   assert.equal(report.accounting.a,report.accounting.afterEnvironment,'Environment hit must not subtract energy directly');
   assert(Math.abs(report.accounting.multiplier-1.05)<1e-10,'Two hits add 5% base rate');
   assert(Math.abs(report.accounting.afterEnvironment-report.accounting.afterTurret-.0003)<1e-10,'Turret costs .03% primary energy');
   assert.equal(report.accounting.result,null);
  });
  await step('fixture-engine-three-full-seconds-count-one-hit',async()=>{
   report.heat=await page.evaluate(()=>{
    const s=window.__acceptance.scene(),f=s.facilities,e=s.encounter;
    s.inspection=false;s.place(s.boss,18000,6400);f.heat.phase='hot';f.heat.timer=0;f.heat.temperature=1;
    f.exposure.clear();const before=e.energy.drainMultiplier;
    f.updateHeat(2.99);const partial=e.energy.drainMultiplier;
    f.updateHeat(.01);const full=e.energy.drainMultiplier;
    const speeds=[];for(const temperature of [.5,1,0]){f.heat.temperature=temperature;s.boss.body.setVelocityX(100);f.updateHeat(0);speeds.push(s.boss.body.velocity.x);}s.inspection=true;return {before,partial,full,speeds};
   });
   assert.equal(report.heat.partial,report.heat.before,'Partial 3s exposure must not count');assert.deepEqual(report.heat.speeds.map(v=>Math.round(v)),[55,10,100],'Heat slowdown must continuously follow 0..90%');
   assert(Math.abs(report.heat.full-report.heat.before-.025)<1e-10,'Exactly 3s counts one environment hit');
  });
  await step('fixture-berserk-blocks-new-routes-keeps-engine-and-B-turret-power',async()=>{
   report.restrictions=await page.evaluate(()=>{
    const s=window.__acceptance.scene(),f=s.facilities,e=s.encounter;e.energy.phase='berserk';
    const original=f.interaction;
    const run=kind=>{const n=f.interactables.find(n=>n.kind===kind);if(!n)throw Error('Missing '+kind);f.interaction=()=>n;f.interactNearest();return n;};
    run('power');run('shuttle');const lift=run('lift').lift;
    f.heat.reset();run('start');run('safety');
    const b=f.interactables.find(n=>n.kind==='dial'&&n.id==='B');
    s.place(s.player,b.x+45,b.y+100);f.aDone=true;f.qte={node:b,index:6,cycle:0,sequence:['A','D','A','D','D','A']};f.interaction=()=>b;f.updateControls(0);f.interaction=original;
    return {g:f.gDone,shuttle:f.shuttle.active,liftPhase:lift.phase,heat:f.heat.phase,b:f.bDone,turretPowered:f.turrets.some(t=>t.model.nativePower),gatePresent:s.arena.bindings.has(s.layout.gate.id),returnPlatforms:s.layout.platforms.filter(r=>r.requiresB).filter(r=>s.arena.bindings.has(r.id)).length};
   });
   assert.equal(report.restrictions.g,false);assert.equal(report.restrictions.shuttle,false);assert.equal(report.restrictions.liftPhase,'idle');
   assert.equal(report.restrictions.heat,'heating');assert.equal(report.restrictions.b,true);assert.equal(report.restrictions.turretPowered,true);
   assert.equal(report.restrictions.gatePresent,true);assert.equal(report.restrictions.returnPlatforms,0);
  });
  await step('fixture-rooftop-retreat-can-leave-world-before-victory',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.pressure.cancel('encounter ended');s.place(s.boss,20000,220);e.energy.enter('retreat','rooftop-fixture');e.handleEnergyEvents(e.energy.drainEvents());s.inspection=false;});
   await wait(()=>window.__acceptance.scene().boss.body.bottom<0,null,5000);
   report.rooftop=await page.evaluate(()=>{const s=window.__acceptance.scene();return {bottom:s.boss.body.bottom,collideWorldBounds:s.boss.body.collideWorldBounds,result:s.encounter.result,phase:s.encounter.energy.phase};});
   assert.equal(report.rooftop.collideWorldBounds,false);assert.equal(report.rooftop.result,null);assert.equal(report.rooftop.phase,'retreat');
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);
  await step('fixture-turret-real-E-mouse-fire-and-movement-lock',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),f=s.facilities,e=s.encounter,t=f.turrets[0];s.place(s.player,t.x,t.roof);s.place(s.boss,t.x+1850,t.roof-180);e.nextAttack=Infinity;e.stunUntil=Infinity;t.model.nativePower=true;t.model.state='friendly-idle';t.powerUntil=Infinity;});
   await frames(4);await page.locator('[data-combat]').click();await tap('e');
   await wait(()=>!!window.__acceptance.scene().facilities.playerTurret.active);
   const point=await page.evaluate(()=>{const s=window.__acceptance.scene(),b=s.boss.body.center,c=s.cameras.main;return {x:(b.x-c.worldView.x)*c.zoom,y:(b.y-c.worldView.y)*c.zoom};});
   await page.mouse.move(point.x,point.y);await frames(3);
   const x=(await read()).x;const start=(await read()).clock;
   await page.mouse.down();await page.keyboard.down('d');
   try{await wait(start=>window.__acceptance.read().clock>=start+1050,start,5000);}finally{await page.mouse.up();await page.keyboard.up('d');}
   report.turret=await page.evaluate(()=>{const s=window.__acceptance.scene(),t=s.facilities.playerTurret;return {x:s.player.body.center.x,fired:t.fired,hits:t.hits,lineVisible:t.line.visible,dotVisible:t.dot.visible,ray:t.ray,shots:s.encounter.audit.filter(a=>a.kind==='player-turret-shot').map(a=>a.at),multiplier:s.encounter.energy.drainMultiplier};});
   assert(Math.abs(report.turret.x-x)<2,'Player must stay still while operating');
   assert(report.turret.fired>=10&&report.turret.fired<=12,'One second of fire must produce 10Hz shots');
   for(let i=1;i<report.turret.shots.length;i++)assert(Math.abs(report.turret.shots[i]-report.turret.shots[i-1]-100)<55,'Shots must be evenly paced at 100ms');
   assert(report.turret.hits>0,'Mouse-aimed bullets must actually hit Boss');assert(report.turret.lineVisible&&report.turret.dotVisible);assert.equal(report.turret.multiplier,1,'Gun hits must not accelerate drain');
   await page.screenshot({path:path.join(out,'04-turret-aim-active.png')});
   await tap('e');assert.equal(await page.evaluate(()=>!!window.__acceptance.scene().facilities.playerTurret.active),false);
  });
  await step('fixture-real-hold-E-counterhijack-and-eight-second-expiry',async()=>{
   await page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,t=s.facilities.turrets[0],m=t.model;m.owner='boss';m.state='hijacked';m.phase='tracking';m.remaining=6;m.nativePower=false;m.countering=false;m.events.length=0;t.external=true;t.powerUntil=0;e.stunUntil=Infinity;e.nextAttack=Infinity;});
   const before=(await read()).clock;await page.keyboard.down('e');
   try{await wait(()=>!!window.__acceptance.scene().facilities.playerTurret.active,null,6000);}finally{await page.keyboard.up('e');}
   report.counter=await page.evaluate(()=>{const s=window.__acceptance.scene(),t=s.facilities.playerTurret.active;return {clock:s.encounter.clock,until:t.playerUntil,owner:t.model.owner};});
   assert(report.counter.clock-before>=1900,'Counterhijack must require real E hold for 2 seconds');assert.equal(report.counter.owner,'player');assert(Math.abs(report.counter.until-report.counter.clock-8000)<100);
   await page.screenshot({path:path.join(out,'counterhijack-active.png')});
   await wait(()=>!window.__acceptance.scene().facilities.playerTurret.active,null,14000);
   report.counterExpiry=await page.evaluate(()=>{const s=window.__acceptance.scene(),t=s.facilities.turrets[0];return {clock:s.encounter.clock,owner:t.model.owner,state:t.model.state,nativePower:t.model.nativePower};});
   assert(report.counterExpiry.clock>=report.counter.until);assert.equal(report.counterExpiry.owner,null);assert.equal(report.counterExpiry.state,'off');assert.equal(report.counterExpiry.nativePower,false);
  });
  if(!process.argv.includes('--fixtures-only')) {
  // Fresh game: fixture mutations above cannot affect the real-time lifecycle.
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1&debug=1&debugEnergySeconds=60`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);
  await step('real-enter-combat-and-M-pauses-energy',async()=>{
   assert.equal((await read()).energy.phase,'primary');
   assert.equal((await read()).energy.remaining,1);
   await page.locator('[data-combat]').click();
   await wait(()=>window.__acceptance.read().energy.remaining<.995);
   await tap('m');await wait(()=>window.__acceptance.read().overview);
   const before=await read();await frames(18);const after=await read();
   assert.equal(after.clock,before.clock);assert.equal(after.energy.remaining,before.energy.remaining);
   await tap('m');await wait(()=>!window.__acceptance.read().overview);
   report.lifecycleStart=await read();report.lifecycle=[];report.input=[];
  });
  let held=null,lastJump=-Infinity,lastParry=-Infinity, jumpSecondAt=Infinity;
  async function releaseMovement(){if(held){await page.keyboard.up(held);held=null;}}
  async function surviveUntil(target,timeout){
   const deadline=Date.now()+timeout;
   while(Date.now()<deadline){
    const s=await read();assert(s.hp>0&&s.result!=='defeat','Player died during actual-input lifecycle');
    if(s.energy.phase===target){await releaseMovement();return s;}
    assert(!s.result,'Victory must not appear before the retreat completes');
    // Keep movement inside the existing Cargo floor, reversing away from the boss.
    // These are player key events, not position/AI/health fixtures.
    let dir=s.x<1600?'d':s.x>5800?'a':s.bossX<s.x?'d':'a';
    if(dir!==held){await releaseMovement();held=dir;await page.keyboard.down(dir);report.input.push({clock:s.clock,key:dir,event:'down'});}
    if(s.clock-lastJump>1750&&s.grounded){await tap('Space');lastJump=s.clock;jumpSecondAt=s.clock+340;report.input.push({clock:s.clock,key:'Space'});}
    else if(s.clock>=jumpSecondAt){await tap('Space');jumpSecondAt=Infinity;report.input.push({clock:s.clock,key:'Space-second'});}
    if(s.clock-lastParry>520){await tap('f');lastParry=s.clock;}
    if(!report.lifecycle.length||s.clock-report.lifecycle.at(-1).clock>=1000)report.lifecycle.push(s);
    await frames(4);
   }
   throw Error('Timed out waiting for '+target+'; last state '+JSON.stringify(await read()));
  }
  await step('real-primary-drains-to-transition-without-HP-victory',async()=>{
   report.transition=await surviveUntil('transition',100000);
   assert.equal(report.transition.energy.remaining,0);assert.equal(report.transition.result,null);
   assert(report.transition.clock>=59000,'Primary debug duration must run in real game time');
  });
  await step('real-transition-enters-sixty-second-berserk',async()=>{
   report.berserk=await surviveUntil('berserk',12000);
   assert(report.berserk.clock-report.transition.clock>=2700);
   assert.equal(report.berserk.result,null);
  });
  await step('real-berserk-survival-enters-scan',async()=>{
   report.scan=await surviveUntil('scan',100000);
   assert(report.scan.clock-report.berserk.clock>=59000,'Berserk cannot be shortened by primary damage');
   assert.equal(report.scan.result,null);
  });
  await step('real-scan-then-retreat-still-not-victory',async()=>{
   await releaseMovement();
   await wait(()=>window.__acceptance.read().energy.phase==='retreat',null,15000);
   report.retreat=await read();assert.equal(report.retreat.result,null);
   assert(report.retreat.clock-report.scan.clock>=6500);
  });
  await step('real-retreat-completes-before-victory',async()=>{
   await wait(()=>window.__acceptance.read().result==='victory',null,20000);
   report.victory=await read();assert(report.victory.hp>0);
   assert(report.victory.clock-report.retreat.clock>=7500);
  });
  await step('real-R-resets-energy-and-result',async()=>{
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   const s=await read();assert.equal(s.result,null);assert.equal(s.energy.phase,'primary');assert.equal(s.energy.remaining,1);assert.equal(s.energy.drainMultiplier,1);assert.equal(s.hp,2000);
  });
  }else report.scope='Fixtures only: energy accounting, hot-zone cadence, route restrictions and real E/mouse turret operation. Full lifecycle intentionally not run in this invocation.';
  report.status='PASS';console.log(process.argv.includes('--fixtures-only')?'PASS Boss energy fixtures':'PASS Boss energy acceptance');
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
