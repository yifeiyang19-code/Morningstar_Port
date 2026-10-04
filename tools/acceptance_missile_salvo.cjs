// Formal FullPortScene / original missile mechanics. Only initial actor positions
// and AI scheduling are isolated; inputs and projectile/Parry/damage clocks are real.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/acceptance/missile-salvo',new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(out,{recursive:true});
const report={status:'FAIL',started:new Date().toISOString(),scope:'Original formal-scene missile salvo; initial flat-room fixtures, isolated AI selection, real D/F/M/R. No HP, cooldown, damage, world-time or flight overrides. Fixture is not map route verification.',steps:[],errors:[],console:[],fixtures:[]};
const sources=new Map();
function snapshot(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())snapshot(file);else if(/\.(js|json)$/.test(file))sources.set(file,fs.readFileSync(file));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
report.scriptHash=crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
const lock=process.env.MORNINGSTAR_BROWSER_LOCK||'C:\\Morningstar_Port\\tmp\\handoff\\mail\\browser.lock';
const reuseToken=process.argv.find(a=>a.startsWith('--reuse-browser-lock='))?.split('=')[1];
const lockToken=reuseToken||crypto.randomUUID(),holdLock=process.argv.includes('--hold-browser-lock');let lockText;
let ownsLock=false,browser,context,page,server,video,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__salvoRead());
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2){const frame=(await read()).frame;await wait(f=>window.__salvoRead().frame>=f,frame+n);}
async function tap(key){await page.keyboard.down(key);await frames(2);await page.keyboard.up(key);await frames(1);}
async function step(name,fn){current=name;console.log('RUN '+name);const began=Date.now();await fn();assert.deepEqual(report.errors,[],'Browser/runtime/resource errors');const screenshot=`${String(report.steps.length+1).padStart(2,'0')}-${name}.png`;await page.screenshot({path:path.join(out,screenshot)});report.steps.push({name,status:'PASS',ms:Date.now()-began,screenshot,state:await read()});write();console.log('PASS '+name);}
function playwright(){try{return require('playwright');}catch{const file=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');return createRequire(file)('playwright');}}
async function acquireLock(){
 if(reuseToken){lockText=fs.readFileSync(lock,'utf8');assert(lockText.startsWith('boss-core\n')&&lockText.includes(`nonce=${reuseToken}\n`),'Explicit reuse must match this boss-core window nonce');ownsLock=true;report.browserLock={file:lock,owner:'boss-core',token:lockToken,lockText,reused:true};return;}
 const attempt=()=>{try{lockText=`boss-core\nstarted=${new Date().toISOString()}\npurpose=missile salvo live verification\nnonce=${lockToken}\n`;fs.writeFileSync(lock,lockText,{flag:'wx'});ownsLock=true;report.browserLock={file:lock,owner:'boss-core',token:lockToken,lockText};return true;}catch(error){if(error.code!=='EEXIST')throw error;return false;}};
 if(attempt())return;
 console.log('Browser occupied: '+fs.readFileSync(lock,'utf8').trim());
 // First honor the shared one-minute backoff. Then observe the actual release,
 // rather than repeatedly missing short empty windows between other agents.
 await new Promise(r=>setTimeout(r,60000));if(attempt())return;
 await new Promise((resolve,reject)=>{
  let watcher,timer,done=false;
  const finish=error=>{if(done)return;done=true;watcher?.close();clearTimeout(timer);if(error)reject(error);else resolve();};
  const released=()=>{try{if(!fs.existsSync(lock)&&attempt())finish();}catch(error){finish(error);}};
  watcher=fs.watch(path.dirname(lock),(event,name)=>{if(String(name)==='browser.lock')released();});
  timer=setTimeout(()=>finish(Error('Shared browser remained occupied; no browser started.')),12*60000);
  released();
 });
}
function releaseLock(){if(ownsLock&&fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===lockText)fs.unlinkSync(lock);ownsLock=false;}
const mainFile=path.join(root,'src/main.js'),marker='new Phaser.Game(config);',mainSource=sources.get(mainFile).toString('utf8');
assert.equal(mainSource.split(marker).length,2,'Game handle test-hook marker changed');
const hookedMain=Buffer.from(mainSource.replace(marker,'window.__salvoGame = new Phaser.Game(config);'));
(async()=>{
 try{
  await acquireLock();
  server=http.createServer((req,res)=>{
   let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
   if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');
   const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(error,bytes)=>{if(error){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);};
   if(file===mainFile)send(null,hookedMain);else if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));report.testUrl=`http://127.0.0.1:${server.address().port}`;
  const {chromium}=playwright();browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:1920,height:1080}}});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});report.videoStarted=Date.now();page=await context.newPage();video=page.video();
  page.on('pageerror',e=>report.errors.push(e.stack||String(e)));page.on('console',m=>{report.console.push({type:m.type(),text:m.text()});if(m.type()==='error')report.errors.push(m.text());});
  page.on('requestfailed',r=>report.errors.push(`${r.url()}: ${r.failure()?.errorText}`));page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
  const engine=path.join(process.env.LOCALAPPDATA,'Temp/morningstar-phaser-3.80.1.js'),bytes=fs.readFileSync(engine);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned engine cache version');
  report.engine={version:'3.80.1',source:engine,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
  await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:bytes}));
  async function fresh(mirrored=false){
   for(const k of ['a','d','f','m','r','q','e','Space'])await page.keyboard.up(k);
   await page.goto(`${report.testUrl}/?scene=rework&area=underEast&combatLog=1`,{waitUntil:'domcontentloaded',timeout:60000});
   await wait(()=>window.__salvoGame?.scene.getScene('FullPortScene')?.ready,null,60000);
   const fixture=await page.evaluate(async mirrored=>{
    window.__salvoScene=()=>window.__salvoGame.scene.getScene('FullPortScene');
    const s=window.__salvoScene(),e=s.encounter,{FLOORS}=await import('./src/Systems/full-port/regions/shared.js');
    e.pressure.cancel('inspection');s.place(s.player,mirrored?29900:31100,FLOORS.B2);s.place(s.boss,mirrored?31100:29900,FLOORS.B2);
    e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
    window.__salvoShots=[];window.__salvoSamples=[];window.__salvoMonitor=[];window.__salvoDamage=[];
    const log=e.log.bind(e);e.log=(kind,data={})=>{
     if(kind==='missile-fired'){
      const b=s.boss,a=e.pressure.arsenal.action,m=a.missiles.at(-1);
      const flash=e.pressure.arsenal.missileFx.findLast(f=>f.at===e.clock&&f.life===90);
      window.__salvoShots.push({at:e.clock,age:e.clock-a.at,...JSON.parse(JSON.stringify(data)),sprite:{x:b.x,y:b.y,originX:b.originX,originY:b.originY,displayOriginX:b.displayOriginX,displayOriginY:b.displayOriginY,scaleX:b.scaleX,scaleY:b.scaleY,flipX:b.flipX,flipY:b.flipY,rotation:b.rotation,frame:Number(b.frame.name),width:b.frame.realWidth,height:b.frame.realHeight,texture:b.texture.key},projectile:{x:m.x,y:m.y,angle:m.angle},flash:flash?{x:flash.sprite.x,y:flash.sprite.y}:null});
     }
     if(kind==='player-hit')window.__salvoDamage.push({at:e.clock,...data});return log(kind,data);
    };
    window.__salvoRead=()=>{
     const s=window.__salvoScene();
     // R tears down old display bodies and clocks before the new create() runs.
     // Keep waiting on real loop frames; never read destroyed gameplay objects.
     if(!s?.ready||!s.clocks||!s.player?.body||!s.boss?.body||!s.encounter)return {ready:false,frame:window.__salvoGame.loop.frame,inspection:s?.inspection};
     const e=s.encounter,a=e.pressure.arsenal.action,p=s.player.body,b=s.boss.body;
     return {ready:s.ready,frame:window.__salvoGame.loop.frame,worldMs:e.clock,uiMs:s.clocks.uiNow,hp:e.hp,parries:e.parries,inspection:s.inspection,overview:s.overviewOpen,result:e.result,
      player:{x:p.center.x,y:p.center.y,feet:p.bottom,vx:p.velocity.x,grounded:!!(p.blocked.down||p.touching.down)},boss:{x:b.center.x,y:b.center.y,feet:b.bottom,spriteX:s.boss.x,spriteY:s.boss.y},
      cast:a?{id:a.castId,kind:a.kind,age:e.clock-a.at,fired:a.fired,stage:a.stage,missiles:a.missiles.filter(m=>!m.done).map(m=>({index:m.index,x:m.x,y:m.y,angle:m.angle,locked:m.locked,travel:m.travel,age:e.clock-m.at}))}:null,fx:e.pressure.arsenal.missileFx.length,logs:e.audit.slice(-50)};
    };
    s.events.on('postupdate',()=>{const r=window.__salvoRead();if(window.__salvoSamples.length<1400)window.__salvoSamples.push(r);const w=e.pressure.arsenal.action?.targetWindow;if(w)window.__salvoMonitor.push({worldMs:e.clock,age:r.cast.age,phase:w.phase,x:w.frame.x,y:w.frame.y,rx:w.reticle.x,ry:w.reticle.y,sy:w.scan.y,alpha:w.reticle.alpha});});
    return {type:'initial-actor-positions-isolated-AI',mirrored,playerX:mirrored?29900:31100,bossX:mirrored?31100:29900,feet:FLOORS.B2,routeVerification:false};
   },mirrored);
   report.fixtures.push(fixture);await page.locator('[data-combat]').click();await page.evaluate(()=>window.__salvoScene().panel.style.display='none');
   await wait(()=>{const s=window.__salvoScene(),r=window.__salvoRead();return !r.inspection&&r.player.grounded&&s.bossTraversal.hasGroundSupport()&&!s.bossTraversal.blocked(r.boss.x,r.boss.y)&&s.encounter.canBossAttack();});await frames(2);
  }
  async function cast(){report.castVideoStart??=(Date.now()-report.videoStarted)/1000;return page.evaluate(()=>{const s=window.__salvoScene();if(!s.encounter.pressure.arsenal.start('missiles'))throw Error('Original salvo refused');window.__salvoCastId=s.encounter.pressure.arsenal.action.castId;return window.__salvoRead();});}
  async function detail(){return page.evaluate(()=>({state:window.__salvoRead(),shots:window.__salvoShots,samples:window.__salvoSamples,monitor:window.__salvoMonitor,damage:window.__salvoDamage,audit:window.__salvoScene().encounter.audit}));}
  function checkShots(r,mirrored){
   assert.equal(r.shots.length,16,'All original16 shots released');
   for(let i=0;i<16;i++){
    const q=r.shots[i],p=q.sprite,m=q.muzzle;assert.equal(q.index,i+1);assert.equal(p.flipX,mirrored);assert.equal(p.texture,'boss_attack');assert.equal(p.frame,5,'Actual firing uses inspected original frame5');
    assert.equal(m.port,i%2);assert.equal(m.sourceX,i%2?65.5:66.5);assert.equal(m.sourceY,i%2?50.5:48.5);
    const lx=(p.flipX?p.width-m.sourceX:m.sourceX)-p.displayOriginX,ly=(p.flipY?p.height-m.sourceY:m.sourceY)-p.displayOriginY;
    const x=p.x+lx*p.scaleX*Math.cos(p.rotation)-ly*p.scaleY*Math.sin(p.rotation),y=p.y+lx*p.scaleX*Math.sin(p.rotation)+ly*p.scaleY*Math.cos(p.rotation);
    assert(Math.abs(m.x-x)<1e-7&&Math.abs(m.y-y)<1e-7,'Actual recoil/mirror/registration maps to native cannon lips');
    assert.equal(q.projectile.x,m.x);assert.equal(q.projectile.y,m.y);assert(q.flash,'Actual flash created at launch');assert.equal(q.flash.x,m.x);assert.equal(q.flash.y,m.y);
    const expected=1100+Math.floor(i/4)*350+(i%4)*50;assert(q.age>=expected&&q.age-expected<60,'Original4x4 world-clock launch schedule');
   }
   const hits=r.damage.filter(d=>d.source==='Missile');assert(hits.every(d=>d.amount>0&&d.amount<=60));assert(hits.reduce((n,d)=>n+d.amount,0)<=480,'Original shared480 cap');
  }
  await step('real-D-monitor-and-original-pose',async()=>{
   await fresh();report.start=await cast();await wait(()=>!!window.__salvoScene().encounter.pressure.arsenal.action?.targetWindow);
   const before=await read();await page.keyboard.down('d');await frames(5);await page.keyboard.up('d');await frames(1);
   report.movement=await page.evaluate(()=>{const s=window.__salvoScene(),w=s.encounter.pressure.arsenal.action.targetWindow;return {state:window.__salvoRead(),text:w.label.text,width:w.frame.displayWidth,height:w.frame.displayHeight,targetX:w.frame.x};});
   assert(report.movement.state.player.x-before.player.x>12,'Real D moves player');assert.equal(report.movement.text,'invader targeted');assert.equal(report.movement.width,report.movement.height);assert(Math.abs(report.movement.targetX-report.movement.state.player.x)<1);
  });
  await step('real-M-freezes-world-and-monitor',async()=>{
   await tap('m');assert((await read()).overview);const before=await page.evaluate(()=>({state:window.__salvoRead(),monitor:window.__salvoMonitor.at(-1)}));
   await frames(10);const after=await page.evaluate(()=>({state:window.__salvoRead(),monitor:window.__salvoMonitor.at(-1)}));
   assert.equal(after.state.worldMs,before.state.worldMs);assert.deepEqual(after.state.cast,before.state.cast);assert.deepEqual(after.monitor,before.monitor);assert(after.state.uiMs>before.state.uiMs);
   report.pause={before,after};await tap('m');assert(!(await read()).overview);
  });
  await step('four-by-four-native-arm-muzzle-release',async()=>{
   await wait(()=>window.__salvoShots.length>=5);await frames(1);report.release=await read();assert(report.release.cast?.missiles.length);assert(report.release.fx>0);
   await page.screenshot({path:path.join(out,'salvo-launch-live.png')});
  });
  await step('real-F-parries-an-individual-missile',async()=>{
   const before=(await read()).parries;
   await wait(()=>{const r=window.__salvoRead();return r.cast?.missiles.some(m=>Math.hypot(m.x-r.player.x,m.y-r.player.y)<125);});
   await tap('f');await wait(before=>window.__salvoRead().parries>before,before,2500);
   report.parry={before,after:await read()};assert(report.parry.after.parries>before);assert(report.parry.after.cast,'Individual Parry does not cancel salvo');
  });
  await step('normal-flight-damage-budget-and-complete-cleanup',async()=>{
   await wait(()=>window.__salvoShots.length===16);await wait(()=>!window.__salvoRead().cast,null,12000);await wait(()=>window.__salvoRead().fx===0);
   report.right=await detail();checkShots(report.right,false);assert(report.right.monitor.some(m=>m.phase==='search'));assert(report.right.monitor.some(m=>m.phase==='align'));assert(report.right.monitor.some(m=>m.phase==='locked'));assert(report.right.audit.some(r=>r.kind==='missile-trajectory-locked'));
   report.castVideoEnd=(Date.now()-report.videoStarted)/1000;
  });
  await step('mirrored-arm-muzzle-and-real-sixty-damage',async()=>{
   await fresh(true);report.mirroredVideoStart=(Date.now()-report.videoStarted)/1000;await cast();
   await wait(()=>window.__salvoShots.length>=5);await page.screenshot({path:path.join(out,'salvo-fire-live.png')});
   await wait(()=>window.__salvoShots.length===16);await wait(()=>!window.__salvoRead().cast,null,12000);await wait(()=>window.__salvoRead().fx===0);
   report.left=await detail();checkShots(report.left,true);const hits=report.left.damage.filter(d=>d.source==='Missile');assert(hits.length>0,'Stationary player takes real missile contact');assert(hits.some(d=>d.amount===60));report.mirroredVideoEnd=(Date.now()-report.videoStarted)/1000;
  });
  await step('real-R-cleans-all-launch-effects',async()=>{
   await tap('r');await wait(()=>window.__salvoGame.scene.getScene('FullPortScene').ready&&window.__salvoGame.scene.getScene('FullPortScene').inspection);
   const effects=await page.evaluate(()=>window.__salvoGame.scene.getScene('FullPortScene').encounter.pressure.arsenal.missileFx.length);assert.equal(effects,0);
  });
  report.status='PASS';console.log('PASS formal missile salvo: real D/F/M/R,16 native-muzzle shots each direction,4x4 schedule,60 damage/shared480,world pause,cleanup');
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error('FAIL '+current+': '+error.message);process.exitCode=1;if(page){try{report.failureState=await read();await page.screenshot({path:path.join(out,'FAIL.png')});}catch(error){report.captureError=String(error);}}}
 finally{
  if(context){try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(error){report.traceError=String(error);}try{await context.close();if(video)report.video=await video.path();}catch(error){report.videoError=String(error);}}
  if(browser)try{await browser.close();}catch(error){report.browserCloseError=String(error);}if(server)await new Promise(r=>server.close(r));
  const hadLock=ownsLock;if(holdLock&&ownsLock&&fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===lockText){report.browserLock.heldForSerialGroup=true;console.log('Browser closed; own lock retained for root: '+lockToken);}else releaseLock();
  report.finished=new Date().toISOString();write();console.log('Evidence: '+out);if(!report.browserLock?.heldForSerialGroup)console.log(hadLock?'Own browser lock released':'No browser lock acquired');
 }
})();
