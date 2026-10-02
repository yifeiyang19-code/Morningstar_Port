import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import MagneticPresentation from '../src/Systems/vfx/MagneticPresentation.js';

const EVENT_TYPES = ['gather', 'lock', 'fire', 'hit', 'magnetize', 'home', 'demagnetize', 'reflect', 'reflect-hit', 'end'];
const TRAIL_MODES = new Set(['gather', 'shot', 'home', 'reflect']);
let passed = 0;

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function cargo(crateId, mode, patch = {}) {
  return { castId: 'cast-a', crateId, mode, x: 400, y: 500, vx: 1600, vy: 0,
    targetX: 1800, targetY: 500, lockAt: 0, lockMs: 600, ...patch };
}

function fixture({ withCore = true, withEffects = true } = {}) {
  const events = new EventEmitter(), sprites = [], records = { plays: [], modes: [], removed: [], updates: [], clears: [], destroys: 0 };
  const trails = new Map(), pending = new Set();
  let state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [] }), reads = 0;
  const magnetic = withCore ? { presentationState() { reads++; return state; } } : {};
  const s = { events, overviewOpen: false, exporting: false, inspection: false,
    player: { body: { center: { x: 700, y: 500 }, bottom: 535 } },
    encounter: { clock: 0, result: null, pressure: { magnetic } } };
  const effects = {
    play(type, p, c) {
      records.plays.push({ type, crateId: p.crateId, castId: c.id });
      if (type === 'gather') {
        const sprite = { active: true, destroyCalls: 0, destroy() { this.active = false; this.destroyCalls++; } };
        sprites.push(sprite); c.objects.push(sprite);
      }
    },
    onCrateMode(crate, previousMode, c) {
      const key = c.id + ':' + crate.crateId;
      records.modes.push({ castId: c.id, crateId: crate.crateId, previousMode, mode: crate.mode });
      if (TRAIL_MODES.has(crate.mode)) trails.set(key, crate.mode);
      else trails.delete(key);
    },
    onCrateRemoved(crate, c) {
      records.removed.push({ castId: c.id, crateId: crate.crateId });
      trails.delete(c.id + ':' + crate.crateId);
    },
    update(c, now) {
      records.updates.push({ castId: c.id, now, crates: [...c.crates.values()].map(x => ({
        crateId: x.crateId, mode: x.mode, targetX: x.targetX, targetY: x.targetY
      })) });
    },
    hasActive(c) { return pending.has(c.id); },
    clear(c) {
      records.clears.push(c.id);
      for (const key of trails.keys()) if (key.startsWith(c.id + ':')) trails.delete(key);
    },
    destroy() { records.destroys++; }
  };
  const view = new MagneticPresentation(s, withEffects ? effects : null);
  return {
    s, view, events, effects, records, sprites, trails, pending,
    get reads() { return reads; },
    get state() { return state; },
    snapshot(patch) { state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [], ...patch }); return state; },
    emit(type, p = {}) { events.emit('magnetic-' + type, { castId: 'cast-a', at: s.encounter.clock, ...p }); },
    update(ms = 16) { s.encounter.clock += ms; view.update(); },
    begin(rows = [cargo('box-1', 'gather'), cargo('box-2', 'gather')]) {
      this.snapshot({ castId: 'cast-a', stage: 'gather', crates: rows });
      this.emit('gather', { boss: { x: 0, y: 500, facing: 1 }, gatherMs: 800, crates: rows.map(({crateId,...row}) => ({...row,id:crateId})) });
      view.update(); return view.casts.get('cast-a');
    },
    cleanup() { view.destroy(); }
  };
}

function check(name, run) {
  const f = fixture();
  try { run(f); console.log('PASS: ' + name); passed++; }
  finally { f.cleanup(); }
}

