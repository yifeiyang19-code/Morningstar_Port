const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
 await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await p.goto('http://127.0.0.1:8000/?scene=rework');
 await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.encounter.nextAttack=Infinity;s.encounter.nextDemolition=Infinity;s.encounter.stunUntil=Infinity;window.samples=[];s.game.events.on('postrender',()=>{if(!s.ready||!s.player?.body)return;const c=s.cameras.main,b=s.player.body;const v=c.matrix.transformPoint(b.center.x-c.scrollX,b.center.y-c.scrollY);window.samples.push({dx:v.x-c.width/2,dy:v.y-c.height/2});});});
 await p.keyboard.down('d');await p.waitForTimeout(500);await p.keyboard.press('Space');await p.waitForTimeout(400);await p.keyboard.up('d');
 await p.keyboard.press('d');await p.keyboard.down('d');await p.waitForTimeout(200);await p.keyboard.up('d');
 await p.mouse.move(850,360);await p.keyboard.press('q');await p.waitForTimeout(500);
 const normal=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),c=s.cameras.main,u=s.cameras.getCamera('rework-hud'),point=s.input.activePointer.positionToCamera(c);return {zoom:c.zoom,width:c.worldView.width,height:c.worldView.height,hudZoom:u.zoom,hudX:s.hud.x,hudY:s.hud.y,cameras:s.cameras.cameras.length,aimError:point.x-(c.scrollX+c.width/2+(850-c.width/2)/c.zoom),samples:window.samples};});
 assert.equal(normal.zoom,.32);assert.equal(normal.cameras,2);assert.equal(normal.hudZoom,1);assert(Math.abs(normal.aimError)<.01);
 for(const sample of normal.samples){assert(Math.abs(sample.dx)<.01,JSON.stringify(sample));assert(Math.abs(sample.dy)<.01,JSON.stringify(sample));}
 await p.screenshot({path:'docs/map-rework/Camera-wide-centered.png'});
 await p.keyboard.press('m');await p.waitForTimeout(100);assert(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').overview.visible));await p.keyboard.press('m');
 await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.player.body.reset(32,400);});await p.waitForTimeout(150);
 const edge=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');const c=s.cameras.main,v=c.matrix.transformPoint(s.player.body.center.x-c.scrollX,s.player.body.center.y-c.scrollY);return {dx:v.x-c.width/2,dy:v.y-c.height/2};});assert(Math.abs(edge.dx)<.01&&Math.abs(edge.dy)<.01);
 await p.keyboard.press('r');await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').cameras.cameras.length),2);
 assert.deepEqual(errors,[]);normal.maxCenterError=Math.max(...normal.samples.map(s=>Math.max(Math.abs(s.dx),Math.abs(s.dy))));normal.sampleCount=normal.samples.length;delete normal.samples;
 fs.writeFileSync('docs/map-rework/Camera-check.json',JSON.stringify({normal,edge,errors},null,2));console.log({normal,edge,errors});
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});


