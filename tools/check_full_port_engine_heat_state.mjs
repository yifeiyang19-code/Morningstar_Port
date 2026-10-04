import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import FullPortEngineHeatState, {ENGINE_HEAT_TUNING as T, ENGINE_HEAT_RECOMMENDED_CURVES as C} from '../src/Systems/full-port/FullPortEngineHeatState.js';
const source = JSON.parse(readFileSync(new URL('./fixtures/engine-five-zone-approved.json', import.meta.url)));
let passed = 0;
const check = (name, run) => { try {run(); passed++; console.log('PASS ' + name);} catch (error) {console.error('FAIL ' + name); throw error;} };
const close = (actual, expected, eps = 1e-6) => assert(Math.abs(actual - expected) <= eps, `${actual} != ${expected}`);
const make = options => new FullPortEngineHeatState({...source, ...options});
const start = options => {const m = make(options); assert(m.press('start')); assert(m.press('safety')); m.drainEvents(); return m;};
const hot = () => {const m = start(); m.update(22000); return m;};
const P = {x:19000, y:7500}, S1 = {x:14000, y:7500}, S2 = {x:16000, y:5500}, S3 = {x:13000, y:5000}, S4 = {x:16000, y:3900};
const track = (id, point, end = point) => ({id, from: point, to: end});
const ledger = (m, id = 'boss') => m.snapshot().ledgers.find(row => row.id === id);
const step = (m, ms, point, id = 'boss') => m.update(ms, {tracks: [track(id, point)]});
const bonuses = events => events.filter(row => row.kind === 'engine-boss-dissipation');

