import assert from 'node:assert/strict';
import FullPortEnergy from '../src/Systems/full-port/FullPortEnergy.js';

let checks = 0;
function check(name, test) {
    try { test(); checks++; console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name}`); throw error; }
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

check('unassisted primary lasts 12 minutes and zero energy is not victory', () => {
    const energy = new FullPortEnergy();
    energy.update(719999);
    assert.equal(energy.phase, 'primary');
    assert.ok(energy.remaining > 0);
    assert.deepEqual(energy.update(1).map(e => e.to), ['transition']);
    assert.equal(energy.remaining, 0);
    assert.equal(energy.canAttack, false);
});
check('environment acceleration is additive against base and has no instant damage', () => {
    const energy = new FullPortEnergy();
    for (let i = 0; i < 40; i++) assert.equal(energy.environmentHit(), true);
    assert.equal(energy.remaining, 1);
    assert.equal(energy.drainMultiplier, 2);
    energy.update(360000);
    assert.equal(energy.phase, 'transition');
});
check('later hits accelerate only subsequent drain', () => {
    const energy = new FullPortEnergy();
    energy.update(360000);
    energy.environmentHit();
    close(energy.remaining, 0.5);
    energy.update(7200);
    close(energy.remaining, 0.48975);
});
check('140 turret hits remove 4.2 percent without drain acceleration', () => {
    const energy = new FullPortEnergy();
    for (let i = 0; i < 140; i++) close(energy.turretHit(), 0.0003);
    close(energy.remaining, 0.958);
    assert.equal(energy.drainMultiplier, 1);
    assert.equal(energy.environmentHits, 0);
    close(energy.primaryRemainingMs, 689760);
});
check('turret depletion queues exactly one transition and cannot skip emergency time', () => {
    const energy = new FullPortEnergy();
    energy.update(719900);
    close(energy.turretHit(), 100 / 720000);
    assert.equal(energy.phase, 'transition');
    assert.equal(energy.turretHit(), 0);
    assert.equal(energy.environmentHit(), false);
    assert.deepEqual(energy.update(0).map(e => [e.to, e.reason]), [['transition', 'turret']]);
    assert.deepEqual(energy.update(0), []);
    energy.update(3000);
    assert.equal(energy.phase, 'berserk');
    assert.equal(energy.emergencyRemaining, 60000);
    assert.equal(energy.routeInteractionsLocked, true);
    assert.equal(energy.canAttack, true);
    for (let i = 0; i < 100; i++) { energy.environmentHit(); energy.turretHit(); }
    assert.equal(energy.emergencyRemaining, 60000);
    energy.update(59999);
    assert.equal(energy.phase, 'berserk');
    assert.equal(energy.emergencyRemaining, 1);
    energy.update(1);
    assert.equal(energy.phase, 'scan');
    assert.equal(energy.canAttack, false);
});
check('debug primary duration keeps full 60 second berserk and 15 second epilogue', () => {
    const energy = new FullPortEnergy({ primaryMs: 60000 });
    const events = energy.update(138000);
    assert.deepEqual(events.map(e => e.to), ['transition', 'berserk', 'scan', 'retreat', 'victory']);
    assert.deepEqual(events.map(e => e.elapsed), [60000, 63000, 123000, 130000, 138000]);
    assert.equal(energy.phase, 'victory');
    assert.equal(energy.emergencyRemaining, 0);
    assert.deepEqual(energy.update(10000), []);
    assert.equal(energy.elapsed, 138000);
});
check('fractional frames and one large update reach the same lifecycle', () => {
    const energy = new FullPortEnergy({ primaryMs: 60000 });
    const events = [];
    for (let i = 0; i < 8280; i++) events.push(...energy.update(1000 / 60));
    assert.equal(energy.phase, 'victory');
    assert.equal(events.length, 5);
    close(energy.elapsed / 1000, 138);
});
check('invalid time input cannot mutate state', () => {
    for (const primaryMs of [0, -1, NaN, Infinity]) assert.throws(() => new FullPortEnergy({ primaryMs }), TypeError);
    const energy = new FullPortEnergy();
    for (const ms of [-1, NaN, Infinity]) assert.throws(() => energy.update(ms), TypeError);
    assert.equal(energy.remaining, 1);
    assert.equal(energy.elapsed, 0);
});
console.log(`PASS FullPortEnergy: ${checks} scenarios`);
