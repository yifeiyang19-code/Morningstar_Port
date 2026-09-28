import assert from 'node:assert/strict';
import {EngineHeatStudy,heatTuning} from '../docs/map-rework/engine-heat-model.js';
for(const order of [['start','safety'],['safety','start']]){
 const e=new EngineHeatStudy();e.press(order[0]);e.update(3);assert.equal(e.phase,'idle');assert.equal(e.temperature,0);e.press(order[1]);assert.equal(e.phase,'heating');assert.equal(e.press('start'),false);
 e.update(8);assert.equal(e.dangerous,false);const slowSpeed=e.ringSpeed;e.update(2);assert(e.ringSpeed>slowSpeed);assert(e.dangerous);
 assert.equal(e.effects({inside:true,character:true}).speed,heatTuning.speedMultiplier);assert.equal(e.effects({inside:true,character:false}).speed,1);assert(e.effects({inside:true,character:false}).damageRate>0);assert.deepEqual(e.effects({inside:false,character:true}),{speed:1,damageRate:0});
 e.update(8.2);assert.equal(e.phase,'cooling');const peakSpeed=e.ringSpeed;e.update(1);assert(e.ringSpeed<peakSpeed);assert(e.dangerous);assert.equal(e.press('safety'),false);e.update(7);assert.equal(e.dangerous,false);e.update(10);assert.equal(e.phase,'idle');assert.equal(e.ringSpeed,0);assert.equal(e.temperature,0);assert.equal(e.startPressed,false);assert.equal(e.safetyPressed,false);assert.equal(e.cycles,1);assert(e.press('start'));assert(e.press('safety'));assert.equal(e.phase,'heating');
}
console.log('PASS: either button order requires BOTH; blocked during heating/cooling; gradual acceleration/deceleration; threshold slow/DPS; outside unaffected; complete cooldown resets both button frames and permits next cycle.');
