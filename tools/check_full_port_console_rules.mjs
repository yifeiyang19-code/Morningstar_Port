import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import FullPortConsoleRules,{CONSOLE_TUNING,CONSOLE_KEYS} from '../src/Systems/full-port/FullPortConsoleRules.js';
import FullPortTime from '../src/Systems/full-port/FullPortTime.js';

let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const equal=(actual,expected)=>assert(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
function fixture(){
 const rows=[],log=[],events=new EventEmitter(),body={enable:true,center:{x:30480,y:7773},bottom:7808,velocity:{x:17,y:0},setVelocityX(x){this.velocity.x=x;}},input={dash:0,blink:0,clear:0};
 const scene={events,time:{now:500},layout:{underEastControlRoom:{console:{id:'actual-console',x:30480,y:7808}}},player:{body},controlsLocked:false,
  encounter:{energy:{phase:'normal',routeInteractionsLocked:false},log(name,data){log.push({name,data});}},facilities:{},
  playerController:{directionalDash:{interrupt(){input.dash++;}},blinkAbility:{interrupt(){input.blink++;}}},inputBuffer:{clear(){input.clear++;}}};
 const clock=new FullPortTime(scene,{install:false}),rules=new FullPortConsoleRules(scene);scene.consoleRules=rules;
 for(const name of ['console-open','console-close','console-region','console-key-begin','console-key-progress','console-key-fire','console-key-reject','console-key-cancel','console-power'])events.on(name,data=>rows.push({name,data}));
 const world=ms=>{clock.worldNow+=ms;clock.uiNow+=ms;rules.update();};
 const real=ms=>{for(let left=ms;left>0;){const step=Math.min(20,left);clock.advance(0,step);rules.update();left-=step;}};
 const effect=(key,options={})=>rules.registerEffect(key,{fire:()=>true,...options});
 return {scene,clock,rules,rows,log,body,input,world,real,effect};
}

check('centralized tuning retains capacity, costs and recommended ranges',()=>{
 assert.equal(CONSOLE_TUNING.capacity,100);assert.equal(CONSOLE_TUNING.regenPerSecond,1);
 assert.equal(CONSOLE_TUNING.interactionRange,190);assert.equal(CONSOLE_TUNING.interactionBaseTolerance,100);
 assert.deepEqual(CONSOLE_KEYS.map(row=>row.cost),[20,70,15,50,30,30]);
 assert.equal(CONSOLE_TUNING.costs.orbital,40);assert.equal(CONSOLE_TUNING.costs.platform,10);assert(Object.isFrozen(CONSOLE_TUNING.costs));
});
check('console proximity uses data anchor, horizontal range and player feet',()=>{
 const f=fixture();assert(f.rules.nearConsole());f.body.center.x+=190;f.body.bottom+=100;assert(f.rules.nearConsole());
 f.body.center.x++;assert(!f.rules.nearConsole());f.body.center.x-=191;f.body.bottom++;assert(!f.rules.nearConsole());
});
check('missing anchor and disabled body cannot open',()=>{
 const f=fixture();f.body.enable=false;assert(!f.rules.open());f.body.enable=true;delete f.scene.layout.underEastControlRoom;assert(!f.rules.open());assert(!f.rules.isOpen);
});
check('opening owns only movement lock and interrupts transient player actions',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.isOpen);assert(f.scene.controlsLocked);assert(f.scene.consoleControlsLocked);
 assert.equal(f.body.velocity.x,0);assert.deepEqual(f.input,{dash:1,blink:1,clear:1});assert.equal(f.body.allowGravity,undefined);assert.equal(f.scene.playerLiftInvulnerable,undefined);
});
check('open applies 20 percent and closing restores over 200 real ms',()=>{
 const f=fixture();f.rules.open();equal(f.clock.worldScale,.2);f.real(1000);equal(f.clock.worldNow,200);
 f.rules.close();assert.equal(f.clock.targetScale,1);f.real(200);equal(f.clock.worldScale,1);equal(f.clock.worldNow,320);
});
check('opening clears an existing guard instead of carrying protection into the panel',()=>{
 const f=fixture();Object.assign(f.scene.encounter,{parryPending:true,parryStart:0,parryUntil:200});f.rules.open();
 assert.equal(f.scene.encounter.parryPending,false);assert.equal(f.scene.encounter.parryStart,-Infinity);assert.equal(f.scene.encounter.parryUntil,0);assert.equal(f.scene.playerLiftInvulnerable,undefined);
});
check('repeated open/close emits a single transition each',()=>{
 const f=fixture();assert(f.rules.open());assert(f.rules.open());assert(f.rules.close());assert(!f.rules.close());
 assert.deepEqual(f.rows.map(r=>r.name),['console-open','console-close']);
});
check('closed battery recovers by world seconds and clamps at 100',()=>{
 const f=fixture();f.rules.power=95;f.world(2500);equal(f.rules.power,97.5);f.world(100000);equal(f.rules.power,100);
 const count=f.rows.length;f.world(1000);assert.equal(f.rows.length,count);
});
check('open battery does not recover even with world time advancing',()=>{
 const f=fixture();f.rules.power=45;f.rules.open();f.world(5000);equal(f.rules.power,45);f.rules.close();f.world(2000);equal(f.rules.power,47);
});
check('arbitrary transition gaps settle before changing open state without backlog',()=>{
 const f=fixture();f.rules.power=40;f.clock.worldNow=10000;f.rules.open();equal(f.rules.power,50);
 f.clock.worldNow=20000;f.rules.close();equal(f.rules.power,50);f.clock.worldNow=21000;f.rules.update();equal(f.rules.power,51);
});
check('offline expiry credits only the closed online portion of a large gap',()=>{
 const f=fixture();f.rules.power=40;f.world(1000);f.rules.setOffline(4000);f.world(6000);equal(f.rules.power,43);assert(f.rules.online);
});
check('offline closes an active panel and cancels an unfinished operation without charge',()=>{
 const f=fixture();f.effect(2);f.rules.power=90;f.rules.open();f.rules.begin(2,{mode:'hold'});f.rules.progress(2,.75);f.rules.setOffline(10000);
 assert(!f.rules.isOpen);assert.equal(f.rules.pending,null);equal(f.rules.power,90);assert.equal(f.clock.targetScale,1);
 assert.equal(f.rows.find(r=>r.name==='console-close').data.reason,'offline');assert(!f.rows.some(r=>r.name==='console-key-fire'));
});
check('existing global EMP deadline is observed without duplicate timer systems',()=>{
 const f=fixture();f.rules.power=40;f.rules.open();f.scene.consolePowerBlockedUntil=10000;f.world(2000);
 assert(!f.rules.isOpen);assert(!f.rules.online);equal(f.rules.power,40);f.world(9000);equal(f.rules.power,41);assert(f.rules.online);
});
check('offline durations extend but never shorten existing EMP shutdown',()=>{
 const f=fixture();f.scene.consolePowerBlockedUntil=10000;f.rules.setOffline(100);assert.equal(f.rules.offlineUntil,10000);
 f.rules.setOffline(12000);assert.equal(f.scene.consolePowerBlockedUntil,12000);assert(!f.rules.setOffline(-1));assert(!f.rules.setOffline(Infinity));
});
check('offline cannot open and rejects with offline reason',()=>{
 const f=fixture();f.rules.setOffline(1000);assert(!f.rules.open());assert.equal(f.rows.at(-1).data.reason,'offline');equal(f.clock.worldScale,1);
});
check('any positive damage can close using the hit interface',()=>{
 const f=fixture();f.rules.open();assert(f.rules.close('hit'));assert(!f.scene.controlsLocked);assert.equal(f.rows.at(-1).data.reason,'hit');
});
check('competing lift, turret, crane, game-over or unknown lock blocks open',()=>{
 const owners=[f=>f.scene.facilities.playerLift={},f=>f.scene.facilities.playerTurret={active:{}},f=>f.scene.craneControlsLocked=true,f=>f.scene.gameOver=true,f=>f.scene.controlsLocked=true];
 for(const owner of owners){const f=fixture();owner(f);assert(!f.rules.open());assert(!f.rules.isOpen);equal(f.clock.worldScale,1);}
});
check('closing preserves every known control owner acquired while open',()=>{
 const owners=[f=>f.scene.facilities.playerLift={},f=>f.scene.facilities.playerTurret={active:{}},f=>f.scene.craneControlsLocked=true,f=>f.scene.gameOver=true,f=>f.scene.encounter.result='defeat'];
 for(const owner of owners){const f=fixture();f.rules.open();owner(f);f.rules.close();assert(f.scene.controlsLocked);assert(!f.scene.consoleControlsLocked);}
});
check('apply lock restores ownership if a facility clears the aggregate flag',()=>{
 const f=fixture();f.rules.open();f.scene.controlsLocked=false;assert(f.rules.applyControlLock());assert(f.scene.controlsLocked);f.rules.close();assert(!f.rules.applyLock());
});
check('all Stage A functions show pending and cannot consume power or emit fire',()=>{
 const f=fixture();f.rules.open();for(const key of [1,2,3,4,5,6,'orbital','platform']){
  assert.equal(f.rules.availability(key).status,'pending');assert(!f.rules.begin(key));assert(!f.rules.fire(key));
 }
 equal(f.rules.power,100);assert(!f.rows.some(r=>r.name==='console-key-fire'||r.name==='console-key-begin'));
});
check('future effects expose ready/busy and remaining world duration',()=>{
 const f=fixture();f.effect(1,{availability:()=>({enabled:false,remainingMs:8000})});assert.deepEqual(f.rules.availability(1),{key:1,cost:20,enabled:false,status:'busy',reason:'busy',remainingMs:8000});
 f.effect(1);assert(f.rules.availability(1).enabled);assert.equal(f.rules.availability(1).reason,null);
});
check('rage prohibits only route functions and leaves weapons available',()=>{
 const f=fixture();for(const key of [1,2,3,4,5,6,'orbital','platform'])f.effect(key);f.scene.encounter.energy.phase='berserk';
 for(const key of [3,5,'platform'])assert.equal(f.rules.availability(key).reason,'rage');
 for(const key of [1,2,4,6,'orbital'])assert(f.rules.availability(key).enabled);
});
check('route interaction lock is respected independently of phase label',()=>{
 const f=fixture();f.effect(3);f.scene.encounter.energy.routeInteractionsLocked=true;assert.equal(f.rules.availability(3).reason,'rage');
});
check('insufficient power rejects without running an effect or charging',()=>{
 const f=fixture();let fired=0;f.effect(2,{fire:()=>{fired++;return true;}});f.rules.open();f.rules.power=69;assert(!f.rules.fire(2));
 assert.equal(fired,0);equal(f.rules.power,69);assert.equal(f.rows.at(-1).data.reason,'power');
});
check('begin/progress/fire preserves parameters and charges only on success',()=>{
 const f=fixture();f.effect(1,{fire:params=>({...params,durationMs:8000})});f.rules.open();assert(f.rules.begin('1',{mode:'hold'}));
 const progress={x:17,y:23};assert(f.rules.progress(1,progress));equal(f.rules.power,100);assert(f.rules.fire(1,{direction:{x:1,y:0}}));equal(f.rules.power,80);assert.equal(f.rules.pending,null);
 assert.deepEqual(f.rows.filter(r=>r.name.startsWith('console-key-')).map(r=>r.name),['console-key-begin','console-key-progress','console-key-fire']);
 assert.deepEqual(f.rows.at(-1).data.params,{direction:{x:1,y:0},durationMs:8000});assert.equal(f.rows.at(-1).data.cost,20);
});
check('unfinished input blocks another function, closes without charge and cannot resume',()=>{
 const f=fixture();f.effect(1);f.effect(2);f.rules.open();f.rules.begin(1,{mode:'hold'});assert(!f.rules.begin(2));assert(!f.rules.fire(2));
 assert.equal(f.rows.at(-1).data.reason,'busy');f.rules.close();assert(!f.rules.progress(1,.5));assert(!f.rules.fire(1));equal(f.rules.power,100);
});
check('rejected device command retains power and has no fire event',()=>{
 const f=fixture();f.effect(1,{fire:()=>false});f.rules.open();assert(!f.rules.fire(1));equal(f.rules.power,100);assert(!f.rows.some(row=>row.name==='console-key-fire'));
});
check('precise power route selection and heat tiers compute documented costs',()=>{
 const f=fixture();assert.equal(f.rules.cost(3),15);assert.equal(f.rules.cost(3,{routes:['g','lifts','shuttle']}),15);assert.equal(f.rules.cost(3,{routes:['g','lifts','g']}),10);
 assert.equal(f.rules.cost(4,{tier:'low'}),30);assert.equal(f.rules.cost(4,{tier:'medium'}),50);assert.equal(f.rules.cost(4,{tier:'high'}),70);
});
check('registration disposal restores Stage A pending state without cooldown',()=>{
 const f=fixture();const dispose=f.effect('orbital');assert(f.rules.availability('orbital').enabled);dispose();assert.equal(f.rules.availability('orbital').status,'pending');
 assert.throws(()=>f.rules.registerEffect(7,{fire(){}}),TypeError);assert.throws(()=>f.rules.registerEffect(1,{}),TypeError);
});
check('selection notifications carry actual from/to and ignore no-op/closed switches',()=>{
 const f=fixture();assert(!f.rules.selectRegion('west','cargo'));f.rules.open();assert(f.rules.selectRegion('west','cargo'));assert(!f.rules.selectRegion('cargo','cargo'));
 assert.deepEqual(f.rows.at(-1).data.from,'west');assert.deepEqual(f.rows.at(-1).data.to,'cargo');assert.equal(f.rules.snapshot().selectedRegion,'cargo');
});
check('UI snapshot has six named keys and rules metadata with no preview gameplay',()=>{
 const f=fixture(),snap=f.rules.snapshot();assert.equal(snap.keys.length,6);assert.equal(snap.keys[0].name,'TURRET');assert.equal(snap.phase,'NORMAL');assert.equal(snap.rage,false);assert.equal(snap.offline,false);assert.equal(snap.previewData,false);assert.equal(snap.power,100);assert.equal(snap.functionStates.platform.cost,10);
});
check('every event shares core identity and both clocks',()=>{
 const f=fixture();f.rules.open();f.rules.selectRegion('cargo','east');f.rules.close('hit');f.world(20);
 for(const row of f.rows){assert.equal(row.data.consoleId,'actual-console');assert.equal(row.data.source,'core');assert.equal(row.data.previewData,false);assert(Number.isFinite(row.data.worldMs));assert(Number.isFinite(row.data.uiMs));}
 assert.deepEqual(f.log.map(r=>r.name),f.rows.map(r=>r.name));
});
check('shutdown closes, clears operations and handlers, and leaves other locks intact',()=>{
 const f=fixture();f.effect(1);f.rules.open();f.rules.begin(1,{mode:'hold'});f.scene.gameOver=true;f.scene.events.emit('shutdown');
 assert(f.rules.destroyed);assert(!f.rules.isOpen);assert.equal(f.rules.pending,null);assert.equal(f.rules.effects.size,0);assert.equal(f.clock.targetScale,1);assert(f.scene.controlsLocked);assert.equal(f.scene.events.listenerCount('shutdown'),0);
 const count=f.rows.length;f.rules.destroy();f.rules.update();assert(!f.rules.open());assert(!f.rules.fire(1));assert.equal(f.rows.length,count);
});

