import assert from 'node:assert/strict';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
function fixture(id='A'){
 const f=Object.create(FullPortFacilities.prototype),n={kind:'dial',id,label:{setText(t){this.text=t;}},lamp:{setTint(){}}};
 f.playerTurret={active:null};f.dialProgress={A:0,B:0};f.interactables=[n];f.aDone=id==='B';f.near=true;f.supplies=0;f.unlocks=0;
 f.e={energy:{routeInteractionsLocked:false},nearby:()=>f.near,say(){}};
 f.s={inputState:{dashTap:{}},inputBuffer:{push:(...args)=>f.buffered=args},player:{body:{setVelocityX(v){f.vx=v;}}},arena:{unlockReturn(){f.unlocks++;}}};
 f.interaction=()=>n;f.updatePower=()=>{};f.supplyOne=()=>f.supplies++;
 const hit=(key,cycle=.5)=>{f.qte.cycle=cycle;f.s.inputState={dashTap:{[key]:true}};f.updateControls(0);f.s.inputState={dashTap:{}};};
 return {f,n,hit};
}
for(const id of ['A','B']){
 const {f,n,hit}=fixture(id);f.interactNearest();assert.equal(f.qte.sequence.length,3);
 hit('A');assert.equal(f.qte.index,1);assert.equal(f.s.controlsLocked,true);assert.equal(f.vx,0);
 hit('A');assert.equal(f.qte.index,1,'wrong key does not erase success');hit('D',.1);assert.equal(f.qte.index,1,'early input does not erase success');
 f.interactNearest();assert.equal(f.qte,null);assert.equal(f.dialProgress[id],1);assert.equal(f.s.controlsLocked,false);assert.match(n.label.text,/保留/);
 f.interactNearest();assert.equal(f.qte.index,1);f.near=false;f.updateControls(.9);assert.equal(f.qte,null);assert.equal(f.dialProgress[id],1);
 f.near=true;f.interactNearest();hit('D');assert.equal(f.qte.index,2);
 f.s.inputState={jumpPressed:true,dashTap:{}};f.updateControls(.1);assert.equal(f.qte,null);assert.equal(f.dialProgress[id],2);assert.equal(f.buffered[0],'jump');
 f.s.inputState={dashTap:{}};f.interactNearest();hit('A');assert.equal(f.qte,null);assert.equal(id==='A'?f.aDone:f.bDone,true);
 if(id==='B'){assert.equal(f.supplies,1);assert.equal(f.unlocks,1);f.interactNearest();assert.equal(f.qte.index,0,'new calibration requires three new successes');}
}
{
 const {f,hit}=fixture('B');f.e.energy.routeInteractionsLocked=true;f.interactNearest();hit('A');hit('D');hit('A');assert.equal(f.supplies,1);assert.equal(f.unlocks,0,'berserk route lock remains unchanged');
}
console.log('PASS A/B dials: 3 cumulative successes, failure retention, E/range/jump pause, repeat B and berserk restriction');
