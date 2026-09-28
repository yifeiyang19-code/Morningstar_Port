const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
const reports=[];
for(const style of ['repeat','vary']){
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
 await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p6');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.memory);
 await p.waitForTimeout(500);await p.evaluate(style=>{
  const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;
  const place=(a,x)=>{a.body.updateFromGameObject();a.x+=x-a.body.center.x;a.y+=3072-a.body.bottom;a.body.reset(a.x,a.y);a.setVelocity(0,0);};place(s.player,2850);place(s.boss,3400);
  e.stunUntil=Infinity;e.nextAttack=Infinity;e.nextDemolition=Infinity;e.memory.seed=613;
  e.log('test-fixture',{style,description:'Same starting positions and seed. Attacks held during keyboard observation, then released. No position changes after setup.'});
  e.say(`CONTROLLED TEST / ${style}: attacks held during observation; real keyboard movement.`);e.messageUntil=Infinity;
  window.chunks=[];window.recorder=new MediaRecorder(s.game.canvas.captureStream(24),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1400000});window.recorder.ondataavailable=e=>window.chunks.push(e.data);window.recorder.start();
 },style);
 const move=async x=>{const start=await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').player.body.center.x),dir=Math.sign(x-start),key=dir>0?'d':'a';await p.keyboard.down(key);for(let i=0;i<100;i++){const current=await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').player.body.center.x);if(dir*(x-current)<8)break;await p.waitForTimeout(35);}await p.keyboard.up(key);await p.waitForTimeout(130);};
 for(let i=0;i<3;i++){
  await move(3080);await p.waitForTimeout(style==='repeat'?1550:120);console.log(await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;return {player:{x:s.player.body.center.x,feet:s.player.body.bottom},boss:{x:s.boss.body.center.x,y:s.boss.body.center.y},covered:e.covered(),exits:[e.walkingExit(e.shelter.x-s.player.body.width),e.walkingExit(e.shelter.x+e.shelter.width+s.player.body.width)],memory:e.memory.snapshot()};}));
  if(i<2){await move(2850);await p.waitForTimeout(style==='repeat'?1100:2530);}
 }
 await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.stunUntil=0;e.nextAttack=0;e.nextDemolition=0;e.nextLearningDecision=0;e.memory.seed=613;e.log('test-release');});
 await p.waitForTimeout(180);await move(2820);await p.waitForTimeout(1600);
 const report=await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;return {memory:e.memory.snapshot(),hp:e.hp,shelter:e.node('shelter').state,logs:e.audit,cargoReusable:e.craneState==='ready',backupGun:!e.turrets[1].disabled};});
 assert.equal(report.hp,6);assert(report.cargoReusable&&report.backupGun);assert.deepEqual(errors,[]);
 if(style==='repeat'){assert.equal(report.memory.shelter.count,3);assert.equal(report.shelter,'damaged');assert(report.logs.some(x=>x.kind==='learning-decision'&&x.selected==='breach'));}
 else{assert(!report.logs.some(x=>x.kind==='structure-warning'));assert(!report.memory.shelter||report.memory.shelter.count<3);}
 const video=await p.evaluate(()=>new Promise(resolve=>{window.recorder.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(window.chunks,{type:'video/webm'}));};window.recorder.stop();}));
 fs.writeFileSync(`docs/map-rework/P6-${style}.webm`,Buffer.from(video,'base64'));reports.push({style,...report});await p.close();console.log(style,'passed');
}
fs.writeFileSync('docs/map-rework/P6-comparison-results.json',JSON.stringify({scope:'Controlled comparison, same seed/positions. Real keyboard shelter visits, observation attacks held; scheduler released afterward. Repeated-use player escapes learned breach without damage. Not an unrestricted encounter or full-map completion.',reports},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});


