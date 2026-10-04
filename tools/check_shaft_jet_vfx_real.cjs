const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const GROUP_REVIEW=process.argv.includes('--group');
const root=path.resolve(__dirname,'..'),out=path.join(root,GROUP_REVIEW?'artifacts/vfx/shaft-jet-group':'artifacts/vfx/shaft-jet-eruption');fs.mkdirSync(out,{recursive:true});
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const REVIEW_TIMING=Object.freeze({riseMs:90,holdMs:1200});
// One-screen review sample only. Count, spacing, height and hold duration are not gameplay approval.
const GROUP_COLUMNS=Object.freeze([{columnId:'column-1',offsetX:-420,height:750},{columnId:'column-2',offsetX:0,height:1125},{columnId:'column-3',offsetX:420,height:1500}]);
const base='http://127.0.0.1:8004',report={scope:'Visual fixture in real FullPortScene, actual D/M/R inputs. Core gameplay is NOT replaced or verified; explicit frontY fixture only drives the proposed presentation.',checks:[],errors:[]};
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});try{
page.on('pageerror',e=>report.errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
await page.route('**/src/main.js*',async route=>{const res=await route.fetch();const source=await res.text();assert.equal(source.split('new Phaser.Game(config);').length,2);await route.fulfill({response:res,body:source.replace('new Phaser.Game(config);','window.__steamGame=new Phaser.Game(config);')});});
await page.route('**/src/Scenes/FullPortScene.js*',async route=>{const res=await route.fetch();let source=await res.text();assert(source.includes('preload(){')&&source.includes('this.ready=true;'));source="import ShaftJetPresentation from '../Systems/vfx/ShaftJetPresentation.js';\n"+source.replace('preload(){','preload(){ShaftJetPresentation.preload(this);').replace('this.ready=true;','this.__steamVfx=new ShaftJetPresentation(this,{review:true});this.ready=true;');await route.fulfill({response:res,body:source});});
const wait=(fn,arg,timeout=10000)=>page.waitForFunction(fn,arg,{timeout,polling:'raf'}),frames=async n=>{const f=await page.evaluate(()=>window.__steamGame.loop.frame);await wait(({f,n})=>window.__steamGame.loop.frame>=f+n,{f,n});};
await page.goto(base+'/?scene=rework&area=west');await wait(()=>window.__steamGame?.scene.getScene('FullPortScene')?.ready,null,60000);await page.locator('[data-combat]').click();
await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');s.panel.style.display='none';s.encounter.nextAttack=Infinity;s.encounter.pressure.selectAttack=()=>false;s.bossTraversal.update=()=>s.boss.setVelocity(0,0);});await frames(8);
const snapshot=async name=>{const img=await page.evaluate(()=>new Promise(resolve=>window.__steamGame.renderer.snapshot(i=>resolve(i.src))));fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(img.split(',')[1],'base64'));};
const state=()=>page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return{clock:s.encounter.clock,x:s.player.body.center.x,overview:s.overviewOpen,objects:s.children.list.filter(o=>o.active&&o.texture?.key?.startsWith('vfx-package:common.steam:')).map(o=>({key:o.texture.key,x:o.x,y:o.y,frame:o.frame.name,alpha:o.alpha,scaleX:o.scaleX,scaleY:o.scaleY,visible:o.visible,crop:o.isCropped?{...o._crop}:null})),solids:s.arena.allRects.length,zoom:s.cameras.main.zoom,canvas:[s.scale.width,s.scale.height]};});
const start=async(height,id,group=false)=>page.evaluate(({height,id,timing,columns})=>{
  const s=window.__steamGame.scene.getScene('FullPortScene'),at=s.encounter.clock,p=s.player.body;
  const definitions=columns||[{height,offsetX:300}];
  window.__steamFixtures=definitions.map(({height,offsetX,columnId})=>({castId:id,...(columnId?{columnId}:{}),
    x:p.center.x+offsetX,width:200,bottom:p.bottom+768,top:p.bottom+768-height,
    warningMs:900,warningAt:at,at,review:true,...timing}));
  window.__steamFixture=window.__steamFixtures[0];
  for(const fixture of window.__steamFixtures)s.__steamVfx.play('shaft-jet.warning',fixture);
},{height,id,timing:REVIEW_TIMING,columns:group?GROUP_COLUMNS:null});
// Review motion only: production playback still receives each column's core-authoritative frontY.
const release=async(captureRising=false)=>page.evaluate(({captureRising})=>{
  const s=window.__steamGame.scene.getScene('FullPortScene'),fixtures=window.__steamFixtures,releasedAt=s.encounter.clock;
  window.__steamDemoFrames=new Set();window.__steamColumnFrames={};window.__steamFrontSamples=[];
  window.__steamColumnSamples={};window.__steamRiseShot=null;window.__steamRiseShotPending=false;window.__steamMaxObjects=0;
  for(const f of fixtures){
    f.releasedAt=releasedAt;f.frontY=f.bottom;f.stage='rising';f.holdAt=f.releasedAt+f.riseMs;
    const key=f.columnId||'single';window.__steamColumnFrames[key]=new Set();window.__steamColumnSamples[key]=[];
    s.__steamVfx.play('shaft-jet.fired',f);
  }
  window.__steamDrive=()=>{
    for(const f of fixtures){
      const age=s.encounter.clock-f.releasedAt,u=Math.min(1,Math.max(0,age/f.riseMs)),progress=1-(1-u)**3;
      f.frontY=f.bottom-(f.bottom-f.top)*progress;f.stage=age<f.riseMs?'rising':'holding';
      s.__steamVfx.play('shaft-jet.state',f);
      const key=f.columnId||'single',samples=window.__steamColumnSamples[key];
      if(!samples.some(sample=>sample.stage==='holding'))samples.push({age,progress,frontY:f.frontY,stage:f.stage});
      if(f.stage==='holding'){
        const record=typeof s.__steamVfx.findRecord==='function'?s.__steamVfx.findRecord(f.castId,f.columnId):s.__steamVfx.records.get(f.castId);
        for(const sprite of record?.sprites.values()||[])if(sprite.active&&sprite.visible&&sprite.texture.key.endsWith(':steam-body')){
          window.__steamDemoFrames.add(Number(sprite.frame.name));window.__steamColumnFrames[key].add(Number(sprite.frame.name));
        }
      }
    }
    window.__steamFrontSamples=window.__steamColumnSamples[fixtures[0].columnId||'single'];
    window.__steamMaxObjects=Math.max(window.__steamMaxObjects,s.__steamVfx.ownedSprites.length);
    const f=fixtures[0],age=s.encounter.clock-releasedAt;
    if(captureRising&&!window.__steamRiseShotPending&&age>0&&age<f.riseMs){
      window.__steamRiseShotPending=true;const sample={age,progress:1-(1-age/f.riseMs)**3,frontY:f.frontY,
        columns:fixtures.map(({columnId,frontY,top,bottom})=>({columnId,frontY,top,bottom}))};
      s.game.renderer.snapshot(i=>{window.__steamRiseShot={...sample,src:i.src};});
    }
  };
  const drive=window.__steamDrive;
  window.__steamStopDrive=()=>{s.events.off('postupdate',drive);s.events.off('shutdown',window.__steamStopDrive);};
  s.events.on('postupdate',drive);s.events.once('shutdown',window.__steamStopDrive);
},{captureRising});
const checkMotion=async()=>{
  const motions=await page.evaluate(()=>window.__steamFixtures.map(f=>({columnId:f.columnId,
    samples:window.__steamColumnSamples[f.columnId||'single'],top:f.top,bottom:f.bottom,riseMs:f.riseMs})));
  for(const motion of motions){
    assert.equal(motion.riseMs,90);assert(motion.samples.length>1);
    assert(motion.samples.some(p=>p.stage==='rising'&&p.progress>0&&p.progress<1),'Actual partial upward front must render for every column');
    for(let i=1;i<motion.samples.length;i++)assert(motion.samples[i].frontY<=motion.samples[i-1].frontY,'Actual front only advances upwards');
    for(const p of motion.samples){if(p.age>=motion.riseMs){assert.equal(p.frontY,motion.top);assert.equal(p.stage,'holding');}
      else{assert(p.frontY>motion.top&&p.frontY<motion.bottom);assert(p.progress>p.age/motion.riseMs,'Eruption reaches ahead of a slow linear reveal');}}
    assert.equal(motion.samples.at(-1).frontY,motion.top);
  }
  return motions.length===1?motions[0]:{groupId:await page.evaluate(()=>window.__steamFixture.castId),columns:motions};
};
const columnFrames=()=>page.evaluate(()=>Object.fromEntries(Object.entries(window.__steamColumnFrames).map(([id,frames])=>[id,[...frames].sort((a,b)=>a-b)])));
const assertAllFrames=async()=>{for(const [columnId,seen] of Object.entries(await columnFrames()))assert.deepEqual(seen,[0,1,2,3,4,5,6,7],'Every body frame must render for '+columnId);};

