import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortGlobalEMP, {GLOBAL_EMP_TUNING, nearestBossStandingPoint, waveTouches} from '../src/Systems/full-port/FullPortGlobalEMP.js';
import TowerChargeState, {TOWER_TUNING} from '../src/Systems/full-port/TowerChargeState.js';

let checks=0;
function check(name,run){try{run();checks++;console.log(`PASS ${name}`);}catch(error){console.error(`FAIL ${name}`);throw error;}}
const body=(x,y,w=100,h=100)=>({x:x-w/2,y:y-h/2,width:w,height:h,center:{x,y}});
function actor(x,y,w=100,h=100){return {body:body(x,y,w,h),visible:true,alpha:1,setVelocity(x,y){this.velocity={x,y};return this;},setVisible(value){this.visible=value;return this;},setAlpha(value){this.alpha=value;return this;},play(key){this.animation=key;return this;}};}
function fixture({phase='primary',bossX=1000,playerX=6000,rects=[]}={}){
 const events=[],hits=[],interrupts=[],logs=[],damageCalls=[];
 const emitter=new EventEmitter();const originalEmit=emitter.emit.bind(emitter);
 emitter.emit=(name,payload)=>{events.push({name,payload});return originalEmit(name,payload);};
 const scene={events:emitter,time:{now:100000},inspection:false,controlsLocked:false,
  layout:{underEastControlRoom:{console:{id:'east-control'}}},arena:{allRects:rects},crateSprites:[],boss:actor(bossX,0),player:actor(playerX,0),
  facilities:{turrets:[],playerTurret:{active:null,stop(){this.active=null;}}},
  bossTraversal:{phasing:true,cancelApproach(reason){this.cancelReason=reason;}},
  place(a,x,feet){a.body.x=x-a.body.width/2;a.body.y=feet-a.body.height;a.body.center={x,y:feet-a.body.height/2};},
 };
 const e=scene.encounter={clock:0,result:null,energy:{phase,canAttack:true},pressure:{},
  environmentHit(source,context){hits.push({source,...context});return true;},
  interruptBoss(source,stunMs,context){interrupts.push({source,stunMs,...context});this.stunUntil=this.clock+stunMs;scene.bossTraversal.cancelApproach(source);this.pressure.cancel?.(source);return true;},
  hurt(...args){damageCalls.push(args);},log(name,data){logs.push({name,...data});}};
 const emp=new FullPortGlobalEMP(scene);
 const advance=clock=>{e.clock=clock;emp.update();};
 return {scene,e,emp,events,hits,interrupts,logs,damageCalls,advance};
}
const launch=f=>assert.equal(f.emp.start({castId:'test-emp',x:0,y:0}),true);
const event=(f,name)=>f.events.filter(row=>row.name===name);

check('EMP aliases use the shared tower tuning table',()=>{
 assert.equal(GLOBAL_EMP_TUNING.waveCount,TOWER_TUNING.waveCount);
 assert.equal(GLOBAL_EMP_TUNING.waveSpeed,TOWER_TUNING.waveSpeed);
 assert.equal(GLOBAL_EMP_TUNING.waveIntervalMs,TOWER_TUNING.waveIntervalMs);
 assert.equal(GLOBAL_EMP_TUNING.stunMs,TOWER_TUNING.bossStunMs);
 assert.equal(GLOBAL_EMP_TUNING.berserkStunMs,TOWER_TUNING.bossBerserkStunMs);
 assert.equal(GLOBAL_EMP_TUNING.consoleOffMs,TOWER_TUNING.consolePowerOffMs);
 assert.equal(GLOBAL_EMP_TUNING.miniInterferenceMs,TOWER_TUNING.minimapInterferenceMs);
 assert.equal(GLOBAL_EMP_TUNING.signalInterferenceMs,TOWER_TUNING.screenInterferenceMs);
});

check('world wave reaches Boss once across three waves and ignores walls',()=>{
 const f=fixture({rects:[[400,-200,100,400]]});launch(f);
 f.scene.time.now+=600000;f.emp.update();assert.equal(f.hits.length,0);
 f.advance(300);assert.equal(f.hits.length,0);
 f.advance(400);assert.equal(f.hits.length,1);assert.equal(f.interrupts[0].stunMs,4000);
 assert.equal(f.e.stunUntil,4400);assert.equal(f.scene.bossTraversal.phasing,false);
 for(const clock of [800,1200,4000,13000])f.advance(clock);
 assert.equal(f.hits.length,1);assert.equal(f.interrupts.length,1);
 assert.equal(event(f,'tower-emp-hit').filter(row=>row.payload.targetType==='boss').length,1);
 assert.equal(event(f,'tower-emp-end').at(-1).payload.reason,'complete');
 assert.equal(f.emp.cast,null);
});