check('retired dial state cannot take control ownership',()=>{const f=fixture();f.scene.facilities.qte={};assert(f.rules.open());f.rules.close();assert(!f.scene.controlsLocked);});

check('invalid command containers reject without invoking devices or charging',()=>{
 const f=fixture();let fires=0;f.effect(1,{fire(){fires++;return true;}});f.rules.open();
 for(const params of [null,[],7,'target']){assert(!f.rules.fire(1,params));assert.equal(f.rules.availability(1,params).status,'busy');}
 assert.equal(fires,0);equal(f.rules.power,100);assert(!f.rows.some(row=>row.name==='console-key-fire'));
});
check('world pause and inspection reject commands but preserve actual device countdown',()=>{
 const f=fixture();let fires=0;f.effect(1,{availability:()=>({remainingMs:7800,enabled:false}),fire(){fires++;return true;}});f.rules.open();
 f.scene.clocks.worldPaused=true;assert.equal(f.rules.availability(1).remainingMs,7800);assert(!f.rules.fire(1));
 f.scene.clocks.worldPaused=false;f.scene.inspection=true;assert(!f.rules.fire(1));assert.equal(fires,0);equal(f.rules.power,100);
});

check('pending targeting cancels without closing, charging or disturbing clocks and live devices',()=>{
 const f=fixture();let fired=0;f.effect(6,{fire(){fired++;return true;}});f.effect(1,{availability:()=>({enabled:false,remainingMs:7800})});
 f.rules.open();assert(f.rules.begin(6));const actions={...f.input};f.rules.progress(6,{x:10,y:20});assert(f.rules.cancelPending('pan'));
 assert(f.rules.isOpen);assert(f.scene.controlsLocked);equal(f.clock.worldScale,.2);equal(f.clock.targetScale,.2);equal(f.rules.power,100);
 assert.equal(fired,0);assert.deepEqual(f.input,actions);assert.equal(f.rules.pending,null);assert.equal(f.rules.availability(1).remainingMs,7800);
 assert.equal(f.rows.at(-1).data.key,6);assert.equal(f.rows.at(-1).data.mode,'tap');assert.equal(f.rows.at(-1).data.reason,'pan');
 assert(!f.rows.some(row=>row.name==='console-key-fire'||row.name==='console-close'||row.name==='console-power'));
});
check('no pending operation makes cancellation idempotent without notifications',()=>{
 const f=fixture();assert(!f.rules.cancelPending());f.rules.open();const count=f.rows.length;assert(!f.rules.cancelPending('resize'));assert.equal(f.rows.length,count);
 f.effect('platform');f.rules.begin('platform',{mode:'hold'});assert(f.rules.cancelPending('zoom'));assert(!f.rules.cancelPending('zoom'));
 assert.equal(f.rows.filter(row=>row.name==='console-key-cancel').length,1);assert.equal(f.rows.at(-1).data.mode,'hold');
});
check('region transition cancels stale target before publishing the new region',()=>{
 const f=fixture();f.effect(6);f.rules.open();f.rules.begin(6);assert(!f.rules.selectRegion('west','west'));assert(f.rules.pending);
 assert(f.rules.selectRegion('west','cargo'));assert.equal(f.rules.pending,null);assert.deepEqual(f.rows.slice(-2).map(row=>row.name),['console-key-cancel','console-region']);
 assert.equal(f.rows.at(-2).data.reason,'region');equal(f.rules.power,100);assert(f.rules.begin(6));
});
check('hit, offline and manual close each cancel once before their close event',()=>{
 for(const reason of ['hit','offline','manual']){const f=fixture();f.effect(6);f.rules.open();f.rules.begin(6);f.rules.close(reason);
  assert.deepEqual(f.rows.slice(-2).map(row=>row.name),['console-key-cancel','console-close']);assert.equal(f.rows.at(-2).data.reason,reason);
  assert.equal(f.rules.pending,null);assert(!f.rules.cancelPending(reason));equal(f.rules.power,100);assert(!f.rules.isOpen);}
});
check('rejected target can be abandoned and another command can begin without a fake fire',()=>{
 const f=fixture();f.effect(6,{fire:()=>false});f.effect('orbital');f.rules.open();f.rules.begin(6);assert(!f.rules.fire(6,{x:NaN,y:20}));
 assert(f.rules.pending);assert.equal(f.rows.at(-1).name,'console-key-reject');assert(f.rules.cancelPending('target-rejected'));assert(f.rules.begin('orbital'));
 equal(f.rules.power,100);assert(!f.rows.some(row=>row.name==='console-key-fire'));
});
check('successful fire clears pending and later cancellation cannot undo the device or refund power',()=>{
 const f=fixture();let fired=0;f.effect(6,{fire(){fired++;return true;}});f.rules.open();f.rules.begin(6);assert(f.rules.fire(6,{x:10,y:20}));
 const count=f.rows.length;assert(!f.rules.cancelPending('resize'));equal(f.rules.power,70);assert.equal(fired,1);assert.equal(f.rows.length,count);
});
check('cancellation uses real core metadata and shutdown cannot leave target ownership behind',()=>{
 const f=fixture(),initialUi=f.clock.uiNow;f.effect(6);f.rules.open();f.rules.begin(6);f.real(100);f.scene.events.emit('shutdown');const row=f.rows.find(row=>row.name==='console-key-cancel');
 assert.equal(row.data.consoleId,'actual-console');assert.equal(row.data.source,'core');assert.equal(row.data.previewData,false);equal(row.data.worldMs,20);equal(row.data.uiMs,initialUi+100);
 assert.equal(f.scene.events.listenerCount('shutdown'),0);assert(f.rules.destroyed);assert(!f.rules.cancelPending());assert(!f.rules.isOpen);assert.equal(f.rules.effects.size,0);
});

console.log(`PASS ${passed} console rules checks`);
