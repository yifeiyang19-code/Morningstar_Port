const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/acceptance/west-greybox',new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(out,{recursive:true});
const report={status:'FAIL',started:new Date().toISOString(),scope:'Real keyboard west atrium/plates G-T-G; labelled local lift fixtures; live-renderer panorama.',routes:[],fixtures:[],steps:[],errors:[],console:[],inputs:[],vent:{status:'UNAVAILABLE',reason:'Map contains a vent placeholder only; skill-core uplift is pending. No wind velocity is injected.'}};
const sources=new Map();
function snapshot(dir){for(const f of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,f.name);if(f.isDirectory())snapshot(p);else if(/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser,context,page,server,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
function playwright(){try{return require('playwright');}catch{const p=path.join(process.env.USERPROFILE||'','.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');return createRequire(p)('playwright');}}
const read=()=>page.evaluate(()=>window.__westAudit.read());
const wait=(f,arg,timeout=15000)=>page.waitForFunction(f,arg,{timeout,polling:'raf'});
async function frames(n=2){const frame=(await read()).frame;await wait(n=>window.__westAudit.read().frame>=n,frame+n);}
async function keyDown(key){if(/^(atrium|plates|transfer|journey)-/.test(current)&&['a','d'].includes(key))await wait(key=>{const s=window.__westAudit.scene(),d=s.playerController.directionalDash;return !d.isDashing&&s.time.now-d.lastTap[key.toUpperCase()]>d.config.dashDoubleTapWindow+25;},key);report.inputs.push({step:current,kind:'keydown',key,state:await read()});await page.keyboard.down(key);}
async function keyUp(key){await page.keyboard.up(key);report.inputs.push({step:current,kind:'keyup',key,state:await read()});}
async function tap(key){await keyDown(key);await frames(3);await keyUp(key);await frames(2);}
async function screenshot(name){await page.screenshot({path:path.join(out,name+'.png')});}
async function probe(name){await page.evaluate(name=>window.__westAudit.record(name),name);}
async function proof(){return page.evaluate(()=>window.__westAudit.probe);}
async function step(name,fn){
 current=name;console.log('RUN '+name);await probe(name);const start=await read();
 try{await fn();assert.deepEqual(report.errors,[],'Browser / resource errors');const state=await read(),samples=await proof();report.steps.push({name,status:'PASS',seconds:(state.clock-start.clock)/1000,state,samples});await screenshot(name);write();console.log('PASS '+name);}
 catch(error){report.steps.push({name,status:'FAIL',failure:error.stack,state:await read(),samples:await proof()});await screenshot('FAIL-'+name);throw error;}
}
async function releaseMovement(){for(const key of ['a','d','w','s','Space','q','e'])await page.keyboard.up(key);await frames(3);}
async function runRoute(mode){
 await releaseMovement();await tap('r');await wait(()=>{const r=window.__westAudit.read();return r.ready&&Math.abs(r.x-2210)<5&&Math.abs(r.y-6272)<5&&!r.g;},null,60000);await frames(5);
 const route=await page.evaluate(async mode=>(await import('/src/Systems/full-port/WestTowerRoute.js')).westTowerRoute(mode),mode);
 assert(route.length>20,'Whole tower route is present');
 const run={mode,status:'RUNNING',route,start:await read(),checkpoints:[],fixturePlacements:0};report.routes.push(run);
 let roofClock=null,returnClock=null;
 for(let i=0;i<route.length;i++){
  current=mode+'-'+String(i+1).padStart(2,'0');const target=route[i],start=await read(),deadline=Date.now()+22000;await probe(current);
  if(target.fall)returnClock=start.clock;
  let jumped=null,second=false,held='',minY=start.y;
  try{
   while(true){
    const s=await read();minY=Math.min(minY,s.y);
    if(Math.abs(s.x-target.x)<18&&Math.abs(s.y-target.y)<9&&s.grounded&&(!target.jump||jumped!==null))break;
    assert(Date.now()<deadline,`Route stalled: ${target.name}; actual ${s.x},${s.y}`);
    const aim=target.jump&&jumped===null&&target.takeoff!=null?target.takeoff:target.x;
    const atLip=target.jump&&jumped===null&&Math.abs(aim-s.x)<18;
    const key=atLip?(target.x>s.x?'d':'a'):Math.abs(aim-s.x)>18?(aim>s.x?'d':'a'):'';
    if(key!==held){if(held)await keyUp(held);if(key)await keyDown(key);held=key;}
    if(target.jump&&jumped===null&&s.grounded&&(target.takeoff==null||Math.abs(s.x-target.takeoff)<18)){jumped=s.clock;await tap('Space');}
    if(target.jump!=='single'&&jumped!==null&&!second&&s.jumps===1&&!s.grounded&&s.clock-jumped>=(target.doubleAfter??450)){second=true;await tap('Space');}
    await frames(1);
   }
  }finally{if(held)await keyUp(held);}
  const finish=await read(),samples=await proof();
  assert(samples.samples.length>1,'Actual physics steps are captured');
  assert(samples.samples.every(p=>!p.dash&&!p.blink),'Ordinary traversal does not silently use Dash / Blink');
  assert.equal(finish.fixturePlacements,run.start.fixturePlacements,'No fixture placement is allowed during a route');
  if(target.jump==='single'){assert(samples.samples.some(p=>p.jumps===1&&p.vy<0),'A real first jump launches');assert(samples.samples.every(p=>p.jumps<=1),'Single-jump step never adds a second jump');assert(start.y-minY>=start.y-target.y-9,'Jump actually clears the platform elevation');}
  run.checkpoints.push({target,start,finish,seconds:(finish.clock-start.clock)/1000,samples});
  if(target.y===128&&finish.grounded&&roofClock===null)roofClock=finish.clock;
  if(target.step%4===0||target.fall)await screenshot(current);
  write();console.log('PASS '+current+' '+target.name);
 }
 run.finish=await read();assert(Math.abs(run.finish.y-6272)<9&&run.finish.grounded);assert(roofClock!==null&&returnClock!==null);
 run.upSeconds=(roofClock-run.start.clock)/1000;run.returnSeconds=(run.finish.clock-returnClock)/1000;run.roofTraverseSeconds=(returnClock-roofClock)/1000;run.totalSeconds=(run.finish.clock-run.start.clock)/1000;run.status='PASS';
 console.log(`PASS ${mode} up ${run.upSeconds.toFixed(2)}s, down ${run.returnSeconds.toFixed(2)}s`);write();
}
async function fixture(name,x,feet){
 await releaseMovement();await page.evaluate(({name,x,feet})=>{const a=window.__westAudit,s=a.scene();a.fixturePlacements++;a.fixtureLog.push({name,x,feet,clock:s.encounter.clock});s.place(s.player,x,feet);},{name,x,feet});await frames(5);
 report.fixtures.push({name,x,feet,reason:'Explicit isolated starting fixture; never counted as map traversal.',start:await read()});
}
async function dash(key){
 const group=key==='w'?'up':key==='s'?'down':'horizontal';
 await wait(group=>{const s=window.__westAudit.scene(),d=s.playerController.directionalDash;return !d.isDashing&&s.time.now-d.lastDash[group]>=d.getCooldown(group)+25;},group,10000);
 await tap(key);await tap(key);await frames(20);
}
async function blinkWorld(x,y){
 await wait(()=>{const s=window.__westAudit.scene(),b=s.playerController.blinkAbility;return !b.isBlinking&&s.time.now-b.lastBlinkTime>=b.config.blinkCooldown+25;},null,10000);
 const pos=await page.evaluate(({x,y})=>{const s=window.__westAudit.scene(),c=s.cameras.main,r=s.game.canvas.getBoundingClientRect();return {x:r.x+(x-c.worldView.x)*c.zoom*r.width/s.game.canvas.width,y:r.y+(y-c.worldView.y)*c.zoom*r.height/s.game.canvas.height};},{x,y});
 assert(pos.x>=0&&pos.x<1920&&pos.y>=0&&pos.y<1080,'Mouse target lies inside real camera');
 await page.mouse.move(pos.x,pos.y);await frames(2);const actual=await page.evaluate(()=>{const s=window.__westAudit.scene(),p=s.input.activePointer.positionToCamera(s.cameras.main);return {x:p.x,y:p.y};});assert(Math.abs(actual.x-x)<4&&Math.abs(actual.y-y)<4,'Real canvas pointer resolves the intended world target');report.inputs.push({step:current,kind:'mouse',world:[x,y],screen:pos,actualWorld:actual,state:await read()});await tap('q');await frames(12);
}
async function walkToX(x){
 let held='';const deadline=Date.now()+10000;
 try{while(Math.abs((await read()).x-x)>18){assert(Date.now()<deadline,'A/D elevator walk timed out');const key=(await read()).x<x?'d':'a';if(held!==key){if(held)await keyUp(held);await keyDown(key);held=key;}await frames(1);}}
 finally{if(held)await keyUp(held);}await frames(3);
}
async function closedTest(id,feet,expectDash=true){
 await step(id+'-closed-'+feet,async()=>{
  let s=await read(),l=s.lifts.find(l=>l.id===id);assert.equal(l.door,0);
  const sh=l.shaft;assert(sh,'Live lift has a formal shaft');const forbiddenY=id==='west'?feet+(feet===Math.max(...l.ys)?-600:600):sh.y+sh.h/2;
  const blinkBefore=s.blinkLast;await blinkWorld(l.x+l.w/2,forbiddenY);s=await read();assert.equal(s.blinkLast,blinkBefore,'Deep closed-shaft Blink is formally rejected');assert.equal(s.guardOverlap,false,'Blink never places body inside empty shaft');
  assert(!s.blink,'Rejected Blink does not remain active');
  await dash(sh.doorSide==='right'?'a':'d');s=await read();assert.equal(s.guardOverlap,false,'Dash stops outside a closed shaft');
  assert(sh.doorSide==='right'?s.x>=l.x+l.w+16:s.x<=l.x-16,'Closed doorway retains player outside');
  const samples=await proof();assert(samples.samples.every(p=>!p.guardOverlap),'No captured physics step enters forbidden shaft');if(expectDash)assert(samples.samples.some(p=>p.dash),'A genuine Dash starts from the farther local approach');else{assert(samples.samples.every(p=>!p.dash),'Narrow 5F approach rejects Dash before movement');const q=await page.evaluate(()=>{const s=window.__westAudit.scene(),d=s.playerController.directionalDash,p=d.findSafeDashTarget(-1,0,d.getDashDistance('horizontal'));return {distance:Math.hypot(p.x-s.player.x,p.y-s.player.y),minimum:d.config.dashMinimumMoveDistance};});assert(q.distance<q.minimum,'Narrow doorway rejection agrees with the production safe target and minimum distance');}
 });
}
async function carCycle(id,from,to,exitX,prefix=id){
 const get=()=>read().then(s=>s.lifts.find(l=>l.id===id));
 await step(prefix+'-open-board-'+from,async()=>{await tap('e');await wait(({id,from})=>{const l=window.__westAudit.read().lifts.find(l=>l.id===id);return l.y===from&&l.door===1&&['open','unloading'].includes(l.phase);},{id,from},15000);const l=await get();await walkToX(l.x+l.w/2);const s=await read();assert.equal(s.guardOverlap,false);assert(s.choice,'Real A/D boarding reaches the direction-choice pocket');});
 await step(prefix+'-travel-'+from+'-'+to,async()=>{
  await tap(to<from?'w':'s');
  await wait(id=>window.__westAudit.read().lifts.find(l=>l.id===id).passenger,id);
  await wait(({id,to})=>{const s=window.__westAudit.read(),l=s.lifts.find(l=>l.id===id);return l.y===to&&l.door===1&&!l.passenger&&['open','unloading'].includes(l.phase);},{id,to},15000);
  const p=await proof(),moving=p.samples.filter(s=>s.passenger);assert(moving.length>2);
  assert(moving.every(s=>s.immune),'Occupied moving/closing/opening trip is protected');
  assert(moving.some(s=>s.lifts.find(l=>l.id===id).door===0),'Doors close fully before normal travel');
  assert.equal((await read()).guardOverlap,false);
 });
 await step(prefix+'-exit-close-'+to,async()=>{await walkToX(exitX);await wait(id=>{const l=window.__westAudit.read().lifts.find(l=>l.id===id);return l.phase==='idle'&&l.door===0;},id);await frames(30);const l=await get();assert.equal(l.door,0,'Exited car remains closed without a new bell');});
}
async function shafts(){
 if(!(await read()).g)await step('G-power-real-input',async()=>{const s=await read();assert(Math.abs(s.x-2210)<20&&Math.abs(s.y-6272)<10,'G power starts at normal returned spawn');await tap('e');assert((await read()).g);});
 const data=(await read()).lifts,west=data.find(l=>l.id==='west'),crown=data.find(l=>l.id==='crown');const westLow=Math.max(...west.ys),westHigh=Math.min(...west.ys),crownLow=Math.max(...crown.ys),crownHigh=Math.min(...crown.ys);
 await fixture('west-G-start',west.callX+220,westLow);await closedTest('west',westLow);await walkToX(west.callX);await carCycle('west',westLow,westHigh,west.callX);await carCycle('west',westHigh,westLow,west.callX);
 await fixture('west-5F-start',west.callX+220,westHigh);await closedTest('west',westHigh);
 await fixture('crown-5F-start',crown.callX+220,crownLow);await closedTest('crown',crownLow);await walkToX(crown.callX);assert((await read()).g,'G power is still active for crown fixture');await carCycle('crown',crownLow,crownHigh,crown.callX);await carCycle('crown',crownHigh,crownLow,crown.callX);
 await fixture('crown-T-start',crown.callX+220,crownHigh);await closedTest('crown',crownHigh);
}
async function jumpTo(x,feet){
 const start=await read();await tap('Space');await wait(feet=>window.__westAudit.read().y<feet-5,feet,5000);
 await walkToX(x);await wait(({x,feet})=>{const s=window.__westAudit.read();return Math.abs(s.x-x)<18&&Math.abs(s.y-feet)<9&&s.grounded;},{x,feet},5000);
 const p=await proof();assert(p.samples.some(s=>s.jumps===1&&s.vy<0),'A real single jump launches');assert(p.samples.every(s=>s.jumps<=1),'Bypass needs no double jump');assert(p.samples.every(s=>!s.dash&&!s.blink),'Bypass uses only A/D and Space');assert.equal((await read()).fixturePlacements,start.fixturePlacements,'No fixture placement during the bypass');
}
async function resetNormal(){
 await releaseMovement();await tap('r');await wait(()=>{const r=window.__westAudit.read();return r.ready&&Math.abs(r.x-2210)<5&&Math.abs(r.y-6272)<5&&!r.g;},null,60000);await frames(5);
}
async function jumpAcrossTo(x,feet){
 const start=await read();assert(start.grounded,'Single transfer jump begins on a real supported surface');const direction=x>start.x?'d':'a';
 await keyDown(direction);try{await tap('Space');await wait(x=>Math.abs(window.__westAudit.read().x-x)<18,x,6000);}finally{await keyUp(direction);}
 await wait(({x,feet})=>{const r=window.__westAudit.read();return Math.abs(r.x-x)<18&&Math.abs(r.y-feet)<9&&r.grounded;},{x,feet},6000);
 const p=await proof();assert(p.samples.some(r=>r.jumps===1&&r.vy<0),'A real transfer single jump launches');assert(p.samples.every(r=>r.jumps<=1),'The approved 200/120 rises use only single jumps');assert(p.samples.every(r=>!r.dash&&!r.blink&&!r.guardOverlap),'Transfer never uses Dash/Blink or enters a shaft');assert.equal((await read()).fixturePlacements,start.fixturePlacements,'No placement during a transfer jump');
}
async function transferUp(prefix){
 const start=await read();
 await step(prefix+'-lower-to-step21',async()=>{await walkToX(1360);await wait(()=>Math.abs(window.__westAudit.read().y-1152)<9&&window.__westAudit.read().grounded);await jumpAcrossTo(1472,952);});
 await step(prefix+'-step21-to-raised-crown',async()=>{await jumpAcrossTo(1360,832);await walkToX(960);const r=await read();assert(Math.abs(r.y-832)<9&&r.grounded,'Raised crown landing is reached with real inputs');});
 assert.equal((await read()).fixturePlacements,start.fixturePlacements);
}
async function transferDown(prefix){
 const start=await read();
 await step(prefix+'-raised-crown-to-step21',async()=>{await walkToX(1360);await walkToX(1472);await wait(()=>{const r=window.__westAudit.read();return Math.abs(r.y-952)<9&&r.grounded;});});
 await step(prefix+'-step21-to-lower-west',async()=>{await walkToX(1360);await wait(()=>{const r=window.__westAudit.read();return Math.abs(r.y-1152)<9&&r.grounded;});await walkToX(960);assert(Math.abs((await read()).y-1152)<9);});
 const steps=report.steps.filter(p=>p.name.startsWith(prefix));assert(steps.every(p=>p.samples.samples.every(r=>!r.dash&&!r.blink&&!r.guardOverlap)));assert.equal((await read()).fixturePlacements,start.fixturePlacements);
}
async function transferNoPower(){
 await resetNormal();await fixture('stacked-5F-no-G-transfer-local-start',960,1152);const start=await read();assert(!start.g);await transferUp('transfer-no-G-up');await transferDown('transfer-no-G-down');
 const steps=report.steps.filter(p=>p.name.startsWith('transfer-no-G-'));assert(steps.every(p=>p.samples.samples.every(r=>!r.dash&&!r.blink&&!r.guardOverlap&&!r.g)));assert.equal((await read()).fixturePlacements,start.fixturePlacements);
 report.transfer={status:'PASS',scope:'One explicit local starting fixture; approved single-jump 200/120 transfer up and walking drops down, G power off.',start,finish:await read(),seconds:((await read()).clock-start.clock)/1000};
}
async function liftJourney(){
 await resetNormal();const start=await read();
 await step('journey-G-power-and-approach',async()=>{await tap('e');assert((await read()).g);await walkToX(960);assert(Math.abs((await read()).y-6272)<9);});
 await carCycle('west',6272,1152,960,'journey-west-up');await transferUp('journey-transfer-up');
 await carCycle('crown',832,128,960,'journey-crown-up');await carCycle('crown',128,832,960,'journey-crown-down');await transferDown('journey-transfer-down');await carCycle('west',1152,6272,960,'journey-west-down');
 const finish=await read();assert.equal(finish.fixturePlacements,start.fixturePlacements,'The complete G-to-T lift journey has zero mid-journey fixtures');assert(Math.abs(finish.y-6272)<9&&finish.grounded);
 const steps=report.steps.filter(p=>p.name.startsWith('journey-'));assert(steps.every(p=>p.samples.samples.every(r=>!r.dash&&!r.blink&&(!r.guardOverlap||r.passenger))));
 report.liftJourney={status:'PASS',scope:'Normal G spawn, real E/A/D/Space/W/S; G-west5F-raised5F-T-raised5F-west5F-G with no fixture placement.',start,finish,fixturePlacements:finish.fixturePlacements-start.fixturePlacements,seconds:(finish.clock-start.clock)/1000};
}
async function a2(){
 await fixture('A2-west-2F-local-start',2400,4224);
 const initial=await read();
 const samplesAreWalking=async()=>{const p=await proof();assert(p.samples.length>2,'A2 records actual physics steps');assert(p.samples.every(s=>!s.dash&&!s.blink),'A2 crossing uses only A/D');assert.equal((await read()).fixturePlacements,initial.fixturePlacements,'A2 never repositions during the crossing');};
 await step('A2-west-to-Cargo',async()=>{await walkToX(3290);await frames(3);const s=await read();assert(Math.abs(s.y-4096)<9&&s.grounded,'A/D reaches the fixed Cargo bridge surface');await samplesAreWalking();});
 await step('A2-Cargo-to-west',async()=>{await walkToX(2400);await frames(3);const s=await read();assert(Math.abs(s.y-4224)<9&&s.grounded,'A/D returns to the west 2F bay');await samplesAreWalking();});
 report.a2={status:'PASS',scope:'One explicit local start, actual A/D outward and back; not a G-to-T map traversal.',start:initial,finish:await read()};
}
async function capture(){
 await step('full-tower-live-capture',async()=>{
  await page.evaluate(async()=>{const s=window.__westAudit.scene(),capture=(await import('/src/Systems/full-port/FullPortCapture.js')).default;await capture(s,{bounds:[96,0,4384,6400],zoom:.48,filename:'WestTower-greybox-live-2104x3072.png'});});
  const files=await page.locator('[data-capture-file]').evaluateAll(links=>links.map(a=>({name:a.dataset.captureFile,data:a.dataset.localArtifact,metadata:a.dataset.capture?JSON.parse(a.dataset.capture):null})));
  assert(files.some(f=>f.name==='WestTower-greybox-live-2104x3072.png'));
  for(const f of files){assert(f.data?.startsWith('data:'));fs.writeFileSync(path.join(out,f.name),Buffer.from(f.data.split(',')[1],'base64'));if(f.metadata){assert.equal(f.metadata.generated,false);assert.equal(f.metadata.source,'Phaser renderer.snapshotArea');report.capture=f.metadata;}}
 });
}
async function transferCapture(){
 await resetNormal();await fixture('stacked-transfer-photo-only-player-scale',960,1152);report.transferPhotoFixture={x:960,feet:1152,reason:'Screenshot-only player scale reference; never counted as traversal.'};
 await step('stacked-transfer-live-capture',async()=>{
  await page.evaluate(async()=>{const s=window.__westAudit.scene(),capture=(await import('/src/Systems/full-port/FullPortCapture.js')).default,{COMBAT_ZOOM}=await import('/src/Systems/CombatView.js');await capture(s,{bounds:[96,-12,4000,2250],zoom:COMBAT_ZOOM,filename:'West-stacked-lift-transfer-live-1920x1080.png'});});
  const files=await page.locator('[data-capture-file]').evaluateAll(links=>links.map(a=>({name:a.dataset.captureFile,data:a.dataset.localArtifact,metadata:a.dataset.capture?JSON.parse(a.dataset.capture):null})));
  assert(files.some(f=>f.name==='West-stacked-lift-transfer-live-1920x1080.png'));
  for(const f of files){assert(f.data?.startsWith('data:'));const bytes=Buffer.from(f.data.split(',')[1],'base64');fs.writeFileSync(path.join(out,f.name),bytes);if(f.metadata){assert.equal(f.metadata.generated,false);assert.equal(f.metadata.source,'Phaser renderer.snapshotArea');assert.equal(f.metadata.uiHidden,true);assert.deepEqual(f.metadata.bounds,[96,-12,4000,2250]);assert.equal(f.metadata.width,1920);assert.equal(f.metadata.height,1080);assert.equal(bytes.readUInt32BE(16),1920);assert.equal(bytes.readUInt32BE(20),1080);report.transferCapture=f.metadata;}}
 });
}
(async()=>{
 try{
  server=http.createServer((req,res)=>{
   let p;try{p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
   if(p!==root&&!p.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(p===root)p=path.join(root,'index.html');
   const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(err,b)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b);};if(sources.has(p))send(null,sources.get(p));else fs.readFile(p,send);
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await playwright().chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});if(process.argv.includes('--trace'))await context.tracing.start({screenshots:true,snapshots:true,sources:true});
  page=await context.newPage();page.setDefaultTimeout(20000);
  page.on('pageerror',e=>report.errors.push(e.stack||String(e)));page.on('console',m=>{report.console.push({type:m.type(),text:m.text()});if(m.type()==='error')report.errors.push(m.text());});
  page.on('requestfailed',r=>report.errors.push(r.url()+': '+r.failure()?.errorText));page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await page.route('**/src/main.js*',async route=>{
   const response=await route.fetch(),source=await response.text(),marker='new Phaser.Game(config);';assert.equal(source.split(marker).length,2,'Acceptance hook marker remains unique');
   await route.fulfill({response,body:source.replace(marker,`const auditGame=new Phaser.Game(config);
window.__westAudit={
 fixturePlacements:0,fixtureLog:[],probe:null,world:null,
 scene(){return auditGame.scene.getScene('FullPortScene');},
 read(){
  const s=this.scene(),b=s?.player?.body,f=s?.facilities,g=s?.westLiftShaftGuard;
  const overlaps=!!(g&&b&&g.blocksArea(b.center.x,b.center.y,b.halfWidth,b.halfHeight));
  return {ready:!!s?.ready,frame:auditGame.loop.frame,clock:s?.encounter?.clock,x:b?.center?.x,y:b?.bottom,top:b?.top,vy:b?.velocity?.y,jumps:s?.jumpCount,grounded:!!(b?.blocked.down||b?.touching.down),g:f?.gDone,choice:!!s?.liftInputActive,immune:!!s?.playerLiftInvulnerable,passenger:!!f?.playerLift,dash:!!s?.playerController?.directionalDash?.isDashing,blink:!!s?.playerController?.blinkAbility?.isBlinking,sceneNow:s?.time?.now,blinkLast:s?.playerController?.blinkAbility?.lastBlinkTime,dashTaps:{...s?.playerController?.directionalDash?.lastTap},dashLast:{...s?.playerController?.directionalDash?.lastDash},guardOverlap:overlaps,guardRects:g?.blocked?.map(r=>({...r})),westGreybox:!!s?.layout?.westGreybox,fixturePlacements:this.fixturePlacements,lifts:f?.lifts?.map(l=>({id:l.id,x:l.x,w:l.w,ys:l.ys,stops:l.stops,callX:l.callX??l.x+l.w+90,shaft:s.layout.liftShafts?.find(sh=>sh.liftId===l.id),y:l.y,door:l.door,phase:l.phase,passenger:l.passenger,moving:l.moving})),canvas:[auditGame.canvas.width,auditGame.canvas.height],zoom:s?.cameras?.main?.zoom};
 },
 record(name){
  this.probe={name,samples:[],minY:this.scene().player.body.bottom};
  const s=this.scene();if(this.world===s.physics.world)return;this.world=s.physics.world;
  s.physics.world.on('worldstep',()=>{if(!this.probe)return;const q=this.read();q.keys={A:s.keyA.isDown,D:s.keyD.isDown,W:s.keyW.isDown,S:s.keyS.isDown,Space:s.cursors.space.isDown,Q:s.keyQ.isDown,E:s.encounter.keyE.isDown};this.probe.minY=Math.min(this.probe.minY,q.y);this.probe.samples.push(q);});
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&map=full&area=west&combatLog=1`);await wait(()=>window.__westAudit?.read().ready,null,60000);await frames(5);
  await page.addStyleTag({content:'aside{pointer-events:none !important}'});report.debugPanelPointerEvents='disabled for real canvas mouse targeting; keyboard mechanisms remain unchanged';const boot=await read();assert(boot.westGreybox);assert.deepEqual(boot.canvas,[1920,1080]);assert.equal(boot.zoom,.48);assert(Math.abs(boot.x-2210)<5);report.boot=boot;
  if(!process.argv.includes('--shafts-only')&&!process.argv.includes('--capture-only')&&!process.argv.includes('--a2-only')&&!process.argv.includes('--transfer-only'))for(const mode of ['atrium','plates'])await runRoute(mode);
  if(!process.argv.includes('--routes-only')&&!process.argv.includes('--capture-only')&&!process.argv.includes('--a2-only')&&!process.argv.includes('--transfer-only'))await shafts();
  if(!process.argv.includes('--capture-only')&&!process.argv.includes('--routes-only')&&!process.argv.includes('--a2-only'))await transferNoPower();
  if(!process.argv.includes('--capture-only')&&!process.argv.includes('--routes-only')&&!process.argv.includes('--shafts-only')&&!process.argv.includes('--transfer-only'))await a2();
  if(!process.argv.includes('--capture-only')&&!process.argv.includes('--routes-only')&&!process.argv.includes('--a2-only')&&!process.argv.includes('--transfer-only'))await liftJourney();
  await capture();await transferCapture();assert.deepEqual(report.errors,[]);
  report.status='PASS_AVAILABLE';report.pending=['Vent uplift / third timing: skill core implementation required.'];console.log('PASS available west greybox checks; vent UNAVAILABLE');
 }catch(error){
  report.status='FAIL';report.failedStep=current;report.failure=error.stack||String(error);process.exitCode=1;console.error('FAIL '+current+': '+error.message);
  try{report.failureState=await read();report.failureProbe=await proof();await screenshot('FAIL');}catch(e){report.failureReadError=String(e);}
 }finally{
  if(context&&process.argv.includes('--trace'))try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}
  if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();
  fs.writeFileSync(path.join(root,'artifacts/acceptance/west-greybox/latest.json'),JSON.stringify({out,status:report.status,finished:report.finished},null,2));console.log('Evidence: '+out);
 }
})();
