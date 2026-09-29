import fs from 'node:fs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/vfx/mech/blue/scavenger-call/manifest.json',import.meta.url)));
import assert from 'node:assert/strict';
import ScavengerCall,{callFrame,muzzlePosition,contactGround,poseCenterY} from '../src/Systems/vfx/ScavengerCall.js';
assert.equal(callFrame(399,false),3);assert.equal(callFrame(1200,false),3,'never fire before core launch');assert.equal(callFrame(400),4);assert.equal(callFrame(620),6);assert.equal(callFrame(800),7);
assert.equal(muzzlePosition({x:100,y:200,flipX:false}).x+muzzlePosition({x:100,y:200,flipX:true}).x,200);
const sprite=()=>{const o={active:true};for(const method of ['setOrigin','setScale','setDepth','setAlpha','setVisible','setPosition','setFlipX','setFrame','setBlendMode','setCrop'])o[method]=(...args)=>{o[method]=o[method];o[method+'Args']=args;return o;};o.destroy=()=>o.active=false;return o;};
const listeners=new Map(),boss={x:100,y:200,depth:30,flipX:false,visible:true,setVisible(v){this.visible=v;}};
const scene={boss,cache:{json:{get:()=>manifest}},events:{on:(k,f)=>listeners.set(k,f),off:k=>listeners.delete(k)},add:{sprite,image:sprite},encounter:{clock:0,pressure:{skills:{action:null}}},inspection:false};
globalThis.Phaser={BlendModes:{ADD:1}};
const vfx={play(){},sound(){},spawn(){return {sprite:sprite()};}};
const fx=new ScavengerCall(scene,vfx);fx.play('call',{castId:'a',at:0});scene.encounter.clock=350;fx.update();assert.equal(boss.visible,false);assert.deepEqual(fx.actor.setFrameArgs,[3]);
scene.encounter.clock=650;fx.update();assert.deepEqual(fx.actor.setFrameArgs,[3]);fx.play('launch',{castId:'a',at:650});fx.update();assert.deepEqual(fx.actor.setFrameArgs,[4]);
fx.play('cancel',{castId:'other'});assert.ok(fx.actor);fx.play('cancel',{castId:'a'});assert.equal(fx.actor,null);assert.equal(boss.visible,true);
fx.play('call',{castId:'b',at:700});scene.inspection=true;fx.update();assert.equal(fx.actor,null);assert.equal(boss.visible,true);fx.destroy();assert.equal(listeners.size,0);
console.log('PASS scavenger call: no early firing, delayed core launch, mirrored muzzle, cancellation, inspection and listener cleanup');

assert.equal(contactGround({arena:{allRects:[[0,396,300,20]]}},{x:100,y:200}),396);assert.equal(contactGround({arena:{allRects:[[0,700,300,20]]}},{x:100,y:200}),null,'no floating ground dust');

assert.equal(poseCenterY({y:500,body:{bottom:700}})+48*(25/6),700,"new pose soles align to actual physics feet");