check('berserk receives the two-second stun without changing energy phase',()=>{
 const f=fixture({phase:'berserk'});launch(f);f.advance(400);
 assert.equal(f.hits.length,1);assert.equal(f.interrupts[0].stunMs,2000);
 assert.equal(f.e.stunUntil,2400);assert.equal(f.e.energy.phase,'berserk');
});

check('wall relocation places the complete body at nearest clear support',()=>{
 const rects=[[0,300,2000,30],[900,-200,200,400]];
 const f=fixture({rects});f.scene.boss=actor(1000,0,180,200);f.scene.boss.visible=false;f.scene.boss.alpha=.2;
 const point=nearestBossStandingPoint(f.scene);assert.ok(point);
 const expected={x:809.95,y:200,feet:300};assert.deepEqual(point,expected);
 launch(f);f.advance(400);
 assert.deepEqual(f.scene.boss.body.center,{x:expected.x,y:expected.y});
 assert.equal(f.scene.bossTraversal.phasing,false);assert.equal(f.scene.boss.visible,true);assert.equal(f.scene.boss.alpha,1);
 assert.deepEqual(f.scene.boss.velocity,{x:0,y:0});
 assert.ok(!rects.some(([x,y,w,h])=>f.scene.boss.body.x<x+w&&f.scene.boss.body.x+180>x&&f.scene.boss.body.y<y+h&&f.scene.boss.body.y+200>y));
 // Adjacent support seams must not reject a body spanning both pieces.
 const seam=fixture({rects:[[0,300,100,20],[100,300,100,20]]});seam.scene.boss=actor(100,200,180,100);
 assert.deepEqual(nearestBossStandingPoint(seam.scene),{x:100,y:250,feet:300});
});

check('wave invalidates mines, active drones, released bombs and visuals on reach',()=>{
 const f=fixture({bossX:30000});let destroyed=0,removed=0,collected=0;
 const sprite=(x,y)=>({x,y,getBounds(){return {x:this.x-10,y:this.y-10,width:20,height:20};},destroy(){destroyed++;}});
 const mine={id:'m',index:0,x:1000,y:0,sprite:sprite(1000,0),label:{destroy(){destroyed++;}}};
 const airspace=f.e.pressure.airspace={mines:[mine],remove(m){m.sprite.destroy();m.label.destroy();this.mines.splice(this.mines.indexOf(m),1);removed++;},cleanupCast(){},draw(){}};
 const lock={index:0,x:900,y:300,sprite:sprite(900,-100)};
 const bomb={id:'d',index:1,x:1100,y:100,sprite:sprite(1100,100)};
 const effect={sprite:sprite(1200,0)};
 const support=f.e.pressure.support={action:{kind:'drones',id:'d',locks:[lock]},bombs:[bomb],effects:[effect],collectCasts(){collected++;}};
 launch(f);f.advance(200);assert.equal(destroyed,0);
 f.advance(500);assert.equal(airspace.mines.length,0);assert.equal(support.action.locks.length,0);assert.equal(support.bombs.length,0);assert.equal(support.effects.length,0);
 assert.equal(removed,1);assert.equal(destroyed,5);assert.ok(collected>=2);
 f.advance(2000);assert.equal(destroyed,5);
});

check('wave revokes hijacking and manual/native/remote turret energy',()=>{
 const f=fixture({bossX:30000});let stopped=0;
 const model={owner:'boss',nativePower:true,state:'hijacked',reset(native){this.owner=null;this.nativePower=native;this.state='off';this.calls=(this.calls||0)+1;}};
 const turret={id:'A',x:1000,roof:0,model,external:true,locked:{},powerUntil:Infinity,playerUntil:5000,remoteUntil:5000};
 f.scene.facilities.turrets.push(turret);f.scene.facilities.playerTurret={active:turret,stop(reason){assert.equal(reason,'tower-emp');this.active=null;stopped++;}};
 launch(f);f.advance(300);assert.equal(model.owner,'boss');f.advance(400);
 assert.equal(model.owner,null);assert.equal(model.nativePower,false);assert.equal(model.state,'off');
 assert.equal(turret.external,false);assert.equal(turret.locked,null);
 assert.equal(turret.powerUntil,0);assert.equal(turret.playerUntil,0);assert.equal(turret.remoteUntil,0);assert.equal(stopped,1);
 f.advance(2000);assert.equal(model.calls,1);
});

