import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import Mixer from '../src/Systems/audio/UnifiedAudioSystem.js';
import RegionAmbience from '../src/Systems/audio/RegionAmbience.js';
import { LICENSED_AUDIO } from '../src/Systems/audio/LicensedAudioCatalog.js';

// Contract fixture only: real RegionAmbience and Mixer, in-memory Sound events.
// No Phaser backend, decoding, browser, core producer, audible seam or gameplay test.
// In particular, no automatic complete event hides a broken fade/stop deadline.
class SoundEventEmitter extends EventEmitter {
  constructor(key, config, playAccepted, duration) {
    super(); Object.assign(this, config);
    this.key = key; this.duration = duration; this.playAccepted = playAccepted;
    this.seek = 0; this.dead = false; this.isPlaying = false; this.isPaused = false;
    this.playCount = 0; this.stopCount = 0; this.destroyCount = 0;
  }
  play(options = {}) {
    this.playCount++;
    if (!this.playAccepted) return false;
    this.seek = options.seek ?? 0; this.isPlaying = true; this.isPaused = false;
    return true;
  }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.stopCount++; this.isPlaying = false; }
  destroy() {
    if (this.dead) return;
    this.dead = true; this.destroyCount++; this.emit('destroy');
    this.removeAllListeners();
  }
  advance(uiMs) {
    if (this.isPlaying) this.seek += uiMs / 1000 * this.rate;
  }
}

const WEATHER_DISABLED = { rainFar: null, rainNear: null, waves: null,
  distantAlarm: null, electronicPrompt: null };
const near = (actual, expected, label) => assert(Math.abs(actual - expected) < 1e-9,
  `${label}: expected ${expected}, got ${actual}`);
const category = (f, name) => [...f.mixer.tracks.values()].filter(t => t.category === `environment:${name}`);
const trackFor = (f, slot) => f.mixer.tracks.get(f.ambience.voices.get(slot));
const terrainPacket = extra => ({ source: 'core', worldMs: 1500, version: 1,
  region: 'dock', bounds: [100, 50, 200, 80], reason: 'cut', segmentId: 'seg-1', rootId: 'root-1', ...extra });

function fixture({ environment = {}, rejectFirst = {}, maxVoices = 32,
  waveDuration = 4, installAmbience = true } = {}) {
  const decoded = new Map(LICENSED_AUDIO.map(row => [row.key, { duration: .5 }]));
  decoded.set('cc0_rain_far', { duration: 27 });
  decoded.set('cc0_rain_near', { duration: 37 });
  decoded.set('cc0_ocean_waves', { duration: waveDuration });
  decoded.set('fixture_foreign_loop', { duration: 10 });
  const cacheReads = [], created = [], reject = new Map(Object.entries(rejectFirst));
  const config = { audio: { masterVolume: 1, headroom: 1, maxVoices,
    busVolumes: { music: 1, ambience: 1, sfx: 1, ui: 1, warning: 1 }, environment } };
  const scene = {
    events: new EventEmitter(), registry: { get: name => name === 'gameConfig' ? config : undefined },
    overviewOpen: false, exporting: false,
    clocks: { uiDelta: 0, worldDelta: 0, worldScale: 1, worldPaused: false },
    cameras: { main: { width: 1000, height: 800, zoom: 1,
      worldView: { centerX: 500, centerY: 400 } } },
    cache: { audio: {
      exists: key => decoded.has(key),
      get: key => { cacheReads.push(key); return decoded.get(key); }
    } },
    sound: { add: (key, options) => {
      const remaining = reject.get(key) ?? 0;
      if (remaining) reject.set(key, remaining - 1);
      // Deliberately contradict cached sea duration: scheduling must use cache.get.
      const duration = key === 'cc0_ocean_waves' ? 999 : decoded.get(key)?.duration;
      const sound = new SoundEventEmitter(key, options, remaining === 0, duration);
      created.push(sound); return sound;
    } }
  };
  const mixer = new Mixer(scene); scene.audioSystem = mixer;
  const f = { scene, mixer, created, decoded, cacheReads,
    ambience: installAmbience ? new RegionAmbience(scene) : null,
    step(uiMs, { scale = scene.clocks.worldScale, worldMs = uiMs * scale,
      worldPaused = scene.clocks.worldPaused, overview = scene.overviewOpen } = {}) {
      const existing = [...mixer.tracks.keys()];
      Object.assign(scene.clocks, { uiDelta: uiMs, worldDelta: worldPaused ? 0 : worldMs,
        worldScale: scale, worldPaused });
      scene.overviewOpen = overview;
      scene.events.emit('update', mixer.elapsedMs + uiMs, uiMs);
      for (const sound of existing) if (mixer.tracks.has(sound)) sound.advance(uiMs);
    },
    dispose() { f.ambience?.destroy(); mixer.destroy(); }
  };
  return f;
}

