import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {installCunningGame} from '../src/Systems/boss-ai/CunningBootstrap.js';
import {installCunningPreviewControls,getOwnedCunningPreviewControls} from '../src/Systems/boss-ai/CunningPreviewControls.js';

// Pure lifecycle contracts; no Phaser restart, player input or live acceptance is implied.
let checks=0;
function check(name,run){run();checks++;console.log('PASS '+name);}
class NodeStub{
  constructor(tag){this.tag=tag;this.style={};this.dataset={};this.children=[];this.attrs={};this.textContent='';}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  setAttribute(key,value){this.attrs[key]=value;}
  remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);}
}
class TargetStub extends EventEmitter{
  addEventListener(type,handler){this.on(type,handler);}
  removeEventListener(type,handler){this.off(type,handler);}
}
function fixture(){
  const f={controllers:[],adapters:[],created:0,active:true,constructorHook:null};
  const makeEncounter=(clock=0,hp=2000)=>({clock,hp,audit:[],result:null,
    energy:{canAttack:false},pressure:{action:null,selectAttack(){return 'native';},shaftJet:{presentationState:()=>null}},
    canBossAttack:()=>true,log(){return 'logged';}});
  const scene=f.scene={ready:true,events:new EventEmitter(),clocks:{uiNow:0,worldNow:0},
    sys:{isActive:()=>f.active},encounter:makeEncounter(),
    player:{body:{center:{x:2210,y:6000},bottom:6272}},boss:{body:{center:{x:3900,y:5900},bottom:6064}}};
  const game=f.game={events:new EventEmitter(),scene:{getScene:key=>{assert.equal(key,'FullPortScene');return scene;}},
    canvas:{},loop:{frame:1,actualFps:60,running:true}};
  scene.game=game;
  class Adapter{
    constructor(s){this.e=s.encounter;this.dead=false;f.adapters.push(this);}
    now(){return this.e.clock;} phase(){return 'II';} profile(){return {left:0,right:0};}
    destroy(){if(!this.dead){this.dead=true;this.destroyCount=(this.destroyCount??0)+1;}}
  }
  class Controller{
    constructor(a,{emit}){this.e=a.e;this.emit=emit;this.ticks=0;this.observations=[];this.destroyCount=0;f.controllers.push(this);f.created++;f.constructorHook?.();}
    tick(){this.ticks++;} select(){return null;} observe(kind,data){this.observations.push({kind,data});}
    snapshot(){return {current:null,nextAt:45000,history:[]};}
    destroy(){this.destroyCount++;}
  }
  f.options={adapterClass:Adapter,controllerClass:Controller};
  f.install=()=>installCunningGame(game,f.options);
  f.step=()=>game.events.emit('poststep');f.makeEncounter=makeEncounter;
  const document=f.document=new TargetStub();document.body=new NodeStub('body');document.createElement=tag=>new NodeStub(tag);
  f.window=new TargetStub();f.controls=()=>installCunningPreviewControls(scene,{document,window:f.window});
  return f;
}

