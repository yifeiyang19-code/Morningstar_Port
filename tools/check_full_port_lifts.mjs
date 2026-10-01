import assert from 'node:assert/strict';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {advanceLift,liftDestination,selectLiftDirection,canSelectLift,pushLiftToTop,callLift,updateLiftExit,G_POWER_SECONDS,LIFT_SPEED,LIFT_DOOR_SECONDS} from '../src/Systems/full-port/LiftMotion.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
const d=buildFullPort();let count=0;
for(const spec of d.lifts)for(let at=0;at<spec.stops.length;at++)for(const direction of ['W','S']){
 const l={...spec,at,y:spec.ys[at],phase:'open',door:1,passenger:false};
 for(let i=0;i<100;i++)advanceLift(l,.02);
 assert.equal(l.y,spec.ys[at],'Boarding never selects a destination automatically');assert.equal(l.phase,'open');
 const expected=direction==='W'?Math.min(...spec.ys):Math.max(...spec.ys);assert.equal(spec.ys[liftDestination(l,direction)],expected);
 if(l.y===expected){assert.equal(selectLiftDirection(l,direction),false);assert.equal(l.phase,'open');continue;}
 assert(selectLiftDirection(l,direction));assert.equal(selectLiftDirection(l,direction==='W'?'S':'W'),false,'In-flight choice cannot redirect');
 let time=0,moved=0;const stages=new Set();
 while(!l.justReleased&&time<25){const before=l.y,phase=l.phase;advanceLift(l,.02);stages.add(l.phase);assert(Math.abs(l.y-before)<=LIFT_SPEED*.02+.001,'No teleport');if(phase==='closing')assert.equal(l.y,before,'Doors close before travel');if(l.y!==before){assert.equal(l.door,0);moved++;}time+=.02;}
 assert.equal(l.y,expected);assert.equal(l.door,1);assert.equal(l.phase,'unloading');assert(stages.has('riding')&&stages.has('opening'));assert(moved>10);count++;
 assert(time<=Math.abs(spec.ys[at]-expected)/1120+2*LIFT_DOOR_SECONDS+.08,'New travel time is twice as fast, preserving door timing');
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
 let elapsed=0;while(l.jetDriven&&elapsed<20){const before=l.y,door=l.door;advanceLift(l,.02);assert(l.y<=before&&before-l.y<=LIFT_SPEED*.02+.001);if(door>0&&l.phase!=='opening'&&l.phase!=='unloading'&&l.phase!=='open')assert.equal(l.y,before);elapsed+=.02;}
 assert.equal(l.y,Math.min(...spec.ys));assert.equal(l.door,1);assert.equal(l.jetDriven,false);assert.equal(l.justReleased,passenger);
 assert.equal(pushLiftToTop(l),false,'Already at top does not restart or grant another journey');
}
{
 const l={...d.lifts.find(l=>l.rule==='west'),at:5,y:3000,phase:'riding',door:0,passenger:true,target:1,moving:true};assert(pushLiftToTop(l));advanceLift(l,.05);assert.equal(l.y,2944);assert.equal(l.stops[l.target],'5F');
 assert.equal(pushLiftToTop({...l,rule:'east'}),false);
 const f=Object.create(FullPortFacilities.prototype),jet={requiresG:true,passenger:false,phase:'calling',moving:true,jetDriven:true};f.lifts=[jet];f.gDone=true;f.gRemaining=.01;f.d={chuteGate:d.chuteGate};f.e={say(){}};f.s={player:{body:{x:0,y:0,width:34,height:70}},arena:{setGateOpen(){}}};f.updatePower(.02);assert.equal(f.gDone,false);assert.equal(jet.phase,'calling');assert.equal(jet.moving,true);
}
console.log('PASS jet lift redirection: both top destinations, empty/occupied, no teleport, downward reversal, G expiry and top idempotence');
for(const spec of d.lifts){
 const l={...spec,scale:spec.w/591,at:0,y:spec.ys[0],phase:'unloading',door:1,passenger:false,moving:false};
 const body={left:l.x+l.w-10,right:l.x+l.w+24,top:l.y-70,bottom:l.y};
 updateLiftExit(l,body);assert.equal(l.phase,'unloading','Do not close on a body still crossing the door');
 body.left+=100;body.right+=100;updateLiftExit(l,body);assert.equal(l.phase,'sealing');
 const y=l.y;advanceLift(l,.3);assert(l.door>0&&l.door<1);assert.equal(l.y,y);
 body.left=l.x+l.w-5;updateLiftExit(l,body);assert.equal(l.phase,'unloading','Return into doorway prevents closure');
 body.left=l.x+l.w+40;updateLiftExit(l,body);
 for(let i=0;i<100;i++)advanceLift(l,.02);
 assert.equal(l.phase,'idle');assert.equal(l.door,0);assert.equal(l.y,y);assert.equal(l.target,null);
 for(let i=0;i<300;i++)advanceLift(l,.02);
 assert.equal(l.door,0,'Parked door never reopens without a bell');
 assert(callLift(l,0));for(let i=0;i<50;i++)advanceLift(l,.02);
 assert.equal(l.phase,'open');assert.equal(l.y,y);assert.equal(l.door,1,'Same-floor bell opens');
 assert(callLift(l,1));const before=l.y;advanceLift(l,.2);assert.equal(l.y,before);assert(l.door>0,'Remote recall closes before moving');
 for(let i=0;i<600&&l.phase!=='open';i++)advanceLift(l,.02);
 assert.equal(l.y,l.ys[1]);assert.equal(l.phase,'open');assert.equal(l.door,1);
 l.passenger=true;assert.equal(callLift(l,0),false,'A bell never overrides a passenger journey');
}
console.log('PASS all 3 cars: full-body exit, smooth auto-close, obstruction reopening, parked closed, same-floor bell and remote recall.');
for(const spec of d.lifts){
 const l={...spec,scale:spec.w/591,at:0,y:spec.ys[0],phase:'open',door:1,passenger:false,hasBoarded:true,awaitingChoice:true};
 const body={center:{x:l.x+l.w/2},left:l.x+80,right:l.x+114,top:l.y-70,bottom:l.y};
 assert(canSelectLift(l,body));assert.equal(callLift(l,1),false,'Cannot recall a car while someone chooses');
 body.center.x=l.x+l.w+100;body.left=l.x+l.w+83;body.right=body.left+34;
 assert.equal(canSelectLift(l,body),false);updateLiftExit(l,body);assert.equal(l.phase,'sealing','Exiting without choosing still closes the door');
}
console.log('PASS choice waiting, occupied call protection, and exit without travelling.');