const failures = []; let checked = 0;
function check(name, run) {
  try { run(); checked++; }
  catch (error) { failures.push(`${name}: ${error.stack}`); }
}

check('default three layers and repeat-free rain', () => {
  const f = fixture();
  try {
    f.ambience.setRegion('west');
    assert.equal(f.mixer.tracks.size, 3);
    for (const slot of ['rainFar', 'rainNear', 'waves']) {
      const track = trackFor(f, slot);
      assert.equal(track.bus, 'ambience'); assert.equal(track.clockDomain, 'world');
      assert.equal(track.category, `environment:${slot}`);
      assert.equal(track.loop, slot !== 'waves');
    }
    assert.deepEqual(f.ambience.missing, ['distantAlarm', 'electronicPrompt']);
    const initial = new Map(f.ambience.voices);
    f.ambience.setRegion('west'); f.step(100);
    assert.deepEqual(f.ambience.voices, initial, 'same region does not duplicate default voices');
    for (const slot of ['rainFar', 'rainNear']) assert.equal(category(f, slot).length, 1);
  } finally { f.dispose(); }
});

check('decoded sea duration, bounded crossfade and old-tail disposal', () => {
  const f = fixture({ waveDuration: 4 });
  try {
    f.ambience.setRegion('west');
    const old = f.ambience.voices.get('waves');
    assert.equal(old.duration, 999);
    assert.deepEqual(f.ambience.repeatAt.get('waves'), { at: 2400, overlapMs: 1600 });
    assert(f.cacheReads.includes('cc0_ocean_waves'));
    f.step(2399); assert.equal(category(f, 'waves').length, 1);
    f.step(1);
    const next = f.ambience.voices.get('waves');
    assert.notEqual(next, old); assert.equal(category(f, 'waves').length, 2);
    assert.equal(f.mixer.tracks.get(old).stopAt, 4000);
    assert.equal(f.ambience.repeatAt.get('waves').at, 4800);
    f.step(800);
    near(f.mixer.tracks.get(old).baseVolume, .008, 'old sea half fade');
    near(f.mixer.tracks.get(next).baseVolume, .008, 'new sea half fade');
    f.step(800);
    assert(old.dead && !f.mixer.tracks.has(old) && !f.ambience.owned.has(old));
    assert.equal(f.ambience.voices.get('waves'), next);
    assert.equal(category(f, 'waves').length, 1);
    for (let cycle = 0; cycle < 6; cycle++) {
      const current = f.ambience.voices.get('waves');
      f.step(f.ambience.repeatAt.get('waves').at - f.mixer.clockNow('world'));
      assert.equal(category(f, 'waves').length, 2, 'sea overlap has at most two voices');
      f.step(1600);
      assert(current.dead); assert.equal(category(f, 'waves').length, 1);
      assert.equal(category(f, 'rainFar').length, 1); assert.equal(category(f, 'rainNear').length, 1);
    }
    assert.equal(f.ambience.owned.size, 3, 'repeated crossfades do not leak owned voices');
  } finally { f.dispose(); }
});

