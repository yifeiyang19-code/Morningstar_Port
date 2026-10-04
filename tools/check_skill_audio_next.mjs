import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import SkillAudioAdapter, { SHAFT_AUDIO_EVENTS, RUSH_AUDIO_EVENTS, PHANTOM_AUDIO_EVENTS, MAGNETIC_AUDIO_EVENTS } from '../src/Systems/audio/SkillAudioAdapter.js';
import { DEFAULT_SKILL_CUES, LICENSED_AUDIO } from '../src/Systems/audio/LicensedAudioCatalog.js';
import UnifiedAudioSystem from '../src/Systems/audio/UnifiedAudioSystem.js';

// Execute actual emitters from the authorized immutable boss-core commit.
// Only graphics/navigation dependencies are replaced with inert test doubles.
const CORE = 'da67b6fbbd977e628547ade96086bf912d581386';
const root = new URL('../', import.meta.url);
const fixed = file => execFileSync('git', ['show', `${CORE}:${file}`], { cwd: root, encoding: 'utf8' });
const load = async (file, prelude = '') => import('data:text/javascript;base64,' + Buffer.from(
  prelude + '\n' + fixed(file).replace(/^import .*;\r?$/gm, '')).toString('base64'));
const shared = fixed('src/Systems/full-port/regions/shared.js');
const { FLOORS, WORLD, REGIONS } = await import('data:text/javascript;base64,' + Buffer.from(shared).toString('base64'));
const arsenalSource = fixed('src/Systems/full-port/FullPortArsenal.js');
const segment = arsenalSource.slice(arsenalSource.indexOf('export function segmentRectFraction'), arsenalSource.indexOf('// Observation only:'));
const inert = `const notifyBossAttack=()=>{}; const perceivedBossBody=s=>s.player.body;`;
const { default: Rush } = await load('src/Systems/full-port/FullPortRush.js', inert + segment + `const WORLD=${JSON.stringify(WORLD)}; const repairBoxSweep=rect=>rect;`);
const { default: Shaft } = await load('src/Systems/full-port/FullPortShaftJet.js', inert + `const FLOORS=${JSON.stringify(FLOORS)},REGIONS=${JSON.stringify(REGIONS)};`);
const { default: Arsenal } = await load('src/Systems/full-port/FullPortArsenal.js', inert + `
  class ReworkBossArsenal {} class MissileTargetWindow {} class PhantomWarningLine {}
  const centeredCombatView=()=>({x:0,y:0,width:4000,height:2250}),BOSS_VIEW_INSET=0;`);
const anchorUrl = 'data:text/javascript;base64,' + Buffer.from(inert + segment +
  `const REGIONS=${JSON.stringify(REGIONS)},grip=()=>({x:0,y:0});const repairBoxSweep=rect=>rect;` +
  fixed('src/Systems/full-port/FullPortAnchorSweep.js').replace(/^import .*;\r?$/gm, '')).toString('base64');
const { default: Magnetic } = await load('src/Systems/full-port/FullPortMagnetic.js',
  `import FullPortAnchorSweep,{anchorSweepFraction} from '${anchorUrl}';` + inert +
  `const REGIONS=${JSON.stringify(REGIONS)},worldNow=s=>s.clocks?.worldNow??s.encounter.clock;const repairBoxSweep=rect=>rect;`);

