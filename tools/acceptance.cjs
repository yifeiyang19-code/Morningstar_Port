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
const out = path.join(root, 'artifacts/acceptance', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], scope:'Input-only west/Cargo route; real Dash valve fixtures explicitly labelled as initial positioning, not traversal.'};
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
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,physicsStep:this.physicsStep||0,x:b?.center.x,left:b?.left,right:b?.right,vx:b?.velocity.x,statuses:{burns:e?.statuses?.burns?.size||0,slows:e?.statuses?.slows?.size||0,movementMultiplier:e?.statuses?.movementMultiplier??1},y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,westGreybox:!!s?.layout?.westGreybox,routeMinY:this.routeProbe?.minY,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,valves:s?.westValves?.snapshot(),controlsLocked:s?.controlsLocked,dashing:s?.playerController?.directionalDash?.isDashing,dashAt:s?.playerController?.directionalDash?.lastDash?.horizontal,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-30)};
 },
 recordRoute(name) {
  this.routeProbe={name,samples:[],minY:this.scene().player.body.bottom};
  if(this.probeAttached)return;this.probeAttached=true;
  const s=this.scene();s.physics.world.on('worldstep',()=>{
   this.physicsStep=(this.physicsStep||0)+1;
   if(!this.routeProbe)return;const b=s.player.body,m=s.playerController.movement,r=s.ramps;
   this.routeProbe.minY=Math.min(this.routeProbe.minY,b.bottom);
   this.routeProbe.samples.push({clock:s.encounter.clock,physicsStep:this.physicsStep,vx:b.velocity.x,left:b.left,right:b.right,x:b.center.x,y:b.bottom,vy:b.velocity.y,gravity:b.gravity.y,blocked:{...b.blocked},touching:{...b.touching},ramp:r.contact,previous:r.previous?{...r.previous}:null,excluded:[...r.excluded],jumpBurst:m.jumpBurst?{...m.jumpBurst}:null,dash:s.playerController.directionalDash.isDashing,blink:s.playerController.blinkAbility.isBlinking,jumps:s.jumpCount,keys:{A:s.keyA.isDown,D:s.keyD.isDown,S:s.keyS.isDown,Space:s.cursors.space.isDown}});
   if(this.routeProbe.samples.length>1800)this.routeProbe.samples.shift();
  });
 }
};`)});
  });
  const phaserCache=path.join(process.env.LOCALAPPDATA||'', 'Temp', 'morningstar-phaser-3.80.1.js');
  if(fs.existsSync(phaserCache)){
   const bytes=fs.readFileSync(phaserCache);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned engine cache version');
   report.engine={version:'3.80.1',source:phaserCache,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
   await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);
  await step('boot',async()=>{await frames(5);const s=await read();assert.deepEqual(s.canvas,[1920,1080]);assert.equal(s.zoom,.48);assert.equal(s.g,false);assert(Math.abs(s.x-2210)<5);});
  if(process.argv.includes('--verify-failure'))await step('intentional-failure',async()=>assert.fail('Failure artifact self-check'));
  await step('map-pause-resume',async()=>{await tap('m');let s=await read();assert(s.overview&&s.paused);await frames(8);assert.equal((await read()).clock,s.clock);await tap('m');assert.equal((await read()).overview,false);});
  const greyboxMode=(await read()).westGreybox;
  if(greyboxMode)report.scope='Input-only whole west atrium / roof round trip; real Dash valve and crane fixtures explicitly labelled as initial positioning, not traversal.';
  // Fixed checkpoints are assertions, never assigned actor positions.
  const route=await page.evaluate(async()=>{
   if(window.__acceptance.scene().layout.westGreybox){
    const route=(await import('/src/Systems/full-port/WestTowerRoute.js')).westTowerRoute().map(p=>({...p}));
    if(!route.length)throw new Error('West greybox has no input-only traversal route');
    const last=route.at(-1);
    if(last.x!==2210||last.y!==6272)route.push({name:'从中庭底部走回正常出生点',x:2210,y:6272});
    return route;
   }
   const west=(await import('/src/Systems/full-port/CargoWestSlice.js')).CARGO_WEST_ROUTE.map(p=>({...p,inPlace:p.jump==='single'&&!!p.minRise}));
   if(!window.__acceptance.scene().layout.cargoMass)return west;
   const mass=(await import('/src/Systems/full-port/CargoMassBlockout.js')).CARGO_MASS_ROUTE;
   // The old two-box bay was replaced by solid racks. Keep the same input coverage
   // with the approved first crate, R1/R2 climb and two Cargo-to-tower round trips.
   return [...west.slice(0,9),
    {...mass[1],x:3750},
    {name:'走到入口货箱左端',x:3590,y:6016},
    mass[2],mass[3],
    {name:'从第二层货架返回第一层',x:4100,y:5760},
    {name:'货架二段跳越过空隙接入左塔 1F',x:3150,y:5568,jump:true,takeoff:3600,doubleAfter:650},
    {name:'从左塔 1F 落回 Cargo 第一层货架',x:3750,y:5760},
    {name:'再次从货架二段跳返回左塔 1F',x:3150,y:5568,jump:true,takeoff:3600,doubleAfter:650},
    ...west.slice(16)];
  });
  // The two long stairwell crossings need a lip takeoff and a descending
  // second jump, matching a real player's route rather than a fixed 800ms wait.
  for(const checkpoint of route)if(checkpoint.doubleAfter>=750){
   checkpoint.takeoff=checkpoint.takeoff==null?2490:1690;
   checkpoint.secondFallSpeed=180;
  }
  report.route=route;
  for(let i=0;i<route.length;i++)await step(`route-${String(i+1).padStart(2,'0')}`,async()=>{
   await frames(2); // Observe the previous key release before starting a new route.
   const target=route[i], deadline=Date.now()+20000;let jumped=null,second=false,clearedEdge=false,held='',minY=(await read()).y,startY=minY;
   await page.evaluate(name=>window.__acceptance.recordRoute(name),target.name);
   const rack=target.jump==='around'?await page.evaluate(target=>{
    const beams=window.__acceptance.scene().layout.cargoMass?.beams||[];
    const matches=beams.filter(b=>Math.abs(b.y-target.y)<1).sort((a,b)=>Math.min(Math.abs(target.edge-a.x),Math.abs(target.edge-a.x-a.w))-Math.min(Math.abs(target.edge-b.x),Math.abs(target.edge-b.x-b.w)));
    const b=matches[0];return b?{left:b.x,right:b.x+b.w,side:Math.abs(target.edge-b.x)<Math.abs(target.edge-b.x-b.w)?'left':'right'}:null;
   },target):null;
   const remaining=()=>Math.max(1,deadline-Date.now());
   const stopOnPhysics=async()=>{
    await page.keyboard.up('a');await page.keyboard.up('d');held='';const before=await read();
    await wait(step=>{const a=window.__acceptance,s=a.read();return s.physicsStep>step&&s.vx===0&&!a.scene().playerController.directionalDash.isDashing;},before.physicsStep,remaining());
    return read();
   };
   const prepareAround=async()=>{
    assert(rack,'Around route has an actual Cargo beam boundary');
    let s=await read();
    assert(!(s.grounded&&s.y>startY+90),'Around route lost its takeoff support; ground-level retries cannot reach this rack');
    const left=rack.side==='left',outside=state=>left?state.right<=rack.left-4:state.left>=rack.right+4;
    // Stop early when approaching the rack; when escaping from underneath it,
    // continue outward and accept overshoot instead of reversing toward its lip.
    const stopX=target.edge+(left?-24:24),key=stopX>s.x?'d':'a';
    if(Math.abs(s.x-stopX)>8||!outside(s)){
     await wait(key=>{const s=window.__acceptance.scene(),d=s.playerController.directionalDash;return !d.isDashing&&s.time.now-d.lastTap[key.toUpperCase()]>d.config.dashDoubleTapWindow+20;},key,remaining());
     await page.keyboard.down(key);held=key;
     await wait(({x,key})=>{const s=window.__acceptance.read();return key==='a'?s.x<=x:s.x>=x;},{x:stopX,key},remaining());
    }
    s=await stopOnPhysics();
    if(!outside(s)){
     const away=left?'a':'d';await wait(key=>{const s=window.__acceptance.scene(),d=s.playerController.directionalDash;return s.time.now-d.lastTap[key.toUpperCase()]>d.config.dashDoubleTapWindow+20;},away,remaining());
     await page.keyboard.down(away);held=away;
     await wait(rack=>{const s=window.__acceptance.read();return rack.side==='left'?s.right<=rack.left-16:s.left>=rack.right+16;},rack,remaining());
     s=await stopOnPhysics();
    }
    assert(outside(s),'Whole player body is outside the actual rack before jumping');
    assert(!(s.grounded&&s.y>startY+90),'Around takeoff must retain its supported starting height');
    jumped=s.clock;await tap('Space');
    await wait(()=>window.__acceptance.read().vy<0,null,remaining());
   };
   if(target.drop)await tap('s');
   if(target.jump==='single'&&target.inPlace){
    // This checkpoint is an in-place jump. Airborne A/D correction would
    // double-tap Dash and cease to test the single jump it claims to measure.
    await page.keyboard.up('a');await page.keyboard.up('d');await frames(2);
    let start=await read();
    // Releasing a held direction can leave one final physics step on a steep
    // slope. Align with real ground input before measuring this in-place jump;
    // observe the existing double-tap window so corrections cannot become Dash.
    while(!(start.grounded&&Math.abs(start.x-target.x)<18&&Math.abs(start.y-target.y)<9)){
     assert(Date.now()<deadline,'Single jump ground alignment timed out');
     assert(start.grounded,'Single jump alignment remains on the supported route');
     const key=target.x>start.x?'d':'a';
     await wait(key=>{const s=window.__acceptance.scene(),d=s.playerController.directionalDash;return !d.isDashing&&s.time.now-d.lastTap[key.toUpperCase()]>d.config.dashDoubleTapWindow+20;},key);
     try{await page.keyboard.down(key);await frames(1);}finally{await page.keyboard.up(key);}
     await frames(2);
     await wait(()=>{const s=window.__acceptance.scene();return s.player.body.velocity.x===0&&!s.playerController.directionalDash.isDashing;});
     start=await read();
    }
    await page.evaluate(name=>window.__acceptance.recordRoute(name),target.name);
    start=await read(); // Ground alignment is not part of the jump-height sample.
    assert(start.grounded&&Math.abs(start.x-target.x)<18&&Math.abs(start.y-target.y)<9,'Single jump starts at the original supported checkpoint');
    await tap('Space');
    await wait(()=>{const a=window.__acceptance;return a.routeProbe.samples.some(s=>s.vy<-100)&&a.read().grounded;},null,6000);
    const finish=await read();
    assert(start.y-finish.routeMinY>=target.minRise,'Single jump keeps the original minimum height assertion');
    assert(Math.abs(finish.x-target.x)<18&&Math.abs(finish.y-target.y)<9&&finish.grounded,'Single jump returns to the original supported checkpoint');
    return;
   }
   try {
    while(true){
     const s=await read();
     minY=Math.min(minY,s.y,s.routeMinY??Infinity);
     if(Math.abs(s.x-target.x)<18&&Math.abs(s.y-target.y)<9&&s.grounded&&(!target.jump||jumped!==null)&&(!target.minRise||startY-minY>=target.minRise))break;
     assert(Date.now()<deadline,`Route stalled: ${target.name}; actual ${s.x}, ${s.y}`);
     // A missed double jump must retry the same real inputs, not wait forever below R2.
     // Keep the original target, grounded/rise assertions and 20-second deadline.
     if(target.jump==='around'&&jumped!==null&&s.grounded&&Math.abs(s.y-target.y)>=9&&s.clock-jumped>1500){jumped=null;second=false;clearedEdge=false;}
     if(target.jump==='around'&&jumped===null){await prepareAround();continue;}
     if(target.jump==='around'&&jumped!==null&&s.y<=target.y-4)clearedEdge=true;
     const verticalOutsideRack=target.jump==='around'&&jumped!==null&&!clearedEdge;
     const longLipApproach=target.secondFallSpeed!=null&&jumped===null;
     const stagedTakeoff=greyboxMode&&target.jump&&target.takeoff!=null&&jumped===null;
     const aim=longLipApproach||stagedTakeoff?target.takeoff:target.jump==='around'&&!clearedEdge?target.edge:target.x;
     const keepDirectionAtLip=(longLipApproach||stagedTakeoff)&&Math.abs(aim-s.x)<(stagedTakeoff?18:8);
     const key=keepDirectionAtLip?(target.x>s.x?'d':'a'):!verticalOutsideRack&&Math.abs(aim-s.x)>(greyboxMode?18:8)?(aim>s.x?'d':'a'):'';
     if(key!==held){if(held)await page.keyboard.up(held);if(key){if(greyboxMode)await wait(key=>{const s=window.__acceptance.scene(),d=s.playerController.directionalDash;return !d.isDashing&&s.time.now-d.lastTap[key.toUpperCase()]>d.config.dashDoubleTapWindow+25;},key);await page.keyboard.down(key);}held=key;}
     const takeoff=target.jump==='around'?Math.abs(s.x-target.edge)<8:s.grounded&&(target.takeoff==null||Math.abs(s.x-target.takeoff)<(longLipApproach?8:18));
     if(target.jump&&jumped===null&&takeoff){if(target.jump==='around'&&held){await page.keyboard.up(held);held='';await frames(2);}jumped=(await read()).clock;await tap('Space');}
     // Trigger near the real first apex. Fixed 500–800ms waits belong to the
     // old slower launch and can head-butt a rack or miss the second jump.
     const secondDue=greyboxMode&&target.doubleAfter!=null?s.clock-jumped>=target.doubleAfter:s.vy>=(target.secondFallSpeed??-120);
     if(target.jump!=='single'&&jumped!==null&&!second&&s.jumps===1&&secondDue&&!s.grounded){second=true;await tap('Space');}
     await frames(1);
    }
   }finally{if(held)await page.keyboard.up(held);}
   if(greyboxMode){
    const probe=await page.evaluate(()=>window.__acceptance.routeProbe);
    assert(probe.samples.length>1,'The route retains actual physics-step evidence');
    assert(probe.samples.every(p=>!p.dash&&!p.blink),'Ordinary tower traversal never uses Dash or Blink');
    if(target.jump==='single'){
     assert(probe.samples.some(p=>p.jumps===1&&p.vy<0),'A single-jump platform climb launches a real first jump');
     assert(probe.samples.every(p=>p.jumps<=1),'Single-jump stages do not silently use a second jump');
     assert(startY-target.y>=-9&&startY-minY>=Math.max(0,startY-target.y-9),'The single jump clears the declared platform elevation, including the same-height roof gap');
    }
   }
  });
  await step('g-power-keyboard',async()=>{await tap('e');await wait(()=>window.__acceptance.read().g);assert((await read()).gRemaining>80);});
  await step('parry-input',async()=>{const before=(await read()).parryStart;await tap('f');assert((await read()).parryStart>before);});
  // Valve impacts need combat rules; isolate unrelated AI, then restore its methods.
  await page.evaluate(()=>{const s=window.__acceptance.scene(),t=s.bossTraversal;window.__acceptance.valveAI={nextAttack:s.encounter.nextAttack,select:s.encounter.pressure.selectAttack,prepare:t.prepareAttack,update:t.update};s.encounter.nextAttack=Infinity;s.encounter.pressure.selectAttack=()=>false;t.cancelApproach('inspection');t.prepareAttack=()=>false;t.update=()=>s.boss.setVelocity(0,0);});
  await page.locator('[data-combat]').click();
  // Read the production adapter used by this exact layout. A formal station
  // supplies V1..V4; a legacy layout keeps its own real branch IDs.
  const valveFixtureData=await page.evaluate(async()=>{
   const s=window.__acceptance.scene(),{westValveData}=await import('/src/Systems/full-port/WestValveData.js'),data=westValveData(s.layout);
   const branches=data.valves.filter(v=>v.type==='branch');
   if(branches.length!==3||new Set(branches.map(v=>v.id)).size!==3)throw new Error('Production valve provider must expose exactly three distinct branches');
   for(const v of branches){const live=s.westValves.state(v.id);if(!live||['id','type','x','y','width','height','groupId'].some(k=>live[k]!==v[k]))throw new Error('Live valve does not match production provider: '+v.id);}
   return {source:data.source||(data.temporary?'legacy-provider':'layout.westValves'),temporary:data.temporary,branches};
  });report.valveFixtureProvider=valveFixtureData;
  for(const declaredValve of valveFixtureData.branches){const id=declaredValve.id;await step(`fixture-valve-${id}`,async()=>{
   const fixture=await page.evaluate(declared=>{
    const s=window.__acceptance.scene(),v=s.westValves.state(declared.id),b=s.player.body,feet=v.y+v.height;
    const overlaps=(x,r)=>x+b.width/2>r[0]&&x-b.width/2<r[0]+r[2]&&feet>r[1]&&feet-b.height<r[1]+r[3];
    // This is the one declared initial fixture, never a mid-route reposition.
    // Pick an empty left approach before placing; keep every live box intact.
    const offsets=[105,117,129,141,153],startX=offsets.map(n=>v.x-n).find(x=>!s.arena.solidRects.some(r=>overlaps(x,r)));
    if(startX===undefined)throw new Error('No empty initial valve fixture; an actual A/D/Space approach must be supplied for '+v.id);
    s.place(s.player,startX,feet);s.place(s.boss,v.x+1100,feet);
    return {valve:v,initial:{x:startX,feet},route:{keys:['d','a','d'],midRouteReposition:false},initialPositionOnly:true,routeVerification:false};
   },declaredValve);(report.valveFixtures??=[]).push(fixture);await frames(5);await wait(()=>window.__acceptance.read().grounded);
   for(let index=0;index<3;index++){
    const key=index===1?'a':'d';await wait(key=>{const s=window.__acceptance.scene(),d=s.playerController.directionalDash,c=s.playerController.config;return s.clocks.worldNow-d.lastDash.horizontal>=c.dashCooldownHorizontal+30&&s.clocks.uiNow-d.lastTap[key.toUpperCase()]>c.dashDoubleTapWindow+30;},key);
    const before=await read();
    // Double taps are real input measured in UI time; five render-frame waits can
    // exceed the production 280ms window under capture load. Keep both sampled
    // key edges, using the same two-down/one-up rhythm as the valve acceptance.
    await page.keyboard.down(key);await frames(2);await page.keyboard.up(key);await frames(1);
    await page.keyboard.down(key);try{await wait(previous=>window.__acceptance.read().dashAt>previous,before.dashAt,2000);}finally{await page.keyboard.up(key);}await wait(()=>!window.__acceptance.read().dashing);await frames(3);
    const state=await read();assert.equal(state.valves.valves.find(v=>v.id===id).steps,index+1,'One real Dash turns one step');assert(Math.abs(state.x-before.x)>=48,'Real Dash has at least 48 units of completed movement');assert(Math.abs(state.x-before.x)>200,'Dash actually passes the valve');assert.equal(state.controlsLocked,false);
    if(index===0){await tap('e');assert.equal((await read()).valves.valves.find(v=>v.id===id).steps,1,'No E command or QTE resets the partial valve');await frames(20);const start=(await read()).x;await page.keyboard.down('d');await frames(8);await page.keyboard.up('d');await frames(3);assert((await read()).x>start+10,'Partial valve leaves ordinary movement available');await page.keyboard.down('a');await frames(8);await page.keyboard.up('a');await frames(3);assert.equal((await read()).valves.valves.find(v=>v.id===id).steps,1,'Ordinary movement preserves the partial valve');}
   }
   await wait(id=>window.__acceptance.read().valves.valves.find(v=>v.id===id).open,id);assert(!(await page.evaluate(()=>window.__acceptance.scene().westValves.bossGroups().map(g=>g.id))).includes(fixture.valve.groupId));
  });}
  assert((await read()).valves.stairsUnlocked,'Opening all branches unlocks the return stair');
  await page.locator('[data-combat]').click();await page.evaluate(()=>{const s=window.__acceptance.scene(),a=window.__acceptance.valveAI;s.encounter.nextAttack=a.nextAttack;s.encounter.pressure.selectAttack=a.select;s.bossTraversal.prepareAttack=a.prepare;s.bossTraversal.update=a.update;});
  await step('combat-toggle',async()=>{await page.locator('[data-combat]').click();await frames();assert.equal((await read()).inspection,false);await page.locator('[data-combat]').click();assert.equal((await read()).inspection,true);});
  await step('fixture-crane-release',async()=>{
   const before=await page.evaluate(()=>window.__acceptance.scene().crateSprites.length);
   await page.keyboard.down('e');
   // Spawn above the moving one-way surface so physics establishes a landing.
   // Placing exactly on its previous-frame Y can miss collision as the claw rises.
   const board=()=>page.evaluate(()=>{const s=window.__acceptance.scene(),c=s.facilities.cranes[0];s.place(s.player,c.x+272,c.cy-50);});
   await board();report.craneFixture={reboards:0,continuousStandingVerified:false};
   try{
    let progress=0,lastProgress=Date.now();const deadline=Date.now()+75000;
    while(true){
     const c=await page.evaluate(()=>{const c=window.__acceptance.scene().facilities.cranes[0];return {phase:c.phase,progress:c.progress,releaseSeconds:c.releaseSeconds};});
     report.craneFixture.last=c;
     if(c.phase==='landed'){assert(c.progress>=c.releaseSeconds);break;}
     assert(Date.now()<deadline,'Crane accumulated hold/release timed out');
     if(c.progress>progress){progress=c.progress;lastProgress=Date.now();}
     // Existing moving-platform contact can drop the rider. This is an explicit
     // mechanism fixture, not a claim of uninterrupted crane riding/traversal.
     if(c.phase==='suspended'&&Date.now()-lastProgress>1000){await board();report.craneFixture.reboards++;lastProgress=Date.now();}
     await frames(3);
    }
   }finally{await page.keyboard.up('e');}
   assert.equal(await page.evaluate(()=>window.__acceptance.scene().crateSprites.length),before+1);
  });
  await step('restart-clears-state',async()=>{await tap('r');await wait(()=>{const s=window.__acceptance.read();return s.ready&&!s.g&&s.valves?.valves.every(v=>v.steps===0&&!v.open)&&!s.valves.stairsUnlocked&&Math.abs(s.x-2210)<5;});});
  report.status='PASS';console.log('PASS acceptance');
 }catch(error){
  report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
  if(page){
   try{report.failureState=await read();report.failedRouteProbe=await page.evaluate(()=>window.__acceptance?.routeProbe);}catch(e){report.stateReadError=String(e);}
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
