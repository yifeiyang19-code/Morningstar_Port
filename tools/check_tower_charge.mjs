import assert from 'node:assert/strict';
import TowerChargeState, { TOWER_TUNING } from '../src/Systems/full-port/TowerChargeState.js';

let checks = 0;
function check(name, run) {
    try { run(); checks++; console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name}`); throw error; }
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const ids = count => Array.from({ length: count }, (_, i) => `P${i + 1}`);
const states = tower => [...tower.platforms.values()].map(p => ({ ...p }));
function fixture(count = 6, tuning = {}, pickup = false) {
    const events = [];
    let tower;
    tower = new TowerChargeState(ids(count), { tuning, emit(name, payload, worldMs) {
        events.push({ name, payload, worldMs });
        // Rule fixture only: consuming full charges is not a live traversal.
        if (pickup && name === 'tower-platform-state' && payload.to === 'charged')
            tower.touch(payload.platformId);
    } });
    return { tower, events };
}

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
    const full = tower.platforms.get('P1');
    assert.equal(full.state, 'charged');
    assert.equal(full.boostAvailable, true);
    assert.equal(full.charge, 1);
    assert.equal(full.chargeSerial, 1);
    assert.equal(events.at(-1).worldMs, 16000);
    assert.equal(tower.nextChargeAt, 24000);
});

check('pickup immediately spends a full charge and contributes just once', () => {
    const { tower, events } = fixture();
    assert.equal(tower.touch('missing'), false);
    assert.equal(tower.touch('P1'), false);
    tower.advance(14000);
    assert.equal(tower.touch('P1'), false);
    tower.advance(2000);
    assert.equal(tower.touch('P1'), true);
    assert.equal(tower.progress, 1);
    close(tower.speed, 60 + 160 / 6);
    assert.equal(tower.platforms.get('P1').state, 'decaying');
    assert.equal(tower.platforms.get('P1').boostAvailable, false);
    assert.equal(tower.platforms.get('P1').contributed, true);
    const eventCount = events.length;
    for (let i = 0; i < 100; i++) assert.equal(tower.touch('P1'), false);
    assert.equal(events.length, eventCount);
    tower.advance(400);
    close(tower.platforms.get('P1').charge, 0.5);
    assert.equal(tower.touch('P1'), false);
    tower.advance(399);
    assert.equal(tower.platforms.get('P1').state, 'decaying');
    tower.advance(1);
    assert.equal(tower.platforms.get('P1').state, 'uncharged');
    assert.equal(tower.platforms.get('P1').contributed, false);
    assert.equal(tower.platforms.get('P1').charge, 0);
    assert.equal(tower.progress, 1);
});

check('unused full charge holds three seconds then empties in 800 ms without an EMP cell', () => {
    const { tower, events } = fixture(5);
    tower.advance(18999);
    assert.equal(tower.platforms.get('P1').state, 'charged');
    assert.equal(tower.platforms.get('P1').charge, 1);
    tower.advance(1);
    assert.equal(tower.platforms.get('P1').state, 'decaying');
    assert.equal(tower.platforms.get('P1').boostAvailable, false);
    assert.equal(tower.touch('P1'), false);
    tower.advance(400);
    close(tower.platforms.get('P1').charge, 0.5);
    tower.advance(400);
    assert.equal(tower.platforms.get('P1').state, 'uncharged');
    assert.equal(tower.platforms.get('P1').charge, 0);
    assert.equal(tower.progress, 0);
    assert.equal(events.filter(e => e.name === 'tower-emp-progress').length, 0);
    assert.equal(events.filter(e => e.name === 'tower-emp-windup').length, 0);
    assert.deepEqual(events.filter(e => e.name === 'tower-platform-state' && e.payload.platformId === 'P1')
        .map(e => [e.payload.from, e.payload.to, e.worldMs]), [
        ['uncharged', 'charging', 12000], ['charging', 'charged', 16000],
        ['charged', 'decaying', 19000], ['decaying', 'uncharged', 19800],
    ]);
});

check('a later real recharge of the same platform contributes once again', () => {
    const { tower, events } = fixture(5);
    tower.advance(16000);
    tower.touch('P1');
    tower.advance(24000);
    assert.equal(tower.clock, 40000);
    const p1 = tower.platforms.get('P1');
    assert.equal(p1.state, 'charged');
    assert.equal(p1.chargeSerial, 2);
    assert.equal(p1.contributed, false);
    assert.equal(tower.touch('P1'), true);
    assert.equal(tower.touch('P1'), false);
    assert.equal(tower.progress, 2);
    assert.equal(events.filter(e => e.name === 'tower-emp-progress').length, 2);
});

check('five platforms reach six cells through real recharge, never repeated frame contact', () => {
    const { tower, events } = fixture(5, {}, true);
    tower.advance(40000);
    assert.equal(tower.progress, 6);
    assert.equal(tower.speed, 220);
    assert.equal(tower.readyAt, 40500);
    assert.deepEqual(events.filter(e => e.name === 'tower-platform-state' && e.payload.contributed)
        .map(e => [e.payload.platformId, e.worldMs]), [
        ['P1', 16000], ['P2', 16000], ['P3', 28000], ['P4', 28000],
        ['P1', 40000], ['P5', 40000],
    ]);
    for (const id of ids(5)) assert.equal(tower.touch(id), false);
    assert.equal(tower.progress, 6);
    tower.advance(499);
    assert.equal(events.filter(e => e.name === 'tower-emp-fired').length, 0);
    tower.advance(1);
    assert.equal(events.filter(e => e.name === 'tower-emp-fired').length, 1);
    assert.equal(events.find(e => e.name === 'tower-emp-fired').worldMs, 40500);
});

check('six-cell fixture fires at 500 ms, resets discharge and freezes a new cycle', () => {
    const { tower, events } = fixture(6, {}, true);
    tower.advance(40500);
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
    assert.equal(tower.progress, 2);
    assert.equal(events.at(-1).payload.cycleId, 2);
});

check('partial charging survives EMP and resumes after exactly 60 frozen seconds', () => {
    const { tower } = fixture(8, { chargeIntervalMs: 1250, chargeDurationMs: 2000 }, true);
    tower.advance(6250);
    assert.equal(tower.progress, 0);
    assert.equal(tower.platforms.get('P7').state, 'charging');
    close(tower.platforms.get('P7').charge, 0.625);
    assert.equal(tower.platforms.get('P7').boostAvailable, false);
    assert.equal(tower.cooldownUntil, 66250);
    tower.advance(60000);
    close(tower.platforms.get('P7').charge, 0.625);
    tower.advance(749);
    assert.equal(tower.platforms.get('P7').state, 'charging');
    close(tower.platforms.get('P7').charge, 0.9995);
    tower.advance(1);
    assert.equal(tower.clock, 67000);
    assert.equal(tower.platforms.get('P7').state, 'decaying');
    assert.equal(tower.progress, 2);
});

check('a seventh full platform cannot overfill capacity and EMP resets full and decaying states', () => {
    const { tower, events } = fixture(7, {
        chargeIntervalMs: 1000, chargeDurationMs: 1000, chargeBatchSize: 7,
    });
    tower.advance(2000);
    for (const id of ids(6)) assert.equal(tower.touch(id), true);
    const count = events.length;
    assert.equal(tower.touch('P7'), false);
    assert.equal(tower.platforms.get('P7').contributed, false);
    assert.equal(tower.platforms.get('P7').boostAvailable, true);
    assert.equal(tower.progress, 6);
    assert.equal(events.length, count);
    tower.advance(500);
    assert.ok(states(tower).every(p => p.state === 'uncharged' && !p.boostAvailable));
    const resets = events.filter(e => e.name === 'tower-platform-state' && e.payload.to === 'uncharged');
    assert.equal(resets.filter(e => e.payload.from === 'decaying').length, 6);
    assert.equal(resets.filter(e => e.payload.from === 'charged').length, 1);
});

check('large world delta preserves exact event time, order and cooldown overshoot', () => {
    function run(chunks, pickup) {
        const { tower, events } = fixture(6, {}, pickup);
        for (const delta of chunks) tower.advance(delta);
        return { tower, events };
    }
    for (const pickup of [false, true]) {
        const big = run([160000], pickup);
        const small = run(Array.from({ length: 1600 }, () => 100), pickup);
        assert.deepEqual(big.events, small.events);
        assert.deepEqual(states(big.tower), states(small.tower));
        assert.equal(big.tower.clock, small.tower.clock);
        assert.ok(big.events.every((event, index) => !index || event.worldMs >= big.events[index - 1].worldMs));
        if (pickup) {
            assert.equal(big.tower.cycleId, 3);
            assert.equal(big.tower.cooldownUntil, 196500);
            assert.deepEqual(big.events.filter(e => e.name === 'tower-emp-fired').map(e => e.worldMs), [40500, 136500]);
            for (const fired of big.events.filter(e => e.name === 'tower-emp-fired')) {
                const index = big.events.indexOf(fired);
                assert.equal(big.events[index + 1].name, 'tower-platform-state');
                assert.equal(big.events[index + 1].payload.to, 'uncharged');
            }
        } else {
            assert.equal(big.tower.progress, 0);
            assert.equal(big.tower.cycleId, 1);
        }
    }
});

check('expiry and discharge use the world clock and pause without hidden advancement', () => {
    const { tower, events } = fixture(5);
    tower.advance(16000);
    tower.touch('P1');
    tower.advance(200);
    const before = JSON.stringify({ states: states(tower), clock: tower.clock, events });
    for (let i = 0; i < 100; i++) tower.advance(0);
    assert.equal(JSON.stringify({ states: states(tower), clock: tower.clock, events }), before);
    close(tower.platforms.get('P1').charge, 0.75);
    assert.equal(tower.platforms.get('P2').chargedElapsed, 200);
    tower.advance(600);
    assert.equal(tower.platforms.get('P1').state, 'uncharged');
    assert.equal(tower.platforms.get('P2').state, 'charged');
    assert.equal(tower.platforms.get('P2').chargedElapsed, 800);
});

check('event payloads keep the agreed protocol and exact world timestamps', () => {
    const { tower, events } = fixture(5, {}, true);
    tower.advance(40500);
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

check('charged skip height uses sqrt(2.40) velocity and all EMP tuning is centralized', () => {
    const baseSpeed = 680, gravity = 900;
    const originalHeight = baseSpeed ** 2 / (2 * gravity);
    const boostedSpeed = baseSpeed * TOWER_TUNING.jumpVelocityMultiplier;
    close(TOWER_TUNING.jumpHeightMultiplier, 2.40);
    close(boostedSpeed ** 2 / (2 * gravity) / originalHeight, 2.40);
    close(boostedSpeed, 1053.4514701684175);
    const { tower } = fixture(6, { jumpHeightMultiplier: 1.5, origin: { x: 10 } });
    close(tower.tuning.jumpVelocityMultiplier, Math.sqrt(1.5));
    assert.deepEqual(tower.tuning.origin, { x: 10, y: 128 });
    assert.equal(TOWER_TUNING.chargeHoldMs, 3000);
    assert.equal(TOWER_TUNING.chargeDecayMs, 800);
    assert.equal(TOWER_TUNING.initialDirectionClearanceFraction, 0.25);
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

check('invalid time or scheduling is rejected; a zero-platform fixture is safe', () => {
    const { tower } = fixture();
    for (const delta of [-1, NaN, Infinity]) assert.throws(() => tower.advance(delta), TypeError);
    assert.throws(() => new TowerChargeState(['P1', 'P1']), TypeError);
    for (const tuning of [{ chargeIntervalMs: 0 }, { chargeDurationMs: -1 }, { capacity: 0.5 },
        { chargeHoldMs: 0 }, { chargeDecayMs: 0 }, { chargeHoldMs: NaN },
        { chargeBatchSize: 1.5 }, { windupMs: 0 }, { chargeCooldownMs: 0 }, { speedMax: 1 }])
        assert.throws(() => fixture(6, tuning), TypeError);
    const empty = fixture(0);
    empty.tower.advance(120000);
    assert.equal(empty.tower.clock, 120000);
    assert.equal(empty.events.length, 0);
});

console.log(`PASS tower charging: ${checks} rule groups (scheduled pickup fixtures are not live acceptance)`);
