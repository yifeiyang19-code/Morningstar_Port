import assert from 'node:assert/strict';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {createLayoutContext} from '../src/Systems/full-port/regions/layout-context.js';
import {buildEast} from '../src/Systems/full-port/regions/east.js';
import {COMBAT_ZOOM} from '../src/Systems/CombatView.js';
import config from '../src/PlayerAbilities/PlayerAbilityConfig.js';
import {jumpProfile} from '../src/PlayerAbilities/JumpProfile.js';
const d=buildFullPort(),tower=d.eastTowerGreybox,ps=d.eastFloatingPlatforms;
let groups=0;
const check=(name,fn)=>{fn();groups++;console.log('PASS '+name);};
const profile=power=>jumpProfile(power,900,config.jumpBurstMultiplier,1/60);
const ordinary=profile(config.jumpPower).height,double=profile(config.doubleJumpPower).height;
const capacity=ordinary+double;
check('authored collision surfaces and core metadata cover the full ascent',()=>{
 assert.equal(ps.length,15);assert.equal(new Set(ps.map(p=>p.key)).size,15);
 assert.equal(new Set(ps.map(p=>p.surfaceId)).size,15);
 for(const p of ps){
  const r=d.platforms.find(r=>r.id===p.surfaceId);assert(r,'Every core platform has its real collision surface');
  assert.equal(r.y,p.y);assert.equal(r.w,p.width);assert.equal(r.h,p.thickness);
  assert.equal(p.width,600);assert.equal(p.thickness,50);
  assert(p.centerX>=p.minCenterX&&p.centerX<=p.maxCenterX);
 }
});
check('ordinary stepped double jump can clear every rise including G and roof',()=>{
 const rises=[6272-ps[0].y,...ps.slice(1).map((p,i)=>ps[i].y-p.y),ps.at(-1).y-128];
 assert(rises.every(r=>r>0&&r<=capacity-20),`Ascent needs a positive ordinary-jump margin: ${capacity}`);
 assert(rises.slice(1,-1).every(r=>r===400));
 assert.equal(rises[0],192);assert.equal(rises.at(-1),352);
 console.log(`  ordinary ${ordinary}, second ${double}, combined ${capacity}; route maximum ${Math.max(...rises)}`);
});
check('every combat-height window has at most six complete or partly visible platforms',()=>{
 const height=1080/COMBAT_ZOOM;
 const starts=ps.flatMap(p=>[p.y-height,p.y+p.thickness]);
 let max=0;
 for(const y of starts)max=Math.max(max,ps.filter(p=>p.y<y+height+.001&&p.y+p.thickness>y-.001).length);
 assert(max<=6,`${max} platforms intersect a ${height}-world-unit screen`);assert.equal(max,6);
});
check('horizontal ranges overlap while P1 avoids the G lift aperture',()=>{
 for(let i=1;i<ps.length;i++){
  const a=ps[i-1],b=ps[i];
  assert(Math.min(a.maxCenterX,b.maxCenterX)>Math.max(a.minCenterX,b.minCenterX),'Adjacent ranges share an alignment zone');
 }
 for(const p of ps){assert(p.minCenterX-300>=29376+32);assert(p.maxCenterX+300<=32448-32);}
 assert(ps[0].maxCenterX+300<=d.lifts.find(l=>l.id==='east').x-32);
 assert(ps.slice(1).every(p=>p.maxCenterX+300===32416),'Upper platforms cover the accepted far-right space');
});
check('old East floor/stair assemblies are absent and bridge landing remains owned by Bridge',()=>{
 assert(!d.stairs.some(p=>p.name.startsWith('East stair')));
 assert(!d.platforms.some(p=>p.name.startsWith('East floor')));
 assert(!d.art.some(p=>p.name?.startsWith('East floor')||p.name?.startsWith('East stair')));
 const roof=d.platforms.find(p=>p.name==='Broken bridge main'&&p.x===29376&&p.y===128&&p.w===3072);
 assert(roof?.breakable);assert.equal(tower.bridgeInterface.trussOwner,'map-bridge');
});
check('greybox shell and endpoint equipment cannot introduce blocking collision',()=>{
 const ids=new Set(tower.decorations.map(p=>p.id));
 assert(!d.solids.some(p=>ids.has(p.id)));assert(!d.platforms.some(p=>ids.has(p.id)));
 assert.deepEqual(tower.emp.origin,{x:30912,y:128});
 assert.deepEqual(tower.portal.anchor,{x:30400,y:6272});assert(tower.portal.coreIntegrationPending);
 assert(tower.decorations.filter(p=>p.name.startsWith('East pulse meter ')).length===6);
 assert(tower.decorations.some(p=>p.name==='East EMP antenna mast'&&p.y<128));
});
check('new regional objects preserve subsequent shared and other-region ID allocation',()=>{
 const ctx=createLayoutContext();buildEast(ctx);
 assert.deepEqual(ctx.d.eastFloatingPlatforms.slice(0,5).map(p=>p.surfaceId),[38,39,40,41,42]);
 assert(ctx.d.eastFloatingPlatforms.slice(5).every(p=>p.surfaceId<-41000));
 assert.equal(ctx.d.solids.find(p=>p.name==='East elevator ground sill').id,43);
 assert.equal(ctx.nextId(),44);
});
const boosted=profile(config.jumpPower*Math.sqrt(2)).height+double;
console.log(`NOTE current boost plus second jump ${boosted.toFixed(3)} cannot skip two 400 rises; core reward tuning remains pending.`);
console.log(`PASS east full-tower greybox: ${groups} groups. Static geometry checks do not replace actual keyboard ascent or maximum-speed gameplay.`);
