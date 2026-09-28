import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir='docs/map-rework/';
const read=name=>JSON.parse(fs.readFileSync(dir+name,'utf8'));
const ramps=read('Ramp-live-review-v3.json'),gated=read('Ramp-B1-live-review-v3.json');
assert.equal(ramps.length,112);assert.equal(gated.length,4);
assert([...ramps,...gated].every(r=>r.pass&&r.contacts>5),'All live walking cases must pass');
const walk=read('West-cargo-natural-walk-v3.json'),cargo=read('Cargo-natural-climb-v3.json'),lift=read('West-lift-ride-v3.json');
assert(Math.abs(walk.at(-1).y-6272)<20&&Math.min(...walk.map(s=>s.y))<5588);
assert(cargo.at(-1).step===10&&Math.abs(cargo.at(-1).y-3456)<16);
assert(lift.some(s=>s.phase==='closing')&&lift.some(s=>s.phase==='riding')&&lift.at(-1).phase==='idle');
for(const s of lift.filter(s=>['closing','riding'].includes(s.phase)))assert(s.immune,'Occupied lift protection');
for(let i=1;i<lift.length;i++){
 const a=lift[i-1],b=lift[i];assert(Math.abs(b.carY-a.carY)<=560*(b.t-a.t)/1000+1,'Actual lift recording cannot teleport');
 if(b.phase==='riding')assert.equal(b.door,0,'Doors stay closed in motion');
}
const summary={source:'Recorded live Phaser physics, via ordinary input playback',ramps:{ordinary:112,unlockedB1:4,passed:116},walk:{samples:walk.length,seconds:walk.at(-1).t/1000},cargo:{samples:cargo.length,seconds:cargo.at(-1).t/1000,topY:cargo.at(-1).y},lift:{samples:lift.length,seconds:lift.at(-1).t/1000,phases:[...new Set(lift.map(s=>s.phase))],speedLimit:560,occupiedProtection:true},limitations:['B1 route uses an already-unlocked test state; it does not certify the dial puzzle.','Damage immunity and timed-power edge cases are separately checked by the mechanism regression tests.','Other districts retain their previous art; this is not final art approval.']};
fs.writeFileSync(dir+'West-cargo-validation-v3.json',JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2));
