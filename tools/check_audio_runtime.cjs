const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const bundle=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=createRequire(bundle)('playwright');
const capture=process.argv.includes('--capture');
const evidencePrefix=process.env.AUDIO_EVIDENCE_PREFIX||'night-1004-';
assert.match(evidencePrefix,/^[a-zA-Z0-9-]+$/,'local evidence prefix');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {
  const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
  const out=path.resolve(__dirname,'../artifacts/audio');fs.mkdirSync(out,{recursive:true});
  const downloads=[],downloadNames=new Set();if(capture){for(const name of ['audio-core-live.webm','audio-core-live.json'])assert(!fs.existsSync(path.join(out,evidencePrefix+name)),'new runtime recording must not overwrite earlier evidence');page.on('download',d=>{downloadNames.add(d.suggestedFilename());const task=d.saveAs(path.join(out,evidencePrefix+d.suggestedFilename()));task.catch(()=>{});downloads.push(task);});}
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/src/main.js*',async route=>{const r=await route.fetch(),s=await r.text();await route.fulfill({response:r,body:s.replace('new Phaser.Game(config);','window.__audioGame=new Phaser.Game(config);')});});
  if(process.env.AUDIO_PHASER_CACHE){
    const engine=fs.readFileSync(process.env.AUDIO_PHASER_CACHE,'utf8');
    assert(engine.includes('3.80.1'),'test cache must match the pinned Phaser version');
    await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:engine}));
  }
  await page.goto(process.env.AUDIO_GAME_URL||('http://127.0.0.1:8010/?scene=rework&combatLog=1'+(capture?'&audioReview=1':'')),{waitUntil:'domcontentloaded',timeout:90000});
  try { await page.waitForFunction(()=>window.__audioGame?.scene.getScene('FullPortScene')?.ready,null,{timeout:90000}); }
  catch(error) {
    const startup=await page.evaluate(()=>({phaser:window.Phaser?.VERSION,game:!!window.__audioGame,
      bootError:document.querySelector('#boot-error')?.textContent,
      scenes:window.__audioGame?.scene.scenes.map(s=>({key:s.sys.settings.key,status:s.sys.settings.status,ready:s.ready,
        progress:s.load?.progress,pending:s.load?.list?.size,inflight:s.load?.inflight?.size,
        active:s.load?.inflight?.entries?.map(f=>({key:f.key,url:f.url,state:f.state}))}))}));
    fs.writeFileSync(path.join(out,evidencePrefix+'startup-failure.json'),JSON.stringify({errors,startup},null,2));
    throw new Error('Audio game startup failed; page errors: '+JSON.stringify(errors), {cause:error});
  }
  await page.evaluate(()=>{
   window.__audioInputEvents=[];
   for (const type of ['keydown','keyup']) document.addEventListener(type,event=>{
    const row={type,key:event.key,code:event.code,repeat:event.repeat,at:performance.now(),focus:document.activeElement?.tagName};
    setTimeout(()=>{const s=window.__audioGame?.scene.getScene('FullPortScene');Object.assign(row,{overview:s?.overviewOpen,paused:s?.audioSystem?.paused});},0);
    window.__audioInputEvents.push(row); if(window.__audioInputEvents.length>100)window.__audioInputEvents.shift();
   },{passive:true});
  });
  const read=()=>page.evaluate(()=>{const s=window.__audioGame.scene.getScene('FullPortScene');return {inputEvents:window.__audioInputEvents||[],audio:s.audioSystem.state,bgm:s.bgm.snapshot(),adapter:s.skillAudio.state,overview:s.overviewOpen,player:{x:s.player.body.center.x,y:s.player.body.center.y,active:s.player.active,hp:s.encounter.damage.hp,result:s.encounter.result,gravityLock:s.gravityMovementLockUntil||s.gravityDebuffUntil||0,time:s.time.now,taps:{...s.playerController.directionalDash.lastTap},isDashing:s.playerController.directionalDash.isDashing}};});
  const exploration=await read(); assert(!exploration.audio.voices.some(v=>v.bus==='music'),'precombat has no music'); assert(exploration.audio.voices.every(v=>v.bus==='ambience'),'precombat only has environment'); assert.equal(exploration.bgm.completeSongCrossfade,false,'fallback remains disabled');
  await page.locator('canvas').click({position:{x:1000,y:500}});
  if(capture)await page.locator('[data-record]').click();
  await page.locator('[data-combat]').click();
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.voices.some(v=>v.bus==='music'));
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.duckGain<.51,null,{timeout:20000});
  const warning=await read(); assert(warning.audio.voices.some(v=>v.bus==='warning'));
  if(capture)await page.screenshot({path:path.join(out,evidencePrefix+'warning.png')});
  assert(Math.abs(20*Math.log10(warning.audio.duckGain)+6)<.0001);
  await page.locator('canvas').click({position:{x:1000,y:500}});
  await page.keyboard.press('m'); await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.paused);
  const paused=await read(); await page.waitForTimeout(300);
  assert.equal((await read()).audio.elapsedMs,paused.audio.elapsedMs); assert.equal((await read()).bgm.positionMs,paused.bgm.positionMs);
  await page.keyboard.press('m');
  await page.waitForFunction(previous=>{const s=window.__audioGame.scene.getScene('FullPortScene');return !s.overviewOpen&&!s.audioSystem.paused&&s.audioSystem.elapsedMs>previous+30;},paused.audio.elapsedMs,{timeout:3000});
  assert.equal((await read()).audio.paused,false);
  await page.locator('canvas').click({position:{x:1000,y:500}});
  // Actual player input; no teleport, forced skill, or fabricated state.
  const tapBefore=await page.evaluate(()=>window.__audioGame.scene.getScene('FullPortScene').playerController.directionalDash.lastTap.D);
  await page.keyboard.down('d');
  try {
  await page.waitForFunction(before=>window.__audioGame.scene.getScene('FullPortScene').playerController.directionalDash.lastTap.D>before,tapBefore,{timeout:3000});
  } catch(error) {fs.writeFileSync(path.join(out,evidencePrefix+'input-failure.json'),JSON.stringify(await read(),null,2));throw error;}
  await page.keyboard.up('d');await page.waitForTimeout(35);await page.keyboard.down('d');
  try {
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.voices.some(v=>v.key==='player_dash_clean'),null,{timeout:3000});
  } catch(error) {fs.writeFileSync(path.join(out,evidencePrefix+'input-failure.json'),JSON.stringify(await read(),null,2));throw error;}
  await page.keyboard.up('d');
  const dash=await read();assert(dash.audio.voices.some(v=>v.key==='player_dash_clean'),'real double-D dash feedback');
  await page.waitForFunction(()=>!window.__audioGame.scene.getScene('FullPortScene').playerController.directionalDash.isDashing);
  await page.keyboard.down('Space');await page.waitForTimeout(50);await page.keyboard.up('Space');
  await page.mouse.move(1100,540);await page.keyboard.down('q');
  try {await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.voices.some(v=>v.key==='player_blink_clean'),null,{timeout:3000});}
  catch(error){fs.writeFileSync(path.join(out,evidencePrefix+'input-failure.json'),JSON.stringify(await read(),null,2));throw error;}
  await page.keyboard.up('q');
  const blink=await read();assert(blink.audio.voices.some(v=>v.key==='player_blink_clean'),'real Q blink feedback');
  await page.keyboard.press('f');
  assert.equal((await read()).bgm.completeSongCrossfade,false,'runtime never enabled fallback');
  if(capture)assert.equal(await page.locator('input[data-bgm-crossfade]').isChecked(),false,'review checkbox remains unchecked');
  if(capture){await page.locator('[data-record]').click();await page.waitForFunction(()=>document.querySelectorAll('a[download]').length>=2);const saveDeadline=Date.now()+20000;while(downloadNames.size<2){assert(Date.now()<saveDeadline,'both runtime recording download events must arrive');await page.waitForTimeout(100);}await Promise.all(downloads);assert.deepEqual([...downloadNames].sort(),['audio-core-live.json','audio-core-live.webm'],'both actual runtime media downloads completed');}
  await page.evaluate(()=>{window.__audioOld=window.__audioGame.scene.getScene('FullPortScene').audioSystem;});
  await page.keyboard.press('r'); await page.waitForFunction(()=>{const s=window.__audioGame.scene.getScene('FullPortScene');return s.ready&&s.audioSystem!==window.__audioOld;});
  assert.equal(await page.evaluate(()=>window.__audioOld.state.destroyed),true); assert.equal(await page.evaluate(()=>window.__audioOld.state.voices.length),0);
  const restarted=await read(); assert(restarted.audio.voices.every(v=>v.bus==='ambience'),'fresh scene owns only new exploration environment'); assert.equal(restarted.audio.duckGain,1); assert.equal(restarted.bgm.state,'exploration');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,evidencePrefix+'runtime-check.json'),JSON.stringify({status:'PASS',date:'2026-10-04',scope:'Natural attack; real double-D, Space, Q, F, M/R input; read-only state capture. This natural-input slice does not cover formal Console/subtitle/world-slow operation or all three new skills.',exploration,warning,paused,dash,blink,restarted,errors},null,2));
  console.log('PASS actual Phaser audio: precombat environment without music, real Dash/Blink shared feedback, natural warning -6dB, M pauses voices/transport, R destroys old voices and restores clean exploration');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
