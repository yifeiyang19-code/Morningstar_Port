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
const out=path.join(root,'artifacts/acceptance/tower',new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(out,{recursive:true});
const report={status:'FAIL',started:new Date().toISOString(),steps:[],routes:[],errors:[],console:[],scope:'Revision 2026-10-01: approved jump heights retained, ordinary/boosted/double jumps gain burst ascent, falling gravity unchanged; charge expires; contact consumes platform charge, grants one carried jump token and one cell. Formal east inspection entry is a labelled starting fixture. A/D, Space, S, M and R are actual keyboard inputs. Charge, progress, clock, player/platform positions and HP are never assigned. Inspection leaves the production platform/charge clock running and only holds Boss combat; this proves the five-platform mechanics slice, not six-charge natural EMP, full tower ascent or combat balance.'};
const sources=new Map();
function snapshot(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())snapshot(file);else if(/\.(js|json)$/.test(file))sources.set(file,fs.readFileSync(file));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
const eastRef=process.argv.find(arg=>arg.startsWith('--east-ref='))?.slice('--east-ref='.length);
if(eastRef){
 const commit=execFileSync('git',['rev-parse',`${eastRef}^{commit}`],{cwd:root,encoding:'utf8'}).trim();
 const relative='src/Systems/full-port/regions/east.js',data=execFileSync('git',['show',`${commit}:${relative}`],{cwd:root});
 sources.set(path.join(root,relative),data);report.mapOverlay={commit,file:relative,sha256:crypto.createHash('sha256').update(data).digest('hex'),scope:'Read-only fixed region data in private server RAM; own production region unchanged'};
 report.scope='Fixed15-platform region data overlay; actual A/D, Space, M and R. Inspection start fixture isolates Boss; no player/charge/clock/HP/deadline rewrites. Proves natural P1 charge and boosted P1-to-P3 skip only; not whole-tower traversal, six-cell natural EMP or combat feel.';
}
report.sourceHashes=Object.fromEntries([...sources].map(([file,data])=>[path.relative(root,file),crypto.createHash('sha256').update(data).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser,context,page,server,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__towerAcceptance.read());
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
const platform=(s,key)=>s.platforms.find(p=>p.key===key);
// Locked by the user's height approval; these are measurements from the real
// input run on 2026-10-02T01-35-54-785Z, not values derived from burst code.
const JUMP_BASELINE={ordinary:{velocity:680,rise:251.25,ascentSeconds:46/60},boosted:{velocity:680*Math.sqrt(2.40),rise:251.25*2.40,ascentSeconds:78/60},double:{velocity:640,rise:222.25,ascentSeconds:43/60}};
// Ordinary/double measurements stay locked. Boosted reference is the new2.40
// tuning target; the independent real800px skip below validates its purpose.
function assertBurstJump(jump,baseline,label){
 const launch=jump.launch||jump.samples.find(s=>s.vy<0),apex=jump.samples.find(s=>!s.grounded&&s.vy>=0);
 assert(launch&&apex,`${label} records a real launch and an airborne apex`);
 const ascentSeconds=apex.physicsSeconds-launch.physicsSeconds,speedRatio=Math.abs(jump.minVy)/baseline.velocity,timeRatio=ascentSeconds/baseline.ascentSeconds;
 assert(speedRatio>1.45&&speedRatio<1.6,`${label} launch speed is about 1.5 times the approved baseline: ${speedRatio}`);
 assert(Math.abs(jump.rise/baseline.rise-1)<=.02,`${label} retains the approved height within 2%: ${jump.rise}`);
 assert(timeRatio>.59&&timeRatio<.75,`${label} reaches its apex about one third faster: ${ascentSeconds}s, ratio ${timeRatio}`);
 assert(jump.samples.some(s=>s.vy<-100&&s.bodyGravityY>1000),`${label} uses local ascent gravity`);
 const falling=jump.samples.filter(s=>!s.grounded&&s.vy>=40);
 assert(falling.length>=3,`${label} records actual falling movement`);
 assert(falling.every(s=>s.bodyGravityY===0&&s.worldGravityY===900&&s.allowGravity),`${label} restores the original 900/s² falling gravity`);
 assert(jump.samples.every(s=>s.vy<=820.01),`${label} retains the 820/s fall speed cap`);
 jump.burstEvidence={baseline,ascentSeconds,speedRatio,timeRatio};
}
async function frames(n=2){const f=(await read()).frame;await wait(f=>window.__towerAcceptance.read().frame>=f,f+n);}
async function tap(key){await page.keyboard.down(key);await frames(2);await page.keyboard.up(key);await frames(2);}
async function step(name,action){
 current=name;console.log('RUN '+name);const start=Date.now();await action();assert.deepEqual(report.errors,[],'Browser errors / failed resources');
 const state=await read();await page.screenshot({path:path.join(out,`${String(report.steps.length+1).padStart(2,'0')}-${name}.png`)});
 report.steps.push({name,status:'PASS',ms:Date.now()-start,state});write();console.log('PASS '+name);
}
async function walkToPlatformBase(key){
 const start=await read(),deadline=Date.now()+10000;let held='';
 try{while(true){const s=await read(),p=platform(s,key),x=p.x+p.width/2;if(Math.abs(s.x-x)<30&&s.grounded)break;assert(Date.now()<deadline,`A/D walk stalled at ${s.x},${s.y}; moving ${key} center ${x}`);const input=x>s.x?'d':'a';if(input!==held){if(held)await page.keyboard.up(held);await page.keyboard.down(input);held=input;}await frames(1);}}
 finally{if(held)await page.keyboard.up(held);}
 report.routes.push({name:'Ground A/D walk below moving '+key,inputs:'A/D; observed platform center',start,finish:await read()});
}
async function walkToGroundX(x){
 const start=await read();assert(start.grounded&&Math.abs(start.y-6272)<3,'Ground route begins on the real G floor');const deadline=Date.now()+12000;let held='';
 try{while(true){const s=await read();if(Math.abs(s.x-x)<12&&s.grounded)break;assert(Date.now()<deadline,`Ground A/D route stalled at ${s.x},${s.y}`);const input=x>s.x?'d':'a';if(input!==held){if(held)await page.keyboard.up(held);await page.keyboard.down(input);held=input;}await frames(1);}}
 finally{if(held)await page.keyboard.up(held);}
 report.routes.push({name:'Ground A/D route to an unobstructed jump column',inputs:'A/D',targetX:x,start,finish:await read()});
}
async function dropToGround(){
 const before=await read(),drops=[];
 while(Math.abs((await read()).y-6272)>=3){
  assert(drops.length<2,'At most the actual P2 and P1 layers are crossed');
  await wait(()=>{const s=window.__towerAcceptance.scene(),c=s.playerController;return !c.directionalDash.isDashing&&s.time.now-c.directionalDash.lastTap.S>c.config.dashDoubleTapWindow+20;});
  const start=await read();assert(start.grounded,'Each S starts on a real supported platform');await tap('s');
  await wait(y=>{const s=window.__towerAcceptance.read();return s.grounded&&s.y>y+100;},start.y,6000);
  const finish=await read();assert(Math.abs(finish.x-start.x)<40,'Each single S descends without a fixture reposition');drops.push({inputs:'One S',start,finish});
 }
 report.routes.push({name:'One-way platform to G through real S input',inputs:drops.map(d=>'S').join(', '),drops,start:before,finish:await read()});
}
async function jumpToP1(){
 // Approach the current center with actual ground movement. A single normal
 // jump tolerates P1's travel during its flight without fixed coordinates.
 await walkToPlatformBase('P1');
 const start=await read();assert(start.grounded&&Math.abs(start.y-6272)<3,'P1 boarding starts on the real G floor');await tap('Space');
 await wait(()=>{const s=window.__towerAcceptance.read(),p=s.platforms.find(p=>p.key==='P1');return s.grounded&&Math.abs(s.y-p.y)<3&&s.x>p.x+20&&s.x<p.x+p.width-20;});
 report.routes.push({name:'G to moving P1',inputs:'A/D below observed center + one Space',start,finish:await read()});
}
async function measureJump(name){
 const start=await read();assert(start.grounded,'Jump begins from a real supported landing');
 await page.evaluate(name=>window.__towerAcceptance.beginJump(name),name);await tap('Space');
 await wait(()=>{const a=window.__towerAcceptance,m=a.observer.jump,s=a.read();return m&&m.airborne&&!m.ended&&s.vy>=0;},null,4000);
 const apex=await read(),apexScreenshot=path.join(out,`${name}-real-apex.png`);await page.screenshot({path:apexScreenshot});
 await wait(()=>{const m=window.__towerAcceptance.observer.jump;return m&&m.airborne&&m.ended;},null,6000);
 const measurement=await page.evaluate(()=>window.__towerAcceptance.observer.jump);assert(measurement.samples.length>=10);
 report[name]={...measurement,rise:start.y-measurement.minY,start,apex,apexScreenshot,finish:await read(),inputs:'One real Space; no second jump'};
 return report[name];
}
(async()=>{try{
 server=http.createServer((req,res)=>{
  let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(file===root)file=path.join(root,'index.html');
  const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
  const send=(error,data)=>{if(error){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);};if(sources.has(file))send(null,sources.get(file));else fs.readFile(file,send);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await playwright().chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL||'msedge'});
 context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});await context.tracing.start({screenshots:true,snapshots:true,sources:true});
 page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',error=>report.errors.push(error.stack||String(error)));page.on('console',message=>{report.console.push({type:message.type(),text:message.text()});if(message.type()==='error')report.errors.push(message.text());});
 page.on('requestfailed',request=>report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));page.on('response',response=>{if(response.status()>=400)report.errors.push(`${response.status()} ${response.url()}`);});
 await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch(),source=await response.text(),marker='new Phaser.Game(config);';assert.equal(source.split(marker).length,2,'Acceptance hook marker changed');
  await route.fulfill({response,body:source.replace(marker,`const acceptanceGame=new Phaser.Game(config);
window.__towerAcceptance={
 scene:()=>acceptanceGame.scene.getScene('FullPortScene'),observer:{events:[],jump:null},
 read(){const s=this.scene(),b=s?.player?.body,t=s?.towerCharge,e=s?.encounter,live=!!(s?.ready&&b&&t&&!t.destroyed&&t.platforms?.every(p=>p.obj?.body)),snap=live?t.snapshot():null;return {ready:live,frame:acceptanceGame.loop.frame,clock:e?.clock,physicsSeconds:this.observer.physicsSeconds??0,bodyGravityY:b?.gravity.y,worldGravityY:s?.physics?.world?.gravity.y,allowGravity:b?.allowGravity,jumpBurst:s?.playerController?.movement?.jumpBurst?{...s.playerController.movement.jumpBurst}:null,x:b?.center.x,y:b?.bottom,vx:b?.velocity.x,vy:b?.velocity.y,grounded:!!(b?.blocked.down||b?.touching.down),jumps:s?.jumpCount,hp:e?.hp,inspection:s?.inspection,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],zoom:s?.cameras?.main?.zoom,tower:snap||null,boostPending:!!snap?.boostPending,boostSource:snap?.boostSource??null,tuning:t?.model?.tuning??null,progress:snap?.progress??t?.model?.progress??t?.model?.state?.progress,speed:snap?.speed??t?.model?.speed??t?.model?.state?.speed,platforms:(live?t.platforms:[]).map(p=>{const v=t.model?.platforms?.get(p.key)||{},body=p.obj?.body;return {...v,key:p.key,direction:p.direction,x:body?.left??p.x,y:body?.top??p.y,width:body?.width??p.width,height:body?.height??p.height,motionEnabled:p.motionEnabled,phase:v.phase??v.state,charge:v.charge,contributed:v.contributed,boostAvailable:v.boostAvailable,active:p.obj?.active,bodyEnabled:body?.enable,nav:p.values?Array.from(p.values):null,sprite:p.sprite?{x:p.sprite.x,y:p.sprite.y,active:p.sprite.active}:null};}),logs:e?.audit?.slice(-80)};},
 beginJump(name){const s=this.read();this.observer.jump={name,startY:s.y,minY:s.y,minVy:0,airborne:false,ended:false,samples:[]};},
 attach(){const s=this.scene(),observer=this.observer={events:[],jump:null,launches:[],lastJumpCount:0,physicsSeconds:0};s.physics.world.on('worldstep',dt=>{observer.physicsSeconds+=dt;});for(const name of ['tower-platform-state','tower-jump-ready','tower-platform-boost','tower-emp-progress','tower-emp-windup','tower-emp-fired','tower-emp-hit','tower-emp-end'])s.events.on(name,data=>observer.events.push({name,clock:s.encounter.clock,...data}));s.events.on('postupdate',()=>{const b=s.player?.body;if(!s.ready||!b||s.towerCharge?.destroyed)return;if(s.jumpCount>observer.lastJumpCount&&b.velocity.y<0)observer.launches.push({clock:s.encounter.clock,physicsSeconds:observer.physicsSeconds,jumps:s.jumpCount,y:b.bottom,bodyGravityY:b.gravity.y,jumpBurst:s.playerController?.movement?.jumpBurst?{...s.playerController.movement.jumpBurst}:null,vy:b.velocity.y,boostPending:!!s.towerCharge.snapshot().boostPending});observer.lastJumpCount=s.jumpCount;const m=observer.jump;if(!m||m.ended)return;const grounded=!!(b.blocked.down||b.touching.down);m.minY=Math.min(m.minY,b.bottom);m.minVy=Math.min(m.minVy,b.velocity.y);if(!grounded&&b.velocity.y<0)m.airborne=true;if(m.airborne&&grounded)m.ended=true;m.samples.push({clock:s.encounter.clock,physicsSeconds:observer.physicsSeconds,x:b.center.x,y:b.bottom,vy:b.velocity.y,grounded,jumps:s.jumpCount,bodyGravityY:b.gravity.y,worldGravityY:s.physics.world.gravity.y,allowGravity:b.allowGravity,jumpBurst:s.playerController?.movement?.jumpBurst?{...s.playerController.movement.jumpBurst}:null});});}
};`)});
 });
 const phaserCache=path.join(process.env.LOCALAPPDATA||'','Temp','morningstar-phaser-3.80.1.js');
 if(fs.existsSync(phaserCache)){
  const bytes=fs.readFileSync(phaserCache);assert(bytes.includes(Buffer.from('3.80.1')),'Pinned Phaser cache');
  report.engine={version:'3.80.1',source:phaserCache,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
  await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));
 }
 await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&area=east&combatLog=1`);await wait(()=>window.__towerAcceptance?.read().ready,null,60000);await frames(4);await page.evaluate(()=>window.__towerAcceptance.attach());
 if(eastRef){
  await step('fixed-fifteen-platforms-and-ordinary-jump',async()=>{
   const s=await read();assert(s.inspection);assert.equal(s.platforms.length,15);assert.equal(s.progress,0);assert(!s.boostPending);
   for(let i=1;i<15;i++)assert.equal(s.platforms[i-1].y-s.platforms[i].y,400);
   assert(s.platforms.every(p=>p.motionEnabled));assert(s.platforms.some(p=>p.direction<0)&&s.platforms.some(p=>p.direction>0));
   const ordinary=await measureJump('ordinaryJump');assertBurstJump(ordinary,JUMP_BASELINE.ordinary,'Ordinary first jump');
  });
  await step('real-G-to-P1-natural-single-charge',async()=>{
   await jumpToP1();await wait(()=>{const s=window.__towerAcceptance.read();return s.boostPending&&s.progress===1;},null,25000);await frames(2);
   const s=await read(),p=platform(s,'P1');assert(s.grounded&&Math.abs(s.y-p.y)<3);assert.equal(p.phase,'decaying');assert(p.charge<1&&p.charge>0);
   assert.equal(s.tuning.jumpHeightMultiplier,2.40);assert.equal(s.progress,1);report.picked= s;
  });
  await step('real-charged-first-plus-second-Space-skips-P2',async()=>{
   await wait(()=>{const s=window.__towerAcceptance.read(),p=s.platforms.find(p=>p.key==='P3');return s.grounded&&s.boostPending&&Math.abs(p.x+p.width/2-s.x)<60;},null,35000);
   const start=await read();assert(Math.abs(start.y-platform(start,'P1').y)<3);assert.equal(start.y-platform(start,'P3').y,800);
   await page.evaluate(()=>window.__towerAcceptance.beginJump('skip800'));await tap('Space');
   await wait(()=>{const s=window.__towerAcceptance.read();return !s.grounded&&s.jumps===1&&s.vy>=-65;},null,4000);
   const firstApex=await read();assert(firstApex.y<start.y-590,'First boosted jump has a distinct higher apex');await tap('Space');
   const second=await read();assert.equal(second.jumps,2);assert(!second.boostPending);let held='',deadline=Date.now()+7000;
   try{while(true){const s=await read(),target=platform(s,'P3');if(s.grounded){assert(Math.abs(s.y-target.y)<3,'First supported landing is P3, not P2');break;}
    assert(Date.now()<deadline,'P3 landing missed');const dx=target.x+target.width/2-s.x,input=dx>35?'d':dx< -35?'a':'';
    if(input!==held){if(held)await page.keyboard.up(held);if(input)await page.keyboard.down(input);held=input;}await frames(1);
   }}finally{if(held)await page.keyboard.up(held);}
   const finish=await read(),measurement=await page.evaluate(()=>window.__towerAcceptance.observer.jump);
   assert(measurement.airborne&&measurement.ended);let leftGround=false;
   for(const sample of measurement.samples){if(!sample.grounded&&sample.vy<0)leftGround=true;if(leftGround&&sample.grounded)assert(Math.abs(sample.y-platform(finish,'P3').y)<3,'No intermediate P2 landing');}
   assert(start.y-measurement.minY>=800);assert.equal(start.y-finish.y,800);assert.equal(finish.jumps,0);
   assert(measurement.samples.filter(s=>s.vy>=40&&!s.grounded).every(s=>s.bodyGravityY===0&&s.worldGravityY===900));
   assert(measurement.samples.every(s=>s.vy<=820.01));report.skip800={start,firstApex,second,finish,measurement,inputs:'Space, Space near observed first apex; A/D tracks actual P3 center; no Dash/Blink'};
  });
  await step('real-M-freeze-and-R-owned-cleanup',async()=>{
   await tap('m');const paused=await read();await frames(12);const frozen=await read();assert.equal(frozen.clock,paused.clock);assert.deepEqual(frozen.platforms,paused.platforms);await tap('m');
   await page.evaluate(()=>{window.__towerOld=window.__towerAcceptance.scene().towerCharge;});await tap('r');await wait(()=>window.__towerAcceptance.read().ready);await frames(4);
   const fresh=await read();assert.equal(fresh.platforms.length,15);assert.equal(fresh.progress,0);assert(!fresh.boostPending);assert(await page.evaluate(()=>window.__towerOld.destroyed&&window.__towerOld!==window.__towerAcceptance.scene().towerCharge));
  });
  report.observer=await page.evaluate(()=>window.__towerAcceptance.observer);report.status='PASS';console.log('PASS fixed fifteen-platform natural charge and real800-unit skip');return;
 }
 await step('east-start-opposite-directions-and-normal-jump',async()=>{
  const s=await read();assert.deepEqual(s.canvas,[1920,1080]);assert.equal(s.zoom,.48);assert(s.inspection);assert(Math.abs(s.x-30400)<8&&Math.abs(s.y-6272)<3);assert.equal(s.platforms.length,5);assert.equal(s.progress,0);assert(!s.boostPending);assert(s.platforms.every(p=>p.motionEnabled),'All five platforms move after the authored east lift relocation');
  assert(s.platforms.some(p=>p.direction>0)&&s.platforms.some(p=>p.direction<0),'Opening platforms actually use both directions');assert.equal(platform(s,'P1').direction,-1,'P1 starts toward its longer runway');assert.equal(platform(s,'P3').direction,1,'P3 starts opposite P1');
  report.entryFixture={kind:'area=east normal inspection start',state:s};const jump=await measureJump('ordinaryJump');assertBurstJump(jump,JUMP_BASELINE.ordinary,'Ordinary first jump');const moving=await read();assert(platform(moving,'P1').x<platform(s,'P1').x-40&&platform(moving,'P3').x>platform(s,'P3').x+40,'Opening P1 and P3 visibly move in opposite directions');report.openingMotion={before:s,after:moving};
 });
 await step('real-G-to-P1-natural-charge-contact-consumes',async()=>{
  await jumpToP1();const before=await read();report.precharge=before;
  await wait(()=>{const s=window.__towerAcceptance.read();return s.boostPending&&s.progress===1;},null,25000);await frames(3);const consumed=await read(),p=platform(consumed,'P1');
  assert(consumed.grounded&&Math.abs(consumed.y-p.y)<3,'Player stands on P1 throughout natural charge');assert.equal(p.phase,'decaying','Contact immediately starts losing platform charge');assert(p.charge<1&&p.charge>0,'Charge visibly falls after actual foot contact');assert(p.contributed);assert.equal(consumed.progress,1,'One natural full charge contributes exactly one cell');assert(consumed.boostPending,'Contact grants a carried single-use jump');assert(Math.abs(consumed.speed-(60+160/6))<.1,'One cell accelerates every moving platform');
  const events=await page.evaluate(()=>window.__towerAcceptance.observer.events);report.firstChargeEvents=events;
  const charging=events.find(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='charging'),full=events.find(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='charged'),decay=events.find(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='decaying');assert(charging&&full&&decay,'Natural charging, full and contact decay state events');assert(charging.clock>=11950&&charging.clock<12100,'First selection at natural 12-second boundary');assert(full.clock-charging.clock>=3950&&full.clock-charging.clock<4150,'Natural charge takes four world seconds');assert(decay.clock-full.clock<100,'Standing contact starts decay on the full-charge frame');
  const pair=events.filter(event=>event.name==='tower-platform-state'&&event.to==='charging'&&Math.abs(event.clock-charging.clock)<100);assert.equal(pair.length,2,'First cycle selects two platforms');report.firstContact=consumed;
 });
 await step('no-input-P1-carry-M-freeze-and-charge-clear',async()=>{
  const before=await read(),p=platform(before,'P1'),at=before.clock;
  await tap('m');const paused=await read();assert(paused.overview&&paused.paused);await frames(15);const frozen=await read();assert.equal(frozen.clock,paused.clock);assert.deepEqual(frozen.platforms,paused.platforms);assert.equal(frozen.progress,paused.progress);assert.equal(frozen.x,paused.x);assert.equal(frozen.boostPending,paused.boostPending);await tap('m');await frames(3);assert.equal((await read()).overview,false);
  await wait(at=>window.__towerAcceptance.read().clock>=at+2000,at);const after=await read(),q=platform(after,'P1');assert(after.grounded&&Math.abs(after.y-q.y)<3,'No-input rider remains grounded');assert(Math.abs(q.x-p.x)>100,'P1 actually moves');assert(Math.abs((after.x-before.x)-(q.x-p.x))<4,'Platform carries the rider without input');assert(q.x>=29808-300-1&&q.x<=31676-300+1,'P1 stays inside approved envelope');assert(q.nav&&Math.abs(q.nav[0]-q.x)<1&&Math.abs(q.nav[1]-q.y)<1,'Navigation and collision consume the same platform position');assert.equal(q.phase,'uncharged','Contact clears the platform within its 800ms discharge');assert.equal(q.charge,0);assert.equal(after.progress,1,'Continued feet contact cannot duplicate a cell');assert(after.boostPending,'Stored jump survives platform charge clearing');report.rider={before,after,paused,frozen};
 });
 await step('real-S-off-platform-boosted-jump-once',async()=>{
  await dropToGround();assert((await read()).boostPending,'A real S exit keeps the next-jump token');await walkToGroundX(29450);const start=await read();assert(start.boostPending,'Walking away keeps the next-jump token');assert(start.platforms.every(p=>start.x<p.x-30||start.x>p.x+p.width+30),'Full jump measured away from moving platform collision columns');
  const jump=await measureJump('boostedJump');assertBurstJump(jump,JUMP_BASELINE.boosted,'Boosted first jump');assert(jump.rise/report.ordinaryJump.rise>2.3&&jump.rise/report.ordinaryJump.rise<2.5,'Real off-platform first-jump height matches2.40 skip tuning');assert(!jump.finish.boostPending,'One successful jump consumes the token');assert(Math.abs(jump.finish.y-6272)<3,'Full jump lands on the real G floor');
  const normal=await measureJump('afterBoostNormalJump');assertBurstJump(normal,JUMP_BASELINE.ordinary,'Following unboosted jump');assert(normal.rise/report.ordinaryJump.rise>.95&&normal.rise/report.ordinaryJump.rise<1.05,'No permanent jump upgrade after one token');assert.equal(normal.finish.progress,1,'Jumping and landing outside platforms grant no cells');report.routes.push({name:'Consume token after stepping off cleared P1',inputs:'S, A, Space, Space after landing',start,finish:normal.finish});
  const doubleStart=await read();await tap('Space');await wait(y=>{const s=window.__towerAcceptance.read();return !s.grounded&&s.jumps===1&&s.vy<0&&y-s.y>50;},doubleStart.y);await page.evaluate(()=>window.__towerAcceptance.beginJump('normalDoubleJump'));await tap('Space');const double=await read(),launches=await page.evaluate(()=>window.__towerAcceptance.observer.launches),doubleLaunch=launches[launches.length-1];assert.equal(double.jumps,2,'Actual second airborne Space uses the double jump');assert.equal(doubleLaunch.jumps,2);assert(!double.boostPending);await wait(()=>{const s=window.__towerAcceptance.read();return s.jumps===2&&!s.grounded&&s.vy>=0;},null,4000);await page.screenshot({path:path.join(out,'normalDoubleJump-real-apex.png')});await wait(()=>window.__towerAcceptance.read().grounded,null,5000);const doubleMeasurement=await page.evaluate(()=>window.__towerAcceptance.observer.jump);report.normalDoubleJump={...doubleMeasurement,rise:doubleLaunch.y-doubleMeasurement.minY,inputs:'Space, Space after observed 50-world-unit ascent, while still rising',state:double,launch:doubleLaunch,finish:await read()};assertBurstJump(report.normalDoubleJump,JUMP_BASELINE.double,'Ordinary double jump');
 });
 await step('untouched-P2-full-hold-rapid-expiry-no-cell',async()=>{
  await wait(()=>window.__towerAcceptance.observer.events.some(event=>event.name==='tower-platform-state'&&event.platformId==='P2'&&event.from==='decaying'&&event.to==='uncharged'),null,12000);
  const events=await page.evaluate(()=>window.__towerAcceptance.observer.events),forP2=events.filter(event=>event.name==='tower-platform-state'&&event.platformId==='P2');const full=forP2.find(event=>event.to==='charged'),decay=forP2.find(event=>event.from==='charged'&&event.to==='decaying'),empty=forP2.find(event=>event.from==='decaying'&&event.to==='uncharged');assert(full&&decay&&empty,'Untouched P2 fully charges, expires and empties naturally');assert(decay.clock-full.clock>=2950&&decay.clock-full.clock<3100,'Untouched full charge lasts three world seconds');assert(empty.clock-decay.clock>=750&&empty.clock-decay.clock<900,'Untouched full charge clears in an 800ms rapid decline');const s=await read();assert.equal(s.progress,1,'Untouched expiry does not contribute');assert(!s.boostPending,'Untouched full charge cannot grant another jump');report.untouchedExpiry={events:forP2,state:s};
 });
 await step('real-return-P1-natural-recharge-contributes-again',async()=>{
  await jumpToP1();const before=await read();assert.equal(before.progress,1,'Ordinary return alone grants no second cell');assert(!before.boostPending,'An empty platform alone grants no new token');await wait(()=>{const s=window.__towerAcceptance.read();return s.progress===2&&s.boostPending;},null,30000);await frames(3);const renewed=await read(),p=platform(renewed,'P1');assert(renewed.grounded&&Math.abs(renewed.y-p.y)<3,'Player boards and waits on the real moving P1');assert.equal(p.phase,'decaying','New contact consumes the new full charge');assert(p.charge<1);assert(p.contributed);assert.equal(renewed.progress,2,'Later full recharge of P1 contributes exactly one fresh cell');const events=await page.evaluate(()=>window.__towerAcceptance.observer.events),fulls=events.filter(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='charged');assert.equal(fulls.length,2,'P1 has two distinct actual full-charge events');assert(fulls[1].clock-fulls[0].clock>=20000,'Renewal comes from the natural later charge cycle');await frames(4);assert.equal((await read()).progress,2,'Repeated contact during the same discharge cannot duplicate a contribution');report.recharge={before,renewed,events};
 });
 await step('real-R-clears-token-old-platforms-and-charge',async()=>{
  await page.evaluate(()=>{const old=window.__towerAcceptance.scene().towerCharge;window.__towerOld={system:old,objects:old.platforms.map(p=>p.obj),sprites:old.platforms.map(p=>p.sprite)};});await page.keyboard.press('r');await wait(()=>window.__towerAcceptance.read().ready&&window.__towerAcceptance.read().inspection);await frames(4);
  const restarted=await read();assert.equal(restarted.progress,0);assert(!restarted.boostPending,'Retry clears the carried jump token');assert(restarted.platforms.every(p=>!p.contributed&&p.phase==='uncharged'));assert(Math.abs(restarted.x-30400)<8&&Math.abs(restarted.y-6272)<3);const old=await page.evaluate(()=>({objectsActive:window.__towerOld.objects.some(o=>o.active),spritesActive:window.__towerOld.sprites.some(o=>o?.active),same:window.__towerOld.system===window.__towerAcceptance.scene().towerCharge}));assert.deepEqual(old,{objectsActive:false,spritesActive:false,same:false});report.restart={state:restarted,old};
 });
 report.observer=await page.evaluate(()=>window.__towerAcceptance.observer);report.status='PASS';console.log('PASS right-tower five-platform input acceptance');
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error('FAIL '+current+': '+error.message);process.exitCode=1;if(page){try{report.failureState=await read();report.observer=await page.evaluate(()=>window.__towerAcceptance.observer);}catch(e){report.readError=String(e);}try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}}}
 finally{if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