check('short decoded sea clamps overlap to half its duration', () => {
  const f = fixture({ waveDuration: 1 });
  try {
    f.ambience.setRegion('dock');
    assert.deepEqual(f.ambience.repeatAt.get('waves'), { at: 500, overlapMs: 500 });
    const first = f.ambience.voices.get('waves');
    f.step(500); assert.equal(category(f, 'waves').length, 2);
    const incoming = f.ambience.voices.get('waves');
    f.step(500);
    assert(first.dead); assert.equal(category(f, 'waves').length, 2);
    near(f.mixer.tracks.get(incoming).baseVolume, .088,
      'incoming short sea reaches dock target before its next hand-off');
    f.step(250);
    near(category(f, 'waves').reduce((sum, track) => sum + track.baseVolume, 0), .088,
      'subsequent short-sea overlap maintains the target nominal gain');
    f.step(250); assert(incoming.dead);
    assert.equal(category(f, 'waves').length, 2);
    assert.equal(f.ambience.owned.size, 4);
  } finally { f.dispose(); }
});

check('regional fades use world progress while UI progresses independently', () => {
  const environment = Object.fromEntries(['rainFar', 'rainNear', 'waves'].map(slot => [slot,
    { ...({ rainFar: { key: 'cc0_rain_far', volume: .2, loop: true },
      rainNear: { key: 'cc0_rain_near', volume: .12, loop: true },
      waves: { key: 'cc0_ocean_waves', volume: .16, loop: false } }[slot]), fadeMs: 1000 }]));
  const f = fixture({ environment });
  try {
    f.ambience.setRegion('west'); f.step(1000);
    near(trackFor(f, 'rainFar').baseVolume, .1, 'west far rain');
    near(trackFor(f, 'rainNear').baseVolume, .018, 'west near rain');
    near(trackFor(f, 'waves').baseVolume, .016, 'west sea');
    const ui = f.mixer.playKey('fixture_foreign_loop', { bus: 'ui', loop: true, volume: 0 });
    f.mixer.fadeSound(ui, 1, 1000);
    f.ambience.setRegion('dock'); f.step(400, { scale: .25 });
    assert.equal(f.mixer.elapsedMs, 1400); assert.equal(f.mixer.worldElapsedMs, 1100);
    near(trackFor(f, 'rainFar').baseVolume, .102, 'world far-rain fade at 10%');
    near(trackFor(f, 'rainNear').baseVolume, .0216, 'world near-rain fade at 10%');
    near(trackFor(f, 'waves').baseVolume, .0232, 'world sea fade at 10%');
    near(f.mixer.tracks.get(ui).baseVolume, .4, 'UI fade at 40%');
    near(ui.seek, .4, 'UI rate remains normal');
    assert.equal(ui.rate, 1); assert.equal(f.ambience.voices.get('rainFar').rate, .25);
  } finally { f.dispose(); }
});

check('world freeze and M freeze compose without advancing fades or repeats', () => {
  const f = fixture();
  try {
    f.ambience.setRegion('dock'); f.step(400);
    const ui = f.mixer.playKey('fixture_foreign_loop', { bus: 'ui', loop: true, volume: 0 });
    f.mixer.fadeSound(ui, 1, 1000);
    const before = { world: f.mixer.worldElapsedMs, waves: f.ambience.repeatAt.get('waves').at,
      volumes: [...f.ambience.voices.values()].map(sound => f.mixer.tracks.get(sound).baseVolume),
      created: f.created.length };
    f.step(1500, { worldPaused: true });
    assert.equal(f.mixer.worldElapsedMs, before.world);
    assert.equal(f.ambience.repeatAt.get('waves').at, before.waves);
    assert.deepEqual([...f.ambience.voices.values()].map(sound => f.mixer.tracks.get(sound).baseVolume), before.volumes);
    for (const sound of f.ambience.voices.values()) assert(sound.isPaused);
    assert(ui.isPlaying && !ui.isPaused); near(f.mixer.tracks.get(ui).baseVolume, 1, 'UI continues during world freeze');
    const frozenUi = f.mixer.elapsedMs, frozenWorld = f.mixer.worldElapsedMs;
    f.step(10000, { worldPaused: true, overview: true });
    assert.equal(f.mixer.elapsedMs, frozenUi); assert.equal(f.mixer.worldElapsedMs, frozenWorld);
    assert.equal(f.created.length, before.created);
    assert(f.mixer.paused && ui.isPaused);
    f.step(0, { worldPaused: true, overview: false });
    assert(!f.mixer.paused && ui.isPlaying);
    for (const sound of f.ambience.voices.values()) assert(sound.isPaused, 'closing M preserves world freeze');
    f.step(400, { worldPaused: false, scale: .25 });
    assert.equal(f.mixer.worldElapsedMs, frozenWorld + 100);
    assert.equal(f.created.length, before.created);
    for (const sound of f.ambience.voices.values()) assert(sound.isPlaying && sound.rate === .25);
  } finally { f.dispose(); }
});

