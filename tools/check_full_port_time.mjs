import assert from 'node:assert/strict';
import FullPortTime,{TIME_TUNING,worldNow,uiNow} from '../src/Systems/full-port/FullPortTime.js';

let passed=0;
function check(name,run){try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}}
const close=(actual,expected,epsilon=1e-7)=>assert(Math.abs(actual-expected)<=epsilon,`${actual} != ${expected}`);

// Preserve Phaser's emitter context semantics, which node:events does not model.
class Emitter {
 constructor(){this.entries=new Map();}
 on(name,fn,context){const list=this.entries.get(name)??[];list.push({fn,context,once:false});this.entries.set(name,list);return this;}
 once(name,fn,context){this.on(name,fn,context);this.entries.get(name).at(-1).once=true;return this;}
 off(name,fn,context){const list=this.entries.get(name)??[];this.entries.set(name,list.filter(item=>item.fn!==fn||(context!==undefined&&item.context!==context)));return this;}
 emit(name,...args){for(const item of [...(this.entries.get(name)??[])]){if(item.once)this.off(name,item.fn,item.context);item.fn.apply(item.context,args);}return this;}
 listenerCount(name){return (this.entries.get(name)??[]).length;}
}
function fixture({install=false,now=1000}={}){
 const events=new Emitter(),calls=[],world={timeScale:1,isPaused:false,fixedStep:true,fps:60,_elapsed:0,stepsLastFrame:0,steps:0,x:0,
  update(time,delta){calls.push({time,delta});this._elapsed+=delta;const step=1000/this.fps*this.timeScale;while(this._elapsed+1e-9>=step){this._elapsed-=step;this.steps++;this.stepsLastFrame++;this.x+=100/this.fps;}},
  postUpdate(){this.stepsLastFrame=0;}};
 const scene={events,time:{now,timeScale:1,paused:false,_active:[],_pendingInsertion:[]},children:{list:[]},tweens:{timeScale:1,getDelta(){return 20;},getTweens(){return this.items??[];}},physics:{world,disableUpdate(){events.off('update',world.update,world);this.disabled=true;},enableUpdate(){events.on('update',world.update,world);this.disabled=false;}},sys:{updateList:{_active:[],sceneUpdate(time,delta){for(const child of this._active)if(child.active)child.preUpdate(time,delta);}}}};
 const factories={};for(const name of ['add','chain','existing','addCounter']){const factory=function(tween){this.items??=[];this.items.push(tween);return tween;};scene.tweens[name]=factory;factories[name]=factory;}
 events.on('update',world.update,world);events.on('postupdate',world.postUpdate,world);events.on('update',scene.sys.updateList.sceneUpdate,scene.sys.updateList);
 const clock=new FullPortTime(scene,{install});
 const frame=delta=>{scene.time.now+=delta;events.emit('preupdate',scene.time.now,delta);events.emit('update',scene.time.now,delta);events.emit('postupdate',scene.time.now,delta);};
 return {scene,clock,world,calls,frame,factories};
}
const advance=(clock,ms,step=20)=>{for(let left=ms;left>0;left-=Math.min(step,left))clock.advance(0,Math.min(step,left));};

