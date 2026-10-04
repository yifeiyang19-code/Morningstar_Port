const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/vfx/anchor-radius-anchor-scale');fs.mkdirSync(out,{recursive:true});
const measure=JSON.parse(fs.readFileSync(path.join(root,'tmp/anchor-radius/measurement.json')));
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch(),body=await response.text();assert(body.includes('new Phaser.Game(config);'));await r.fulfill({response,body:body.replace('new Phaser.Game(config);','window.__radiusGame = new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8004/?scene=rework&area=cargo');await page.waitForFunction(()=>window.__radiusGame?.scene.getScene('FullPortScene')?.ready,{},{timeout:60000});
 await page.evaluate(async()=>{const s=window.__radiusGame.scene.getScene('FullPortScene');s.physics.world.pause();s.anims.pauseAll();s.update=()=>{};s.boss.setVisible(false);s.panel.style.display='none';s.uiCamera.setVisible(false);s.cameras.main.stopFollow();
  await new Promise(resolve=>{s.load.spritesheet('measure-mech','tmp/anchor-radius/anchor-overhead-strike/directional-release.png',{frameWidth:192,frameHeight:192});s.load.spritesheet('measure-chain','tmp/anchor-radius/anchor-overhead-strike/chain-segment-directions.png',{frameWidth:48,frameHeight:48});s.load.spritesheet('measure-anchor','tmp/anchor-radius/anchor-materialization/anchor-physical-directions.png',{frameWidth:144,frameHeight:144});s.load.once('complete',resolve);s.load.start();});window.__radiusObjects=[];
 });
 const results=[];
 for(const facing of [1,-1])for(const angle of [-60,0,60]){
  const result=await page.evaluate(({measure,angle,facing})=>{const s=window.__radiusGame.scene.getScene('FullPortScene'),cam=s.cameras.main,S=25/6,A=measure.anchorScale,T=25/12,R=measure.continuousAngleConservativeRadius,rad=angle*Math.PI/180,pose=Math.round((angle+90)/5),socket=measure.grips[pose].sockets.grip;
   for(const o of window.__radiusObjects)o.destroy();const objects=window.__radiusObjects=[];const add=o=>{objects.push(o);s.uiCamera.ignore(o);return o;};
   const body={x:4000,y:5750},grip={x:body.x+facing*(socket.x-96)*S,y:body.y+(socket.y-128)*S};
   const eye={x:grip.x+facing*Math.cos(rad)*1200,y:grip.y+Math.sin(rad)*1200};
   // Measurement fixture only. Player remains at camera center; view pans to contain the inspected endpoint.
   const center={x:grip.x+facing*350,y:grip.y+(angle<0?-280:angle>0?280:0)};s.place(s.player,center.x,center.y+35);cam.setZoom(.48);cam.centerOn(center.x,center.y);
   add(s.add.sprite(body.x,body.y,'measure-mech',pose).setOrigin(.5,128/192).setScale(S).setFlipX(facing<0).setDepth(600));
   const direction=((Math.round(angle/5)%72)+72)%72;
   // 12 physical 100-world-unit segments; two unchanged 50-world-unit texture pieces per segment.
   for(let j=0;j<24;j++){const d=(j+.5)*50;add(s.add.sprite(grip.x+facing*Math.cos(rad)*d,grip.y+Math.sin(rad)*d,'measure-chain',direction).setScale(T).setFlipX(facing<0).setDepth(601));}
   add(s.add.sprite(eye.x,eye.y,'measure-anchor',direction).setScale(A).setFlipX(facing<0).setDepth(602));
   const g=add(s.add.graphics().setDepth(650));for(const [radius,color]of[[1314,0xff6470],[1200,0x68d9ff],[R,0xffdc69]]){g.lineStyle(2/.48,color,.8);g.beginPath();for(let i=0;i<=180;i++){const a=(-90+i)*Math.PI/180,x=grip.x+facing*Math.cos(a)*radius,y=grip.y+Math.sin(a)*radius;if(i===0)g.moveTo(x,y);else g.lineTo(x,y);}g.strokePath();}
   g.lineStyle(1/.48,0xffffff,.8);g.lineBetween(grip.x,grip.y,eye.x,eye.y);g.fillStyle(0xffffff,1);g.fillCircle(grip.x,grip.y,5);g.fillCircle(eye.x,eye.y,5);
   const rec=measure.frames[direction],offset=rec.farPixelOffset,tip={x:eye.x+facing*offset[0]*A,y:eye.y+offset[1]*A};g.fillStyle(0xffdc69,1);g.fillCircle(tip.x,tip.y,5);
   add(s.add.text(center.x-1850,center.y-1010,`RADIUS MEASUREMENT ONLY | ${facing>0?'RIGHT':'LEFT'} ${angle} deg\n1920 x 1080 | zoom 0.48\nRED confirmed 1314 | CYAN chain-eye 1200 | GOLD measured ${R}\n12 x 24 source px x 25/6; anchor scale 25/6 (previously 25/12)\nNo damage / no terrain clipping / pose fixture`,{fontFamily:'monospace',fontSize:'34px',color:'#ffffff',backgroundColor:'#081b2ae6',padding:{x:12,y:10}}).setDepth(700));
   return {facing,angle,pose,socket,grip,eye,tip,chainDistance:Math.hypot(eye.x-grip.x,eye.y-grip.y),tipDistance:Math.hypot(tip.x-grip.x,tip.y-grip.y),outside1314Canvas:(Math.hypot(tip.x-grip.x,tip.y-grip.y)-1314)*.48,tipToBoundaryCanvas:(R-Math.hypot(tip.x-grip.x,tip.y-grip.y))*.48,canvas:[s.game.canvas.width,s.game.canvas.height],zoom:cam.zoom};
  },{measure,angle,facing});
  await page.waitForTimeout(150);assert(Math.abs(result.chainDistance-1200)<1e-7);assert(result.tipDistance<=measure.continuousAngleConservativeRadius);assert(result.tipToBoundaryCanvas>=0&&result.tipToBoundaryCanvas<1.5);assert(result.outside1314Canvas>50);assert.deepEqual(result.canvas,[1920,1080]);assert.equal(result.zoom,.48);
  const file=`${facing>0?'right':'left'}-${angle<0?'up':angle>0?'down':'forward'}.png`;await page.locator('canvas').first().screenshot({path:path.join(out,file)});results.push({...result,file});
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'measurement.json'),JSON.stringify({...measure,results,errors,fixture:'Actual FullPortScene renderer. Pose/position/camera frozen for measurement, not natural skill or traversal acceptance.',recommendedRadius:measure.continuousAngleConservativeRadius},null,2));console.log(JSON.stringify({status:'PASS',maximumReach:measure.maximumReach,anchorEyeRadius:measure.anchorEyeRadiusMax,recommendedRadius:measure.continuousAngleConservativeRadius,results},null,2));
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
