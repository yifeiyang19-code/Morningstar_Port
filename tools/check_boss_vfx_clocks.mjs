import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import BossVfx, { VFX_LIMITS } from '../src/Systems/vfx/BossVfx.js';
import { COMBAT_ZOOM } from '../src/Systems/CombatView.js';
import UnifiedAudioSystem from '../src/Systems/audio/UnifiedAudioSystem.js';

// Read the actual immutable core implementation without copying it into this worktree.
// This exercises a manually enabled historical VFX library, not missile or visual approval.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORE_REF = 'f66fa982', EXPECTED_CORE = 'f66fa9828d7538d865c8575a7b09d2be39efdc2c';
const CLOCK_PATH = 'src/Systems/full-port/FullPortTime.js';
const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
const coreCommit = git(['rev-parse', CORE_REF + '^{commit}']).trim();
assert.equal(coreCommit, EXPECTED_CORE, 'The clock fixture must resolve to the pinned full core commit');
const clockSource = git(['show', coreCommit + ':' + CLOCK_PATH]);
assert.doesNotMatch(clockSource, /^\s*import\b/m, 'Pinned clock can be loaded directly without substituting dependencies');
const { default: FullPortTime, TIME_TUNING } = await import('data:text/javascript;base64,' + Buffer.from(clockSource).toString('base64'));
const visualPath = resolve(ROOT, 'src/Systems/vfx/BossVfx.js');
const visualSource = readFileSync(visualPath, 'utf8');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const provenance = { coreCommit, clockPath: CLOCK_PATH, clockSha256: sha256(clockSource), vfxSha256: sha256(visualSource), install: false };
console.log('Fixed real-clock provenance: ' + JSON.stringify(provenance));

globalThis.location = { search: '?missileVfxPreview=1' };
globalThis.Phaser = { BlendModes: { ADD: 1 } };
const near = (actual, expected, label = '') => assert(Math.abs(actual - expected) < 1e-7, label + ': ' + actual + ' != ' + expected);
let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed++; console.log('PASS: ' + name); }
  catch (error) { failures.push(name); console.error('FAIL: ' + name + '\n' + error.stack); }
}

