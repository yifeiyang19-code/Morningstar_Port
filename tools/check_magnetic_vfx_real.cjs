const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createRequire}=require('node:module'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const base=process.env.VFX_PREVIEW_URL||'http://127.0.0.1:8004';
const out=path.resolve('artifacts/vfx/magnetic-real');fs.mkdirSync(out,{recursive:true});
const report={scope:'Real FullPortMagnetic casts and events; fixture positioning and isolated AI, real D/A/M/R. Approved field and blue native-size envelope/terrain body/departure art; nine colour/native-size sheets; not new mech, launch-speed approval or complete-skill visual approval.',status:'FAIL',checks:[],errors:[],sourceHashes:Object.fromEntries(['src/Scenes/FullPortScene.js','src/Systems/full-port/FullPortMagnetic.js','src/Systems/vfx/MagneticPresentation.js','src/Systems/vfx/MagneticEffects.js','assets/vfx/skills/rail-tether/manifest.json'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]))};
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});let page;try{
 page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 page.on('pageerror',e=>report.errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
 // Serve this exact checkout through the existing 8004 origin, like acceptance's source snapshot.
 // No preview process is stopped and no file in another checkout is changed.
 await page.route('**/*',async r=>{
  const url=new URL(r.request().url());if(url.origin!==new URL(base).origin)return r.continue();
  let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(file===root)file=path.join(root,'index.html');
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:'Missing test snapshot file'});
  let body=fs.readFileSync(file);if(file===path.join(root,'src/main.js')){const text=body.toString('utf8'),marker='new Phaser.Game(config);';assert.equal(text.split(marker).length,2);body=text.replace(marker,'window.__g=new Phaser.Game(config);');}
  const types={'.js':'text/javascript','.json':'application/json','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav','.mp3':'audio/mpeg'};
  await r.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body,headers:{'Cache-Control':'no-store'}});
 });
 const wait=(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'});
 async function fresh({playerX=9350,feet=4224,bossX=8250,bossFeet=5162.5}={}) {
  await page.goto(base+'/?scene=rework&area=cargo');await wait(()=>window.__g?.scene.getScene('FullPortScene')?.ready,null,60000);
  await page.evaluate(({playerX,feet,bossX,bossFeet})=>{
   const s=window.__g.scene.getScene('FullPortScene'),e=s.encounter;
   // Explicit position/AI fixture only; no replacement of core state, event, time, collision or damage logic.
   s.place(s.player,playerX,feet);s.place(s.boss,bossX,bossFeet);s.bossTraversal.phasing=false;
   e.nextAttack=Infinity;e.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);
   window.__realEvents=[];window.__fieldFrames=[];window.__cargoFrames=[];window.__cargoErrors=[];window.__gatherCount=0;
   const owned=[];for(const type of ['gather','lock','fire','hit','magnetize','home','demagnetize','reflect','reflect-hit','end']){const event='magnetic-'+type,handler=p=>window.__realEvents.push({type,at:e.clock,p:JSON.parse(JSON.stringify(p))});s.events.on(event,handler);owned.push([event,handler]);}
   const gathered=p=>{window.__gatherCount++;window.__realCast=p.castId;window.__realField=s.magneticPresentation.effects.fields.get(p.castId).sprite;};s.events.on('magnetic-gather',gathered);owned.push(['magnetic-gather',gathered]);
   const audit=()=>{
    const field=window.__realField;if(field?.active){const center=s.boss.getCenter();window.__fieldFrames.push({at:e.clock,frame:Number(field.frame.name),x:field.x,y:field.y,center:{x:center.x,y:center.y}});}
    const view=s.magneticPresentation;
    for(const c of view.casts.values())for(const crate of c.crates.values()){
     const b=s.crateSprites.find(b=>b.id===crate.crateId),entry=view.effects.cargo.get(c.id)?.get(crate.crateId);
     if(!b)continue;
     const supported=view.effects.supported(b),purple=supported&&['gather','array','lock','shot'].includes(crate.mode),wrap=entry?.wrap,body=entry?.body;
     if(!!wrap?.active!==purple||!!body?.active!==purple)window.__cargoErrors.push({at:e.clock,crateId:crate.crateId,mode:crate.mode,supported,wrap:!!wrap?.active,body:!!body?.active});
     if(wrap?.active&&(Math.hypot(wrap.x-crate.x,wrap.y-crate.y)>.01||wrap.scaleX!==25/12||wrap.scaleY!==25/12))window.__cargoErrors.push({at:e.clock,error:'wrap registration'});
     if(body?.active&&(Math.hypot(body.x-crate.x,body.y-crate.y)>.01||body.visible!==view.effects.obstructed(b,crate)))window.__cargoErrors.push({at:e.clock,error:'terrain body registration or visibility'});
     window.__cargoFrames.push({at:e.clock,crateId:crate.crateId,mode:crate.mode,supported,wrap:!!wrap?.active,bodyVisible:!!body?.visible,frame:wrap?.frame.name,ended:c.ended});
    }
   };s.events.on('postupdate',audit);owned.push(['postupdate',audit]);s.events.once('shutdown',()=>{for(const [name,handler]of owned)s.events.off(name,handler);});
  },{playerX,feet,bossX,bossFeet});
  await page.locator('[data-combat]').click();await page.evaluate(()=>window.__g.scene.getScene('FullPortScene').panel.style.display='none');
 }
 async function cast() {
  return page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),m=s.encounter.pressure.magnetic;m.readyAt=0;
   if(!m.choose()||!m.start())throw Error('Real selector could not start the cast');
   return {castId:m.action.id,at:m.action.at,count:m.action.entries.length,clock:s.encounter.clock};});
 }
 async function mapKey(open){await page.keyboard.up('m');const frame=await page.evaluate(()=>window.__g.loop.frame);await wait(frame=>window.__g.loop.frame>=frame+2,frame,5000);await page.keyboard.down('m');try{await wait(open=>window.__g.scene.getScene('FullPortScene').overviewOpen===open,open,5000);}finally{await page.keyboard.up('m');}const released=await page.evaluate(()=>window.__g.loop.frame);await wait(frame=>window.__g.loop.frame>=frame+2,released,5000);}
 const state=()=>page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),v=s.magneticPresentation,id=window.__realCast,c=v.casts.get(id),f=window.__realField,center=s.boss.getCenter();return{clock:s.encounter.clock,overview:s.overviewOpen,x:s.player.body.center.x,core:s.encounter.pressure.magnetic.presentationState(),castCount:v.casts.size,objects:c?.objects.filter(o=>o.active).length||0,field:f?{active:!!f.active,frame:Number(f.frame?.name),x:f.x,y:f.y,center:{x:center.x,y:center.y},scale:f.scaleX,depth:f.depth}:null,crates:c?[...c.crates.values()].map(b=>({crateId:b.crateId,mode:b.mode,x:b.x,y:b.y})):[],magnetized:!!c?.magnetized,ended:c?.ended,gathers:window.__gatherCount,events:window.__realEvents,frames:window.__fieldFrames,cargoErrors:window.__cargoErrors,cargoFrames:window.__cargoFrames,missingTypes:[...v.effects.missingCrateTypes],textures:s.textures.getTextureKeys().filter(k=>k.startsWith('vfx-package:skill.rail-tether:')),canvas:[s.scale.width,s.scale.height],zoom:s.cameras.main.zoom};});
 await fresh();report.cast=await cast();assert.equal(report.cast.count,5);
 await mapKey(true);const paused=await state();assert(paused.field.active);await page.waitForTimeout(350);const after=await state();assert.equal(after.clock,paused.clock);assert.deepEqual(after.core,paused.core);assert.deepEqual(after.field,paused.field);report.checks.push({name:'real gather M freezes field and authoritative crate state',clock:paused.clock,frame:paused.field.frame});
 await mapKey(false);const startX=(await state()).x;await page.keyboard.down('d');await page.waitForTimeout(130);await page.keyboard.up('d');
 const visible=await state();assert(visible.x-startX>5);assert(visible.field.active);assert.equal(visible.field.scale,25/12);assert.deepEqual(visible.canvas,[1920,1080]);assert.equal(visible.zoom,.48);assert.equal(visible.gathers,1);assert(visible.objects>1);assert.deepEqual(visible.textures.sort(),JSON.parse(fs.readFileSync(path.join(root,'assets/vfx/skills/rail-tether/manifest.json'))).sheets.map(s=>'vfx-package:skill.rail-tether:'+s.id).sort());assert.deepEqual(visible.cargoErrors,[]);assert(Math.hypot(visible.field.x-visible.field.center.x,visible.field.y-visible.field.center.y)<.01);
 await page.locator('canvas').first().screenshot({path:path.join(out,'real-gather-full-cast.png')});report.visible=visible;report.checks.push({name:'real gather visual centre, fifteen authorized sheets, crate registration and actual D',movement:visible.x-startX});
 await wait(()=>window.__g.scene.getScene('FullPortScene').encounter.pressure.magnetic.action?.stage==='volley');
 const volley=await state();assert(!volley.field.active);assert(volley.objects>0);assert.deepEqual(volley.cargoErrors,[]);assert.equal(volley.gathers,1);assert(volley.clock-report.cast.at>=800);assert.deepEqual([...new Set(volley.frames.map(f=>f.frame))].sort(),[0,1,2,3,4,5,6,7]);assert(volley.frames.every(f=>Math.hypot(f.x-f.center.x,f.y-f.center.y)<.01));report.checks.push({name:'all eight real-clock frames then 800ms expiry without affecting the real volley'});
 await wait(()=>window.__realEvents.some(e=>e.type==='end'&&e.p.reason==='complete'));
 const ended=await state();assert.equal(ended.events.filter(e=>e.type==='fire').length,5);assert.deepEqual(ended.cargoErrors,[]);assert.equal(ended.objects,ended.core.crates.filter(b=>['gather','array','lock','shot'].includes(b.mode)&&ended.cargoFrames.some(f=>f.crateId===b.crateId&&f.supported)).length*2);assert(!ended.field.active);assert.deepEqual(ended.crates,ended.core.crates.map(b=>({crateId:b.crateId,mode:b.mode,x:b.x,y:b.y})));assert.equal(ended.magnetized,!!ended.core.magnetized);report.ended=ended;report.checks.push({name:'real complete keeps core-owned flights and magnetic status with per-crate purple lifetime'});
 assert(ended.cargoFrames.some(f=>f.mode==='shot'&&f.wrap));assert(ended.cargoFrames.some(f=>f.bodyVisible));assert(!ended.cargoFrames.some(f=>!f.supported));
 report.checks.push({name:'actual blue/red/yellow crates use their approved native wrap and own terrain body across gather/array/lock/shot and terrain crossing',modes:[...new Set(ended.cargoFrames.filter(f=>f.wrap).map(f=>f.mode))],terrainFrames:ended.cargoFrames.filter(f=>f.bodyVisible).length,unadapted:ended.missingTypes});
 await fresh({playerX:9000,feet:5760,bossX:7800,bossFeet:5980});await cast();
 await wait(()=>window.__realEvents.some(e=>e.type==='fire'));
 await wait(()=>{const s=window.__g.scene.getScene('FullPortScene'),m=s.encounter.pressure.magnetic,p=s.player.body;return m.flights.some(f=>f.phase==='shot'&&Math.hypot((f.b.x+f.b.w/2)-p.center.x,(f.b.y+f.b.h/2)-p.center.y)<Math.max(f.b.w,f.b.h)/2+220);});
 await page.keyboard.down('f');await wait(()=>{const start=window.__g.loop.frame;window.__fFrame??=start;return start>=window.__fFrame+3;});await page.keyboard.up('f');
 await wait(()=>window.__realEvents.some(e=>e.type==='reflect'));
 const reflected=await state();assert.deepEqual(reflected.cargoErrors,[]);assert(reflected.cargoFrames.some(f=>f.mode==='reflect'&&!f.wrap));
 await wait(()=>window.__realEvents.some(e=>e.type==='reflect-hit'));
 const reflectHit=await state();assert.deepEqual(reflectHit.cargoErrors,[]);report.reflect=reflectHit;report.checks.push({name:'actual F reflection removes purple immediately, keeps the actual flight/record, then hits Boss without private cyan recolouring'});
 await fresh({playerX:3280,feet:6272,bossX:3800,bossFeet:5980});await cast();
 await page.keyboard.down('a');try{await wait(()=>window.__g.scene.getScene('FullPortScene').player.body.center.x<3210);}finally{await page.keyboard.up('a');}
 await wait(()=>window.__realEvents.some(e=>e.type==='end'&&e.p.reason==='cancel'));const cancelled=await state();assert(!cancelled.field.active);assert.deepEqual(cancelled.cargoErrors,[]);assert.equal(cancelled.events.filter(e=>e.type==='fire').length,0);assert(cancelled.cargoFrames.filter(f=>f.at===cancelled.clock).every(f=>!f.wrap));await wait(()=>{const s=window.__g.scene.getScene('FullPortScene');return [...s.magneticPresentation.casts.values()].every(c=>c.objects.length===0);});assert.equal((await state()).objects,0);report.cancelled=cancelled;report.checks.push({name:'real A exits Cargo during gather and clears the field on core cancel'});
 await fresh({playerX:9000,feet:5760,bossX:7800,bossFeet:5980});await cast();
 await page.evaluate(()=>{window.__oldMagnetic=window.__g.scene.getScene('FullPortScene').magneticPresentation;window.__retrySprite=window.__realField;window.__retryCargo=[...window.__oldMagnetic.casts.values()].flatMap(c=>c.objects);});
 assert((await state()).field.active);await page.keyboard.down('r');try{await wait(()=>window.__oldMagnetic.dead,null,5000);}finally{await page.keyboard.up('r');}
 await wait(()=>{const s=window.__g.scene.getScene('FullPortScene');return s.ready&&s.inspection;},null,60000);
 const clean=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),v=s.magneticPresentation;return{oldDead:window.__oldMagnetic.dead,oldObjects:window.__oldMagnetic.casts.size,oldSpriteActive:!!window.__retrySprite.active,oldCargoActive:window.__retryCargo.filter(o=>o.active).length,newCargo:v.effects.cargo.size,newCasts:v.casts.size,newFields:v.effects.fields.size,listeners:[...v.handlers.keys()].map(k=>s.events.listenerCount(k)),core:s.encounter.pressure.magnetic.presentationState()};});
 report.clean=clean;assert(clean.oldDead&&!clean.oldSpriteActive);assert.equal(clean.oldObjects,0);assert.equal(clean.oldCargoActive,0);assert.equal(clean.newCargo,0);assert.equal(clean.newCasts,0);assert.equal(clean.newFields,0);assert(clean.listeners.every(n=>n===1));assert.deepEqual(clean.core.crates,[]);assert.equal(clean.core.magnetized,null);report.checks.push({name:'actual R destroys the active field, envelopes and departure sprites and recreates ten unique subscriptions'});
 // Capture separately so the image export cannot consume the active-field R window.
 await fresh({playerX:9000,feet:5760,bossX:7800,bossFeet:5980});await cast();
 await wait(()=>{const s=window.__g.scene.getScene('FullPortScene');return s.encounter.clock-s.encounter.pressure.magnetic.action.at>=250;});
 const image=await page.evaluate(()=>new Promise(resolve=>window.__g.renderer.snapshot(img=>resolve(img.src))));
 fs.writeFileSync(path.join(out,'real-gather-field.png'),Buffer.from(image.split(',')[1],'base64'));
 assert.deepEqual(report.errors,[]);report.status='PASS';console.log('PASS real magnetic VFX integration: '+report.checks.length+' checks, real gather/full volley/A/M/R, only fifteen approved sheets');
 }catch(e){report.failure=e.stack||String(e);if(page)try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch{}throw e;
 }finally{fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2));await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
