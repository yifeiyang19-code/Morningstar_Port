// Formal-scene console effects. Commands use the public Rules API because this
// branch has no finished console UI. Real keyboard actions validate E/Esc,
// movement, one-way platforms, portal entry, M pause and R cleanup.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/acceptance/console-effects',new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(out,{recursive:true});
const report={status:'FAIL',started:new Date().toISOString(),scope:'Formal FullPortScene, real E/Esc/A/D/Space/M/R. Eight world functions are invoked through the registered public consoleRules.fire API; no finished numeric-key/mouse/panel UI is claimed. Actor placements, AI planner isolation, native engine button commands and initial berserk phase are explicitly recorded fixtures, never route verification. No HP, effect deadline, world timestamp, damage, geometry, device cooldown or single-cast state is overwritten. Device timings advance naturally. Screenshots/video/trace are local artifacts; script PASS is not user approval.',steps:[],errors:[],console:[],fixtures:[],fps:[]};
const sources=new Map();
function snapshot(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())snapshot(file);else if(/\.(js|json)$/.test(file))sources.set(file,fs.readFileSync(file));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([file,bytes])=>[path.relative(root,file),crypto.createHash('sha256').update(bytes).digest('hex')]));
report.scriptHash=crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
const lock=process.env.MORNINGSTAR_BROWSER_LOCK||'C:\\Morningstar_Port\\tmp\\handoff\\mail\\browser.lock';
const reuse=process.argv.find(value=>value.startsWith('--reuse-browser-lock='))?.split('=')[1],hold=process.argv.includes('--hold-browser-lock');
let ownsLock=false,borrowed=false,lockText,lockToken,browser,context,page,server,video,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__consoleEffectsRead());
const wait=(fn,arg,timeout=18000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2){const frame=(await read()).frame;await wait(target=>window.__consoleEffectsRead().frame>=target,frame+n);}
async function tap(key){await page.keyboard.down(key);await frames(2);await page.keyboard.up(key);await frames(1);}
async function worldElapsed(ms){const before=await read();await wait(target=>window.__consoleEffectsRead().worldMs>=target,before.worldMs+ms,Math.max(18000,ms*6+5000));return {before,after:await read()};}
async function fpsSample(label,ms=650){const before=await read();await wait(target=>window.__consoleEffectsRead().uiMs>=target,before.uiMs+ms);const after=await read();const result={label,frames:after.frame-before.frame,uiMs:after.uiMs-before.uiMs,worldMs:after.worldMs-before.worldMs,fps:(after.frame-before.frame)*1000/(after.uiMs-before.uiMs)};report.fps.push(result);return result;}
async function settle(){await wait(()=>{const r=window.__consoleEffectsRead();return r.ready&&!r.console.isOpen&&r.worldScale===1;});}
async function command(key,params={}){return page.evaluate(({key,params})=>{const s=window.__consoleEffectsScene(),ok=s.consoleRules.fire(key,params);return {ok,state:window.__consoleEffectsRead(),event:window.__consoleEffectsEvents.filter(row=>row.type==='console-key-fire'&&String(row.key)===String(key)).at(-1)};},{key,params});}
async function step(name,run){current=name;console.log('RUN '+name);const started=Date.now();await run();assert.deepEqual(report.errors,[],'Browser/runtime/resource errors');const screenshot=`${String(report.steps.length+1).padStart(2,'0')}-${name}.png`;await page.screenshot({path:path.join(out,screenshot)});report.steps.push({name,status:'PASS',ms:Date.now()-started,screenshot,state:await read()});write();console.log('PASS '+name);}
function coreEvent(row,name){assert(row,'Missing '+name);assert.equal(row.source,'core');assert.equal(row.previewData,false);assert.equal(row.consoleId,'underEast-console');assert(Number.isFinite(row.worldMs)&&Number.isFinite(row.uiMs));}
function playwright(){try{return require('playwright');}catch{const pkg=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');return createRequire(pkg)('playwright');}}
async function acquireLock(){
 const existing=()=>{const text=fs.readFileSync(lock,'utf8'),started=/^started=(.+)$/m.exec(text)?.[1],nonce=/^nonce=(.+)$/m.exec(text)?.[1];assert(text.startsWith('boss-core\n'),'Borrowed browser lock must belong to boss-core');assert(nonce,'Borrowed lock requires nonce');assert(Number.isFinite(Date.parse(started))&&Date.now()-Date.parse(started)<12*60000,'Borrowed window exceeds 12 minutes');if(reuse)assert.equal(nonce,reuse,'Explicit reuse nonce mismatch');lockText=text;lockToken=nonce;borrowed=true;report.browserLock={file:lock,owner:'boss-core',token:nonce,borrowed:true,lockText:text};};
 if(process.env.BROWSER_LOCK_HELD==='1'||reuse){existing();return;}
 lockToken=crypto.randomUUID();
 const attempt=()=>{try{lockText=`boss-core\nstarted=${new Date().toISOString()}\npurpose=console effects live acceptance\nnonce=${lockToken}\n`;fs.writeFileSync(lock,lockText,{flag:'wx'});ownsLock=true;report.browserLock={file:lock,owner:'boss-core',token:lockToken,lockText};return true;}catch(error){if(error.code!=='EEXIST')throw error;return false;}};
 if(attempt())return;console.log('Browser occupied; honoring one-minute shared backoff: '+fs.readFileSync(lock,'utf8').trim());await new Promise(resolve=>setTimeout(resolve,60000));
 if(!attempt())throw Error('Shared browser still owned by another session; no browser started. Root can rerun in its held serial window.');
}
function releaseLock(){if(!ownsLock)return;if(fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===lockText)fs.unlinkSync(lock);ownsLock=false;}
const mainFile=path.join(root,'src/main.js'),marker='new Phaser.Game(config);',mainSource=sources.get(mainFile).toString('utf8');assert.equal(mainSource.split(marker).length,2,'Game handle marker changed');
const hookedMain=Buffer.from(mainSource.replace(marker,'window.__consoleEffectsGame = new Phaser.Game(config);'));
(async()=>{
 try{
  await acquireLock();
  server=http.createServer((req,res)=>{
   let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
   if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');
   const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
   const send=(error,bytes)=>{if(error){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);};
   if(file===mainFile)send(null,hookedMain);else if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));report.testUrl=`http://127.0.0.1:${server.address().port}`;
  const {chromium}=playwright();browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:1920,height:1080}}});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});page=await context.newPage();video=page.video();
  page.on('pageerror',error=>report.errors.push(error.stack||String(error)));page.on('console',message=>{report.console.push({type:message.type(),text:message.text()});if(message.type()==='error')report.errors.push(message.text());});
  page.on('requestfailed',request=>report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));page.on('response',response=>{if(response.status()>=400)report.errors.push(`${response.status()} ${response.url()}`);});
  const engine=path.join(process.env.LOCALAPPDATA,'Temp','morningstar-phaser-3.80.1.js'),bytes=fs.readFileSync(engine);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned Phaser3.80.1 cache');report.engine={version:'3.80.1',source:engine,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
  await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));
  async function fresh({berserk=false}={}){
   for(const key of ['a','d','e','m','r','f','Space','Escape'])await page.keyboard.up(key);
   await page.goto(`${report.testUrl}/?scene=rework&area=underEast&combatLog=1`,{waitUntil:'domcontentloaded',timeout:60000});await wait(()=>window.__consoleEffectsGame?.scene.getScene('FullPortScene')?.ready,null,60000);
   const fixture=await page.evaluate(berserk=>{
    window.__consoleEffectsScene=()=>window.__consoleEffectsGame.scene.getScene('FullPortScene');
    const s=window.__consoleEffectsScene(),e=s.encounter,n=s.layout.underEastControlRoom.console;
    e.pressure.cancel('inspection');s.place(s.player,n.x,n.y);s.place(s.boss,n.x-620,n.y);
    // Isolate unrequested planning and pursuit only. Native clocks, cooldowns,
    // cast updates, bullets, collisions and the public Boss API remain intact.
    e.pressure.selectAttack=()=>false;s.facilities.updateBoss=()=>false;s.bossTraversal.prepareAttack=()=>true;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
    window.__consoleEffectsEvents=[];window.__consoleEffectsLog=[];window.__consoleEffectsShots=[];window.__consoleEffectsSamples=[];
    const eventNames=['console-open','console-close','console-power','console-key-begin','console-key-fire','console-key-reject','console-orbital-lock','console-orbital-strike','console-orbital-hit','console-orbital-end','console-platform-create','console-platform-end','console-heat-start','console-heat-end','console-portal-open','console-portal-pass','console-portal-close','decoy-start','decoy-revealed','decoy-end'];
    for(const type of eventNames)s.events.on(type,data=>window.__consoleEffectsEvents.push({type,...JSON.parse(JSON.stringify(data))}));
    const log=e.log.bind(e);e.log=(kind,data={})=>{if(['turret-auto-start','player-turret-shot','player-hit','boss-interrupted','environment-energy-hit','missile-fired','boss-core-skill-request'].includes(kind))window.__consoleEffectsLog.push({kind,at:e.clock,...JSON.parse(JSON.stringify(data))});return log(kind,data);};
    const shoot=s.facilities.playerTurret.shoot.bind(s.facilities.playerTurret);s.facilities.playerTurret.shoot=(t,ray,firepower=1)=>{window.__consoleEffectsShots.push({id:t.id,worldMs:e.clock,firepower});return shoot(t,ray,firepower);};
    window.__consoleEffectsRead=()=>{
     const s=window.__consoleEffectsScene(),b=s?.player?.body,boss=s?.boss?.body,c=s?.clocks,e=s?.encounter;
     if(!s?.ready||!b||!boss||!c||!e||!s.consoleRules||!s.consoleEffects)return {ready:false,frame:window.__consoleEffectsGame.loop.frame,inspection:s?.inspection};
     const f=s.facilities;
     return {ready:true,frame:window.__consoleEffectsGame.loop.frame,worldMs:c.worldNow,uiMs:c.uiNow,worldScale:c.worldScale,worldPaused:c.worldPaused,inspection:s.inspection,overview:s.overviewOpen,hp:e.hp,result:e.result,phase:e.energy.phase,energy:e.energy.remaining,environmentHits:e.energy.environmentHits,hits:e.hits,stunUntil:e.stunUntil,nextAttack:e.nextAttack,
      player:{x:b.center.x,y:b.center.y,feet:b.bottom,vx:b.velocity.x,vy:b.velocity.y,grounded:!!(b.blocked.down||b.touching.down),thermalSlow:s.playerThermalSlow,bodyEnabled:b.enable},boss:{x:boss.center.x,y:boss.center.y,feet:boss.bottom},
      controlsLocked:!!s.controlsLocked,consoleControlsLocked:!!s.consoleControlsLocked,rampContact:s.ramps.contact,
      console:s.consoleRules.snapshot(),registered:[...s.consoleRules.effects.keys()],effects:s.consoleEffects.snapshot(),
      g:{active:f.gDone,remaining:f.gRemaining},shuttle:{active:f.shuttle.active,bodyEnabled:f.shuttle.body?.body?.enable,values:[...f.shuttle.values],inTerrain:s.arena.platformRects.includes(f.shuttle.values)},
      lifts:f.lifts.map(l=>({id:l.id,y:l.y,ys:[...l.ys],target:l.target,phase:l.phase,door:l.door,passenger:l.passenger,requiresG:l.requiresG})),
      turrets:f.turrets.map(t=>({id:t.id,x:t.x,roof:t.roof,owner:t.model.owner,state:t.model.state,remaining:Number.isFinite(t.model.remaining)?t.model.remaining:null,automatic:!!t.automatic,until:t.playerUntil,powerUntil:t.powerUntil})),
      engine:{temperature:f.heat.temperature,phase:f.heat.phase},tower:s.towerCharge.snapshot(),decoyScore:e.learning.memory.score('console:decoy-success'),events:window.__consoleEffectsEvents.slice(-90),logs:window.__consoleEffectsLog.slice(-120),shotCount:window.__consoleEffectsShots.length};
    };
    s.events.on('postupdate',()=>{const r=window.__consoleEffectsRead();if(r.ready&&window.__consoleEffectsSamples.length<5500)window.__consoleEffectsSamples.push({worldMs:r.worldMs,uiMs:r.uiMs,worldScale:r.worldScale,feet:r.player.feet,vy:r.player.vy,rampContact:r.rampContact,engine:r.engine.temperature,portHeat:r.effects.heat.temperature,hits:r.hits,thermalSlow:r.player.thermalSlow});});
    if(berserk){e.energy.enter('berserk','acceptance-phase-fixture');e.handleEnergyEvents(e.energy.drainEvents());}
    return {type:'isolated-initial-actors-and-native-phase',player:{x:n.x,feet:n.y},boss:{x:n.x-620,feet:n.y},phase:berserk?'berserk':'primary',routeVerification:false,commands:'public consoleRules.fire; no numeric/mouse UI fixture',aiIsolation:'selection/pursuit only; clocks/cooldowns untouched'};
   },berserk);report.fixtures.push(fixture);
   await page.locator('[data-combat]').click();await page.evaluate(()=>window.__consoleEffectsScene().panel.style.display='none');
   await wait(()=>{const s=window.__consoleEffectsScene(),r=window.__consoleEffectsRead();return !r.inspection&&r.player.grounded&&s.consoleRules.nearConsole()&&s.bossTraversal.hasGroundSupport();});await frames(2);
  }
  async function open(){await tap('e');assert((await read()).console.isOpen,'Actual E opens console');}
  async function close(key='Escape'){await tap(key);assert(!(await read()).console.isOpen,'Actual keyboard closes console');await settle();}
  async function terrain(){return page.evaluate(()=>{
   const s=window.__consoleEffectsScene(),tower=new Set(s.towerCharge.platforms.map(p=>p.values)),cranes=new Map(s.facilities.cranes.map(c=>[c.values,c]));
   const identities=window.__consoleTerrainIds??=new WeakMap();window.__consoleTerrainSerial??=0;
   // Existing tower surfaces move normally. Preserve every row identity/count
   // and static coordinate. Tower x and swinging crane geometry advance in
   // real physics; each crane row must still equal its actual rigid transform.
   const all=s.arena.allRects.map(row=>{
    if(!identities.has(row))identities.set(row,++window.__consoleTerrainSerial);
    const crane=cranes.get(row);if(crane){const [left,ly]=crane.motion.point(40,crane.standY),[right,ry]=crane.motion.point(40+crane.loadW,crane.standY),expected=[left,Math.min(ly,ry),right-left,Math.abs(ry-ly)+22];if(row.some((v,i)=>Math.abs(v-expected[i])>1e-6))throw Error('Crane navigation geometry differs from actual transform');}
    return {id:identities.get(row),rect:crane?{craneId:crane.id}:tower.has(row)?[row[1],row[2],row[3]]:[...row]};
   });
   return {all:JSON.stringify(all),solids:JSON.stringify(s.arena.solidRects),layoutStairs:JSON.stringify(s.layout.stairs)};
  });}

  await step('registered-eight-functions-and-real-E-Esc-D-Space',async()=>{
   await fresh();const initial=await read();assert.deepEqual(initial.registered.map(String).sort(),['1','2','3','4','5','6','orbital','platform'].sort());assert.equal(initial.console.functionStates['3'].cost,15);assert.equal(initial.console.power,100);
   await fpsSample('before-panel');await open();const before=await read();assert.equal(before.worldScale,.2);assert(before.controlsLocked&&before.consoleControlsLocked);
   await page.keyboard.down('d');await page.keyboard.down('Space');const during=await fpsSample('panel-open');await page.keyboard.up('d');await page.keyboard.up('Space');const after=await read();
   assert(Math.abs(after.player.x-before.player.x)<1);assert(Math.abs(after.player.feet-before.player.feet)<1);assert(Math.abs(during.worldMs/during.uiMs-.2)<.025);assert.equal(after.console.power,100);
   await close('e');await open();await close('Escape');assert(await page.evaluate(()=>window.__consoleEffectsScene().sys.isActive()));report.registration={initial,before,after};
  });
  await step('orbital-native-world-warning-interrupt-and-Space-platform',async()=>{
   await fresh();await wait(()=>{const s=window.__consoleEffectsScene(),e=s.encounter;return e.clock>=Math.max(e.nextAttack,e.pressure.arsenal.ready.missiles)&&e.canBossAttack();},null,18000);
   await open();const before=await read(),target={x:before.boss.x,y:before.boss.y};const cast=await command('orbital',{target});assert(cast.ok);assert.equal(cast.state.console.power,60);coreEvent(cast.state.events.find(row=>row.type==='console-orbital-lock'),'console-orbital-lock');
   await wait(start=>window.__consoleEffectsRead().worldMs>=start+1000,cast.event.worldMs,10000);
   report.orbitalRequestedSkill=await page.evaluate(()=>window.__consoleEffectsScene().bossCore.requestSkill({skill:'missiles',requestId:'console-orbital-live-interrupt'}));assert(report.orbitalRequestedSkill.accepted,'Native public Boss request begins an actual windup');
   await wait(()=>window.__consoleEffectsEvents.some(row=>row.type==='console-orbital-hit'),null,10000);const after=await read(),lockEvent=after.events.find(row=>row.type==='console-orbital-lock'),strike=after.events.find(row=>row.type==='console-orbital-strike'),hit=after.events.find(row=>row.type==='console-orbital-hit');
   coreEvent(strike,'console-orbital-strike');coreEvent(hit,'console-orbital-hit');assert(strike.hitBoss);assert(strike.worldMs-lockEvent.worldMs>=1500&&strike.worldMs-lockEvent.worldMs<1560);assert(Math.abs(hit.removedEnergy-.02)<1e-8);assert.equal(after.environmentHits,before.environmentHits+1);assert.equal(after.hp,before.hp);
   assert(after.logs.some(row=>row.kind==='boss-interrupted'&&row.source==='console-orbital'));assert(await page.evaluate(()=>!window.__consoleEffectsScene().encounter.pressure.arsenal.action));
   const original=await terrain(),p=after.player,from={x:p.x-150,y:p.feet-150},to={x:p.x+150,y:p.feet-150},platform=await command('platform',{from,to});assert(platform.ok);assert.equal(platform.state.console.power,50);assert.deepEqual(await terrain(),original,'Temporary platform is absent from Boss/attack terrain');
   const id=platform.event.params.platformId;await close();await tap('Space');await wait(y=>{const r=window.__consoleEffectsRead();return r.player.feet<y-15&&r.player.vy<0;},from.y);
   await wait(({id,y})=>{const r=window.__consoleEffectsRead();return r.rampContact===id&&r.player.grounded&&Math.abs(r.player.feet-y)<2;},{id,y:from.y});await page.screenshot({path:path.join(out,'platform-Space-land-live.png')});
   const landed=await read();await page.keyboard.down('d');await wait(x=>window.__consoleEffectsRead().player.x>x,to.x+50);await page.keyboard.up('d');await wait(feet=>{const r=window.__consoleEffectsRead();return r.player.grounded&&r.player.feet>feet+100;},from.y);
   assert.deepEqual(await terrain(),original);report.orbitalAndPlatform={before,lockEvent,strike,hit,after,platform:platform.event,landed,walkedOff:await read(),samples:await page.evaluate(()=>window.__consoleEffectsSamples)};
  });
  await step('turret-nearest-native-eight-world-seconds-and-weak-fire',async()=>{
   await fresh();await open();const before=await read(),eligible=before.turrets.filter(t=>!t.owner&&t.state!=='linking'&&!(t.remaining>0));eligible.sort((a,b)=>Math.hypot(a.x-before.boss.x,a.roof-before.boss.y)-Math.hypot(b.x-before.boss.x,b.roof-before.boss.y));
   const fired=await command(1);assert(fired.ok);assert.equal(fired.event.params.turretId,eligible[0].id);assert(Math.abs(fired.event.params.durationMs-8000)<=1e-7,'native turret duration is eight world seconds');assert.equal(fired.state.console.power,80);
   const id=fired.event.params.turretId,until=fired.state.turrets.find(t=>t.id===id).until;await close();await wait(id=>window.__consoleEffectsShots.some(row=>row.id===id),id);
   await wait(({id,until})=>{const r=window.__consoleEffectsRead(),t=r.turrets.find(t=>t.id===id);return r.worldMs>=until&&!t.automatic&&t.owner===null;},{id,until},18000);
   const shots=await page.evaluate(id=>window.__consoleEffectsShots.filter(row=>row.id===id),id);assert(shots.length>=75&&shots.length<=81,'Native ten-per-second automatic stream');assert(shots.every(row=>row.firepower===.5));assert(shots.at(-1).worldMs<until+1);
   const expired=await read();assert.equal(expired.turrets.find(t=>t.id===id).remaining,0,'Expired device clears its ammunition busy marker');
   await open();const available=await read(),reuse=await command(1);assert(reuse.ok);assert.equal(reuse.event.params.turretId,id);assert.equal(reuse.state.console.power,available.console.power-20);assert(Math.abs(reuse.event.params.durationMs-8000)<=1e-7,'reused turret duration is eight world seconds');await close();
   const reuseUntil=reuse.state.turrets.find(t=>t.id===id).until;await wait(({id,until})=>{const r=window.__consoleEffectsRead(),t=r.turrets.find(t=>t.id===id);return r.worldMs>=until&&!t.automatic&&t.owner===null;},{id,until:reuseUntil},18000);assert.equal((await read()).turrets.find(t=>t.id===id).remaining,0);
   report.turret={before,fired:fired.event,until,shots,expired,reuse:reuse.event,reuseUntil,after:await read()};
  });
  await step('normal-and-berserk-EMP-only-Boss-native-stun-leases',async()=>{
   report.emp=[];
   for(const berserk of [false,true]){
    await fresh({berserk});await open();assert((await command(1)).ok);const before=await read(),turret=before.turrets.find(t=>t.automatic),pulse=await command(2);assert(pulse.ok);assert.equal(pulse.event.params.stunMs,berserk?1500:3000);assert.equal(pulse.state.console.power,10);
    assert.equal(pulse.state.hp,before.hp);assert.equal(pulse.state.tower.progress,before.tower.progress);assert.equal(pulse.state.turrets.find(t=>t.id===turret.id).until,turret.until);assert(pulse.state.turrets.find(t=>t.id===turret.id).automatic);
    const interrupt=pulse.state.logs.filter(row=>row.kind==='boss-interrupted'&&row.source==='console-emp').at(-1),env=pulse.state.logs.filter(row=>row.kind==='environment-energy-hit'&&row.source==='console-emp');assert(interrupt);assert.equal(interrupt.stunMs,berserk?1500:3000);assert.equal(env.length,1);assert.equal(env[0].playerAttack,true);assert.equal(pulse.state.environmentHits-before.environmentHits,berserk?0:1);
    const repeat=await command(2);assert(!repeat.ok);assert.equal(repeat.state.stunUntil,pulse.state.stunUntil);assert.equal(repeat.state.console.power,10);if(berserk){assert.equal(pulse.state.console.functionStates['3'].reason,'rage');assert.equal(pulse.state.console.functionStates['5'].reason,'rage');}
    await close();await wait(until=>window.__consoleEffectsRead().worldMs>=until,pulse.state.stunUntil,10000);const after=await read();assert.equal(after.console.functionStates['2'].remainingMs,0);assert(after.turrets.find(t=>t.id===turret.id).automatic);report.emp.push({berserk,before,pulse:pulse.event,interrupt,env,after});
   }
  });
  await step('three-route-native-G-lifts-and-shuttle-without-reset',async()=>{
   await fresh();await open();const before=await read(),fired=await command(3);assert(fired.ok);assert.equal(fired.state.console.power,85);assert.deepEqual(fired.event.params,{routes:['g','lifts','shuttle'],durationMs:90000});assert(fired.state.g.active);assert(fired.state.g.remaining>89.9&&fired.state.g.remaining<=90);assert(fired.state.shuttle.active&&fired.state.shuttle.bodyEnabled&&fired.state.shuttle.inTerrain);
   for(const l of fired.state.lifts){const original=before.lifts.find(row=>row.id===l.id),expected=l.ys.reduce((best,y,i)=>Math.abs(y-before.player.feet)<Math.abs(l.ys[best]-before.player.feet)?i:best,0);assert.deepEqual(l.ys,original.ys);assert.equal(l.target,expected);assert(['calling','call-closing','open'].includes(l.phase));}
   const repeated=await command(3);assert(!repeated.ok);assert.equal(repeated.state.console.power,85);assert(repeated.state.g.remaining<=fired.state.g.remaining);const denied=await command(3,{routes:['stabilize']});assert(!denied.ok);assert.equal(denied.state.console.power,85);
   await close();const elapsed=await worldElapsed(700);assert(elapsed.after.g.remaining<elapsed.before.g.remaining-.6);assert.notEqual(elapsed.after.shuttle.values[0],elapsed.before.shuttle.values[0]);await wait(()=>window.__consoleEffectsRead().lifts.every(l=>l.phase==='open'),null,16000);report.power={before,fire:fired.event,activated:fired.state,repeated,elapsed,settled:await read()};
  });
  await step('port-and-engine-heat-natural-threshold-single-exposure',async()=>{
   await fresh();await open();const fired=await command(4);assert(fired.ok);assert.equal(fired.event.params.peak,.7);assert.equal(fired.event.params.durationMs,24000);assert.equal(fired.state.console.power,50);
   const fixture=await page.evaluate(()=>{const s=window.__consoleEffectsScene();return {start:s.facilities.heat.press('start'),safety:s.facilities.heat.press('safety'),worldMs:s.clocks.worldNow};});assert(fixture.start&&fixture.safety);report.fixtures.push({type:'native-engine-button-commands',...fixture,overrides:false});
   const slow=await fpsSample('heat-panel-world-timing',600);assert(Math.abs(slow.worldMs/slow.uiMs-.2)<.025);await close();
   const placements=await page.evaluate(async()=>{const s=window.__consoleEffectsScene(),{bodyInCabin}=await import('./src/Systems/full-port/FullPortLayout.js');s.place(s.player,17190,6432);s.place(s.boss,18300,6432);return {type:'initial-heat-overlap-evaluation-positions',player:{x:17190,feet:6432,inside:bodyInCabin(s.player.body)},boss:{x:18300,feet:6432,inside:bodyInCabin(s.boss.body)},routeVerification:false};});report.fixtures.push(placements);assert(placements.player.inside&&placements.boss.inside);
   const start=fired.event.worldMs;await wait(at=>window.__consoleEffectsRead().worldMs>=at,start+13000,21000);const after=await read(),heatHits=after.logs.filter(row=>row.kind==='environment-energy-hit'&&['全港高温','主机舱高温'].includes(row.source));assert.equal(heatHits.length,1,'Overlapping engine and global heat share one three-second exposure cadence');assert.equal(after.environmentHits,1);assert(after.engine.temperature>.65&&after.effects.heat.temperature>.65);assert(after.hp<fired.state.hp);assert(after.player.thermalSlow<.4);
   const samples=await page.evaluate(()=>window.__consoleEffectsSamples);assert(samples.some(row=>row.engine>.65&&row.portHeat>.65));report.heat={fire:fired.event,placements,slow,after,heatHits,samples};
  });
  await step('portal-real-A-entry-one-world-second-reentry-and-Boss-exclusion',async()=>{
   await fresh();await open();const fired=await command(5);assert(fired.ok);assert.equal(fired.state.console.power,70);assert.equal(fired.event.params.durationMs,30000);await close();
   const endpoints=fired.event.params.endpoints,placement=await page.evaluate(endpoints=>{const s=window.__consoleEffectsScene(),east=endpoints.east,west=endpoints.west;s.place(s.player,east.x+120,east.y);s.place(s.boss,west.x,west.y);return {type:'initial-portal-entry-fixture',player:{x:east.x+120,feet:east.y},boss:{x:west.x,feet:west.y},routeVerification:false};},endpoints);report.fixtures.push(placement);await wait(()=>window.__consoleEffectsRead().player.grounded);
   const before=await read();await page.keyboard.down('a');await wait(()=>window.__consoleEffectsEvents.some(row=>row.type==='console-portal-pass'));await page.keyboard.up('a');const passed=await read(),event=passed.events.find(row=>row.type==='console-portal-pass');coreEvent(event,'console-portal-pass');assert.equal(event.from,'east');assert.equal(event.to,'west');assert(Math.abs(passed.player.x-endpoints.west.x)<30);assert(Math.abs(passed.boss.x-before.boss.x)<1);
   await wait(at=>window.__consoleEffectsRead().worldMs>=at,event.worldMs+850);const protectedState=await read();assert.equal(protectedState.events.filter(row=>row.type==='console-portal-pass').length,1);assert(protectedState.effects.gate.reentryRemainingMs>0);assert(Math.abs(protectedState.boss.x-before.boss.x)<1);report.portal={fire:fired.event,placement,before,passed,event,protectedState,placeholder:fired.event.params.placeholder};
  });
  await step('decoy-native-target-and-orbital-player-hit-no-false-learning',async()=>{
   await fresh();await open();const before=await read(),target={x:before.player.x-1800,y:before.player.feet},decoy=await command(6,{target});assert(decoy.ok);assert.equal(decoy.state.console.power,70);assert.equal(decoy.event.params.durationMs,6000);assert.equal(decoy.state.player.x,before.player.x);assert.equal(decoy.state.decoyScore,0);
   const perceived=await page.evaluate(()=>{const s=window.__consoleEffectsScene();return {perceived:s.consoleDecoy.perceivedBody(),actual:{x:s.player.body.center.x,y:s.player.body.bottom}};});assert.equal(perceived.perceived.center.x,target.x);assert.equal(perceived.actual.x,before.player.x);
   const orbital=await command('orbital',{target:{x:before.boss.x,y:before.boss.y}});assert(orbital.ok);await close();await wait(()=>window.__consoleEffectsEvents.some(row=>row.type==='decoy-revealed'&&row.reason==='player-hit'));
   const after=await read(),revealed=after.events.find(row=>row.type==='decoy-revealed');coreEvent(revealed,'decoy-revealed');assert.equal(revealed.weaponSource,'console-orbital');assert.equal(revealed.learned,false);assert.equal(after.effects.decoy.active,false);assert.equal(after.decoyScore,0);assert.equal(after.effects.decoy.nextDurationMs,6000);report.decoy={before,fire:decoy.event,perceived,orbital:orbital.event,revealed,after};
  });
  await step('real-M-freezes-device-world-times-and-real-R-cleans-effects',async()=>{
   await open();const before=await read(),platform=await command('platform',{from:{x:before.player.x-120,y:before.player.feet-150},to:{x:before.player.x+120,y:before.player.feet-150}});assert(platform.ok);
   await tap('m');const panelMapGate=await read();assert(!panelMapGate.overview&&panelMapGate.console.isOpen,'M cannot open overview through an active console panel');await close();
   await tap('m');assert((await read()).overview);const paused=await read();await fpsSample('overview-world-pause',600);const still=await read();assert.equal(still.worldMs,paused.worldMs);assert.deepEqual(still.effects.platforms,paused.effects.platforms);assert(still.uiMs>paused.uiMs);assert(!(await command(1)).ok);await tap('m');assert(!(await read()).overview);
   await page.evaluate(()=>{const s=window.__consoleEffectsScene();window.__oldConsoleEffects=s.consoleEffects;window.__oldConsoleRules=s.consoleRules;});await tap('r');await wait(()=>{const s=window.__consoleEffectsScene();return s.ready&&s.inspection&&s.consoleRules!==window.__oldConsoleRules&&!!s.clocks;},null,60000);
   const cleanup=await page.evaluate(()=>({effectsDestroyed:window.__oldConsoleEffects.destroyed,rulesDestroyed:window.__oldConsoleRules.destroyed,oldRegistrations:window.__oldConsoleRules.effects.size,oldPlatforms:window.__oldConsoleEffects.sky.platforms.length,oldOrbital:window.__oldConsoleEffects.sky.orbital,oldGate:window.__oldConsoleEffects.environment.gate,oldHeat:window.__oldConsoleEffects.environment.heat}));
   assert(cleanup.effectsDestroyed&&cleanup.rulesDestroyed);assert.equal(cleanup.oldRegistrations,0);assert.equal(cleanup.oldPlatforms,0);assert.equal(cleanup.oldOrbital,null);assert.equal(cleanup.oldGate,null);assert.equal(cleanup.oldHeat,null);const restarted=await read();assert.equal(restarted.console.power,100);assert.equal(restarted.worldScale,1);assert.equal(restarted.console.isOpen,false);assert.equal(restarted.registered.length,8);report.cleanup={paused,still,cleanup,restarted};
  });
  report.status='PASS';console.log(`PASS console effects acceptance: ${report.steps.length} steps; public command API, real E/Esc/A/D/Space/M/R`);
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error('FAIL '+current+': '+error.message);process.exitCode=1;if(page){try{report.failureState=await read();}catch(capture){report.stateReadError=String(capture);}try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(capture){report.captureError=String(capture);}}}
 finally{
  if(context){try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(error){report.traceError=String(error);}try{await context.close();if(video)report.video=await video.path();}catch(error){report.videoError=String(error);}}
  if(browser)try{await browser.close();}catch(error){report.browserCloseError=String(error);}if(server)await new Promise(resolve=>server.close(resolve));
  if(hold&&ownsLock&&fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===lockText){report.browserLock.heldForSerialGroup=true;console.log('Browser closed; own lock retained for root: '+lockToken);}else releaseLock();
  if(borrowed)console.log('Borrowed root browser lock retained; only root releases it.');report.finished=new Date().toISOString();write();console.log('Evidence: '+out);
 }
})();
