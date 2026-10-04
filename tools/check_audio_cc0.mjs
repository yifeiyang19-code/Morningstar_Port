import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { LICENSED_AUDIO, resolveLicensedAudioKey } from '../src/Systems/audio/LicensedAudioCatalog.js';
import { AUDIO_MANIFEST, loadDeadPortSfx } from '../src/AudioKeys.js';
import UnifiedAudioSystem, { DUCK_GAIN } from '../src/Systems/audio/UnifiedAudioSystem.js';
import AudioCueManager from '../src/Managers/AudioCueManager.js';
import PortAudioDirector from '../src/Systems/audio/PortAudioDirector.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import { COMBAT_ZOOM } from '../src/Systems/CombatView.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => fs.readFileSync(path.join(root, file));
const json = file => JSON.parse(read(file).toString('utf8'));
const baseline = JSON.parse(execFileSync('git', ['show', '516af26:assets/audio/audio-analysis.json'], {
  cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
}));
assert.equal(baseline.files.length, 40, 'fixed pre-CC0 baseline includes all 40 existing media files');
const previousAnalysis = json('assets/audio/audio-analysis.json');
for (const original of baseline.files) {
  assert.equal(sha(read(original.file)), original.sha256, `existing media preserved: ${original.file}`);
  assert.equal(previousAnalysis.files.find(row => row.file === original.file)?.sha256, original.sha256,
    `existing report cannot re-baseline a changed sound: ${original.file}`);
}

const expectedKeys = ['cc0_warning_lock', 'cc0_warning_loop', 'cc0_player_hurt',
  'cc0_parry_metal', 'cc0_ui_confirm', 'cc0_ui_error'];
const firstSlice = LICENSED_AUDIO.filter(row => expectedKeys.includes(row.key));
assert.deepEqual(firstSlice.map(row => row.key).sort(), [...expectedKeys].sort(),
  'the original six-piece slice remains complete, without including later catalog entries');
const analysis = json('assets/audio/cc0-analysis.json');
const licenseRegister = read('assets/audio/LICENSES.md').toString('utf8');
assert.equal(analysis.files.filter(row => firstSlice.some(item => item.file === row.file)).length, 6,
  'the original six-piece slice retains all decoded measurements');
assert.equal(analysis.files.length, LICENSED_AUDIO.length, 'all-source measurement count follows the full licensed catalog');
assert.deepEqual(analysis.files.map(row => row.file).sort(), LICENSED_AUDIO.map(row => row.file).sort(),
  'all-source measurements cover every catalog entry exactly once; unmeasured later entries still fail');
for (const item of firstSlice) {
  for (const field of ['key', 'file', 'category', 'bus', 'sourcePage', 'sourceZipUrl',
    'originalPath', 'sha256', 'licenseFile', 'licenseSha256', 'sourceZipSha256']) {
    assert.equal(typeof item[field], 'string', `${item.key} provenance field ${field}`);
    assert(item[field].length > 0);
  }
  assert(['warning', 'sfx', 'ui'].includes(item.bus));
  for (const hash of ['sha256', 'licenseSha256', 'sourceZipSha256']) {
    assert.match(item[hash], /^[0-9a-f]{64}$/i, `${item.key} SHA-256 ${hash}`);
  }
  for (const field of ['sourcePage', 'sourceZipUrl']) {
    const source = new URL(item[field]);
    assert.equal(source.protocol, 'https:');
    assert.equal(source.hostname.replace(/^www\./, ''), 'kenney.nl', `${item.key} official source provenance`);
  }
  assert.match(item.originalPath, /\.(ogg|wav|mp3)$/i);
  const media = read(item.file), licenseBytes = read(item.licenseFile);
  assert.equal(sha(media), item.sha256, `${item.key} delivered source bytes`);
  assert.equal(sha(licenseBytes), item.licenseSha256, `${item.key} unmodified package license bytes`);
  const license = licenseBytes.toString('utf8');
  assert.match(license, /Kenney/i, `${item.key} package creator evidence`);
  assert.match(license, /CC0|Creative Commons Zero|publicdomain\/zero\/1\.0/i,
    `${item.key} explicit CC0 evidence, including commercial use under CC0`);
  assert.match(license, /commercial projects/i, `${item.key} official package explicitly permits commercial use`);
  assert(licenseRegister.includes(item.file), `${item.key} registered license row`);
  assert(licenseRegister.includes(item.sourcePage), `${item.key} registered official evidence link`);
  assert(licenseRegister.includes(item.licenseFile), `${item.key} registered local license evidence`);
  const measurement = analysis.files.find(row => row.file === item.file);
  assert(measurement, `${item.key} measurement coverage`);
  assert.equal(measurement.sha256, item.sha256);
  assert.equal(measurement.bytes, media.length);
  assert.equal(measurement.sampleRateHz, 48000, 'analysis uses decoded 48kHz, regardless of original codec/rate');
  assert(measurement.decodedDurationSeconds > 0);
  assert(Number.isFinite(measurement.samplePeakDbfs));
  assert(Number.isFinite(measurement.integratedLufs));
  assert(measurement.estimatedTruePeakDbtp >= measurement.samplePeakDbfs - 0.01);
  const preload = AUDIO_MANIFEST.find(row => row.key === item.key);
  assert(preload, `${item.key} preloaded`);
  assert.equal(preload.path, item.file);
}
assert.equal(new Set(AUDIO_MANIFEST.map(row => row.key)).size, AUDIO_MANIFEST.length, 'no preload-key collisions');
const loaded = [];
loadDeadPortSfx({ load: { audio: (key, file) => loaded.push({ key, file }) } });
for (const item of firstSlice) assert(loaded.some(row => row.key === item.key && row.file === item.file));