class Sprite {
  constructor(x = 0, y = 0, texture = '', frame = 0) {
    Object.assign(this, { active: true, visible: true, x, y, texture, frame, alpha: 1, destroyCount: 0 });
  }
  setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; }
  setDepth(depth) { this.depth = depth; return this; }
  setAlpha(alpha) { this.alpha = alpha; return this; }
  setBlendMode(mode) { this.blendMode = mode; return this; }
  setVisible(visible) { this.visible = visible; return this; }
  setFrame(frame) { this.frame = frame; return this; }
  setTexture(texture, frame = this.frame) { this.texture = texture; this.frame = frame; return this; }
  setPosition(x, y) { this.x = x; this.y = y; return this; }
  setDisplaySize(width, height) { this.displayWidth = width; this.displayHeight = height; return this; }
  setTint(tint) { this.tint = tint; return this; }
  setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; }
  setText(text) { this.text = text; return this; }
  destroy() { this.active = false; this.destroyCount++; }
}
function fixture({ clocks = true, scale = 1, encounterAt = 0 } = {}) {
  const visuals = [], adapters = [], forbiddenCalls = [], ignoredByUi = [];
  const forbid = name => (...args) => { forbiddenCalls.push({ name, args }); throw new Error('Forbidden scene/native scheduling: ' + name); };
  const add = (x, y, texture, frame) => { const sprite = new Sprite(x, y, texture, frame); visuals.push(sprite); return sprite; };
  const camera = { zoom: COMBAT_ZOOM, width: 1920, height: 1080, setZoom(zoom) { this.zoom = zoom; return this; } };
  const scene = {
    events: new EventEmitter(), game: { events: new EventEmitter() },
    add: { sprite: add, image: add, text: add }, cameras: { main: camera },
    uiCamera: { ignore: sprite => ignoredByUi.push(sprite) },
    time: { now: 0, _active: [], _pendingInsertion: [], addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') },
    tweens: { getTweens: () => [], add: forbid('tweens.add') },
    player: { body: { center: { x: 400, y: 500 }, width: 34, height: 70 } },
    boss: { body: { center: { x: 100, y: 300 }, top: 130, height: 325, width: 100 } },
    encounter: { clock: encounterAt, pressure: { skills: { action: null } } },
    cache: { audio: { exists: () => false } },
    sys: { isActive: () => true, isPaused: () => false, pause: forbid('sys.pause'), resume: forbid('sys.resume') }
  };
  const clock = clocks ? new FullPortTime(scene, { install: false }) : null;
  clock?.setWorldScale(scale);
  const newVfx = () => { const visual = new BossVfx(scene); adapters.push(visual); return visual; };
  const vfx = newVfx();
  function advance(delta, { postupdate = true, render = false, syncEncounter = true } = {}) {
    assert(delta >= 0 && delta <= TIME_TUNING.maxFrameMs, 'Use real frames within the production simulation cap');
    scene.time.now += delta;
    if (clock) {
      clock.advance(scene.time.now, delta);
      if (syncEncounter) scene.encounter.clock = clock.worldNow;
    }
    if (postupdate) scene.events.emit('postupdate', scene.time.now, delta);
    if (render) scene.game.events.emit('postrender');
  }
  function advanceUi(total, options) {
    while (total > 0) { const delta = Math.min(TIME_TUNING.maxFrameMs, total); advance(delta, options); total -= delta; }
  }
  function finish() {
    for (const adapter of adapters) adapter.destroy();
    assert.equal(scene.events.listenerCount('postupdate'), 0, 'No VFX update handlers after teardown');
    assert.equal(scene.game.events.listenerCount('postrender'), 0, 'No VFX white-flash render handlers after teardown');
    assert(visuals.every(sprite => !sprite.active), 'Every owned fake visual is released');
    assert.deepEqual(forbiddenCalls, [], 'No scene suspension or native timer/tween substitution');
  }
  return { scene, clock, vfx, newVfx, visuals, ignoredByUi, camera, advance, advanceUi, finish, forbiddenCalls };
}
const position = sprite => [sprite.x, sprite.y];

check('pinned real FullPortTime class is used with install:false and the actual0.20/50ms tuning', () => {
  assert.equal(typeof FullPortTime, 'function');
  assert.equal(TIME_TUNING.bulletScale, .20); assert.equal(TIME_TUNING.maxFrameMs, 50);
  const f = fixture();
  assert(f.clock instanceof FullPortTime); assert.equal(f.scene.clocks, f.clock);
  assert.equal(f.scene.events.listenerCount('preupdate'), 0, 'Native scene clock installation is deliberately excluded');
  f.advance(50); near(f.clock.uiNow, 50); near(f.clock.worldNow, 50); near(f.vfx.now, 50); f.finish();
});

check('BossVfx source cannot suspend Scene or use wall-clock/native scheduling for hitstop', () => {
  assert.doesNotMatch(visualSource, /\bsetTimeout\s*\(|\bsetInterval\s*\(/);
  assert.doesNotMatch(visualSource, /\.sys\s*\.\s*(?:pause|resume)\s*\(|\.scene\s*\.\s*(?:pause|resume)\s*\(/);
  assert.doesNotMatch(visualSource, /\.time\s*\.\s*(?:delayedCall|addEvent)\s*\(/);
  assert.equal(VFX_LIMITS.hitstop, 80); assert.equal(VFX_LIMITS.rebound, 150); assert.equal(VFX_LIMITS.zoom, 1.02);
});

check('UI1000ms/world200ms/VFX200ms at0.20 scales sprite frames,opacity,velocity and lifetime by world age', () => {
  const f = fixture({ scale: .20 });
  const moving = f.vfx.spawn('smoke', 100, 200, { life: 350, vx: 120, vy: -60, castId: 'moving' });
  const nativeLife = f.vfx.spawn('smoke', 400, 500, { castId: 'native-life' });
  near(nativeLife.life, 500, 'Six real smoke frames at12fps');
  f.advanceUi(1000);
  near(f.clock.uiNow, 1000); near(f.clock.worldNow, 200); near(f.vfx.now, 200);
  assert(moving.sprite.active && nativeLife.sprite.active, 'Neither sprite can expire by raw UI1000ms');
  assert.equal(moving.sprite.frame, 2); assert.equal(nativeLife.sprite.frame, 2);
  near(moving.sprite.x, 124); near(moving.sprite.y, 188); near(moving.sprite.alpha, .6);
  f.advanceUi(750); near(f.clock.uiNow, 1750); near(f.clock.worldNow, 350);
  assert(!moving.sprite.active && nativeLife.sprite.active, '350ms custom lifetime expires at world350ms');
  f.advanceUi(750); near(f.clock.worldNow, 500); assert(!nativeLife.sprite.active);
  assert.equal(f.vfx.effects.length, 0); assert.equal(f.vfx.budgets.size, 0); f.finish();
});

check('real80ms hitstop keeps UI/timers live,freezes world sprites and expires exactly at its UI deadline', () => {
  const f = fixture();
  const worldTimer = { timeScale: 1, paused: false }, uiTimer = { timeScale: 1, paused: false };
  f.scene.time._active.push(worldTimer, uiTimer); f.clock.register(uiTimer, { domain: 'ui' });
  const fx = f.vfx.spawn('dust', 10, 20, { life: 400, vx: 100, vy: -50 });
  f.vfx.accent();
  assert.equal(f.clock.pauses.get(f.vfx.hitstopReason), 80); assert.equal(f.vfx.metrics.hitstops, 1); assert.equal(f.vfx.metrics.hitstopUnavailable, 0);
  f.advance(50); near(f.clock.uiNow, 50); near(f.clock.worldNow, 0); near(f.vfx.now, 0);
  assert.deepEqual(position(fx.sprite), [10, 20]); assert.equal(fx.sprite.frame, 0);
  assert.equal(worldTimer.timeScale, 0); assert(worldTimer.paused); assert.equal(uiTimer.timeScale, 1); assert(!uiTimer.paused);
  f.advance(29); near(f.clock.uiNow, 79); near(f.clock.worldNow, 0); assert(f.clock.pauses.has(f.vfx.hitstopReason));
  f.advance(1); near(f.clock.uiNow, 80); near(f.clock.worldNow, 0); assert(!f.clock.pauses.has(f.vfx.hitstopReason)); assert.equal(f.clock.worldScale, 1);
  f.advance(20); near(f.clock.uiNow, 100); near(f.clock.worldNow, 20); near(f.vfx.now, 20);
  near(fx.sprite.x, 12); near(fx.sprite.y, 19); assert.equal(worldTimer.timeScale, 1); assert(!worldTimer.paused);
  f.finish();
});

check('white flash survives until one actual postrender event then is destroyed once even during world hitstop', () => {
  const f = fixture(); f.vfx.accent();
  const flash = f.visuals.find(sprite => sprite.texture === 'vfx-white');
  assert(flash?.active); assert.equal(flash.alpha, VFX_LIMITS.flashAlpha); assert(f.ignoredByUi.includes(flash));
  assert.equal(f.scene.game.events.listenerCount('postrender'), 1);
  f.advance(16); assert(flash.active); near(f.clock.worldNow, 0);
  f.scene.game.events.emit('postrender'); assert(!flash.active); assert.equal(flash.destroyCount, 1);
  assert.equal(f.scene.game.events.listenerCount('postrender'), 0); assert(f.clock.worldPaused);
  f.scene.game.events.emit('postrender'); assert.equal(flash.destroyCount, 1); f.finish();
});

check('+2% zoom rebounds over150 world ms rather than150 UI ms after80ms hitstop under0.20 slow motion', () => {
  const f = fixture({ scale: .20 }); f.vfx.accent();
  near(f.camera.zoom, COMBAT_ZOOM * 1.02); f.advanceUi(80); near(f.clock.worldNow, 0);
  near(f.camera.zoom, COMBAT_ZOOM * 1.02);
  f.advanceUi(375); near(f.clock.uiNow, 455); near(f.clock.worldNow, 75);
  near(f.camera.zoom, COMBAT_ZOOM * 1.005, 'World75ms half-rebound');
  assert(f.vfx.zoomBase !== undefined, 'UI455ms cannot complete a world150ms rebound');
  f.advanceUi(375); near(f.clock.uiNow, 830); near(f.clock.worldNow, 150); near(f.camera.zoom, COMBAT_ZOOM);
  assert.equal(f.vfx.zoomBase, undefined); f.finish();
});

check('spawn/play between world preupdate and VFX postupdate use current world birth,frame0 and no prebirth motion', () => {
  const f = fixture(); f.advance(20, { postupdate: false });
  near(f.clock.worldNow, 20); near(f.vfx.now, 0, 'No postupdate has occurred yet');
  const fx = f.vfx.spawn('dust', 10, 20, { life: 12, vx: 120, vy: -60, castId: 'birth' });
  const missile = { sprite: new Sprite(), x: 100, y: 200, angle: 0, travel: 0 };
  f.vfx.play('missile.launch', { castId: 'play-birth', x: 100, y: 200, missile });
  near(fx.at, 20); near(f.vfx.missiles.get(missile).at, 20);
  const muzzle = f.vfx.effects.find(effect => effect.name === 'muzzle'); near(muzzle.at, 20);
  f.scene.events.emit('postupdate', f.clock.uiNow, 20);
  assert(fx.sprite.active, 'A12ms sprite created at world20 must not already expire');
  assert.equal(fx.sprite.frame, 0); assert.equal(muzzle.sprite.frame, 0); assert.deepEqual(position(fx.sprite), [10, 20]);
  f.advance(10); near(fx.sprite.x, 11.2); near(fx.sprite.y, 19.4); assert(fx.sprite.active);
  f.advance(2); assert(!fx.sprite.active, 'Lifetime starts at actual world birth'); f.finish();
});

check('a delayed sprite crossing its reveal boundary moves only time since birth,then each following world delta', () => {
  const f = fixture(); f.advance(20);
  const fx = f.vfx.spawn('dust', 0, 0, { delay: 70, life: 1000, vx: 100, vy: -50, gravity: 200 });
  near(fx.at, 90); assert(!fx.sprite.visible);
  f.advanceUi(60); near(f.clock.worldNow, 80); assert(!fx.sprite.visible); assert.deepEqual(position(fx.sprite), [0, 0]); near(fx.vy, -50);
  f.advance(20); near(f.clock.worldNow, 100); assert(fx.sprite.visible); assert.equal(fx.sprite.frame, 0);
  near(fx.sprite.x, 1, 'Only10ms since world90 birth'); near(fx.vy, -48); near(fx.sprite.y, -.48);
  f.advance(20); near(fx.sprite.x, 3); near(fx.vy, -44); near(fx.sprite.y, -1.36); f.finish();
});

check('two instances own independent pause deadlines and destroying either preserves sibling plus M/modal pauses', () => {
  const f = fixture(), second = f.newVfx();
  const firstFx = f.vfx.spawn('dust', 0, 0), secondFx = second.spawn('dust', 20, 30);
  f.vfx.accent(); f.advance(30); second.accent();
  assert.notEqual(f.vfx.hitstopReason, second.hitstopReason);
  assert.equal(f.clock.pauses.get(f.vfx.hitstopReason), 80); assert.equal(f.clock.pauses.get(second.hitstopReason), 110);
  f.clock.pause('M:overview'); f.clock.pause('modal:console');
  f.vfx.destroy(); assert(!firstFx.sprite.active); assert(secondFx.sprite.active);
  assert(!f.clock.pauses.has(f.vfx.hitstopReason)); assert.equal(f.clock.pauses.get(second.hitstopReason), 110);
  assert(f.clock.pauses.has('M:overview') && f.clock.pauses.has('modal:console'));
  assert.equal(f.scene.events.listenerCount('postupdate'), 1); assert.equal(f.scene.game.events.listenerCount('postrender'), 1);
  assert.equal(second.metrics.hitstops, 1); assert.equal(second.metrics.hitstopUnavailable, 0);
  f.advance(40); near(f.clock.uiNow, 70); near(f.clock.worldNow, 0); assert(secondFx.sprite.active);
  second.destroy(); assert(!secondFx.sprite.active); assert(!f.clock.pauses.has(second.hitstopReason));
  assert.deepEqual([...f.clock.pauses.keys()], ['M:overview', 'modal:console']);
  f.clock.resume('M:overview'); f.advance(20); near(f.clock.worldNow, 0); assert(f.clock.worldPaused);
  f.clock.resume('modal:console'); f.advance(20); near(f.clock.worldNow, 20); f.finish();
});

check('finite hitstop expiry and scene shutdown cannot release another indefinite pause or lose0.20 target scale', () => {
  const f = fixture({ scale: .20 }); f.vfx.accent(); f.clock.pause('modal:held');
  f.advanceUi(100); near(f.clock.uiNow, 100); near(f.clock.worldNow, 0);
  assert(!f.clock.pauses.has(f.vfx.hitstopReason)); assert(f.clock.pauses.has('modal:held'));
  f.scene.events.emit('shutdown'); assert(f.vfx.dead); assert(f.clock.pauses.has('modal:held')); assert.equal(f.clock.worldScale, 0);
  f.clock.resume('modal:held'); assert.equal(f.clock.worldScale, .20);
  f.advance(50); near(f.clock.worldNow, 10); f.finish();
});

check('clocks.worldNow takes priority over stale encounter clock and raw postupdate UI arguments', () => {
  const f = fixture({ scale: .20 }); f.scene.encounter.clock = 9999;
  const fx = f.vfx.spawn('dust', 0, 0, { life: 100, vx: 100 }); near(fx.at, 0);
  f.advance(50, { postupdate: false, syncEncounter: false });
  f.scene.events.emit('postupdate', 50000, 1000);
  near(f.vfx.now, 10); near(fx.sprite.x, 1); assert.equal(fx.sprite.frame, 0); assert(fx.sprite.active); f.finish();
});

check('missile visual animation consumes current world clock rather than raw UI elapsed time', () => {
  const f = fixture({ scale: .20 });
  const missile = { sprite: new Sprite(), x: 100, y: 200, angle: 0, travel: 0 };
  f.vfx.play('missile.launch', { castId: 'flight-clock', x: 100, y: 200, missile });
  f.advanceUi(150); f.vfx.play('missile.flight', { castId: 'flight-clock', missile, range: 1800 });
  const visual = f.vfx.missiles.get(missile); near(f.vfx.now, 30);
  assert.equal(visual.sprite.texture, 'vfx-missile-0', 'World30ms phase0,not raw UI150ms phase3');
  f.clock.pause('M:flight'); const before = { texture: visual.sprite.texture, frame: visual.sprite.frame, position: position(visual.sprite) };
  f.advanceUi(100); f.vfx.play('missile.flight', { castId: 'flight-clock', missile, range: 1800 });
  assert.deepEqual({ texture: visual.sprite.texture, frame: visual.sprite.frame, position: position(visual.sprite) }, before);
  f.clock.resume('M:flight'); f.advanceUi(100); f.vfx.play('missile.flight', { castId: 'flight-clock', missile, range: 1800 });
  near(f.vfx.now, 50); assert.equal(visual.sprite.texture, 'vfx-missile-1'); f.finish();
});

check('historical encounter.clock freezes/advances without clocks,and unavailable hitstop never suspends Scene', () => {
  const f = fixture({ clocks: false, encounterAt: 500 });
  const fx = f.vfx.spawn('dust', 10, 20, { life: 100, vx: 100, vy: -40 }); near(fx.at, 500);
  f.advanceUi(1000); near(f.scene.time.now, 1000); near(f.vfx.now, 500);
  assert.deepEqual(position(fx.sprite), [10, 20]); assert.equal(fx.sprite.frame, 0); assert(fx.sprite.active);
  f.scene.encounter.clock = 525; f.advance(50); near(f.vfx.now, 525); near(fx.sprite.x, 12.5); near(fx.sprite.y, 19);
  f.vfx.accent(); assert.equal(f.vfx.metrics.hitstopUnavailable, 1); assert.equal(f.vfx.metrics.hitstops, 0);
  assert.equal(f.scene.sys.isActive(), true); assert.equal(f.scene.sys.isPaused(), false);
  near(f.camera.zoom, COMBAT_ZOOM * 1.02); f.scene.game.events.emit('postrender');
  f.advanceUi(250); near(f.vfx.now, 525); near(fx.sprite.x, 12.5); near(f.camera.zoom, COMBAT_ZOOM * 1.02);
  f.scene.encounter.clock = 600; f.advance(50); assert(!fx.sprite.active); near(f.vfx.now, 600);
  f.scene.encounter.clock = 675; f.advance(50); near(f.camera.zoom, COMBAT_ZOOM); f.finish();
});


// Candidate-library accents must obey the actual shared mixer rather than a
// duplicated VFX volume implementation. Only the Phaser output device is mocked.
function audioFixture(overrides = {}) {
  const f = fixture(), voices = [];
  f.scene.cache.audio.exists = () => true;
  f.scene.sound = {
    play() { throw Error('VFX may not bypass the unified mixer through SoundManager.play'); },
    add(key, options) {
      const sound = new EventEmitter();
      Object.assign(sound, { key, options, volume: options.volume, pan: 0, playing: false, paused: false, destroyed: false,
        play() { this.playing = true; return true; }, setVolume(v) { this.volume = v; }, setPan(v) { this.pan = v; },
        pause() { this.paused = true; }, resume() { this.paused = false; }, stop() { this.playing = false; },
        destroy() { assert(!this.destroyed); this.destroyed = true; this.emit('destroy'); }
      });
      voices.push(sound); return sound;
    }
  };
  const audio = new UnifiedAudioSystem(f.scene, overrides); f.scene.audioSystem = audio;
  const impact = (point = { x: 1200, y: 600 }) => f.vfx.play('missile.impact', { castId: 'audio-candidate', ...point });
  const finish = () => { audio.destroy(); f.finish(); assert.equal(audio.tracks.size, 0); assert(voices.every(s => s.destroyed)); };
  return { ...f, audio, voices, impact, finish };
}
check('candidate impact uses actual shared sfx mixer with original two gains and the true impact source', () => {
  const f = audioFixture(); const point = { x: 1200, y: 600 }; f.impact(point);
  const tracks = [...f.audio.tracks.values()]; assert.equal(tracks.length, 2);
  assert.deepEqual(tracks.map(t => [t.key, t.bus, t.baseVolume]), [['drone_bomb_explosion_clean', 'sfx', .24], ['tumie_aftershock_clean', 'sfx', .1]]);
  for (const t of tracks) { assert.deepEqual(t.position, point); assert(t.outputVolume > 0 && t.outputVolume < t.baseVolume); }
  assert.equal(f.voices.length, 2); f.finish();
});
check('master and sfx mute actually silence both existing candidate accents without a raw-play fallback', () => {
  for (const options of [{ masterVolume: 0 }, { busVolumes: { sfx: 0 } }]) {
    const f = audioFixture(options); f.impact(); assert.equal(f.voices.length, 2); assert(f.voices.every(s => s.volume === 0)); f.finish();
  }
});
check('shared mixer pause freezes existing candidate voices and rejects new impact accents until resume', () => {
  const f = audioFixture(); f.impact(); f.audio.setPaused(true); assert(f.voices.every(s => s.paused));
  f.advanceUi(600, { render: true }); f.impact(); assert.equal(f.voices.length, 2, 'Paused mixer cannot be bypassed by a new visual accent');
  // The second real visual accent owns another80ms world hitstop even while
  // manual audio pause rejects its voices. Let that independent owner expire
  // before expecting manual resume to restore world-domain transport.
  assert(f.clock.worldPaused, 'The second impact really owns a fresh world hitstop');
  f.advanceUi(VFX_LIMITS.hitstop, { render: true });
  assert.equal(f.clock.worldPaused, false, 'The real clock releases its own finite hitstop');
  assert.equal(f.clock.worldDelta, 0, 'The expiry frame itself advanced no world time');
  f.advance(1, { render: true });
  assert(f.clock.worldDelta > 0, 'Transport resumes only after a real positive world frame');
  f.audio.update(1);
  assert(f.voices.every(s => s.paused), 'Hitstop expiry must not release manual audio pause');
  f.audio.setPaused(false); assert(f.voices.every(s => !s.paused)); f.finish();
});
check('real shared per-category voice limit applies after the unchanged450ms VFX impact cadence', () => {
  const f = audioFixture({ maxConcurrent: 1 }); f.impact(); assert.equal(f.voices.length, 2);
  f.advanceUi(600, { render: true }); f.audio.update(600); assert(f.vfx.now >= 450); f.impact();
  assert.equal(f.vfx.metrics.flashes, 2, 'Second visual accent really ran after450 world ms');
  assert.equal(f.voices.length, 2, 'Mixer rejection cannot fall back to direct playback'); f.finish();
});
check('candidate accents share mixer shutdown ownership and cannot start after shutdown', () => {
  const f = audioFixture(); f.impact(); f.scene.events.emit('shutdown');
  assert(f.audio.destroyed && f.vfx.dead); assert.equal(f.audio.tracks.size, 0); assert(f.voices.every(s => s.destroyed && !s.playing));
  f.vfx.sound('drone_bomb_explosion_clean', .24, { x: 1200, y: 600 }); assert.equal(f.voices.length, 2); f.finish();
});
check('missing shared mixer or missing decoded audio never falls back to the Phaser sound entrance', () => {
  const f = audioFixture(); delete f.scene.audioSystem; f.impact(); assert.equal(f.voices.length, 0); f.finish();
  const missing = audioFixture(); missing.scene.cache.audio.exists = () => false; missing.impact(); assert.equal(missing.voices.length, 0); missing.finish();
});

assert.equal(sha256(readFileSync(visualPath, 'utf8')), provenance.vfxSha256, 'Runtime remained unchanged during all tests');
assert.equal(sha256(git(['show', coreCommit + ':' + CLOCK_PATH])), provenance.clockSha256, 'Pinned core clock source remains exact');
console.log('\nBossVfx real-clock regression: ' + passed + ' PASS, ' + failures.length + ' FAIL; core ' + coreCommit + '; no browser or skill edits,manual candidate-library scope only.');
if (failures.length) process.exitCode = 1;