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
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], fixtures:[], scope:'v2 formal west tower: only initial actor positioning, isolated unrelated Boss AI and an explicit real cast are fixtures. No HP, clock, crate or lift positions are written. A/D, double-D Dash, E call, walk-in boarding, M and R use actual keys. New steam art is not yet connected; screenshots prove geometry, HUD and authoritative states, not completed VFX.'};
report.selection={only:process.argv.find(a=>a.startsWith('--only='))?.slice(7)||null};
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
  if(report.selection.only&&!name.includes(report.selection.only))return;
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
  report.testUrl=`http://127.0.0.1:${server.address().port}`;report.previewUrl='http://127.0.0.1:8003/?scene=rework&area=west';
  const {chromium}=playwright();
  browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL || 'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});
  page=await context.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror',e=>report.errors.push(e.stack||String(e)));
  page.on('console',m=>{report.console.push({type:m.type(),text:m.text()});if(m.type()==='error')report.errors.push(m.text());});
  page.on('requestfailed',r=>report.errors.push(`${r.url()}: ${r.failure()?.errorText}`));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
  const phaserCache=path.join(process.env.LOCALAPPDATA||'','Temp','morningstar-phaser-3.80.1.js');
  if(fs.existsSync(phaserCache)){const bytes=fs.readFileSync(phaserCache);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned engine cache version');report.engine={version:'3.80.1',source:phaserCache,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));}
  // Test-only hook: no production file changes, query-string-safe route, fail if marker drifts.
  await page.route('**/src/main.js*',async route=>{
   const response=await route.fetch(), source=await response.text(), marker='new Phaser.Game(config);';
   if(source.split(marker).length!==2)throw new Error('Acceptance hook marker changed');
   await route.fulfill({response,body:source.replace(marker,`const acceptanceGame = new Phaser.Game(config);
window.__acceptance = {
 scene: () => acceptanceGame.scene.getScene('FullPortScene'),
 read() {
  const s=this.scene(), b=s?.player?.body, f=s?.facilities, e=s?.encounter;
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,left:b?.left,right:b?.right,top:b?.top,grounded:!!(b?.blocked.down||b?.touching.down),vx:b?.velocity.x,vy:b?.velocity.y,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,g:f?.gDone,dash:!!s?.playerController?.directionalDash?.isDashing,regenBlocked:!!e?.statuses?.regenBlocked,movementMultiplier:e?.statuses?.movementMultiplier,burns:[...(e?.statuses?.burns?.values()||[])],slows:[...(e?.statuses?.slows?.values()||[])],jet:e?.pressure?.shaftJet?.presentationState(),jetReady:e?.pressure?.shaftJet?.readyAt,lifts:f?.lifts?.map(l=>({id:l.id,x:l.x,w:l.w,y:l.y,ys:l.ys,stops:l.stops,target:l.target,phase:l.phase,door:l.door,jetDriven:l.jetDriven,passenger:l.passenger})),playerLift:f?.playerLift?.id,liftProtected:!!s?.playerLiftInvulnerable,bodyEnabled:b?.enable,hud:s?.hud?.text,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-40)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);


  async function fresh({playerX=2800,floor='G',bossX=2300,feet,bossFeet}={}){
   for(const key of ['a','d','w','s','Space','e','f','q','m'])await page.keyboard.up(key);
   await page.goto(`${report.testUrl}/?scene=rework&area=west&combatLog=1`);await wait(()=>window.__acceptance?.read().ready,null,60000);await frames(4);
   const fixture=await page.evaluate(async({playerX,floor,bossX,feet,bossFeet})=>{
    const s=window.__acceptance.scene(),e=s.encounter,{FLOORS,REGIONS}=await import('./src/Systems/full-port/FullPortLayout.js'),{SHAFT_JET_TUNING}=await import('./src/Systems/full-port/FullPortShaftJet.js');window.__jetFloors=FLOORS;window.__jetRegion=REGIONS.find(r=>r.id==='west');window.__jetTuning=SHAFT_JET_TUNING;
    const playerFeet=feet??FLOORS[floor],bossStartFeet=bossFeet??FLOORS[floor]-80;s.place(s.player,playerX,playerFeet);s.place(s.boss,bossX,bossStartFeet);
    const requested={x:bossX,feet:bossStartFeet},t=s.bossTraversal,b=s.boss.body;
    if(t.blocked(b.center.x,b.center.y)){const candidates=[];for(let dx=-1024;dx<=1024;dx+=64)for(let dy=-1024;dy<=1024;dy+=64){const point={x:bossX+dx,y:bossStartFeet+dy-b.height/2};if(!t.blocked(point.x,point.y)&&t.visibleAt(point))candidates.push({x:point.x,feet:point.y+b.height/2,distance:Math.hypot(dx,dy)});}candidates.sort((a,b)=>a.distance-b.distance);if(!candidates.length)throw Error('No clear starting Boss fixture');s.place(s.boss,candidates[0].x,candidates[0].feet);}
    s.bossTraversal.phasing=false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;
    window.__jetFloorCollisions=()=>[...s.arena.data.solids,...s.arena.data.platforms].filter(r=>Object.values(FLOORS).some(y=>Math.abs(r.y-y)<1)&&r.x<window.__jetRegion.bounds[0]+window.__jetRegion.bounds[2]&&r.x+r.w>window.__jetRegion.bounds[0]).map(r=>{const obj=s.arena.bindings.get(r.id),body=obj?.body;return {id:r.id,name:r.name,geometry:[r.x,r.y,r.w,r.h],enabled:!!body?.enable,body:body?[body.x,body.y,body.width,body.height]:null};});
    window.__jetEvents=[];window.__jetSamples=[];for(const type of ['warning','erupt','front','sustain','hit','burn','lift','end'])s.events.on('shaft-jet-'+type,data=>window.__jetEvents.push({type,at:e.clock,...JSON.parse(JSON.stringify(data))}));
    s.events.on('postupdate',()=>window.__jetSamples.push(window.__acceptance.read()));
    return {player:{x:playerX,feet:playerFeet},bossRequested:requested,bossResolved:{x:s.boss.body.center.x,feet:s.boss.body.bottom},wholeBodyClear:!t.blocked(s.boss.body.center.x,s.boss.body.center.y),floors:FLOORS,tuning:SHAFT_JET_TUNING};
   },{playerX,floor,bossX,feet,bossFeet});report.fixtures.push(fixture);await page.locator('[data-combat]').click();await page.evaluate(()=>window.__acceptance.scene().panel.style.display='none');await frames(5);return fixture;
  }
  async function cast(){return page.evaluate(()=>{const s=window.__acceptance.scene(),j=s.encounter.pressure.shaftJet;j.readyAt=0;if(!j.start())throw Error('Real jet refused: '+JSON.stringify({view:s.encounter.canBossAttack(),player:s.player.body.center,boss:s.boss.body.center}));return {state:j.presentationState(),readyAt:j.readyAt,geometry:s.arena.solidRects.map(r=>[...r]),floorCollisions:window.__jetFloorCollisions()};});}
  async function details(){return page.evaluate(()=>({state:window.__acceptance.read(),events:window.__jetEvents,samples:window.__jetSamples,audit:window.__acceptance.scene().encounter.audit,floorCollisions:window.__jetFloorCollisions()}));}
  async function hold(key,predicate,arg,timeout=6000){await page.keyboard.down(key);try{await wait(predicate,arg,timeout);}finally{await page.keyboard.up(key);}}
  const ended=()=>wait(()=>!window.__acceptance.read().jet,null,10000);
  async function leftGap(start){const sorted=start.state.columns.slice().sort((a,b)=>a.x-b.x),center=start.state.columns[0],left=sorted.filter(c=>c.x<center.x).at(-1);assert(left,'A real gap exists to the left');const gap=(left.x+center.x)/2;await hold('a',x=>window.__acceptance.read().x<=x,gap);await frames(2);const state=await read();assert(state.right<center.x-center.width/2&&state.left>left.x+left.width/2,'The complete player body fits between actual columns');return gap;}
  function rapidFront(result,start,tuning){
   assert.equal(tuning.riseMs,90,'Approved quick rise lasts 90 world milliseconds');assert.equal(tuning.risePower,3,'Approved quick rise uses the cubic ease-out');
   const samples=result.samples.filter(s=>s.jet?.castId===start.state.castId&&Number.isFinite(s.jet.releasedAt)),summary=[];
   for(const column of start.state.columns){
    const records=samples.map(s=>({at:s.clock,elapsed:s.clock-s.jet.releasedAt,column:s.jet.columns.find(c=>c.id===column.id)})).filter(r=>r.column);
    assert(records.some(r=>r.elapsed===0&&Math.abs(r.column.frontY-column.bottomY)<1e-4),'Actual release frame starts at the bottom');
    const intermediate=records.filter(r=>r.elapsed>0&&r.elapsed<tuning.riseMs);assert(intermediate.length,'Rapid rise retains an observed continuous intermediate front');
    for(let i=0;i<records.length;i++){const r=records[i],fraction=1-Math.pow(1-Math.max(0,Math.min(1,r.elapsed/tuning.riseMs)),tuning.risePower),expected=column.bottomY-(column.bottomY-column.topY)*fraction;assert(Math.abs(r.column.frontY-expected)<1e-4,'Each column front follows its own locked height and real world elapsed time');if(i)assert(r.column.frontY<=records[i-1].column.frontY+1e-4,'The actual front advances monotonically upwards');}
    const arrival=records.find(r=>r.elapsed>=tuning.riseMs);assert(arrival&&Math.abs(arrival.column.frontY-column.topY)<1e-4,'Front reaches the locked top by the first frame at or after 90ms');
    const sustain=result.events.find(e=>e.type==='sustain'&&e.columnId===column.id);assert(sustain&&sustain.at>=samples[0].jet.releasedAt+tuning.riseMs,'Sustain starts after the real quick front arrives');
    summary.push({columnId:column.id,bottomY:column.bottomY,topY:column.topY,samples:records.filter(r=>r.elapsed<=tuning.riseMs+40).map(r=>({elapsed:r.elapsed,frontY:r.column.frontY,fraction:(column.bottomY-r.column.frontY)/(column.bottomY-column.topY)})),sustainAt:sustain.at});
   }
   assert.deepEqual(result.floorCollisions,start.floorCollisions,'Jet passage leaves actual floor collision bodies and geometry unchanged');return summary;
  }

  await step('v2-floor-origins-real-A-D-gaps-on1F-and5F',async()=>{
   report.floorOrigins=[];
   for(const scenario of [{floor:'1F',next:'G',playerX:1200,bossX:1600,key:'a'},{floor:'5F',next:'4F',playerX:2350,bossX:2300,key:'d'}]){
    const fixture=await fresh(scenario),initial=await read(),start=await cast(),columns=start.state.columns;
    assert(initial.grounded&&Math.abs(initial.y-fixture.floors[scenario.floor])<5,'Initial fixture is standing on the actual authored landing');
    const warning=await page.evaluate(()=>window.__jetEvents.find(e=>e.type==='warning'));
    assert.deepEqual(warning.columns,columns.map(({id,x,width,bottomY,topY})=>({id,x,width,bottomY,topY})),'Warning exposes exactly the authoritative locked column geometry');
    for(const c of columns){
     assert.equal(c.bottomY,fixture.floors[scenario.next],'Column and nozzle originate at the exact next FLOORS top without40-unit offset');
     assert.equal(c.frontY,c.bottomY,'Warning front shares the exact floor top');
     assert(start.floorCollisions.some(r=>r.enabled&&r.geometry[1]===c.bottomY&&c.x>=r.geometry[0]&&c.x<=r.geometry[0]+r.geometry[2]),'This labelled slice uses actual solid support under each column center');
    }
    await page.screenshot({path:path.join(out,`floor-origins-${scenario.floor}-warning.png`)});
    const sorted=columns.slice().sort((a,b)=>a.x-b.x),center=columns[0],neighbor=sorted.find(c=>scenario.key==='a'?c.x<center.x:c.x>center.x),gap=(center.x+neighbor.x)/2;
    await hold(scenario.key,({x,key})=>{const s=window.__acceptance.read();return key==='a'?s.x<=x:s.x>=x;},{x:gap,key:scenario.key});
    await frames(2);const moved=await read(),low=Math.min(center.x,neighbor.x)+center.width/2,high=Math.max(center.x,neighbor.x)-center.width/2;
    assert(moved.left>low&&moved.right<high,'Actual A/D movement places the whole body in a safe column gap');
    assert(moved.grounded&&Math.abs(moved.y-fixture.floors[scenario.floor])<5,'Movement remains on the actual landing without teleports or floor penetration');
    await wait(()=>window.__acceptance.read().jet?.stage==='active');await page.screenshot({path:path.join(out,`floor-origins-${scenario.floor}-active-gap.png`)});
    await ended();const final=await details();assert.equal(final.state.hp,initial.hp);assert(!final.events.some(e=>e.type==='hit'));
    const front=rapidFront(final,start,fixture.tuning);report.floorOrigins.push({scenario,fixture,start,warning,moved,front,final});
   }
  });

  await step('v2-locked-different-height-columns-M-pause-and-real-A-gap',async()=>{
   await fresh();const start=await cast(),columns=start.state.columns;report.warning=start;assert.equal(columns.length,3);assert.equal(new Set(columns.map(c=>c.topY)).size,3);assert(columns.every(c=>c.width===report.fixtures.at(-1).tuning.width));const sorted=columns.slice().sort((a,b)=>a.x-b.x);for(let i=1;i<sorted.length;i++)assert(sorted[i].x-sorted[i-1].x-(sorted[i].width+sorted[i-1].width)/2>34,'Column gaps fit a full player');
   await tap('m');const paused=await read();await frames(20);assert.equal((await read()).clock,paused.clock);assert.deepEqual((await read()).jet,paused.jet);await tap('m');await leftGap(start);
   assert.deepEqual((await read()).jet.columns.map(c=>({x:c.x,topY:c.topY,bottomY:c.bottomY})),columns.map(c=>({x:c.x,topY:c.topY,bottomY:c.bottomY})),'Locked positions and heights do not follow movement');await wait(()=>window.__acceptance.read().jet?.stage==='active');await page.screenshot({path:path.join(out,'locked-columns-gap-active.png')});await ended();const final=await details();assert.equal(final.state.hp,2000);assert(!final.audit.some(e=>e.kind==='player-hit'&&e.source==='井道喷流'));assert(final.events.some(e=>e.type==='sustain'));report.front=rapidFront(final,start,report.fixtures.at(-1).tuning);report.gap=final;
  });
  await step('v2-standing-first-100-and-16-DOT-ticks-cap-300-no-regen',async()=>{
   await fresh();const initial=await read(),start=await cast();await wait(()=>window.__jetSamples.some(s=>s.jet?.stage==='active'));const early=await page.evaluate(()=>window.__jetSamples.find(s=>s.jet?.stage==='active'&&s.jet.columns[0].frontY>s.y));assert(early,'The same-frame release sample observes the front below the player');assert.equal(early.hp,initial.hp,'Front below player has no premature hit');assert(!early.regenBlocked);await wait(()=>window.__jetSamples.some(s=>s.regenBlocked));const first=await page.evaluate(()=>window.__jetSamples.find(s=>s.regenBlocked));assert.equal(initial.hp-first.hp,100);assert((await read()).hud.includes('恢复被禁用'));await page.screenshot({path:path.join(out,'burn-no-regen-HUD.png')});await wait(()=>!window.__acceptance.read().regenBlocked,null,16000);const final=await details(),hits=final.audit.filter(e=>e.kind==='player-hit'&&e.source==='井道喷流'&&e.castId===start.state.castId),direct=hits.filter(e=>!e.dot),dots=hits.filter(e=>e.dot);assert.equal(direct.length,1);assert.equal(direct[0].amount,100);assert.equal(dots.length,16);assert(dots.every(e=>e.amount===12.5));assert.equal(hits.reduce((n,e)=>n+e.amount,0),300);for(let i=1;i<dots.length;i++)assert(Math.abs(dots[i].at-dots[i-1].at-250)<40,'DOT settles every real quarter-second');const blocked=final.samples.filter(s=>s.regenBlocked);for(let i=1;i<blocked.length;i++)assert(blocked[i].hp<=blocked[i-1].hp,'Burn disables natural recovery');assert(final.events.some(e=>e.type==='burn'&&e.state==='start')&&final.events.some(e=>e.type==='burn'&&e.state==='end'));assert(blocked.every(sample=>Math.abs(sample.y-report.fixtures.at(-1).floors.G)<5),'The actual solid floor keeps the burning player standing above it');report.burnFront=rapidFront(final,start,report.fixtures.at(-1).tuning);report.burn=final;
  });
  await step('v2-real-A-leaves-column-and-slow-recovers-linearly-in-2s',async()=>{
   await fresh();const start=await cast();await wait(()=>window.__acceptance.read().regenBlocked);assert(Math.abs((await read()).movementMultiplier-.5)<.03);await leftGap(start);await frames(2);const exit=await read(),slow=exit.slows[0];assert(slow);const observations=[];for(const elapsed of [500,1000,1900,2100]){await wait(at=>window.__acceptance.read().clock>=at,slow.at+elapsed);const observed=await read(),expected=1-slow.amount*Math.max(0,(slow.until-observed.clock)/slow.duration);assert(Math.abs(observed.movementMultiplier-expected)<.02,'Observed speed follows world-time linear recovery');observations.push(observed);}assert.equal(observations.at(-1).movementMultiplier,1);assert.equal(observations.at(-1).slows.length,0);report.slow={exit,observations};await ended();
  });
  await step('v2-actual-double-D-Dash-crosses-active-column-immune',async()=>{
   await fresh();const initial=await read(),start=await cast();await leftGap(start);await wait(()=>{const s=window.__acceptance.read();return s.jet?.stage==='active'&&s.jet.columns[0].frontY<s.top;});const before=await read();await page.keyboard.down('d');await frames(2);await page.keyboard.up('d');await frames(2);await page.keyboard.down('d');try{await wait(()=>window.__jetSamples.some(s=>s.dash)&&!window.__acceptance.read().dash);}finally{await page.keyboard.up('d');}const after=await read();assert(after.left>start.state.columns[0].x+start.state.columns[0].width/2,'Dash actually traverses the full active column');assert(before.right<start.state.columns[0].x-start.state.columns[0].width/2);await ended();const final=await details();assert(final.samples.some(s=>s.dash));assert.equal(final.state.hp,initial.hp);assert(!final.audit.some(e=>e.kind==='player-hit'&&e.source==='井道喷流'));assert(!final.events.some(e=>e.type==='burn'));report.dash=final;
  });
  await step('v2-real-E-call-walk-in-and-jet-pushes-cargo-lift-to-highest',async()=>{
   await fresh({playerX:1000,bossX:1200});await tap('e');await wait(()=>window.__acceptance.read().lifts.find(l=>l.id==='west').phase==='open',null,14000);await hold('a',()=>{const s=window.__acceptance.read(),l=s.lifts.find(l=>l.id==='west');return s.x<l.x+l.w-70;});const boarded=await read(),lift=boarded.lifts.find(l=>l.id==='west');assert(boarded.x>lift.x+45&&boarded.x<lift.x+lift.w-45&&Math.abs(boarded.y-lift.y)<32,'E call and real A enter the actual open cabin');const start=await cast();await wait(()=>window.__acceptance.read().lifts.find(l=>l.id==='west').jetDriven,null,6000);const pushed=await read(),car=pushed.lifts.find(l=>l.id==='west'),highest=Math.min(...car.ys);assert.equal(car.ys[car.target],highest);assert.equal(car.stops[car.target],car.stops[car.ys.indexOf(highest)],'Destination is the actual highest layout stop');assert(car.y>highest+300,'Jet redirects without teleporting');assert(pushed.liftProtected&&pushed.playerLift==='west');assert.equal(pushed.hp,boarded.hp);await page.screenshot({path:path.join(out,'occupied-cargo-lift-jet-push.png')});await wait(()=>{const s=window.__acceptance.read(),l=s.lifts.find(l=>l.id==='west');return l.y===Math.min(...l.ys)&&l.phase==='unloading'&&!s.playerLift;},null,16000);const arrival=await read();assert(!arrival.liftProtected&&arrival.bodyEnabled);assert(Math.abs(arrival.y-highest)<5);assert.equal(arrival.lifts.find(l=>l.id==='west').door,1);await hold('d',()=>{const s=window.__acceptance.read(),l=s.lifts.find(l=>l.id==='west');return s.x>l.x+l.w+50;});report.lift={boarded,pushed,arrival,final:await details(),cast:start};
  });
  await step('v2-unpowered-crown-jet-pushes-to-T',async()=>{
   await fresh({playerX:2700,floor:'5F',bossX:2300});const initial=await read(),start=await cast();await wait(()=>window.__jetSamples.some(s=>s.regenBlocked));const highHit=await page.evaluate(()=>window.__jetSamples.find(s=>s.regenBlocked));assert.equal(initial.hp-highHit.hp,100,'Standing on the high 5F floor does not shield the player from the reached column');assert(Math.abs(highHit.y-report.fixtures.at(-1).floors['5F'])<5,'The high-floor collision remains solid at actual contact');await page.screenshot({path:path.join(out,'high-floor-hit-collision-intact.png')});await leftGap(start);await wait(()=>window.__acceptance.read().lifts.find(l=>l.id==='crown').jetDriven,null,6000);const push=await read(),crown=push.lifts.find(l=>l.id==='crown');assert.equal(push.g,false);assert.equal(crown.stops[crown.target],'T');assert.equal(crown.ys[crown.target],Math.min(...crown.ys));assert.equal(crown.ys[crown.target],report.fixtures.at(-1).floors.T);await wait(()=>{const l=window.__acceptance.read().lifts.find(l=>l.id==='crown');return l.y===Math.min(...l.ys)&&l.phase==='open';},null,13000);report.crown=await details();report.crownHighHit=highHit;assert.deepEqual(report.crown.floorCollisions,start.floorCollisions,'High-floor jet passage leaves the real floor collision intact');assert.equal(report.crown.state.lifts.find(l=>l.id==='crown').jetDriven,false);
  });
  await step('v2-real-D-region-exit-cancels-and-retains-cooldown',async()=>{
   const bounds=await page.evaluate(()=>window.__jetRegion.bounds);await fresh({playerX:bounds[0]+bounds[2]-70,bossX:2900});const start=await cast();await hold('d',x=>window.__acceptance.read().x>x,bounds[0]+bounds[2]+30);await frames(3);const final=await details();assert.equal(final.state.jet,null);assert.equal(final.state.jetReady,start.readyAt);assert(final.events.some(e=>e.type==='end'&&e.reason==='cancel'));assert(!final.events.some(e=>e.type==='erupt'));report.exit=final;
  });
  await step('v2-R-cleans-burn-slow-column-and-lift-impulses',async()=>{
   await fresh();await cast();await wait(()=>window.__acceptance.read().regenBlocked);await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);const reset=await read();assert.equal(reset.jet,null);assert.equal(reset.regenBlocked,false);assert.deepEqual(reset.burns,[]);assert.deepEqual(reset.slows,[]);assert.equal(reset.movementMultiplier,1);assert(!reset.lifts.some(l=>l.jetDriven));assert(!reset.liftProtected);assert(await page.evaluate(()=>!window.__acceptance.scene().encounter.pressure.shaftJet.label.visible));report.retry=reset;
  });
  assert(report.steps.length>0,'Acceptance selection must execute at least one step');report.status='PASS';console.log('PASS Boss shaft jet acceptance');
 }catch(error){
  report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
  if(page){
   try{report.failureState=await read();report.failureDetails=await page.evaluate(()=>({events:window.__jetEvents,samples:window.__jetSamples,audit:window.__acceptance.scene().encounter.audit}));}catch(e){report.stateReadError=String(e);}
   // Boot failures may have no hook; still preserve the visible error panel.
   try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}
  }
 }
 finally{
  if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}
  if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
  report.finished=new Date().toISOString();write();console.log(report.status+' Shaft jet v2'+(report.selection.only?' (diagnostic selection)':''));console.log('Evidence: '+out);
 }
})();