const aliases = {
  drone_locking_beep_clean: 'cc0_warning_lock',
  drone_locking_beep_loop_clean: 'cc0_warning_loop',
  player_hurt_clean: 'cc0_player_hurt'
};
for (const [logical, asset] of Object.entries(aliases)) {
  assert.equal(resolveLicensedAudioKey(logical), asset);
  assert.equal(resolveLicensedAudioKey(logical, 'parry'), asset);
}
assert.equal(resolveLicensedAudioKey('tree_barrier_raise_clean', 'parry'), 'cc0_parry_metal');
for (const context of [undefined, null, 'tree', 'cast', 'Parry', 'parry-success']) {
  assert.equal(resolveLicensedAudioKey('tree_barrier_raise_clean', context), 'tree_barrier_raise_clean',
    `only the exact parry cue context is substituted: ${String(context)}`);
}
for (const key of ['anchor-gb-metal', 'laser_charge_clean', 'boss_core_shutdown_clean', 'unknown-key']) {
  assert.equal(resolveLicensedAudioKey(key, 'parry'), key, 'approved/unrelated sounds remain intact');
}

class Voice extends EventEmitter {
  constructor(key, config) { super(); Object.assign(this, config); this.assetKey = key; }
  play(options = {}) { this.seek = options.seek || 0; this.isPlaying = true; this.isPaused = false; return true; }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPaused = true; this.isPlaying = false; }
  resume() { this.isPaused = false; this.isPlaying = true; }
  stop() { this.isPlaying = false; }
  destroy() { this.dead = true; this.emit('destroy'); }
}
function fixture() {
  const checked = [], added = [], voices = [];
  const keys = new Set([...AUDIO_MANIFEST.map(row => row.key), 'anchor-gb-metal', 'bgm_boss_main']);
  // Mapped legacy assets intentionally are unavailable: the mixer must query
  // and play the licensed physical key while preserving logical identity.
  for (const logical of Object.keys(aliases)) keys.delete(logical);
  const scene = {
    events: new EventEmitter(), registry: { get: () => ({ audio: { masterVolume: 0.35 } }) },
    cache: { audio: { exists(key) { checked.push(key); return keys.has(key); } } },
    sound: { add(key, config) { added.push(key); const voice = new Voice(key, config); voices.push(voice); return voice; } },
    clocks: { uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false },
    cameras: { main: { width: 1920, height: 1080, zoom: COMBAT_ZOOM } }
  };
  const mixer = new UnifiedAudioSystem(scene);
  scene.audioSystem = mixer;
  function step(uiMs, scale = scene.clocks.worldScale, paused = false) {
    Object.assign(scene.clocks, { uiDelta: uiMs, worldDelta: paused ? 0 : uiMs * scale,
      worldScale: scale, worldPaused: paused });
    scene.events.emit('update', uiMs, uiMs);
  }
  return { scene, mixer, checked, added, voices, step };
}

