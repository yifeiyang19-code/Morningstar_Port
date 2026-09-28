import assert from 'node:assert/strict';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {advanceLift,liftDestination,G_POWER_SECONDS} from '../src/Systems/full-port/LiftMotion.js';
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
 f.gDone=true;f.gRemaining=.1;f.d={chuteGate:gate};f.lifts=[occupied,empty];f.e={say(){}};
 f.s={player:{body:{x:0,y:0,width:34,height:70}},arena:{setGateOpen(r,open){if(!open)closures++;}}};f.updatePower(.2);
 assert.equal(f.gDone,false);assert.equal(f.gRemaining,0);assert.equal(occupied.phase,'riding');assert.equal(empty.phase,'idle');assert.equal(closures,1);
 f.s.player.body={x:gate.x+20,y:gate.y-40,width:34,height:70};f.updatePower(.1);assert.equal(closures,1,'Do not close onto an actor');
 let opened=0;f.interaction=()=>({kind:'power',id:'G'});f.s.arena.setGateOpen=(r,open)=>{if(open)opened++;};f.interactNearest();assert.equal(f.gRemaining,G_POWER_SECONDS);assert.equal(opened,1);f.updatePower(10);f.interactNearest();assert.equal(f.gRemaining,G_POWER_SECONDS-10,'Holding/repeated pressing does not continually refill active power');
}
// All FullPortEncounter damage sources must respect occupied-lift immunity, even in combat.
{
 const e=Object.create(FullPortEncounter.prototype);e.scene={inspection:false,playerLiftInvulnerable:true};e.hp=6;e.hurt('missile');e.hurt('heat');e.hurt('falling cargo');assert.equal(e.hp,6);
}
console.log(`PASS ${count} lift routes: closing, bounded real motion, arrival opening; timed G power, restart, safe gate closure, occupied power loss and damage immunity.`);