globalThis.Phaser = { BlendModes: { ADD: 1 } };
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
function display() {
  let q;
  q = new Proxy({ active: true, destroy() { this.active = false; } }, { get(o, key) {
    return key in o ? o[key] : (...args) => { o[key + 'Args'] = args; return q; };
  } });
  return q;
}
function body(x, y, width = 34, height = 70) {
  return { x, y, width, height, velocity: { x: 0, y: 0 }, center: { x: x + width / 2, y: y + height / 2 },
    get left() { return this.x; }, get right() { return this.x + this.width; },
    get top() { return this.y; }, get bottom() { return this.y + this.height; },
    setVelocity(x, y) { this.velocity = { x, y }; }, updateFromGameObject() {
      this.x = this.actor.x; this.y = this.actor.y; this.center.x = this.x + this.width / 2; this.center.y = this.y + this.height / 2;
    } };
}
function fixture(skillCues = {}, unavailable = new Set(), useMixer = false) {
  const events = new EventEmitter(), played = [], requested = [], stopped = [], native = [], emitted = [];
  let audio = {
    playKey(key, options = {}) { requested.push({ key, options }); if (unavailable.has(key)) return null;
      const sound = Object.assign(new EventEmitter(), { key, options }); played.push(sound); return sound; },
    stopSound(sound) { stopped.push(sound); sound.emit('destroy'); }
  };
  const s = { events, audioSystem: audio, inspection: false,
    registry: { get: () => ({ audio: { skillCues } }) }, clocks: { worldNow: 20000, uiNow: 90000, worldDelta: 50, uiDelta: 50, worldScale: 1, worldPaused: false },
    time: { now: 90000 }, player: { body: body(1600, FLOORS.G - 70) },
    arena: { solidRects: [[0, FLOORS.G, 10000, 100]], allRects: [[0, FLOORS.G, 10000, 100]] },
    bossTraversal: { fx: display(), cue: display(), hasGroundSupport: () => true },
    playerController: { blinkAbility: { isBlinking: false }, directionalDash: { isDashing: false } },
    facilities: { lifts: [], turrets: [], beams: [], damageTerrain() {} },
    textures: { exists: () => false }, add: { sprite: display, text: display }, tweens: { add() {} }
  };
  s.boss = Object.assign(display(), { x: 1000, y: FLOORS.G - 160, body: body(1000, FLOORS.G - 160, 100, 160),
    texture: { key: 'boss-frame' }, frame: { name: 5 }, scaleX: 25 / 6, scaleY: 25 / 6, originX: .5, originY: .5 });
  s.boss.body.actor = s.boss;
  s.boss.setVelocity = (x, y) => { s.boss.body.setVelocity(x, y); return s.boss; };
  const e = s.encounter = { clock: 20000, logs: [], audit: [], stunUntil: 0, nextAttack: 0, parryStart: -Infinity, parryUntil: 0,
    canBossAttack: () => true, say() {}, damage: { clearCast() {} },
    log(kind, payload = {}) { const row = { kind, at: Math.round(this.clock), ...payload }; this.logs.push(row); this.audit.push(row); },
    hurt(source, options) { this.sound('player_hurt_clean'); return options.amount; },
    parrySuccess() { this.log('parry-success'); this.sound('tree_barrier_raise_clean'); },
    statuses: { applyBurn(data) { events.emit('player-status-burn', { ...data, state: 'start', durationMs: data.duration }); }, applySlow() {}, releaseCast() {} }
  };
  const owner = e.pressure = { scene: s, e, action: null, shaftJet: null, arsenal: { action: null }, skills: {}, fx: display(), label: display() };
  if (useMixer) {
    // The production mixer owns category limits, pause and destruction. Only
    // Phaser's decoded voice/output backend is inert; it does not enforce limits.
    s.cache = { audio: { exists: key => !unavailable.has(key) } };
    s.sound = { add(key, initial) {
      return Object.assign(new EventEmitter(), { key, initial, paused: false, destroyed: false,
        setRate(value) { this.rate = value; }, setVolume(value) { this.volume = value; }, setPan(value) { this.pan = value; },
        play() { return true; }, pause() { this.paused = true; }, resume() { this.paused = false; }, stop() {},
        destroy() { if (this.destroyed) return; this.destroyed = true; stopped.push(this); this.emit('destroy'); }
      });
    } };
    audio = s.audioSystem = new UnifiedAudioSystem(s);
    const play = audio.playKey.bind(audio);
    audio.playKey = (key, options = {}) => {
      requested.push({ key, options }); const sound = play(key, options);
      if (sound) { sound.options = options; played.push(sound); }
      return sound;
    };
  }
  const adapter = new SkillAudioAdapter(s).start().start();
  e.sound = key => { if (!adapter.suppressDirect(key, { encounter: e })) { native.push(key); return audio.playKey(key, { native: true }); } };
  for (const name of [...SHAFT_AUDIO_EVENTS.map(v => 'shaft-jet-' + v), ...RUSH_AUDIO_EVENTS.map(v => 'rush-' + v), ...PHANTOM_AUDIO_EVENTS.map(v => 'phantom-' + v), ...MAGNETIC_AUDIO_EVENTS.map(v => 'magnetic-' + v)]) events.on(name, p => emitted.push({ name, ...p }));
  const setTime = at => { e.clock = s.clocks.worldNow = at; s.clocks.uiNow += 50; s.time.now = s.clocks.uiNow; };
  return { s, e, owner, adapter, events, audio, played, requested, native, stopped, emitted, setTime };
}
check('idempotent subscriptions use only fixed-commit event names', () => {
  const q = fixture();
  for (const [prefix, names] of [['shaft-jet-', SHAFT_AUDIO_EVENTS], ['rush-', RUSH_AUDIO_EVENTS], ['phantom-', PHANTOM_AUDIO_EVENTS]]) {
    for (const name of names) assert(q.adapter.handlesEvent(prefix + name));
  }
  assert.equal(q.events.listenerCount('rush-warning'), 2); // adapter + observer, not two adapters
  assert.equal(q.adapter.handlesEvent('missile-release'), false);
  q.adapter.destroy();
});
check('actual shaft emits CC0 steam once per column; hit/burn keep common hurt without extra cues', () => {
  const q = fixture(), skill = q.owner.shaftJet = new Shaft(q.owner);
  assert(skill.start()); const a = skill.action, warning = q.played[0];
  assert.equal(warning.key, 'cc0_warning_loop'); assert.equal(warning.options.bus, 'warning');
  assert.equal(q.native.includes('destruction_charge_clean'), false);
  assert.equal(q.adapter.find('shaft', a.id).entities.size, a.columns.length);
  q.setTime(a.at + a.warningMs); skill.update();
  assert(q.stopped.includes(warning)); assert.equal(q.native.includes('destruction_fire_clean'), false);
  const before = q.played.length;
  q.setTime(a.at + a.warningMs + 90); skill.update();
  assert(q.emitted.some(p => p.name === 'shaft-jet-front'));
  assert(q.emitted.some(p => p.name === 'shaft-jet-sustain'));
  assert(q.emitted.some(p => p.name === 'shaft-jet-hit'));
  assert(q.emitted.some(p => p.name === 'shaft-jet-burn'));
  const steam = q.played.slice(before).filter(v => !v.options.native);
  assert.equal(steam.length, a.columns.length);
  assert(steam.every(v => v.key === 'cc0_steam_sustain'));
  const erupts = q.played.filter(v => v.key === 'cc0_steam_erupt');
  assert.equal(erupts.length, a.columns.length);
  for (const [voices, bus, volume] of [[erupts, 'sfx', .30], [steam, 'ambience', .20]]) {
    assert.equal(new Set(voices.map(v => v.options.position().x)).size, a.columns.length);
    for (const voice of voices) {
      assert.equal(voice.options.bus, bus); assert.equal(voice.options.volume, volume);
      assert.equal(voice.options.clockDomain, 'world'); assert.equal(voice.options.maxConcurrent, 2);
      assert.notEqual(voice.options.loop, true);
    }
  }
  const emittedBeforeRepeat = q.played.length;
  q.setTime(a.at + a.warningMs + 100); skill.update();
  assert.equal(q.played.length, emittedBeforeRepeat, 'front/burn refresh cannot replay steam');
  assert.equal(q.native.filter(key => key === 'player_hurt_clean').length, 1);
  for (const column of a.columns) assert.equal(q.adapter.find('shaft', a.id).entities.get(column.id).position.y, column.frontY);
  skill.cancel('inspection'); assert.equal(q.adapter.casts.size, 0);
  assert([...erupts, ...steam].every(v => q.stopped.includes(v)));
  skill.emit('burn', { castId: a.id, state: 'end' }); assert.equal(q.adapter.casts.size, 0);
  q.events.emit('shutdown');
});
check('optional column voices stay distinct, front is silent, and paused end stops every column', () => {
  const q = fixture({ 'shaft.sustain': { key: 'test-only-column-loop', loop: true } }), skill = q.owner.shaftJet = new Shaft(q.owner);
  assert(skill.start()); const a = skill.action;
  q.setTime(a.at + a.warningMs); skill.update();
  q.setTime(a.at + a.warningMs + 90); skill.update();
  const loops = q.played.filter(v => v.key === 'test-only-column-loop');
  assert.equal(loops.length, a.columns.length);
  assert.equal(new Set(loops.map(v => v.options.position().x)).size, a.columns.length);
  const before = q.played.length; skill.emit('front', { castId: a.id, columnId: a.columns[0].id, frontY: 123 });
  assert.equal(q.played.length, before); assert.equal(loops[0].options.position().y, 123);
  q.s.clocks.worldPaused = true; skill.cancel('inspection');
  assert(loops.every(v => q.stopped.includes(v))); assert.equal(q.adapter.casts.size, 0); q.adapter.destroy();
});
check('default steam uses real mixer concurrency two and cleans paused cancellation', () => {
  const q = fixture({}, new Set(), true), skill = q.owner.shaftJet = new Shaft(q.owner);
  assert(skill.start()); const a = skill.action;
  q.setTime(a.at + a.warningMs); skill.update();
  q.setTime(a.at + a.warningMs + 90); skill.update();
  for (const [key, bus, volume] of [['cc0_steam_erupt', 'sfx', .30], ['cc0_steam_sustain', 'ambience', .20]]) {
    const attempts = q.requested.filter(v => v.key === key), voices = q.played.filter(v => v.key === key);
    assert.equal(attempts.length, a.columns.length, 'each real column requests its cue once');
    assert.equal(new Set(attempts.map(v => v.options.position().x)).size, a.columns.length);
    assert.equal(voices.length, 2, 'the production mixer limits simultaneous voices to two');
    for (const voice of voices) {
      const track = q.audio.tracks.get(voice);
      assert.equal(track.bus, bus); assert.equal(track.baseVolume, volume); assert.equal(track.loop, false);
      assert.equal(track.clockDomain, 'world');
      const column = a.columns.find(c => c.x === voice.options.position().x);
      assert(column); assert.equal(voice.options.position().y, column.frontY);
    }
  }
  const before = q.requested.length;
  for (const p of q.emitted.filter(p => ['shaft-jet-erupt', 'shaft-jet-sustain'].includes(p.name))) q.events.emit(p.name, p);
  assert.equal(q.requested.length, before, 'duplicates cannot request a dropped third voice later');
  q.s.clocks.worldPaused = true; q.audio.update();
  assert([...q.audio.tracks.values()].every(t => t.transportPaused));
  skill.cancel('inspection');
  assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.sounds.size, 0);
  assert(q.played.filter(v => !v.options.native).every(v => q.stopped.includes(v)));
  assert.deepEqual([...q.audio.tracks.values()].map(t => t.key), ['player_hurt_clean'], 'cancel releases cast voices while preserving the common hurt owner');
  q.events.emit('shutdown'); assert.equal(q.audio.tracks.size, 0);
});
check('actual shaft natural complete retires cast after native one-shot completions', () => {
  const q = fixture({}, new Set(), true), skill = q.owner.shaftJet = new Shaft(q.owner);
  assert(skill.start()); const a = skill.action;
  q.setTime(a.at + a.warningMs); skill.update();
  q.setTime(a.at + a.warningMs + 90); skill.update();
  // Inert backend dispatches Phaser's native completion event; the actual
  // adapter and mixer must release both ownership sets, without a local timer.
  for (const sound of [...q.audio.tracks.keys()]) sound.emit('complete');
  assert.equal(q.adapter.sounds.size, 0); assert.equal(q.audio.tracks.size, 0);
  q.setTime(a.releasedAt + 90 + 1200 + 400); skill.update();
  assert.equal(a.stage, 'recover');
  q.setTime(a.recoverAt + 700); skill.update();
  assert.equal(skill.action, null); assert.equal(q.adapter.casts.size, 0);
  assert(q.emitted.some(p => p.name === 'shaft-jet-end' && p.reason === 'complete'));
  skill.emit('burn', { castId: a.id, state: 'end' }); assert.equal(q.adapter.casts.size, 0);
  q.events.emit('shutdown');
});
check('explicit null steam and uncached CC0 steam stay silent without borrowed cannon fallback', () => {
  for (const [config, missing] of [
    [{ 'shaft.erupt': null, 'shaft.sustain': null }, new Set()],
    [{}, new Set(['cc0_steam_erupt', 'cc0_steam_sustain'])]
  ]) {
    const q = fixture(config, missing, true), skill = q.owner.shaftJet = new Shaft(q.owner);
    assert(skill.start()); const a = skill.action;
    q.setTime(a.at + a.warningMs); skill.update();
    q.setTime(a.at + a.warningMs + 90); skill.update();
    assert.equal(q.played.filter(v => v.key.startsWith('cc0_steam_')).length, 0);
    assert.equal(q.native.includes('destruction_charge_clean'), false);
    assert.equal(q.native.includes('destruction_fire_clean'), false);
    assert.equal(q.native.filter(v => v === 'player_hurt_clean').length, 1);
    assert(q.emitted.some(p => p.name === 'shaft-jet-hit')); assert(q.emitted.some(p => p.name === 'shaft-jet-burn'));
    assert.equal(q.played.filter(v => !v.options.native).length, 1, 'only the real warning is owned');
    skill.cancel('inspection'); assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.sounds.size, 0);
    // The one common hurt voice belongs to the encounter/mixer, not this cast.
    q.events.emit('shutdown'); assert.equal(q.audio.tracks.size, 0);
  }
});
check('actual rush segments mute borrowed cannon, wall alone plays impact, end cleans', () => {
  for (const reason of ['range', 'edge', 'stagger', 'parry', 'wall']) {
    const q = fixture(), rush = new Rush(q.owner); assert(rush.start()); const a = q.owner.action, warning = q.played[0];
    assert.equal(q.native.length, 0); assert.equal(warning.key, 'cc0_warning_loop');
    q.setTime(a.warningAt + a.warningMs); rush.release(a); assert(q.stopped.includes(warning));
    assert.equal(q.native.includes('destruction_fire_clean'), false);
    rush.stop(a, reason); assert.equal(q.played.filter(v => v.key === 'cc0_rush_stop').length, reason === 'wall' ? 1 : 0);
    rush.warning(a); assert.equal(a.segment, 2);
    assert.equal(q.played.filter(v => v.key === 'cc0_warning_loop').length, 2);
    rush.cancel('parry'); assert.equal(q.adapter.casts.size, 0);
    assert(q.played.every(v => v.options.clockDomain === 'world')); q.adapter.destroy();
  }
});
function arsenalFixture() {
  const q = fixture();
  const arsenal = Object.assign(Object.create(Arsenal.prototype), { s: q.s, e: q.e, objects: [], castSerial: 0, ready: {}, fx: display(), cannon: display(), missileFx: [] });
  arsenal.sprite = () => display(); q.owner.arsenal = arsenal;
  return { ...q, arsenal };
}
function strike(index, feet) {
  return { index, sx: 1200, ex: 4000, feet, hitY: feet - 45, facing: 1, color: 0xff0000,
    mech: display(), warning: display(), warningLine: display(), previous: 1200, ghosts: [], nextTrailAt: 0, terrainPassed: new Set() };
}
check('actual phantom release uses spawn, one digital pass per entity, hit/parry keep combo alive', () => {
  const q = arsenalFixture(), a = q.arsenal.action = { kind: 'slaughter', castId: 'phantom-real', at: q.e.clock, strikeCount: 6, strikes: Array.from({ length: 6 }, (_, i) => strike(i, FLOORS.G)) };
  q.s.arena.solidRects = [[1250, FLOORS.G - 80, 20, 80], [1300, FLOORS.G - 80, 20, 80]];
  q.setTime(a.at + 1600); q.arsenal.updateSlaughter(a, 1600);
  const release = q.played.find(v => v.key === 'cc0_phantom_release');
  assert(release); assert.deepEqual(release.options.position(), { x: 1200, y: FLOORS.G });
  assert.equal(q.native.includes('destruction_fire_clean'), false);
  q.setTime(a.at + 1800); q.arsenal.updateSlaughter(a, 1800);
  assert.equal(q.played.filter(v => v.key === 'cc0_phantom_pass').length, 1);
  assert.equal(q.native.filter(v => v === 'player_hurt_clean').length, 1);
  q.e.parryStart = q.e.clock - 50; q.e.parryUntil = q.e.clock + 170;
  q.arsenal.contact('Slaughter', true, a.strikes[0]);
  assert(q.emitted.some(v => v.name === 'phantom-parried')); assert.equal(q.arsenal.action, a);
  assert.equal(q.native.filter(v => v === 'tree_barrier_raise_clean').length, 1);
  assert(q.adapter.find('phantom', a.castId));
  a.viewStopped = true; const playedBeforeUpdate = q.played.length; q.events.emit('postupdate');
  assert.equal(q.played.length, playedBeforeUpdate);
  assert.equal(release.options.position().x, a.strikes[0].previous, 'moving source comes from the actual released entity');
  assert(q.adapter.find('phantom', a.castId), 'released entity survives caster retirement');
  q.arsenal.action = null; q.events.emit('postupdate'); assert.equal(q.adapter.casts.size, 0);
  q.events.emit('phantom-hit', { castId: a.castId, index: 0, x: 1, y: 2 }); assert.equal(q.adapter.casts.size, 0);
  q.adapter.destroy();
});
check('real missile native mixer playback remains single; adapter only observes audit/entity lifecycle', () => {
  const q = arsenalFixture(); q.s.player.body = body(5000, FLOORS.G - 70);
  assert(q.arsenal.start('missiles')); const a = q.arsenal.action;
  q.setTime(a.at + 1100); q.arsenal.updateMissiles(a, 1100, 0);
  assert(a.missiles.length); const before = q.played.length;
  q.events.emit('postupdate'); assert.equal(q.played.length, before);
  const c = q.adapter.find('missiles', a.castId); assert.equal(c.observation, 'audit-only');
  assert.equal(c.lastLogKind, 'missile-fired'); assert.equal(c.entities.size, a.missiles.length);
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { encounter: q.e }), false);
  q.arsenal.action = null; q.events.emit('postupdate'); assert.equal(q.adapter.casts.size, 0); q.adapter.destroy();
});
function magneticFixture() {
  const q = fixture({}, new Set(), true), cargo = REGIONS.find(r => r.id === 'cargo');
  q.s.player.body = body(cargo.bounds[0] + 3200, FLOORS.G - 70);
  q.s.boss.x = cargo.bounds[0] + 1800; q.s.boss.y = FLOORS.G - 160;
  q.s.boss.body = body(q.s.boss.x, q.s.boss.y, 100, 160); q.s.boss.body.actor = q.s.boss;
  const crates = [q.s.boss.x - 400, q.s.boss.x + 400].map((x, index) => {
    const b = { id: 'audio-crate-' + index, x, y: FLOORS.G - 256, w: 256, h: 256, loose: true, fixed: false,
      explosive: false, hp: 100, magneticLocked: false, anchorFlying: false, sprite: Object.assign(display(), { depth: -12, tintTopLeft: 0xffffff }) };
    b.values = [b.x, b.y, b.w, b.h];
    b.obj = { body: { enable: true, updateFromGameObject() {} }, setPosition(x, y) { this.x = x; this.y = y; } };
    return b;
  });
  q.s.crateSprites = crates;
  q.s.arena.allRects = [...crates.map(b => b.values), [cargo.bounds[0], FLOORS.G, cargo.bounds[2], 100]];
  q.s.arena.solidRects = [...q.s.arena.allRects]; q.s.arena.sync = () => {};
  const magnetic = q.owner.magnetic = new Magnetic(q.owner);
  const advance = at => {
    while (q.e.clock < at) {
      const delta = Math.min(100, at - q.e.clock); q.setTime(q.e.clock + delta);
      q.s.clocks.worldDelta = q.s.clocks.uiDelta = delta; q.audio.update(delta);
      magnetic.update(); q.events.emit('postupdate');
    }
  };
  const release = () => {
    assert(magnetic.start()); const a = magnetic.action;
    advance(a.at + 800 + a.lockMs);
    const flight = magnetic.flights.find(f => f.phase === 'shot'); assert(flight);
    const sound = q.played.find(v => v.key === 'destruction_fire_clean'); assert(sound);
    return { a, flight, sound };
  };
  return { ...q, magnetic, advance, release };
}
check('actual magnetic environment/region cancel retains released tails at real moving crate position', () => {
  for (const reason of ['environment hit', 'region/view changed']) {
    const q = magneticFixture(), { a, flight, sound } = q.release();
    const center = () => ({ x: flight.b.x + flight.b.w / 2, y: flight.b.y + flight.b.h / 2 });
    assert.deepEqual(sound.options.position(), center()); assert.notDeepEqual(sound.options.position(), a.boss);
    assert.equal(sound.options.clockDomain, 'world'); assert.equal(q.audio.tracks.get(sound).loop, false);
    q.magnetic.cancel(reason);
    assert.equal(q.magnetic.action, null); assert.equal(flight.phase, 'shot'); assert(q.magnetic.flights.includes(flight));
    assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.magneticVoices.size, 1);
    assert(q.audio.tracks.has(sound)); assert.equal(sound.destroyed, false);
    assert(q.played.filter(v => v.options.bus === 'warning').every(v => v.destroyed), 'caster warnings retire on cancel');
    const previous = sound.options.position(); q.s.playerController.blinkAbility.isBlinking = true;
    q.setTime(q.e.clock + 50); q.magnetic.tick(50); q.events.emit('postupdate');
    assert.deepEqual(sound.options.position(), center()); assert.notDeepEqual(sound.options.position(), previous);
    assert(q.audio.tracks.has(sound), 'caster absence never retires a shot');
    sound.emit('complete'); assert.equal(q.adapter.magneticVoices.size, 0); assert.equal(q.adapter.sounds.size, 0);
    assert.equal(q.audio.tracks.size, 0); q.events.emit('shutdown');
  }
});
check('actual magnetic unfired cancellation releases every warning with no retained flight sound', () => {
  const q = magneticFixture(); assert(q.magnetic.start()); const a = q.magnetic.action;
  q.advance(a.at + 800); assert(a.entries.some(f => f.phase === 'lock'));
  assert.equal(q.played.filter(v => v.key === 'destruction_fire_clean').length, 0);
  q.magnetic.cancel('environment hit');
  assert(a.entries.every(f => f.phase === 'return')); assert(q.played.every(v => v.destroyed));
  assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.magneticVoices.size, 0);
  assert.equal(q.adapter.sounds.size, 0); assert.equal(q.audio.tracks.size, 0); q.events.emit('shutdown');
});
check('actual magnetic casting complete preserves per-crate tails; reflect retires only its crate', () => {
  const q = magneticFixture(), { a, sound } = q.release();
  q.advance(a.at + 800 + a.lockMs + a.interval);
  const shots = q.magnetic.flights.filter(f => f.phase === 'shot'); assert.equal(shots.length, 2);
  const voices = q.played.filter(v => v.key === 'destruction_fire_clean'); assert.equal(voices.length, 2);
  assert.deepEqual(voices.map(v => v.options.position()), shots.map(f => ({ x: f.b.x + f.b.w / 2, y: f.b.y + f.b.h / 2 })));
  assert.equal(new Set(voices.map(v => v.options.position().x)).size, 2, 'launches retain their own source instead of shared c.position');
  q.advance(a.recoverAt + 800);
  assert.equal(q.magnetic.action, null); assert(q.emitted.some(p => p.name === 'magnetic-end' && p.reason === 'complete'));
  assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.magneticVoices.size, 2);
  assert(voices.every(v => q.audio.tracks.has(v)));
  q.magnetic.reflect(shots[0]); assert.equal(shots[0].phase, 'reflect');
  assert.equal(sound.destroyed, true); assert.equal(q.adapter.magneticVoices.size, 1);
  assert(q.audio.tracks.has(voices[1])); assert.equal(q.native.filter(key => key === 'tree_barrier_raise_clean').length, 1);
  voices[1].emit('complete'); assert.equal(q.adapter.magneticVoices.size, 0);
  assert.equal(q.adapter.sounds.size, 0); q.events.emit('shutdown');
});
check('actual magnetic shot range/drop ends its tail; player contact does not spend remaining flight', () => {
  const q = magneticFixture(), { flight, sound } = q.release(); q.magnetic.cancel('region/view changed');
  // Real hitPlayer retains the shot; its shared hurt cue remains independent.
  q.s.player.body.setVelocityX = value => { q.s.player.body.velocity.x = value; };
  q.s.player.body.setVelocityY = value => { q.s.player.body.velocity.y = value; };
  q.magnetic.hitPlayer(flight); assert.equal(flight.phase, 'shot'); assert.equal(flight.playerHit, true);
  assert(q.audio.tracks.has(sound)); assert.equal(q.native.filter(v => v === 'player_hurt_clean').length, 1);
  q.s.playerController.blinkAbility.isBlinking = true;
  for (let i = 0; i < 18 && flight.phase === 'shot'; i++) {
    q.setTime(q.e.clock + 50); q.magnetic.tick(50); q.events.emit('postupdate');
  }
  assert(q.emitted.some(p => p.name === 'magnetic-hit' && p.target === 'range-end' && p.crateId === flight.b.id));
  assert.notEqual(flight.phase, 'shot'); assert(sound.destroyed); assert.equal(q.adapter.magneticVoices.size, 0);
  q.events.emit('shutdown'); assert.equal(q.audio.tracks.size, 0);
});
check('retained magnetic tails still clear on real scene restart/shutdown, inspection, result and world rewind', () => {
  for (const cleanup of ['restart', 'inspection', 'result', 'rewind']) {
    const q = magneticFixture(), { sound } = q.release(); q.magnetic.cancel('environment hit');
    assert(q.audio.tracks.has(sound)); q.events.emit('postupdate');
    if (cleanup === 'restart') q.events.emit('shutdown'); // R restarts the scene through Phaser shutdown
    else {
      if (cleanup === 'inspection') q.s.inspection = true;
      if (cleanup === 'result') q.e.result = 'win';
      if (cleanup === 'rewind') q.s.clocks.worldNow = 0;
      q.events.emit('postupdate');
    }
    assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.magneticVoices.size, 0);
    assert.equal(q.adapter.sounds.size, 0); assert.equal(q.audio.tracks.size, 0); assert(sound.destroyed);
    q.events.emit('shutdown');
  }
});
check('same-cast/key/stage one-use suppression rejects unrelated skills, casts, segments and stale claims', () => {
  const q = fixture(), rush = new Rush(q.owner); assert(rush.start()); const a = q.owner.action;
  q.setTime(q.e.clock + 10); rush.warning(a); // actual event/log, consume its native charge once
  const row = q.e.logs.at(-1); q.e.logs.push({ ...row, kind: 'fracture-warning' });
  assert.equal(q.adapter.suppressDirect('destruction_charge_clean', { encounter: q.e }), false);
  q.e.logs.push(row); assert.equal(q.adapter.suppressDirect('destruction_charge_clean', { encounter: q.e }), false, 'already consumed claim');
  q.events.emit('rush-dash', { castId: a.castId, segment: a.segment, x: 10, y: 20 });
  q.e.logs.push({ at: q.e.clock, kind: 'rush-dash', castId: a.castId, segment: a.segment + 1 });
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { encounter: q.e }), false);
  q.e.logs.push({ at: q.e.clock, kind: 'rush-dash', castId: 'other', segment: a.segment });
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { encounter: q.e }), false);
  q.e.logs.push({ at: q.e.clock, kind: 'rush-dash', castId: a.castId, segment: a.segment });
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { skill: 'shaftJet', encounter: q.e }), false);
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { castId: 'other', encounter: q.e }), false);
  assert.equal(q.adapter.suppressDirect('destruction_fire_clean', { encounter: q.e }), true);
  assert.equal(q.adapter.suppressDirect('player_hurt_clean', { encounter: q.e }), false);
  q.adapter.destroy();
});
check('explicit null and missing CC0 do not fall back; world/UI separation and paused cancel clean', () => {
  for (const [config, missing] of [[{ 'rush.warning': null }, new Set()], [{}, new Set(['cc0_warning_loop'])]]) {
    const q = fixture(config, missing), rush = new Rush(q.owner); assert(rush.start());
    assert.equal(q.played.length, 0); assert.equal(q.native.length, 0);
    const at = q.s.clocks.worldNow; q.s.clocks.uiNow += 10000; q.s.time.now += 10000;
    assert.equal(q.adapter.clock, at);
    q.s.clocks.worldPaused = true; q.s.clocks.worldScale = 0;
    rush.cancel('inspection'); assert.equal(q.adapter.casts.size, 0); q.adapter.destroy();
  }
  const q = fixture(), rush = new Rush(q.owner); assert(rush.start()); const warning = q.played[0];
  q.s.clocks.worldPaused = true; rush.cancel('inspection'); assert(q.stopped.includes(warning));
  assert.equal(q.adapter.sounds.size, 0); q.events.emit('shutdown'); assert.equal(q.adapter.handlers.size, 0);
});
check('duplicate events and a world rewind cannot create repeat voices or retain owned state', () => {
  const q = fixture(), rush = new Rush(q.owner); assert(rush.start()); const a = q.owner.action;
  q.events.emit('rush-warning', q.emitted.find(p => p.name === 'rush-warning'));
  assert.equal(q.played.length, 1);
  q.events.emit('postupdate'); q.s.clocks.worldNow = 0; q.events.emit('postupdate');
  assert.equal(q.adapter.casts.size, 0); assert.equal(q.adapter.sounds.size, 0); q.adapter.destroy();
});
assert.equal(DEFAULT_SKILL_CUES['shaft.erupt'].key, 'cc0_steam_erupt');
assert.equal(DEFAULT_SKILL_CUES['shaft.sustain'].key, 'cc0_steam_sustain');
assert.equal(DEFAULT_SKILL_CUES['shaft.sustain'].loop, false);
for (const role of ['shaft.hit', 'shaft.burn', 'rush.dash']) assert.equal(DEFAULT_SKILL_CUES[role], null);
for (const key of ['cc0_steam_erupt', 'cc0_steam_sustain']) {
  const source = LICENSED_AUDIO.find(item => item.key === key);
  assert(source, key + ' must refer to a registered original source');
  assert.equal(source.license, 'CC0 1.0'); assert(source.sourceDurationSeconds > 0);
}
console.log(`PASS next skill audio: ${checks} integration groups; immutable core ${CORE}; no game files, browser or synthetic missile emitters.`);
