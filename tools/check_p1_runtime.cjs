const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('BROWSER ERROR',e.message)});
  if(process.env.PHASER_TEST_FILE)await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
  await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
  await page.goto((process.env.TEST_URL||'http://127.0.0.1:8000/')+'?scene=rework&map=p1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready,null,{timeout:45000});
  await page.waitForTimeout(500);
  const state=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.player.body.center.x,feet:s.player.body.bottom,grounded:s.player.body.blocked.down||s.player.body.touching.down,right:s.player.body.blocked.right,vy:s.player.body.velocity.y,jumps:s.jumpCount};});
  const initial=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {width:s.map.widthInPixels,height:s.map.heightInPixels,solids:s.solidBodies.getLength(),platforms:s.platformBodies.getLength(),ladders:s.ladderZones.length};});
  assert.equal(initial.width,12288);assert.equal(initial.height,4480);
  await page.keyboard.press('m',{delay:60});await page.waitForTimeout(100);
  assert(await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').physics.world.isPaused));
  await page.screenshot({path:'docs/map-rework/P1-overview.png'});
  await page.keyboard.press('m',{delay:60});
  // Holding up alone must no longer bypass the segmented ascent.
  await page.keyboard.down('w');await page.waitForTimeout(3450);await page.keyboard.up('w');
  const tower=await state();console.log('up-only',tower);assert(tower.feet>2608,'holding up should not reach first landing');
  await page.keyboard.down('d');await page.waitForTimeout(2600);await page.keyboard.up('d');await page.waitForTimeout(500);
  const exit=await state();console.log({initial,tower,exit});
  assert(exit.feet>768,'holding up must not reach the bridge');
  await page.screenshot({path:'docs/map-rework/P1-tower.png'});
  // Inspect collision at authored regional checkpoints (not a full route proof).
  const checkpoints=await page.evaluate(()=>{
   const s=window.__testGame.scene.getScene('MapReworkScene');return s.arena.readObjectLayer('MARKERS').filter(o=>o.type==='checkpoint').map(o=>({name:o.name,x:o.x,y:o.y,blocked:s.arena.isBlockingSolidAtWorld(o.x,o.y-80),supported:s.arena.isSolidAtWorld(o.x,o.y)}));
  });
  assert(checkpoints.every(p=>!p.blocked&&p.supported));
  // Actual descent through a ground hatch and return via the same shaft.
  await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.playerController.movement.stopClimbing();s.player.body.reset(3712,3072);s.player.setVelocity(0,0);});
  await page.waitForTimeout(200);await page.keyboard.down('s');await page.waitForTimeout(2050);await page.keyboard.up('s');
  const underground=await state();assert(underground.feet>4084,'shaft descent failed');
  await page.screenshot({path:'docs/map-rework/P1-underport.png'});
  await page.keyboard.down('w');await page.waitForTimeout(2200);await page.keyboard.up('w');
  const returned=await state();assert(returned.feet<3184,'shaft return failed');
  await page.keyboard.press('r',{delay:60});await page.waitForFunction(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return s.ready && s.player?.body && s.player.body.bottom===3072;},null,{timeout:15000});assert((await state()).feet===3072);
  assert.deepEqual(errors,[]);
  const result={initial,tower,exit,underground,returned,checkpoints,errors,limitations:['Boss is stationary; full pursuit is P2','checkpoint checks and shaft test include explicit test placement','continuous whole-map player traversal not yet verified']};
  fs.writeFileSync('docs/map-rework/P1-runtime-results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});




