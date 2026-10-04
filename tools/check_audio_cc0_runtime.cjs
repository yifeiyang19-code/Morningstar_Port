const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const root='C:/Users/yifei/Documents/Codex/Morningstar_Port-worktrees/audio-core',out=path.join(root,'artifacts/audio');
const bundle=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=createRequire(bundle)('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 const result={date:'2026-10-04',inputs:[],errors:[],scope:'Natural combat and actual UI/F/M/R inputs; no teleport, forced attack or gameplay state change'};
 let page,episode='natural',downloads=[];
 try{
  page=await browser.newPage({viewport:{width:1920,height:1080}});
  page.on('pageerror',e=>result.errors.push(e.message));
  page.on('download',d=>downloads.push(d.saveAs(path.join(out,'cc0-1004-'+episode+'-'+d.suggestedFilename()))));
  await page.route('**/src/main.js*',async route=>{const response=await route.fetch(),body=await response.text();await route.fulfill({response,body:body.replace('new Phaser.Game(config);','window.__audioGame=new Phaser.Game(config);')});});
  if(process.env.AUDIO_PHASER_CACHE){const body=fs.readFileSync(process.env.AUDIO_PHASER_CACHE,'utf8');assert(body.includes('3.80.1'));await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body}));}
  await page.goto('http://127.0.0.1:8010/?scene=rework&combatLog=1&audioReview=1',{waitUntil:'domcontentloaded',timeout:90000});
  const ready=()=>page.waitForFunction(()=>window.__audioGame?.scene.getScene('FullPortScene')?.ready,null,{timeout:90000});
  const observe=()=>page.evaluate(()=>{
   const s=window.__audioGame.scene.getScene('FullPortScene');window.__cc0Seen=[];
   // Observe successful backend results without triggering, filtering or changing playback.
   // Short 100–200ms voices must remain verifiable between slow rendering frames.
   const system=s.audioSystem,play=system.playKey.bind(system);
   system.playKey=(...args)=>{const sound=play(...args),t=system.tracks.get(sound);if(t)window.__cc0Seen.push({key:t.key,assetKey:t.assetKey,bus:t.bus,clockDomain:t.clockDomain,at:s.encounter.clock,volume:t.outputVolume});return sound;};
  });
  const read=()=>page.evaluate(()=>{const s=window.__audioGame.scene.getScene('FullPortScene');return {audio:s.audioSystem.state,seen:window.__cc0Seen,audit:s.encounter.audit,hp:s.encounter.hp,parries:s.encounter.parries,clock:s.encounter.clock,result:s.encounter.result};});
  const start=async()=>{await page.locator('canvas').click({position:{x:900,y:500}});await page.locator('[data-record]').click();await page.locator('[data-combat]').click();};
  const stop=async()=>{const before=await page.locator('a[download]').count();await page.locator('[data-record]').click();await page.waitForFunction(count=>document.querySelectorAll('a[download]').length>=count,before+2);await Promise.all(downloads);downloads=[];};
  await ready();await observe();await start();result.inputs.push('canvas focus / start recording / enter combat');
  await page.waitForFunction(()=>window.__cc0Seen.some(v=>v.assetKey==='cc0_ui_confirm'),null,{timeout:3000});
  await page.waitForFunction(()=>window.__cc0Seen.some(v=>v.assetKey==='cc0_player_hurt'),null,{timeout:25000});
  result.inputs.push('after the first real hit, defensive F taps while waiting for a natural locking skill');
  for(let attempt=0;attempt<200;attempt++){
   const status=await page.evaluate(()=>({locked:window.__cc0Seen.some(v=>v.assetKey==='cc0_warning_lock'||v.assetKey==='cc0_warning_loop'),result:window.__audioGame.scene.getScene('FullPortScene').encounter.result}));
   if(status.locked)break;assert(!status.result,'player must survive until the natural locking warning');
   await page.keyboard.down('f');await page.waitForTimeout(50);await page.keyboard.up('f');await page.waitForTimeout(150);
  }
  assert((await read()).seen.some(v=>v.assetKey==='cc0_warning_lock'||v.assetKey==='cc0_warning_loop'),'natural licensed locking cue');
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.state.duckGain<.51,null,{timeout:12000});
  result.natural=await read();assert(result.natural.audit.some(r=>r.kind==='player-hit'),'actual gameplay hit');
  assert(Math.abs(20*Math.log10(result.natural.audio.duckGain)+6)<.0001);
  await page.screenshot({path:path.join(out,'cc0-1004-natural-warning.png')});
  await page.keyboard.press('m');await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem.paused);
  const paused=await read();await page.waitForTimeout(250);assert.equal((await read()).audio.elapsedMs,paused.audio.elapsedMs);await page.keyboard.press('m');result.inputs.push('M pause/resume');
  await stop();await page.evaluate(()=>{window.__oldCc0Mixer=window.__audioGame.scene.getScene('FullPortScene').audioSystem;});
  await page.keyboard.press('r');await ready();
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').audioSystem!==window.__oldCc0Mixer);
  assert.equal(await page.evaluate(()=>window.__oldCc0Mixer.destroyed&&window.__oldCc0Mixer.tracks.size===0),true);
  assert.equal((await read()).audio.voices.length,0);result.inputs.push('R actual restart and old mixer cleanup');
  episode='parry';await observe();await start();
  await page.waitForFunction(()=>{const s=window.__audioGame.scene.getScene('FullPortScene'),a=s.encounter.pressure.action;if(a?.kind!=='scare'||a.stage!=='rush'||a.hit)return false;const b=s.boss.body,p=s.player.body,gap=a.dir<0?b.left-p.right:p.left-b.right;return gap>=0&&gap<=168;},null,{timeout:25000});
  await page.keyboard.down('f');result.inputs.push('F on natural rush front within 120ms');
  await page.waitForFunction(()=>window.__audioGame.scene.getScene('FullPortScene').encounter.parryPending||window.__cc0Seen.some(v=>v.assetKey==='cc0_parry_metal'),null,{timeout:3000});
  await page.keyboard.up('f');
  await page.waitForFunction(()=>window.__cc0Seen.some(v=>v.assetKey==='cc0_parry_metal'),null,{timeout:3000});
  result.parry=await read();assert(result.parry.parries>0);assert(result.parry.audit.some(r=>r.kind==='parry-success'));assert(result.parry.seen.some(v=>v.assetKey==='cc0_parry_metal'&&v.key==='tree_barrier_raise_clean'));
  await page.screenshot({path:path.join(out,'cc0-1004-parry.png')});await stop();
  assert.deepEqual(result.errors,[]);result.status='PASS';console.log('PASS actual CC0 UI confirm, natural player hurt/locking warning -6dB, F success, M/R and two actual audio/video recordings');
 }catch(error){result.status='FAIL';result.failure=String(error);if(page)try{result.failureState=await page.evaluate(()=>{const s=window.__audioGame?.scene.getScene('FullPortScene');return {ready:s?.ready,seen:window.__cc0Seen,hp:s?.encounter?.hp,audit:s?.encounter?.audit,action:s?.encounter?.pressure?.action&&{kind:s.encounter.pressure.action.kind,stage:s.encounter.pressure.action.stage,dir:s.encounter.pressure.action.dir,hit:s.encounter.pressure.action.hit}};});}catch{}throw error;
 }finally{fs.writeFileSync(path.join(out,'cc0-1004-runtime.json'),JSON.stringify(result,null,2));await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