// Scalar gain-sum model using measured single-channel peaks and the mixer's default ceiling.
// StereoPanner can combine stereo L/R; this model excludes unmeasured StereoPanner
// channel summation, resampling and postprocessing. It is not a final-output guarantee.
const allMeasuredFiles = [...previousAnalysis.files, ...analysis.files];
assert.equal(allMeasuredFiles.length, baseline.files.length + LICENSED_AUDIO.length,
  'all-source model includes the original 40 and every currently licensed measured source');
const peakMeasurements = allMeasuredFiles.flatMap(file => ['samplePeakDbfs', 'estimatedTruePeakDbtp']
  .map(metric => {
    assert(Number.isFinite(file[metric]), `finite source peak ${metric}: ${file.file}`);
    return { file: file.file, metric, db: file[metric] };
  }));
const highestPeak = peakMeasurements.reduce((highest, entry) => entry.db > highest.db ? entry : highest);
const maxSourceAmplitude = 10 ** (highestPeak.db / 20);
const defaultScene = {
  events: new EventEmitter(), cache: { audio: { exists: () => true } },
  sound: { add: (key, config) => new Voice(key, config) }
};
const defaultMixer = new UnifiedAudioSystem(defaultScene);
assert.equal(defaultMixer.headroom, 0.8, 'default output gain ceiling must retain its reserved headroom');
for (let i = 0; i < 8; i++) {
  assert(defaultMixer.playKey(`default-headroom-${i}`, {
    bus: 'sfx', category: `default-headroom-${i}`, volume: 1, cooldownMs: 0
  }));
}
const defaultGainSum = [...defaultMixer.tracks.values()].reduce((sum, track) => sum + track.outputVolume, 0);
assert(defaultGainSum > 0, 'the default mixer stress fixture actually produces output');
assert(Math.abs(defaultGainSum - defaultMixer.headroom) < 1e-12,
  'simultaneous default voices saturate the real gain ceiling, without replacing the existing fixtures');
const measuredPeakBound = defaultMixer.headroom * maxSourceAmplitude;
assert(measuredPeakBound < 1, 'default gain ceiling times the largest measured source amplitude stays below full scale');
assert(defaultGainSum * maxSourceAmplitude < 1, 'actual default mixed gains satisfy the same measured-source bound');
const measuredMarginDb = -20 * Math.log10(measuredPeakBound);
defaultMixer.destroy();
assert.equal(defaultScene.events.listenerCount('update'), 0);

const { scene, mixer, checked, added, voices, step } = fixture();
const warning = mixer.playKey('drone_locking_beep_clean', { cooldownMs: 100, maxConcurrent: 1, rate: 1.2, detune: 50 });
assert(warning, 'physical-only cache supports the logical warning entry');
const warningTrack = mixer.tracks.get(warning);
assert.equal(warningTrack.key, 'drone_locking_beep_clean');
assert.equal(warningTrack.assetKey, 'cc0_warning_lock');
assert.equal(warningTrack.bus, 'warning');
assert.equal(warningTrack.category, 'drone_locking_beep_clean');
assert.equal(warningTrack.clockDomain, 'world');
assert.equal(warning.assetKey, 'cc0_warning_lock');
assert(Math.abs(warning.rate - 0.24) < 1e-12); assert.equal(warning.detune, 50);
assert.equal(mixer.playKey('drone_locking_beep_clean', { cooldownMs: 0, maxConcurrent: 1 }), null,
  'licensed alias does not split the original same-class concurrency identity');
mixer.stopSound(warning);
step(495);
assert.equal(mixer.playKey('drone_locking_beep_clean', { cooldownMs: 100 }), null,
  'licensed alias keeps its world-time cooldown after the previous voice stops');
