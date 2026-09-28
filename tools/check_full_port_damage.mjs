import assert from 'node:assert/strict';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';

let checks = 0;
function check(name, test) {
    try { test(); checks++; console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name}`); throw error; }
}
check('single cast cap survives intervening casts and recovery', () => {
    const health = new FullPortDamage();
    assert.equal(health.take({ amount: 350, castId: 'beam' }, 0), 350);
    health.update(1000);
    assert.equal(health.take({ amount: 60, castId: 'missile' }, 601), 60);
    assert.equal(health.take({ amount: 350, castId: 'beam' }, 602), 250);
    assert.equal(health.take({ amount: 350, castId: 'beam' }, 1300), 0);
    assert.equal(health.hp, 1341);
});
check('skill-specific cap cannot rise during a cast or exceed 600', () => {
    const health = new FullPortDamage();
    assert.equal(health.take({ amount: 400, castId: 1, cap: 450 }, 0), 400);
    assert.equal(health.take({ amount: 400, castId: 1, cap: 600 }, 600), 50);
    assert.equal(health.take({ amount: 900, castId: 2, cap: 900 }, 1200), 600);
});
check('150 hit blocks direct hits through 599ms, allows exact 600ms', () => {
    const health = new FullPortDamage();
    assert.equal(health.take({ amount: 150 }, 100), 150);
    assert.equal(health.take({ amount: 60, castId: 'blocked' }, 699), 0);
    assert.equal(health.casts.has('blocked'), false);
    assert.equal(health.take({ amount: 60 }, 700), 60);
    assert.equal(health.take({ amount: 149 }, 701), 149);
    assert.equal(health.take({ amount: 60 }, 702), 60);
});
check('scavenger impact plus 24 DOT ticks share 450 cap despite invulnerability', () => {
    const health = new FullPortDamage();
    const cast = { castId: 'surface', cap: 450 };
    health.take({ ...cast, amount: 150 }, 0);
    for (let i = 1; i <= 24; i++) {
        assert.equal(health.take({ ...cast, amount: 12.5, dot: true }, i * 250), 12.5);
    }
    assert.equal(health.take({ ...cast, amount: 12.5, dot: true }, 6250), 0);
    assert.equal(health.hp, 1550);
    assert.equal(health.invulnerableUntil, 600);
});
check('environment uncapped, DOT never grants invulnerability, dead stays dead', () => {
    const health = new FullPortDamage();
    assert.equal(health.take({ amount: 700, dot: true }, 0), 700);
    assert.equal(health.take({ amount: 150 }, 1), 150);
    assert.equal(health.take({ amount: 2000, dot: true }, 2), 1150);
    health.update(100000);
    assert.equal(health.hp, 0);
    assert.equal(health.take({ amount: 10 }, 1000), 0);
});
check('regen preserves fractional frames and clamps full health', () => {
    const health = new FullPortDamage();
    health.take({ amount: 2 }, 0);
    for (let i = 0; i < 60; i++) health.update(1000 / 60);
    assert.ok(Math.abs(health.hp - 1999) < 1e-8);
    health.update(10000);
    assert.equal(health.hp, 2000);
});
check('caller immunity skips hit accounting; completed casts require explicit cleanup', () => {
    const health = new FullPortDamage();
    const apply = (immune) => immune ? 0 : health.take({ amount: 150, castId: 'cast' }, 0);
    assert.equal(apply(true), 0);
    assert.equal(health.hp, 2000);
    assert.equal(health.casts.size, 0);
    assert.equal(apply(false), 150);
    health.clearCast('cast');
    assert.equal(health.casts.size, 0);
});
check('bounded accounting does not silently forget active casts', () => {
    const health = new FullPortDamage();
    for (let i = 0; i < 1024; i++) health.take({ amount: 0.1, castId: i }, 0);
    assert.throws(() => health.take({ amount: 1, castId: 'overflow' }, 0), /clear finished casts/);
    health.clearCast(1);
    assert.equal(health.take({ amount: 1, castId: 'new' }, 0), 1);
    assert.equal(health.casts.get(0).total, 0.1);
});
check('invalid input cannot corrupt health or cast budget', () => {
    const health = new FullPortDamage();
    assert.throws(() => health.take({ amount: NaN }, 0), TypeError);
    assert.throws(() => health.take({ amount: 1, cap: -1 }, 0), TypeError);
    assert.throws(() => health.update(-1), TypeError);
    assert.equal(health.hp, 2000);
});
console.log(`PASS FullPortDamage: ${checks} scenarios`);
