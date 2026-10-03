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
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit B1/B2 arena and single skill fixture (other automatic casts disabled). Real D/Space avoidance and real double-tap Dash; screen-exit immediate fixed lock and scene-event handoff; no damage or clock override. Screenshots verify cue stages, not full-map traversal or AI balance.'};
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
  report.steps.push({name,status:'PASS',ms:Date.now()-start,state}); write(); console.log('PASS '+name); }catch(error){await page.keyboard.up('d');report.steps.push({name,status:'FAIL',failure:error.stack||String(error)});report.failedStep??=name;await page.screenshot({path:path.join(out,'FAIL-'+name+'.png')});write();console.error('FAIL '+name+': '+error.message);}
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



  async function fixture(feet,x=6500) {
   await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);
   await page.evaluate(({feet,x})=>{const s=window.__acceptance.scene();s.place(s.player,x,feet);s.place(s.boss,x-550,feet);s.encounter.nextAttack=Infinity;s.encounter.pressure.selectAttack=()=>false;window.__scavengerEvents=[];window.__dashHealth=[];s.events.on('postupdate',()=>{if(s.playerController.directionalDash.isDashing)window.__dashHealth.push({at:s.encounter.clock,hp:s.encounter.hp});});s.events.on('scavenger-vfx',data=>window.__scavengerEvents.push(JSON.parse(JSON.stringify(data))));},{feet,x});
   await frames(5);await page.locator('[data-combat]').click();
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.start('scavenger')),true);
  }
  async function age(ms){await wait(ms=>{const s=window.__acceptance.scene(),a=s.encounter.pressure.skills.action;return a&&s.encounter.clock-a.at>=ms;},ms);}
  async function capture(name){await page.screenshot({path:path.join(out,name+'.png')});}
  const visual=()=>page.evaluate(()=>{
   const s=window.__acceptance.scene(),p=s.scavengerPresentation,a=s.encounter.pressure.skills.action,t=p?.scavengerTargeting;
   return {clock:s.encounter.clock,metrics:p?{...p.metrics}:null,muzzle:p?.scavengerCall.muzzleAt(4),signalOrigin:a?.cue?.signalOrigin,targetPhase:t?.state?.phase,targetVisible:!!t?.reticle?.visible,legacyMarkers:a?.cue?.markers?.map(o=>o.visible),legacyLabel:a?.cue?.label?.visible,lightning:[...(p?.scavengerLightning.casts.values()||[])].map(e=>({phase:e.phase,at:e.at,sprites:e.sprites.map(o=>({id:o.id,visible:o.sprite.visible,frame:o.sprite.frame.name,cropped:o.sprite.isCropped}))}))};
  });
  const vfx=()=>page.evaluate(()=>window.__scavengerEvents);
  const action=()=>page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.skills.action;return a?{playerX:window.__acceptance.scene().player.body.center.x,x:a.x,y:a.y,at:a.at,phase:a.phase,stage:a.stage,lockedAt:a.lockedAt,lockMs:a.lockMs,releasedAt:a.releasedAt}:null;});
  await step('B2-handoff-order-lock-duration-fall-and-real-dash',async()=>{
   await fixture(7808);const initialHp=(await read()).hp;
   await age(100);await capture('01-call');
   await age(550);report.launchVisual=await visual();assert.deepEqual(report.launchVisual.metrics,{calls:1,launches:1,impacts:0});assert(Math.hypot(report.launchVisual.muzzle.x-report.launchVisual.signalOrigin.x,report.launchVisual.muzzle.y-report.launchVisual.signalOrigin.y)<1,'Signal starts at raised-arm muzzle');await capture('02-signal');
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.phase==='locked');
   const locked=await action();assert.equal(locked.lockMs,1300,'Unlearned default locks for 1300ms');await capture('03-locked-warning');
      report.lockVisual=await visual();assert.equal(report.lockVisual.targetPhase,'lock');assert(report.lockVisual.targetVisible);assert(report.lockVisual.legacyMarkers.length>0&&report.lockVisual.legacyMarkers.every(v=>!v),'Legacy markers hidden while new targeting is shown');assert.equal(report.lockVisual.legacyLabel,false);
   await tap('m');const paused=await visual();await frames(12);assert.deepEqual(await visual(),paused,'M freezes effect phase and frame together with encounter clock');await tap('m');
   assert((await read()).hp>=initialHp,'Warning cannot cause damage');
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.stage==='falling');
   const falling=await action();assert(falling.releasedAt-locked.lockedAt>=1300,'Full locked warning must finish before falling');
   assert((await read()).hp>=initialHp,'Falling start cannot cause damage');report.fallVisual=await visual();assert.equal(report.fallVisual.metrics.impacts,0);assert.equal(report.fallVisual.lightning[0].phase,'fall');assert.equal(report.fallVisual.lightning[0].sprites.length,3);assert(report.fallVisual.lightning[0].sprites.every(s=>s.cropped&&Number(s.frame)<2),'All three lightning layers use cropped lead-in before actual impact');await capture('04-falling');
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length>0);report.impactVisual=await visual();assert.deepEqual(report.impactVisual.metrics,{calls:1,launches:1,impacts:1});assert.equal(report.impactVisual.lightning[0].phase,'impact');assert(report.impactVisual.lightning[0].sprites.every(s=>!s.cropped&&Number(s.frame)>=2),'Lightning peak follows the authoritative impact event');await capture('05-impact-field');
   const impact=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.find(e=>e.kind==='scavenger-impact'));
   assert(impact.at-falling.releasedAt>=450,'Full 450ms fall precedes impact');
   assert(impact.at-falling.releasedAt<550,'Fall timing must not drift to the old 800ms');
   assert((await read()).hp<initialHp,'Stationary player actually receives impact damage');
   // A real double-tap D crosses the live field. Damage and HP remain unmodified.
   await tap('d');const dashBefore=await read();await page.keyboard.down('d');
   await wait(()=>window.__scavengerEvents.some(e=>e.type==='player-dash'),null,3000);
   await frames(12);await page.keyboard.up('d');const dashAfter=await read();
   const dashHealth=await page.evaluate(()=>window.__dashHealth);assert(dashHealth.length>=2,'Observed actual Dash frames');for(let i=1;i<dashHealth.length;i++)assert(dashHealth[i].hp>=dashHealth[i-1].hp,'Live Dash frames cannot lose HP');
   report.stationary={locked,falling,impact,dashBefore,dashAfter,dashHealth,vfx:await vfx()};
  });
  await step('B1-darkness-exit-lock-fixed-and-real-escape',async()=>{
   await fixture(7040);const before=await read();
   await age(550);await page.keyboard.down('d');
   const search=await action();await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.phase==='locked');
   const locked=await action();assert(locked.x>before.x+100,'Real D movement carries the searching landing point away from the initial target');assert(Math.abs(locked.x-locked.playerX)<30,'Search settles onto the current player position, not the original position');
   await capture('06-B1-dark-locked-warning');
   await frames(12);const afterLock=await action();assert.equal(afterLock.x,locked.x,'Locked landing must not chase subsequent movement');
   assert((await read()).x>locked.x+30,'Player really moved after lock');
   assert.equal(await page.evaluate(()=>!!window.__acceptance.scene().scavengerPresentation.scavengerAftermath.sky),false,'No cloud during locking');await capture('08-no-cloud-fixed-lock');
   await tap('Space');await wait(x=>window.__acceptance.read().x>x+650,locked.x,7000);
   await page.keyboard.up('d');await capture('07-real-key-escape');
   await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='scavenger-impact'));
   const impact=await page.evaluate(()=>window.__acceptance.scene().encounter.audit.find(r=>r.kind==='scavenger-impact'));
   await wait(at=>window.__acceptance.read().clock>=at+6100,impact.at,15000);
   report.escape={state:await read(),search,locked,afterLock,impact,vfx:await vfx()};
   assert(report.escape.state.hp>=before.hp,'Real movement avoids locked impact and electric field');
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length),0,'Electric surface ends after six seconds');
  });
  await step('scene-vfx-payload-and-expiry-contract',async()=>{
   const events=report.escape.vfx;
   const required=['call','launch','search-start','lock','fall','impact','field-start','field-end'];let previous=-Infinity;
   for(const type of required){const e=events.find(e=>e.type===type);assert(e,'Missing VFX event '+type);assert(e.at>=previous,'VFX order '+type);previous=e.at;assert(e.castId);assert(Number.isFinite(e.x)&&Number.isFinite(e.y),'Finite landing '+type);}
   const locked=events.find(e=>e.type==='lock'),end=events.find(e=>e.type==='field-end'),start=events.find(e=>e.type==='field-start');
   assert(events.some(e=>e.type==='field-update'),'Field handoff retained');const launch=events.find(e=>e.type==='launch');assert(locked.at-launch.at>=500&&locked.at-launch.at<550,'Screen exit immediately locks after actual 500ms flight');assert.equal(events.find(e=>e.type==='search-start').at,locked.at,'No extra search delay');assert.equal(locked.width,900,'Contour budget is fixed at 900 regardless of learning');
   assert(locked.surface&&locked.span,'Lock exports surface and complete field extent');assert(locked.span.right>locked.span.left);
   assert(end.at-start.at>=6000&&end.at-start.at<6100,'Six-second expiry reflected in event contract');assert.equal(end.reason,'expired');
   assert(report.stationary.vfx.some(e=>e.type==='player-dash'),'Actual Dash emits VFX cue');
   report.contract={required,fieldDuration:end.at-start.at,lockSpan:locked.span};
  });
  for(const [name,x,feet] of [['Cargo-crate',4772,4480],['Cargo-west-ramp',1800,5920]])await step(name+'-contour-and-real-move',async()=>{
   await fixture(feet,x);await wait(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length>0);await frames(35);
   const field=await page.evaluate(()=>{const s=window.__acceptance.scene(),f=s.encounter.pressure.skills.fields[0];return {contour:f.contour,legacy:f.sprites.length,ramp:!!f.ramp};});
   assert(field.contour.length<=900.01&&field.contour.length>0);assert(field.contour.leftLength<=450.01&&field.contour.rightLength<=450.01);assert.equal(field.legacy,0,'Dedicated renderer creates no legacy electric fallback');
   if(name==='Cargo-crate')assert(field.contour.segments.some(e=>Math.abs(e.x2-e.x1)<.01&&Math.abs(e.y2-e.y1)>10),'Cargo electricity wraps crate walls');else assert(field.ramp&&field.contour.segments.some(e=>Math.abs(e.x2-e.x1)>10&&Math.abs(e.y2-e.y1)>10),'Real ramp uses contour');
   await capture(name+'-new-current');const before=await read();await page.keyboard.down('d');await tap('Space');await wait(x=>window.__acceptance.read().x>x+200,before.x,7000);await page.keyboard.up('d');report[name]={field,after:await read()};
  });
  await step('R-destroys-active-presentation-and-resets-metrics',async()=>{
   await fixture(7808);await age(550);await page.evaluate(()=>{window.__oldPresentation=window.__acceptance.scene().scavengerPresentation;});
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   report.retry=await page.evaluate(()=>{const old=window.__oldPresentation,p=window.__acceptance.scene().scavengerPresentation;return {oldDead:old.dead,oldEffects:old.effects.length,oldActor:!!old.scavengerCall.actor,oldTarget:!!old.scavengerTargeting.state,oldLightning:old.scavengerLightning.casts.size,metrics:{...p.metrics}};});
   assert.deepEqual(report.retry,{oldDead:true,oldEffects:0,oldActor:false,oldTarget:false,oldLightning:0,metrics:{calls:0,launches:0,impacts:0}});
  });
  if(report.steps.some(s=>s.status!=='PASS'))throw new Error('One or more cue checks failed');
  report.status='PASS';console.log('PASS scavenger cue acceptance');
 }catch(error){report.failedStep??=current;report.failure=error.stack||String(error);process.exitCode=1;console.error('FAIL '+current+': '+error.message);if(page)try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch{}}
 finally{if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch{}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
