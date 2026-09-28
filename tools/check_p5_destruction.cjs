const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
 await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p5');await p.waitForFunction(()=>Boolean(window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.breakables));
 await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;e.nextAttack=Infinity;e.nextDemolition=Infinity;s.cameras.main.stopFollow();s.cameras.main.centerOn(3080,2860);window.__chunks=[];window.__rec=new MediaRecorder(s.game.canvas.captureStream(30),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3000000});window.__rec.ondataavailable=e=>window.__chunks.push(e.data);window.__rec.start();e.startDemolition('shelter');});
 await p.waitForTimeout(1700);
 assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.node('shelter').state),'damaged');
 assert(await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return s.arena.solidRects.includes(s.encounter.roofRect);}));
 await p.waitForTimeout(500);await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.startDemolition('shelter'));await p.waitForTimeout(2200);
 const shelter=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {state:e.node('shelter').state,collision:s.arena.solidRects.includes(e.roofRect),logs:e.logs.filter(l=>l.kind.startsWith('structure-'))};});assert.equal(shelter.state,'destroyed');assert.equal(shelter.collision,false);
 await p.screenshot({path:'docs/map-rework/P5-shelter-destroyed.png'});
 const video=await p.evaluate(()=>new Promise(resolve=>{window.__rec.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(window.__chunks,{type:'video/webm'}));};window.__rec.stop();}));fs.writeFileSync('docs/map-rework/P5-destruction.webm',Buffer.from(video,'base64'));
 const combinations=[];
 for(let mask=0;mask<16;mask++){
  await p.keyboard.press('r');await p.waitForTimeout(300);await p.waitForFunction(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;return e.clock<600&&e.breakables.every(n=>n.hp===2);});
  const result=await p.evaluate(mask=>{
   const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;e.nextAttack=Infinity;e.nextDemolition=Infinity;e.stunUntil=Infinity;
   e.breakables.forEach((n,i)=>{if(mask&(1<<i)){e.damageStructure(n.key);e.damageStructure(n.key);}});
   const states=[];
   for(const power of ['utility','defense'])for(const bridge of [true,false])for(const door of [true,false]){
    if(e.power!==power)e.switchPower();
    if(e.bridgeOpen!==bridge)e.toggleBridge();
    if(e.gateClosed!==door)e.toggleGate();
    const roof=s.arena.solidRects.includes(e.roofRect),doorCollision=!!e.gateGeometry&&s.arena.solidRects.includes(e.gateGeometry.values);
    const bridgeCount=e.bridgeGeometry.length;
    states.push({power,bridge,door,roof,doorCollision,bridgeCount,gateClosed:e.gateClosed,bridgeOpen:e.bridgeOpen,cargoReusable:e.craneState==='ready',backupGun:!e.turrets[1].disabled});
   }
   const hp=e.bossHp;e.armTurret(e.turrets[0]);
   return {mask,states,disabledA:!!e.turrets[0].disabled,aState:e.turrets[0].state,hp,finalHp:e.bossHp};
  },mask);
  assert.equal(result.disabledA,!!(mask&8));if(mask&8)assert.equal(result.aState,'destroyed');assert.equal(result.hp,result.finalHp);
  for(const q of result.states){assert(q.cargoReusable&&q.backupGun);assert.equal(q.roof,!(mask&1));assert.equal(q.doorCollision,q.gateClosed);if(mask&2)assert(!q.gateClosed);assert.equal(q.bridgeCount,q.bridgeOpen?(mask&4?4:5):0);if(q.power==='defense')assert(!q.gateClosed);}
  combinations.push(result);
 }
 // A committed warning remains cancellable by actual environmental damage; pause freezes its clock.
 await p.keyboard.press('r');await p.waitForTimeout(300);await p.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.clock<600);
 await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.startDemolition('shelter'));await p.waitForTimeout(1000);await p.keyboard.press('m');
 const clock=await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.clock);await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.clock),clock);await p.keyboard.press('m');
 const interrupted=await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.damageBoss(1,'fixture-environment-hit');return {active:!!e.demolition,hp:e.node('shelter').hp};});assert(!interrupted.active&&interrupted.hp===2);
 assert.deepEqual(errors,[]);fs.writeFileSync('docs/map-rework/P5-destruction-results.json',JSON.stringify({shelter,combinations,interrupted,errors,scope:'16 destroyed/intact masks x 8 requested power/bridge/door configurations (128 sequences), actual two-hit breach timing, pause/interruption/reset. Direct state fixtures do not prove player traversal; separate continuous all-destroyed journey does that.'},null,2));console.log('P5: 128 configuration sequences, two-hit destruction, reset, pause and interruption passed');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
