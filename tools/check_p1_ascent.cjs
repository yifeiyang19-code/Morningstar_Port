const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p1',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 const state=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.player.x,y:s.player.body.bottom,climb:s.playerIsClimbing};});
 const routes=await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').arena.readObjectLayer('ROUTES').filter(o=>o.name.startsWith('ENTRY TOWER ASCENT')));
 const results=[];
 for(const r of routes){
  let p=await state();const key=p.x<r.x?'d':'a';await page.keyboard.down(key);
  for(let t=0;t<160;t++){p=await state();if(Math.abs(p.x-r.x)<12||(key==='d'?p.x>r.x:p.x<r.x))break;await page.waitForTimeout(40);}
  await page.keyboard.up(key);await page.keyboard.down('w');
  for(let t=0;t<100;t++){p=await state();if(p.y<r.y+115)break;await page.waitForTimeout(30);}
  await page.keyboard.up('w');await page.keyboard.press('Space',{delay:65});await page.waitForTimeout(1450);
  p=await state();console.log(r.name,p);assert(Math.abs(p.y-r.y)<3,`failed landing at ${r.name}, expected ${r.y}`);results.push({name:r.name,landing:p});
 }
 await page.screenshot({path:'docs/map-rework/P1-ascent.png'});
 await page.keyboard.press('m',{delay:60});await page.screenshot({path:'docs/map-rework/P1-overview.png'});await page.keyboard.press('m',{delay:60});
 assert.deepEqual(errors,[]);fs.writeFileSync('docs/map-rework/P1-ascent-results.json',JSON.stringify({world:[12288,4480],groundToBridge:2304,results,errors,scope:'Continuous left-tower ascent using keyboard; no teleport, Blink or cooldown override'},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});