step(5);
assert(mixer.playKey('drone_locking_beep_clean', { cooldownMs: 100 }));
assert(mixer.cooldowns.has('world:drone_locking_beep_clean'));
assert(!mixer.cooldowns.has('world:cc0_warning_lock'));
const explicit = mixer.playKey('drone_locking_beep_clean', { bus: 'sfx', category: 'custom-lock', cooldownMs: 0 });
assert.equal(mixer.tracks.get(explicit).bus, 'sfx', 'explicit bus is not overwritten by physical filename');
assert.equal(mixer.tracks.get(explicit).category, 'custom-lock');
const loop = mixer.playKey('drone_locking_beep_loop_clean', { loop: true, cooldownMs: 0 });
assert.equal(mixer.tracks.get(loop).assetKey, 'cc0_warning_loop');
assert.equal(mixer.tracks.get(loop).bus, 'warning');
assert.equal(mixer.tracks.get(loop).loop, true);
assert.equal(mixer.duckGain, DUCK_GAIN, 'licensed warning still ducks the original music/environment buses');
assert(added.includes('cc0_warning_lock') && added.includes('cc0_warning_loop'));
assert(!checked.includes('drone_locking_beep_clean') && !checked.includes('drone_locking_beep_loop_clean'));

const cues = new AudioCueManager(scene).start();
const confirm = cues.play('uiConfirm'), failure = cues.play('abilityFail');
for (const [voice, asset] of [[confirm, 'cc0_ui_confirm'], [failure, 'cc0_ui_error']]) {
  assert(voice);
  assert.equal(mixer.tracks.get(voice).assetKey, asset);
  assert.equal(mixer.tracks.get(voice).bus, 'ui');
  assert.equal(mixer.tracks.get(voice).clockDomain, 'ui');
  assert.equal(voice.rate, 1);
}
const hurt = cues.play('playerHurt');
assert.equal(mixer.tracks.get(hurt).key, 'player_hurt_clean');
assert.equal(mixer.tracks.get(hurt).assetKey, 'cc0_player_hurt');
assert.equal(mixer.tracks.get(hurt).bus, 'sfx');
assert(Math.abs(hurt.rate - 0.2) < 1e-12);
step(50, 0, true);
assert(hurt.isPaused && loop.isPaused);
assert(confirm.isPlaying && failure.isPlaying, 'world pause leaves UI feedback running');
mixer.setPaused(true); const before = mixer.elapsedMs;
step(1000, 0, true);
assert.equal(mixer.elapsedMs, before);
assert(voices.filter(voice => !voice.dead).every(voice => voice.isPaused));
mixer.setPaused(false);
assert(hurt.isPaused && confirm.isPlaying, 'global resume preserves a separate world freeze');
step(0, 0.2);
assert(hurt.isPlaying && loop.isPlaying);

const normalTree = mixer.playKey('tree_barrier_raise_clean', { maxConcurrent: 1, cooldownMs: 0 });
assert.equal(mixer.tracks.get(normalTree).assetKey, 'tree_barrier_raise_clean');
assert.equal(mixer.playKey('tree_barrier_raise_clean', { cueContext: 'parry', maxConcurrent: 1, cooldownMs: 0 }), null,
  'context-specific physical substitution cannot bypass the logical concurrency limit');
mixer.stopSound(normalTree);
const parry = mixer.playKey('tree_barrier_raise_clean', { cueContext: 'parry', maxConcurrent: 1, cooldownMs: 0 });
assert.equal(mixer.tracks.get(parry).key, 'tree_barrier_raise_clean');
assert.equal(mixer.tracks.get(parry).assetKey, 'cc0_parry_metal');
assert.equal(mixer.tracks.get(parry).category, 'tree_barrier_raise_clean');
const anchor = mixer.playKey('anchor-gb-metal', { cooldownMs: 0 });
assert.equal(anchor.assetKey, 'anchor-gb-metal');

