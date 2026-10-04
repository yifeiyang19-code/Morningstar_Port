const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const {LICENSED_AUDIO}=await import(pathToFileURL(path.resolve(__dirname,'../src/Systems/audio/LicensedAudioCatalog.js')));
 const expectedRows=40+LICENSED_AUDIO.length;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.AUDIO_URL||'http://127.0.0.1:8010/tools/audio-audition.html');
  await page.waitForFunction(count=>document.querySelectorAll('#files tr').length===count,expectedRows);
  await page.locator('#unlock').click();
  await page.locator('#layers input').nth(0).check();
  await page.waitForFunction(()=>[...window.__audioAudition.state.voices.values()].some(v=>v.bus==='music'));
  await page.locator('#layers input').nth(3).check();
  await page.waitForFunction(()=>[...window.__audioAudition.state.voices.values()].some(v=>v.bus==='ambience'));
  await page.locator('#warn').click();
  await page.waitForTimeout(160);
  const duck=await page.evaluate(()=>{const a=window.__audioAudition;return {music:a.state.buses.music.gain.value/a.values.music,ambient:a.state.buses.ambience.gain.value/a.values.ambience,duck:a.state.duckUntil>a.state.ctx.currentTime};});
  assert.ok(duck.duck);assert.ok(Math.abs(20*Math.log10(duck.music)+6)<.15);assert.ok(Math.abs(20*Math.log10(duck.ambient)+6)<.15);
  await page.locator('#pause').click();const before=await page.evaluate(()=>window.__audioAudition.state.ctx.currentTime);await page.waitForTimeout(150);const after=await page.evaluate(()=>window.__audioAudition.state.ctx.currentTime);assert.equal(before,after,'pause freezes playback and duck timing');
  await page.locator('#pause').click();
  await page.locator('#clear').click();const clean=await page.evaluate(()=>({voices:window.__audioAudition.state.voices.size,timer:window.__audioAudition.state.duckTimer,checked:document.querySelectorAll('#layers input:checked').length}));assert.deepEqual(clean,{voices:0,timer:0,checked:0});
  await page.locator('#filter').fill('player_dash');assert.equal(await page.locator('#files tr:visible').count(),1);
  await page.locator('#files tr:visible button').click();await page.waitForFunction(()=>window.__audioAudition.state.voices.size>0);assert.equal(errors.length,0,errors.join('\n'));
  await page.locator('#clear').click();
  // Every licensed source gets a real decode/start in this independent auditioner.
  // This is playback coverage, not subjective listening or gameplay coverage.
  const playedLicensed=[];
  for (const item of LICENSED_AUDIO) {
   await page.locator('#clear').click();
   await page.locator('#filter').fill(item.file);
   assert.equal(await page.locator('#files tr:visible').count(),1,item.file);
   await page.locator('#files tr:visible button').click();
   await page.waitForFunction(file=>[...window.__audioAudition.state.voices.values()].some(v=>v.file===file),item.file);
   const buffer=await page.evaluate(file=>{const b=window.__audioAudition.state.buffers.get(file);return {duration:b?.duration,channels:b?.numberOfChannels};},item.file);
   assert(buffer.duration>0&&buffer.channels>0,'actual decoded source: '+item.file);
   playedLicensed.push(item.key);
  }
  assert.equal(playedLicensed.length,LICENSED_AUDIO.length);
  assert.equal(await page.locator('#layers input').count(),9,'three songs, three beds, two rain layers and waves');
  for (const layer of [6,7,8]) {
   await page.locator('#clear').click(); await page.locator('#layers input').nth(layer).check();
   await page.waitForFunction(()=>[...window.__audioAudition.state.voices.values()].some(v=>v.bus==='ambience'));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: original and CC0 playback rows, music and bed controls, -6dB music/ambience ducking, pause freezes time, reset clears voices/timers/checks, filtering and SFX playback; no page errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
