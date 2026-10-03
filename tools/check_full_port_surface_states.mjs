import assert from 'node:assert/strict';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';

const arena=new FullPortArena({art:{invalidate(){}},platformBodies:{}});
arena.createTiledMapOrAdapter();let destroyed=0;
for(const r of [...arena.data.solids,...arena.data.platforms].filter(r=>!r.requiresB))arena.bindings.set(r.id,{body:{enable:true},destroy(){destroyed++;}});
const bridge=arena.data.platforms.find(r=>r.breakable),row=arena.rectBindings.get(bridge.id);
const coincident=[...row];arena.platformRects.push(coincident);arena.sync();
assert(arena.allRects.includes(row));arena.open(bridge);
assert(!arena.allRects.includes(row),'Destroyed one-way platforms must leave navigation as well as physics');
assert(arena.allRects.includes(coincident),'Do not erase a different dynamic surface with identical bounds');
assert(!arena.data.art.some(o=>o.id===bridge.id));
assert(!arena.data.art.some(o=>o.kind==='trussRun'&&o.x===bridge.x&&o.y===bridge.y+86));
const n=destroyed;arena.open(bridge);assert.equal(destroyed,n,'Opening a surface twice is safe');
const gate=arena.data.chuteGate,gateRow=arena.rectBindings.get(gate.id);
for(let i=0;i<3;i++){
 arena.setGateOpen(gate,true);assert(!arena.allRects.includes(gateRow));
 arena.setGateOpen(gate,false);assert.equal(arena.allRects.filter(r=>r===gateRow).length,1);
}
arena.createStaticRect=()=>({body:{enable:true},destroy(){}});
arena.unlockReturn();const landing=arena.data.platforms.find(p=>p.requiresB),landingRow=arena.rectBindings.get(landing.id);
assert(arena.allRects.includes(landingRow));arena.unlockReturn();assert.equal(arena.allRects.filter(r=>r===landingRow).length,1);
console.log('PASS: bridge physics/art/navigation removal, coincident dynamic surface preservation, idempotence, G gate cycling and B1 unlock.');
