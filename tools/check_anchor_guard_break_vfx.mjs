import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import Vfx,{GUARD_BREAK_LIMITS} from '../src/Systems/vfx/AnchorGuardBreakVfx.js';
const spr=(x,y,key)=>({x,y,key,frame:0,active:true,setScale(n){this.scale=n;return this;},setDepth(){return this;},setAlpha(n){this.alpha=n;return this;},setFlipX(){return this;},setOrigin(){return this;},setFrame(n){this.frame=n;return this;},setPosition(x,y){this.x=x;this.y=y;return this;},destroy(){this.active=false;}});
function setup(){const sounds=[];const s={encounter:{clock:1000},inspection:false,events:new EventEmitter(),add:{sprite:spr},cache:{audio:{exists:()=>true}},sound:{add(){const a={once(){},play(){},stop(){this.stopped=true;},destroy(){this.dead=true;}};sounds.push(a);return a;}},player:{body:{center:{x:200,y:250},bottom:285,velocity:{x:650,y:0},blocked:{down:true},touching:{down:false}}}};const fx=new Vfx(s);return {s,fx,sounds,tick(ms){s.encounter.clock+=ms;s.events.emit('postupdate');}};}
const data={castId:'cast-1',x:100,y:100,direction:1,vx:650,vy:-420};
{
 const {s,fx,sounds,tick}=setup();s.events.emit('anchor-guard-break',data);s.events.emit('anchor-guard-break',data);assert.deepEqual(fx.metrics,{breaks:1,landings:0,sounds:1});assert.equal(s.player.body.velocity.y,0,'presentation must not mutate velocity');
 tick(16);assert.equal(fx.metrics.landings,0,'initial grounded state is not landing');s.player.body.velocity.y=-420;tick(16);assert.equal(fx.metrics.landings,0,'upward velocity wins over stale ground flags');
 const snapshot=fx.effects.map(f=>[f.sprite.x,f.sprite.y,f.sprite.frame,f.sprite.alpha]);s.events.emit('postupdate');assert.deepEqual(fx.effects.map(f=>[f.sprite.x,f.sprite.y,f.sprite.frame,f.sprite.alpha]),snapshot,'paused clock freezes all visuals');
 s.player.body.blocked.down=false;s.player.body.velocity.y=200;tick(100);assert.ok(fx.effects.some(f=>f.kind==='trail'));s.player.body.blocked.down=true;s.player.body.velocity.y=0;tick(100);tick(100);assert.equal(fx.metrics.landings,1);assert.equal(fx.effects.filter(f=>f.kind==='landing').length,2);
 tick(1000);assert.equal(fx.effects.length,0);s.events.emit('shutdown');assert.equal(s.events.listenerCount('anchor-guard-break'),0);assert.equal(s.events.listenerCount('postupdate'),0);assert.ok(sounds.every(a=>a.dead));fx.destroy();
}
{
 const {s,fx,tick}=setup();s.events.emit('anchor-guard-break',data);s.player.body.blocked.down=false;s.player.body.velocity.y=-200;for(let i=0;i<100;i++)tick(60);assert.equal(fx.flight,null);assert.equal(fx.metrics.landings,0,'no fake landing on timeout');assert.ok(fx.effects.length<=GUARD_BREAK_LIMITS.maxEffects);s.inspection=true;tick(1);assert.equal(fx.effects.length,0);s.events.emit('anchor-guard-break',{...data,castId:'no'});assert.equal(fx.metrics.breaks,1);fx.destroy();
}
{
 const {s,fx,tick}=setup();for(let i=0;i<60;i++)s.events.emit('anchor-guard-break',{...data,castId:'cast-'+i});assert.ok(fx.effects.length<=40);s.encounter.clock=0;s.events.emit('postupdate');assert.equal(fx.effects.length,0);assert.equal(fx.seen.size,0);fx.destroy();
}
console.log('PASS independent guard-break VFX: dedup, no gameplay writes, clock pause, stale ground flags, real landing once, timeout, caps, restart and shutdown');