check('first backend play refusal retries on same-region update', () => {
  const f = fixture({ rejectFirst: { cc0_rain_far: 1 } });
  try {
    f.ambience.setRegion('west');
    assert.equal(f.mixer.tracks.size, 2); assert(!f.ambience.voices.has('rainFar'));
    const rejected = f.created.find(sound => sound.key === 'cc0_rain_far');
    assert(rejected.dead && rejected.destroyCount === 1 && rejected.listenerCount('destroy') === 0);
    const seaDeadline = f.ambience.repeatAt.get('waves').at;
    f.ambience.setRegion('west'); assert.equal(f.mixer.tracks.size, 2);
    f.step(0); assert.equal(f.mixer.tracks.size, 3);
    assert.equal(category(f, 'rainFar').length, 1);
    assert.notEqual(f.ambience.voices.get('rainFar'), rejected);
    assert.equal(f.ambience.repeatAt.get('waves').at, seaDeadline);
    f.step(0); assert.equal(f.created.filter(s => s.key === 'cc0_rain_far').length, 2);
  } finally { f.dispose(); }
});

check('missing cache and full mixer recover without leaving the current region', () => {
  const f = fixture({ maxVoices: 3 });
  try {
    const foreign = f.mixer.playKey('fixture_foreign_loop', { bus: 'ui', loop: true });
    f.ambience.setRegion('west');
    assert.equal(f.mixer.tracks.size, 3); assert(!f.ambience.voices.has('waves'));
    f.mixer.stopSound(foreign); f.step(0);
    assert.equal(f.mixer.tracks.size, 3); assert(f.ambience.voices.has('waves'));
    assert.equal(f.ambience.repeatAt.get('waves').at, 2400);
  } finally { f.dispose(); }
  const late = fixture();
  try {
    late.decoded.delete('cc0_rain_far'); late.ambience.setRegion('west');
    assert(!late.ambience.voices.has('rainFar'));
    late.decoded.set('cc0_rain_far', { duration: 27 }); late.step(0);
    assert.equal(category(late, 'rainFar').length, 1);
  } finally { late.dispose(); }
});

check('full mixer keeps old sea tail and retries its original deadline', () => {
  const f = fixture({ maxVoices: 4 });
  try {
    f.ambience.setRegion('west'); const old = f.ambience.voices.get('waves');
    const foreign = f.mixer.playKey('fixture_foreign_loop', { bus: 'ui', loop: true });
    const originalDeadline = f.ambience.repeatAt.get('waves');
    f.step(2400);
    assert.equal(f.ambience.voices.get('waves'), old); assert(!old.dead);
    assert.deepEqual(f.ambience.repeatAt.get('waves'), originalDeadline);
    assert.equal(category(f, 'waves').length, 1);
    f.step(100); assert.deepEqual(f.ambience.repeatAt.get('waves'), originalDeadline);
    f.mixer.stopSound(foreign); f.step(0);
    assert.notEqual(f.ambience.voices.get('waves'), old);
    assert.equal(category(f, 'waves').length, 2);
    f.step(1600); assert(old.dead && !f.ambience.owned.has(old));
    assert.equal(category(f, 'waves').length, 1);
  } finally { f.dispose(); }
});

