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
const out = path.join(root, 'artifacts/acceptance/boss-magnetic', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], fixtures:[], scope:'Cargo player/Boss starting positions, isolated AI, explicit start of one real cast and rage phase are labelled fixtures, not traversal proof. Existing crates, HP, damage and clocks use production logic. Dodges, Parry, Blink, region exit, map pause and retry use actual keys. Assertions observe natural player hits, continued visible flight, one player hit per crate, and presentation following authoritative centres. Video is opt-in with --video.'};
const recordVideo=process.argv.includes('--video');
const visualRun=process.argv.includes('--visuals'),visualDiagnosis=process.argv.includes('--visual-diagnose');
report.selection={only:process.argv.find(a=>a.startsWith('--only='))?.slice(7)||null,skip:process.argv.find(a=>a.startsWith('--skip='))?.slice(7)||null};
report.testKind=visualDiagnosis?'gather visual diagnosis':visualRun?'mechanical acceptance plus rendered Cargo and protected pursuit':process.argv.includes('--inventory')?'read-only crate inventory':'ten mechanical acceptance scenarios';
const sources=new Map();
function snapshot(dir,all=false) { for(const item of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,item.name);if(item.isDirectory())snapshot(p,all);else if(all||/\.(js|json)$/.test(p))sources.set(p,fs.readFileSync(p));} }
snapshot(path.join(root,'src'));sources.set(path.join(root,'index.html'),fs.readFileSync(path.join(root,'index.html')));
for(const dir of ['assets/vfx/skills/rail-tether','assets/vfx/mech/blue/rail-tether'])if(fs.existsSync(path.join(root,dir)))snapshot(path.join(root,dir),true);
report.sourceHashes=Object.fromEntries([...sources].map(([p,b])=>[path.relative(root,p),crypto.createHash('sha256').update(b).digest('hex')]));
try{report.gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();report.gitStatus=execFileSync('git',['status','--short'],{cwd:root,encoding:'utf8'});}catch{}
let videoFile,videoStart; let browser, context, page, server, current='setup';
const write = () => fs.writeFileSync(path.join(out,'result.json'), JSON.stringify(report,null,2));
const read = () => page.evaluate(() => window.__acceptance.read());
const wait = (fn,arg,timeout=15000) => page.waitForFunction(fn,arg,{timeout,polling:'raf'});
async function frames(n=2) {
  const frame = (await read()).frame;
  await wait(n => window.__acceptance.read().frame >= n, frame+n);
}
async function tap(key) { await page.keyboard.down(key); await frames(3); await page.keyboard.up(key); await frames(2); }
async function step(name, action) {
  if(visualDiagnosis&&!name.startsWith('rendered-'))return;
  if(!visualRun&&!visualDiagnosis&&name.startsWith('rendered-'))return;
  if(process.argv.some(a=>a.startsWith('--only='))&&!name.includes(process.argv.find(a=>a.startsWith('--only=')).slice(7)))return;
  if(report.selection.skip&&name.includes(report.selection.skip))return;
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
  // A private source snapshot leaves the user's 8003 preview running.
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  report.testUrl=`http://127.0.0.1:${server.address().port}`;report.previewUrl='http://127.0.0.1:8003/?scene=rework&area=cargo';
  const {chromium}=playwright();
  browser=await chromium.launch({headless:!process.argv.includes('--headed'),channel:process.env.BROWSER_CHANNEL || 'msedge'});
  context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,...(recordVideo?{recordVideo:{dir:path.join(out,'video'),size:{width:1920,height:1080}}}:{})});
  await context.tracing.start({screenshots:true,snapshots:true,sources:true});
  page=await context.newPage();videoStart=Date.now(); page.setDefaultTimeout(20000);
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
 game: acceptanceGame,
 scene: () => acceptanceGame.scene.getScene('FullPortScene'),
 read() {
  const s=this.scene(), b=s?.player?.body, f=s?.facilities, e=s?.encounter;
  return {ready:!!s?.ready,frame:acceptanceGame.loop.frame,clock:e?.clock,x:b?.center.x,y:b?.bottom,grounded:!!(b?.blocked.down||b?.touching.down),vy:b?.velocity.y,jumps:s?.jumpCount,overview:s?.overviewOpen,paused:s?.physics?.world?.isPaused,inspection:s?.inspection,hp:e?.hp,parryStart:e?.parryStart,g:f?.gDone,gRemaining:f?.gRemaining,a:f?.aDone,b:f?.bDone,qte:f?.qte?{index:f.qte.index,cycle:f.qte.cycle,key:f.qte.sequence[f.qte.index]}:null,zoom:s?.cameras?.main?.zoom,canvas:[acceptanceGame.canvas.width,acceptanceGame.canvas.height],logs:e?.audit?.slice(-30)};
 }
};`)});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
  await wait(()=>window.__acceptance?.read().ready,null,60000);
  if(process.argv.includes('--inventory')) {
   report.inventory=await page.evaluate(async()=>{
    const s=window.__acceptance.scene(),{magneticEligible}=await import('./src/Systems/full-port/FullPortMagnetic.js'),{REGIONS}=await import('./src/Systems/full-port/FullPortLayout.js'),bounds=REGIONS.find(r=>r.id==='cargo').bounds;
    const crates=s.crateSprites.filter(b=>b.x>=bounds[0]&&b.x+b.w<=bounds[0]+bounds[2]&&b.y>=bounds[1]&&b.y+b.h<=bounds[1]+bounds[3]).map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,loose:b.loose,fixed:b.fixed,hp:b.hp,eligible:magneticEligible(s,b),supported:s.magneticPresentation.effects.supported(b),texture:b.sprite.texture.key,frame:b.sprite.frame.name,cutWidth:b.sprite.frame.cutWidth,cutHeight:b.sprite.frame.cutHeight,displayWidth:b.sprite.displayWidth,displayHeight:b.sprite.displayHeight,scaleX:b.sprite.scaleX,scaleY:b.sprite.scaleY,originX:b.sprite.originX,originY:b.sprite.originY,depth:b.sprite.depth}));
    return {bounds,crates};
   });
   fs.writeFileSync(path.join(out,'cargo-inventory.json'),JSON.stringify(report.inventory,null,2));report.status='PASS';console.log('PASS read-only Cargo crate inventory');return;
  }

  async function fresh({playerX=9000,feet=5760,bossX=7800,bossFeet=5980,rage=false}={}){
   for(const key of ['a','d','Space','f','q'])await page.keyboard.up(key);
   await page.goto(`${report.testUrl}/?scene=rework&area=cargo&combatLog=1`);
   await wait(()=>window.__acceptance?.read().ready,null,60000);await frames(5);
   const fixture=await page.evaluate(({playerX,feet,bossX,bossFeet,rage})=>{
    const s=window.__acceptance.scene(),e=s.encounter;s.place(s.player,playerX,feet);s.place(s.boss,bossX,bossFeet);s.bossTraversal.phasing=false;
    // Older fixture coordinates can overlap Cargo after whole-body safety checks
    // were introduced. Resolve only this declared starting fixture, never a route.
    const requested={x:bossX,feet:bossFeet},t=s.bossTraversal,b=s.boss.body;
    if(t.blocked(b.center.x,b.center.y)){
     const candidates=[];for(let dx=-1024;dx<=1024;dx+=64)for(let dy=-1024;dy<=1024;dy+=64){const point={x:bossX+dx,y:bossFeet+dy-b.height/2};if(!t.blocked(point.x,point.y)&&t.visibleAt(point))candidates.push({x:point.x,feet:point.y+b.height/2,distance:Math.hypot(dx,dy)});}
     candidates.sort((a,b)=>a.distance-b.distance||a.x-b.x||a.feet-b.feet);if(!candidates.length)throw Error('No whole-body-clear Cargo starting fixture: '+JSON.stringify({boss:{x:b.center.x,y:b.center.y,width:b.width,height:b.height,visual:s.boss.getBounds()},player:s.player.body.center,solids:s.arena.solidRects.filter(r=>r[0]<bossX+800&&r[0]+r[2]>bossX-800&&r[1]<bossFeet+600&&r[1]+r[3]>bossFeet-900),clearAtRequested:!t.blocked(b.center.x,b.center.y),visibleAtRequested:t.visibleAt(b.center)}));s.place(s.boss,candidates[0].x,candidates[0].feet);
    }
    const resolved={x:s.boss.body.center.x,feet:s.boss.body.bottom};
    e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
    if(rage){e.energy.phase='berserk';e.energy.phaseAt=e.clock;}
    window.__railEvents=[];window.__railSamples=[];window.__railCrossings=[];window.__railRenderCaptures=[];window.__bossStart={...s.boss.body.center};
    for(const type of ['gather','lock','fire','hit','magnetize','home','demagnetize','reflect','reflect-hit','end'])s.events.on('magnetic-'+type,data=>window.__railEvents.push({type,at:e.clock,...JSON.parse(JSON.stringify(data))}));
    s.events.on('postupdate',()=>{const m=e.pressure.magnetic,p=s.player.body;for(const f of m.flights.filter(f=>f.phase==='shot'))for(const r of s.arena.allRects)if(r!==f.b.values&&f.b.x<r[0]+r[2]&&f.b.x+f.b.w>r[0]&&f.b.y<r[1]+r[3]&&f.b.y+f.b.h>r[1])if(!window.__railCrossings.some(o=>o.crateId===f.b.id&&o.rect.toString()===r.toString()))window.__railCrossings.push({at:e.clock,crateId:f.b.id,rect:[...r]});window.__railSamples.push({at:e.clock,hp:e.hp,x:p.center.x,y:p.center.y,boss:{...s.boss.body.center},blink:s.playerController.blinkAbility.isBlinking,dash:s.playerController.directionalDash.isDashing,stage:m.action?.stage,magnetized:!!m.magnetized,flights:m.presentationState().crates,visuals:m.flights.map(f=>{const effects=s.magneticPresentation?.effects,entry=effects?.cargo?.get(f.id)?.get(f.b.id),sprite=o=>o?{active:o.active,visible:o.visible,alpha:o.alpha,x:o.x,y:o.y,frame:o.frame?.name,texture:o.texture?.key}:null;return {castId:f.id,crateId:f.b.id,mode:f.phase,sprite:sprite(f.b.sprite),wrap:sprite(entry?.wrap),body:sprite(entry?.body)};}),bossAnimation:s.boss.anims?.currentAnim?.key,bossVisible:s.boss.visible,mech:s.magneticPresentation?.effects?.mech?.cast?{active:s.magneticPresentation.effects.mech.cast.actor.active,visible:s.magneticPresentation.effects.mech.cast.actor.visible,sheet:s.magneticPresentation.effects.mech.cast.sheet,frame:s.magneticPresentation.effects.mech.cast.frame,scale:s.magneticPresentation.effects.mech.cast.actor.scaleX,x:s.magneticPresentation.effects.mech.cast.actor.x,y:s.magneticPresentation.effects.mech.cast.actor.y}:null,field:[...(s.magneticPresentation?.effects?.fields?.values()||[])].map(e=>({active:!!e.sprite?.active,x:e.sprite?.x,y:e.sprite?.y})),lockWarnings:[...(s.magneticPresentation?.effects?.lockWarnings?.records?.values()||[])].flatMap(map=>[...map.values()].map(r=>({crateId:r.crateId,phase:r.phase,body:r.body.filter(o=>o.active).length})))});});
    return {player:{x:playerX,feet},bossRequested:requested,bossResolved:resolved,rage,wholeBodyClear:!t.blocked(s.boss.body.center.x,s.boss.body.center.y),supportedCrates:s.crateSprites.filter(b=>s.magneticPresentation.effects.supported(b)).map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,loose:b.loose,texture:b.sprite.texture.key}))};
   },{playerX,feet,bossX,bossFeet,rage});report.fixtures.push(fixture);
   await page.evaluate(async()=>{window.__railSweep=(await import('./src/Systems/full-port/FullPortAnchorSweep.js')).anchorSweepFraction;
    const {magneticEligible,magneticCandidates,MAGNETIC_TUNING}=await import('./src/Systems/full-port/FullPortMagnetic.js'),s=window.__acceptance.scene();
    window.__railInventory=s.crateSprites.filter(b=>magneticEligible(s,b)).map(b=>({id:b.id,texture:b.sprite.texture.key,w:b.w,h:b.h,supported:s.magneticPresentation.effects.supported(b)}));
    window.__railHomeCandidates=[];s.events.on('magnetic-magnetize',p=>{const origin=s.player.body.center,t=MAGNETIC_TUNING.magnetize;
     window.__railHomeCandidates.push({at:s.encounter.clock,castId:p.castId,origin:{...origin},selected:p.crateIds,candidates:magneticCandidates(s,origin,t.radius).map(b=>({id:b.id,distance:Math.hypot(b.x+b.w/2-origin.x,b.y+b.h/2-origin.y)}))});});
   });
   await page.locator('[data-combat]').click();await page.evaluate(()=>{window.__acceptance.scene().panel.style.display='none';});await frames(6);
  }
  const state=()=>page.evaluate(()=>{const s=window.__acceptance.scene(),e=s.encounter,m=e.pressure.magnetic;return {clock:e.clock,hp:e.hp,boss:{...s.boss.body.center},bossVisible:s.boss.visible,mechActive:!!s.magneticPresentation?.effects?.mech?.cast?.actor.active,player:{...s.player.body.center},readyAt:m.readyAt,view:e.canBossAttack(),presentation:m.presentationState(),events:window.__railEvents,crossings:window.__railCrossings,logs:e.audit.filter(o=>['player-hurt','environment-energy-hit','magnetic-player-hit','magnetic-boss-hit'].includes(o.kind)),samples:window.__railSamples};});
  async function cast(ids,limit){return page.evaluate(async ({ids,limit})=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic,{magneticCandidates}=await import('./src/Systems/full-port/FullPortMagnetic.js'),crates=magneticCandidates(s,s.boss.body.center,1200).filter(b=>!ids||ids.includes(b.id)).slice(0,limit??Infinity);m.readyAt=0;if(!m.start({crates}))throw Error('No eligible cast: '+JSON.stringify({boss:s.boss.body.center,crates:crates.map(b=>({id:b.id,x:b.x,y:b.y})),view:s.encounter.canBossAttack()}));return {boss:{...s.boss.body.center},count:m.action.group.length,crates:m.action.group.map(b=>b.id),lockMs:m.action.lockMs,readyAt:m.readyAt};},{ids,limit});}
  const ended=()=>wait(()=>{const m=window.__acceptance.scene().encounter.pressure.magnetic;return !m.action&&!m.hasDangerousFlights()&&!m.magnetized;},null,15000);
  async function hold(key,predicate,arg,timeout=8000){await page.keyboard.down(key);try{await wait(predicate,arg,timeout);}finally{await page.keyboard.up(key);}}
  const shot=()=>wait(()=>window.__railEvents.some(e=>e.type==='fire'));
  async function blink(){const pos=await page.evaluate(()=>{const s=window.__acceptance.scene(),p=s.player.body.center,c=s.cameras.main;return {x:(p.x+650-c.scrollX)*c.zoom,y:(p.y-300-c.scrollY)*c.zoom};});await page.mouse.move(pos.x,pos.y);await tap('q');}
  const mag=()=>wait(()=>!!window.__acceptance.scene().encounter.pressure.magnetic.magnetized);
  function stationary(s,boss){for(const sample of s.samples.filter(s=>s.stage))assert(Math.hypot(sample.boss.x-boss.x,sample.boss.y-boss.y)<2,'Boss remains stationary/exposed through cast');}
  async function observeRenderedFrames(){
   await page.evaluate(()=>{
    const s=window.__acceptance.scene(),game=window.__acceptance.game,seen=new Set(),arrived=new Map(),sourcePixels=new Map();
    const sprite=o=>o?{active:o.active,visible:o.visible,alpha:o.alpha,x:o.x,y:o.y,frame:o.frame?.name,texture:o.texture?.key,depth:o.depth,blendMode:o.blendMode,scaleX:o.scaleX,scaleY:o.scaleY,originX:o.originX,originY:o.originY,tint:o.tintTopLeft,crop:o.isCropped?{x:o._crop.x,y:o._crop.y,width:o._crop.width,height:o._crop.height}:null,bounds:o.getBounds?.()}:null;
    const purple=(r,g,b)=>r>=70&&b>=100&&r-g>=24&&b-g>=35;
    function mask(o,camera){
     if(!o?.active||!o.visible||o.alpha<=0)return new Set();
     const frame=o.frame,image=frame.source.image,key=frame.texture.key;
     if(!sourcePixels.has(key)){const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);sourcePixels.set(key,{width:image.width,pixels:ctx.getImageData(0,0,image.width,image.height).data});}
     const source=sourcePixels.get(key),crop=o.isCropped?o._crop:{x:0,y:0,width:frame.cutWidth,height:frame.cutHeight},result=new Set();
     for(let py=Math.max(0,crop.y);py<Math.min(frame.cutHeight,crop.y+crop.height);py++)for(let px=Math.max(0,crop.x);px<Math.min(frame.cutWidth,crop.x+crop.width);px++){
      if(source.pixels[((frame.cutY+py)*source.width+frame.cutX+px)*4+3]<128)continue;
      const lx=(px+.5-frame.realWidth*o.originX)*o.scaleX*(o.flipX?-1:1),ly=(py+.5-frame.realHeight*o.originY)*o.scaleY*(o.flipY?-1:1),projected=camera.matrix.transformPoint(o.x+lx-camera.scrollX,o.y+ly-camera.scrollY),sx=Math.round(projected.x),sy=Math.round(projected.y);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=sx+dx,y=sy+dy;if(x>=0&&x<game.canvas.width&&y>=0&&y<game.canvas.height)result.add(y*game.canvas.width+x);}
     }
     return result;
    }
    game.events.on('postrender',()=>{
     if(!window.__railRendering)return;
     const e=s.encounter,m=e.pressure.magnetic,now=e.clock,flights=m.flights,camera=s.cameras.main,effects=s.magneticPresentation.effects,tags=[];
     for(const f of flights){
      const phase=f.phase,key=f.id+':'+f.b.id+':'+phase;if(!arrived.has(key))arrived.set(key,now);
      if(phase==='home-windup')for(const mark of [0,.5,1]){const chargeKey=f.id+':'+f.b.id+':charge:'+mark;if((now-f.at)/400>=mark&&!seen.has(chargeKey))tags.push(chargeKey);}
      if(['gather','array','lock','shot','home-windup','home'].includes(phase)&&now-arrived.get(key)>=80&&!seen.has(key))tags.push(key);
      const hit=window.__railEvents.find(v=>v.type==='hit'&&v.target==='player'&&v.castId===f.id&&v.crateId===f.b.id),fire=window.__railEvents.find(v=>v.type==='fire'&&v.castId===f.id&&v.crateId===f.b.id),hitKey=f.id+':'+f.b.id+':after-player-hit';
      if(hit&&fire&&f.playerHit&&phase==='shot'&&(f.b.x+f.b.w/2-hit.x)*fire.dx+(f.b.y+f.b.h/2-hit.y)*fire.dy>=200&&!seen.has(hitKey))tags.push(hitKey);
     }
     for(const event of window.__railEvents.filter(v=>v.type==='hit'&&v.target==='range-end')){const key=event.castId+':'+event.crateId+':range-end';if(!seen.has(key))tags.push(key);}
     for(const [id,field]of effects.fields){const age=now-field.at;for(const mark of [100,350,650]){const key=id+':field:'+mark;if(field.sprite?.active&&age>=mark&&!seen.has(key))tags.push(key);}}
     if(!tags.length)return;for(const key of tags)seen.add(key);
     const canvas=document.createElement('canvas');canvas.width=game.canvas.width;canvas.height=game.canvas.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(game.canvas,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     const rows=flights.map(f=>{const entry=effects.cargo.get(f.id)?.get(f.b.id),parts=entry?.wrapParts??(entry?.wrap?[entry.wrap]:[]);return {f,entry,parts,masks:parts.map(o=>mask(o,camera))};});
     const owner=new Map();for(const row of rows)for(const part of row.masks)for(const point of part){if(!owner.has(point))owner.set(point,new Set());owner.get(point).add(row.f.b.id);}
     const visuals=rows.map(({f,entry,parts,masks})=>({castId:f.id,crateId:f.b.id,mode:f.phase,playerHit:!!f.playerHit,x:f.b.x+f.b.w/2,y:f.b.y+f.b.h/2,w:f.b.w,h:f.b.h,supported:effects.supported(f.b),sprite:sprite(f.b.sprite),body:sprite(entry?.body),wrapParts:parts.map((o,i)=>{let count=0,maskPixels=0,shared=0;for(const point of masks[i]){if(owner.get(point).size>1){shared++;continue;}maskPixels++;const p=point*4;if(purple(pixels[p],pixels[p+1],pixels[p+2]))count++;}return {...sprite(o),purplePixels:count,maskPixels,sharedMaskPixels:shared};})}));
     const fields=[...effects.fields].map(([castId,f])=>{let count=0,gray=0;for(const point of mask(f.sprite,camera)){if(owner.has(point))continue;const p=point*4,r=pixels[p],g=pixels[p+1],b=pixels[p+2];if(purple(r,g,b))count++;if(Math.max(r,g,b)-Math.min(r,g,b)<20&&r>50)gray++;}return {castId,age:now-f.at,...sprite(f.sprite),purplePixels:count,grayPixels:gray};});
     const departures=[...effects.departures.values()].flat().map(d=>({animation:d.animation,age:now-d.at,...sprite(d.sprite)}));
     const arcSprites=s.children.list.filter(o=>o.active&&o.visible&&o.alpha>0&&/magnetic|departure|dust|spark|shock|field|arc/i.test(o.texture?.key||'')).map(sprite);
     window.__railRenderCaptures.push({tags,at:now,frame:game.loop.frame,camera:{scrollX:camera.scrollX,scrollY:camera.scrollY,zoom:camera.zoom,x:camera.x,y:camera.y},boss:{...s.boss.body.center},player:{...s.player.body.center},stage:m.action?.stage,visuals,fields,departures,arcSprites,events:window.__railEvents.slice(),png:canvas.toDataURL('image/png')});
    });
    window.__railRendering=true;
   });
  }
  async function saveRenderedFrames(label){
   const captures=await page.evaluate(()=>window.__railRenderCaptures),records=[];
   for(let i=0;i<captures.length;i++){const capture=captures[i],file=`${label}-${String(i+1).padStart(2,'0')}-${capture.tags[0].replace(/[^a-zA-Z0-9-]/g,'_')}.png`;fs.writeFileSync(path.join(out,file),Buffer.from(capture.png.split(',')[1],'base64'));delete capture.png;records.push({...capture,file});}
   fs.writeFileSync(path.join(out,label+'-rendered-frames.json'),JSON.stringify(records,null,2));return records;
  }
  async function visualScenario(label,fixture){
   await fresh(fixture);await observeRenderedFrames();const start=await cast();
   await wait(()=>window.__railRenderCaptures.some(c=>c.tags.some(t=>t.endsWith(':field:650'))));
   report[label+'Gather']=await saveRenderedFrames(label+'-gather');console.log('Captured '+label+' real gather field and each crate');
   if(visualDiagnosis){report[label]={cast:start,captures:report[label+'Gather'],diagnostic:true};return;}
   await ended();await frames(2);report[label]={cast:start,captures:await saveRenderedFrames(label),state:await state()};
   const captures=report[label].captures;
   const purpleModes=new Set(['gather','array','lock','shot','home-windup','home']);
   for(const capture of captures)for(const row of capture.visuals.filter(v=>purpleModes.has(v.mode))){
    assert(row.supported&&row.wrapParts.length,`${label} crate ${row.crateId}: every actual magnetic crate has an adapted purple layer`);
    for(const part of row.wrapParts){assert(part.active&&part.visible&&part.alpha>0,`${label} crate ${row.crateId}: all purple parts persist through ${row.mode}`);assert(part.depth>=454,`${label} crate ${row.crateId}: purple parts use the foreground depth`);assert.equal(part.scaleX,25/12);assert.equal(part.scaleY,25/12);assert(Math.hypot(part.x-row.x,part.y-row.y)<.1,`${label} crate ${row.crateId}: every purple part follows its physical centre`);}
   }
   for(const id of start.crates)for(const phase of ['gather','lock','shot']){
    const rows=captures.flatMap(c=>c.visuals.filter(v=>v.crateId===id&&v.mode===phase));
    assert(rows.length,`${label} crate ${id}: actual ${phase} render observed`);
    // A native four-pixel repeat can contain fewer than64 opaque pixels in total.
    // Require visible purple from each piece relative to its actual rendered ink.
    assert(rows.some(v=>v.supported&&v.wrapParts.length&&v.wrapParts.every(p=>p.active&&p.visible&&p.alpha>0&&p.maskPixels>0&&p.purplePixels>=Math.min(64,Math.ceil(p.maskPixels*.25)))&&v.wrapParts.reduce((n,p)=>n+p.purplePixels,0)>=128),`${label} crate ${id}: all ${phase} wrap parts produce purple screen pixels`);
   }
   assert(captures.some(c=>c.fields.some(f=>f.purplePixels>=128)),label+' actual gather field is purple');
   const events=report[label].state.events;
   for(const id of start.crates){
    assert(events.some(e=>e.type==='fire'&&e.crateId===id),`${label} crate ${id}: actual release occurred`);
    assert(events.some(e=>e.type==='hit'&&e.target==='range-end'&&e.crateId===id),`${label} crate ${id}: flight reaches its actual range endpoint`);
    const terminal=captures.find(c=>c.tags.some(t=>t.endsWith(':'+id+':range-end'))),row=terminal?.visuals.find(v=>v.crateId===id);
    assert(terminal&&(!row||row.mode==='drop'&&!row.wrapParts.length),`${label} crate ${id}: purple is cleared at range-end`);
    const hits=events.filter(e=>e.type==='hit'&&e.target==='player'&&e.crateId===id);
    assert(hits.length<=1,`${label} crate ${id}: pierces player only once`);
    if(hits.length){const after=captures.find(c=>c.tags.some(t=>t.endsWith(':'+id+':after-player-hit'))),f=after?.visuals.find(v=>v.crateId===id);assert(f?.mode==='shot'&&f.playerHit&&f.wrapParts.length&&f.wrapParts.every(p=>p.maskPixels>0&&p.purplePixels>=Math.min(64,Math.ceil(p.maskPixels*.25)))&&f.wrapParts.reduce((n,p)=>n+p.purplePixels,0)>=128,`${label} crate ${id}: after crossing the player by 200, every purple part is still visibly rendered`);}
   }
   assert(events.some(e=>e.type==='hit'&&e.target==='player'),label+' includes natural player collision, not a damage fixture');
   assert(report[label].state.logs.filter(e=>e.kind==='magnetic-player-hit').reduce((n,e)=>n+e.amount,0)<=480,label+' retains the shared damage budget');
   stationary(report[label].state,start.boss);
  }
  await step('rendered-east-Cargo-123-and-mixed-flight',()=>visualScenario('east',{playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5}));
  await step('rendered-west-Cargo-84-and-mixed-flight',()=>visualScenario('west',{playerX:4800,feet:6016,bossX:5400,bossFeet:5980}));
  await step('rendered-real-hit-protection-until-last-array-release',async()=>{
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5});
   report.inventory=await page.evaluate(()=>window.__railInventory);
   assert(report.inventory.length>0&&report.inventory.every(b=>b.supported),'Every currently eligible Cargo crate has a supported purple layer');
   report.inventoryTypes=new Set(report.inventory.map(b=>b.texture+':'+b.w+'x'+b.h)).size;
   await observeRenderedFrames();const start=await cast();await mag();
   const selection=await page.evaluate(()=>window.__railHomeCandidates[0]);assert(selection&&selection.selected.length,'A real array hit selects distant tracking crates');
   assert.deepEqual(selection.selected,selection.candidates.filter(b=>b.distance>=300).reverse().slice(0,4).map(b=>b.id),'Real tracking selection uses the farthest eligible crates in the 300–900 range');
   await wait(()=>{const m=window.__acceptance.scene().encounter.pressure.magnetic;return m.flights.some(f=>f.phase==='home');});
   const started=await page.evaluate(()=>{const m=window.__acceptance.scene().encounter.pressure.magnetic;return {until:m.magnetized.until,launchedAt:m.magnetized.launchedAt};});
   assert(Math.abs(started.until-started.launchedAt-3000)<1e-6,'Protection warning does not consume the tracking lifetime');
   await page.screenshot({path:path.join(out,'protected-pursuit-launched.png')});await ended();
   const finished=await state(),fires=finished.events.filter(e=>e.type==='fire'),last=Math.max(...fires.map(e=>e.at));assert.equal(fires.length,start.count);
   assert(started.launchedAt>=last,'Tracking launches only after the final real array release');
   for(const sample of finished.samples.filter(s=>s.at<last))assert(!sample.flights.some(f=>f.mode==='home'),'No tracking flight can overlap the unfinished array volley');
   assert(!finished.logs.some(e=>e.kind==='magnetic-player-hit'&&e.home&&e.at<last),'No tracking damage during protected volley');
   const captures=await saveRenderedFrames('protected-pursuit');
   for(const id of selection.selected){
    const warnings=finished.samples.flatMap(s=>s.flights.filter(f=>f.crateId===id&&f.mode==='home-windup').map(f=>({...f,at:s.at})));assert(warnings.length>=2,'Tracking crate has observable shaking warning');
    assert(warnings.some(f=>f.windupProgress<.5)&&warnings.some(f=>f.windupProgress===1),'Warning progresses from small to full before release');
    const event=finished.events.find(e=>e.type==='home'&&e.crateId===id),offsets=warnings.map(f=>Math.hypot(f.x-event.x,f.y-event.y));assert(Math.max(...offsets)>7,'Late warning visibly shakes more than the initial small amplitude');
    const images=captures.filter(c=>c.tags.some(t=>t.includes(':'+id+':charge:'))),alphas=images.flatMap(c=>c.visuals.filter(v=>v.crateId===id).flatMap(v=>v.wrapParts.map(p=>p.alpha)));
    assert(alphas.some(a=>a<.4)&&alphas.some(a=>a>.8),'Real rendered purple layer visibly fades in rather than popping on');
   }
   report.protection={selection,started,lastArrayFire:last,state:finished,captures};stationary(finished,start.boss);
  });
  await step('gather-array-full-cast-and-real-hit-home',async()=>{
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5});report.fullClip={start:(Date.now()-videoStart)/1000};report.cast=await cast();assert.equal(report.cast.count,5);await wait(()=>window.__railEvents.some(e=>e.type==='lock'));
   await page.screenshot({path:path.join(out,'array-lock.png')});await mag();
   await wait(()=>window.__acceptance.scene().encounter.pressure.magnetic.flights.some(f=>f.phase==='home'));
   await page.screenshot({path:path.join(out,'magnetized-home.png')});await ended();report.fullClip.end=(Date.now()-videoStart)/1000;report.full=await state();stationary(report.full,report.cast.boss);
   assert.equal(report.full.events.filter(e=>e.type==='magnetize').length,1);assert(report.full.events.some(e=>e.type==='home'));assert(report.full.logs.some(e=>e.kind==='magnetic-player-hit'&&e.amount===120));
   const locks=report.full.events.filter(e=>e.type==='lock'),fires=report.full.events.filter(e=>e.type==='fire');assert.equal(fires.length,report.cast.count);
   for(const fire of fires){assert(fire.at-locks.find(l=>l.crateId===fire.crateId).at>=600);assert.equal(fire.speed,3200);}
   const damage=report.full.logs.filter(e=>e.kind==='magnetic-player-hit').reduce((n,e)=>n+e.amount,0);assert(damage<=480);assert(report.full.hp>1500);
   assert(report.full.events.some(e=>e.type==='end'&&e.reason==='complete'));
   const playerHits=report.full.events.filter(e=>e.type==='hit'&&e.target==='player');assert.equal(new Set(playerHits.map(e=>e.castId+':'+e.crateId)).size,playerHits.length,'Every array/tracking crate attempts player damage at most once');
  });
  await step('natural-hit-continues-visible-flight-without-repeat-damage',async()=>{
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5});await cast();
   await wait(()=>window.__railEvents.some(e=>e.type==='hit'&&e.target==='player'));
   const first=await state(),hit=first.events.find(e=>e.type==='hit'&&e.target==='player'),fire=first.events.find(e=>e.type==='fire'&&e.crateId===hit.crateId);
   assert(fire,'The hit follows an actual array release');
   await wait(({hit,fire})=>window.__railSamples.some(sample=>sample.at>hit.at&&sample.flights.some(f=>f.crateId===hit.crateId&&f.playerHit&&f.mode==='shot'&&(f.x-hit.x)*fire.dx+(f.y-hit.y)*fire.dy>=200)),{hit,fire},3000);
   report.passThrough=await state();
   const observed=report.passThrough.samples.find(sample=>sample.at>hit.at&&sample.flights.some(f=>f.crateId===hit.crateId&&f.playerHit&&f.mode==='shot'&&(f.x-hit.x)*fire.dx+(f.y-hit.y)*fire.dy>=200));
   const flight=observed.flights.find(f=>f.crateId===hit.crateId),visual=observed.visuals.find(v=>v.crateId===hit.crateId&&v.castId===hit.castId);
   assert(visual?.sprite?.active&&visual.sprite.visible&&visual.sprite.alpha>0,'The real crate remains visible after damaging the player');
   assert(visual.wrap?.active&&visual.wrap.visible,'Its approved purple wrap stays active after a nonterminal player hit');
   assert(Math.hypot(visual.wrap.x-flight.x,visual.wrap.y-flight.y)<.1,'Purple wrap follows the authoritative crate centre after hit');
   const distance=(flight.x-hit.x)*fire.dx+(flight.y-hit.y)*fire.dy;
   report.passThroughEvidence={hit,fire,flight,visual,observedAt:observed.at,distance};
   await page.screenshot({path:path.join(out,'crate-after-real-player-hit.png')});
   await ended();const finished=await state();
   assert.equal(finished.events.filter(e=>e.type==='hit'&&e.target==='player'&&e.castId===hit.castId&&e.crateId===hit.crateId).length,1,'A piercing crate cannot hit the same player twice');
   assert.equal(finished.logs.filter(e=>e.kind==='magnetic-player-hit'&&e.castId===hit.castId&&e.crate===hit.crateId).length,1,'There is only one damage attempt for that crate');
   assert(finished.samples.some(s=>s.field.some(f=>f.active)),'The release uses the integrated Boss magnetic field');
   assert(finished.samples.some(s=>s.lockWarnings.some(w=>w.phase==='lock'&&w.body>0)),'The existing orange-red lock material is present in a real cast');
   const damage=finished.logs.filter(e=>e.kind==='magnetic-player-hit').reduce((sum,e)=>sum+e.amount,0);assert(damage<=480,'Continuation retains the shared per-cast damage budget');
   assert(finished.samples.some(s=>s.mech?.active&&s.mech.visible&&s.mech.sheet==='hover-gather'&&s.mech.scale===25/6&&!s.bossVisible),'The approved blue gather actor actually renders at its locked scale');
   assert(finished.samples.some(s=>s.mech?.active&&s.mech.sheet?.startsWith('fire-')),'Sequential real fire events render the directional push/recoil artwork');
   assert(finished.samples.some(s=>s.mech?.active&&s.mech.sheet?.startsWith('recover-')),'The cast has its delivered recovery frames');
   assert(!finished.mechActive&&finished.bossVisible,'Ending the cast releases the blue actor and restores Boss visibility');
   report.passThroughFinished=finished;
  });
  await step('actual-Q-immediately-clears-magnetize',async()=>{
   await fresh();await cast();await mag();const before=await state();await blink();await frames(2);report.blink=await state();
   assert(report.blink.events.some(e=>e.type==='demagnetize'&&e.reason==='blink'));assert.equal(report.blink.presentation.magnetized,null);assert(!report.blink.presentation.crates.some(f=>['home','home-windup'].includes(f.mode)));assert(report.blink.samples.some(s=>s.blink));const demag=report.blink.events.find(e=>e.type==='demagnetize'&&e.reason==='blink'),sample=report.blink.samples.find(s=>s.blink&&s.at>=before.clock);assert(sample&&Math.abs(demag.at-sample.at)<51,'Cleared on actual Blink frame');await ended();
  });
  await step('actual-F-reflects-crate-and-hits-Boss',async()=>{
   // The returned trajectory shares 2400 range with the incoming shot. Keep the
   // real exposed Boss close enough for a legitimate reflected hit.
   await fresh({playerX:9350,feet:4224,bossX:8250,bossFeet:5162.5});await cast();await shot();
   await wait(()=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic,p=s.player.body;return m.flights.some(f=>f.phase==='shot'&&window.__railSweep(f.b.values,f.vx*.18,f.vy*.18,[p.left,p.top,p.width,p.height])!==null);});
   await tap('f');await wait(()=>window.__railEvents.some(e=>e.type==='reflect'));await wait(()=>window.__railEvents.some(e=>e.type==='reflect-hit'));report.reflect=await state();assert(!report.reflect.events.slice(0,report.reflect.events.findIndex(e=>e.type==='reflect')+1).some(e=>e.type==='magnetize'));
   assert(report.reflect.logs.some(e=>e.kind==='magnetic-boss-hit'));await page.screenshot({path:path.join(out,'parry-reflect-boss.png')});await ended();
  });
  await step('real-A-Cargo-exit-cancels-future-shots',async()=>{
   await fresh({playerX:3280,feet:6272,bossX:3800,bossFeet:5980});const start=await cast();await hold('a',()=>window.__acceptance.read().x<3210);await frames(6);report.exit=await state();assert.equal(report.exit.presentation.castId,null);assert.equal(report.exit.readyAt,start.readyAt);assert.equal(report.exit.events.filter(e=>e.type==='fire').length,0);assert(report.exit.events.some(e=>e.type==='end'&&e.reason==='cancel'));await frames(70);assert.equal((await state()).events.filter(e=>e.type==='fire').length,0);
  });
  await step('real-double-Dash-and-Space-dodge-entire-volley',async()=>{
   await fresh({playerX:9498,feet:4176,bossX:8250,bossFeet:4500});await wait(()=>{const p=window.__acceptance.scene().player.body;return (p.blocked.down||p.touching.down)&&Math.abs(p.bottom-4176)<2;},null,2000);const start=await cast(null,2);assert.equal(start.count,2,'Declared short-volley fixture uses two actual eligible crates');await shot();await page.keyboard.down('Space');await wait(()=>{const p=window.__acceptance.scene().player.body;return p.velocity.y<0&&p.bottom<4090;},null,2000);await page.keyboard.down('d');await frames(2);await page.keyboard.up('d');await frames(2);await page.keyboard.down('d');await page.keyboard.up('Space');try{await wait(()=>window.__railSamples.some(s=>s.dash)&&!window.__acceptance.scene().playerController.directionalDash.isDashing);await tap('Space');await wait(()=>window.__railEvents.filter(e=>e.type==='fire').length>=2);await blink();await ended();}finally{await page.keyboard.up('d');}report.dodge=await state();assert(report.dodge.samples.some(s=>s.dash),'Actual double-tap Dash');assert.equal(report.dodge.events.filter(e=>e.type==='fire').length,start.count);assert.equal(report.dodge.events.filter(e=>e.type==='hit'&&e.target==='player').length,0);assert.equal(report.dodge.events.filter(e=>e.type==='magnetize').length,0);

  });
  await step('terrain-cover-cannot-stop-real-hit',async()=>{
   await fresh({playerX:4800,feet:6016,bossX:5400,bossFeet:5980});await cast();await mag();report.wall=await state();assert(report.wall.events.some(e=>e.type==='hit'&&e.target==='player'&&report.wall.crossings.some(c=>c.crateId===e.crateId&&c.at<=e.at)),'Actual flying body crossed existing terrain before actual player hit');assert(report.wall.logs.some(e=>e.kind==='magnetic-player-hit'&&e.amount===120));await ended();
  });
  await step('real-movement-guides-tracking-crate-into-Boss',async()=>{
   await fresh({playerX:7100,feet:5760,bossX:6890,bossFeet:5980});const start=await cast(null,2);assert.equal(start.count,2,'Guidance fixture selects two real nearby crates rather than historical array IDs');await mag();const before=await read();await page.keyboard.down('a');try{await wait(x=>window.__acceptance.read().x<x-60,before.x,3000);await wait(()=>window.__railEvents.some(e=>e.type==='reflect-hit'),null,4000);}finally{await page.keyboard.up('a');}report.guide=await state();assert(report.guide.events.some(e=>e.type==='reflect-hit')&&!report.guide.events.some(e=>e.type==='reflect'),'Unreflected tracking crate strikes exposed Boss');assert(report.guide.logs.some(e=>e.kind==='environment-energy-hit'&&e.reflected===false));await ended();

  });
  await step('rage-six-crates-350ms-interval-400ms-lock',async()=>{
   await fresh({rage:true,bossX:8250,bossFeet:5162.5,playerX:9350,feet:4224});const start=await cast();await ended();report.rage=await state();assert.equal(start.count,6);assert.equal(start.lockMs,400);const locks=report.rage.events.filter(e=>e.type==='lock');assert.equal(locks.length,6);for(let i=1;i<locks.length;i++)assert(Math.abs(locks[i].at-locks[i-1].at-350)<55);stationary(report.rage,start.boss);assert(report.rage.hp>1500);
  });
  await step('map-pause-freezes-gather-and-R-clears-flights',async()=>{
   await fresh();await cast();const expected=await page.evaluate(()=>window.__acceptance.scene().encounter.pressure.magnetic.flights.map(f=>({id:f.b.id,...f.original,w:f.b.w,h:f.b.h,hp:f.b.hp})));
   await tap('m');const before=await state();await frames(20);const after=await state();assert.equal(after.clock,before.clock);assert.deepEqual(after.presentation,before.presentation);await tap('m');await tap('r');await wait(()=>window.__acceptance.read().ready&&window.__acceptance.read().inspection);
   report.retry=await page.evaluate(expected=>{const s=window.__acceptance.scene(),m=s.encounter.pressure.magnetic;return {action:!!m.action,flights:m.flights.length,magnetized:!!m.magnetized,locked:s.crateSprites.filter(b=>b.magneticLocked||b.anchorFlying).map(b=>b.id),mech:!!s.magneticPresentation.effects.mech.cast,crates:expected.map(original=>{const b=s.crateSprites.find(b=>b.id===original.id);return b?{id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,hp:b.hp}:null;})};},expected);
   assert.equal(report.retry.action,false);assert.equal(report.retry.flights,0);assert.equal(report.retry.magnetized,false);assert.deepEqual(report.retry.locked,[]);assert.equal(report.retry.mech,false,'Retry removes the previous blue display actor');
   assert.deepEqual(report.retry.crates,expected,'Retry restores every gathered real crate to its observed original geometry and HP');
  });
  report.status='PASS';
 }catch(error){
  report.failedStep=current;report.failure=error.stack||String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
  if(page){
   try{report.failureState=await read();report.failureRail=await page.evaluate(()=>({events:window.__railEvents,samples:window.__railSamples,logs:window.__acceptance.scene().encounter.audit,view:window.__acceptance.scene().encounter.canBossAttack()}));}catch(e){report.stateReadError=String(e);}
   // Boot failures may have no hook; still preserve the visible error panel.
   try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}
  }
 }
 finally{
  if(context)try{await context.tracing.stop({path:path.join(out,'trace.zip')});}catch(e){report.traceError=String(e);}
  if(recordVideo&&page)videoFile=page.video()?.path();if(context)await context.close();if(videoFile)report.video=await videoFile;if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
  if(report.fullClip?.end&&report.video){
   try{
    const cache=path.join(process.env.LOCALAPPDATA||'','ms-playwright'),encoder=process.env.FFMPEG_PATH||path.join(cache,fs.readdirSync(cache).filter(n=>/^ffmpeg-\d+$/.test(n)).sort((a,b)=>Number(b.split('-')[1])-Number(a.split('-')[1]))[0],'ffmpeg-win64.exe');
    report.fullVideo=path.join(out,'full-cast.webm');report.slowVideo=path.join(out,'full-cast-quarter-speed.webm');
    const input=['-hide_banner','-loglevel','error','-y','-ss',String(report.fullClip.start),'-i',report.video,'-t',String(report.fullClip.end-report.fullClip.start),'-an'];
    execFileSync(encoder,[...input,'-c:v','libvpx','-b:v','2M',report.fullVideo],{stdio:'pipe'});
    execFileSync(encoder,['-hide_banner','-loglevel','error','-y','-itsscale','4','-i',report.fullVideo,'-an','-c:v','copy',report.slowVideo],{stdio:'pipe'});
   }catch(error){report.videoError=String(error);report.status='FAIL';report.failedStep??='record-full-and-quarter-speed';process.exitCode=1;console.error('FAIL video export: '+error.message);}
  }
  report.finished=new Date().toISOString();write();console.log(report.status+' '+report.testKind+(report.selection.only||report.selection.skip||visualDiagnosis?' (diagnostic selection)':'')+(report.failedStep?': '+report.failedStep:''));console.log('Evidence: '+out);
 }
})();
