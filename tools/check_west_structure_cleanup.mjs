import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import {buildWorldInterfaces,appendSharedFixtures} from '../src/Systems/full-port/regions/interfaces.js';
const oldSource=execFileSync('git',['show','516af26:src/Systems/full-port/regions/west.js'],{encoding:'utf8'}).replace("'./shared.js'",JSON.stringify(new URL('../src/Systems/full-port/regions/shared.js',import.meta.url).href));
const {buildWest:oldWest}=await import('data:text/javascript;base64,'+Buffer.from(oldSource).toString('base64'));
const old=createLayoutContext();buildWorldInterfaces(old);oldWest(old);
for(const [file,name] of [['cargo','buildCargo'],['dock','buildDock'],['defense','buildDefense'],['east','buildEast'],['bridge','buildBridge'],['underWest','buildUnderWest'],['underEast','buildUnderEast']]){
 const m=await import('../src/Systems/full-port/regions/'+file+'.js');m[name](old);
}appendSharedFixtures(old);
const before=old.d,after=buildFullPort();
const removed=before.solids.filter(r=>r.partition&&r.w===48&&r.h===510);
assert.deepEqual(removed.map(r=>[r.x,r.y,r.w,r.h]),[[1040,5428,48,510],[2510,4404,48,510],[1040,3380,48,510],[2510,2356,48,510],[1040,1332,48,510],[2510,308,48,510]],'Only the six user-approved cross rods are identified');
const ids=new Set(removed.map(r=>r.id));
assert.deepEqual(after.solids,before.solids.filter(r=>!ids.has(r.id)),'All other solid IDs and rectangles remain exact');
for(const key of ['platforms','stairs','crates','cranes','lifts','liftShafts','controls','walls','regions','shuttle'])assert.deepEqual(after[key],before[key],key+' must retain approved geometry and route checkpoints');
assert(after.solids.some(r=>r.name==='West atrium 21'&&r.x===1432&&r.y===952&&r.w===144&&r.h===48),'W21 200/120 transfer surface is retained');
assert.deepEqual(after.westGreybox,{...before.westGreybox,grates:[]},'Only visual fixed grates are removed from west metadata');
assert(!after.art.some(r=>r.westFloorGrate),'No fixed shaft-jet grates remain');
const frame=r=>r.name==='West frame'?{...r,fill:'#303b45',layer:7}:r;
assert.deepEqual(after.art,before.art.filter(r=>!ids.has(r.id)&&!r.westFloorGrate).map(frame),'Only six rods, fixed grates and approved rear-rib presentation change in art data');
const floors=[['G',6272,5248],['1F',5248,4224],['2F',4224,3200],['3F',3200,2176],['4F',2176,1152],['5F',1152,128]];
const coverage=floors.map(([floor,bottom,top])=>{
 const y=(bottom+top)/2;
 // Count real authored shaft walls, not the outer world boundary or art-only ribs.
 const walls=after.solids.filter(r=>r.shaftWall&&r.h>=70&&r.y<=y&&r.y+r.h>=y&&r.w>=34);
 return {floor,sampleY:y,hasHorizontalAttackBlocker:walls.length>0,walls:walls.map(r=>({name:r.name,rect:[r.x,r.y,r.w,r.h]}))};
});
console.log(JSON.stringify({status:'PASS',removed:removed.map(r=>({name:r.name,rect:[r.x,r.y,r.w,r.h]})),geometry:'All remaining geometry and route checkpoints exactly match approved baseline 516af26',coverage,missingFloors:coverage.filter(r=>!r.hasHorizontalAttackBlocker).map(r=>r.floor)},null,2));
