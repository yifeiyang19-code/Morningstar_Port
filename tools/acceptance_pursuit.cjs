const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '..');
function playwright() {
  try { return require('playwright'); } catch (error) {
    const bundled = path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
    if (fs.existsSync(bundled)) return createRequire(bundled)('playwright');
    throw new Error('Playwright missing.', {cause:error});
  }
}
const out = path.join(root, 'artifacts/acceptance/boss-pursuit', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Formal Cargo area= entry is an explicitly labelled starting fixture. Entrance crate route uses A/D/Space; R2 narrow gap is reached with the real Q Blink ability aimed within the visible camera, not a fixture teleport or an A/D stair traversal claim. F/Space/Q/M/R are real controls. Normal Boss AI and 720000ms energy, no actor placement, HP, clock, skill, terrain or AI overrides. Observer hook only records events and live state.'};
report.mode=process.argv.includes('--controls-only')?'controls-only':'full';
const sources=new Map();
function snapshot(dir) { for(const item of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,item.name);if(item.isDirectory())snapshot(p);else if(/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));} }
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser,context,page,server,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__acceptance.read());
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2){const f=(await read()).frame;await wait(n=>window.__acceptance.read().frame>=n,f+n);}
async function tap(key){await page.keyboard.down(key);await frames(3);await page.keyboard.up(key);await frames(2);}
async function step(name,action){
 current=name;console.log('RUN '+name);const at=Date.now();await action();assert.deepEqual(report.errors,[],'Browser errors / failed resources');
 await page.screenshot({path:path.join(out,`${String(report.steps.length+1).padStart(2,'0')}-${name}.png`)});
 report.steps.push({name,status:'PASS',ms:Date.now()-at,state:await read()});write();console.log('PASS '+name);
}
async function routeTo(target){
 const start=await read(),deadline=Date.now()+20000;let jumped=null,second=false,clearedEdge=false,held='',minY=start.y;
 try{while(true){
  const s=await read();minY=Math.min(minY,s.y);
  if(Math.abs(s.x-target.x)<18&&Math.abs(s.y-target.y)<9&&s.grounded&&(!target.jump||jumped!==null))break;
  assert(Date.now()<deadline,`Real route stalled: ${target.name}; actual ${s.x},${s.y}`);
  if(target.jump==='around'&&jumped!==null&&s.grounded&&Math.abs(s.y-target.y)>=9&&s.clock-jumped>1500){jumped=null;second=false;clearedEdge=false;}
  if(target.jump==='around'&&jumped!==null&&s.y<=target.y-4)clearedEdge=true;
  const aim=target.jump==='around'&&!clearedEdge?target.edge:target.x,key=Math.abs(aim-s.x)>8?(aim>s.x?'d':'a'):'';
  if(key!==held){if(held)await page.keyboard.up(held);if(key)await page.keyboard.down(key);held=key;}
  const takeoff=target.jump==='around'?Math.abs(s.x-(target.takeoff??target.edge))<18:s.grounded&&(target.takeoff==null||Math.abs(s.x-target.takeoff)<18);
  if(target.jump&&jumped===null&&takeoff){jumped=s.clock;await tap('Space');}
  if(target.jump!=='single'&&jumped!==null&&!second&&s.clock-jumped>=(target.doubleAfter??(target.jump==='around'?680:500))&&!s.grounded){second=true;await tap('Space');}
  await frames(1);
 }}finally{if(held)await page.keyboard.up(held);}
 report.routes??=[];report.routes.push({target,start,finish:await read(),rise:start.y-minY,inputs:'A/D'+(target.jump?' + Space':'')});
}
async function reset(){await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);await frames(6);await page.evaluate(()=>window.__acceptance.attach());}
async function observe(name,duration=35000){
 const start=(await read()).clock;
 await wait(({at,duration})=>{const r=window.__acceptance.read();return r.clock>=at+duration||r.result;},{at:start,duration},duration+25000);
 const state=await read(),data=await page.evaluate(()=>window.__pursuitObserver);
 assert.equal(state.result,null,'Static Cargo player must survive this observation interval');
 assert(state.clock-start>=duration);assert.equal(state.energy.primaryMs,720000);assert.equal(state.energy.phase,'primary');assert(state.energy.remaining>.85,'No shortened survival clock');
 assert.equal(data.phasedFrames,0,'Quantum phasing must never be re-entered');
 const selected=data.events.filter(e=>e.kind==='boss-active-selection');
 const started=data.events.filter(e=>e.kind==='boss-approach-start');
 const arrived=data.events.filter(e=>e.kind==='boss-approach-arrived');
 assert(selected.length>=2,'Normal AI must select multiple attacks while the Cargo player stands still');
 assert(started.length>=2&&arrived.length>=2,'Normal AI must repeatedly approach and materialize, not indefinitely forbid attacks');
 // Magnetic can absorb the very crate that supported its valid landing, then
 // hover. Observe the real selectAttack entry rather than require a support
 // crate to remain physical after that skill's production start() acquired it.
 assert(selected.every(e=>e.entryPose?.standing&&e.entryPose.fullView&&e.entryPose.spriteVisible&&!e.entryPose.blocked&&e.pose.fullView&&e.pose.spriteVisible&&!e.pose.blocked),'Every selected attack starts at a fully visible supported non-solid position');
 for(const selectedEvent of selected){const landing=[...arrived].reverse().find(r=>r.clock<=selectedEvent.clock);assert(landing&&selectedEvent.clock>=landing.settlingUntil,'Each attack retains the full 350ms materialization after landing');}
 assert(data.warnings.length>0&&data.warnings.every(e=>(e.entryPose||e.pose).standing&&e.pose.fullView&&!e.pose.blocked),'Warnings start from supported landings and remain visible and solid-safe');
 // Event times use the actual encounter clock. Validate original timing whenever
 // the ordinary AI happens to select these skills; no forced cast or cooldown.
 const timing=[];
 for(const e of data.events){
  let warning,minimum;
  if(e.kind==='pressure-active'){warning=[...data.events].reverse().find(r=>r.kind==='pressure-warning'&&r.attack===e.attack&&r.at<e.at);minimum=e.attack==='scare'?900:1600;}
  if(e.kind==='slash-strike'&&e.index===0){warning=[...data.events].reverse().find(r=>r.kind==='arsenal-warning'&&r.attack==='slaughter'&&r.at<e.at);minimum=1600;}
  if(e.kind==='missile-fired'&&e.index===1){warning=[...data.events].reverse().find(r=>r.kind==='arsenal-warning'&&r.castId===e.castId);minimum=1100;}
  if(e.kind==='piercing-fired'){warning=[...data.events].reverse().find(r=>r.kind==='piercing-lock'&&r.castId===e.castId&&r.index===e.index&&r.at<e.at);minimum=900;}
  if(e.kind==='scavenger-released'){warning=[...data.events].reverse().find(r=>r.kind==='scavenger-locked'&&r.castId===e.castId&&r.at<e.at);minimum=warning?.lockMs;}
  if(e.kind==='magnetic-fired'){warning=[...data.events].reverse().find(r=>r.kind==='magnetic-lock'&&r.castId===e.castId&&r.crate===e.crate&&r.at<e.at);minimum=warning?.lockMs;}
  if(warning){const actual=e.at-warning.at;assert(actual>=minimum-2,'Blue approach must not shorten the original skill warning');timing.push({attack:warning.attack,minimum,actual});}
 }
 report[name]={start,duration:state.clock-start,state,data,timing};
}
(async()=>{try{
 server=http.createServer((req,res)=>{
  let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');
  const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
  const send=(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);};if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await playwright().chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});
 context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});await context.tracing.start({screenshots:true,snapshots:true,sources:true});
 page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>report.errors.push(e.stack||String(e)));page.on('console',m=>{report.console.push({type:m.type(),text:m.text()});if(m.type()==='error')report.errors.push(m.text());});
 page.on('requestfailed',r=>report.errors.push(`${r.url()}: ${r.failure()?.errorText}`));page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
 await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch(),source=await response.text(),marker='new Phaser.Game(config);';if(source.split(marker).length!==2)throw Error('Acceptance hook marker changed');
  await route.fulfill({response,body:source.replace(marker,`const acceptanceGame=new Phaser.Game(config);
window.__acceptance={
 scene:()=>acceptanceGame.scene.getScene('FullPortScene'),
 pose(){const s=this.scene(),b=s?.boss?.body,p=s?.bossTraversal,c=s?.cameras?.main;if(!b||!p||!c||!s.player?.body)return null;const v=c.worldView,rect=s.boss.getBounds();return {x:b.center.x,y:b.center.y,feet:b.bottom,standing:!!p.standingAt?.({x:b.center.x,y:b.center.y,feet:b.bottom}),blocked:p.blocked(b.center.x,b.center.y),fullView:s.canBossAttack(),spriteVisible:rect.left>=v.left+24/c.zoom&&rect.right<=v.right-24/c.zoom&&rect.top>=v.top+24/c.zoom&&rect.bottom<=v.bottom-24/c.zoom,phasing:p.phasing,approach:!!p.approach};},
 read(){const s=this.scene(),b=s?.player?.body,e=s?.encounter,p=s?.bossTraversal;return {ready:!!(s?.ready&&s?.cameras?.main&&b&&s?.boss?.body),frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,result:e?.result,parryStart:e?.parryStart,phasing:p?.phasing,approach:p?.approach?{from:p.approach.from,to:p.approach.to,at:p.approach.at,duration:p.approach.duration}:null,light:p?.light?.scene?{x:p.light.x,y:p.light.y,frame:p.light.frame.name,visible:p.light.visible,active:p.light.active}:null,trails:p?.trails?.filter(q=>q.sprite.scene).map(q=>({x:q.sprite.x,y:q.sprite.y,at:q.at,frame:q.sprite.frame.name,alpha:q.sprite.alpha})),readyPoint:p?.readyPoint,settlingUntil:p?.settlingUntil,energy:e?.energy?{primaryMs:e.energy.primaryMs,phase:e.energy.phase,remaining:e.energy.remaining,elapsed:e.energy.elapsed}:null,boss:s?.ready?this.pose():null,logs:e?.audit?.slice(-100)};},
 attach(){const s=this.scene(),e=s.encounter,o=window.__pursuitObserver={events:[],warnings:[],phasedFrames:0};const original=e.log.bind(e),acceptance=this,select=e.pressure.selectAttack.bind(e.pressure);e.pressure.selectAttack=(...args)=>{o.entryAt=e.clock;o.entryPose=acceptance.pose();return select(...args);};e.log=(kind,data={})=>{original(kind,data);const row={at:Math.round(e.clock),clock:e.clock,kind,...data,pose:acceptance.pose(),entryPose:o.entryAt===e.clock?o.entryPose:null};o.events.push(row);if(/warning$|windup$/.test(kind))o.warnings.push(row);};s.events.on('postupdate',()=>{if(s.bossTraversal.phasing)o.phasedFrames++;});}
};`)});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&area=cargo&combatLog=1`);await wait(()=>window.__acceptance?.read().ready,null,60000);await frames(6);await page.evaluate(()=>window.__acceptance.attach());
 if(report.mode==='full'){
 await step('cargo-entry-fixture-and-real-box-top-route',async()=>{
  const r=await read();assert(Math.abs(r.x-3330)<5);assert.equal(r.inspection,true);assert.equal(r.energy.primaryMs,720000);assert.equal(r.energy.elapsed,0);
  report.entryFixture={kind:'area=cargo normal inspection entry',state:r};
  await routeTo({name:'Cargo entrance crate top',x:3750,y:6016,jump:true});
 });
 await step('normal-AI-blue-approach-real-M-freeze',async()=>{
  await page.locator('[data-combat]').click();await wait(()=>!!window.__acceptance.read().approach,null,10000);
  const before=await read();assert.equal(before.phasing,false);assert(!before.logs.some(r=>r.kind==='player-hit'),'First blue approach has no player contact damage');
  await page.keyboard.press('m');const paused=await read();assert(paused.overview&&paused.paused);assert(paused.approach,'Map opened before the approach finished');
  await frames(15);const after=await read();assert.equal(after.clock,paused.clock);assert.deepEqual(after.approach,paused.approach);assert.deepEqual(after.boss,paused.boss);assert.deepEqual(after.light,paused.light);assert.deepEqual(after.trails,paused.trails);await page.keyboard.press('m');await frames(1);
  assert((await read()).approach,'Resume preserves the in-flight approach');await page.screenshot({path:path.join(out,'blue-approach-midflight.png')});
  await wait(()=>window.__pursuitObserver.events.some(r=>r.kind==='boss-approach-arrived'));const arrived=await read();assert.equal(arrived.phasing,false);assert(arrived.boss.standing&&arrived.boss.fullView&&!arrived.boss.blocked);
  report.pause={before,paused,after,arrived};
 });
 await step('stationary-box-top-35s-normal-AI',async()=>{await observe('boxTop');});
 await step('real-R-and-real-Q-to-R2-narrow-gap',async()=>{
  await reset();const start=await read();
  // The native Blink executes all collision/safe-point checks. This is a real
  // player ability route, explicitly not proof of the A/D/Space rack climb.
  const aim=await page.evaluate(()=>{const s=window.__acceptance.scene(),c=s.cameras.main,b=s.player.body,v=c.worldView,x=4920-(b.center.x-s.player.x),y=5376-(b.bottom-s.player.y)-12;return {x:(x-v.x)*c.zoom,y:(y-v.y)*c.zoom,last:s.playerController.blinkAbility.lastBlinkTime};});
  assert(aim.x>0&&aim.x<1920&&aim.y>0&&aim.y<1080,'R2 gap is genuinely visible from the Cargo entry');await page.mouse.move(aim.x,aim.y);await tap('q');
  assert(await page.evaluate(last=>window.__acceptance.scene().playerController.blinkAbility.lastBlinkTime>last,aim.last),'Q must invoke the native safe Blink');
  await wait(()=>{const r=window.__acceptance.read();return Math.abs(r.x-4920)<18&&Math.abs(r.y-5376)<9&&r.grounded;});
  report.routes.push({target:{name:'R2 narrow gap',x:4920,y:5376},start,finish:await read(),inputs:'Mouse aim + real Q',scope:'Ability route, not rack stair traversal'});
  report.narrowGapStart=await read();await page.locator('[data-combat]').click();
 });
 await step('stationary-R2-gap-35s-normal-AI',async()=>{await observe('narrowGap');});
 }
 await step('real-F-Space-Q-and-R-cleanup',async()=>{
  // Reset through the real R key to the open Cargo entry. This checks controls
  // in ordinary combat before its first 5s attack; it is not a claim that a
  // magnetically rearranged narrow gap always has enough overhead jump space.
  await reset();await page.locator('[data-combat]').click();
  const start=await read();await tap('f');assert((await read()).parryStart>start.parryStart);
  await wait(()=>!window.__acceptance.scene().playerController.animationStateMachine.isActionLocked()&&window.__acceptance.read().grounded);
  await tap('Space');await wait(y=>window.__acceptance.read().y<y-40,start.y);report.jumpState=await read();
  const destination=await page.evaluate(()=>{const s=window.__acceptance.scene(),c=s.cameras.main,p=s.player.body,v=c.worldView;return {x:(p.center.x-v.x)*c.zoom,y:(p.center.y-100-v.y)*c.zoom,last:s.playerController.blinkAbility.lastBlinkTime};});
  await page.mouse.move(destination.x,destination.y);await tap('q');assert(await page.evaluate(last=>window.__acceptance.scene().playerController.blinkAbility.lastBlinkTime>last,destination.last),'Q must execute the real Blink ability');report.blinkState=await read();
  // The same normal round gives R a live approach sprite to clean, without forcing AI.
  await wait(()=>!!window.__acceptance.read().approach,null,10000);
  const cleanup=await page.evaluate(()=>{const p=window.__acceptance.scene().bossTraversal;window.__approachCleanup={p,light:p.light,trails:p.trails.map(q=>q.sprite)};return {lightActive:!!p.light?.active,trails:p.trails.length};});assert(cleanup.lightActive);
  await page.keyboard.press('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);const resetState=await read();assert.equal(resetState.approach,null);assert.equal(resetState.phasing,false);assert.equal(resetState.energy.elapsed,0);
  const cleared=await page.evaluate(()=>{const old=window.__approachCleanup;return {approach:old.p.approach,light:old.p.light,trails:old.p.trails.length,lightActive:old.light.active,trailActive:old.trails.some(o=>o.active)};});assert.deepEqual(cleared,{approach:null,light:null,trails:0,lightActive:false,trailActive:false});report.resetState={state:resetState,cleanup,cleared};
 });
 report.status='PASS';console.log('PASS Cargo blue-approach normal-AI acceptance');
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error('FAIL '+current+': '+error.message);process.exitCode=1;if(page){try{report.failureState=await read();report.failureObserver=await page.evaluate(()=>window.__pursuitObserver);}catch(e){report.stateReadError=String(e);}try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}}}
 finally{if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