check('ten magnetic events subscribe once; shutdown removes every owned listener', f => {
  for (const type of EVENT_TYPES) assert.equal(f.events.listenerCount('magnetic-' + type), 1, type);
  assert.equal(f.events.listenerCount('postupdate'), 1);
  assert.equal(f.events.listenerCount('shutdown'), 1);
  f.begin();
  f.events.emit('shutdown');
  assert.equal(f.view.casts.size, 0);
  assert(f.sprites.every(o => !o.active));
  for (const type of EVENT_TYPES) assert.equal(f.events.listenerCount('magnetic-' + type), 0, type);
  assert.equal(f.events.listenerCount('postupdate'), 0);
  assert.equal(f.events.listenerCount('shutdown'), 0);
  f.view.destroy();
  assert.equal(f.records.destroys, 1, 'destroy is idempotent');
});

check('all ten event payloads drive only the named crate or cast status', f => {
  f.begin([cargo('box-1', 'gather'), cargo('box-2', 'array')]);
  f.emit('lock', { crateId: 'box-1', x: 400, y: 500, targetX: 1500, targetY: 250, lockMs: 400 });
  let c = f.view.casts.get('cast-a');
  assert.equal(c.crates.get('box-1').mode, 'lock');
  assert.equal(c.crates.get('box-1').targetY, 250);
  f.emit('fire', { crateId: 'box-1', x: 400, y: 500, vx: 1600, vy: -200 });
  assert.equal(c.crates.get('box-1').mode, 'shot');
  assert.equal(c.crates.get('box-1').powered, true);
  f.emit('home', { crateId: 'home-1', x: 900, y: 500, windupMs: 400 });
  assert.equal(c.crates.get('home-1').mode, 'home-windup');
  f.emit('reflect', { crateId: 'box-2', x: 800, y: 500, vx: -1800, vy: 0 });
  assert.equal(c.crates.get('box-2').mode, 'reflect');
  f.emit('hit', { crateId: 'box-1', x: 1500, y: 250, target: 'player', explosive: false });
  assert.equal(c.crates.get('box-1').mode, 'shot');
  assert.equal(c.crates.get('box-1').playerHit, true);
  assert.equal(c.crates.get('box-2').mode, 'reflect');
  f.emit('magnetize', { x: 700, y: 500, durationMs: 3000, crateIds: ['home-1'] });
  assert.equal(c.magnetized.until, f.s.encounter.clock + 3000);
  f.emit('demagnetize', { reason: 'blink' });
  assert.equal(c.magnetized, null);
  assert.equal(c.crates.get('home-1').mode, 'drop');
  f.emit('reflect-hit', { crateId: 'box-2', x: 0, y: 500, explosive: false });
  assert.equal(c.crates.get('box-2').mode, 'drop');
  f.emit('end', { reason: 'complete' });
  assert.equal(c.ended, true);
  assert.deepEqual(new Set(f.records.plays.map(p => p.type)), new Set(EVENT_TYPES));
});

check('player hit retains its flight and reflected Boss hit finishes only its own crate', f => {
  f.begin([cargo('box-1', 'shot'), cargo('box-2', 'reflect'), cargo('box-3', 'shot')]);
  f.emit('hit', { crateId: 'box-1', x: 700, y: 500, target: 'player', explosive: false });
  let c = f.view.casts.get('cast-a');
  assert.equal(c.crates.get('box-1').mode, 'shot');
  assert.equal(c.crates.get('box-2').mode, 'reflect');
  assert.equal(c.crates.get('box-3').mode, 'shot');
  assert.equal(f.trails.get('cast-a:box-1'), 'shot', 'player contact retains its magnetic trail');
  assert.equal(f.records.modes.some(x => x.crateId === 'box-1' && x.previousMode === 'shot' && x.mode === 'drop'), false);
  f.emit('reflect-hit', { crateId: 'box-2', x: 20, y: 500, explosive: false });
  c = f.view.casts.get('cast-a');
  assert.equal(c.crates.get('box-2').mode, 'drop');
  assert.equal(c.crates.get('box-3').mode, 'shot');
  assert.equal(f.trails.get('cast-a:box-3'), 'shot');
  f.emit('hit', { crateId: 'box-1', x: 2800, y: 500, target: 'range-end', explosive: false });
  assert.equal(c.crates.get('box-1').mode, 'drop');
  assert.equal(f.trails.has('cast-a:box-1'), false, 'only actual endpoint removes the retained flight');
});