check('terrain core contract uses bounds center, deduplicates, and stays one-shot', () => {
  const f = fixture({ environment: WEATHER_DISABLED });
  try {
    f.ambience.setRegion('dock');
    const packet = terrainPacket({ x: NaN, y: Infinity });
    f.scene.events.emit('terrain-changed', packet);
    assert.equal(f.created.length, 1, 'one core event creates one sound');
    const track = category(f, 'structure')[0];
    assert.deepEqual(track.position, { x: 200, y: 90 }, 'unrelated optional x/y never replace bounds center');
    assert.equal(track.key, 'cc0_structure_sheet'); assert.equal(track.loop, false);
    assert.equal(track.clockDomain, 'world'); assert.equal(track.bus, 'ambience');
    near(track.pan, -.6, 'spatial pan derives from bounds center');
    f.scene.events.emit('terrain-changed', { ...packet, worldMs: 9999 });
    assert.equal(f.created.length, 1, 'retransmitted identical version/reason/bounds is deduplicated');
    f.step(80); f.scene.events.emit('terrain-changed', terrainPacket({ reason: 'repair', version: 2 }));
    assert.equal(f.created.length, 2, 'actual new repair creates its own one-shot');
    f.scene.events.emit('terrain-changed', terrainPacket({ reason: 'repair', version: 2 }));
    assert.equal(f.created.length, 2);
  } finally { f.dispose(); }
});

const invalidTerrain = [
  ['preview source', { source: 'preview' }], ['preview flag', { preview: true }],
  ['previewData flag', { previewData: true }], ['missing world time', { worldMs: undefined }],
  ['bad world time', { worldMs: NaN }], ['fractional version', { version: 1.5 }],
  ['negative version', { version: -1 }], ['unsupported reason', { reason: 'scan' }],
  ['missing bounds', { bounds: null }], ['short bounds', { bounds: [1, 2, 3] }],
  ['extra bounds', { bounds: [1, 2, 3, 4, 5] }], ['non-numeric bounds', { bounds: ['1', 2, 3, 4] }],
  ['non-finite x', { bounds: [Infinity, 0, 2, 3] }], ['non-finite y', { bounds: [0, NaN, 2, 3] }],
  ['zero width', { bounds: [0, 0, 0, 3] }], ['negative height', { bounds: [0, 0, 2, -3] }],
  ['derived center overflow', { bounds: [Number.MAX_VALUE, 0, Number.MAX_VALUE, 80] }]
];
for (const [name, extra] of invalidTerrain) check(`terrain rejects ${name}`, () => {
  const f = fixture({ environment: WEATHER_DISABLED });
  try {
    f.scene.events.emit('terrain-changed', terrainPacket(extra));
    assert.equal(f.created.length, 0, `${name} never reaches the sound backend`);
    assert.equal(f.mixer.tracks.size, 0); assert.equal(f.ambience.terrainSeen.size, 0);
  } finally { f.dispose(); }
});

check('explicit null disables default layers and structural cues', () => {
  const f = fixture({ environment: { ...WEATHER_DISABLED, structure: null } });
  try {
    f.ambience.setRegion('west'); f.step(10000);
    f.scene.events.emit('terrain-changed', terrainPacket());
    assert.equal(f.created.length, 0); assert.equal(f.mixer.tracks.size, 0);
    assert.equal(f.ambience.repeatAt.size, 0);
    assert.deepEqual(f.ambience.missing, ['rainFar', 'rainNear', 'waves', 'distantAlarm', 'electronicPrompt']);
  } finally { f.dispose(); }
  const single = fixture({ environment: { rainNear: null } });
  try {
    single.ambience.setRegion('west'); assert.equal(single.mixer.tracks.size, 2);
    assert(!single.ambience.voices.has('rainNear'));
    assert(single.ambience.voices.has('rainFar') && single.ambience.voices.has('waves'));
  } finally { single.dispose(); }
});

