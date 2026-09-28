const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const context=await browser.newContext({viewport:{width:1280,height:720}});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p2',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 await page.evaluate(()=>{window.__clips=[];window.__recorder=new MediaRecorder(document.querySelector('canvas').captureStream(15),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1200000});window.__recorder.ondataavailable=e=>window.__clips.push(e.data);window.__recorder.start(1000);const s=window.__testGame.scene.getScene('MapReworkScene');s.controlsLocked=true;s.player.body.allowGravity=false;s.cameras.main.startFollow(s.boss,true,0.12,0.12);});
 const stations=[['Entry ground',832,3072],['Entry tower upper',832,1232],['Bridge west',1664,768],['Bridge central',6200,920],['East tower upper',11328,768],['East tower ground',11328,3072],['Defense',9000,3072],['Underport east',9200,4352],['Underport power hall',5600,4352],['Dock',5744,3072],['Cargo',1744,3072]];
 const results=[];
 for(const [name,x,y] of stations){
  await page.evaluate(({x,y})=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.player.body.reset(x,y);s.player.setVelocity(0,0);s.player.body.allowGravity=false;},{x,y});
  const began=Date.now();let sample;
  for(let i=0;i<180;i++){
   await page.waitForTimeout(300);
   sample=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),b=s.boss.body,p=s.player.body;return {x:b.center.x,y:b.center.y,mode:s.bossTraversal.mode,distance:Math.hypot(b.center.x-p.center.x,b.center.y-p.center.y),stats:s.bossTraversal.stats,path:s.bossTraversal.path.length,planMs:s.bossTraversal.lastPlanMs,clearPlatform:s.bossTraversal.planner.clearOfPlatforms(b.center.x,b.center.y),size:[b.width,b.height]};});
   if(sample.mode==='near')break;
   if(errors.length)throw Error(errors.join('\n'));
  }
  console.log(name,sample);
  assert.equal(sample.mode,'near',`failed ${name}`);assert(sample.clearPlatform,'Boss parked inside a platform');assert(sample.stats.maxSpeed<=220.1);assert.equal(sample.stats.solidOverlaps,0);assert.deepEqual(sample.size,[117,175.5]);
  results.push({name,elapsedMs:Date.now()-began,...sample});
  if(name==='Bridge central'||name==='Underport power hall')await page.screenshot({path:`docs/map-rework/P2-${name.split(' ')[0]}.png`});
 }
 const logs=await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').bossTraversal.events);
 const beforePause=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.boss.x,y:s.boss.y,clock:s.bossTraversal.clock};});
 await page.keyboard.press('m',{delay:60});const paused=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.boss.x,y:s.boss.y,clock:s.bossTraversal.clock};});await page.waitForTimeout(500);assert.deepEqual(await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.boss.x,y:s.boss.y,clock:s.bossTraversal.clock};}),paused);await page.screenshot({path:'docs/map-rework/P2-overview.png'});await page.keyboard.press('m',{delay:60});
 assert.deepEqual(errors,[]);fs.writeFileSync('docs/map-rework/P2-runtime-results.json',JSON.stringify({results,logs,errors,scope:'Boss is continuous, never reset; player targets repositioned as test fixtures. Not continuous player traversal.'},null,2));
 const video=await page.evaluate(()=>new Promise(resolve=>{window.__recorder.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(window.__clips,{type:'video/webm'}).arrayBuffer())));window.__recorder.stop();}));fs.writeFileSync('docs/map-rework/P2-boss-traversal.webm',Buffer.from(video));await page.keyboard.press('r',{delay:60});await page.waitForFunction(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return s.ready&&s.bossTraversal?.clock<1000&&s.boss?.body;});assert.deepEqual(errors,[]);await context.close();
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});