check('v3 explicit complete zone data is required; legacy cannot acquire new heat', () => {
    for (const options of [{version:2}, {zones:source.zones.slice(0,4)}, {zones:[]}, {zones:[...source.zones.slice(0,4), source.zones[0]]}]) {
        const m = make(options); assert(!m.enabled); assert(!m.press('start')); m.update(100000); assert.equal(m.temperature, 0); assert.equal(m.phase, 'idle');
        assert.equal(m.sample(P).damageRate, 0);
    }
});
check('invalid region rectangles disable the model instead of inferring CABIN', () => {
    const zones = structuredClone(source.zones); zones[0].boxes[0][2] = 0;
    const m = make({zones}); assert(!m.enabled); assert(!m.sample(P).inside);
    const extraS2 = structuredClone(source.zones); extraS2[2].boxes.push([0,0,100,100]); assert(!make({zones:extraS2}).enabled);
});
check('source geometry is cloned and never changes layout or creates entities', () => {
    const zones = structuredClone(source.zones), original = JSON.stringify(zones), m = make({zones});
    m.press('start'); m.press('safety'); m.update(66000); assert.equal(JSON.stringify(zones), original);
    zones[0].boxes[0][0] = 0; assert.equal(m.snapshot().zones[0].boxes[0][0], 17780);
});
check('I2 before I1 is rejected and does not latch safety', () => {
    const m = make(); assert(!m.press('safety')); assert(!m.safetyPressed); assert.equal(m.drainEvents()[0].reason, 'start-required');
    assert(m.press('start')); assert(!m.press('start')); assert(!m.safetyPressed);
});
check('the clock starts at accepted I2 and excludes waiting between buttons', () => {
    const m = make(); m.press('start'); m.update(123456); assert.equal(m.phase, 'idle'); assert.equal(m.elapsedMs, 0);
    assert(m.startPressed); assert(m.press('safety')); assert.equal(m.phase, 'warning'); assert.equal(m.elapsedMs, 0); assert.equal(m.snapshot().remainingMs, 66000);
});
check('warning is exactly two world seconds and has zero movement or damage', () => {
    const m = start(); m.update(1999); assert.equal(m.phase, 'warning'); assert.equal(m.sample(P).speed, 1); assert.equal(m.sample(P).damageRate, 0);
    m.update(1); assert.equal(m.phase, 'heating'); assert.equal(m.temperature, 0); assert(!m.press('start')); assert(!m.press('safety'));
});
check('primary takes twenty seconds to peak and holds exactly four', () => {
    const m = start(); m.update(21999); assert.equal(m.phase, 'heating'); assert(m.temperature < 1); m.update(1); assert.equal(m.phase, 'hot'); close(m.temperature, 1);
    m.update(3999); assert.equal(m.phase, 'hot'); close(m.temperature, 1); m.update(1); assert.equal(m.phase, 'cooling'); close(m.temperature, 1);
});
check('65 percent is an inclusive threshold, not a timer reset on every warm sample', () => {
    const m = start(); m.update(14999); assert(m.temperature < .65); assert.equal(m.sample(P).damageRate, 0);
    m.update(1); close(m.temperature, .65); assert.equal(m.sample(P).damageRate, 50); assert.equal(m.sample(P).drainIntervalMs, 1500);
});
check('66 seconds plus all-zero is the earliest restart, with clean button flags', () => {
    const m = start(); m.update(65999); assert.equal(m.phase, 'cooling'); assert(!m.press('start')); assert(m.temperature > 0);
    const events = m.update(1); assert.equal(m.phase, 'idle'); assert.equal(m.cycles, 1); assert(!m.startPressed); assert(!m.safetyPressed);
    assert(m.snapshot().zones.every(row => row.temperature === 0)); assert.equal(events.filter(row => row.kind === 'engine-heat-end').length, 1);
    assert(m.press('start')); assert(m.press('safety')); assert.equal(m.phase, 'warning');
});
check('longer cooling extends the cycle rather than declaring success at 66s', () => {
    const m = start({coolingMs:50000}); m.update(66000); assert.equal(m.phase, 'cooling'); assert(!m.press('start')); assert(m.temperature > 0);
    m.update(10000); assert.equal(m.phase, 'idle'); assert.equal(m.cycles, 1);
    assert.throws(() => make({coolingMs:39999}), /at least/);
});
check('approved static keyframes match the proposed global interpolation', () => {
    const m = start(); for (const row of C.rise) for (let i = 0; i < 5; i++) close(m.zoneTemperature(source.zones[i].id, 2000 + row[0] * 20000), row[1][i]);
});
check('propagation begins P then S1 then S2 then S3 then S4 without ghost heat', () => {
    const m = start(); for (const [time, id] of [[2000,'P'],[3000,'S1'],[6000,'S2'],[11000,'S3'],[16000,'S4']]) {
        close(m.zoneTemperature(id, time), 0); assert(m.zoneTemperature(id, time + 1) > 0);
    }
});
check('S2 has a real bottom-up local thermal front inside its supplied box', () => {
    const m = start(); m.update(11000); const low = m.sample({x:16000,y:6260}), high = m.sample({x:16000,y:4160});
    assert(low.temperature > 0); assert.equal(high.temperature, 0); assert(!high.active);
    const front = m.snapshot().zones.find(row => row.id === 'S2').frontY; assert(front > 4144 && front < 6272);
    m.update(11000); close(m.sample({x:16000,y:4160}).temperature, 1); close(m.sample({x:16000,y:6260}).temperature, 1);
});
check('each slowdown uses its approved cap and local heat, without multiplying zones', () => {
    const m = hot(); for (const [point, id] of [[P,'P'],[S1,'S1'],[S2,'S2'],[S3,'S3'],[S4,'S4']]) {
        const sample = m.sample(point); assert.equal(sample.zoneId, id); close(sample.slowdown, T.zones[id].slowdown * sample.temperature); close(sample.speed, 1 - sample.slowdown);
    }
    close(m.sample(P).speed, .1); close(m.sample(S1).speed, .4); close(m.sample(S2).speed, .6);
});
check('only primary heat harms players; all four secondary zones have zero damage', () => {
    const m = hot(); assert.equal(m.sample(P).damageRate, 50); for (const point of [S1,S2,S3,S4]) assert.equal(m.sample(point).damageRate, 0);
});
check('airflow is output acceleration 120 only for airborne characters in active S2', () => {
    const m = hot(); assert.equal(m.sample(S2,{airborne:true}).upwardAcceleration, 120); assert.equal(m.sample(S2).upwardAcceleration, 0);
    assert.equal(m.sample(P,{airborne:true}).upwardAcceleration, 0); assert.equal(m.sample(S2,{airborne:true,character:false}).upwardAcceleration, 0);
    assert.equal(m.sample(S2,{character:false}).speed, 1);
});
check('reverse cooling makes deck/bow cold before cargo and rear/bottom', () => {
    assert(Object.values(C.cool).every(rows => rows.at(-1)[0] === 1 && rows.at(-1)[1] === 0));
    const m = start(); for (const [id, time] of [['S4',36000],['S3',40000],['S2',52000],['S1',66000],['P',66000]]) {
        assert(m.zoneTemperature(id, time - 1) > 0); assert.equal(m.zoneTemperature(id, time), 0);
    }
});
check('sample and snapshot reads are pure and return detached nested data', () => {
    const m = hot(); step(m,1000,P); const before = m.snapshot();
    for (let i=0;i<100;i++) {m.sample(P); m.sample(S2,{airborne:true}); m.snapshot();}
    assert.deepEqual(m.snapshot(), before); const altered = m.snapshot(); altered.zones[0].boxes[0][0] = 1; altered.ledgers[0].remainderMs = 1;
    assert.deepEqual(m.snapshot(), before);
});
check('ordinary P exposure adds rate fractions at 1.5s and never exposes energy mutations', () => {
    const m = hot(), events = step(m,3000,P); assert.equal(bonuses(events).length, 2); close(ledger(m).totalBonus,.04); close(ledger(m).remainderMs,0);
    for (const event of bonuses(events)) {assert.equal(event.addedRate,.02); assert.equal(event.intervalMs,1500); assert.equal(event.objectId,'boss'); assert(!('energyRemoved' in event));}
    assert(!('primary' in m)); assert(!('remaining' in m)); assert(!('gravity' in m));
});
check('large frame integrates only hot time, including an exact 65% crossing', () => {
    const m = start(), events = step(m,22000,P); assert.equal(bonuses(events).length,4); close(ledger(m).remainderMs,1000);
    assert.deepEqual(bonuses(events).map(row=>row.worldMs),[16500,18000,19500,21000]);
});
check('S3 4500ms enters P and immediately settles three new intervals at delta zero', () => {
    const m = hot(); assert.equal(bonuses(step(m,4500,S3)).length,0); close(ledger(m).remainderMs,4500);
    const events = step(m,0,P); assert.equal(bonuses(events).length,3); close(ledger(m).totalBonus,.06); close(ledger(m).remainderMs,0);
    assert(bonuses(events).every(row=>row.worldMs===26500 && row.zoneId==='P'));
});
check('P to S3 preserves milliseconds and consumes the new 5000ms interval only', () => {
    const m = hot(); step(m,1000,P); const events = step(m,4000,S3); assert.equal(bonuses(events).length,1);
    close(ledger(m).totalBonus,.005); close(ledger(m).remainderMs,0); assert.equal(bonuses(events)[0].intervalMs,5000);
});
check('warm S1 and S4 pause the remainder even below the dangerous threshold', () => {
    const m = hot(); step(m,1000,P); step(m,1000,S4); close(ledger(m).remainderMs,1000);
    step(m,9000,S1); close(ledger(m).remainderMs,1000); close(ledger(m).totalBonus,0);
    assert.equal(bonuses(step(m,500,P)).length,1); close(ledger(m).remainderMs,0);
});
check('current counting region cooling below 65% clears the leftover time', () => {
    const m = hot(); step(m,1000,P); m.update(17000); assert.equal(m.worldMs,40000); step(m,1,P);
    assert(m.sample(P).temperature < .65); close(ledger(m).remainderMs,0);
});
check('a cold counting region clears carry instead of acting as a pause region', () => {
    const m = hot(); step(m,1000,P); m.update(25000); step(m,0,S2); assert(m.sample(S2).temperature < .65); close(ledger(m).remainderMs,0);
});
check('a trajectory with warm endpoints but a real gap clears carry in the middle', () => {
    const m = hot(), from={x:18300,y:7500}, to={x:17000,y:7500}; step(m,1000,from); close(ledger(m).remainderMs,1000);
    assert(m.sample(from).active); assert(m.sample(to).active); m.update(1000,{tracks:[track('boss',from,to)]});
    assert.equal(ledger(m).zoneId,'S1'); close(ledger(m).remainderMs,0); close(ledger(m).totalBonus,0);
});
check('disabled/outside body resets exposure without fabricating hits', () => {
    const m = hot(); step(m,1000,P); step(m,0,{...P,enable:false}); close(ledger(m).remainderMs,0);
    step(m,1000,P); step(m,0,{x:22000,y:7500}); close(ledger(m).remainderMs,0);
});
check('objects in the same region have independent time and order-independent results', () => {
    const a=hot(), b=hot(); const rows=[track('alpha',P),track('beta',P)];
    a.update(1000,{tracks:rows}); b.update(1000,{tracks:[...rows].reverse()}); a.sample(P); b.snapshot();
    const events=a.update(500,{tracks:[...rows].reverse()}); b.update(500,{tracks:rows}); assert.deepEqual(a.snapshot(),b.snapshot());
    assert.equal(bonuses(events).length,2); for(const id of ['alpha','beta']) {close(ledger(a,id).totalBonus,.02); close(ledger(a,id).remainderMs,0);}
});
check('paused world freezes clock, ring, every ledger and sampled trajectory effects', () => {
    const m=hot(); step(m,1000,P); const before=m.snapshot(); m.update(100000,{paused:true,tracks:[track('boss',P,{x:22000,y:0})]}); assert.deepEqual(m.snapshot(),before);
    m.update(0,{paused:true,tracks:[track('boss',{x:22000,y:0})]}); assert.deepEqual(m.snapshot(),before);
    const events=step(m,500,P); assert.equal(bonuses(events).length,1);
});
check('a missing trajectory is not fabricated and cycle end still clears all ledgers', () => {
    const m=hot(); step(m,1000,P); m.update(1000); close(ledger(m).remainderMs,1000); m.update(42000); close(ledger(m).remainderMs,0);
    assert.equal(m.phase,'idle'); assert.equal(ledger(m).zoneId,null); close(ledger(m).totalBonus,0);
});
check('large-frame complete-cycle events and integral agree with split frames', () => {
    const large=start(), small=start(), bigEvents=step(large,100000,P), smallEvents=[];
    for(let i=0;i<2000;i++) smallEvents.push(...step(small,50,P));
    assert.equal(large.phase,'idle'); assert.equal(large.cycles,1); assert.equal(small.cycles,1);
    close(large.ringAngle,small.ringAngle); close(ledger(large).totalBonus,ledger(small).totalBonus); close(ledger(large).remainderMs,ledger(small).remainderMs);
    assert.equal(bonuses(bigEvents).length,bonuses(smallEvents).length);
    assert.deepEqual(bigEvents.filter(row=>row.kind==='engine-heat-phase').map(row=>[row.phase,row.worldMs]),[['heating',2000],['hot',22000],['cooling',26000],['idle',66000]]);
});
check('one moving trajectory agrees with independently split real positions', () => {
    const large=hot(), small=hot(), from={x:16000,y:6000}, to={x:13000,y:6000}; const events=large.update(6000,{tracks:[track('boss',from,to)]}), split=[];
    for(let i=0;i<120;i++) {const a={x:from.x+(to.x-from.x)*i/120,y:6000},b={x:from.x+(to.x-from.x)*(i+1)/120,y:6000}; split.push(...small.update(50,{tracks:[track('boss',a,b)]}));}
    close(ledger(large).totalBonus,ledger(small).totalBonus); close(ledger(large).remainderMs,ledger(small).remainderMs); assert.equal(bonuses(events).length,bonuses(split).length);
});
check('edge contact does not heat a body, but positive overlap does', () => {
    const m=hot(); assert(!m.sample({x:17746,y:7500,width:34,height:70}).inside);
    assert(m.sample({x:17747,y:7500,width:34,height:70}).inside); assert(!m.sample({x:19000,y:7808,width:34,height:70}).inside);
});
check('overlapping zones select one strongest effect and never parallel timers', () => {
    const m=hot(), body={x:17190,y:5000,width:100,height:70}; const sample=m.sample(body); assert.equal(sample.zoneId,'S1'); close(sample.speed,.4);
    step(m,1000,P); const events=step(m,1000,body); assert.equal(bonuses(events).length,0); close(ledger(m).remainderMs,1000);
});
check('input errors are rejected before clock or ledgers are mutated', () => {
    const m=hot(), before=m.snapshot();
    for(const ms of [-1,NaN,Infinity]) assert.throws(()=>m.update(ms),/delta/);
    assert.throws(()=>m.update(10,{tracks:[track('a',P),track('a',P)]}),/unique/);
    assert.throws(()=>m.update(10,{tracks:[track('a',{x:NaN,y:0})]}),/finite/); assert.deepEqual(m.snapshot(),before);
});
check('ledger capacity is bounded and explicit object removal frees a slot', () => {
    const m=hot(), rows=Array.from({length:T.maxLedgers},(_,i)=>track('object-'+i,P)); m.update(1,{tracks:rows});
    const before=m.snapshot(); assert.throws(()=>m.update(1,{tracks:[track('overflow',P)]}),/capacity/); assert.deepEqual(m.snapshot(),before);
    assert(m.forget('object-0')); m.update(1,{tracks:[track('overflow',P)]}); assert.equal(m.snapshot().ledgers.length,T.maxLedgers);
});
console.log(`PASS engine heat state ${passed} checks (pure state; no browser acceptance)`);