check('lock endpoints follow frozen core snapshots rather than player prediction', f => {
  f.begin([cargo('box-1', 'lock', { targetX: 1500, targetY: 200 })]);
  f.s.player.body.center = { x: -9999, y: 8888 };
  const core = f.snapshot({ castId: 'cast-a', stage: 'salvo',
    crates: [cargo('box-1', 'lock', { targetX: 1777, targetY: 333 })] });
  const before = JSON.stringify(core);
  f.update();
  const locked = f.view.casts.get('cast-a').crates.get('box-1');
  assert.equal(locked.targetX, 1777);
  assert.equal(locked.targetY, 333);
  assert.equal(JSON.stringify(core), before, 'core state is never mutated');
  assert.notEqual(locked, core.crates[0], 'renderer holds its own crate context');
  f.snapshot({ castId: 'cast-a', stage: 'salvo', crates: [cargo('box-1', 'shot', { targetX: 1777, targetY: 333 })] });
  f.update();
  assert.equal(f.view.casts.get('cast-a').crates.get('box-1').targetX, 1777);
});

for (const reason of ['complete', 'cancel', 'stunned']) {
  check(reason + ' retains released crates and core-owned magnetization after the action', f => {
    const rows = [cargo('box-1', 'shot'), cargo('box-2', 'reflect'),
      cargo('box-3', 'return'), cargo('box-4', 'drop')];
    f.begin(rows);
    f.snapshot({ crates: rows, magnetized: { castId: 'cast-a', until: 5000 } });
    f.emit('end', { reason });
    f.update();
    const c = f.view.casts.get('cast-a');
    assert(c, 'cast must outlive its action while cargo or magnetization survive');
    assert.equal(c.ended, true);
    assert.equal(c.endReason, reason);
    assert.equal(c.crates.get('box-1').mode, 'shot');
    assert.equal(c.crates.get('box-2').mode, 'reflect');
    assert.equal(c.magnetized.until, 5000);
    assert.equal(c.crates.get('box-3').powered, false);
    assert.equal(c.crates.get('box-4').powered, false);
    assert.equal(f.trails.has('cast-a:box-3'), false, 'return has no magnetic flight trail');
    assert.equal(f.trails.has('cast-a:box-4'), false, 'harmless drop has no magnetic flight trail');
  });
}

check('demagnetization removes player status without removing an unrelated salvo', f => {
  f.begin([cargo('box-1', 'shot'), cargo('home-1', 'home')]);
  f.snapshot({ castId: 'cast-a', stage: 'salvo', magnetized: { castId: 'cast-a', until: 5000 },
    crates: [cargo('box-1', 'shot'), cargo('home-1', 'home')] });
  f.emit('magnetize', { x: 700, y: 500, duration: 5000, durationMs: 5000, until: 5000, crateIds: ['home-1'] });
  f.update();
  assert(f.view.casts.get('cast-a').magnetized);
  f.snapshot({ castId: 'cast-a', stage: 'salvo', crates: [cargo('box-1', 'shot'), cargo('home-1', 'drop')] });
  f.emit('demagnetize', { reason: 'blink' });
  f.update();
  const c = f.view.casts.get('cast-a');
  assert.equal(c.magnetized, null);
  assert.equal(c.crates.get('box-1').mode, 'shot');
  assert.equal(f.trails.get('cast-a:box-1'), 'shot');
  assert.equal(f.trails.has('cast-a:home-1'), false);
});

check('renderer does not end magnetization from its own timeout', f => {
  f.begin([]);
  f.snapshot({ castId: 'cast-a', stage: 'recover', magnetized: { castId: 'cast-a', until: 100 }, crates: [] });
  f.update(150);
  assert.equal(f.view.casts.get('cast-a').magnetized.until, 100,
    'expired-looking snapshot remains authoritative until the core removes it');
  f.snapshot({ castId: 'cast-a', stage: 'recover', crates: [] });
  f.update();
  assert.equal(f.view.casts.get('cast-a').magnetized, null);
});