check('same-scene shutdown rejects stale ready/encounter through repeated poststep before fresh create',()=>{
  const f=fixture(),stop=f.install();f.step();
  const old=f.scene.encounter,first=f.scene.cunning,oldText=f.scene.battleText;
  old.clock=47901;old.hp=0;f.scene.events.emit('boss-line',{id:'B-S-1'});
  assert.equal(oldText.queue.snapshot().active.boss.id,'B-S-1');
  f.scene.events.emit('shutdown');
  assert.equal(f.scene.ready,true);assert.equal(f.scene.encounter,old);
  assert.equal(first.controller.destroyCount,1);assert.equal(first.adapter.destroyCount,1);
  for(let i=0;i<5;i++)f.step();
  assert.equal(f.created,1);assert.equal(f.scene.cunning,undefined);assert.equal(f.scene.battleText,undefined);
  assert.equal(f.scene.events.listenerCount('preupdate'),0);assert.equal(f.scene.events.listenerCount('update'),0);
  assert.equal(f.scene.events.listenerCount('boss-line'),0);assert.equal(oldText.queue.destroyed,true);
  f.scene.ready=false;f.scene.encounter=f.makeEncounter();f.step();assert.equal(f.created,1);
  f.scene.ready=true;f.step();f.step();
  const fresh=f.scene.cunning;assert.notEqual(fresh,first);assert.equal(fresh.e,f.scene.encounter);assert.equal(f.created,2);
  assert.equal(f.scene.events.listenerCount('preupdate'),1);assert.equal(f.scene.events.listenerCount('update'),2);
  assert.equal(f.scene.events.listenerCount('boss-line'),1);
  f.scene.events.emit('boss-line',{id:'B-S-1'});
  assert.equal(f.scene.battleText.queue.snapshot().active.boss.shownAt,0);
  old.log('player-hit',{amount:20});assert.equal(fresh.controller.observations.length,0);
  f.scene.events.emit('preupdate');assert.equal(first.controller.ticks,0);assert.equal(fresh.controller.ticks,1);stop();
});
check('encounter replacement without shutdown disposes old owned wrappers text and listeners',()=>{
  const f=fixture(),stop=f.install();f.step();const old=f.scene.cunning,text=f.scene.battleText;
  f.scene.events.emit('boss-line',{id:'B-S-1'});f.scene.encounter=f.makeEncounter(10,2000);f.step();
  assert.equal(old.controller.destroyCount,1);assert.equal(old.adapter.destroyCount,1);assert.equal(text.queue.destroyed,true);
  assert.equal(f.created,2);assert.equal(f.scene.cunning.e,f.scene.encounter);
  assert.equal(f.scene.events.listenerCount('preupdate'),1);assert.equal(f.scene.events.listenerCount('boss-line'),1);
  assert.equal(f.scene.battleText.queue.snapshot().active.boss,null);stop();
});
check('inactive scene cannot attach even when old ready and encounter fields remain set',()=>{
  const f=fixture(),stop=f.install(),old=f.scene.encounter;f.active=false;
  f.step();f.step();assert.equal(f.created,0);assert.equal(f.scene.ready,true);assert.equal(f.scene.encounter,old);
  f.active=true;f.step();assert.equal(f.created,1);stop();
});
check('shutdown before first ready still retires the observed old encounter',()=>{
  const f=fixture(),stop=f.install();f.scene.ready=false;f.step();f.scene.events.emit('shutdown');
  f.scene.ready=true;f.step();assert.equal(f.created,0);
  f.scene.encounter=f.makeEncounter();f.step();assert.equal(f.created,1);stop();
});
check('duplicate game installation and synchronous poststep reentry keep one poll and one controller',()=>{
  const f=fixture(),stop=f.install();assert.equal(f.install(),stop);
  assert.equal(f.game.events.listenerCount('poststep'),1);assert.equal(f.game.events.listenerCount('destroy'),1);
  f.constructorHook=f.step;f.step();assert.equal(f.created,1);f.step();assert.equal(f.created,1);
  assert.equal(f.scene.events.listenerCount('preupdate'),1);stop();
});
check('stop and game destroy remove only owned handlers and leave native scene state intact',()=>{
  for(const mode of ['stop','destroy']){
    const f=fixture(),stop=f.install(),e=f.scene.encounter;let foreignTicks=0;
    f.scene.events.on('preupdate',()=>foreignTicks++);f.step();
    if(mode==='stop'){stop();stop();}else f.game.events.emit('destroy');
    assert.equal(f.game.events.listenerCount('poststep'),0);assert.equal(f.game.events.listenerCount('destroy'),0);
    assert.equal(f.scene.events.listenerCount('shutdown'),0);assert.equal(f.scene.events.listenerCount('destroy'),0);
    assert.equal(f.scene.events.listenerCount('preupdate'),1);f.scene.events.emit('preupdate');assert.equal(foreignTicks,1);
    assert.equal(f.controllers[0].destroyCount,1);assert.equal(f.scene.encounter,e);assert.equal(f.scene.ready,true);
    assert.equal(f.scene.cunning,undefined);assert.equal(f.scene.battleText,undefined);f.step();assert.equal(f.created,1);
  }
});
check('scene destroy closes old listeners and still refuses its retired encounter',()=>{
  const f=fixture(),stop=f.install();f.step();f.scene.events.emit('destroy');
  assert.equal(f.controllers[0].destroyCount,1);assert.equal(f.scene.events.listenerCount('shutdown'),0);
  f.step();assert.equal(f.created,1);assert.equal(f.scene.cunning,undefined);stop();
});
check('preview binding owns the current encounter and shutdown removes its DOM and input listeners',()=>{
  const f=fixture(),stop=f.install();f.step();f.scene.cunningControls=true;
  const api=f.controls();assert.equal(api.e,f.scene.encounter);assert.equal(f.scene.cunningControls,api);assert.equal(f.controls(),api);
  f.scene.events.emit('postupdate');const state=JSON.parse(api.output.dataset.state);assert.equal(state.at,0);assert.equal(state.hp,2000);
  assert.equal(f.document.body.children.length,1);assert.equal(f.window.listenerCount('keydown'),1);
  f.scene.events.emit('shutdown');assert.equal(api.host.removed,true);assert.equal(f.scene.cunningControls,undefined);
  assert.equal(f.document.body.children.length,0);assert.equal(f.document.listenerCount('click'),0);assert.equal(f.window.listenerCount('keydown'),0);
  assert.equal(f.scene.events.listenerCount('postupdate'),0);f.step();assert.equal(f.scene.cunning,undefined);stop();
});
check('preview replacement reads new HP/time and cannot retain the prior dead encounter closure',()=>{
  const f=fixture(),stop=f.install();f.step();const old=f.scene.encounter;old.clock=47901;old.hp=0;
  const first=f.controls();f.scene.events.emit('postupdate');assert.equal(JSON.parse(first.output.dataset.state).hp,0);
  f.scene.encounter=f.makeEncounter(5,2000);f.step();assert.equal(first.host.removed,true);
  const next=f.controls();f.scene.events.emit('postupdate');const state=JSON.parse(next.output.dataset.state);
  assert.equal(next.e,f.scene.encounter);assert.equal(state.at,5);assert.equal(state.hp,2000);
  assert.equal(f.document.body.children.length,1);assert.equal(f.scene.events.listenerCount('postupdate'),1);
  assert.equal(f.window.listenerCount('keydown'),1);assert.equal(f.scene.events.listenerCount('battle-text-shown'),1);stop();
});
check('direct stale preview tick closes itself and mismatched or inactive bindings are rejected',()=>{
  const f=fixture(),stop=f.install();f.step();const old=f.controls();
  f.scene.encounter=f.makeEncounter(5,2000);f.scene.events.emit('postupdate');assert.equal(old.host.removed,true);
  f.scene.cunningControls=true;assert.equal(f.controls(),null);assert.equal(f.scene.cunningControls,undefined);assert.equal(f.document.body.children.length,0);
  f.step();f.active=false;assert.equal(f.controls(),null);f.active=true;
  const fresh=f.controls();assert.equal(fresh.e,f.scene.encounter);
  const other={e:f.makeEncounter()};f.scene.cunningControls=other;fresh.destroy();assert.equal(f.scene.cunningControls,other);
  assert.equal(f.scene.events.listenerCount('postupdate'),0);stop();
});
check('stop shutdown or encounter replacement during construction cannot resurrect an attachment',()=>{
  for(const mode of ['stop','shutdown','replacement']){
    const f=fixture(),stop=f.install();
    f.constructorHook=()=>{
      f.constructorHook=null;
      if(mode==='stop')stop();
      else if(mode==='shutdown')f.scene.events.emit('shutdown');
      else f.scene.encounter=f.makeEncounter(5,2000);
    };
    f.step();assert.equal(f.created,1);assert.equal(f.controllers[0].destroyCount,1);
    assert.equal(f.scene.cunning,undefined);assert.equal(f.scene.battleText,undefined);assert.equal(f.scene.events.listenerCount('preupdate'),0);
    if(mode==='replacement'){f.step();assert.equal(f.created,2);assert.equal(f.scene.cunning.e,f.scene.encounter);}
    else {f.step();assert.equal(f.created,1);}
    stop();
  }
});
function foreignBinding(e){return {e,destroyCalls:0,destroy(){this.destroyCalls++;},adapter:{phase:()=> 'II'},snapshot:()=>({current:null,history:[],nextAt:45000})};}
check('pre-existing foreign same-encounter bindings are never adopted or destroyed by stop/shutdown',()=>{
  for(const mode of ['stop','shutdown']){
    const f=fixture(),foreign={};let externalTicks=0;
    for(const key of ['cunning','cunningControls','battleText','battleTextCanvas','battleTextTriggers'])foreign[key]=f.scene[key]=foreignBinding(f.scene.encounter);
    f.scene.events.on('preupdate',()=>externalTicks++);
    const stop=f.install();f.step();f.step();assert.equal(f.created,0);
    assert.equal(getOwnedCunningPreviewControls(f.scene),null);
    if(mode==='stop')stop();else f.scene.events.emit('shutdown');
    for(const key of Object.keys(foreign)){assert.equal(f.scene[key],foreign[key],key);assert.equal(foreign[key].destroyCalls,0,key);}
    f.scene.events.emit('preupdate');assert.equal(externalTicks,1);stop();
  }
});
check('foreign same or different encounter slot replacement preserves the foreign instances and cleans owned ones',()=>{
  for(const identity of ['same','different'])for(const mode of ['stop','shutdown']){
    const f=fixture(),stop=f.install();f.step();const own=f.scene.cunning,controls=f.controls();
    const e=identity==='same'?f.scene.encounter:f.makeEncounter(5,2000);
    const foreign=f.scene.cunning=foreignBinding(e),foreignControls=f.scene.cunningControls=foreignBinding(e);
    f.step();assert.equal(own.controller.destroyCount,1);assert.equal(f.created,1);
    if(mode==='stop')stop();else f.scene.events.emit('shutdown');
    assert.equal(f.scene.cunning,foreign);assert.equal(foreign.destroyCalls,0);
    assert.equal(f.scene.cunningControls,foreignControls);assert.equal(foreignControls.destroyCalls,0);
    assert.equal(controls.host.removed,true);assert.equal(getOwnedCunningPreviewControls(f.scene),null);
    assert.equal(f.window.listenerCount('keydown'),0);assert.equal(f.scene.events.listenerCount('postupdate'),0);
    assert.equal(f.scene.events.listenerCount('preupdate'),0);assert.equal(own.controller.destroyCount,1);stop();
  }
});
check('stop still destroys the exact owned references when foreign slots are replaced before any next poststep',()=>{
  const f=fixture(),stop=f.install();f.step();const own=f.scene.cunning,controls=f.controls();
  const foreign=f.scene.cunning=foreignBinding(f.scene.encounter),foreignControls=f.scene.cunningControls=foreignBinding(f.scene.encounter);
  stop();assert.equal(own.controller.destroyCount,1);assert.equal(own.adapter.destroyCount,1);
  assert.equal(controls.host.removed,true);assert.equal(getOwnedCunningPreviewControls(f.scene),null);
  assert.equal(f.scene.cunning,foreign);assert.equal(f.scene.cunningControls,foreignControls);
  assert.equal(foreign.destroyCalls,0);assert.equal(foreignControls.destroyCalls,0);
  assert.equal(f.scene.events.listenerCount('preupdate'),0);assert.equal(f.scene.events.listenerCount('postupdate'),0);
});
check('preview installer preserves foreign same-encounter and mismatched slots without owning or replacing them',()=>{
  for(const identity of ['same','different']){
    const f=fixture(),stop=f.install();f.step();
    const foreign=f.scene.cunningControls=foreignBinding(identity==='same'?f.scene.encounter:f.makeEncounter());
    assert.equal(f.controls(),identity==='same'?foreign:null);assert.equal(f.scene.cunningControls,foreign);
    assert.equal(getOwnedCunningPreviewControls(f.scene),null);assert.equal(foreign.destroyCalls,0);
    assert.equal(f.document.body.children.length,0);assert.equal(f.window.listenerCount('keydown'),0);
    stop();assert.equal(f.scene.cunningControls,foreign);assert.equal(foreign.destroyCalls,0);
  }
});
check('a foreign same-encounter preview replacement closes only our registered listeners on the next tick',()=>{
  const f=fixture(),stop=f.install();f.step();const owned=f.controls();
  assert.equal(getOwnedCunningPreviewControls(f.scene),owned);
  const foreign=f.scene.cunningControls=foreignBinding(f.scene.encounter);
  f.scene.events.emit('postupdate');assert.equal(owned.host.removed,true);
  assert.equal(getOwnedCunningPreviewControls(f.scene),null);assert.equal(f.scene.cunningControls,foreign);
  assert.equal(foreign.destroyCalls,0);assert.equal(f.scene.events.listenerCount('postupdate'),0);
  assert.equal(f.window.listenerCount('keydown'),0);stop();assert.equal(foreign.destroyCalls,0);
});
check('new encounter owned by another installer survives replacement cleanup and later stop',()=>{
  const f=fixture(),stop=f.install();f.step();const old=f.scene.cunning,controls=f.controls(),text=f.scene.battleText;
  f.scene.encounter=f.makeEncounter(5,2000);
  const foreign=f.scene.cunning=foreignBinding(f.scene.encounter),foreignControls=f.scene.cunningControls=foreignBinding(f.scene.encounter);
  f.step();assert.equal(old.controller.destroyCount,1);assert.equal(controls.host.removed,true);assert.equal(text.queue.destroyed,true);
  assert.equal(f.scene.cunning,foreign);assert.equal(f.scene.cunningControls,foreignControls);assert.equal(f.created,1);
  stop();assert.equal(f.scene.cunning,foreign);assert.equal(f.scene.cunningControls,foreignControls);
  assert.equal(foreign.destroyCalls,0);assert.equal(foreignControls.destroyCalls,0);
  assert.equal(f.scene.events.listenerCount('preupdate'),0);assert.equal(f.scene.events.listenerCount('postupdate'),0);
});
console.log(`Bootstrap lifecycle: ${checks} pure checks passed; real R restart acceptance remains required.`);
