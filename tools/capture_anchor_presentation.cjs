const fs=require('fs'),path=require('path'),assert=require('assert/strict');const {createRequire}=require('module');
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const out=path.resolve(process.env.ANCHOR_PREVIEW_OUT||'artifacts/vfx/anchor-presentation');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});const errors=[];try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__anchorGame=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8004/?scene=rework&area=dock');await page.waitForFunction(()=>window.__anchorGame?.scene.getScene('FullPortScene')?.ready,null,{timeout:60000});assert.deepEqual(errors,[]);
 await page.evaluate(()=>{const s=window.__anchorGame.scene.getScene('FullPortScene');s.inspection=false;s.physics.world.pause();s.anims.pauseAll();s.panel.style.display='none';s.uiCamera.setVisible(false);s.encounter.pressure.cancel('fixture');s.bossTraversal.fx.clear();s.bossTraversal.cue?.setVisible(false);s.encounter.pressure.arsenal?.fx?.clear();s.encounter.clock=0;s.sys.sceneUpdate=(_t,dt)=>{s.art.update(_t);if(!s.overviewOpen)s.encounter.clock+=Math.min(dt,50);};});
 for(const facing of [1,-1])for(const degrees of (process.env.ANCHOR_PREVIEW_UP_DOWN?[-60,60]:[-60,0,60])){
  const name=`${facing>0?'right':'left'}-${degrees<0?'up':degrees>0?'down':'forward'}`;
  const data=await page.evaluate(async({facing,degrees})=>{
   const s=window.__anchorGame.scene.getScene('FullPortScene'),{grip,REACH}=await import('/src/Systems/vfx/AnchorGeometry.js');
   s.anchorPresentation.clear();s.place(s.boss,15300,5408);s.place(s.player,15300+facing*450,5408+(degrees<0?-350:degrees>0?350:0));s.cameras.main.setZoom(.48);
   await new Promise(resolve=>setTimeout(resolve,300));
   const aim=degrees*Math.PI/180,p=grip(15300,5408,facing,aim),id='preview-'+degrees+'-'+facing,at=s.encounter.clock;let fired=false,ended=false;
   const stream=s.game.canvas.captureStream(60),chunks=[],rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:9000000});
   const done=new Promise(resolve=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));resolve(btoa(str));};});rec.start();
   s.events.emit('anchor-windup',{castId:id,...p,facing,aimAngle:aim,radius:REACH,warningMs:1600});
   const tick=()=>{const t=s.encounter.clock-at;if(!fired&&t>=1600){fired=true;s.events.emit('anchor-release',{castId:id,aimAngle:aim,endX:p.x+facing*Math.cos(aim)*REACH,endY:p.y+Math.sin(aim)*REACH});}if(!ended&&t>=1780){ended=true;s.events.emit('anchor-endpoint',{castId:id,x:p.x+facing*Math.cos(aim)*REACH,y:p.y+Math.sin(aim)*REACH,grounded:false});}if(t>=3150){s.events.emit('anchor-end',{castId:id,reason:'complete'});s.events.off('postupdate',tick);rec.stop();}};s.events.on('postupdate',tick);return await done;
  },{facing,degrees});fs.writeFileSync(path.join(out,name+'.webm'),Buffer.from(data,'base64'));console.log('RECORDED',name);
 }
 // Actual M/R keyboard lifecycle check, using a manually emitted long windup.
 await page.evaluate(async()=>{const s=window.__anchorGame.scene.getScene('FullPortScene'),{grip}=await import('/src/Systems/vfx/AnchorGeometry.js');s.events.emit('anchor-windup',{castId:'pause',...grip(15300,5408,1,0),facing:1,aimAngle:0,warningMs:10000});});
 await page.keyboard.press('m');const before=await page.evaluate(()=>{const s=window.__anchorGame.scene.getScene('FullPortScene');return {clock:s.encounter.clock,open:s.overviewOpen,frame:s.anchorPresentation.cast.actor.frame.name};});await page.waitForTimeout(250);
 const after=await page.evaluate(()=>{const s=window.__anchorGame.scene.getScene('FullPortScene');return {clock:s.encounter.clock,open:s.overviewOpen,frame:s.anchorPresentation.cast.actor.frame.name};});assert.equal(before.open,true);assert.deepEqual(after,before);
 await page.keyboard.press('m');await page.keyboard.press('r');await page.waitForFunction(()=>{const s=window.__anchorGame.scene.getScene('FullPortScene');return s?.ready&&s.inspection&&!s.anchorPresentation.cast;});assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({errors,pause:{before,after},restart:true,scope:'Actual FullPortScene rendering, manually triggered seven-event presentation fixture; no natural AI/damage acceptance.',canvas:[1920,1080],zoom:.48},null,2));console.log('PASS browser M/R lifecycle and requested directional recordings');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