check('all three terminal conditions gate auto cleanup: ended, no phases, no temporary effects', f => {
  f.begin([cargo('box-1', 'shot')]);
  f.snapshot({ castId: 'cast-a', stage: 'recover', crates: [] });
  f.update();
  assert(f.view.casts.has('cast-a'), 'empty live action still owns its presentation');
  assert(f.records.removed.some(x => x.crateId === 'box-1'));
  f.pending.add('cast-a');
  f.snapshot({});
  f.emit('end', { reason: 'complete' });
  f.update();
  assert(f.view.casts.has('cast-a'), 'short-lived effect can finish after the action');
  f.pending.delete('cast-a');
  f.update();
  assert.equal(f.view.casts.size, 0);
  assert(f.sprites.every(o => !o.active), 'all registered objects destroyed');
});

check('overview freezes both snapshot sampling and the renderer', f => {
  f.begin([cargo('box-1', 'shot')]);
  const frozenClock = f.s.encounter.clock, reads = f.reads, updates = f.records.updates.length;
  const before = [...f.view.casts.get('cast-a').crates.values()].map(c => JSON.stringify(c));
  f.s.overviewOpen = true;
  f.snapshot({ castId: 'cast-a', stage: 'salvo', crates: [cargo('box-1', 'drop', { x: 999 })] });
  f.events.emit('postupdate'); f.view.update();
  assert.equal(f.s.encounter.clock, frozenClock);
  assert.equal(f.reads, reads);
  assert.equal(f.records.updates.length, updates);
  assert.deepEqual([...f.view.casts.get('cast-a').crates.values()].map(c => JSON.stringify(c)), before);
  f.s.overviewOpen = false;
  f.update();
  assert.equal(f.view.casts.get('cast-a').crates.get('box-1').mode, 'drop');
});

for (const terminal of ['inspection', 'result', 'clock-reset', 'restart/shutdown']) {
  check(terminal + ' clears every owned object even with released cargo', f => {
    f.begin([cargo('box-1', 'shot'), cargo('box-2', 'reflect')]);
    f.update(100);
    if (terminal === 'inspection') f.s.inspection = true;
    if (terminal === 'result') f.s.encounter.result = 'defeat';
    if (terminal === 'clock-reset') f.s.encounter.clock = 0;
    if (terminal === 'restart/shutdown') { f.events.emit('shutdown'); f.s.encounter.clock = 0; }
    f.view.update();
    assert.equal(f.view.casts.size, 0);
    assert(f.sprites.every(o => !o.active));
  });
}

check('clear and destruction are idempotent without leaving object or subscription leaks', f => {
  f.begin();
  f.view.clear(); f.view.clear();
  assert.equal(f.view.casts.size, 0);
  assert(f.sprites.every(o => !o.active && o.destroyCalls === 1));
  f.view.destroy(); f.view.destroy();
  assert.equal(f.records.destroys, 1);
  for (const type of EVENT_TYPES) assert.equal(f.events.listenerCount('magnetic-' + type), 0);
  assert.equal(f.events.listenerCount('postupdate'), 0);
});

{
  const f = fixture({ withCore: false });
  try {
    f.emit('lock', { crateId: 'box-1', x: 0, y: 0, dx: 1, dy: 0, lockMs: 600 });
    f.s.player.body.center = { x: 1234, y: 5678 };
    f.update(2000);
    const locked = f.view.casts.get('cast-a')?.crates.get('box-1');
    assert.equal(locked?.mode, 'lock', 'explicit lock event remains a lock without core flight authority');
    assert.equal(locked?.targetX, undefined, 'no target is guessed from player position');
    assert.equal(locked?.targetY, undefined);
    assert.equal(f.view.coreReady, false);
    assert.equal(f.records.updates.length, 0);
    assert.equal(f.reads, 0);
    console.log('PASS: missing presentationState does not fabricate gameplay phases'); passed++;
  } finally { f.cleanup(); }
}

{
  const f = fixture({ withEffects: false });
  try {
    f.begin([cargo('box-1', 'shot')]);
    f.emit('end', { reason: 'complete' });
    f.snapshot({});
    f.update();
    assert.equal(f.view.casts.size, 0);
    console.log('PASS: lifecycle works with no material playback adapter'); passed++;
  } finally { f.cleanup(); }
}

console.log('PASS magnetic VFX foundation: ' + passed +
  ' lifecycle checks. Real browser input, assets and visual acceptance are separate.');