check('natural complete rebuilds without leaving stale ownership', () => {
  const f = fixture();
  try {
    f.ambience.setRegion('west'); const old = f.ambience.voices.get('waves');
    old.emit('complete');
    assert(old.dead && !f.ambience.owned.has(old) && !f.ambience.voices.has('waves'));
    f.step(0); assert(f.ambience.voices.has('waves'));
    assert.equal(category(f, 'waves').length, 1); assert.equal(f.ambience.owned.size, 3);
  } finally { f.dispose(); }
});

check('destroy removes only owned voices and exact listener additions', () => {
  const f = fixture({ installAmbience: false });
  const externalTerrain = () => {};
  f.scene.events.on('terrain-changed', externalTerrain);
  const before = Object.fromEntries(['update', 'terrain-changed', 'shutdown'].map(name => [name, f.scene.events.listeners(name)]));
  f.ambience = new RegionAmbience(f.scene);
  try {
    const foreign = f.mixer.playKey('fixture_foreign_loop', { bus: 'ui', loop: true });
    f.ambience.setRegion('west'); f.step(2400);
    f.scene.events.emit('terrain-changed', terrainPacket());
    const owned = [...f.ambience.owned]; assert.equal(owned.length, 5);
    f.ambience.destroy(); f.ambience.destroy();
    for (const sound of owned) assert(sound.dead && sound.destroyCount === 1 && sound.listenerCount('destroy') === 0);
    assert.equal(f.mixer.tracks.size, 1); assert(f.mixer.tracks.has(foreign) && !foreign.dead);
    assert.equal(f.ambience.voices.size, 0); assert.equal(f.ambience.owned.size, 0);
    assert.equal(f.ambience.repeatAt.size, 0); assert.equal(f.ambience.terrainSeen.size, 0);
    for (const name of Object.keys(before)) assert.deepEqual(f.scene.events.listeners(name), before[name]);
    const created = f.created.length;
    f.step(10000); f.scene.events.emit('terrain-changed', terrainPacket({ version: 10 }));
    assert.equal(f.created.length, created, 'destroyed adapter cannot create more voices');
    assert(foreign.isPlaying);
  } finally { f.dispose(); }
});

check('scene shutdown and R-style fresh instance carry no voices or deadlines', () => {
  const old = fixture(); old.ambience.setRegion('dock'); old.step(2400);
  old.scene.events.emit('terrain-changed', terrainPacket());
  old.scene.events.emit('shutdown');
  assert(old.mixer.destroyed && old.ambience.destroyed);
  assert.equal(old.mixer.tracks.size, 0); assert.equal(old.mixer.cooldowns.size, 0);
  assert.equal(old.ambience.repeatAt.size, 0); assert.equal(old.ambience.owned.size, 0);
  for (const name of ['update', 'terrain-changed', 'shutdown']) assert.equal(old.scene.events.listenerCount(name), 0);
  assert(old.created.every(sound => sound.dead));
  const createdBefore = old.created.length;
  old.step(10000); assert.equal(old.created.length, createdBefore);
  const fresh = fixture();
  try {
    assert.equal(fresh.ambience.repeatAt.size, 0); assert.equal(fresh.ambience.voices.size, 0);
    assert.equal(fresh.mixer.clockNow('world'), 0); assert.equal(fresh.mixer.clockNow('ui'), 0);
    fresh.ambience.setRegion('dock'); assert.equal(fresh.mixer.tracks.size, 3);
    assert.equal(fresh.ambience.repeatAt.get('waves').at, 2400, 'fresh deadline starts from the new clock');
    assert([...fresh.ambience.voices.values()].every(sound => !old.created.includes(sound)));
  } finally { fresh.dispose(); old.dispose(); }
});

if (failures.length) {
  for (const failure of failures) console.error(failure);
  console.error(`FAIL environment contract fixtures: ${failures.length} groups failed, ${checked} passed`);
  process.exitCode = 1;
} else {
  console.log(`PASS environment contract fixtures: ${checked} groups; defaults, decoded-duration crossfades, clocks, retry, terrain validation, ownership and fresh restart`);
  console.log('SCOPE: real RegionAmbience + UnifiedAudioSystem with in-memory SoundEventEmitter/cache contract; no decoded audio, real core producer, browser, audible-seam or gameplay acceptance.');
}
