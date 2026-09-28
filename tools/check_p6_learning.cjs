const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE}));
await p.route('**/src/main.js',async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
await p.goto('http://127.0.0.1:8000/?scene=rework&map=p6');await p.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter?.memory);
const result=await p.evaluate(async()=>{
 const s=window.__testGame.scene.getScene('MapReworkScene'),e=s.encounter;s.physics.world.pause();s.controlsLocked=true;
 const place=(actor,x,feet)=>{actor.body.reset(x,actor.y);actor.y+=feet-actor.body.bottom;actor.body.reset(actor.x,actor.y);};
 place(s.boss,3400,3072);place(s.player,3080,3072);
 const step=(ms)=>{e.clock+=ms;e.nextObservation=0;e.observePlayer();};
 const visit=()=>{place(s.player,2860,3072);step(200);step(1000);place(s.player,3080,3072);step(200);step(1300);};
 step(200);step(1300);const one=e.memory.score('shelter');step(8000);const longStay=e.memory.snapshot();
 visit();visit();const repeated=e.memory.snapshot();
 // A wall blocking one walking exit invalidates the opportunity.
 e.coverEpisode=null;s.arena.solidRects.push([3300,2900,32,172]);step(200);step(1300);const blocked=e.memory.snapshot();s.arena.solidRects.pop();
 e.coverEpisode=null;place(s.boss,9000,3072);step(200);step(1300);const unseen=e.memory.snapshot();place(s.boss,3400,3072);
 // Locked actions cannot be replaced even with strong evidence.
 e.memory.observe('shelter',e.clock,{fixture:true});e.memory.observe('shelter',e.clock,{fixture:true});
 e.pressure.start('gravity');const locked=e.pressure.action;e.updateBoss(16);const sameAction=e.pressure.action===locked;
 e.pressure.cancel('test');e.stunUntil=0;e.nextAttack=0;e.nextDemolition=0;e.nextLearningDecision=0;e.memory.seed=613;
 e.updateBoss(16);const decision=e.audit.filter(x=>x.kind==='learning-decision').at(-1);const demolition=!!e.demolition;
 const timing=e.audit.findLast(x=>x.kind==='structure-warning');
 e.damageBoss(1,'cargo-hit');const cancelled=!e.demolition,stun=e.stunUntil;
 e.damageBoss(1,'cargo-hit');const weapons=e.memory.snapshot();
 e.clock=stun+1;e.nextAttack=0;e.nextLearningDecision=0;e.nextDemolition=Infinity;e.pressure.nextGravity=0;e.memory.seed=613;place(s.player,3400,3072);place(s.boss,3650,3072);e.updateBoss(16);
 const weaponDecision=e.audit.filter(x=>x.kind==='learning-decision').at(-1);
 e.pressure.cancel('test');e.parrySuccess();e.nextLearningDecision=0;e.nextAttack=0;e.updateBoss(16);const parrySafe=e.clock<e.stunUntil&&!e.demolition&&!e.pressure.action;
 e.memory.advance(e.clock+240000);const decayed=e.memory.snapshot();
 const {default:Memory}=await import('/src/Systems/BossLearningMemory.js');const a=new Memory(()=>{}),b=new Memory(()=>{});const choices=[{kind:'standard',weight:3},{kind:'breach',weight:6}];const deterministic=Array.from({length:20},()=>a.choose(choices)===b.choose(choices)).every(Boolean);
 e.power='defense';e.armTurret(e.turrets[1]);e.clock+=1000;e.updateTurrets(0);
 const shellSource=e.shots[0]?.facility===e.turrets[1].id;
 for(const n of e.breakables)while(n.hp)e.damageStructure(n.key);
 const fallback={gun:!e.turrets[1].disabled,cargo:e.craneState==='ready',shelter:!e.shelterAlive,door:!e.gateClosed,bridgeDisabled:e.nodes.find(n=>n.id===e.node('bridge').id).disabled};
 return {one,longStay,repeated,blocked,unseen,sameAction,decision,demolition,timing,cancelled,weapons,weaponDecision,parrySafe,decayed,deterministic,shellSource,fallback,audit:e.audit};
});
assert.equal(result.one,1);assert.equal(result.longStay.shelter.count,1);assert.equal(result.repeated.shelter.count,3);assert.equal(result.blocked.shelter.count,3);assert.equal(result.unseen.shelter.count,3);assert(result.sameAction&&result.demolition&&result.cancelled&&result.parrySafe&&result.deterministic&&result.shellSource);assert(Object.values(result.fallback).every(Boolean));assert.equal(result.timing.warning,1500);assert.equal(result.timing.commit,900);assert(result.weaponDecision.candidates.some(c=>c.kind==='gravity'));assert(result.decayed.shelter.score<1);
await p.keyboard.press('r');await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.memory.entries.size),0);
await p.keyboard.press('m');const before=await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;return {clock:e.clock,memory:e.memory.snapshot()};});await p.waitForTimeout(400);assert.deepEqual(await p.evaluate(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;return {clock:e.clock,memory:e.memory.snapshot()};}),before);await p.keyboard.press('m');
await p.screenshot({path:'docs/map-rework/P6-learning.png'});assert.deepEqual(errors,[]);fs.writeFileSync('docs/map-rework/P6-learning-results.json',JSON.stringify({result,errors,scope:'Controlled position/time fixtures validate observation gates, weighted decisions, decay, commitments, damage interruption, Parry, reset and pause; not a continuous full-map playthrough.'},null,2));console.log('P6 observation, decisions, decay, commitment, Parry, reset, pause passed');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
