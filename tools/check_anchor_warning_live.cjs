const fs=require('fs'),path=require('path'),assert=require('assert/strict');const{createRequire}=require('module');const{chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const out=path.resolve('artifacts/vfx/anchor-warning-approved');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[],checks=[];page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 // Test-only game handle; no production debug API.
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__g=new Phaser.Game(config);')});});
 const url='http://127.0.0.1:8004/?scene=rework&area=dock';await page.goto(url);await page.waitForFunction(()=>window.__g?.scene.getScene('FullPortScene')?.ready,null,{timeout:60000});
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.encounter.pressure.cancel('inspection');s.physics.world.pause();s.anims.pauseAll();s.sys.sceneUpdate=time=>s.art.update(time);s.inspection=false;s.panel.style.display='none';s.uiCamera.setVisible(false);});
 for(const facing of [1,-1])for(const degrees of [-60,0,60]){
  const name=`${facing>0?'right':'left'}-${degrees<0?'up':degrees>0?'down':'forward'}`;
  const check=await page.evaluate(async({facing,degrees})=>{
   const s=window.__g.scene.getScene('FullPortScene'),{grip,REACH}=await import('/src/Systems/vfx/AnchorGeometry.js'),aim=degrees*Math.PI/180;
   s.anchorWarningPresentation.clear();s.place(s.boss,15300,5408);s.place(s.player,15300+facing*450,5408);s.cameras.main.setZoom(.48);s.encounter.clock=0;
   const p=grip(15300,5408,facing,aim);s.events.emit('anchor-windup',{castId:'warning-check',...p,facing,aimAngle:aim,radius:REACH,warningMs:1600});s.encounter.clock=1350;s.anchorWarningPresentation.update();
   const edge=s.anchorWarningPresentation.warning[1],fw=edge.frame.realWidth,m=edge.getWorldTransformMatrix();
   const toWorld=(u,v)=>m.transformPoint((edge.flipX?fw-u:u)-edge.displayOriginX,v-edge.displayOriginY);
   const pivot=toWorld(4,689),tip=toWorld(4+REACH*.48,689),expected={x:p.x+facing*Math.cos(aim)*REACH,y:p.y+Math.sin(aim)*REACH};
   const {anchorArcHits}=await import('/src/Systems/full-port/FullPortAnchorSweep.js');
   const probes=[];for(const rel of [-180,-120,-89,-45,0,45,89,120,180])for(const ratio of [.6,.99,1.01]){const a=aim+rel*Math.PI/180,x=p.x+facing*Math.cos(a)*REACH*ratio,y=p.y+Math.sin(a)*REACH*ratio;const actual=anchorArcHits({...p,direction:facing,aimAngle:aim},[x-.001,y-.001,.002,.002]),expected=ratio<1&&Math.cos(rel*Math.PI/180)>0;if(actual!==expected)throw Error('Warning/collision mismatch');probes.push({rel,ratio,actual});}
   return{degrees,facing,probes,pivot,origin:p,tip,expected,pivotErrorCanvas:Math.hypot(pivot.x-p.x,pivot.y-p.y)*.48,tipErrorCanvas:Math.hypot(tip.x-expected.x,tip.y-expected.y)*.48,rotations:s.anchorWarningPresentation.warning.map(o=>o.rotation),edgeScale:edge.scaleX};
  },{facing,degrees});assert(check.pivotErrorCanvas<.01);assert(check.tipErrorCanvas<.01);assert(check.rotations.every(r=>Math.abs(r-facing*degrees*Math.PI/180)<1e-9));
  await page.waitForTimeout(300);await page.locator('canvas').first().screenshot({path:path.join(out,name+'-warning.png')});checks.push(check);
  await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.events.emit('anchor-end',{castId:'warning-check',reason:'cancel'});if(s.anchorWarningPresentation.warning.length)throw Error('cancel retained warning');});
 }
 // Reload real scene: player inputs and actual core emit/timing, no clock or damage override.
 await page.goto(url);await page.waitForFunction(()=>window.__g?.scene.getScene('FullPortScene')?.ready,null,{timeout:60000});await page.locator('[data-combat]').click();
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('inspection');s.place(s.player,15900,5408);s.place(s.boss,15300,5390);s.bossTraversal.phasing=false;e.nextAttack=Infinity;e.stunUntil=0;a.readyAt=0;window.__events=[];for(const name of ['anchor-windup','anchor-release','anchor-end'])s.events.on(name,d=>window.__events.push({name,clock:e.clock,...d}));});await page.waitForTimeout(1000);
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.place(s.boss,15300,5390);s.bossTraversal.phasing=false;if(!s.encounter.pressure.anchorSweep.start())throw Error('Core refused cast');window.__startX=s.player.body.center.x;window.__locked={...s.anchorWarningPresentation.cast};});
 await page.keyboard.down('d');await page.waitForTimeout(150);await page.keyboard.up('d');
 const movement=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');return{dx:s.player.body.center.x-window.__startX,locked:JSON.stringify(s.anchorWarningPresentation.cast)===JSON.stringify(window.__locked)};});assert(movement.dx>5);assert(movement.locked,'player movement must not move locked warning');
 await page.waitForTimeout(400);await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.panel.style.display='none';s.uiCamera.setVisible(false);});await page.locator('canvas').first().screenshot({path:path.join(out,'actual-core-warning.png')});
 await page.keyboard.press('m');const paused=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');return{clock:s.encounter.clock,fill:s.anchorWarningPresentation.warning[0].scaleX,open:s.overviewOpen};});assert(paused.open);await page.waitForTimeout(350);assert.deepEqual(await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');return{clock:s.encounter.clock,fill:s.anchorWarningPresentation.warning[0].scaleX,open:s.overviewOpen};}),paused);
 await page.keyboard.press('m');await page.waitForFunction(()=>window.__events.some(e=>e.name==='anchor-release'),null,{timeout:5000});assert.equal(await page.evaluate(()=>window.__g.scene.getScene('FullPortScene').anchorWarningPresentation.warning.length),0);
 await page.waitForFunction(()=>window.__events.some(e=>e.name==='anchor-end'),null,{timeout:5000});const events=await page.evaluate(()=>window.__events);
 // Restart during an active real windup, using the real R handler.
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),e=s.encounter,a=e.pressure.anchorSweep;e.pressure.cancel('test reset');s.place(s.player,15900,5408);s.place(s.boss,15300,5390);s.bossTraversal.phasing=false;e.stunUntil=0;a.readyAt=0;if(!a.start())throw Error('Core refused restart cast');window.__oldWarning=[...s.anchorWarningPresentation.warning];});
 await page.keyboard.press('r');await page.waitForFunction(()=>{const s=window.__g.scene.getScene('FullPortScene');return s.ready&&window.__oldWarning.every(o=>!o.active)&&s.anchorWarningPresentation.warning.length===0;},null,{timeout:60000});
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,movement,paused,events,restartClean:true,errors,canvas:[1920,1080],zoom:.48,scope:'6 renderer fixtures plus actual core cast with D movement, M pause/resume and R restart; no shipped debug overrides.'},null,2));console.log('PASS 6 official-camera transforms, 162 collision probes, actual core cast, D movement, M freeze, release/end cleanup and R restart');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