check('tuning exposes confirmed 20 percent and 200 real ms recovery',()=>{
 assert.equal(TIME_TUNING.bulletScale,.2);assert.equal(TIME_TUNING.recoveryMs,200);
});
check('world starts at encounter origin while UI keeps Phaser real origin',()=>{
 const {scene,clock}=fixture();assert.equal(scene.clocks,clock);close(clock.worldNow,0);close(clock.uiNow,1000);close(worldNow(scene),0);close(uiNow(scene),1000);
});
check('helpers retain compatibility in scenes without clock runtime',()=>{
 close(worldNow({time:{now:77}}),77);close(uiNow({time:{now:88}}),88);close(worldNow({}),0);close(uiNow({}),0);
});
check('normal five real seconds advance five world seconds',()=>{
 const {clock}=fixture();advance(clock,5000);close(clock.worldNow,5000);close(clock.uiNow,6000);close(clock.worldDelta,20);close(clock.uiDelta,20);close(clock.worldScale,1);
});
check('bullet time five real seconds advance exactly one world second',()=>{
 const {clock}=fixture();clock.setBulletTime(true);advance(clock,5000);close(clock.worldNow,1000);close(clock.uiNow,6000);close(clock.worldDelta,4);close(clock.uiDelta,20);close(clock.worldScale,.2);
});
check('entry is immediate and closing integrates recovery on real time',()=>{
 const {clock}=fixture();clock.setBulletTime(true);close(clock.worldScale,.2);clock.setBulletTime(false);
 for(const expected of [.4,.6,.8,1]){clock.advance(0,50);close(clock.worldScale,expected);}
 close(clock.worldNow,120);close(clock.uiNow,1200);close(clock.targetScale,1);assert.equal(clock.transition,null);
 clock.advance(0,20);close(clock.worldNow,140);
});
check('recovery integral is independent of render frame subdivision',()=>{
 const a=fixture().clock,b=fixture().clock;for(const c of [a,b]){c.setBulletTime(true);c.setBulletTime(false);}advance(a,200,5);advance(b,200,40);close(a.worldNow,120);close(b.worldNow,a.worldNow);
});
check('opening again during recovery cancels ramp and returns immediately to 20 percent',()=>{
 const {clock}=fixture();clock.setBulletTime(true);clock.setBulletTime(false);advance(clock,100);close(clock.worldScale,.6);const before=clock.worldNow;clock.setBulletTime(true);assert.equal(clock.transition,null);advance(clock,100);close(clock.worldNow-before,20);
});
check('world frame cap prevents a suspended tab from advancing combat in one jump',()=>{
 const {clock}=fixture();clock.advance(0,5000);close(clock.uiDelta,5000);close(clock.uiNow,6000);close(clock.worldDelta,TIME_TUNING.maxFrameMs);clock.setBulletTime(true);clock.advance(0,1000);close(clock.worldDelta,TIME_TUNING.maxFrameMs*.2);
});
check('negative or missing delta never reverses either clock',()=>{
 const {clock}=fixture();clock.advance(0,-100);clock.advance(0);close(clock.worldNow,0);close(clock.uiNow,1000);close(clock.worldDelta,0);close(clock.uiDelta,0);
});
check('pause freezes world while real UI continues',()=>{
 const {clock}=fixture();clock.pause('capture');advance(clock,5000);close(clock.worldNow,0);close(clock.uiNow,6000);close(clock.worldScale,0);assert.equal(clock.worldPaused,true);
});
check('resume removes only its own reason and retains other pause owners',()=>{
 const {clock}=fixture();clock.setBulletTime(true);clock.pause('overview');clock.pause('hitstop');clock.resume('hitstop');clock.advance(0,20);close(clock.worldNow,0);assert.deepEqual(clock.snapshot().pauseReasons,['overview']);clock.resume('overview');clock.advance(0,20);close(clock.worldNow,4);close(clock.worldScale,.2);
});
check('timed hitstop expires on UI time and partial frame simulates only live tail',()=>{
 const {clock}=fixture();clock.pause('hitstop',{durationMs:30});clock.advance(0,50);close(clock.worldDelta,20);close(clock.worldNow,20);assert.equal(clock.worldPaused,false);assert.deepEqual(clock.snapshot().pauseReasons,[]);
});
check('multiple timed reasons choose latest deadline without early unfreeze',()=>{
 const {clock}=fixture();clock.pause('a',{durationMs:10});clock.pause('b',{durationMs:30});clock.advance(0,20);close(clock.worldNow,0);assert.deepEqual(clock.snapshot().pauseReasons,['b']);clock.advance(0,20);close(clock.worldNow,10);assert.equal(clock.worldPaused,false);
});
check('recovery completes while world paused and does not add hidden simulation',()=>{
 const {clock}=fixture();clock.setBulletTime(true);clock.pause('capture');clock.setBulletTime(false);advance(clock,200);close(clock.worldNow,0);close(clock.worldScale,0);clock.resume('capture');close(clock.worldScale,1);clock.advance(0,20);close(clock.worldNow,20);
});
check('overview and export gate world without freezing UI or changing bullet target',()=>{
 const {scene,clock}=fixture();clock.setBulletTime(true);scene.overviewOpen=true;clock.advance(0,20);close(clock.worldNow,0);close(clock.uiNow,1020);scene.exporting=true;scene.overviewOpen=false;clock.advance(0,20);close(clock.worldNow,0);scene.exporting=false;clock.advance(0,20);close(clock.worldNow,4);close(clock.worldScale,.2);
});
check('clock domain registry defaults world and accepts explicit UI without changing clocks',()=>{
 const {clock}=fixture();const worldObject={},uiObject={};clock.register(worldObject);clock.register(uiObject,{domain:'ui'});assert.equal(clock.domain(worldObject),'world');assert.equal(clock.domain(uiObject),'ui');assert.equal(clock.domain({clockDomain:'ui'}),'ui');assert.equal(clock.register(uiObject,{domain:'ui'}),uiObject);assert.equal(clock.register(null),null);
});
check('manual scale is safely bounded and zero is a world pause',()=>{
 const {clock}=fixture();clock.setWorldScale(4);close(clock.worldScale,1);clock.setWorldScale(-1);close(clock.worldScale,0);clock.advance(0,20);close(clock.worldNow,0);clock.setWorldScale(.4);clock.advance(0,20);close(clock.worldNow,8);
});
check('native physics is fed once per frame and retains original fixed step',()=>{
 const {scene,clock,world,frame,calls}=fixture({install:true});assert.equal(scene.physics.disabled,true);frame(20);assert.equal(calls.length,1);close(calls[0].delta,20);assert.equal(world.fixedStep,true);assert.equal(world.timeScale,1);assert.equal(world.stepsLastFrame,0);clock.pause('test');frame(20);assert.equal(calls.length,1);
});
check('physics displacement scales to one fifth over same real duration without velocity edits',()=>{
 const normal=fixture({install:true}),slow=fixture({install:true});slow.clock.setBulletTime(true);for(let i=0;i<500;i++){normal.frame(20);slow.frame(20);}close(normal.world.x,1000,1e-6);close(slow.world.x,200,1e-6);close(slow.world.x/normal.world.x,.2);close(slow.clock.worldNow,2000);assert.equal(normal.calls.length,500);assert.equal(slow.calls.length,500);
});
check('native sprite and particle updates consume scaled delta exactly once; UI stays real',()=>{
 const {scene,clock,frame}=fixture({install:true});const calls=[];
 const object=domain=>({active:true,anims:{timeScale:2},type:'ParticleEmitter',timeScale:3,preUpdate(time,delta){calls.push({domain,time,delta});}});
 const worldObject=object('world'),uiObject=object('ui');scene.sys.updateList._active.push(worldObject,uiObject);scene.children.list.push(worldObject,uiObject);clock.register(uiObject,{domain:'ui'});clock.setBulletTime(true);frame(20);
 assert.deepEqual(calls.map(c=>[c.domain,c.delta]),[['world',4],['ui',20]]);close(calls[0].time,4);close(calls[1].time,1020);close(worldObject.anims.timeScale,2);close(worldObject.timeScale,3);close(uiObject.anims.timeScale,2);
 calls.length=0;clock.pause('test');frame(20);assert.deepEqual(calls.map(c=>[c.domain,c.delta]),[['ui',20]]);
});
check('new native objects added after bullet-time entry inherit central clock without registration',()=>{
 const {scene,clock,frame}=fixture({install:true});clock.setBulletTime(true);const updates=[];scene.sys.updateList._active.push({active:true,preUpdate(_time,delta){updates.push(delta);}});frame(20);assert.deepEqual(updates,[4]);
});
check('world tweens retain local rates and advance once while UI tweens run in real time',()=>{
 const {scene,clock,frame}=fixture({install:true});const worldTween={elapsed:0,timeScale:2,update(delta){this.elapsed+=delta*this.timeScale;return false;}},uiTween={elapsed:0,timeScale:3,clockDomain:'ui',update(delta){this.elapsed+=delta*this.timeScale;return false;}};
 scene.tweens.items=[worldTween,uiTween];clock.setBulletTime(true);frame(20);for(const tween of scene.tweens.items)tween.update(scene.tweens.getDelta());close(worldTween.elapsed,8);close(uiTween.elapsed,60);close(worldTween.timeScale,2);
 clock.pause('test');frame(20);for(const tween of scene.tweens.items)tween.update(scene.tweens.getDelta());close(worldTween.elapsed,8);close(uiTween.elapsed,120);
});
check('tween-chain delay and children both consume one world delta without double scaling',()=>{
 const {scene,clock,frame}=fixture({install:true});const child={elapsed:0,timeScale:2,update(delta){this.elapsed+=delta*this.timeScale;return false;}},chain={delayElapsed:0,timeScale:1,update(delta){this.delayElapsed+=delta;child.update(delta*this.timeScale);return false;}};
 scene.tweens.items=[chain];clock.setBulletTime(true);frame(20);chain.update(scene.tweens.getDelta());close(chain.delayElapsed,4);close(child.elapsed,8);
});
check('a tween created inside a tween callback is scaled in the same manager step and factories restore',()=>{
 for(const factoryName of ['add','chain','existing','addCounter']){
  const {scene,clock,frame,factories}=fixture({install:true});const childUpdate=function(delta){this.elapsed+=delta;return false;},child={elapsed:0,update:childUpdate};let created=false;
  const parent={elapsed:0,update(delta){this.elapsed+=delta;if(!created){created=true;assert.equal(scene.tweens[factoryName](child),child);}return false;}};
  scene.tweens.add(parent);clock.setBulletTime(true);frame(20);
  // Phaser iterates the live array: callback-created entries run in this very step.
  for(let i=0;i<scene.tweens.items.length;i++)scene.tweens.items[i].update(scene.tweens.getDelta());
  close(parent.elapsed,4);close(child.elapsed,4);assert.notEqual(child.update,childUpdate);
  for(const name of Object.keys(factories))assert.notEqual(scene.tweens[name],factories[name]);
  scene.events.emit('shutdown');assert.equal(child.update,childUpdate);for(const name of Object.keys(factories))assert.equal(scene.tweens[name],factories[name]);
 }
});
check('registered UI containers pass real clock to descendants with explicit world override respected',()=>{
 const {scene,clock,frame}=fixture({install:true});const calls=[],container={};clock.register(container,{domain:'ui'});
 const child={active:true,parentContainer:container,preUpdate(_time,delta){calls.push(['ui-child',delta]);}},nested={parentContainer:container},grandchild={active:true,parentContainer:nested,preUpdate(_time,delta){calls.push(['ui-grandchild',delta]);}},worldChild={active:true,parentContainer:container,clockDomain:'world',preUpdate(_time,delta){calls.push(['world-child',delta]);}};
 scene.sys.updateList._active.push(child,grandchild,worldChild);assert.equal(clock.domain(child),'ui');assert.equal(clock.domain(grandchild),'ui');assert.equal(clock.domain(worldChild),'world');clock.setBulletTime(true);frame(20);
 assert.deepEqual(calls,[['ui-child',20],['ui-grandchild',20],['world-child',4]]);calls.length=0;clock.pause('test');frame(20);assert.deepEqual(calls,[['ui-child',20],['ui-grandchild',20]]);
});
check('world timer and UI timer use separate domains while local timer rates remain intact',()=>{
 const {scene,clock}=fixture();const a={timeScale:2},b={timeScale:3,clockDomain:'ui'};scene.time._active=[a,b];clock.setBulletTime(true);clock.advance(0,20);close(a.timeScale,.4);close(b.timeScale,3);assert.equal(scene.time.timeScale,1);
});
check('timer delta follows recovery integral instead of the end-of-frame scale',()=>{
 const {scene,clock}=fixture();const timer={timeScale:1,elapsed:0};scene.time._active=[timer];clock.setBulletTime(true);clock.setBulletTime(false);for(let i=0;i<4;i++){clock.advance(0,50);timer.elapsed+=50*timer.timeScale;}close(timer.elapsed,clock.worldNow);close(timer.elapsed,120);
});
check('timer delta respects a hitstop ending within the current frame',()=>{
 const {scene,clock}=fixture();const timer={timeScale:1};scene.time._active=[timer];clock.pause('hitstop',{durationMs:30});clock.advance(0,50);close(timer.timeScale*50,clock.worldDelta);close(timer.timeScale*50,20);
});
check('world pause prevents zero-delay timer dispatch while UI timers remain eligible',()=>{
 const {scene,clock}=fixture();const worldTimer={timeScale:1,paused:false,delay:0},uiTimer={timeScale:1,paused:false,delay:0,clockDomain:'ui'};scene.time._active=[worldTimer,uiTimer];clock.pause('hitstop');clock.advance(0,20);assert.equal(worldTimer.paused,true);assert.equal(uiTimer.paused,false);clock.resume('hitstop');clock.advance(0,20);assert.equal(worldTimer.paused,false);
});
check('native timers paused by their own owner stay paused after world resumes and cleanup',()=>{
 const {scene,clock}=fixture();const timer={timeScale:1,paused:true};scene.time._active=[timer];clock.pause('test');clock.advance(0,20);clock.resume('test');clock.advance(0,20);assert.equal(timer.paused,true);clock.destroy();assert.equal(timer.paused,true);
});
check('pending world timers inherit slow clock before their first native update',()=>{
 const {scene,clock}=fixture();const timer={timeScale:2,paused:false};scene.time._pendingInsertion=[timer];clock.setBulletTime(true);clock.advance(0,20);close(timer.timeScale,.4);clock.pause('test');clock.advance(0,20);assert.equal(timer.paused,true);clock.destroy();close(timer.timeScale,2);assert.equal(timer.paused,false);
});
check('runtime preserves deliberate local timer rate changes through clock recovery',()=>{
 const {scene,clock}=fixture();const timer={timeScale:2};scene.time._active=[timer];clock.setBulletTime(true);clock.advance(0,20);timer.timeScale=4;clock.advance(0,20);close(timer.timeScale,.8);clock.setWorldScale(1);clock.advance(0,20);close(timer.timeScale,4);
});
check('cleanup restores tween method and manager clock instead of wrapping dead runtime again',()=>{
 const {scene,clock}=fixture({install:true});const update=function(delta){return delta;},timer={timeScale:2},tween={timeScale:3,update};const managerDelta=clock.getTweenDelta;
 scene.tweens.items=[tween];scene.time._active=[timer];clock.setBulletTime(true);clock.advance(0,20);assert.notEqual(tween.update,update);clock.destroy();assert.equal(tween.update,update);assert.equal(scene.tweens.getDelta,managerDelta);close(timer.timeScale,2);close(tween.timeScale,3);
});
check('shutdown cleanup detaches clock hooks, is idempotent and does not advance dead clock',()=>{
 const {scene,clock,frame}=fixture({install:true});clock.setBulletTime(true);clock.pause('test');scene.events.emit('shutdown');assert.equal(clock.dead,true);assert.equal(scene.clocks,null);assert.equal(scene.events.listenerCount('preupdate'),0);assert.equal(scene.events.listenerCount('shutdown'),0);const before=clock.worldNow;clock.advance(0,20);frame(20);close(clock.worldNow,before);clock.destroy();close(clock.worldScale,1);
});

console.log(`PASS FullPortTime ${passed} checks`);
