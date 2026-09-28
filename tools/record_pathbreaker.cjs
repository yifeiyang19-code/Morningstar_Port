const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
  await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
  await page.goto('http://127.0.0.1:8000/?scene=rework&map=p4');
  await page.waitForFunction(()=>Boolean(window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.pressure?.arsenal));
  await page.mouse.click(640,360);
  await page.evaluate(async()=>{
   const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;
   e.pressure.cancel('recording-setup');e.action=null;e.stunUntil=Infinity;e.nextAttack=Infinity;
   for(const [actor,x] of [[s.player,2288],[s.boss,2688]]){actor.body.updateFromGameObject();actor.x+=x-actor.body.center.x;actor.y+=3072-actor.body.bottom;actor.body.reset(actor.x,actor.y);actor.setVelocity(0,0);}
   s.cameras.main.stopFollow();s.cameras.main.setZoom(1.35).centerOn(2450,2900);
   s.events.on('postupdate',()=>{for(const o of s.children.list)if(o.type==='Text')o.setVisible(false);s.minimap.panel.setVisible(false);});
   const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
   const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
   const stream=canvas.captureStream(60);let audio=false;
   if(s.sound.context&&s.sound.masterVolumeNode){await s.sound.context.resume();const destination=s.sound.context.createMediaStreamDestination();s.sound.masterVolumeNode.connect(destination);destination.stream.getAudioTracks().forEach(t=>stream.addTrack(t));audio=true;}
   const data=[],recorder=new MediaRecorder(stream,{mimeType:audio?'video/webm;codecs=vp9,opus':'video/webm;codecs=vp9',videoBitsPerSecond:6000000});
   window.__capture={recorder,data,canvas,stream,audio,stop:false,frames:0,poses:{blue:new Set()},maxGhosts:0,maxSoleDrift:0};
   recorder.ondataavailable=event=>{if(event.data.size)data.push(event.data);};
   function draw(){
    const a=e.pressure.arsenal.action,cap=window.__capture;
    c.drawImage(s.game.canvas,0,0,1280,720);c.fillStyle='#111b27';c.fillRect(0,0,1280,112);
    c.fillStyle='#edf5fc';c.font='bold 27px system-ui';c.fillText('开路者 · 蓝色机体地面注能',34,42);
    c.fillStyle='#adbfce';c.font='17px system-ui';c.fillText('原机体像素动作 / 游戏内实录 / 正常速度',34,76);
    const age=a?e.clock-a.at:0,count=e.logs.filter(l=>l.kind==='current-emitted').length;
    const label=!a?(count?'释放完成':'准备'):age<540?'右臂向前伸出':age<650?'前臂转向地面':age<900?'电能汇聚':age<1750?'向地面注入电能':age<2200?'抬臂收势':'电弧沿地面前进';
    c.fillStyle='#9aeeff';c.font='22px system-ui';c.fillText(label,850,43);c.font='17px system-ui';c.fillText(`已释放电弧 ${count} / 3`,850,77);
    const pose=e.pressure.arsenal.currentPose;if(pose){cap.poses.blue.add(pose.frame.name);const renderedSole=pose.y+(112-pose.displayOriginY)*pose.scaleY,originalSole=s.boss.y+(96-s.boss.displayOriginY)*s.boss.scaleY;cap.maxSoleDrift=Math.max(cap.maxSoleDrift,Math.abs(renderedSole-originalSole));}
    cap.frames++;if(!cap.stop)requestAnimationFrame(draw);
   }
   draw();recorder.start(200);
  });
  await page.waitForTimeout(700);
  await page.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.stunUntil=0;e.pressure.arsenal.start('current');});
  await page.waitForTimeout(1300);
  const poster=await page.evaluate(()=>window.__capture.canvas.toDataURL('image/png').split(',')[1]);
  fs.writeFileSync('docs/map-rework/Pathbreaker-full-action-poster.png',Buffer.from(poster,'base64'));
  await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.logs.some(l=>l.kind==='arsenal-ended'&&l.attack==='current'));
  await page.evaluate(()=>{window.__testGame.scene.getScene('MapReworkScene').encounter.stunUntil=Infinity;});
  await page.waitForTimeout(900);
  const result=await page.evaluate(()=>new Promise(resolve=>{
   const cap=window.__capture,e=window.__testGame.scene.getScene('MapReworkScene').encounter;
   cap.recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>{cap.stop=true;cap.stream.getTracks().forEach(t=>t.stop());resolve({video:reader.result.split(',')[1],audio:cap.audio,frames:cap.frames,poses:Object.fromEntries(Object.entries(cap.poses).map(([k,v])=>[k,[...v]])),maxGhosts:cap.maxGhosts,maxSoleDrift:cap.maxSoleDrift,hp:e.hp,emissions:e.logs.filter(l=>l.kind==='current-emitted').length,bossVisible:e.scene.boss.visible,bossTexture:e.scene.boss.texture.key,objects:e.pressure.arsenal.objects.length});};reader.readAsDataURL(new Blob(cap.data,{type:'video/webm'}));};cap.recorder.stop();
  }));
  assert.equal(result.maxSoleDrift,0);assert.equal(result.emissions,3);assert.equal(result.bossVisible,true);assert.equal(result.objects,0);assert.equal(result.poses.blue.length,11);assert.deepEqual(errors,[]);
  fs.writeFileSync('docs/map-rework/Pathbreaker-full-action.webm',Buffer.from(result.video,'base64'));delete result.video;
  result.scope='Actual P4 renderer and ability. Recording fixture positions actors, starts the cast, frames camera, hides HUD and adds recording captions. Damage, original blue mech articulated frames, ground injection and traveling arcs run normally. No gameplay speed change.';
  result.errors=errors;fs.writeFileSync('docs/map-rework/Pathbreaker-recording-results.json',JSON.stringify(result,null,2));console.log(result);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
