const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const bundle=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=createRequire(bundle)('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {
  const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/src/main.js*',async route=>{const r=await route.fetch(),s=await r.text();await route.fulfill({response:r,body:s.replace('new Phaser.Game(config);','window.__audioGame=new Phaser.Game(config);')});});
  await page.goto(process.env.AUDIO_GAME_URL||'http://127.0.0.1:8010/?scene=rework&combatLog=1');
  await page.waitForFunction(()=>window.__audioGame?.scene.getScene('FullPortScene')?.ready);
  const read=()=>page.evaluate(()=>{const s=window.__audioGame.scene.getScene('FullPortScene');return {audio:s.audioSystem.state,bgm:s.bgm.snapshot(),adapter:s.skillAudio.state,overview:s.overviewOpen};});
  assert.equal((await read()).audio.voices.length,0,'exploration without music');
  await page.locator('canvas').click({position:{x:1000,y:500}});
  await page.locator('[data-combat]').click();
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.voices.some(v=>v.bus==='music'));
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.duckGain<.51,null,{timeout:20000});
  const warning=await read(); assert(warning.audio.voices.some(v=>v.bus==='warning'));
  assert(Math.abs(20*Math.log10(warning.audio.duckGain)+6)<.0001);
  await page.keyboard.press('m'); await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.paused);
  const paused=await read(); await page.waitForTimeout(300);
  assert.equal((await read()).audio.elapsedMs,paused.audio.elapsedMs); assert.equal((await read()).bgm.positionMs,paused.bgm.positionMs);
  await page.keyboard.press('m'); assert.equal((await read()).audio.paused,false);
  await page.evaluate(()=>{window.__audioOld=window.__audioGame.scene.getScene('FullPortScene').audioSystem;});
  await page.keyboard.press('r'); await page.waitForFunction(()=>{const s=window.__audioGame.scene.getScene('FullPortScene');return s.ready&&s.audioSystem!==window.__audioOld;});
  assert.equal(await page.evaluate(()=>window.__audioOld.state.destroyed),true); assert.equal(await page.evaluate(()=>window.__audioOld.state.voices.length),0);
  const restarted=await read(); assert.equal(restarted.audio.voices.length,0); assert.equal(restarted.audio.duckGain,1); assert.equal(restarted.bgm.state,'exploration');
  assert.deepEqual(errors,[]);
  const out=path.resolve(__dirname,'../artifacts/audio');fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'runtime-check.json'),JSON.stringify({status:'PASS',date:'2026-10-01',scope:'Natural attack; UI combat button and real M/R key input; read-only state capture',warning,paused,restarted,errors},null,2));
  console.log('PASS actual Phaser audio: precombat silence, natural warning -6dB, M pauses voices/transport, R destroys old voices and restores clean exploration');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
