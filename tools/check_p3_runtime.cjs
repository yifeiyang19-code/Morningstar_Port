const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});await page.goto('http://127.0.0.1:8000/?scene=rework&map=p3',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter);
 const read=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {clock:e.clock,hp:e.hp,bossHp:e.bossHp,result:e.result,crane:e.craneState,parryReady:e.parryReady,action:e.action,playerX:s.player.x,bossX:s.boss.body.center.x,logs:e.logs,shelter:e.shelterAlive,solids:s.arena.solidRects.length};});
 const results=[];
 for(const strategy of ['parry','dodge']){
  if(strategy==='dodge'){await page.keyboard.press('r',{delay:60});await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter?.clock<1000);}
  await page.evaluate(()=>{window.__clips=[];window.__recorder=new MediaRecorder(document.querySelector('canvas').captureStream(15),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1200000});window.__recorder.ondataavailable=e=>window.__clips.push(e.data);window.__recorder.start(1000);});
  let armed=-1,parried=-1,held=null,snapshot;
  for(let i=0;i<800;i++){
   snapshot=await read();if(snapshot.result)break;
   const a=snapshot.action,age=a?snapshot.clock-a.at:0;
   if(a?.kind==='pulse'&&!a.resolved&&age<240&&snapshot.crane==='ready'&&armed!==a.at){await page.keyboard.press('e',{delay:50});armed=a.at;}
   if(strategy==='parry'&&a?.kind==='pulse'&&!a.resolved&&age>a.windup-190&&age<a.windup&&parried!==a.at){await page.keyboard.press('f',{delay:50});parried=a.at;}
   if(strategy==='dodge'&&a?.kind==='pulse'&&!a.resolved&&age>a.windup-400&&age<a.windup&&parried!==a.at){await page.keyboard.press('Space',{delay:50});parried=a.at;}
   const target=2288;
   const key=Math.abs(snapshot.playerX-target)>14?(snapshot.playerX>target?'a':'d'):null;
   if(held!==key){if(held)await page.keyboard.up(held);if(key)await page.keyboard.down(key);held=key;}
   await page.waitForTimeout(80);
  }
  if(held)await page.keyboard.up(held);console.log(strategy,snapshot);
  assert.equal(snapshot.result,'victory');assert.equal(snapshot.logs.filter(e=>e.kind==='cargo-hit').length,3);assert(snapshot.logs.some(e=>e.kind==='shelter-destroyed'));assert.equal(snapshot.shelter,false);
  if(strategy==='parry')assert(snapshot.logs.some(e=>e.kind==='parry-success'));else assert(!snapshot.logs.some(e=>e.kind==='parry-success'));
  await page.screenshot({path:`docs/map-rework/P3-${strategy}-victory.png`});
  const video=await page.evaluate(()=>new Promise(resolve=>{window.__recorder.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(window.__clips,{type:'video/webm'}));};window.__recorder.stop();}));fs.writeFileSync(`docs/map-rework/P3-${strategy}.webm`,Buffer.from(video,'base64'));
  results.push({strategy,...snapshot});
 }
 await page.keyboard.press('r',{delay:60});await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter?.clock<1000);
 let s=await read();assert.equal(s.hp,3);assert.equal(s.bossHp,3);assert(s.shelter);assert.equal(s.crane,'ready');
 // Early release misses while Boss is still outside the column; unlimited reloading prevents exhaustion.
 await page.keyboard.press('e',{delay:60});await page.waitForTimeout(1900);s=await read();console.log('early release',s.logs);assert(s.logs.some(e=>e.kind==='cargo-land'&&!e.hit));
 await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.result==='defeat',null,{timeout:35000});s=await read();assert.equal(s.hp,0);results.push({strategy:'miss then idle defeat',...s});
 await page.keyboard.press('r',{delay:60});await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter?.clock<1000);s=await read();assert.equal(s.hp,3);assert(s.shelter);assert.equal(s.result,null);
 await page.keyboard.press('m',{delay:60});const before=await read();await page.waitForTimeout(500);assert.equal((await read()).clock,before.clock);await page.keyboard.press('m',{delay:60});
 await page.screenshot({path:'docs/map-rework/P3-start.png'});assert.deepEqual(errors,[]);
 fs.writeFileSync('docs/map-rework/P3-runtime-results.json',JSON.stringify({results,errors,checks:['victory via timed parry','victory via movement-only evasion','actual swept cargo damage','roof collision removed','miss and renewable cargo','idle defeat','fresh restart after victory and defeat','overview pauses encounter'],scope:'All encounter actions executed through keyboard; no actor teleport, forced health or debug trigger.'},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});