// Invoke the actual shared encounter method without constructing an arena.
const calls = [], encounter = {
  clock: 100.49, logs: [], scene: {
    player: { body: { center: { x: 10, y: 20 } } }, boss: { body: { center: { x: 30, y: 40 } } },
    audioSystem: { playKey(key, options) { calls.push({ key, options }); return true; } }
  }
};
for (const latest of [undefined, { kind: 'tree-cast', at: 100 }, { kind: 'parry-success', at: 99 },
  { kind: 'parry-success', at: 101 }]) {
  encounter.logs = latest ? [latest] : [];
  FullPortEncounter.prototype.sound.call(encounter, 'tree_barrier_raise_clean');
  assert.notEqual(calls.at(-1).options.cueContext, 'parry', 'stale or unrelated logs never label tree sound as parry');
}
encounter.logs = [{ kind: 'parry-success', at: 100 }];
FullPortEncounter.prototype.sound.call(encounter, 'tree_barrier_raise_clean');
assert.equal(calls.at(-1).options.cueContext, 'parry');
assert.deepEqual(calls.at(-1).options.position, { x: 10, y: 20 });
FullPortEncounter.prototype.sound.call(encounter, 'anchor-gb-metal');
assert.notEqual(calls.at(-1).options.cueContext, 'parry', 'the context applies only to the substituted generic parry key');
encounter.logs.push({ kind: 'tree-cast', at: 100 });
FullPortEncounter.prototype.sound.call(encounter, 'tree_barrier_raise_clean');
assert.notEqual(calls.at(-1).options.cueContext, 'parry', 'an earlier same-tick success is insufficient after another action');

class Panel {
  constructor() { this.handlers = new Map(); }
  addEventListener(event, fn) { let set = this.handlers.get(event); if (!set) this.handlers.set(event, set = new Set()); set.add(fn); }
  removeEventListener(event, fn) { this.handlers.get(event)?.delete(fn); }
  contains(target) { return target?.root === this; }
  click(target) { for (const fn of this.handlers.get('click') || []) fn({ target }); }
  get clickListeners() { return this.handlers.get('click')?.size || 0; }
}
const panel = scene.panel = new Panel(), uiCalls = [];
scene.audioCues = { play: (cue, options) => uiCalls.push({ cue, options }) };
const director = new PortAudioDirector(scene);
director.update(); // The real scene builds its panel after the audio director.
assert.equal(panel.clickListeners, 1, 'one delegated UI audio listener');
const button = { dataset: { combat: 'attack' }, root: panel };
button.closest = selector => selector === 'button[data-combat]' ? button : null;
const innerLabel = { root: panel, closest: () => button };
panel.click(innerLabel);
assert.equal(uiCalls.length, 1, 'nested button content produces one feedback cue');
assert.equal(uiCalls[0].cue, 'uiConfirm');
panel.click({ root: panel, closest: () => null });
assert.equal(uiCalls.length, 1, 'unrelated panel clicks do not produce combat feedback');
scene.panel = new Panel();
director.destroy();
assert.equal(panel.clickListeners, 0, 'destroy releases the original root even if scene.panel has changed');
panel.click(innerLabel);
assert.equal(uiCalls.length, 1, 'a destroyed director cannot emit UI sound');

cues.stop();
assert.equal(mixer.tracks.size, 0);
assert.equal(mixer.elapsedMs, 0); assert.equal(mixer.worldElapsedMs, 0);
assert(voices.every(voice => voice.dead), 'retry cleanup destroys licensed and original backend voices');
assert.equal(scene.events.listenerCount('update'), 0);
assert.equal(scene.events.listenerCount('sprite-frame-sound'), 0);
const restarted = new AudioCueManager(scene).start();
assert.notEqual(restarted.system, mixer);
assert(restarted.play('uiConfirm'), 'restarted scene can play licensed UI sound without inherited cooldown');
assert.equal(mixer.playKey('drone_locking_beep_clean'), null, 'destroyed mixer cannot leak new voices');
restarted.stop();
assert.equal(scene.events.listenerCount('update'), 0);

console.log('PASS CC0 first slice: original 40 SHA intact; the original six official package/license hashes, decoded analysis and preloads; logical/physical aliases, unchanged mix/concurrency/cooldown, narrow parry, UI clock/delegation, pause and retry cleanup.');
console.log(`PASS all-source scalar gain-sum model (${allMeasuredFiles.length} measured sources): max measured single-channel ${highestPeak.metric} ${highestPeak.db.toFixed(3)} dB (${highestPeak.file}); gain ceiling 0.8 x amplitude ${maxSourceAmplitude.toFixed(6)} = ${measuredPeakBound.toFixed(6)} < 1; estimated model margin ${measuredMarginDb.toFixed(3)} dB. 不含未测 StereoPanner 通道合成、重采样或后处理；不保证最终输出峰值。`);
console.log('NOTE: this is a contract/fixture check; it does not replace gameplay recording or subjective listening.');
