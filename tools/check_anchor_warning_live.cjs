const fs=require('fs'),path=require('path'),assert=require('assert/strict');const{createRequire}=require('module');const{chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const out=path.resolve('artifacts/vfx/anchor-warning-aim');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[],checks=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__g=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8004/?scene=rework&area=dock');await page.waitForFunction(()=>window.__g?.scene.getScene('FullPortScene')?.ready,null,{timeout:60000});
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.encounter.pressure.cancel('inspection');s.physics.world.pause();s.anims.pauseAll();s.sys.sceneUpdate=time=>s.art.update(time);s.inspection=false;s.panel.style.display='none';s.uiCamera.setVisible(false);s.bossTraversal.fx.clear();s.bossTraversal.cue?.setVisible(false);});
 for(const facing of [1,-1])for(const degrees of [-60,0,60]){
  const name=`${facing>0?'right':'left'}-${degrees<0?'up':degrees>0?'down':'forward'}`;
  const check=await page.evaluate(async({facing,degrees})=>{
   const s=window.__g.scene.getScene('FullPortScene'),{grip,REACH}=await import('/src/Systems/vfx/AnchorGeometry.js'),aim=degrees*Math.PI/180;
   s.anchorPresentation.clear();s.place(s.boss,15300,5408);s.place(s.player,15300+facing*450,5408);s.cameras.main.setZoom(.48);s.encounter.clock=0;
   const p=grip(15300,5408,facing,aim);s.events.emit('anchor-windup',{castId:'warning-check',...p,facing,aimAngle:aim,radius:REACH,warningMs:1600});s.encounter.clock=1350;s.anchorPresentation.update();
   const edge=s.anchorPresentation.effects.warning[1],fw=edge.frame.realWidth,fh=edge.frame.realHeight,m=edge.getWorldTransformMatrix();
   const toWorld=(u,v)=>m.transformPoint((edge.flipX?fw-u:u)-edge.displayOriginX,v-edge.displayOriginY);
   const pivot=toWorld(4,689),tip=toWorld(4+REACH*.48,689),expected={x:p.x+facing*Math.cos(aim)*REACH,y:p.y+Math.sin(aim)*REACH};
   const {anchorArcHits}=await import('/src/Systems/full-port/FullPortAnchorSweep.js');
   const probes=[];for(const rel of [-180,-120,-89,-45,0,45,89,120,180])for(const ratio of [.6,.99,1.01]){const a=aim+rel*Math.PI/180,x=p.x+facing*Math.cos(a)*REACH*ratio,y=p.y+Math.sin(a)*REACH*ratio;const actual=anchorArcHits({...p,direction:facing,aimAngle:aim},[x-.001,y-.001,.002,.002]),expected=ratio<1&&Math.cos(rel*Math.PI/180)>0;if(actual!==expected)throw Error('Warning/collision mismatch '+JSON.stringify({degrees,facing,rel,ratio,actual,expected}));probes.push({rel,ratio,actual});}
   window.__warningCheck={p,aim,facing,expected};
   return{degrees,facing,probes,pivot,origin:p,tip,expected,pivotErrorCanvas:Math.hypot(pivot.x-p.x,pivot.y-p.y)*.48,tipErrorCanvas:Math.hypot(tip.x-expected.x,tip.y-expected.y)*.48,rotations:s.anchorPresentation.effects.warning.map(o=>o.rotation),edgeScale:edge.scaleX};
  },{facing,degrees});assert(check.pivotErrorCanvas<.01);assert(check.tipErrorCanvas<.01);assert(check.rotations.every(r=>Math.abs(r-facing*degrees*Math.PI/180)<1e-9));
  await page.waitForTimeout(300);await page.locator('canvas').first().screenshot({path:path.join(out,name+'-warning.png')});checks.push(check);
  await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),q=window.__warningCheck;s.encounter.clock=1600;s.events.emit('anchor-release',{castId:'warning-check',aimAngle:q.aim,endX:q.expected.x,endY:q.expected.y});s.encounter.clock=1780;s.anchorPresentation.update();});await page.waitForTimeout(50);await page.locator('canvas').first().screenshot({path:path.join(out,name+'-endpoint.png')});
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'warning-geometry.json'),JSON.stringify({checks,errors,canvas:[1920,1080],zoom:.48,scope:'Frozen actual renderer geometry comparison; no gameplay overrides shipped.'},null,2));console.log('PASS actual Phaser transforms: 6 directions/facings, locked pivots and aimed edge positions < .01 canvas px');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
