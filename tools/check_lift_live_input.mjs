import fs from 'node:fs';
import assert from 'node:assert/strict';
// Replay the corrected departure-window assertion over untouched browser traces.
// Arrival/open-door exit samples must not be counted as waiting to depart.
for(const id of ['west','crown','east'])for(const direction of ['W','S']){
 const file=new URL(`../docs/map-rework/lift-door-review/direction/Lift-${id}-${direction}-input.json`,import.meta.url);
 const proof=JSON.parse(fs.readFileSync(file)),rows=proof.samples;
 const waiting=rows.filter(r=>r.waiting&&r.phase==='open'&&!r.recall);
 assert(waiting.length>1&&waiting.at(-1).t-waiting[0].t>=500,`${id}/${direction}: at least 500ms waiting for choice`);
 assert(waiting.every(r=>r.carY===waiting[0].carY&&r.door===1&&!r.immune),`${id}/${direction}: open, stationary, no waiting immunity`);
 for(const [name,passed] of Object.entries(proof.checks))if(name!=='waitsForDirection')assert(passed,`${id}/${direction}: ${name}`);
 const endpoints={west:[2560,6272],crown:[128,2560],east:[6272,7808]},expected=endpoints[id][direction==='W'?0:1];
 assert.equal(rows.at(-1).carY,expected);
 console.log(`PASS real ${id} ${direction}: waited ${Math.round(waiting.at(-1).t-waiting[0].t)}ms, arrived ${expected}, exited, closed, recalled.`);
}
