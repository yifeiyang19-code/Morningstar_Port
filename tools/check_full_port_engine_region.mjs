import assert from 'node:assert/strict';
import {CABIN,bodyInCabin} from '../src/Systems/full-port/FullPortLayout.js';
import {engineHeatGeometry,bodyInEngineRegion} from '../src/Systems/full-port/FullPortEngineRegion.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
let passed=0;const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const source={ship:{dockGreybox:{version:3,room:{x:17780,y:6336,w:2940,h:1472},engineControls:{start:18000,safety:20600,feet:7808}}},solids:[{name:'Engine housing upper',x:18400,y:6708,w:1700,h:620}]};
const body=(x,y,width=34,height=70)=>({x,y,width,height,enable:true,velocity:{x:100,y:100}});
check('new map-owned room and machine are read exactly, without geometry edits',()=>{
 const before=JSON.stringify(source),g=engineHeatGeometry(source);assert(g.formal);assert.deepEqual(g.polygon,[[17780,6336],[20720,6336],[20720,7808],[17780,7808]]);assert.deepEqual(g.bounds,{x:17780,y:6336,w:2940,h:1472});assert.deepEqual(g.machine,{x:18400,y:6708,w:1700,h:620});assert.equal(JSON.stringify(source),before);
});
check('legacy map retains its shared polygon and existing optical frame',()=>{
 const g=engineHeatGeometry({ship:{dockGreybox:{version:1}},solids:[]});assert(!g.formal);assert.deepEqual(g.polygon,CABIN);assert.deepEqual(g.bounds,{x:13430,y:5390,w:7300,h:1080});for(const b of [body(17800,5600),body(6000,6100),body(18400,7740)])assert.equal(bodyInEngineRegion(b,g),bodyInCabin(b));
});
check('new engine top, H2 and button/lower passage all lie in the heat region',()=>{
 const g=engineHeatGeometry(source);for(const b of [body(18400,6638),body(18000,6970),body(18000,7738),body(20600,7738)])assert(bodyInEngineRegion(b,g));assert(!bodyInEngineRegion(body(17000,6272),g));assert(!bodyInEngineRegion(body(17746,7000),g));assert(!bodyInEngineRegion(body(20720,7000),g));assert(!bodyInEngineRegion(body(18000,7808),g));
});
check('overlap is positive-area only and malformed or disabled bodies are excluded',()=>{
 const g=engineHeatGeometry(source);assert(!bodyInEngineRegion({...body(18000,7808),enable:false},g));assert(!bodyInEngineRegion(body(NaN,7000),g));assert(!bodyInEngineRegion(body(18000,7000,0),g));assert(bodyInEngineRegion(body(17779,7000,2,2),g));assert(!bodyInEngineRegion(body(17779.001,7000,1,1),g));
});
check('real Facilities heat application reaches new lower cabin and leaves cold ship alone',()=>{
 const p={active:true,body:body(18000,7738)},b={active:true,body:body(20600,7738)},cold={active:true,body:body(16500,6100)},hits=[];
 const f=Object.create(FullPortFacilities.prototype);Object.assign(f,{s:{player:p,boss:b,inspection:false},e:{energy:{canAttack:true},environmentHit:(source,context)=>hits.push({source,...context}),hurt:(source,context)=>hits.push({source,...context})},heatGeometry:engineHeatGeometry(source),heat:{temperature:.8,ringAngle:0,ringSpeed:0,phase:'hot',update(){}},ring:{},engineLabel:{setText(){}},units:new Set([{actor:p,character:true},{actor:b,character:true},{actor:cold,character:true}]),exposure:new Map()});
 for(let i=0;i<60;i++)f.updateHeat(.05);close(f.s.playerThermalSlow,.28);assert.equal(hits.filter(row=>row.interval===3).length,1);assert.equal(hits.filter(row=>row.dot).length,12);close(cold.body.velocity.x,100);
});
console.log(`PASS engine region ${passed} checks`);
