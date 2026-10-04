import assert from 'node:assert/strict';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import ReworkBossPressure from '../src/Systems/ReworkBossPressure.js';

const originalUpdate=ReworkBossPressure.prototype.update;
// Rendering/physics are covered by browser acceptance. Keep real formal scheduling here.
ReworkBossPressure.prototype.update=function(){return true;};
function fixture(){
 const pressure=Object.create(FullPortPressure.prototype),selected=[];
 pressure.e={clock:60000,energy:{phase:'primary'},nextAttack:0,stunUntil:0,canBossAttack:()=>true,log:(event,data)=>{if(event==='boss-active-selection')selected.push(data.attack);}};
 pressure.scene={boss:{body:{center:{x:0,y:800},bottom:1000}},player:{body:{center:{x:600,y:965},bottom:1000}}};
 pressure.clearLine=()=>true;pressure.rotation=0;pressure.nextScare=0;pressure.nextGravity=0;pressure.meleeSafeUntil=0;
 const module=()=>({readyAt:0,ready:0,action:null,choose:()=>true,start:()=>true,update:()=>true,occupied:()=>false,hasDangerousFlights:()=>false});
 for(const name of ['magnetic','shaftJet','anchorSweep','airspace','fracture','overpressure','prediction','barrier'])pressure[name]=module();
 pressure.skills={...module(),fields:[],ready:{scavenger:0,piercing:95000},choose:()=> 'scavenger'};
 pressure.support={...module(),ready:{drones:0,suppression:0},bombs:[],bullets:[],choose:()=> 'drones'};
 pressure.arsenal={...module(),ready:{slaughter:0,missiles:0},start(kind){this.ready[kind]=pressure.e.clock+28000;return true;}};
 pressure.rush=module();
 pressure.start=kind=>{if(kind==='scare')pressure.nextScare=pressure.e.clock+8000;return true;};
 pressure.anchorSweep.hasDangerousFlights=()=>false;
 return {pressure,selected};
}
try{
 const {pressure:p,selected}=fixture();
 for(let i=0;i<28;i++){p.selectAttack(16);p.e.clock+=5000;}
 assert.equal(selected[0],'scare','same-floor large body must qualify despite 165px center height difference');
 assert.equal(selected[1],'slaughter');
 assert(selected.filter(x=>x==='scare').length>=2,'always-ready regional skills must not starve rush');
 assert(selected.filter(x=>x==='slaughter').length>=2,'always-ready regional skills must not starve phantom');
 assert(selected.includes('fracture')&&selected.includes('support'),'core attacks must not starve other skills');
 console.log('PASS real scheduler fairly rotates core, regional and support attacks');

 const {pressure:q}=fixture();q.rotation=1;q.selectAttack(16);
 assert.equal(q.arsenal.ready.slaughter-q.e.clock,14000);
 q.e.energy.phase='berserk';q.arsenal.ready.slaughter=0;q.rotation=1;q.selectAttack(16);
 assert.equal(q.arsenal.ready.slaughter-q.e.clock,7000);
 q.e.nextAttack=q.e.clock+9000;q.setAttackRest();assert.equal(q.e.nextAttack-q.e.clock,200);
 q.e.energy.phase='primary';q.e.nextAttack=q.e.clock+9000;q.setAttackRest();assert.equal(q.e.nextAttack-q.e.clock,2000);
 q.e.nextAttack=q.e.clock+1100;q.setAttackRest();assert.equal(q.e.nextAttack-q.e.clock,2000,'short legacy recovery also uses the ordinary encounter rhythm');
 console.log('PASS ordinary and berserk recovery/cooldown differences');

 const {pressure:r,selected:blocked}=fixture();r.meleeSafeUntil=r.e.clock+2500;r.selectAttack(16);
 assert(!['scare','slaughter'].includes(blocked[0]),'gravity release cannot chain directly into melee');
 r.skills.ready.piercing=r.e.clock+35000;r.shaftJet.readyAt=r.e.clock+20000;r.arsenal.ready.slaughter=r.e.clock+14000;
 r.onBerserk();assert.equal(r.skills.ready.piercing-r.e.clock,35000);assert.equal(r.shaftJet.readyAt-r.e.clock,20000);assert.equal(r.arsenal.ready.slaughter-r.e.clock,5600);
 console.log('PASS gravity melee grace and sparse penetrating cooldowns remain protected');

 const {pressure:s}=fixture();s.action={kind:'scare'};s.e.nextAttack=s.e.clock+9000;s.updateAction=()=>{s.action=null;return true;};s.update(16);
 assert.equal(s.e.nextAttack-s.e.clock,2000);
 s.action={kind:'scare'};s.e.energy.phase='berserk';s.e.nextAttack=s.e.clock+9000;s.update(16);
 assert.equal(s.e.nextAttack-s.e.clock,200);
 console.log('PASS completed action normalizes long inherited rest through update');
 const {pressure:t}=fixture();let selections=0;t.selectAttack=()=>{selections++;return true;};
 t.magnetic.hasDangerousFlights=()=>true;assert(t.busy());t.updateAction(16);assert.equal(selections,0,'Released magnetic crates keep the active attack slot after Boss recovery');
 t.magnetic.hasDangerousFlights=()=>false;t.updateAction(16);assert.equal(selections,1,'Attack selection resumes when released hazards end');
 t.magnetic.readyAt=t.e.clock+26000;t.e.energy.phase='berserk';t.onBerserk();assert.equal(t.magnetic.readyAt-t.e.clock,26000,'Confirmed magnetic cooldown is not shortened by generic rage scaling');
 console.log('PASS released magnetic hazards retain attack slot and fixed26s cooldown');
 console.log('PASS boss aggression checks');
}finally{ReworkBossPressure.prototype.update=originalUpdate;}
