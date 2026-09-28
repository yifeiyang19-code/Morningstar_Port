const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[],checks=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p4');await page.waitForFunction(()=>Boolean(window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.pressure));
 async function setup(kind){await page.keyboard.press('r',{delay:60});await page.waitForTimeout(350);await page.evaluate(kind=>{
  const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;
  for(const [actor,x] of [[s.player,2288],[s.boss,2688]]){actor.body.updateFromGameObject();actor.x+=x-actor.body.center.x;actor.y+=3072-actor.body.bottom;actor.body.reset(actor.x,actor.y);actor.setVelocity(0,0);}
  e.nextAttack=Infinity;e.pressure.nextGravity=Infinity;e.pressure.nextScare=Infinity;e.pressure.start(kind);
 },kind);}
 const read=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {hp:e.hp,parries:e.parries,clock:e.clock,stun:e.stunUntil,action:e.pressure.action,px:s.player.body.center.x,bx:s.boss.body.center.x,vx:s.player.body.velocity.x,logs:e.logs};});
 await setup('scare');await page.waitForTimeout(2200);let result=await read();assert.equal(result.hp,5);assert.equal(result.logs.filter(l=>l.kind==='rush-contact').length,1);checks.push('Standing in rush path takes exactly one damage');
 await setup('scare');
 await page.waitForFunction(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),a=s.encounter.pressure.action;return a?.stage==='rush'&&Math.abs(s.boss.body.center.x-s.player.body.center.x)<160;});
 await page.keyboard.press('f',{delay:60});await page.waitForTimeout(230);result=await read();assert.equal(result.parries,1);assert.equal(result.hp,6);assert.equal(result.action,null);assert(result.stun>result.clock);checks.push('Contact parry cancels rush and preserves 2300ms stagger');
 await page.screenshot({path:'docs/map-rework/P4-rush-parry.png'});
 await setup('scare');await page.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.testWall=e.addGeometry({x:2460,y:2780,width:40,height:292});e.refreshGeometry();});await page.waitForTimeout(2000);result=await read();assert.equal(result.hp,6);assert(result.bx>=2558);checks.push('Rush stops before an inserted solid wall');
 await setup('gravity');await page.keyboard.down('d');await page.waitForTimeout(350);await page.keyboard.up('d');await page.waitForTimeout(1400);result=await read();assert.equal(result.action.stage,'field');assert(result.vx<0);assert.equal(result.hp,6);checks.push('Active gravity applies inward velocity without direct damage');
 await page.screenshot({path:'docs/map-rework/P4-gravity.png'});
 await page.keyboard.press('m',{delay:60});const paused=await read();await page.waitForTimeout(350);assert.equal((await read()).clock,paused.clock);await page.keyboard.press('m',{delay:60});checks.push('M freezes pressure clock');
 await page.keyboard.down('d');await page.waitForTimeout(1400);await page.keyboard.up('d');result=await read();assert(result.px>2548);checks.push('Normal movement escapes active gravity');
 await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.damageBoss(1,'fixture-hit'));assert.equal((await read()).action,null);checks.push('Environment hit immediately cancels gravity');
 await setup('gravity');await page.waitForTimeout(1750);await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;s.player.x+=130;s.player.body.updateFromGameObject();e.testWall=e.addGeometry({x:2340,y:2780,width:32,height:292});e.refreshGeometry();});await page.waitForTimeout(120);assert.equal((await read()).vx,0);checks.push('Solid wall shields player from gravity pull');
 await page.keyboard.press('r',{delay:60});await page.waitForTimeout(400);assert.equal((await read()).action,null);assert.equal((await read()).hp,6);checks.push('Restart clears both skills');assert.deepEqual(errors,[]);
 fs.writeFileSync('docs/map-rework/P4-pressure-results.json',JSON.stringify({checks,errors,scope:'Browser integration fixtures position actors and start skill states; actual physics, keyboard parry, damage, obstacles, escape and pause run normally.'},null,2));console.log(checks);
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});



