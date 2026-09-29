import assert from 'node:assert/strict';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {advanceLift,liftDestination,pushLiftToTop,G_POWER_SECONDS} from '../src/Systems/full-port/LiftMotion.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
const d=buildFullPort();let count=0;
for(const spec of d.lifts)for(let at=0;at<spec.stops.length;at++){
 const l={...spec,at,y:spec.ys[at],phase:'closing',door:1,passenger:true};l.target=liftDestination(l);
 const expected=spec.rule==='west'?(spec.stops[at]==='1F'?2560:5568):spec.ys[1-at];assert.equal(spec.ys[l.target],expected);
 let time=0,moved=0;const stages=new Set();
 while(!l.justReleased&&time<25){const before=l.y,phase=l.phase;advanceLift(l,.02);stages.add(l.phase);assert(Math.abs(l.y-before)<=560*.02+.001,'No teleport');if(phase==='closing')assert.equal(l.y,before,'Doors close before travel');if(l.y!==before){assert.equal(l.door,0);moved++;}time+=.02;}
 assert.equal(l.y,expected);assert.equal(l.door,1);assert.equal(l.phase,'unloading');assert(stages.has('riding')&&stages.has('opening'));assert(moved>10);count++;
}
// Power expiry completes an occupied journey, cancels only empty powered lifts, and closes the gate safely.
{
 const f=Object.create(FullPortFacilities.prototype),gate=d.chuteGate,occupied={requiresG:true,passenger:true,phase:'riding',moving:true},empty={requiresG:true,passenger:false,phase:'calling',moving:true};let closures=0;
 f.gDone=true;f.gRemaining=.1;f.d={chuteGate:gate};f.lifts=[occupied,empty];f.e={say(){},energy:{routeInteractionsLocked:false}};f.playerTurret={active:null};
 f.s={player:{body:{x:0,y:0,width:34,height:70}},arena:{setGateOpen(r,open){if(!open)closures++;}}};f.updatePower(.2);
 assert.equal(f.gDone,false);assert.equal(f.gRemaining,0);assert.equal(occupied.phase,'riding');assert.equal(empty.phase,'idle');assert.equal(closures,1);
 f.s.player.body={x:gate.x+20,y:gate.y-40,width:34,height:70};f.updatePower(.1);assert.equal(closures,1,'Do not close onto an actor');
 let opened=0;f.interaction=()=>({kind:'power',id:'G'});f.s.arena.setGateOpen=(r,open)=>{if(open)opened++;};f.interactNearest();assert.equal(f.gRemaining,G_POWER_SECONDS);assert.equal(opened,1);f.updatePower(10);f.interactNearest();assert.equal(f.gRemaining,G_POWER_SECONDS-10,'Holding/repeated pressing does not continually refill active power');
 f.e.energy.routeInteractionsLocked=true;f.updatePower(G_POWER_SECONDS);f.interactNearest();assert.equal(f.gDone,false,'Berserk cannot restart expired G power');assert.equal(opened,1);
 const before={...empty};f.interaction=()=>({kind:'lift',lift:empty,stop:0});f.interactNearest();assert.deepEqual(empty,before,'Berserk cannot call an empty lift');
 f.shuttle={active:false};f.interaction=()=>({kind:'shuttle'});f.interactNearest();assert.equal(f.shuttle.active,false,'Berserk cannot activate a shuttle');
}
// All FullPortEncounter damage sources must respect occupied-lift immunity, even in combat.
{
 const e=Object.create(FullPortEncounter.prototype);e.energy={canAttack:true};e.scene={inspection:false,playerLiftInvulnerable:true};e.hp=6;e.hurt('missile');e.hurt('heat');e.hurt('falling cargo');assert.equal(e.hp,6);
}
console.log(`PASS ${count} lift routes: closing, bounded real motion, arrival opening; timed G power, restart, safe gate closure, occupied power loss and damage immunity.`);
for(const rule of ['west','crown'])for(const passenger of [false,true]){
 const spec=d.lifts.find(l=>l.rule===rule),l={...spec,at:0,y:spec.ys[0],phase:'open',door:1,passenger,moving:false};
 assert(pushLiftToTop(l));assert.equal(l.y,spec.ys[0]);assert.equal(l.target,spec.ys.indexOf(Math.min(...spec.ys)));
 let elapsed=0;while(l.jetDriven&&elapsed<20){const before=l.y,door=l.door;advanceLift(l,.02);assert(l.y<=before&&before-l.y<=11.201);if(door>0&&l.phase!=='opening'&&l.phase!=='unloading'&&l.phase!=='open')assert.equal(l.y,before);elapsed+=.02;}
 assert.equal(l.y,Math.min(...spec.ys));assert.equal(l.door,1);assert.equal(l.jetDriven,false);assert.equal(l.justReleased,passenger);
 assert.equal(pushLiftToTop(l),false,'Already at top does not restart or grant another journey');
}
{
 const l={...d.lifts.find(l=>l.rule==='west'),at:5,y:3000,phase:'riding',door:0,passenger:true,target:1,moving:true};assert(pushLiftToTop(l));advanceLift(l,.05);assert.equal(l.y,2972);assert.equal(l.stops[l.target],'5F');
 assert.equal(pushLiftToTop({...l,rule:'east'}),false);
 const f=Object.create(FullPortFacilities.prototype),jet={requiresG:true,passenger:false,phase:'calling',moving:true,jetDriven:true};f.lifts=[jet];f.gDone=true;f.gRemaining=.01;f.d={chuteGate:d.chuteGate};f.e={say(){}};f.s={player:{body:{x:0,y:0,width:34,height:70}},arena:{setGateOpen(){}}};f.updatePower(.02);assert.equal(f.gDone,false);assert.equal(jet.phase,'calling');assert.equal(jet.moving,true);
}
console.log('PASS jet lift redirection: both top destinations, empty/occupied, no teleport, downward reversal, G expiry and top idempotence');