check('console disconnect is immediate for ten world seconds; player only gets signal interference',()=>{
 const f=fixture({playerX:2000});let closes=0;
 f.scene.console={powerOffUntil:0,close(reason){assert.equal(reason,'emp');closes++;}};
 launch(f);assert.equal(closes,1);assert.equal(f.scene.consolePowerBlockedUntil,10000);assert.equal(f.scene.console.powerOffUntil,10000);
 assert.equal(event(f,'console-power')[0].payload.powered,false);
 f.advance(500);assert.equal(f.scene.miniInterferenceUntil,0);
 f.advance(800);assert.equal(f.scene.miniInterferenceUntil,8800);assert.equal(f.scene.signalInterferenceUntil,2300);
 assert.equal(f.scene.controlsLocked,false);assert.equal(f.damageCalls.length,0);
 f.advance(1500);assert.equal(f.scene.miniInterferenceUntil,8800);assert.equal(f.scene.signalInterferenceUntil,2300);
 const withoutConsole=fixture();launch(withoutConsole);withoutConsole.scene.time.now+=10000;withoutConsole.emp.update();
 assert.equal(event(withoutConsole,'console-power').length,1);withoutConsole.advance(9999);assert.equal(event(withoutConsole,'console-power').length,1);
 withoutConsole.advance(10000);assert.equal(event(withoutConsole,'console-power')[1].payload.powered,true);
 assert.equal(withoutConsole.emp.powerRestore,null);
});

check('swept front catches fast moving actors, not objects already behind a passed wave',()=>{
 assert.equal(waveTouches(0,0,500,700,[650,0,20,20]),true);
 assert.equal(waveTouches(0,0,500,700,[100,0,20,20]),false);
 assert.equal(waveTouches(0,0,500,700,[200,0,20,20],[1000,0,20,20]),true);
 assert.equal(waveTouches(0,0,500,700,[1000,0,20,20],[200,0,20,20]),true);
 assert.equal(waveTouches(0,0,500,700,[NaN,0,20,20]),false);
 const f=fixture({bossX:3000});launch(f);f.advance(500);assert.equal(f.hits.length,0);
 f.scene.boss=actor(100,0);f.advance(600);assert.equal(f.hits.length,1);
});

check('cancel, result, clock reset and scene shutdown release the cast exactly once',()=>{
 for(const reason of ['cancel','result','clock reset','shutdown']){
  const f=fixture();launch(f);
  if(reason==='cancel')f.emp.cancel('interrupted');
  if(reason==='result'){f.e.result='victory';f.emp.update();}
  if(reason==='clock reset'){f.advance(200);f.advance(100);}
  if(reason==='shutdown')f.scene.events.emit('shutdown');
  assert.equal(f.emp.cast,null);assert.equal(event(f,'tower-emp-end').length,1);
  f.emp.destroy();assert.equal(event(f,'tower-emp-end').length,1);assert.equal(f.emp.powerRestore,null);
  assert.equal(f.scene.consolePowerBlockedUntil,0);assert.equal(f.scene.miniInterferenceUntil,0);assert.equal(f.scene.signalInterferenceUntil,0);
  assert.equal(f.emp.start({x:0,y:0}),false);
 }
 const f=fixture();assert.equal(f.emp.start({x:NaN,y:0}),false);assert.equal(f.emp.cast,null);
 launch(f);assert.equal(f.emp.start({x:0,y:0}),false);
 f.scene.consolePowerBlockedUntil=60000;f.scene.miniInterferenceUntil=50000;f.scene.signalInterferenceUntil=40000;
 f.e.clock=0;new FullPortGlobalEMP(f.scene);
 assert.equal(f.scene.consolePowerBlockedUntil,0);assert.equal(f.scene.miniInterferenceUntil,0);assert.equal(f.scene.signalInterferenceUntil,0);
});

check('six-platform rule fixture resets tower before EMP subscribers observe firing',()=>{
 const f=fixture();const tower=new TowerChargeState(['P1','P2','P3','P4','P5','P6'],{emit(name,payload,at){
  if(name==='tower-emp-fired'){assert.equal(tower.progress,0);assert.equal(tower.speed,60);assert.ok([...tower.platforms.values()].every(p=>p.state==='uncharged'&&!p.boostAvailable));f.e.clock=at;f.emp.start(payload);}
 }});
 tower.advance(16000);tower.touch('P1');tower.touch('P2');
 tower.advance(12000);tower.touch('P3');tower.touch('P4');
 tower.advance(12000);tower.touch('P5');tower.touch('P6');tower.advance(500);
 assert.equal(f.emp.cast.castId,'tower-emp-1');assert.equal(f.scene.consolePowerBlockedUntil,50500);
 assert.equal(tower.cycleId,2);assert.equal(tower.cooldownUntil,100500);
});

console.log(`PASS global EMP: ${checks} rule groups (fixtures do not replace natural six-platform live acceptance)`);
