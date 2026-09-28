const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
 await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p6');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.ready);
 const geometry=await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return JSON.stringify([s.arena.solidRects,s.arena.platformRects]);});
 await p.goto('http://127.0.0.1:8000/?scene=rework&map=p7');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.portArt);await p.waitForTimeout(500);
 assert.equal(await p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');s.encounter.stunUntil=Infinity;s.encounter.nextAttack=Infinity;return JSON.stringify([s.arena.solidRects,s.arena.platformRects]);}),geometry);
 const manifest=JSON.parse(fs.readFileSync('assets/images/rework/p7/port/manifest.json'));assert.equal(manifest.sourceMapSha256,crypto.createHash('sha256').update(fs.readFileSync('assets/tilemaps/MorningstarPort_P4.json')).digest('hex'));
 const position=async(x,feet)=>{await p.evaluate(({x,feet})=>{const s=window.__testGame.scene.getScene('MapReworkScene'),a=s.player;a.body.updateFromGameObject();a.x+=x-a.body.center.x;a.y+=feet-a.body.bottom;a.body.reset(a.x,a.y);a.setVelocity(0,0);}, {x,feet});await p.waitForTimeout(180);};
 const press=()=>p.keyboard.press('e',{delay:70});
 const state=()=>p.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter,a=s.portArt;return {near:e.interaction()?.key||e.interaction()?.type,power:e.power,lift:e.lift.y,bridge:e.bridgeOpen,spans:e.bridgeGeometry.length,gate:e.gateClosed,lights:a.dockLamps,pump:a.pumpRun,beacons:{...a.beacons},readout:a.readout.visible,clock:e.clock,hp:e.hp,shots:e.shots.length,turrets:e.turrets.map(t=>({state:t.state,disabled:!!t.disabled})),logs:e.logs};});
 const shots=[];
 for(const [name,x,feet] of [['entry',624,768],['dock',6784,3072],['underport',4984,3552],['defense',10064,3072],['east',11104,768],['bridge',2656,768],['core',7950,4352],['cargo-east',4300,2880]]){
  await position(x,feet);await p.screenshot({path:`docs/map-rework/P7-port-${name}.png`});shots.push({name,x,feet});
 }
 await position(6784,3072);assert.equal((await state()).near,'dock');await press();assert.equal((await state()).lights,false);
 await position(4984,3552);assert.equal((await state()).near,'pump');await press();assert.equal((await state()).pump,false);
 for(const [key,x] of [['entry',624],['east',11104]]){await position(x,768);assert.equal((await state()).near,key);await press();assert.equal((await state()).beacons[key],false);}
 await position(10064,3072);await press();await p.waitForTimeout(50);assert((await state()).readout);
 // Existing network controls keep their nearest-target priorities.
 await position(5696,4352);assert.equal((await state()).near,'p4_power');await press();assert.equal((await state()).power,'defense');await press();assert.equal((await state()).power,'utility');
 await position(2656,768);assert.equal((await state()).near,'p4_bridge_control');await press();assert.equal((await state()).spans,5);
 await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.damageStructure('bridge');});await p.waitForTimeout(40);await p.screenshot({path:'docs/map-rework/P7-port-bridge-damaged.png'});
 await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.damageStructure('bridge'));assert.equal((await state()).spans,4);
 await position(5696,4352);await press();assert.equal((await state()).power,'defense');
 await position(9536,2728);assert.equal((await state()).near,'p4_turret');await p.mouse.move(1000,200);await press();assert.equal((await state()).turrets[1].state,'charging');await p.waitForTimeout(1000);assert.equal((await state()).turrets[1].state,'cooldown');assert((await state()).logs.some(x=>x.kind==='turret-fired'));
 await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.damageStructure('battery');});await position(8256,2728);await p.screenshot({path:'docs/map-rework/P7-port-battery-damaged.png'});
 await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.damageStructure('battery'));await p.waitForTimeout(40);await p.screenshot({path:'docs/map-rework/P7-port-battery-destroyed.png'});assert((await state()).turrets[0].disabled);
 await position(5696,4352);await press();await position(5448,4352);assert.equal((await state()).near,'p4_gate_control');await press();assert((await state()).gate);
 await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;e.damageStructure('door');e.damageStructure('door');});assert(!(await state()).gate);
 await position(5856,4352);assert.equal((await state()).near,'p4_lift_call');await press();assert.equal((await state()).lift,4320);
 await position(6064,4320);assert.equal((await state()).near,'lift_ride');await press();await p.waitForTimeout(450);assert((await state()).lift<4320);
 await p.keyboard.press('m');const frozen=await state();await p.waitForTimeout(200);assert.equal((await state()).clock,frozen.clock);assert.equal((await state()).lift,frozen.lift);await p.keyboard.press('m');
 const final=await state();await p.keyboard.press('r');await p.waitForTimeout(500);const reset=await state();assert(reset.lights&&reset.pump&&reset.beacons.entry&&reset.beacons.east&&reset.spans===0&&reset.lift===4320);assert.deepEqual(errors,[]);
 fs.writeFileSync('docs/map-rework/P7-port-results.json',JSON.stringify({geometryUnchanged:true,sourceMapHashVerified:true,screenshots:shots,final,reset,errors,scope:'Position fixtures + real E input across all new controls and existing power/bridge/door/lift/turrets; damage fixtures verify visuals. Not P6 combat balance or a continuous full-map traversal.'},null,2));console.log('Full-port art, controls, dynamic states, pause and reset passed');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
