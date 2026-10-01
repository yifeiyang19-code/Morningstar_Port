import assert from 'node:assert/strict';
import {pushSpeed,pushStack,pushTravel,updatePlayerCratePush,updateCrateFall} from '../src/Systems/full-port/CratePush.js';
let count=0;const test=(name,fn)=>{fn();console.log('PASS '+name);count++;};
function setup(w=544,h=256){
 const b={id:'base',x:100,y:1000-h,w,h,loose:true,hp:3,vy:0,sprite:{},obj:{setPosition(x,y){this.x=x;this.y=y;},body:{updateFromGameObject(){}}}};b.values=[b.x,b.y,w,h];
 const p={x:66,y:930,width:34,height:70,velocity:{x:380,y:0},blocked:{down:true},touching:{down:false},get right(){return this.x+this.width},get left(){return this.x},get bottom(){return this.y+this.height}};
 const s={player:{body:p,setVelocityX(v){p.velocity.x=v;}},keyD:{isDown:true},keyA:{isDown:false},crateSprites:[b],arena:{allRects:[b.values,[-1000,1000,4000,80]],sync(){}},playerController:{directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}}};
 const upper=(w=256,h=176)=>{const a={...b,id:'upper',x:b.x+20,y:b.y-h,w,h,loose:false,sprite:{},obj:{setPosition(){},body:{updateFromGameObject(){}}}};a.values=[a.x,a.y,w,h];s.crateSprites.push(a);s.arena.allRects.push(a.values);return a;};
 return {s,b,p,upper};
}
test('larger volume slows movement, equal volume keeps equal speed',()=>{assert(pushSpeed([{w:256,h:256}])>pushSpeed([{w:544,h:256}]));assert(pushSpeed([{w:544,h:256}])>pushSpeed([{w:544,h:384}]));assert.equal(pushSpeed([{w:256,h:512}]),pushSpeed([{w:512,h:256}]));assert.equal(pushSpeed([{w:1,h:1}]),96);assert.equal(pushSpeed([{w:9000,h:9000}]),20);});
test('carried load contributes volume and moves without separating',()=>{const {s,b,upper}=setup(),a=upper(),row=b.values;const group=pushStack(s,b);assert.equal(group.length,2);assert(pushSpeed(group)<pushSpeed([b]));updatePlayerCratePush(s,.05);assert(b.x>100);assert.equal(a.x-b.x,20);assert.equal(b.values,row);assert.equal(b.sprite.x,b.x);assert.equal(a.sprite.x,a.x);assert.equal(b.obj.x,b.x+b.w/2);});
test('player and crate share the same limited push speed in both directions',()=>{for(const dir of [-1,1]){const {s,b,p}=setup();s.keyA.isDown=dir<0;s.keyD.isDown=dir>0;p.x=dir>0?b.x-p.width:b.x+b.w;const x=b.x;updatePlayerCratePush(s,.05);assert(Math.abs(p.velocity.x-dir*48)<1e-8);assert(Math.abs(b.x-x-dir*2.4)<1e-8);}});
test('a wall clips travel before penetration even with a large frame',()=>{const {s,b,p}=setup();s.arena.allRects.push([b.x+b.w+1,500,20,500]);updatePlayerCratePush(s,1);assert.equal(b.x,101);assert.equal(p.velocity.x,20);updatePlayerCratePush(s,.05);assert.equal(b.x,101);assert.equal(p.velocity.x,0);});
test('upper box cannot be pushed through a platform edge',()=>{const {s,b,upper}=setup(),a=upper();s.arena.allRects.push([a.x+a.w+1,a.y,80,a.h]);assert.equal(pushTravel(s,pushStack(s,b),10),1);});
test('platform edges no longer impose an invisible horizontal stop',()=>{const {s,b}=setup();s.arena.allRects[1]=[b.x,1000,b.w,80];assert.equal(pushTravel(s,[b],50),50);s.arena.allRects.push([b.x+b.w+2,1000,500,80]);assert.equal(pushTravel(s,[b],50),50);});
test('fixed, flying and magnetically controlled loads refuse player pushing',()=>{for(const flag of ['fixed','anchorFlying','magneticLocked']){const {s,b}=setup();b[flag]=true;assert.deepEqual(pushStack(s,b),[]);updatePlayerCratePush(s,.05);assert.equal(b.x,100);}const {s,b,upper}=setup();upper().magneticLocked=true;assert.deepEqual(pushStack(s,b),[]);});
test('airborne, locked, dash and blink movement cannot push crates',()=>{for(const set of [s=>s.player.body.velocity.y=-680,s=>s.player.body.blocked.down=false,s=>s.controlsLocked=true,s=>s.playerLiftInvulnerable=true,s=>s.playerController.directionalDash.isDashing=true,s=>s.playerController.blinkAbility.isBlinking=true]){const {s,b}=setup();set(s);updatePlayerCratePush(s,.05);assert.equal(b.x,100);assert.equal(s.cratePushState,null);}});
test('release clears push status without changing normal movement',()=>{const {s,p}=setup();updatePlayerCratePush(s,.05);s.keyD.isDown=false;p.velocity.x=0;updatePlayerCratePush(s,.05);assert.equal(s.cratePushState,null);assert.equal(p.velocity.x,0);});
test('horizontal input from the top of a box does not push it',()=>{const {s,b,p}=setup();p.y=b.y-p.height;updatePlayerCratePush(s,.05);assert.equal(b.x,100);});
test('Boss body stops a player-pushed box before overlap',()=>{const {s,b}=setup();s.boss={body:{x:b.x+b.w+.5,y:b.y,width:400,height:b.h}};assert.equal(pushTravel(s,[b],50),.5);});
test('Boss standing exactly on a crate is not a false side obstruction',()=>{const {s,b}=setup();s.boss={body:{x:b.x+40,y:b.y-160,width:100,height:160}};assert.equal(pushTravel(s,[b],5),5);});
test('upper crate leaves its base in either direction without dragging the base',()=>{for(const dir of [-1,1]){
 const {s,b,p,upper}=setup(),a=upper();a.loose=true;p.y=b.y-p.height;p.x=dir>0?a.x-p.width:a.x+a.w;s.keyA.isDown=dir<0;s.keyD.isDown=dir>0;
 const original=b.x;for(let i=0;i<800;i++){p.x=dir>0?a.x-p.width:a.x+a.w;updatePlayerCratePush(s,.05);if(dir>0?a.x>=b.x+b.w:a.x+a.w<=b.x)break;}
 assert.equal(b.x,original);assert(dir>0?a.x>=b.x+b.w:a.x+a.w<=b.x);const y=a.y;
 p.x=-900;updateCrateFall(s,.05);assert(a.y>y);
 for(let i=0;i<200;i++)updateCrateFall(s,.05);assert.equal(a.y+a.h,1000);assert.equal(a.vy,0);assert.equal(a.values[1],a.y);assert.equal(a.sprite.y,a.y);
}});
test('pushed shelf box falls onto first lower platform, never through it',()=>{
 const {s,b,p}=setup(256,176);s.encounter={hurt(){throw Error('Damage through landing structure');},damageBoss(){}};
 const edge=700;s.arena.allRects=[b.values,[0,1000,edge,60],[0,1350,2000,72]];
 for(let i=0;i<300&&b.x<edge;i++){p.x=b.x-p.width;updatePlayerCratePush(s,.05);}assert(b.x>=edge);
 p.x=b.x+10;p.y=1422;for(let i=0;i<80;i++){updateCrateFall(s,.05);assert(b.y+b.h<=1350);}
 assert.equal(b.y+b.h,1350);assert.equal(b.obj.y,b.y+b.h/2);assert.equal(b.vy,0);
});
test('tiny remaining contact supports a box until it fully clears the edge',()=>{
 const {s,b}=setup(256,176);s.arena.allRects=[b.values,[0,1000,b.x+.5,60],[0,1300,2000,60]];
 updateCrateFall(s,.05);assert.equal(b.y+b.h,1000);b.x+=1;b.values[0]=b.x;updateCrateFall(s,.05);assert(b.y+b.h>1000);
});
test('a load stack follows the base down and settles without overlap',()=>{
 const {s,b,p,upper}=setup(),a=upper();p.x=-900;s.arena.allRects[1]=[-1000,1400,4000,80];
 for(let i=0;i<160;i++)updateCrateFall(s,.05);assert.equal(b.y+b.h,1400);assert.equal(a.y+a.h,b.y);assert.equal(a.x-b.x,20);
});
console.log(`PASS ${count} crate-volume push scenarios`);