await start(750,'short');await frames(12);const initial=await state();assert.deepEqual(initial.canvas,[1920,1080]);assert.equal(initial.zoom,await page.evaluate(async()=> (await import('/src/Systems/CombatView.js')).COMBAT_ZOOM));assert(initial.objects.length>0);await snapshot('warning-short');
await page.keyboard.down('d');await frames(8);await page.keyboard.up('d');const moved=await state();assert(moved.x>initial.x+5);report.checks.push('actual D moves while the visual fixture is present');
await page.keyboard.down('m');await frames(3);await page.keyboard.up('m');await wait(()=>window.__steamGame.scene.getScene('FullPortScene').overviewOpen);const paused=await state();await frames(20);const still=await state();assert.equal(still.clock,paused.clock);assert.deepEqual(still.objects,paused.objects);report.checks.push('actual M freezes encounter clock and all steam sprite frames/positions/alpha');
await page.keyboard.down('m');await frames(3);await page.keyboard.up('m');await wait(()=>!window.__steamGame.scene.getScene('FullPortScene').overviewOpen);
await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');s.__steamVfx.play('shaft-jet.ended',{castId:'short',reason:'cancel'});});await frames(2);assert.equal((await state()).objects.length,0);report.checks.push('cancel clears the short-column warning');
await start(1500,'tall');await frames(20);await snapshot('warning-tall');
await release(true);
await wait(()=>window.__steamRiseShot!==null);
const riseShot=await page.evaluate(()=>window.__steamRiseShot);
assert(riseShot.age>0&&riseShot.age<REVIEW_TIMING.riseMs);
fs.writeFileSync(path.join(out,'rising-tall.png'),Buffer.from(riseShot.src.split(',')[1],'base64'));
await wait(()=>window.__steamFixture.stage==='holding');await frames(6);await snapshot('holding-tall');
report.motion=[await checkMotion()];report.checks.push('actual advancing front erupts within 90ms; rising capture is inside the real rising phase');
const active=await state();assert(active.objects.some(o=>o.key.endsWith(':steam-body')&&o.visible));assert(active.objects.every(o=>o.scaleX===25/12&&o.scaleY===25/12));assert.equal(active.solids,initial.solids);report.checks.push('750/1500 visual heights use fixed native scale; real solid-floor list is unchanged');
await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');window.__steamStopDrive?.();s.__steamVfx.play('shaft-jet.ended',{castId:'tall',reason:'complete'});});await frames(9);await snapshot('fading-tall');await frames(50);assert.equal((await state()).objects.length,0);report.checks.push('complete ends in steam fade, then destroys every owned object');
if(GROUP_REVIEW){
  await start(null,'group-check',true);await frames(6);
  const groupWarning=await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return [...s.__steamVfx.records.values()].map(r=>({castId:r.data.castId,columnId:r.data.columnId,top:r.geometry.top,bottom:r.geometry.bottom}));});
  assert.equal(groupWarning.length,3);assert.deepEqual(groupWarning.map(r=>r.columnId),GROUP_COLUMNS.map(c=>c.columnId));
  assert(groupWarning.every(r=>r.castId==='group-check'));assert.deepEqual(groupWarning.map(r=>r.bottom-r.top),[750,1125,1500]);
  report.checks.push('one shared castId retains three independent columnIds and unequal height bounds');await snapshot('warning-group');
  await release(true);await wait(()=>window.__steamRiseShot!==null);
  const rise=await page.evaluate(()=>window.__steamRiseShot);assert(rise.age>0&&rise.age<REVIEW_TIMING.riseMs);
  assert.equal(new Set(rise.columns.map(c=>c.frontY)).size,3);fs.writeFileSync(path.join(out,'rising-group.png'),Buffer.from(rise.src.split(',')[1],'base64'));
  await wait(()=>window.__steamFixtures.every(f=>f.stage==='holding'));await frames(5);await snapshot('holding-group');
  report.motion.push(await checkMotion());
  assert.deepEqual(await page.evaluate(()=>window.__steamFixtures.map(f=>f.releasedAt)),Array(3).fill(await page.evaluate(()=>window.__steamFixture.releasedAt)));
  const activeGroup=await state();assert.equal(activeGroup.solids,initial.solids);assert(activeGroup.objects.length<=180);
  assert(activeGroup.objects.every(o=>o.scaleX===25/12&&o.scaleY===25/12));report.checks.push('three columns erupt together with independent upward fronts, fixed scale and unchanged solid-floor list');
  await page.keyboard.down('m');await frames(3);await page.keyboard.up('m');await wait(()=>window.__steamGame.scene.getScene('FullPortScene').overviewOpen);
  const frozen=await state(),frozenGeometry=await page.evaluate(()=>[...window.__steamGame.scene.getScene('FullPortScene').__steamVfx.records.values()].map(r=>({...r.geometry})));
  await frames(20);const frozenLater=await state();assert.equal(frozenLater.clock,frozen.clock);assert.deepEqual(frozenLater.objects,frozen.objects);
  assert.deepEqual(await page.evaluate(()=>[...window.__steamGame.scene.getScene('FullPortScene').__steamVfx.records.values()].map(r=>({...r.geometry}))),frozenGeometry);
  report.checks.push('actual M freezes every active group column, sprite and authoritative geometry sample');
  await page.keyboard.down('m');await frames(3);await page.keyboard.up('m');await wait(()=>!window.__steamGame.scene.getScene('FullPortScene').overviewOpen);
  await wait(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return s.encounter.clock-window.__steamFixture.releasedAt>=window.__steamFixture.riseMs+window.__steamFixture.holdMs;});await assertAllFrames();
  report.groupFrames=await columnFrames();report.groupMaxObjects=await page.evaluate(()=>window.__steamMaxObjects);assert(report.groupMaxObjects<=180);
  await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');window.__steamStopDrive?.();s.__steamVfx.play('shaft-jet.ended',{castId:'group-check',reason:'complete'});});
  await wait(()=>window.__steamGame.scene.getScene('FullPortScene').__steamVfx.records.size===0);assert.equal((await state()).objects.length,0);
  report.checks.push('group end with castId only fades and cleans all three columns; each displayed all eight body animation frames under 180 objects');
}
if(process.argv.includes('--video')) {
await page.evaluate(()=>{
  const s=window.__steamGame.scene.getScene('FullPortScene');
  s.encounter.banner.setPosition(s.scale.width-24,112).setOrigin(1,0).setFontSize(20)
    .setText('井道喷流视觉演示 · 正式镜头\n仅演示特效，技能判定尚未联调').setVisible(true);
  window.__steamVideoChunks=[];window.__steamRecordingStream=s.game.canvas.captureStream(60);
  const rec=window.__steamRecorder=new MediaRecorder(window.__steamRecordingStream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:9000000});
  rec.ondataavailable=e=>{if(e.data.size)window.__steamVideoChunks.push(e.data);};rec.start(250);
});
for(const [height,id] of (GROUP_REVIEW?[[null,'demo-group']]:[[750,'demo-short'],[1500,'demo-tall']])) {
  await start(height,id,GROUP_REVIEW);
  await page.evaluate(({height,group})=>{const s=window.__steamGame.scene.getScene('FullPortScene');
    s.encounter.banner.setText(group?'井道喷流 · 三柱成组突然喷发\n正式镜头；3根/间距为演示假设，未联调判定':`井道喷流 · ${height===750?'短柱':'长柱'} · 突然喷发\n正式镜头；视觉演示，未联调判定`);},{height,group:GROUP_REVIEW});
  await wait(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return s.encounter.clock-window.__steamFixture.warningAt>=window.__steamFixture.warningMs;});
  await release();
  await wait(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return s.encounter.clock-window.__steamFixture.releasedAt>=750;});
  await snapshot(id+'-holding');
  await wait(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');return s.encounter.clock-window.__steamFixture.releasedAt>=window.__steamFixture.riseMs+window.__steamFixture.holdMs;});
  report.motion.push(await checkMotion());
  await assertAllFrames();
  if(GROUP_REVIEW){report.videoColumnFrames=await columnFrames();assert((await page.evaluate(()=>window.__steamMaxObjects))<=180);}
  await page.evaluate(()=>{const s=window.__steamGame.scene.getScene('FullPortScene');window.__steamStopDrive?.();
    s.__steamVfx.play('shaft-jet.ended',{castId:window.__steamFixture.castId,reason:'complete'});});
  await wait(()=>window.__steamGame.scene.getScene('FullPortScene').__steamVfx.ownedSprites.length===0);
  await frames(12);
}
const video=await page.evaluate(()=>new Promise(resolve=>{window.__steamRecorder.onstop=async()=>{
  const blob=new Blob(window.__steamVideoChunks,{type:'video/webm'}),reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);
};window.__steamRecorder.stop();window.__steamRecordingStream.getTracks().forEach(track=>track.stop());}));
const nativeFile=path.join(out,'shaft-jet-native.webm'),finalFile=path.join(out,'shaft-jet-demo.webm');
fs.writeFileSync(nativeFile,Buffer.from(video,'base64'));
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright');
const encoder=process.env.FFMPEG_PATH||path.join(cache,fs.readdirSync(cache).filter(n=>/^ffmpeg-\d+$/.test(n)).sort((a,b)=>Number(b.split('-')[1])-Number(a.split('-')[1]))[0],'ffmpeg-win64.exe');
const encoded=require('node:child_process').spawnSync(encoder,['-y','-loglevel','error','-i',nativeFile,'-c','copy',finalFile],{encoding:'utf8'});
assert.equal(encoded.status,0,'Lossless WebM remux must succeed: '+encoded.stderr);
report.videoRemux='Existing local encoder, codec copy only; native pixels and timing unchanged, adds seekable duration';
report.checks.push(GROUP_REVIEW?'native 1920x1080 canvas video: three-column shared-cast sequence; all 8 held animation phases verified separately for each':'native 1920x1080 canvas video: short and tall full visual sequences; all 8 held animation phases verified for each');
report.video={file:'shaft-jet-demo.webm',bytes:fs.statSync(path.join(out,'shaft-jet-demo.webm')).size,visualFixture:true};
}

await start(750,'restart',GROUP_REVIEW);await frames(4);if(GROUP_REVIEW){await release();await wait(()=>window.__steamFixtures.every(f=>f.stage==='holding'));}await page.keyboard.down('r');await frames(3);await page.keyboard.up('r');await wait(()=>window.__steamGame.scene.getScene('FullPortScene')?.ready);await frames(5);assert.equal((await state()).objects.length,0);report.checks.push(GROUP_REVIEW?'actual R rebuilds the scene with no residual steam group columns or objects':'actual R rebuilds the scene with no residual steam objects');assert.deepEqual(report.errors,[]);report.status='PASS';console.log('PASS steam visual fixture: '+report.checks.length+' real-scene checks');
}catch(e){report.status='FAIL';report.failure=String(e.stack||e);await page.screenshot({path:path.join(out,'FAIL.png')});console.error(report.failure);process.exitCode=1;}finally{fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2));await browser.close();}})();
