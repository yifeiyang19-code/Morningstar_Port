import assert from 'node:assert/strict';
import TowerChargeState, { TOWER_TUNING } from '../src/Systems/full-port/TowerChargeState.js';

let checks = 0;
function check(name, run) {
    try { run(); checks++; console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name}`); throw error; }
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const ids = count => Array.from({ length: count }, (_, i) => `P${i + 1}`);
function fixture(count = 6, tuning = {}) {
    const events = [];
    const tower = new TowerChargeState(ids(count), {
        tuning, emit: (name, payload, worldMs) => events.push({ name, payload, worldMs }),
    });
    return { tower, events };
}
const states = tower => [...tower.platforms.values()].map(p => ({ ...p }));

check('two platforms begin at 12 world seconds and finish after four more', () => {
    const { tower, events } = fixture(5);
    tower.advance(11999);
    assert.ok(states(tower).every(p => p.state === 'uncharged'));
    assert.equal(events.length, 0);
    tower.advance(1);
    assert.deepEqual(states(tower).filter(p => p.state === 'charging').map(p => p.id), ['P1', 'P2']);
    assert.ok(events.every(e => e.worldMs === 12000));
    tower.advance(2000);
    close(tower.platforms.get('P1').charge, 0.5);
    const before = JSON.stringify({ clock: tower.clock, states: states(tower), events });
    tower.advance(0);
    assert.equal(JSON.stringify({ clock: tower.clock, states: states(tower), events }), before);
    tower.advance(2000);
    assert.equal(tower.platforms.get('P1').state, 'charged');
    assert.equal(tower.platforms.get('P1').boostAvailable, true);
    assert.equal(tower.platforms.get('P1').charge, 1);
    assert.equal(events.at(-1).worldMs, 16000);
    assert.equal(tower.nextChargeAt, 24000);
});

check('only a full platform contributes once; boost survives repeated contacts', () => {
    const { tower, events } = fixture();
    assert.equal(tower.touch('missing'), false);
    assert.equal(tower.touch('P1'), false);
    tower.advance(14000);
    assert.equal(tower.touch('P1'), false);
    tower.advance(2000);
    assert.equal(tower.touch('P1'), true);
    assert.equal(tower.progress, 1);
    close(tower.speed, 60 + 160 / 6);
    const eventCount = events.length;
    for (let i = 0; i < 100; i++) assert.equal(tower.touch('P1'), false);
    assert.equal(events.length, eventCount);
    assert.equal(tower.progress, 1);
    assert.equal(tower.platforms.get('P1').boostAvailable, true);
    assert.equal(tower.platforms.get('P1').state, 'charged');
});

check('the current five-platform slice cannot fabricate a sixth cell', () => {
    const { tower, events } = fixture(5);
    tower.advance(40000);
    assert.ok(states(tower).every(p => p.state === 'charged'));
    for (const id of ids(5)) assert.equal(tower.touch(id), true);
    assert.equal(tower.progress, 5);
    tower.advance(600000);
    for (const id of ids(5)) assert.equal(tower.touch(id), false);
    assert.equal(tower.progress, 5);
    assert.equal(tower.readyAt, null);
    assert.equal(events.filter(e => e.name === 'tower-emp-windup').length, 0);
    assert.equal(events.filter(e => e.name === 'tower-emp-fired').length, 0);
    assert.equal(events.filter(e => e.name === 'tower-platform-state' && e.payload.to === 'charging').length, 5);
});

check('six-cell fixture fires at 500 ms, resets, freezes and starts a new cycle', () => {
    const { tower, events } = fixture(6);
    tower.advance(40000);
    for (const id of ids(6)) assert.equal(tower.touch(id), true);
    assert.equal(tower.progress, 6);
    assert.equal(tower.speed, 220);
    assert.equal(tower.readyAt, 40500);
    tower.advance(499);
    assert.equal(events.filter(e => e.name === 'tower-emp-fired').length, 0);
    tower.advance(1);
    const windup = events.find(e => e.name === 'tower-emp-windup');
    const fired = events.find(e => e.name === 'tower-emp-fired');
    assert.equal(windup.worldMs, 40000);
    assert.equal(fired.worldMs, 40500);
    assert.equal(windup.payload.castId, fired.payload.castId);
    assert.equal(tower.cycleId, 2);
    assert.equal(tower.progress, 0);
    assert.equal(tower.speed, 60);
    assert.equal(tower.cooldownUntil, 100500);
    assert.ok(states(tower).every(p => p.state === 'uncharged' && p.charge === 0 && !p.boostAvailable && !p.contributed));
    tower.advance(60000);
    assert.ok(states(tower).every(p => p.state === 'uncharged'));
    assert.equal(tower.nextChargeAt, 108000);
    tower.advance(7499);
    assert.ok(states(tower).every(p => p.state === 'uncharged'));
    tower.advance(1);
    assert.deepEqual(states(tower).filter(p => p.state === 'charging').map(p => p.id), ['P1', 'P2']);
    tower.advance(4000);
    assert.equal(tower.touch('P1'), true);
    assert.equal(tower.progress, 1);
    assert.equal(events.at(-1).payload.cycleId, 2);
});

check('partial charging survives EMP and resumes after exactly 60 frozen seconds', () => {
    const { tower } = fixture(8);
    tower.advance(50000);
    assert.equal(tower.platforms.get('P7').state, 'charging');
    close(tower.platforms.get('P7').charge, 0.5);
    for (const id of ids(6)) tower.touch(id);
    tower.advance(500);
    close(tower.platforms.get('P7').charge, 0.625);
    assert.equal(tower.platforms.get('P7').state, 'charging');
    assert.equal(tower.platforms.get('P7').boostAvailable, false);
    assert.equal(tower.cooldownUntil, 110500);
    tower.advance(60000);
    close(tower.platforms.get('P7').charge, 0.625);
    tower.advance(1499);
    assert.equal(tower.platforms.get('P7').state, 'charging');
    close(tower.platforms.get('P7').charge, 0.99975);
    tower.advance(1);
    assert.equal(tower.clock, 112000);
    assert.equal(tower.platforms.get('P7').state, 'charged');
    assert.equal(tower.platforms.get('P7').charge, 1);
    assert.equal(tower.touch('P7'), true);
    assert.equal(tower.progress, 1);
});

check('already-full seventh platform keeps boost but cannot overfill capacity', () => {
    const { tower, events } = fixture(7);
    tower.advance(52000);
    for (const id of ids(6)) tower.touch(id);
    const count = events.length;
    assert.equal(tower.touch('P7'), false);
    assert.equal(tower.platforms.get('P7').contributed, false);
    assert.equal(tower.platforms.get('P7').boostAvailable, true);
    assert.equal(tower.progress, 6);
    assert.equal(events.length, count);
    tower.advance(500);
    assert.ok(states(tower).every(p => p.state === 'uncharged' && !p.boostAvailable));
});

check('large world delta preserves exact event time, order and cooldown overshoot', () => {
    // Rule fixture: touch every platform as it fills. This is not a live traversal.
    function run(chunks) {
        const events = [];
        let tower;
        tower = new TowerChargeState(ids(6), { emit(name, payload, worldMs) {
            events.push({ name, payload, worldMs });
            if (name === 'tower-platform-state' && payload.to === 'charged' && !payload.contributed)
                tower.touch(payload.platformId);
        } });
        for (const delta of chunks) tower.advance(delta);
        return { tower, events };
    }
    const big = run([160000]);
    const small = run(Array.from({ length: 1600 }, () => 100));
    assert.deepEqual(big.events, small.events);
    assert.deepEqual(states(big.tower), states(small.tower));
    assert.equal(big.tower.cycleId, 3);
    assert.equal(big.tower.cooldownUntil, 196500);
    assert.deepEqual(big.events.filter(e => e.name === 'tower-emp-fired').map(e => e.worldMs), [40500, 136500]);
    assert.ok(big.events.every((event, index) => !index || event.worldMs >= big.events[index - 1].worldMs));
    for (const fired of big.events.filter(e => e.name === 'tower-emp-fired')) {
        const index = big.events.indexOf(fired);
        assert.equal(big.events[index + 1].name, 'tower-platform-state');
        assert.equal(big.events[index + 1].payload.to, 'uncharged');
    }
});

check('event payloads match the agreed protocol without injecting clock domains', () => {
    const { tower, events } = fixture();
    tower.advance(40000);
    for (const id of ids(6)) tower.touch(id);
    tower.advance(500);
    const expected = {
        'tower-platform-state': ['cycleId', 'platformId', 'from', 'to', 'charge', 'contributed', 'boostAvailable'],
        'tower-emp-progress': ['cycleId', 'previous', 'progress', 'capacity', 'speed'],
        'tower-emp-windup': ['castId', 'x', 'y', 'warningMs', 'waveCount'],
        'tower-emp-fired': ['castId', 'x', 'y', 'waveCount', 'waveSpeed', 'waveIntervalMs'],
    };
    for (const event of events) {
        assert.deepEqual(Object.keys(event.payload).sort(), expected[event.name].slice().sort());
        assert.equal(Number.isFinite(event.worldMs), true);
    }
    const windupIndex = events.findIndex(e => e.name === 'tower-emp-windup');
    const firedIndex = events.findIndex(e => e.name === 'tower-emp-fired');
    assert.equal(events[windupIndex - 1].name, 'tower-emp-progress');
    assert.equal(events[windupIndex - 1].payload.progress, 6);
    assert.ok(firedIndex > windupIndex);
    assert.equal(events.at(-1).name, 'tower-emp-progress');
    assert.equal(events.at(-1).payload.previous, 6);
    assert.equal(events.at(-1).payload.progress, 0);
});

check('1.5 times jump height uses sqrt(1.5) velocity and all EMP tuning is centralized', () => {
    const baseSpeed = 680, gravity = 900;
    const originalHeight = baseSpeed ** 2 / (2 * gravity);
    const boostedSpeed = baseSpeed * TOWER_TUNING.jumpVelocityMultiplier;
    close(boostedSpeed ** 2 / (2 * gravity) / originalHeight, 1.5);
    close(boostedSpeed, 832.8265125462806);
    const { tower } = fixture(6, { jumpHeightMultiplier: 2, origin: { x: 10 } });
    close(tower.tuning.jumpVelocityMultiplier, Math.sqrt(2));
    assert.deepEqual(tower.tuning.origin, { x: 10, y: 128 });
    assert.equal(TOWER_TUNING.bossStunMs, 4000);
    assert.equal(TOWER_TUNING.bossBerserkStunMs, 2000);
    assert.equal(TOWER_TUNING.consolePowerOffMs, 10000);
    assert.equal(TOWER_TUNING.minimapInterferenceMs, 8000);
    assert.equal(TOWER_TUNING.screenInterferenceMs, 1500);
    assert.equal(TOWER_TUNING.waveCount, 3);
    assert.equal(TOWER_TUNING.waveSpeed, 2800);
    assert.equal(TOWER_TUNING.waveIntervalMs, 300);
    assert.equal(TOWER_TUNING.dropThroughMs, 900);
    assert.equal(TOWER_TUNING.footTolerance, 8);
});

check('invalid time and invalid scheduling are rejected; zero-platform fixture is safe', () => {
    const { tower } = fixture();
    for (const delta of [-1, NaN, Infinity]) assert.throws(() => tower.advance(delta), TypeError);
    assert.throws(() => new TowerChargeState(['P1', 'P1']), TypeError);
    for (const tuning of [{ chargeIntervalMs: 0 }, { chargeDurationMs: -1 }, { capacity: 0.5 },
        { chargeBatchSize: 1.5 }, { windupMs: 0 }, { chargeCooldownMs: 0 }, { speedMax: 1 }])
        assert.throws(() => fixture(6, tuning), TypeError);
    const empty = fixture(0);
    empty.tower.advance(120000);
    assert.equal(empty.tower.clock, 120000);
    assert.equal(empty.events.length, 0);
});

console.log(`PASS tower charging: ${checks} rule groups (six/eight-platform fixtures are not live acceptance)`);
