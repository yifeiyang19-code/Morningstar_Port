import assert from 'node:assert/strict';
import Energy from '../src/Systems/full-port/FullPortEnergy.js';
let count=0;const near=(a,b)=>assert(Math.abs(a-b)<1e-9);const check=(name,fn)=>{try{fn();count++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name);throw e;}};
check('no heat preserves the exact720000 primary phase',()=>{const e=new Energy();assert.equal(e.heatDrainBonus,0);assert.equal(e.drainMultiplier,1);e.update(720000);assert.equal(e.phase,'transition');});
check('heat is additive with environment hits and does not remove primary energy instantly',()=>{
 const e=new Energy();e.environmentHit();for(const value of [.02,.01,.005,.02])assert(e.addHeatDrainBonus(value));near(e.heatDrainBonus,.055);near(e.drainMultiplier,1.08);assert.equal(e.remaining,1);assert.equal(e.environmentHits,1);assert.equal(e.turretHits,0);assert.deepEqual(e.drainEvents(),[]);
});
check('heat changes only subsequent continuous drain, without compounded rate',()=>{
 const e=new Energy();e.update(360000);e.addHeatDrainBonus(.02);near(e.remaining,.5);e.update(7200);near(e.remaining,.4898);e.addHeatDrainBonus(.01);near(e.drainMultiplier,1.03);e.update(7200);near(e.remaining,.4795);
});
check('many heat samples have no artificial environmental count or cap',()=>{const e=new Energy();for(let i=0;i<100;i++)e.addHeatDrainBonus(.02);near(e.drainMultiplier,3);assert.equal(e.environmentHits,0);assert.equal(e.remaining,1);});
check('transition and full60000 berserk ignore further heat and never skip to victory',()=>{
 const e=new Energy();e.addHeatDrainBonus(.02);e.update(e.primaryRemainingMs);assert.equal(e.phase,'transition');assert(!e.addHeatDrainBonus(.02));e.update(3000);assert.equal(e.phase,'berserk');for(let i=0;i<100;i++)assert(!e.addHeatDrainBonus(.02));assert.equal(e.emergencyRemaining,60000);e.update(59999);assert.equal(e.phase,'berserk');e.update(1);assert.equal(e.phase,'scan');
});
check('zero world delta and invalid values cannot change rate or energy',()=>{const e=new Energy();for(const x of [0,-1,NaN,Infinity])assert.throws(()=>e.addHeatDrainBonus(x),TypeError);e.update(0);assert.equal(e.drainMultiplier,1);assert.equal(e.remaining,1);const fresh=new Energy();assert.equal(fresh.heatDrainBonus,0);});
console.log('PASS heat energy '+count+' checks');
