const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p2',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 const state=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {x:s.player.x,y:s.player.body.bottom,climb:s.playerIsClimbing,ground:s.player.body.blocked.down||s.player.body.touching.down};});
 await page.evaluate(()=>{window.__clips=[];window.__recorder=new MediaRecorder(document.querySelector('canvas').captureStream(15),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1200000});window.__recorder.ondataavailable=e=>window.__clips.push(e.data);window.__recorder.start(1000);});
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

 const legs=[];
 async function moveTo(x,bridge=false){
  let p=await state();const dir=x>p.x?1:-1,key=dir===1?'d':'a';
  await page.keyboard.down(key);let lastJump=0;
  for(let i=0;i<900;i++){
   p=await state();if(dir*(x-p.x)<=12)break;
   const jump=await page.evaluate(({dir,bridge})=>{const s=window.__testGame.scene.getScene('MapReworkScene'),b=s.player.body;
    const obstacle=s.arena.isBlockingSolidAtWorld(b.center.x+dir*72,b.bottom-10);
    const next=b.center.x+dir*110;
    const gap=!s.arena.allRects.some(([x,y,w])=>next>=x&&next<=x+w&&Math.abs(y-b.bottom)<170);
    const grounded=b.blocked.down||b.touching.down;
    return (grounded&&(obstacle||(bridge&&gap)))||(!grounded&&s.jumpCount===1&&b.velocity.y>-180&&obstacle);
   },{dir,bridge});
   if(jump&&Date.now()-lastJump>450){await page.keyboard.press('Space',{delay:65});lastJump=Date.now();}
   await page.waitForTimeout(55);
  }
  await page.keyboard.up(key);await page.waitForTimeout(350);p=await state();
  console.log('player leg',x,p);assert(Math.abs(x-p.x)<80,`failed horizontal leg ${x}`);return p;
 }
 legs.push({name:'Cross complete bridge to east tower',state:await moveTo(11320,true)});
 assert(legs.at(-1).state.y<1000,'fell off bridge');
 // Return to a real bridge gap, then descend into the Defense area.
 legs.push({name:'Return to bridge opening',state:await moveTo(8920,true)});
 await page.waitForTimeout(4000);let p=await state();console.log('drop',p);
 assert(p.y>2800,'bridge gap did not lead to ground');
 legs.push({name:'Defense to service shaft',state:await moveTo(8704)});
 await page.keyboard.down('s');await page.waitForTimeout(2350);await page.keyboard.up('s');
 p=await state();assert(p.y>4200,'failed entry into Underport');legs.push({name:'Enter Underport',state:p});
 // Jump off the bottom of the shaft to leave climbing mode before traversing the floor.
 await page.keyboard.press('Space',{delay:65});await page.waitForTimeout(1300);
 legs.push({name:'Underport east to west',state:await moveTo(3712)});
 await page.keyboard.down('w');await page.waitForTimeout(2200);await page.keyboard.up('w');
 await page.keyboard.press('Space',{delay:65});await page.waitForTimeout(1300);
 p=await state();console.log('surface',p);assert(p.y<3200,'failed Underport exit');legs.push({name:'Return to Cargo surface',state:p});
 legs.push({name:'Surface Cargo to Dock',state:await moveTo(5744)});
 legs.push({name:'Dock return to Entry',state:await moveTo(832)});
 assert(legs.at(-1).state.y===3072);
 await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').bossTraversal.mode==='near',null,{timeout:90000});
 await page.screenshot({path:'docs/map-rework/P2-player-route.png'});
 assert.deepEqual(errors,[]);
 const video=await page.evaluate(()=>new Promise(resolve=>{window.__recorder.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(window.__clips,{type:'video/webm'}).arrayBuffer())));window.__recorder.stop();}));
 fs.writeFileSync('docs/map-rework/P2-player-traversal.webm',Buffer.from(video));
 const bossStats=await page.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').bossTraversal.stats);
 assert(bossStats.maxSpeed<=220.1);assert.equal(bossStats.solidOverlaps,0);
 fs.writeFileSync('docs/map-rework/P2-player-results.json',JSON.stringify({tower:results,legs,bossStats,errors,scope:'Continuous keyboard traversal, no teleport, no Blink or cooldown overrides. Boss pursuit active.'},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});





