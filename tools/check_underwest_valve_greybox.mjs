import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import {buildWorldInterfaces,appendSharedFixtures} from '../src/Systems/full-port/regions/interfaces.js';
const oldSource=execFileSync('git',['show','516af26:src/Systems/full-port/regions/underWest.js'],{encoding:'utf8'}).replace("'./shared.js'",JSON.stringify(new URL('../src/Systems/full-port/regions/shared.js',import.meta.url).href)).replace("'./interfaces.js'",JSON.stringify(new URL('../src/Systems/full-port/regions/interfaces.js',import.meta.url).href));
const {buildUnderWest:old}=await import('data:text/javascript;base64,'+Buffer.from(oldSource).toString('base64'));
const c=createLayoutContext();buildWorldInterfaces(c);
for(const [file,name] of [['west','buildWest'],['cargo','buildCargo'],['dock','buildDock'],['defense','buildDefense'],['east','buildEast'],['bridge','buildBridge'],['underWest','buildUnderWest'],['underEast','buildUnderEast']]){if(file==='underWest')old(c);else(await import('../src/Systems/full-port/regions/'+file+'.js'))[name](c);}appendSharedFixtures(c);
const before=c.d,after=buildFullPort(),g=after.underWestValveStation;
// This approved revision changes internal B1 aperture widths and adds fixed-negative-ID geometry;
// every pre-existing cross-region interface and all outside-region objects must remain exact.
for(const k of ['solids','platforms','stairs','art']){
 const expected=before[k].map(r=>r.name==='West B1'?{...r,w:5280}:r);
 assert.deepEqual(after[k].filter(r=>r.id>=0||before[k].some(b=>b.id===r.id)),expected,k+' preserves all old IDs / interfaces; only approved B1 width changes');
}
for(const k of ['walls','controls','lifts','liftShafts','regions','gate','chuteGate','westGreybox'])assert.deepEqual(after[k],before[k],k+' exact');
assert.equal(after.crates.length,before.crates.length,'All original movable/explosive crates retained');
for(const b of before.crates){const actual=after.crates.find(q=>q.id===b.id);assert(actual);const expected={...b};if(b.x===8420&&b.y>=7456){expected.x=3400;expected.y-=768;}if(b.x===6470&&b.y===6864)expected.x=5850;assert.deepEqual(actual,expected,'Only box relocation to clear nozzle lane / new aperture');}
assert.equal(g.valves.length,4);assert.equal(g.valves.filter(v=>v.kind==='branch').length,3);assert.equal(g.ventGroups.length,3);
for(const body of [...after.solids,...after.platforms,...g.connections].filter(r=>r.underWestGrey)){
 const art=after.art.find(r=>r.id===body.id);assert(art&&art.graybox===true,'Every new collision surface must remain visibly rendered even without preview URL');
 assert.equal(art.fill,after.solids.some(r=>r.id===body.id)?'#61717b':'#9fafb7','Covers and walkable faces use distinct grey');
}
assert.equal(g.connections.length,2);assert.deepEqual(g.connections.map(r=>[r.x1,r.y1,r.x2,r.y2]),[[5800,7808,6600,7040],[9600,7808,10200,7040]]);
for(const [lo,hi] of [[6240,6600],[9840,10200]])assert(!after.platforms.some(r=>r.y===7040&&r.x<hi&&r.x+r.w>lo),'B1 real opening permits slope descent');
for(const f of ['B1','B2'])assert.equal(g.rooms.filter(r=>r.floor===f).length,4);
assert.equal(g.covers.length,4);for(const c of g.covers){assert(after.solids.some(r=>r.id===c.id),'Real attack-blocking cover');assert.equal(c.h,176,'Cover can be single-jumped');}
for(const group of g.ventGroups){assert.equal(group.collision,false,'Pipes are background only');assert.equal(group.vents.length,3);const v=g.valves.find(v=>v.id===group.valveId);assert.equal(v.groupId,group.id);for(const n of group.vents){assert.equal(n.y+n.h,n.feet);assert.equal(n.feet,v.feet);assert(after.platforms.concat(after.solids).some(p=>p.y===n.feet&&n.x>=p.x&&n.x+n.w<=p.x+p.w));assert(after.crates.every(b=>b.y+b.h!==n.feet||b.x+b.w<n.x-650||b.x>n.x+n.w+650),'No movable boxes near nozzle approach');assert(!g.covers.some(c=>c.y+c.h===n.feet&&c.x<n.x+n.w&&c.x+c.w>n.x),'No cover directly above vents');assert(group.pipe.some(p=>p.x<=n.x+n.w/2&&p.x+p.w>=n.x+n.w/2&&p.y+p.h===n.y));}assert(group.pipe.some(p=>p.x<v.x+v.w/2&&p.x+p.w>v.x-v.w/2&&p.y+p.h>=v.wheelCenterY));}
assert.deepEqual(g.trunkEndsAt,[10844,6552]);assert(g.trunk.every(p=>p.x+p.w<=10844));assert.deepEqual(g.interfaceWalls,after.solids.filter(r=>/^Cargo chute (left|right) wall$/.test(r.name)));
assert.deepEqual(g.grates,[]);assert.deepEqual(after.westGreybox.grates,[]);
for(const v of g.valves){assert(v.wheelDiameter>=2*70);assert(v.wheelCenterY>=v.feet-70&&v.wheelCenterY<=v.feet,'Wheel center meets standing dash body');assert.equal(v.wheelCenterY+v.wheelDiameter/2,v.feet,'Wheel does not enter floor');assert.equal(v.collision,false);assert(!after.solids.some(r=>r.x<v.x+200&&r.x+r.w>v.x-200&&r.y<v.feet&&r.y+r.h>v.feet-400),'400-high working area around valve clear');}
assert(Math.max(...g.valves.map(v=>v.x))-Math.min(...g.valves.map(v=>v.x))>=3500,'Valves distributed across station');
const eastThird=g.bounds[0]+g.bounds[2]*2/3;
assert(g.valves.filter(v=>v.x>=eastThird).length<=2,'No three valves crowded into station east third');
console.log('PASS revised valve station: 2 bidirectional apertures, 8 room segments, 4 real covers, retained boxes, 140 wheel scale, nonblocking background pipes, immutable outer interfaces.');

