// Run against a local server. Requires Playwright (or NODE_PATH pointing to it).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
 const browser = await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || 'msedge'});
 try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  if (process.env.PHASER_TEST_FILE) await page.route('**/phaser.min.js', r => r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/src/main.js',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:(await r.text()).replace('new Phaser.Game(config);','window.__testGame = new Phaser.Game(config);')});});
  await page.goto((process.env.TEST_URL || 'http://127.0.0.1:8000/')+'?scene=rework&map=p0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready,null,{timeout:45000});
  const read = () => page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {measurement:s.measurement,player:[s.player.body.width,s.player.body.height],boss:[s.boss.body.width,s.boss.body.height],bottom:s.player.body.bottom,x:s.player.x,y:s.player.y,hud:s.hud.text}});
  await page.waitForTimeout(500);
  const initial=await read();assert.deepEqual(initial.player,[34,70]);assert.equal(initial.bottom,960);
  await page.keyboard.press('Space',{delay:80});await page.waitForTimeout(800);
  const jump=await read();assert(jump.measurement.peakRise>240 && jump.measurement.peakRise<265);
  await page.waitForTimeout(900);
  await page.keyboard.press('d',{delay:50});await page.waitForTimeout(80);await page.keyboard.press('d',{delay:50});await page.waitForTimeout(250);
  const dash=await read();assert.match(dash.measurement.lastTravel,/dash: dx 312\.0/);
  // Exercise the same ability execution at open-air test coordinates.
  const directional = [];
  for (const [dx,dy,group,expected] of [[0,-1,'up',276],[0,1,'down',300],[-1,0,'horizontal',312]]) {
   await page.waitForTimeout(900);
   const measured=await page.evaluate(({dx,dy,group})=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.player.body.reset(1400,400);s.player.setVelocity(0,0);const start={x:s.player.x,y:s.player.y};const target=s.playerController.directionalDash.findSafeDashTarget(dx,dy,s.playerController.directionalDash.getDashDistance(group));const accepted=s.playerController.directionalDash.tryDash(dx,dy,group);return {start,target,accepted};},{dx,dy,group});
   assert(measured.accepted);assert.equal(Math.hypot(measured.target.x-measured.start.x,measured.target.y-measured.start.y),expected);
   await page.waitForTimeout(90);directional.push({group,expected});
  }
  // Real upward jump through authored one-way surface, then landing on it.
  await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.player.body.reset(700,908);s.player.setVelocity(0,0);});
  await page.waitForTimeout(200);await page.keyboard.press('Space',{delay:80});await page.waitForTimeout(1250);
  assert.equal((await read()).bottom,800);
  // Blink through a solid wall to an empty visible destination, with normal cooldown.
  await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.player.body.reset(1950,908);s.player.setVelocity(0,0);});
  await page.waitForTimeout(700);
  const target=await page.evaluate(()=>{const c=window.__testGame.scene.getScene('MapReworkScene').cameras.main;return {x:2250-c.scrollX,y:840-c.scrollY}});
  await page.mouse.move(target.x,target.y);await page.keyboard.press('q',{delay:50});await page.waitForTimeout(150);
  assert((await read()).x>2200);
  await page.keyboard.press('r',{delay:60});await page.waitForTimeout(700);
  assert.equal((await read()).measurement.peakRise,0);
  // Simulate a fresh Tiled export; verify the new authored rectangle reaches physics.
  await page.route('**/assets/tilemaps/MorningstarPort_P0.json',async route=>{const r=await route.fetch();const map=await r.json();map.layers.find(l=>l.name==='COLLISION_ONEWAY').objects[0].x+=64;await route.fulfill({json:map});});
  await page.keyboard.press('r',{delay:60});await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').platformBodies.getChildren()[0].body.x),640);
  await page.unroute('**/assets/tilemaps/MorningstarPort_P0.json');
  await page.keyboard.press('r',{delay:60});await page.waitForTimeout(700);
  fs.mkdirSync('docs/map-rework',{recursive:true});
  await page.screenshot({path:'docs/map-rework/P0-runtime.png'});
  // Missing layer must stop import instead of activating old collision constants.
  await page.route('**/assets/tilemaps/MorningstarPort_P0.json',async route=>{const r=await route.fetch();const map=await r.json();map.layers=map.layers.filter(l=>l.name!=='COLLISION_SOLID');await route.fulfill({json:map});});
  await page.keyboard.press('r',{delay:60});await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').ready),false);
  assert.deepEqual(errors,[]);
  const result={initial,jump:jump.measurement,dash:dash.measurement,directional,checks:['one-way pass-through and landing','blink through wall','restart reset','edited Tiled rectangle used by physics','missing layer fails closed'],errors};
  fs.writeFileSync('docs/map-rework/P0-runtime-results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});

