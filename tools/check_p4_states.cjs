const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p4');await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.nodes);
 // Geometry fixtures isolate state transitions; the separate journey test uses no repositioning.
 await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.bossTraversal.update=()=>s.boss.setVelocity(0,0);s.boss.x=11000;s.boss.y=2200;s.boss.body.updateFromGameObject();});
 const place=async(x,feet)=>{await page.evaluate(({x,feet})=>{const s=window.__testGame.scene.getScene('MapReworkScene'),p=s.player;p.x=x;p.body.updateFromGameObject();p.y+=feet-p.body.bottom;p.body.reset(p.x,p.y);p.body.setVelocity(0,0);s.playerIsClimbing=false;s.playerController.movement.isClimbing=false;},{x,feet});await page.waitForTimeout(80);};
 const get=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {clock:e.clock,crate:e.craneState,solid:!!e.cargoGeometry,gate:e.gateClosed,power:e.power,bridge:e.bridgeOpen,bridgeCount:e.bridgeGeometry.length,feet:s.player.body.bottom,lift:e.lift.y,hp:e.bossHp,logs:e.logs,near:e.interaction()?.name};});
 const checks=[];
 await page.keyboard.press('e',{delay:65});await page.waitForTimeout(1800);assert((await get()).solid);assert.equal((await get()).crate,'landed');
 assert(await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').arena.isBlockingSolidAtWorld(2528,2980)));
 await place(2528,2812);await page.waitForTimeout(800);assert(Math.abs((await get()).feet-2912)<2);checks.push('Dropped cargo becomes a real standable solid');
 await place(2288,3072);await page.keyboard.press('e',{delay:65});assert.equal((await get()).solid,false);checks.push('Retrieval removes cover from collision');
 await place(5448,4352);assert.equal((await get()).near,'Service door control');await page.keyboard.press('e',{delay:65});assert((await get()).gate);
 assert(await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').arena.isBlockingSolidAtWorld(5536,4200)));
 await place(5696,4352);await page.keyboard.press('e',{delay:65});assert.equal((await get()).power,'defense');assert.equal((await get()).gate,false);checks.push('Power routing removes closed door collision');
 await page.keyboard.press('e',{delay:65});
 await place(1056,768);await page.keyboard.press('e',{delay:65});assert.equal((await get()).bridgeCount,5);
 await place(2820,808);await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.toggleBridge());assert((await get()).bridge);checks.push('Occupied bridge cannot retract');
 await place(11456,768);await page.keyboard.press('e',{delay:65});assert.equal((await get()).bridgeCount,0);checks.push('Both tower controls change the same five bridge spans');
 await place(8256,2728);await page.keyboard.press('e',{delay:65});assert(!((await get()).logs.some(l=>l.kind==='turret-armed')));checks.push('Unpowered turret refuses fire');
 await page.keyboard.press('g',{delay:65});assert.equal((await get()).power,'defense');
 // Deliberately aim into the mounting block. A shell must stop at the wall, not auto-hit Boss.
 await page.waitForTimeout(700);
 const aim=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),t=s.encounter.turrets[0],c=s.cameras.main;return {x:t.x+176-c.scrollX,y:t.y+140-c.scrollY};});
 await page.mouse.move(aim.x,aim.y);await page.waitForTimeout(80);await page.keyboard.press('e',{delay:65});await page.waitForTimeout(1300);
 assert((await get()).logs.some(l=>l.kind==='shell-blocked'));assert.equal((await get()).hp,12);checks.push('Actual shell blocked by solid terrain without Boss damage');
 await page.keyboard.press('m',{delay:65});const before=await get();await page.waitForTimeout(400);assert.equal((await get()).clock,before.clock);await page.screenshot({path:'docs/map-rework/P4-overview.png'});await page.keyboard.press('m',{delay:65});checks.push('Overview freezes the network clock');
 assert.deepEqual(errors,[]);fs.writeFileSync('docs/map-rework/P4-state-results.json',JSON.stringify({checks,state:await get(),errors,scope:'Isolated browser integration fixtures reposition player and hold Boss away. Actual input, physics, geometry and shell updates run normally. Continuous gameplay validated separately.'},null,2));console.log(checks);
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
