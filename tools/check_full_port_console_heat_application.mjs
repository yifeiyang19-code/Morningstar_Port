import assert from 'node:assert/strict';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import {bodyInCabin,CABIN,buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import {engineHeatGeometry,bodyInEngineRegion} from '../src/Systems/full-port/FullPortEngineRegion.js';
let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function fixture(engine=.7,port=.7,inside=true){
 const layout=buildFullPort(),geometry=engineHeatGeometry(layout),polygon=geometry.polygon;
 const cx=polygon.reduce((sum,p)=>sum+p[0],0)/polygon.length,cy=polygon.reduce((sum,p)=>sum+p[1],0)/polygon.length;
 const actor=()=>{const x=inside?cx-17:6000,y=inside?cy-35:6100;return {active:true,body:{x,y,width:34,height:70,center:{x:x+17,y:y+35},velocity:{x:100,y:100}}};};
 const player=actor(),boss=actor(),hits=[],s={player,boss,layout,inspection:false,consoleEffects:{temperatureAt:()=>port}};
 const f=Object.create(FullPortFacilities.prototype);Object.assign(f,{s,e:{energy:{canAttack:true},environmentHit:(source,context)=>hits.push({source,...context,boss:true}),hurt:(source,context)=>hits.push({source,...context,boss:false})},
  heatGeometry:geometry,heat:{temperature:engine,ringAngle:0,ringSpeed:0,phase:'hot',update(){}},ring:{},engineLabel:{setText(){}},units:new Set([{actor:player,character:true},{actor:boss,character:true}]),exposure:new Map()});
 assert.equal(bodyInCabin(player.body),inside,`fixture must use current cabin ${JSON.stringify(CABIN)}`);
 assert.equal(bodyInEngineRegion(player.body,geometry),inside,`fixture must use actual engine room ${JSON.stringify(geometry.bounds)}`);
 return {f,s,hits,player,boss};
}
check('overlapping sources use their maximum and one existing player damage stream',()=>{
 const f=fixture(.7,.9);for(let i=0;i<60;i++)f.f.updateHeat(.05);close(f.s.playerThermalSlow,.19);
 const player=f.hits.filter(row=>!row.boss);assert.equal(player.length,12);close(player.reduce((sum,row)=>sum+row.amount,0),150);assert(player.every(row=>row.source==='全港高温'&&row.dot));
 assert.equal(f.hits.filter(row=>row.boss).length,1);assert.equal(f.hits.find(row=>row.boss).interval,3);
});
check('stronger engine remains the source without double environment acceleration',()=>{
 const f=fixture(.95,.7);for(let i=0;i<120;i++)f.f.updateHeat(.05);close(f.s.playerThermalSlow,.145);assert.equal(f.hits.filter(row=>row.boss).length,2);assert(f.hits.every(row=>row.source==='主机舱高温'));
});
check('port heat can affect the above-ground player outside the engine cabin',()=>{
 const f=fixture(1,.7,false);for(let i=0;i<60;i++)f.f.updateHeat(.05);close(f.s.playerThermalSlow,.37);assert.equal(f.hits.filter(row=>row.boss).length,1);assert(f.hits.every(row=>row.source==='全港高温'));
});
check('below threshold heat slows but never damages or accumulates a hidden hot interval',()=>{
 const f=fixture(.6,.5);for(let i=0;i<100;i++)f.f.updateHeat(.05);close(f.s.playerThermalSlow,.46);assert.equal(f.hits.length,0);f.f.heat.temperature=.7;f.f.updateHeat(.05);assert.equal(f.hits.length,0);
});
check('inspection and nonattacking phases keep existing exposure and damage disabled',()=>{
 for(const mode of ['inspection','transition']){const f=fixture(.8,.9);if(mode==='inspection')f.s.inspection=true;else f.f.e.energy.canAttack=false;for(let i=0;i<100;i++)f.f.updateHeat(.05);assert.equal(f.hits.length,0);for(const value of f.f.exposure.values())assert.equal(value,0);}
});
console.log(`PASS console heat application ${passed} checks`);
