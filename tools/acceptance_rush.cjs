const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const root=path.resolve(__dirname,'..');
function playwright(){
 try{return require('playwright');}catch(error){
  const bundled=path.join(process.env.USERPROFILE||'','.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
  if(fs.existsSync(bundled))return createRequire(bundled)('playwright');
  throw new Error('Playwright missing.',{cause:error});
 }
}
const out=path.join(root,'artifacts/acceptance/rush-v2',new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(out,{recursive:true});
const report={status:'FAIL',started:new Date().toISOString(),steps:[],errors:[],console:[],fixtures:[],
 scope:'Formal scene Rush v2 only. Each case starts from explicitly placed actors on the actual B2 floor; unrelated Boss AI is isolated and the actual pressure.start("scare") starts one cast. D movement, F Parry, M pause and R restart use actual input. No HP, damage, speed, skill timing, learning memory or terrain is overridden. The wall case uses the existing west boundary. Initial placement does not count as route verification or free-combat balance approval.'};
const sources=new Map();
function snapshot(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())snapshot(file);else if(/\.(js|json)$/.test(file))sources.set(file,fs.readFileSync(file));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([file,bytes])=>[path.relative(root,file),crypto.createHash('sha256').update(bytes).digest('hex')]));
report.scriptHash=crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser,context,page,server,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__rushRead());
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2){const frame=(await read()).frame;await wait(target=>window.__rushRead().frame>=target,frame+n);}
async function tap(key){await page.keyboard.down(key);await frames(2);await page.keyboard.up(key);await frames(1);}
async function step(name,action){
 current=name;console.log('RUN '+name);const started=Date.now();await action();assert.deepEqual(report.errors,[],'Browser errors / failed resources');
 const screenshot=`${String(report.steps.length+1).padStart(2,'0')}-${name}.png`;await page.screenshot({path:path.join(out,screenshot)});
 report.steps.push({name,status:'PASS',ms:Date.now()-started,screenshot,state:await read()});write();console.log('PASS '+name);
}
const sceneHandle=`window.__rushAcceptanceGame = new Phaser.Game(config);`;
const mainFile=path.join(root,'src','main.js'),mainMarker='new Phaser.Game(config);',mainSource=sources.get(mainFile).toString('utf8');
assert.equal(mainSource.split(mainMarker).length,2,'Test hook marker changed');
const hookedMain=Buffer.from(mainSource.replace(mainMarker,sceneHandle));
(async()=>{
 try{
  server=http.createServer((req,res)=>{
   let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
   if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');
   const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(error,data)=>{if(error){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);};
   if(file===mainFile)send(null,hookedMain);else if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));report.testUrl=`http://127.0.0.1:${server.address().port}`;
  const {chromium}=playwright();browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});page=await context.newPage();page.setDefaultTimeout(20000);
  page.on('pageerror',error=>report.errors.push(error.stack||String(error)));
  page.on('console',message=>{report.console.push({type:message.type(),text:message.text()});if(message.type()==='error')report.errors.push(message.text());});
  page.on('requestfailed',request=>report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('response',response=>{if(response.status()>=400)report.errors.push(`${response.status()} ${response.url()}`);});
  const phaserCache=path.join(process.env.LOCALAPPDATA||'','Temp','morningstar-phaser-3.80.1.js');
  if(fs.existsSync(phaserCache)){const bytes=fs.readFileSync(phaserCache);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned engine cache version');report.engine={version:'3.80.1',source:phaserCache,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));}
  // The temporary server exposes the game handle in its main.js response only.
  // Original source files and their captured hashes remain unchanged.
  async function fresh({playerX=6500,bossX=5800}={}){
   for(const key of ['a','d','w','s','Space','e','f','q','m','r'])await page.keyboard.up(key);
   await page.goto(`${report.testUrl}/?scene=rework&area=underWest&combatLog=1`,{waitUntil:'domcontentloaded',timeout:60000});await wait(()=>window.__rushAcceptanceGame?.scene.getScene('FullPortScene')?.ready,null,60000);
   const fixture=await page.evaluate(async({playerX,bossX})=>{
    window.__rushScene=()=>window.__rushAcceptanceGame.scene.getScene('FullPortScene');
    const s=window.__rushScene(),e=s.encounter,{FLOORS}=await import('./src/Systems/full-port/regions/shared.js'),{RUSH_TUNING}=await import('./src/Systems/full-port/FullPortRush.js');
    e.pressure.cancel('inspection');s.place(s.player,playerX,FLOORS.B2);s.place(s.boss,bossX,FLOORS.B2);e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
    window.__rushEvents=[];window.__rushSamples=[];window.__rushTuning=RUSH_TUNING;
    window.__rushRead=()=>{
     const s=window.__rushScene(),e=s?.encounter,p=s?.player?.body,b=s?.boss?.body,a=e?.pressure?.action;
     return {ready:!!s?.ready,frame:window.__rushAcceptanceGame.loop.frame,worldMs:s?.clocks?.worldNow,worldDelta:s?.clocks?.worldDelta,uiMs:s?.clocks?.uiNow,
      inspection:s?.inspection,overview:s?.overviewOpen,hp:e?.hp,parries:e?.parries,stunUntil:e?.stunUntil,
      player:p?{x:p.center.x,y:p.center.y,feet:p.bottom,left:p.left,right:p.right,top:p.top,vx:p.velocity.x,vy:p.velocity.y,grounded:!!(p.blocked.down||p.touching.down)}:null,
      boss:b?{x:b.center.x,y:b.center.y,feet:b.bottom,left:b.left,right:b.right,top:b.top,width:b.width,height:b.height,spriteX:s.boss.x,spriteY:s.boss.y}:null,
      action:a?.kind==='scare'?{castId:a.castId,segment:a.segment,count:a.count,stage:a.stage,warningAt:a.warningAt,warningMs:a.warningMs,x:a.x,y:a.y,targetX:a.targetX,targetY:a.targetY,dx:a.dx,dy:a.dy,horizon:a.horizon,rushAt:a.rushAt,stageAt:a.stageAt,travel:a.travel,grounded:a.grounded}:null,
      trailCount:e?.pressure?.rush?.trails?.size||0,logs:e?.audit?.slice(-50)};
    };
    for(const type of ['rush-warning','rush-dash','rush-stop','rush-hit','rush-end'])s.events.on(type,data=>window.__rushEvents.push({type,...JSON.parse(JSON.stringify(data))}));
    s.events.on('postupdate',()=>{if(window.__rushSamples.length<2000)window.__rushSamples.push(window.__rushRead());});
    return {type:'isolated-initial-actors',player:{x:playerX,feet:FLOORS.B2},boss:{x:bossX,feet:FLOORS.B2},routeVerification:false,tuning:RUSH_TUNING};
   },{playerX,bossX});
   report.fixtures.push(fixture);await page.locator('[data-combat]').click();await page.evaluate(()=>window.__rushScene().panel.style.display='none');
   await wait(()=>{const s=window.__rushScene(),r=window.__rushRead();return !r.inspection&&r.player.grounded&&s.bossTraversal.hasGroundSupport()&&!s.bossTraversal.blocked(r.boss.x,r.boss.y)&&s.encounter.canBossAttack();});await frames(3);return fixture;
  }
  async function cast(target){return page.evaluate(target=>{const s=window.__rushScene(),e=s.encounter,profile=e.pressure.rush.profile();if(target){const fixture={isolatedNextAttack:'Infinity',normalNextAttack:e.clock};if(e.nextAttack!==Infinity)throw Error('Expected isolated AI fixture');e.nextAttack=e.clock;const response=s.bossCore.requestSkill({skill:'rush',target,requestId:'rush-live-layout-target'});if(!response.accepted)throw Error('Public Rush request refused: '+JSON.stringify(response));return {profile,at:window.__rushRead(),cooldown:e.pressure.nextScare,response,fixture,playerProfile:s.bossCore.playerProfile()};}if(!e.pressure.start('scare'))throw Error('Actual Rush refused');return {profile,at:window.__rushRead(),cooldown:e.pressure.nextScare};},target);}
  async function details(){return page.evaluate(()=>({state:window.__rushRead(),events:window.__rushEvents,samples:window.__rushSamples,audit:window.__rushScene().encounter.audit}));}
  async function ended(){await wait(()=>window.__rushEvents.some(e=>e.type==='rush-end'),null,12000);return details();}
  const named=(r,type)=>r.events.filter(e=>e.type===type);

  await step('real-D-prediction-lock-and800ms-first-warning',async()=>{
   await fresh();await page.keyboard.down('d');await frames(5);let started;
   try{started=await cast();await frames(3);}finally{await page.keyboard.up('d');}
   const a=started.at.action,p=started.at.player,b=started.at.boss,t=report.fixtures.at(-1).tuning;
   assert(p.vx>0,'Actual D input establishes observed velocity');assert.equal(a.warningMs,800);
   const horizon=.8+Math.min(Math.hypot(p.x-b.x,p.feet-b.feet),t.range)/t.speed;
   assert(Math.abs(a.horizon-horizon)<.0001);assert(Math.abs(a.targetX-(p.x+p.vx*horizon))<.01);assert(a.targetX>p.x);
   await frames(3);const current=await read();assert.equal(current.action.stage,'warning');assert.equal(current.action.targetX,a.targetX);assert.equal(current.action.targetY,a.targetY);assert.equal(current.action.dx,a.dx);assert.equal(current.action.dy,a.dy);
   report.prediction={started,current};
  });
  await step('real-M-freezes-locked-warning-and-events',async()=>{
   await tap('m');const before=await read();assert(before.overview);const events=await page.evaluate(()=>window.__rushEvents.length);await frames(16);const after=await read();
   assert.equal(after.worldMs,before.worldMs);assert.deepEqual(after.action,before.action);assert.deepEqual(after.boss,before.boss);assert.equal(await page.evaluate(()=>window.__rushEvents.length),events);
   report.warningPause={before,after};await tap('m');assert.equal((await read()).overview,false);
  });
  await step('actual2600-speed1800-range-and-blue-visual-only-ghosts',async()=>{
   await wait(()=>window.__rushRead().action?.stage==='rush'&&window.__rushRead().trailCount>0);
   const ghosts=await page.evaluate(()=>[...window.__rushScene().encounter.pressure.rush.trails].map(q=>({hasPhysics:!!q.body,tint:q.tintTopLeft,alpha:q.alpha,active:q.active,texture:q.texture.key})));
   assert(ghosts.length);assert(ghosts.every(q=>!q.hasPhysics&&q.tint===0x66ccff&&q.alpha>0&&q.alpha<=.35));
   await page.screenshot({path:path.join(out,'dash-blue-ghosts.png')});await wait(()=>window.__rushEvents.some(e=>e.type==='rush-stop'&&e.segment===1));
   const r=await details(),samples=r.samples.filter(s=>s.action?.segment===1&&s.action.stage==='rush'&&s.action.travel>0),t=report.fixtures.at(-1).tuning;
   assert(samples.length>=3,'Observe actual intermediate dash frames');let measured=0;
   for(let i=1;i<samples.length;i++){const before=samples[i-1],after=samples[i],dt=after.worldMs-before.worldMs;if(dt<=0)continue;assert(Math.abs((after.action.travel-before.action.travel)/dt*1000-t.speed)<2,'Actual movement follows2600/s world time');assert(Math.abs(Math.hypot(after.boss.x-before.boss.x,after.boss.feet-before.boss.feet)/dt*1000-t.speed)<2,'Physical hitbox follows2600/s without postUpdate duplicate motion');assert(Math.abs(Math.hypot(after.boss.spriteX-before.boss.spriteX,after.boss.spriteY-before.boss.spriteY)/dt*1000-t.speed)<2,'Visible boss follows2600/s without postUpdate duplicate motion');measured++;}
   assert(measured>=2);const stop=named(r,'rush-stop').find(e=>e.segment===1),dash=named(r,'rush-dash').find(e=>e.segment===1);
   assert.equal(stop.reason,'range');assert(Math.abs(Math.hypot(stop.x-dash.x,stop.y-dash.y)-1800)<2);assert.equal(dash.speed,2600);
   report.dash={ghosts,samples,stop,dash};await ended();
  });
  await step('standing-three-segments125-hits-share250-cap',async()=>{
   await fresh();const started=await cast();assert.equal(started.profile.count,3,'Fresh standing player has the default3 segments');
   const final=await ended(),positive=named(final,'rush-hit').filter(e=>e.amount>0),damage=final.audit.filter(e=>e.kind==='player-hit'&&e.source==='Rush');
   assert.equal(named(final,'rush-warning').length,3);assert.equal(named(final,'rush-dash').length,3);assert.equal(named(final,'rush-stop').length,3);
   assert.equal(positive.length,2);assert(positive.every(e=>e.amount===125));assert.equal(positive.reduce((n,e)=>n+e.amount,0),250);
   assert.equal(damage.length,2);assert.equal(damage.reduce((n,e)=>n+e.amount,0),250);assert.equal(final.state.action,null);
   assert.equal(named(final,'rush-end').length,1);assert.equal(named(final,'rush-end')[0].reason,'complete');report.standing=final;
  });
  await step('five-events-cast-schema350-warning250-turn900-recovery',async()=>{
   const r=report.standing,events=r.events,id=events[0].castId,t=report.fixtures.at(-1).tuning;
   for(const type of ['rush-warning','rush-dash','rush-stop','rush-hit','rush-end'])assert(named(r,type).length,'Missing '+type);
   for(const e of events){assert.equal(e.castId,id);assert.equal(e.count,3);assert(e.segment>=1&&e.segment<=3);assert(Number.isFinite(e.worldMs));}
   const keys={
    'rush-warning':['type','castId','segment','count','worldMs','x','y','targetX','targetY','dx','dy','warningMs'],
    'rush-dash':['type','castId','segment','count','worldMs','x','y','dx','dy','speed'],
    'rush-stop':['type','castId','segment','count','worldMs','reason','x','y'],
    'rush-hit':['type','castId','segment','count','worldMs','x','y','amount'],
    'rush-end':['type','castId','segment','count','worldMs','reason']};
   for(const e of events)assert.deepEqual(Object.keys(e).sort(),keys[e.type].slice().sort());
   for(let segment=1;segment<=3;segment++){
    const warning=named(r,'rush-warning').find(e=>e.segment===segment),dash=named(r,'rush-dash').find(e=>e.segment===segment),stop=named(r,'rush-stop').find(e=>e.segment===segment),hits=named(r,'rush-hit').filter(e=>e.segment===segment);
    assert.equal(warning.warningMs,segment===1?800:350);assert(dash.worldMs-warning.worldMs>=warning.warningMs-1);assert(dash.worldMs-warning.worldMs<=warning.warningMs+t.maxFrameMs+1);
    assert(events.indexOf(warning)<events.indexOf(dash)&&events.indexOf(dash)<events.indexOf(stop));assert(hits.length<=1,'Blue ghosts cannot add contact events');
    for(const hit of hits)assert(hit.worldMs>=dash.worldMs&&hit.worldMs<=stop.worldMs,'Damage occurs only during the actual dash');
    if(segment<3){const next=named(r,'rush-warning').find(e=>e.segment===segment+1);assert(next.worldMs-stop.worldMs>=250-1);assert(next.worldMs-stop.worldMs<=250+t.maxFrameMs+1);}
   }
   const last=named(r,'rush-stop').at(-1),end=named(r,'rush-end')[0];assert(end.worldMs-last.worldMs>=900-1);assert(end.worldMs-last.worldMs<=900+t.maxFrameMs+1);
   report.schema={castId:id,events};
  });
  await step('real-F-Parry-interrupts-whole-suite-and-stuns',async()=>{
   await fresh();const start=await cast(),initial=(await read()).hp;
   await wait(()=>{const r=window.__rushRead();return r.action?.stage==='rush'&&r.action.segment===1&&r.player.left-r.boss.right<300&&r.player.left-r.boss.right>0;});
   const timing=await read();await page.keyboard.down('f');try{await wait(()=>window.__rushRead().parries>0,null,4000);}finally{await page.keyboard.up('f');}
   const parried=await details();assert.equal(parried.state.hp,initial);assert.equal(parried.state.action,null);assert(parried.state.stunUntil>parried.state.worldMs+1500);
   assert.equal(named(parried,'rush-end').length,1);assert.equal(named(parried,'rush-end')[0].reason,'parry');assert.equal(named(parried,'rush-stop').at(-1).reason,'parry');assert.equal(named(parried,'rush-dash').length,1);
   await frames(30);const later=await details();assert.equal(named(later,'rush-dash').length,1);assert(!named(later,'rush-hit').some(e=>e.amount>0));const playerProfile=await page.evaluate(()=>window.__rushScene().bossCore.playerProfile());assert(playerProfile.parry.successes>=1,'Actual F success reaches read-only player profile');report.parry={start,timing,parried,later,playerProfile};
  });
  await step('existing-west-wall-stops-only-current-segment',async()=>{
   await fresh({playerX:350,bossX:1100});const wall=await page.evaluate(()=>{const s=window.__rushScene();const r=s.arena.solidRects.find(([x,y,w,h])=>x<160&&x+w>=160&&y<window.__rushRead().boss.top&&y+h>window.__rushRead().boss.feet);if(!r)throw Error('Actual west wall not found');return [...r];});
   const start=await cast();await wait(()=>window.__rushEvents.some(e=>e.type==='rush-stop'&&e.segment===1&&e.reason==='wall'));
   const atWall=await details(),stop=named(atWall,'rush-stop').find(e=>e.segment===1);assert(atWall.state.boss.left>=wall[0]+wall[2]-1);assert(atWall.state.boss.left<=wall[0]+wall[2]+2);assert.equal(named(atWall,'rush-end').length,0);
   await page.screenshot({path:path.join(out,'existing-west-wall-stop.png')});await wait(()=>window.__rushEvents.some(e=>e.type==='rush-warning'&&e.segment===2));const continuation=await details(),next=named(continuation,'rush-warning').find(e=>e.segment===2);
   assert.equal(next.castId,start.at.action.castId);assert(next.worldMs-stop.worldMs>=250-1);assert.equal(next.warningMs,350);assert.equal(named(continuation,'rush-end').length,0);report.wall={wall,start,atWall,continuation};await ended();
  });
  await step('real-M-freezes-dash-position-and-ghost-tweens',async()=>{
   await fresh();await cast();await wait(()=>window.__rushRead().action?.stage==='rush'&&window.__rushRead().action.travel>0);await tap('m');const before=await read();
   const ghosts=await page.evaluate(()=>[...window.__rushScene().encounter.pressure.rush.trails].map(q=>({x:q.x,y:q.y,alpha:q.alpha,active:q.active})));await frames(16);const after=await read(),afterGhosts=await page.evaluate(()=>[...window.__rushScene().encounter.pressure.rush.trails].map(q=>({x:q.x,y:q.y,alpha:q.alpha,active:q.active})));
   assert(before.overview);assert.equal(after.worldMs,before.worldMs);assert.deepEqual(after.boss,before.boss);assert.deepEqual(after.action,before.action);assert.deepEqual(afterGhosts,ghosts);report.dashPause={before,after,ghosts};await tap('m');await ended();
  });
  await step('real-R-cleans-cast-ghosts-and-emits-one-cancel-end',async()=>{
   await fresh();const start=await cast();await wait(()=>window.__rushRead().action?.stage==='rush'&&window.__rushRead().trailCount>0);
   await page.evaluate(()=>{window.__oldRush=window.__rushScene().encounter.pressure.rush;window.__oldRushGhosts=[...window.__oldRush.trails];});
   await tap('r');await wait(()=>window.__rushScene().ready&&window.__rushRead().inspection&&window.__rushScene().encounter.pressure.rush!==window.__oldRush);
   const cleanup=await page.evaluate(()=>({oldAction:window.__oldRush.action,oldTrails:window.__oldRush.trails.size,ghosts:window.__oldRushGhosts.map(q=>({active:q.active,scene:!!q.scene})),events:window.__rushEvents}));
   assert.equal(cleanup.oldAction,null);assert.equal(cleanup.oldTrails,0);assert(cleanup.ghosts.every(q=>!q.active&&!q.scene));const end=cleanup.events.filter(e=>e.type==='rush-end'&&e.castId===start.at.action.castId);assert.equal(end.length,1);assert.equal(end[0].reason,'cancel');
   const state=await read();assert.equal(state.action,null);assert.equal(state.hp,2000);assert.equal(state.trailCount,0);report.retry={cleanup,state};
  });
  await step('layout-target-uses-real-D-velocity-first-then-reacquires-player',async()=>{
   await fresh();await wait(()=>{const s=window.__rushScene();return s.encounter.clock>=s.encounter.pressure.nextScare;});await page.keyboard.down('d');let base,target,started;
   try{await frames(5);base=await read();target={x:base.player.x+300,y:base.player.feet};started=await cast(target);}finally{await page.keyboard.up('d');}
   const p=started.at.player,b=started.at.boss,a=started.at.action,t=report.fixtures.at(-1).tuning;
   assert.equal(started.response.accepted,true);assert.equal(started.response.castId,a.castId);assert.equal(started.response.requestId,'rush-live-layout-target');
   for(const key of ['escape','blink','facilities','parry'])assert(started.playerProfile[key],'Public profile includes '+key);
   assert(p.vx>0,'Only real D input supplies the observed velocity');assert(a.targetX>target.x);
   const horizon=.8+Math.min(Math.hypot(target.x-b.x,target.y-b.feet),t.range)/t.speed;
   assert(Math.abs(a.targetX-(target.x+p.vx*horizon))<.01);assert(Math.abs(a.targetY-(target.y+p.vy*horizon))<.01);
   assert(Math.abs(p.x-base.player.x-p.vx*(started.at.worldMs-base.worldMs)/1000)<2,'Target request preserves ordinary input-driven movement');
   await wait(()=>window.__rushRead().action?.segment===2&&window.__rushRead().action.stage==='warning');
   const next=await read();assert.equal(next.player.vx,0);assert(Math.abs(next.action.targetX-next.player.x)<1,'Next segment aims at actual player, not the prior layout point');assert.equal(next.action.targetY,next.player.feet);
   report.layoutTarget={base,target,started,next};await ended();report.layoutTarget.finalPlayerProfile=await page.evaluate(()=>window.__rushScene().bossCore.playerProfile());
  });
  report.status='PASS';console.log('PASS Rush v2 acceptance: '+report.steps.length+' steps');
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;if(page){try{report.bootState=await page.evaluate(()=>{const g=window.__rushAcceptanceGame,s=g?.scene.getScene('FullPortScene');return {handle:!!g,ready:s?.ready,inspection:s?.inspection,sceneKeys:g?.scene.scenes.map(q=>q.scene.key)};});report.failureState=await read();report.failureEvents=await page.evaluate(()=>window.__rushEvents);}catch(e){report.stateReadError=String(e);}try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}}}
 finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
