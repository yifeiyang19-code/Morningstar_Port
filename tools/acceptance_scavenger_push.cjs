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
const out = path.join(root, 'artifacts/acceptance/scavenger-push', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit B1/B2 arena and single skill fixture (other automatic casts disabled). Real D/Space avoidance and real double-tap Dash; screen-exit immediate fixed lock and scene-event handoff; no damage or clock override. Screenshots verify cue stages, not full-map traversal or AI balance.'};
const sources=new Map();
function snapshot(dir) { for(const item of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,item.name);if(item.isDirectory())snapshot(p);else if(/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));} }
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let collectState;let browser, context, page, server, current='setup';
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
  report.steps.push({name,status:'PASS',ms:Date.now()-start,state}); write(); console.log('PASS '+name); }catch(error){await page.keyboard.up('d');report.steps.push({name,status:'FAIL',failure:error.stack||String(error)});report.failedStep??=name;await page.screenshot({path:path.join(out,'FAIL-'+name+'.png')});write();console.error('FAIL '+name+': '+error.message);throw error;}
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
  await new Promise(resolve=>server.listen(8003,'127.0.0.1',resolve));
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
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&area=cargo&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);



  report.scope='Cargo / east underground region spawns; every player movement, jump, Dash and crate translation uses real keys and production physics. Single scavenger cast and stationary Boss fixture isolate the combination; Boss-only placement; no player/crate position, health, clock or geometry overrides.';
  async function hold(key, predicate, arg, timeout=8000){await page.keyboard.down(key);try{await wait(predicate,arg,timeout);}finally{await page.keyboard.up(key);}}
  const state=()=>page.evaluate(()=>{
   const s=window.__acceptance.scene(),p=s.player.body,f=s.encounter.pressure.skills.fields[0],v=f&&s.scavengerPresentation.scavengerAftermath.fields.get(f.id),b=s.crateSprites.find(b=>b.id===window.__pushBox);
   return {clock:s.encounter.clock,hp:s.encounter.hp,player:{x:p.center.x,y:p.bottom,left:p.left,right:p.right,vy:p.velocity.y,grounded:p.blocked.down||p.touching.down,dash:s.playerController.directionalDash.isDashing},box:b&&{id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,values:[...b.values]},field:f&&{id:f.id,anchorBox:f.rect===b?.values,origin:f.contour?.origin,contour:f.contour,until:f.until,legacy:f.sprites.length},vfx:v&&{x:v.x,y:v.y,contour:v.contour,tiles:[...v.contourFx.pool.values()].flat().filter(o=>o.visible).map(o=>({x:o.x,y:o.y,frame:o.frame.name}))},dashSamples:window.__pushSamples.filter(o=>o.dash),hurts:s.encounter.audit.filter(e=>e.kind==='player-hurt')};
  });
  collectState=state;async function fresh(area='cargo'){
   await page.goto(`http://127.0.0.1:8003/?scene=rework&area=${area}&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);await frames(5);
   await page.evaluate(area=>{
    const s=window.__acceptance.scene();window.__pushBox=s.crateSprites.find(b=>b.loose&&b.x===(area==='cargo'?3490:24200)).id;
    window.__pushEvents=[];window.__pushSamples=[];s.events.on('scavenger-vfx',d=>window.__pushEvents.push(JSON.parse(JSON.stringify(d))));
    s.events.on('postupdate',()=>{const f=s.encounter.pressure.skills.fields[0],b=s.crateSprites.find(b=>b.id===window.__pushBox);window.__pushSamples.push({at:s.encounter.clock,hp:s.encounter.hp,dash:s.playerController.directionalDash.isDashing,x:s.player.body.center.x,boxX:b.x,fieldX:f?.contour?.origin.x});});
    s.place(s.boss,area==='cargo'?2800:25000,area==='cargo'?6272:7808);s.bossTraversal.phasing=false;s.encounter.nextAttack=Infinity;s.encounter.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
   },area);
   assert.equal((await read()).x,area==='cargo'?3330:29900,'Use actual region entry, not test teleport');
  }
  async function cast(){await page.locator('[data-combat]').click();assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.skills.start('scavenger')),true);}
  async function field(){await wait(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length===1);await frames(22);}
  function common(s){assert(s.field?.contour?.length>0);assert(s.field.contour.length<=900.01);assert(s.field.contour.leftLength<=450.01&&s.field.contour.rightLength<=450.01);assert.equal(s.field.legacy,0);assert(s.vfx?.tiles.length>0,'Visible dedicated contour artwork');assert.deepEqual(s.vfx.contour,s.field.contour,'Visuals use current authoritative geometry');}
  await step('ground-field-real-D-push-rebuilds-box-outline',async()=>{
   await fresh();await hold('d',()=>{const s=window.__acceptance.scene(),b=s.crateSprites.find(b=>b.id===window.__pushBox);return s.player.body.right>=b.x-3;});
   const start=await state();await cast();await field();const before=await state();common(before);assert.equal(before.field.anchorBox,false,'Ground anchor remains ground while nearby box moves');
   await hold('d',x=>window.__acceptance.scene().crateSprites.find(b=>b.id===window.__pushBox).x>=x+15,before.box.x,5000);await frames(2);
   const after=await state();common(after);assert(after.box.x-before.box.x>=15,'Production D push moves actual crate');assert.equal(after.field.origin.x,before.field.origin.x,'Ground anchor does not slide with adjacent crate');
   assert(after.field.contour.segments.some(s=>Math.abs(s.x1-after.box.x)<.01&&Math.abs(s.x2-after.box.x)<.01),'Electric side follows new crate wall');
   assert(!after.field.contour.segments.some(s=>Math.abs(s.x1-before.box.x)<.01&&Math.abs(s.x2-before.box.x)<.01),'Old wall has no ghost electric segment');
   await page.screenshot({path:path.join(out,'cargo-after-real-push.png')});
   const hp=(await read()).hp;await wait(h=>window.__acceptance.scene().encounter.hp<h-5,hp,1200);report.groundContactDamage={before:hp,after:(await read()).hp};
   await tap('a');await page.keyboard.down('a');try{await wait(()=>window.__acceptance.scene().playerController.directionalDash.isDashing,null,2000);await frames(16);}finally{await page.keyboard.up('a');}
   const escaped=await state();assert(escaped.player.x<after.player.x-250,'Real double-tap A escapes');assert(escaped.dashSamples.length>=4);for(let i=1;i<escaped.dashSamples.length;i++)assert(escaped.dashSamples[i].hp>=escaped.dashSamples[i-1].hp,'Dash is immune to live electric field');
   // Dash immunity ends when Dash ends: finish walking beyond the electric path.
   await hold('a',x=>window.__acceptance.scene().player.body.right<x,after.field.origin.x-470,3000);
   const safe=await state();await wait(at=>window.__acceptance.read().clock>=at+550,safe.clock);assert((await read()).hp>=safe.hp,'No old-position damage after actually leaving the contour');
   report.ground={start,before,after,escaped,safe};
  });
  await step('box-top-real-Space-route-and-fixed-lock',async()=>{
   await fresh('underEast');await hold('a',()=>{const s=window.__acceptance.scene(),b=s.crateSprites.find(b=>b.id===window.__pushBox);return s.player.body.left<=b.x+b.w+3;},null,30000);report.undergroundWalk=await state();await frames(20);await tap('Space');await page.keyboard.down('a');try{await wait(()=>window.__acceptance.scene().player.body.center.x<=24540,null,5000);}finally{await page.keyboard.up('a');}
   await wait(()=>{const s=window.__acceptance.scene(),b=s.crateSprites.find(b=>b.id===window.__pushBox);return Math.abs(s.player.body.bottom-b.y)<3&&(s.player.body.blocked.down||s.player.body.touching.down);},null,5000);
   const top=await state();report.topAttempt=top;assert(top.box.x<=24200&&top.box.x>24197,'Approaching/jumping only permits physical contact push, no test relocation');assert(top.player.x>top.box.x&&top.player.x<top.box.x+top.box.w);
   await cast();await wait(()=>window.__acceptance.scene().encounter.pressure.skills.action?.phase==='locked');
   report.topRoute={top,lock:await page.evaluate(()=>{const a=window.__acceptance.scene().encounter.pressure.skills.action;return {x:a.x,y:a.y,at:a.lockedAt};})};
   await field();const before=await state();common(before);assert(before.field.anchorBox,'Real player standing on box produces box-anchored discharge');report.boxBefore=before;
  });
  await step('live-box-field-real-jump-off-and-A-push-follow',async()=>{
   // Jump right off the actual box, land beside it, then push it using A.
   const before=await state();await page.keyboard.down('d');try{await tap('Space');await wait(x=>window.__acceptance.scene().player.body.left>x+5,before.box.x+before.box.w,4000);}finally{await page.keyboard.up('d');}
   await wait(()=>{const p=window.__acceptance.scene().player.body;return Math.abs(p.bottom-7808)<3&&(p.blocked.down||p.touching.down);},null,4000);
   await hold('a',x=>window.__acceptance.scene().crateSprites.find(b=>b.id===window.__pushBox).x<=x-70,before.box.x,3000);await frames(2);
   const after=await state();common(after);assert(after.field.anchorBox);const moved=after.box.x-before.box.x;assert(moved<=-70);assert(Math.abs(after.field.origin.x-before.field.origin.x-moved)<.01,'Field translates by actual pushed box displacement');assert(Math.abs(after.vfx.x-after.field.origin.x)<.01,'Artwork remains on moved box');assert.equal(after.field.until,before.field.until,'Pushing cannot refresh six-second duration');
   report.boxAfter=after;
   await page.screenshot({path:path.join(out,'box-after-real-push.png')});
   await tap('d');await page.keyboard.down('d');try{await wait(()=>window.__acceptance.scene().playerController.directionalDash.isDashing,null,2000);await frames(16);}finally{await page.keyboard.up('d');}
   const escaped=await state();assert(escaped.player.x>after.player.x+250);assert(escaped.dashSamples.length>=4);for(let i=1;i<escaped.dashSamples.length;i++)assert(escaped.dashSamples[i].hp>=escaped.dashSamples[i-1].hp,'Actual Dash frames cannot lose electric-field HP');report.boxEscape=escaped;
   await wait(at=>window.__acceptance.read().clock>=at+550,escaped.clock);assert((await read()).hp>=escaped.hp,'No damage at vacated box position after Dash exit');
  });
  await step('six-second-end-and-no-old-electric-fallback',async()=>{
   await wait(()=>window.__acceptance.scene().encounter.pressure.skills.fields.length===0,null,9000);
   const events=await page.evaluate(()=>window.__pushEvents),start=events.find(e=>e.type==='field-start'),end=events.find(e=>e.type==='field-end');assert(start&&end);assert.equal(end.reason,'expired');assert(end.at-start.at>=6000&&end.at-start.at<6150);report.boxEvents=events;report.boxSamples=await page.evaluate(()=>window.__pushSamples);
   const v=await page.evaluate(()=>{const s=window.__acceptance.scene();return {legacy:s.encounter.pressure.skills.fields.flatMap(f=>f.sprites).length,visible:[...s.scavengerPresentation.scavengerAftermath.fields.values()].flatMap(f=>[...f.contourFx.pool.values()].flat()).filter(o=>o.visible).length};});assert.deepEqual(v,{legacy:0,visible:0});
  });
  await step('real-R-restores-crate-and-cleans-effects',async()=>{await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);const s=await page.evaluate(()=>{const s=window.__acceptance.scene();return {hp:s.encounter.hp,x:s.crateSprites.find(b=>b.loose&&b.cluster==='cargo'&&b.y+b.h===6272).x,fields:s.encounter.pressure.skills.fields.length,vfx:s.scavengerPresentation.scavengerAftermath.fields.size};});assert.deepEqual(s,{hp:2000,x:3490,fields:0,vfx:0});});
  report.status='PASS';console.log('PASS real scavenger push acceptance');
 }catch(error){report.failedStep??=current;report.failure=error.stack||String(error);process.exitCode=1;console.error('FAIL '+current+': '+error.message);if(page)try{report.failureState=await collectState();}catch{}if(page)try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch{}}
 finally{if(page)for(const key of ['a','d','Space'])try{await page.keyboard.up(key);}catch{}if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch{}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
