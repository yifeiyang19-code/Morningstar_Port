const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {createRequire}=require('module');
const {chromium}=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const out=path.resolve('artifacts/vfx/magnetic-adapter');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__g=new Phaser.Game(config);')});});
 await page.goto('http://127.0.0.1:8004/?scene=rework&area=west');
 await page.waitForFunction(()=>window.__g?.scene.getScene('FullPortScene')?.ready,null,{timeout:60000});
 await page.locator('[data-combat]').click();
 // Hold the real key until the requested state is observed; a slow frame must not lose keyup.
 const mapKey=async open=>{await page.keyboard.down('m');try{await page.waitForFunction(open=>window.__g.scene.getScene('FullPortScene').overviewOpen===open,open,{timeout:5000});}finally{await page.keyboard.up('m');}await page.waitForTimeout(70);};
 // Manual event/state fixture for the approved ripple only. This does not claim full v2 skill acceptance.
 await page.evaluate(()=>{
  const s=window.__g.scene.getScene('FullPortScene'),e=s.encounter;e.nextAttack=Infinity;
  const p=s.player.body.center,castId='magnetic-adapter-fixture';
  const state=window.__magneticState={castId,stage:'gather',magnetized:null,crates:[{castId,crateId:1,mode:'gather',x:p.x,y:p.y},{castId,crateId:2,mode:'gather',x:p.x+40,y:p.y}]};
  e.pressure.magnetic.presentationState=()=>state;
  s.events.emit('magnetic-gather',{castId,boss:{x:s.boss.body.center.x,y:s.boss.body.center.y},crates:state.crates.map(c=>({id:c.crateId,x:c.x,y:c.y,slotX:c.x,slotY:c.y-80}))});
  state.stage='volley';state.crates[0].mode='shot';state.crates[1].mode='home-windup';state.magnetized={castId,until:e.clock+3000};
  s.events.emit('magnetic-fire',{castId,crateId:1,x:p.x,y:p.y,dx:1,dy:0,speed:1600});
  s.events.emit('magnetic-magnetize',{castId,x:p.x,y:p.y,durationMs:3000,crateIds:[2]});
  s.events.emit('magnetic-home',{castId,crateId:2,x:p.x+40,y:p.y,windupMs:400});
  window.__oldMagnetic=s.magneticPresentation;
 });
 await mapKey(true);
 const paused=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),c=s.magneticPresentation.casts.get('magnetic-adapter-fixture');return{open:s.overviewOpen,clock:s.encounter.clock,crates:[...c.crates.values()],magnetized:c.magnetized,events:s.magneticPresentation.metrics.events,field:[...s.magneticPresentation.effects.fields.values()].filter(f=>f.sprite?.active).map(f=>({frame:f.sprite.frame.name,x:f.sprite.x,y:f.sprite.y}))};});
 assert(paused.open);assert.equal(paused.field.length,1);await page.waitForTimeout(250);
 assert.deepEqual(await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),c=s.magneticPresentation.casts.get('magnetic-adapter-fixture');return{open:s.overviewOpen,clock:s.encounter.clock,crates:[...c.crates.values()],magnetized:c.magnetized,events:s.magneticPresentation.metrics.events,field:[...s.magneticPresentation.effects.fields.values()].filter(f=>f.sprite?.active).map(f=>({frame:f.sprite.frame.name,x:f.sprite.x,y:f.sprite.y}))};}),paused);
 await mapKey(false);
 await page.waitForFunction(()=>!window.__g.scene.getScene('FullPortScene').overviewOpen);
 const startX=await page.evaluate(()=>window.__g.scene.getScene('FullPortScene').player.body.center.x);
 await page.keyboard.down('d');await page.waitForTimeout(130);await page.keyboard.up('d');
 const movedX=await page.evaluate(()=>window.__g.scene.getScene('FullPortScene').player.body.center.x);const movementState=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');return{x:s.player.body.center.x,y:s.player.body.center.y,overview:s.overviewOpen,inspection:s.inspection,locked:s.controlsLocked,velocity:s.player.body.velocity,blocked:s.player.body.blocked,result:s.encounter.result};});assert(movedX-startX>5,JSON.stringify({startX,movedX,movementState}));
 const field=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),f=s.magneticPresentation.effects.fields.get('magnetic-adapter-fixture'),center=s.boss.getCenter();return {active:!!f?.sprite?.active,frame:f?.sprite?.frame.name,x:f?.sprite?.x,y:f?.sprite?.y,center:{x:center.x,y:center.y},scale:f?.sprite?.scaleX,depth:f?.sprite?.depth,canvas:[s.scale.width,s.scale.height],zoom:s.cameras.main.zoom};});
 assert(field.active);assert(Math.abs(field.x-field.center.x)<.01&&Math.abs(field.y-field.center.y)<.01);assert.equal(field.scale,25/12);assert.deepEqual(field.canvas,[1920,1080]);assert.equal(field.zoom,.48);
 await page.evaluate(()=>{window.__g.scene.getScene('FullPortScene').panel.style.display='none';});
 await page.locator('canvas').first().screenshot({path:path.join(out,'formal-scene-magnetic-field.png')});
 const retained=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),state=window.__magneticState;state.castId=null;state.stage=null;s.events.emit('magnetic-end',{castId:'magnetic-adapter-fixture',reason:'complete'});s.magneticPresentation.update();const c=s.magneticPresentation.casts.get('magnetic-adapter-fixture');return{ended:c.ended,modes:[...c.crates.values()].map(b=>b.mode),magnetized:!!c.magnetized,status:s.magneticPresentation.status,textures:s.textures.getTextureKeys().filter(k=>k.startsWith('vfx-package:skill.rail-tether:')),fieldActive:s.magneticPresentation.effects.hasActive(c),objects:c.objects.length};});
 assert(retained.ended&&retained.magnetized);assert.deepEqual(retained.modes,['shot','home-windup']);assert.equal(retained.status,'awaiting-review');assert.deepEqual(retained.textures,['vfx-package:skill.rail-tether:magnetic-field']);assert.equal(retained.fieldActive,false);assert.equal(retained.objects,0);
 const demagnetized=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),state=window.__magneticState;state.magnetized=null;state.crates[1].mode='drop';s.events.emit('magnetic-demagnetize',{castId:'magnetic-adapter-fixture',reason:'blink'});s.magneticPresentation.update();const c=s.magneticPresentation.casts.get('magnetic-adapter-fixture');return{magnetized:c.magnetized,modes:[...c.crates.values()].map(b=>b.mode)};});
 assert.equal(demagnetized.magnetized,null);assert.deepEqual(demagnetized.modes,['shot','drop']);
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');s.panel.style.display='none';});
 // Reopen a fresh visual cast so R is tested while the approved sprite is still active.
 await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene'),castId='magnetic-retry-fixture';s.events.emit('magnetic-gather',{castId,boss:{x:0,y:0},crates:[]});window.__retryField=s.magneticPresentation.effects.fields.get(castId).sprite;});
 assert(await page.evaluate(()=>window.__retryField.active));
 await page.keyboard.down('r');await page.waitForTimeout(70);await page.keyboard.up('r');
 await page.waitForFunction(()=>{const s=window.__g.scene.getScene('FullPortScene');return s.ready&&window.__oldMagnetic.dead&&window.__oldMagnetic.casts.size===0&&s.magneticPresentation.casts.size===0;},null,{timeout:60000});
 const clean=await page.evaluate(()=>{const s=window.__g.scene.getScene('FullPortScene');return{oldDead:window.__oldMagnetic.dead,oldFieldActive:!!window.__retryField.active,newFields:s.magneticPresentation.effects.fields.size,newListeners:[...s.magneticPresentation.handlers.keys()].map(k=>s.events.listenerCount(k))};});
 assert.equal(clean.oldFieldActive,false);assert.equal(clean.newFields,0);assert(clean.newListeners.every(n=>n===1));assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({scope:'Approved magnetic-field driver via manual magnetic events and a test-only state view, with real D/M/R. Not full v2 skill or integrated action acceptance.',canvas:[1920,1080],paused,field,movement:movedX-startX,retained,demagnetized,clean,errors},null,2));
 console.log('PASS magnetic adapter fixture: D/M/R, per-crate retention, demagnetize, restart listeners; only approved magnetic-field loaded; sprite pause/visual centre/end/R cleanup');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
