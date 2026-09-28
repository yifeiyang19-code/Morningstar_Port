const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
 await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p6');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 const baseline=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return JSON.stringify([s.arena.solidRects,s.arena.platformRects]);});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p7');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.cargoArt);await p.waitForTimeout(400);
 const initial=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;e.stunUntil=Infinity;e.nextAttack=Infinity;e.nextDemolition=Infinity;return {geometry:JSON.stringify([s.arena.solidRects,s.arena.platformRects]),roof:s.cargoArt.roof.texture.key,crate:[s.cargoArt.load.displayWidth,s.cargoArt.load.displayHeight],roofSize:[s.cargoArt.roof.displayWidth,s.cargoArt.roof.displayHeight],body:[s.player.body.width,s.player.body.height,s.boss.body.width,s.boss.body.height]};});
 assert.equal(initial.geometry,baseline);assert.deepEqual(initial.crate,[160,160]);assert.deepEqual(initial.roofSize,[352,32]);
 await p.screenshot({path:'docs/map-rework/P7-gameplay.png'});
 // Actual E interaction drives the visual cargo, including pause and landing.
 await p.keyboard.press('e',{delay:65});await p.waitForTimeout(800);const falling=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {state:s.encounter.craneState,y:s.encounter.crateY,art:s.cargoArt.load.y};});assert.equal(falling.state,'falling');assert.equal(falling.y,falling.art);
 await p.keyboard.press('m');const paused=await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').cargoArt.load.y);await p.waitForTimeout(200);assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').cargoArt.load.y),paused);await p.keyboard.press('m');await p.waitForTimeout(1000);
 assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.craneState),'landed');
 // Review camera is only in this recorder; normal play retains centered 0.75 zoom.
 await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.cameras.main.stopFollow().setZoom(.5).centerOn(2688,2700);s.hud.setVisible(false);s.minimap.panel.setVisible(false);s.cameras.getCamera('rework-hud').visible=false;for(const o of s.children.list)if(o.type==='Text')o.setVisible(false);s.events.on('postupdate',()=>{for(const o of s.children.list)if(o.type==='Text')o.setVisible(false);});window.clips=[];window.rec=new MediaRecorder(s.game.canvas.captureStream(24),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});window.rec.ondataavailable=e=>window.clips.push(e.data);window.rec.start();});
 await p.waitForTimeout(100);await p.screenshot({path:'docs/map-rework/P7-intact.png'});
 await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.stunUntil=0;e.startDemolition('shelter');});await p.waitForTimeout(1700);
 assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').cargoArt.roof.texture.key),'p7-shelter-damaged');await p.screenshot({path:'docs/map-rework/P7-damaged.png'});
 await p.waitForTimeout(500);await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.startDemolition('shelter'));await p.waitForTimeout(2200);
 const destroyed=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return {roof:s.cargoArt.roof.visible,rubble:s.cargoArt.rubble.visible,collision:s.arena.solidRects.includes(s.encounter.roofRect)};});assert.deepEqual(destroyed,{roof:false,rubble:true,collision:false});await p.screenshot({path:'docs/map-rework/P7-destroyed.png'});
 const video=await p.evaluate(()=>new Promise(resolve=>{window.rec.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(window.clips,{type:'video/webm'}));};window.rec.stop();}));fs.writeFileSync('docs/map-rework/P7-destruction.webm',Buffer.from(video,'base64'));
 await p.keyboard.press('r');await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').cargoArt.roof.texture.key),'p7-shelter-intact');assert.deepEqual(errors,[]);
 delete initial.geometry;fs.writeFileSync('docs/map-rework/P7-art-results.json',JSON.stringify({geometryUnchanged:true,initial,falling,destroyed,errors,scope:'Actual E cargo, pause, two timed demolition attacks and reset. Review screenshots use a wider test camera. No P6 balance acceptance implied.'},null,2));console.log('P7 geometry parity, dimensions, cargo, pause, two-hit states and reset passed');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});


