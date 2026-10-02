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
const report={status:'FAIL',started:new Date().toISOString(),steps:[],routes:[],errors:[],console:[],scope:'Formal east inspection entry is a labelled starting fixture. A/D, Space, S, M and R are actual keyboard inputs. Charge, progress, clock, player/platform positions and HP are never assigned. Inspection leaves the production platform/charge clock running and only holds Boss combat; this proves the five-platform mechanics slice, not six-charge natural EMP, full tower ascent or combat balance.'};
const sources=new Map();
function snapshot(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())snapshot(file);else if(/\.(js|json)$/.test(file))sources.set(file,fs.readFileSync(file));}}
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
report.sourceHashes=Object.fromEntries([...sources].map(([file,data])=>[path.relative(root,file),crypto.createHash('sha256').update(data).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let browser,context,page,server,current='setup';
const write=()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
const read=()=>page.evaluate(()=>window.__towerAcceptance.read());
const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
const platform=(s,key)=>s.platforms.find(p=>p.key===key);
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
 await wait(()=>{const m=window.__towerAcceptance.observer.jump;return m&&m.airborne&&m.ended;},null,6000);
 const measurement=await page.evaluate(()=>window.__towerAcceptance.observer.jump);assert(measurement.samples.length>=10);
 report[name]={...measurement,rise:start.y-measurement.minY,start,finish:await read(),inputs:'One real Space; no second jump'};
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
 read(){const s=this.scene(),b=s?.player?.body,t=s?.towerCharge,e=s?.encounter,snap=t?.snapshot?.();return {ready:!!(s?.ready&&b&&t),frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,vx:b?.velocity.x,vy:b?.velocity.y,grounded:!!(b?.blocked.down||b?.touching.down),jumps:s?.jumpCount,hp:e?.hp,inspection:s?.inspection,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],zoom:s?.cameras?.main?.zoom,tower:snap||null,progress:snap?.progress??t?.model?.progress??t?.model?.state?.progress,speed:snap?.speed??t?.model?.speed??t?.model?.state?.speed,platforms:(t?.platforms||[]).map(p=>{const v=t.model?.platforms?.get(p.key)||{},body=p.obj?.body;return {key:p.key,x:body?.left??p.x,y:body?.top??p.y,width:body?.width??p.width,height:body?.height??p.height,motionEnabled:p.motionEnabled,phase:v.phase??v.state,charge:v.charge,contributed:v.contributed,boostAvailable:v.boostAvailable,active:p.obj?.active,bodyEnabled:body?.enable,nav:p.values?Array.from(p.values):null,sprite:p.sprite?{x:p.sprite.x,y:p.sprite.y,active:p.sprite.active}:null};}),logs:e?.audit?.slice(-80)};},
 beginJump(name){const s=this.read();this.observer.jump={name,startY:s.y,minY:s.y,minVy:0,airborne:false,ended:false,samples:[]};},
 attach(){const s=this.scene(),observer=this.observer={events:[],jump:null};for(const name of ['tower-platform-state','tower-platform-boost','tower-emp-progress','tower-emp-windup','tower-emp-fired','tower-emp-hit','tower-emp-end'])s.events.on(name,data=>observer.events.push({name,clock:s.encounter.clock,...data}));s.events.on('postupdate',()=>{const m=observer.jump;if(!m||m.ended)return;const b=s.player?.body;if(!b)return;const grounded=!!(b.blocked.down||b.touching.down);m.minY=Math.min(m.minY,b.bottom);m.minVy=Math.min(m.minVy,b.velocity.y);if(!grounded&&b.velocity.y<0)m.airborne=true;if(m.airborne&&grounded)m.ended=true;m.samples.push({clock:s.encounter.clock,x:b.center.x,y:b.bottom,vy:b.velocity.y,grounded});});}
};`)});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&area=east&combatLog=1`);await wait(()=>window.__towerAcceptance?.read().ready,null,60000);await frames(4);await page.evaluate(()=>window.__towerAcceptance.attach());
 await step('east-start-fixture-and-normal-jump',async()=>{
  const s=await read();assert.deepEqual(s.canvas,[1920,1080]);assert.equal(s.zoom,.48);assert(s.inspection);assert(Math.abs(s.x-30400)<8&&Math.abs(s.y-6272)<3);assert.equal(s.platforms.length,5);assert.equal(s.progress,0);assert(s.platforms.every(p=>p.motionEnabled),'All five platforms move after the authored east lift relocation');
  report.entryFixture={kind:'area=east normal inspection start',state:s};const jump=await measureJump('ordinaryJump');assert(Math.abs(jump.minVy+680)<35,'Ordinary first jump keeps -680/s');assert(jump.rise>235&&jump.rise<275,'Ordinary jump is about 257 world units');
 });
 await step('real-G-to-P1-and-natural-first-charge',async()=>{
  await jumpToP1();const before=await read();report.precharge=before;
  await wait(()=>window.__towerAcceptance.read().platforms.find(p=>p.key==='P1').phase==='charged',null,25000);await frames(3);const charged=await read(),p=platform(charged,'P1');
  assert(charged.grounded&&Math.abs(charged.y-p.y)<3,'Player stands on P1 throughout natural charge');assert(p.contributed);assert.equal(charged.progress,1,'P1 contributes exactly one cell');assert(Math.abs(charged.speed-(60+160/6))<.1,'One cell accelerates every moving platform');
  const events=await page.evaluate(()=>window.__towerAcceptance.observer.events);report.chargeEvents=events;
  const charging=events.find(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='charging'),full=events.find(event=>event.name==='tower-platform-state'&&event.platformId==='P1'&&event.to==='charged');assert(charging&&full,'Natural charging and full state events');assert(charging.clock>=11950&&charging.clock<12100,'First selection at natural 12-second boundary');assert(full.clock-charging.clock>=3950&&full.clock-charging.clock<4150,'Natural charge takes four world seconds');
  const pair=events.filter(event=>event.name==='tower-platform-state'&&event.to==='charging'&&Math.abs(event.clock-charging.clock)<100);assert.equal(pair.length,2,'Each cycle begins at most two platforms, first cycle has two');
 });
 await step('real-boosted-jump-and-moving-P2-landing',async()=>{
  const s=await read();assert.equal(platform(s,'P1').phase,'charged');const jump=await measureJump('boostedJump');assert(Math.abs(jump.minVy+680*Math.sqrt(1.5))<35,'Height boost uses sqrt(1.5) velocity');assert(jump.rise>365&&jump.rise<400,'Boosted rise is about 385 world units');assert(jump.rise/report.ordinaryJump.rise>1.4&&jump.rise/report.ordinaryJump.rise<1.6,'First-jump height increases 1.5x');
  const landing=await read(),p=platform(landing,'P2');assert(landing.grounded&&Math.abs(landing.y-p.y)<3&&landing.x>p.x&&landing.x<p.x+p.width,'Natural high jump boards the moving P2');assert.equal(landing.progress,2,'P2 contributes its own cell on landing');report.routes.push({name:'Charged P1 to moving P2',inputs:'One Space',start:jump.start,finish:landing});
 });
 await step('no-input-moving-platform-rider-and-M-freeze',async()=>{
  const before=await read(),p=platform(before,'P2'),at=before.clock;
  await wait(at=>window.__towerAcceptance.read().clock>=at+2000,at);const after=await read(),q=platform(after,'P2');assert(after.grounded&&Math.abs(after.y-q.y)<3,'No-input rider remains grounded');assert(Math.abs(q.x-p.x)>100,'P2 actually moves');assert(Math.abs((after.x-before.x)-(q.x-p.x))<4,'Platform carries the rider without input');assert(q.x>=30208-300-1&&q.x<=32116-300+1,'P2 stays inside approved envelope');assert(q.nav&&Math.abs(q.nav[0]-q.x)<1&&Math.abs(q.nav[1]-q.y)<1,'Navigation and collision consume the same platform position');
  await tap('m');const paused=await read();assert(paused.overview&&paused.paused);await frames(15);const frozen=await read();assert.equal(frozen.clock,paused.clock);assert.deepEqual(frozen.platforms,paused.platforms);assert.equal(frozen.progress,paused.progress);assert.equal(frozen.x,paused.x);await tap('m');await frames(3);assert.equal((await read()).overview,false);report.rider={before,after,paused,frozen};
 });
 await step('real-S-drop-return-G-and-repeat-P1',async()=>{
  const before=await read(),drops=[];
  while(Math.abs((await read()).y-6272)>=3){
   assert(drops.length<2,'At most the actual P2 and P1 layers are crossed');
   // A moving lower platform may catch the player. Drop one layer at a time;
   // separate real S presses using the production double-tap window.
   await wait(()=>{const s=window.__towerAcceptance.scene(),c=s.playerController;return !c.directionalDash.isDashing&&s.time.now-c.directionalDash.lastTap.S>c.config.dashDoubleTapWindow+20;});
   const start=await read();assert(start.grounded,'Each S starts on a real supported platform');await tap('s');
   await wait(y=>{const s=window.__towerAcceptance.read();return s.grounded&&s.y>y+100;},start.y,6000);
   const finish=await read();assert(Math.abs(finish.x-start.x)<40,'Each single S descends without a fixture reposition');drops.push({inputs:'One S',start,finish});
  }
  const ground=await read();report.routes.push({name:'P2 through actual one-way layers to G',inputs:drops.map(d=>'S').join(', '),drops,start:before,finish:ground});
  await jumpToP1();const repeated=await read();assert.equal(repeated.progress,2,'Returning to already-contributed P1 does not add another cell');assert(platform(repeated,'P1').contributed);assert.equal(platform(repeated,'P1').phase,'charged','High jump remains available until EMP');report.routes.push({name:'G to contributed P1 again',inputs:'A/D + one Space',finish:repeated});
 });
 await step('real-R-clears-old-platforms-and-charge',async()=>{
  await page.evaluate(()=>{const old=window.__towerAcceptance.scene().towerCharge;window.__towerOld={system:old,objects:old.platforms.map(p=>p.obj),sprites:old.platforms.map(p=>p.sprite)};});await page.keyboard.press('r');await wait(()=>window.__towerAcceptance.read().ready&&window.__towerAcceptance.read().inspection);await frames(4);
  const restarted=await read();assert.equal(restarted.progress,0);assert(restarted.platforms.every(p=>!p.contributed&&p.phase==='uncharged'));assert(Math.abs(restarted.x-30400)<8&&Math.abs(restarted.y-6272)<3);const old=await page.evaluate(()=>({objectsActive:window.__towerOld.objects.some(o=>o.active),spritesActive:window.__towerOld.sprites.some(o=>o?.active),same:window.__towerOld.system===window.__towerAcceptance.scene().towerCharge}));assert.deepEqual(old,{objectsActive:false,spritesActive:false,same:false});report.restart={state:restarted,old};
 });
 report.observer=await page.evaluate(()=>window.__towerAcceptance.observer);report.status='PASS';console.log('PASS right-tower five-platform input acceptance');
 }catch(error){report.failedStep=current;report.failure=error.stack||String(error);console.error('FAIL '+current+': '+error.message);process.exitCode=1;if(page){try{report.failureState=await read();report.observer=await page.evaluate(()=>window.__towerAcceptance.observer);}catch(e){report.readError=String(e);}try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}}}
 finally{if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));report.finished=new Date().toISOString();write();console.log('Evidence: '+out);}
})();
