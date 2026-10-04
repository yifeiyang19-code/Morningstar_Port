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
const out = path.join(root, 'artifacts/acceptance/boss-phantom', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Explicit existing-map position and isolated cast fixtures; all facing, movement, F/Space/M/R use real keys. Environment-hit fixture calls production damageBoss. No HP, damage, clock, camera or terrain overrides.'};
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
  const mainFile=path.join(root,'src','main.js'),source=sources.get(mainFile).toString('utf8'),marker='new Phaser.Game(config);';
  assert.equal(source.split(marker).length,2,'Acceptance hook marker changed');
  // Test-only response hook: the source file and its captured hash are unchanged.
  const hookedMain=Buffer.from(source.replace(marker,`const acceptanceGame = new Phaser.Game(config);
window.__acceptance = {
 scene: () => acceptanceGame.scene.getScene('FullPortScene'),
 read() {
  const s=this.scene(), b=s?.player?.body, f=s?.facilities, e=s?.encounter;
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-30)};
 }
};`));
  server=http.createServer((req,res)=>{
   let file;
   try { file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname)); } catch {res.writeHead(400).end();return;}
   if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
   if(file===root)file=path.join(root,'index.html');
   const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);};
   if(file===mainFile)send(null,hookedMain);else if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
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
  const cachedEngine=path.join(process.env.LOCALAPPDATA||'','Temp/morningstar-phaser-3.80.1.js');
  if(fs.existsSync(cachedEngine)){
   const bytes=fs.readFileSync(cachedEngine);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned Phaser cache version');
   report.engine={version:'3.80.1',sha256:crypto.createHash('sha256').update(bytes).digest('hex'),source:'Exact pinned CDN cache'};
   await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`,{waitUntil:'domcontentloaded',timeout:60000});
  await wait(()=>window.__acceptance?.read().ready,null,60000);
  const fixtureFloors=await page.evaluate(async()=>{const {FLOORS}=await import('./src/Systems/full-port/regions/shared.js');return {...FLOORS};});
  report.fixtureFloors=fixtureFloors;

  const castState=()=>page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,a=window.phantomCast;return {clock:e.clock,hp:e.hp,parries:e.parries,stunUntil:e.stunUntil,inView:e.canBossAttack(),active:e.pressure.arsenal.action?.kind,viewStopped:a?.viewStopped,strikes:a?.strikes.map(q=>({index:q.index,sx:q.sx,ex:q.ex,x:q.previous,feet:q.feet,hitY:q.hitY,facing:q.facing,released:q.released,hit:q.hit,done:q.done,warningFrame:q.warning?.frame?.name,warningAlpha:q.warning?.alpha,endedAt:q.endedAt,line:{count:q.warningLine.objects.length,alive:q.warningLine.objects.filter(o=>o.active).length,first:q.warningLine.objects[0]?{x:q.warningLine.objects[0].x,y:q.warningLine.objects[0].y,alpha:q.warningLine.objects[0].alpha,frame:q.warningLine.objects[0].frame.name,scale:q.warningLine.objects[0].scaleX,depth:q.warningLine.objects[0].depth}:null}})),p:{x:s.player.body.center.x,feet:s.player.body.bottom},logs:e.audit.filter(r=>r.at>=window.phantomStart)};});
  async function fresh(x=6500,feet=fixtureFloors.B2,bossOffset=400){
   await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   await page.evaluate(({x,feet,bossOffset})=>{const s=window.__acceptance.scene();s.place(s.player,x,feet);s.place(s.boss,x+bossOffset,feet);},{x,feet,bossOffset});
   await frames(6);await page.locator('[data-combat]').click();
   await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;e.nextAttack=Infinity;});
   await page.evaluate(()=>{const s=window.__acceptance.scene();window.phantomEvents=[];for(const name of ['phantom-release','phantom-pass-terrain','phantom-hit','phantom-parried'])s.events.on(name,data=>window.phantomEvents.push({kind:name,...data}));});
  }
  async function start(direction){
   await tap(direction==='right'?'d':'a');
   return page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter;e.nextAttack=Infinity;e.stunUntil=0;s.bossTraversal.phasing=false;if(!e.pressure.arsenal.start('slaughter'))throw Error('Phantom cast refused');window.phantomStart=e.clock;window.phantomCast=e.pressure.arsenal.action;window.phantomParries=e.parries;return {start:e.clock,hp:e.hp,dir:window.phantomCast.slashDir};});
  }
  async function ended(){await wait(()=>window.__acceptance.scene().encounter.audit.some(r=>r.kind==='arsenal-ended'&&r.attack==='slaughter'&&r.at>=window.phantomStart),null,16000);return castState();}
  async function visibleWarningPixels(name){
   const sample=await page.evaluate(()=>{const s=window.__acceptance.scene(),c=s.cameras.main,q=window.phantomCast.strikes[0],v=c.worldView;return {left:Math.max(20,(Math.min(q.sx,q.ex)-v.x)*c.zoom+6),right:Math.min(c.width-20,(Math.max(q.sx,q.ex)-v.x)*c.zoom-6),y:(q.hitY-v.y)*c.zoom};});
   const png=await page.screenshot({path:path.join(out,name)});
   const pixels=await page.evaluate(async({uri,sample})=>{
    const img=new Image();img.src=uri;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const context=canvas.getContext('2d');context.drawImage(img,0,0);const data=context.getImageData(0,0,img.width,img.height).data;
    let orange=0,total=0;for(let x=Math.ceil(sample.left);x<sample.right;x++){total++;for(let y=Math.floor(sample.y-7);y<=sample.y+7;y++){const i=(y*img.width+x)*4;if(data[i]>180&&data[i+1]>50&&data[i+1]<220&&data[i+2]<100){orange++;break;}}}
    return {orange,total,coverage:orange/total};
   },{uri:'data:image/png;base64,'+png.toString('base64'),sample});
   assert(pixels.total>1200&&pixels.coverage>.95,'actual rendered orange warning must cover the visible locked lane');return pixels;
  }
  await step('long-warning-fixed-lane-real-D-and-M',async()=>{
   await fresh();report.right=await start('right');await frames(4);
   const a=await castState(),q=a.strikes[0];assert(q.sx<a.p.x-1500&&q.ex>a.p.x+1500);assert(!q.released);assert(q.line.alive>60);assert.equal(q.line.first.x,Math.min(q.sx,q.ex));assert.equal(q.line.first.y,q.hitY);assert.equal(q.line.first.scale,25/12);assert.equal(q.line.first.depth,710);
   await page.keyboard.down('d');try{await wait(x=>window.__acceptance.read().x>x+100,a.p.x);}finally{await page.keyboard.up('d');}
   const moved=await castState();assert.equal(moved.strikes[0].sx,q.sx);assert.equal(moved.strikes[0].ex,q.ex);assert.equal(moved.strikes[0].feet,q.feet);
   await tap('m');const paused=await castState();await frames(10);const after=await castState();assert.equal(after.clock,paused.clock);assert.deepEqual(after.strikes,paused.strikes);await tap('m');
   await wait(()=>window.__acceptance.read().clock>=window.phantomStart+1050);const warning=await castState();assert(warning.hp>=report.right.hp);assert(!warning.strikes[0].released);assert(warning.strikes[0].line.first.alpha>.8);assert.equal(warning.strikes[0].line.first.x,q.line.first.x);assert.equal(warning.strikes[0].line.first.y,q.hitY);report.warning=warning;
   report.rightWarningPixels=await visibleWarningPixels('right-warning.png');
  });
  await step('six-flights-2100-real-F-and-540-budget',async()=>{
   await wait(()=>window.phantomCast.strikes[0].released);const a=await castState();assert.equal(a.strikes[0].line.alive,0);await frames(3);const b=await castState();assert(Math.abs((b.strikes[0].x-a.strikes[0].x)/(b.clock-a.clock)*1000-2100)<.1);
   await wait(()=>{const s=window.__acceptance.scene(),q=window.phantomCast.strikes[0],remaining=q.facing*(s.player.body.center.x-q.previous)-65;return q.released&&!q.hit&&remaining>100&&remaining<260;});
   await tap('f');await wait(()=>window.__acceptance.scene().encounter.parries>window.phantomParries);assert.equal((await castState()).active,'slaughter');assert.equal((await castState()).stunUntil,0);
   await page.screenshot({path:path.join(out,'parry-full-flight.png')});
   const done=await ended(),shots=done.logs.filter(r=>r.kind==='slash-strike');assert.equal(shots.length,6);for(let i=1;i<6;i++)assert(Math.abs(shots[i].at-shots[i-1].at-700)<55);
   assert(done.strikes.every(q=>q.done&&Math.abs(q.x-q.ex)<.001));assert(done.hp>=report.right.hp-540);report.rightResult=done;
   const observed=await page.evaluate(()=>window.phantomEvents);assert.equal(observed.filter(r=>r.kind==='phantom-release').length,6);assert.equal(observed.filter(r=>r.kind==='phantom-parried').length,1);assert.equal(observed.filter(r=>r.kind==='phantom-hit').length,5);assert(observed.filter(r=>r.kind==='phantom-hit').every(r=>r.amount===90));report.rightEvents=observed;
  });
  await step('left-mirror-full-crossing-and-six-single-hits',async()=>{
   await fresh();report.left=await start('left');await frames(4);const a=await castState();assert(a.strikes[0].sx>a.p.x+1500&&a.strikes[0].ex<a.p.x-1500);assert(a.strikes.every(q=>q.facing===-1));assert(a.strikes[0].line.alive>60);assert.equal(a.strikes[0].line.first.x,a.strikes[0].ex);await wait(()=>window.__acceptance.read().clock>=window.phantomStart+1050);report.leftWarningPixels=await visibleWarningPixels('left-warning.png');
   await wait(()=>window.phantomCast.strikes[0]?.released);await page.screenshot({path:path.join(out,'left-release.png')});
   const done=await ended();assert.equal(done.strikes.filter(q=>q.released).length,6);assert(done.strikes.every(q=>q.done&&q.hit&&Math.abs(q.x-q.ex)<.001));const hits=done.logs.filter(r=>r.kind==='player-hit'&&r.source==='Slaughter');assert.equal(hits.length,6);assert.equal(hits.reduce((n,r)=>n+r.amount,0),540);report.leftResult=done;
   assert.equal(done.logs.filter(r=>r.kind==='phantom-hit').length,6);assert.equal(done.logs.filter(r=>r.kind==='phantom-release').length,6);
  });
  await step('existing-cargo-terrain-never-stops-phantoms',async()=>{
   await fresh(3220,fixtureFloors.G,-400);await start('right');await frames(4);
   report.terrain=await page.evaluate(()=>{const s=window.__acceptance.scene(),q=window.phantomCast.strikes[0];return s.arena.solidRects.filter(r=>r[0]<q.ex&&r[0]+r[2]>q.sx&&r[1]<q.feet-8&&r[1]+r[3]>q.feet-s.boss.body.height).map(r=>[...r]);});assert(report.terrain.length>0,'fixture must contain actual obstructing cargo/structure');
   await wait(()=>window.phantomCast.strikes[0].released&&window.phantomCast.strikes[0].previous>window.__acceptance.scene().player.body.center.x+200);await page.screenshot({path:path.join(out,'terrain-flight.png')});
   const done=await ended();assert.equal(done.strikes.length,6);assert(done.strikes.every(q=>q.done&&Math.abs(q.x-q.ex)<.001));report.terrainResult=done;
   assert(done.logs.some(r=>r.kind==='phantom-pass-terrain'&&r.terrain.length===4&&Number.isFinite(r.x)&&Number.isFinite(r.y)),'actual cargo crossings emit subscribed terrain positions');report.terrainEvents=await page.evaluate(()=>window.phantomEvents.filter(r=>r.kind==='phantom-pass-terrain'));
  });
  await step('real-Space-evades-first-locked-flight',async()=>{
   await fresh();await start('right');await wait(()=>window.phantomCast.strikes[0]?.released);await tap('Space');
   await wait(feet=>window.__acceptance.scene().player.body.bottom<feet-108,fixtureFloors.B2);await page.screenshot({path:path.join(out,'jump-evade.png')});
   await wait(()=>window.phantomCast.strikes[0].previous>window.__acceptance.scene().player.body.center.x+180);assert.equal(await page.evaluate(()=>!!window.phantomCast.strikes[0].hit),false);report.jump=await castState();
  });
  await step('environment-stun-keeps-released-flight-moving',async()=>{
   await fresh();await start('right');await wait(()=>window.phantomCast.strikes[0]?.released);
   const before=await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;e.damageBoss(1,'验收：幻影施法者环境命中');return {clock:e.clock,x:window.phantomCast.strikes[0].previous,stunUntil:e.stunUntil};});assert((await castState()).strikes.every(q=>q.line.alive===0));
   await wait(at=>window.__acceptance.read().clock>=at+250,before.clock);const after=await castState();assert(after.clock<after.stunUntil);assert(after.strikes[0].x>before.x+400);assert(after.viewStopped);assert.equal(after.strikes.filter(q=>q.released).length,1);assert(after.strikes.slice(1).every(q=>q.done));
   const done=await ended();assert.equal(done.strikes[0].x,done.strikes[0].ex);assert(done.clock<done.stunUntil);assert.equal(await page.evaluate(()=>window.__acceptance.scene().boss.anims.currentAnim.key),'boss_hurt_anim');assert(await page.evaluate(()=>{const e=window.__acceptance.scene().encounter;return e.nextAttack>=e.stunUntil+400;}));report.interrupted=done;
  });
  await step('real-A-view-exit-retires-warning-keeps-flight',async()=>{
   await fresh(6500,fixtureFloors.B2,1800);await start('right');await wait(()=>window.phantomCast.strikes[0]?.released);const a=await castState();
   await page.keyboard.down('a');try{await wait(()=>!window.__acceptance.scene().encounter.canBossAttack());}finally{await page.keyboard.up('a');}await frames(3);
   const retired=await castState();assert(retired.viewStopped);assert.equal(retired.strikes.filter(q=>q.released).length,1);assert(retired.strikes.every(q=>q.line.alive===0));
   const done=await ended();assert.equal(done.strikes[0].x,done.strikes[0].ex);report.viewExit={before:a,retired,done};
  });
  await step('real-R-clears-phantoms-and-warnings',async()=>{
   await fresh();await start('right');await wait(()=>window.phantomCast.strikes[0]?.released);await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);assert.equal(await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.arsenal.action),null);assert.equal(await page.evaluate(()=>window.__acceptance.scene().children.list.filter(o=>/purple_melee_original|green_melee_original|purple_warning|green_warning|vfx-package:common.targeting:range-strip/.test(o.texture?.key||'')).length),0);
  });
  report.status='PASS';console.log('PASS Phantom screen crossing acceptance');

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

