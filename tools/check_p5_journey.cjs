const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
 await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8000/?scene=rework&map=p5');await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.nodes);
 await page.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;for(const n of e.breakables){e.damageStructure(n.key);e.damageStructure(n.key);}});
 const state=()=>page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {x:s.player.x,y:s.player.body.bottom,hp:e.hp,bossHp:e.bossHp,clock:e.clock,action:e.action,power:e.power,lift:e.lift.y,near:e.interaction()?.name,result:e.result,logs:e.logs,projectileThreat:e.pressure?.arsenal.action?.missiles.some(m=>!m.done&&Math.hypot(m.x-s.player.body.center.x,m.y-s.player.body.center.y)<165),slashThreat:e.pressure?.arsenal.action?.kind==='slaughter'&&((e.clock-e.pressure.arsenal.action.at-1100)%460)>120&&((e.clock-e.pressure.arsenal.action.at-1100)%460)<200};});
 await page.evaluate(()=>{window.__clips=[];window.__recorder=new MediaRecorder(document.querySelector('canvas').captureStream(12),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1000000});window.__recorder.ondataavailable=e=>window.__clips.push(e.data);window.__recorder.start(1000);});
 let stop=false,lastParry=-1;
 const defend=(async()=>{while(!stop){const s=await state(),a=s.action;if((s.projectileThreat||s.slashThreat)&&s.clock-lastParry>1100){await page.keyboard.press('f',{delay:60});lastParry=s.clock;}else if(a?.kind==='pulse'&&!a.resolved&&s.clock-a.at>720&&s.clock-a.at<880&&lastParry!==a.at){await page.keyboard.press('f',{delay:60});lastParry=a.at;}await page.waitForTimeout(45);}})();
 const results=[];
 async function moveTo(x){
  let p=await state();const dir=x>p.x?1:-1,key=dir===1?'d':'a';await page.keyboard.down(key);let lastJump=0;
  for(let i=0;i<650;i++){
   p=await state();if(dir*(x-p.x)<=10)break;if(p.result)throw Error('Lost during traversal');
   const jump=await page.evaluate(dir=>{const s=window.__testGame.scene.getScene('MapReworkScene'),b=s.player.body;const obstacle=s.arena.isBlockingSolidAtWorld(b.center.x+dir*72,b.bottom-10);return ((b.blocked.down||b.touching.down)&&obstacle)||(!(b.blocked.down||b.touching.down)&&s.jumpCount===1&&b.velocity.y>-180&&obstacle);},dir);
   if(jump&&Date.now()-lastJump>450){await page.keyboard.press('Space',{delay:65});lastJump=Date.now();}await page.waitForTimeout(45);
  }
  await page.keyboard.up(key);await page.waitForTimeout(350);p=await state();console.log('route',x,p.x,p.y,p.hp);assert(Math.abs(x-p.x)<65,'route blocked at '+x);results.push({target:x,x:p.x,y:p.y,hp:p.hp});
 }
 await moveTo(3712);await page.keyboard.down('s');await page.waitForTimeout(2400);await page.keyboard.up('s');await page.keyboard.press('Space',{delay:65});await page.waitForTimeout(1200);
 assert((await state()).y>4200);await moveTo(5696);
 console.log('breaker',await state());await page.keyboard.press('e',{delay:65});assert.equal((await state()).power,'defense');
 await page.keyboard.press('e',{delay:65});assert.equal((await state()).power,'utility');
 await moveTo(6064);await page.keyboard.press('Space',{delay:65});await page.waitForTimeout(1500);
 console.log('board',await state());assert(Math.abs((await state()).y-4320)<5);
 await page.keyboard.press('e',{delay:65});await page.waitForTimeout(1000);
 await page.keyboard.press('g',{delay:65});const stopped=await state();await page.waitForTimeout(450);assert.equal((await state()).lift,stopped.lift);
 await page.keyboard.press('g',{delay:65});
 await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.lift.y===3040,null,{timeout:12000});
 assert(Math.abs((await state()).y-3040)<12);await page.screenshot({path:'docs/map-rework/P5-lift.png'});
 await moveTo(9536);await page.keyboard.press('g',{delay:65});assert.equal((await state()).power,'defense');
 for(let i=0;i<1300;i++){
  const s=await state();if(s.result)break;
  const aim=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter,t=e.turrets[1],b=s.boss.body,c=s.cameras.main;return {x:b.center.x-c.scrollX,y:b.center.y-c.scrollY,ready:t.state==='ready',distance:Math.hypot(b.center.x-t.x,b.center.y-t.y)};});
  if(aim.distance<650&&aim.x>0&&aim.x<1280&&aim.y>0&&aim.y<720){await page.mouse.move(aim.x,aim.y);if(aim.ready){await page.waitForTimeout(35);await page.keyboard.press('e',{delay:65});}}
  await page.waitForTimeout(60);
 }
 const final=await state();console.log('final',final);assert.equal(final.result,'victory');assert(final.logs.filter(l=>l.kind==='turret-hit').length>=4);assert(final.logs.some(l=>l.kind==='lift-arrived'));
 stop=true;await defend;
 await page.screenshot({path:'docs/map-rework/P5-victory.png'});
 const video=await page.evaluate(()=>new Promise(resolve=>{window.__recorder.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(window.__clips,{type:'video/webm'}));};window.__recorder.stop();}));fs.writeFileSync('docs/map-rework/P5-network-journey.webm',Buffer.from(video,'base64'));
 await page.keyboard.press('r',{delay:65});await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.clock<1000);const reset=await state();assert.equal(reset.hp,6);assert.equal(reset.bossHp,12);assert.equal(reset.power,'utility');assert.equal(reset.lift,4320);assert.deepEqual(errors,[]);
 fs.writeFileSync('docs/map-rework/P5-journey-results.json',JSON.stringify({results,final,reset,errors,scope:'Continuous keyboard and mouse journey: Cargo to Underport, power routing, lift ride with power loss/recovery, Defense aiming and four shell hits to victory. Initial fixture destroys all four P5 nodes; no actor repositioning, forced health, or debug activation during the continuous keyboard route. Battery B is the remaining gun.'},null,2));
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
