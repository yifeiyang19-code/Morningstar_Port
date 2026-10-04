import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { resolve, join } from 'node:path';
import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import Mixer from '../src/Systems/audio/UnifiedAudioSystem.js';
import BattleTextAudioAdapter from '../src/Systems/audio/BattleTextAudioAdapter.js';
import { LICENSED_AUDIO } from '../src/Systems/audio/LicensedAudioCatalog.js';

class Voice extends EventEmitter {
  constructor(key, config, backend) { super(); this.key = key; this.backend = backend; Object.assign(this, config); this.seek = 0; }
  play() {
    if (this.backend.failPlays > 0) { this.backend.failPlays--; return false; }
    this.everPlayed = this.isPlaying = true; this.isPaused = false; return true;
  }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPlaying = false; this.isPaused = true; }
  resume() { this.isPlaying = true; this.isPaused = false; }
  stop() { this.isPlaying = false; }
  destroy() { if (this.dead) return; this.dead = true; this.emit('destroy'); }
  advance(ms) { if (this.isPlaying) this.seek += ms / 1000 * this.rate * 2 ** (this.detune / 1200); }
}

function fixture({ queue: suppliedQueue, keys = LICENSED_AUDIO.map(row => row.key), cues = {}, failPlays = 0, failAdds = 0 } = {}) {
  const sounds = [], cache = new Set(keys), backend = { failPlays, failAdds, attempts: 0 };
  const queue = suppliedQueue ?? { destroyed: false, active: { boss: null, assist: null },
    snapshot() { return { active: { ...this.active }, pending: { boss: [], assist: [] } }; } };
  const rendered = { destroyed: false, visible: true, panes: {
    boss: { visible: false, id: null, text: '' }, assist: { visible: false, id: null, text: '' }
  } };
  const canvas = { destroyed: false, snapshot: () => rendered };
  const scene = { events: new EventEmitter(), encounter: { result: null }, inspection: false,
    battleText: { queue }, battleTextCanvas: canvas,
    cache: { audio: { exists: key => cache.has(key) } },
    sound: { add(key, config) {
      backend.attempts++;
      if (backend.failAdds > 0) { backend.failAdds--; throw new Error('backend temporarily unavailable'); }
      const voice = new Voice(key, config, backend); sounds.push(voice); return voice;
    } },
    clocks: { uiNow: 1800000, worldNow: 900000, uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false }
  };
  const mixer = scene.audioSystem = new Mixer(scene, { maxVoices: 100 });
  const adapter = new BattleTextAudioAdapter(scene, { cues });
  const post = () => scene.events.emit('postupdate');
  const render = () => {
    const active = scene.battleText.queue.snapshot().active;
    for (const flow of ['boss', 'assist']) {
      const item = active[flow];
      rendered.panes[flow] = { visible: !!item, id: item?.id ?? null, text: item?.text ?? '' };
    }
  };
  const show = (flow = 'boss', extra = {}) => {
    const item = { flow, id: flow === 'boss' ? 'B-S-1' : 'A-T-3', text: flow === 'boss' ? '继续。' : '机体受损严重。',
      shownAt: scene.clocks.uiNow, expiresAt: scene.clocks.uiNow + 2000, params: {}, meta: {}, ...extra };
    scene.battleText.queue.active[flow] = item; render(); return item;
  };
  const frame = (ms, scale = scene.clocks.worldScale, paused = scene.clocks.worldPaused) => {
    const c = scene.clocks;
    Object.assign(c, { uiDelta: ms, worldDelta: paused ? 0 : Math.min(ms, 50) * scale, worldScale: scale, worldPaused: paused });
    c.uiNow += ms; c.worldNow += c.worldDelta;
    scene.events.emit('update', c.uiNow, ms);
    for (const voice of sounds) voice.advance(ms);
    post();
  };
  const step = (ms, scale = scene.clocks.worldScale, paused = scene.clocks.worldPaused) => {
    if (!ms) return frame(0, scale, paused);
    while (ms > 0) { const part = Math.min(ms, 50); frame(part, scale, paused); ms -= part; }
  };
  const plays = () => sounds.filter(sound => sound.everPlayed);
  const close = () => { adapter.destroy(); mixer.destroy(); };
  return { scene, queue, canvas, rendered, mixer, adapter, sounds, cache, backend, post, render, show, frame, step, plays, close };
}
let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log('PASS ' + name); };
const lastTrack = f => [...f.mixer.tracks.values()].at(-1);

check('only matching real active/canvas snapshots may trigger a subtitle cue', () => {
  const f = fixture();
  for (const event of ['battle-text-shown', 'boss-line', 'assist-line', 'ploy-start', 'boss-ai-observation']) {
    f.scene.events.emit(event, { flow: 'boss', id: 'B-S-1', text: '继续。', shownAt: 1 });
  }
  f.post(); assert.equal(f.plays().length, 0);
  const item = f.show();
  for (const event of ['battle-text-shown', 'boss-line']) f.scene.events.emit(event, item);
  assert.equal(f.plays().length, 0, 'upstream events are never the audio trigger');
  f.rendered.panes.boss.id = 'old'; f.post(); assert.equal(f.plays().length, 0);
  f.render(); f.rendered.panes.boss.text = 'old'; f.post(); assert.equal(f.plays().length, 0);
  f.render(); f.rendered.panes.boss.visible = false; f.post(); assert.equal(f.plays().length, 0);
  f.render(); f.rendered.visible = false; f.post(); assert.equal(f.plays().length, 0);
  f.rendered.visible = true; f.post(); assert.equal(f.plays().length, 1);
  f.post(); f.step(500); assert.equal(f.plays().length, 1);
  f.close();
});

check('both default flows are quiet UI voices; world slow/freeze never changes their speed', () => {
  const f = fixture(); f.show('boss'); f.show('assist'); f.post();
  const tracks = [...f.mixer.tracks.values()];
  assert.equal(tracks.length, 2);
  assert.deepEqual(tracks.map(track => track.baseVolume), [0.14, 0.12]);
  for (const track of tracks) {
    assert.equal(track.key, 'cc0_ui_confirm'); assert.equal(track.bus, 'ui'); assert.equal(track.clockDomain, 'ui');
    assert.equal(track.sound.rate, 1); assert.equal(track.sound.detune, 0); assert.equal(track.loop, false);
  }
  const world = f.mixer.playKey('cc0_warning_loop', { bus: 'warning', loop: true });
  f.step(500);
  assert.equal(f.mixer.elapsedMs, 500); assert.equal(f.mixer.worldElapsedMs, 100);
  for (const track of tracks) assert(Math.abs(track.sound.seek - 0.5) < 1e-10);
  assert(Math.abs(world.seek - 0.1) < 1e-10);
  f.step(500, 0, true);
  for (const track of tracks) { assert.equal(track.sound.rate, 1); assert(Math.abs(track.sound.seek - 1) < 1e-10); }
  assert(world.isPaused); assert(Math.abs(world.seek - 0.1) < 1e-10);
  f.close();
});

check('language changes and M hide/restore cannot repeat a successful display instance', () => {
  const f = fixture(); const item = f.show(); f.post(); const voice = f.plays()[0];
  item.text = 'Go on.'; f.render(); f.post(); assert.equal(f.plays().length, 1);
  f.scene.overviewOpen = true; f.rendered.visible = false; f.step(500);
  assert(voice.isPaused); assert.equal(voice.seek, 0); assert.equal(f.mixer.elapsedMs, 0);
  f.mixer.setPaused(true); f.scene.overviewOpen = false; f.rendered.visible = true; f.step(500);
  assert(f.mixer.paused && voice.isPaused); assert.equal(f.plays().length, 1);
  f.mixer.setPaused(false); f.post(); f.step(50);
  assert(voice.isPlaying); assert.equal(f.plays().length, 1);
  assert(Math.abs(voice.seek - 0.05) < 1e-10);
  f.close();
});

check('hidden new active waits for actual display; active expired while hidden stays silent', () => {
  const f = fixture(); f.rendered.visible = false; f.show(); f.post(); f.step(200);
  assert.equal(f.plays().length, 0);
  f.queue.active.boss = null; f.render(); f.rendered.visible = true; f.post();
  assert.equal(f.plays().length, 0);
  f.rendered.visible = false; f.show('boss', { id: 'B-H-4', shownAt: 1810000, text: '格挡窗口已记录。' });
  f.post(); assert.equal(f.plays().length, 0);
  f.rendered.visible = true; f.post(); assert.equal(f.plays().length, 1);
  f.rendered.visible = false; f.post(); f.rendered.visible = true; f.post();
  assert.equal(f.plays().length, 1);
  // Pending text and a replaced active that never reaches the canvas do not beep.
  f.queue.active.boss = { ...f.queue.active.boss, id: 'B-C-1', shownAt: 1811000 };
  f.post(); assert.equal(f.plays().length, 1);
  f.queue.active.boss = null; f.render(); f.post(); assert.equal(f.plays().length, 1);
  f.close();
});

check('manual pause and M pause compose; unshown active retries only when the UI transport resumes', () => {
  const f = fixture(); f.mixer.setPaused(true); f.show(); f.post(); f.step(500);
  assert.equal(f.plays().length, 0); assert.equal(f.mixer.elapsedMs, 0);
  f.scene.overviewOpen = true; f.frame(0); f.mixer.setPaused(false); f.post();
  assert(f.mixer.paused); assert.equal(f.plays().length, 0);
  f.mixer.setPaused(true); f.scene.overviewOpen = false; f.frame(0);
  assert(f.mixer.paused); f.mixer.setPaused(false); f.post();
  assert.equal(f.plays().length, 1);
  const voice = f.plays()[0]; f.mixer.setPaused(true); f.step(200); assert.equal(voice.seek, 0);
  f.mixer.setPaused(false); f.step(200); assert(Math.abs(voice.seek - 0.2) < 1e-10);
  f.close();
});

check('queue identity and reset generation scope successful deduplication', () => {
  const f = fixture(); const item = f.show(); f.post(); const old = f.plays()[0];
  const nextQueue = { ...f.queue, active: { boss: { ...item }, assist: null } };
  f.scene.battleText.queue = nextQueue; f.render(); f.post();
  assert(old.dead); assert.equal(f.plays().length, 2);
  f.scene.battleText.queue = f.queue; f.render(); f.post();
  assert.equal(f.plays().length, 2, 'returning to an already consumed queue does not repeat');
  for (const event of ['battle-retry', 'boss-ai-reset']) {
    const before = f.plays().length;
    f.scene.events.emit(event);
    assert.equal(f.adapter.owned.size, 0);
    assert.equal(f.queue.active.boss, item, 'audio reset must not mutate the AI queue');
    f.queue.active.boss = null; f.render(); f.post(); assert.equal(f.plays().length, before);
    f.queue.active.boss = item; f.render(); f.post(); assert.equal(f.plays().length, before + 1);
  }
  f.close();
});

check('explicit preview metadata/source, hidden scenes, ended encounters and destroyed APIs are rejected', () => {
  const f = fixture();
  for (const extra of [{ previewData: true }, { source: 'preview' }, { source: 'boss-ai-preview' },
    { meta: { previewData: true } }, { meta: { source: 'preview' } }]) {
    f.show('boss', extra); f.post(); assert.equal(f.plays().length, 0);
  }
  f.show();
  for (const flag of ['inspection', 'overviewOpen', 'exporting', 'gameOver']) {
    f.scene[flag] = true; f.post(); assert.equal(f.plays().length, 0); f.scene[flag] = false;
  }
  for (const target of [f.queue, f.canvas, f.scene.battleText, f.rendered]) {
    target.destroyed = true; f.post(); assert.equal(f.plays().length, 0); target.destroyed = false;
  }
  f.scene.encounter.result = 'victory'; f.post(); assert.equal(f.plays().length, 0);
  f.scene.encounter.result = null; f.canvas.source = 'preview'; f.post(); assert.equal(f.plays().length, 0);
  delete f.canvas.source; f.scene.battleText.previewData = true; f.post(); assert.equal(f.plays().length, 0);
  delete f.scene.battleText.previewData; f.scene.previewData = true; f.post(); assert.equal(f.plays().length, 0);
  delete f.scene.previewData; f.post(); assert.equal(f.plays().length, 1, 'absent source is not fabricated into a core identity');
  f.scene.encounter.result = 'defeat'; f.post(); assert.equal(f.adapter.owned.size, 0);
  assert(f.plays()[0].dead); f.close();
});

check('missing/throwing/incomplete actual data APIs stay silent', () => {
  for (const change of [
    f => { delete f.scene.battleText; },
    f => { delete f.scene.battleTextCanvas; },
    f => { f.queue.snapshot = undefined; },
    f => { f.canvas.snapshot = undefined; },
    f => { f.queue.snapshot = () => { throw new Error('not ready'); }; },
    f => { f.canvas.snapshot = () => ({ visible: true }); },
    f => { f.canvas.snapshot = () => ({ visible: false, panes: f.rendered.panes }); }
  ]) {
    const f = fixture(); f.show(); change(f); f.post(); assert.equal(f.plays().length, 0); f.close();
  }
});

check('only cached catalogued CC0 may be configured; null disables and UI cannot be overridden', () => {
  for (const cues of [{ boss: null, assist: null },
    { boss: 'unknown-key', assist: 'boss_phase_overload_clean' }]) {
    const f = fixture({ cues }); f.cache.add('unknown-key'); f.cache.add('boss_phase_overload_clean');
    f.show('boss'); f.show('assist'); f.post(); assert.equal(f.plays().length, 0); f.close();
  }
  const f = fixture({ cues: { boss: { key: 'cc0_warning_lock', volume: 0.2, bus: 'warning', clockDomain: 'world', loop: true, rate: 1.25, detune: 75 }, assist: null } });
  f.show('boss'); f.show('assist'); f.post();
  const track = lastTrack(f);
  assert.equal(f.plays().length, 1); assert.equal(track.key, 'cc0_warning_lock'); assert.equal(track.bus, 'ui');
  assert.equal(track.clockDomain, 'ui'); assert.equal(track.loop, false); assert.equal(track.baseVolume, 0.2);
  assert.equal(track.sound.rate, 1.25); assert.equal(track.sound.detune, 75);
  f.step(100, 0, true); assert.equal(track.sound.rate, 1.25); assert(!track.sound.isPaused);
  f.queue.active.broadcast = { flow: 'broadcast', id: 'radio', text: 'radio', shownAt: 1 };
  f.rendered.panes.broadcast = { visible: true, id: 'radio', text: 'radio' }; f.post();
  assert.equal(f.plays().length, 1, 'no invented broadcast flow'); f.close();
});

check('cache recovery uses mixer UI retry time, never absolute subtitle time', () => {
  const f = fixture({ keys: [] }); f.show('boss', { shownAt: 99999999, queuedAt: 88888888 }); f.post();
  assert.equal(f.plays().length, 0);
  f.cache.add('cc0_ui_confirm'); f.frame(50); assert.equal(f.plays().length, 0);
  f.frame(50); assert.equal(f.plays().length, 1); assert.equal(f.mixer.elapsedMs, 100);
  f.post(); assert.equal(f.plays().length, 1); f.close();
});

check('failed backend playback retries on UI time only and marks seen only on success', () => {
  const f = fixture({ failPlays: 1 }); f.show(); f.post();
  assert.equal(f.backend.attempts, 1); assert.equal(f.plays().length, 0);
  assert.equal(f.adapter.owned.size, 0); assert.equal(f.mixer.tracks.size, 0); assert(f.sounds[0].dead);
  f.post(); f.frame(99); assert.equal(f.backend.attempts, 1);
  f.frame(1); assert.equal(f.backend.attempts, 2); assert.equal(f.plays().length, 1);
  f.step(500); assert.equal(f.backend.attempts, 2); f.close();
  const paused = fixture({ failPlays: 1 }); paused.show(); paused.post();
  paused.mixer.setPaused(true); paused.step(1000); assert.equal(paused.backend.attempts, 1);
  assert.equal(paused.mixer.elapsedMs, 0);
  paused.mixer.setPaused(false); paused.frame(100); assert.equal(paused.plays().length, 1);
  paused.close();
});

check('backend throw/voice limit recovery stays visible-only and cannot revive hidden expired text', () => {
  const f = fixture({ failAdds: 1 }); f.show(); f.post(); assert.equal(f.backend.attempts, 1);
  f.rendered.visible = false; f.step(1000); assert.equal(f.backend.attempts, 1);
  f.queue.active.boss = null; f.render(); f.rendered.visible = true; f.post();
  assert.equal(f.backend.attempts, 1);
  f.show('boss', { shownAt: 1810000 }); f.post(); assert.equal(f.plays().length, 1);
  f.close();
  const limited = fixture(); limited.mixer.maxVoices = 1;
  const external = limited.mixer.playKey('cc0_warning_loop', { bus: 'warning', loop: true });
  limited.show(); limited.post(); assert.equal(limited.adapter.owned.size, 0);
  limited.mixer.stopSound(external); limited.frame(100);
  assert.equal(limited.adapter.owned.size, 1); limited.close();
});

check('owned voice destruction, stop, reset, destroy and shutdown preserve shared ownership', () => {
  const f = fixture();
  const external = f.mixer.playKey('cc0_warning_loop', { bus: 'warning', loop: true });
  f.show(); f.post(); const own = f.plays().at(-1);
  own.destroy(); assert.equal(f.adapter.owned.size, 0); assert(own.dead); assert(!external.dead);
  f.show('boss', { shownAt: 1810000 }); f.post(); assert.equal(f.adapter.owned.size, 1);
  f.adapter.stop(); assert.equal(f.adapter.owned.size, 0); assert(!external.dead);
  f.post(); assert.equal(f.adapter.owned.size, 0, 'explicit stop cannot repeat the consumed display');
  f.show('boss', { shownAt: 1811000 }); f.post();
  f.adapter.destroy(); f.adapter.destroy(); assert.equal(f.adapter.owned.size, 0); assert(!external.dead);
  for (const name of ['postupdate', 'battle-retry', 'boss-ai-reset', 'destroy']) assert.equal(f.scene.events.listenerCount(name), 0, name);
  assert.equal(f.scene.events.listenerCount('update'), 1); assert.equal(f.scene.events.listenerCount('shutdown'), 1);
  const before = f.plays().length; f.post(); assert.equal(f.plays().length, before); f.mixer.destroy();
  for (const event of ['shutdown', 'destroy']) {
    const retired = fixture(); retired.show(); retired.post(); retired.scene.events.emit(event);
    assert(retired.adapter.destroyed); assert.equal(retired.adapter.owned.size, 0);
    assert.equal(retired.scene.events.listenerCount('postupdate'), 0); retired.close();
  }
});

if (process.env.AUDIO_BATTLE_TEXT_SOURCE) {
  let sourcePath = resolve(process.env.AUDIO_BATTLE_TEXT_SOURCE);
  if (statSync(sourcePath).isDirectory()) sourcePath = join(sourcePath, 'src/Systems/boss-ai/BattleText.js');
  const { BattleTextQueue } = await import(pathToFileURL(sourcePath).href);
  assert.equal(typeof BattleTextQueue, 'function');
  check('external real AI queue compatibility: actual activation, pending, hidden expiry, translation and retry', () => {
    let now = 1800000;
    const queue = new BattleTextQueue({ getUiNow: () => now, random: () => 0 });
    const f = fixture({ queue });
    queue.enqueue('B-S-1'); queue.enqueue('A-T-3'); f.render();
    assert.equal(f.plays().length, 0); f.post(); assert.equal(f.plays().length, 2);
    assert(queue.enqueue('B-H-4')); assert.deepEqual(queue.snapshot().pending.boss, ['B-H-4']);
    f.render(); f.post(); assert.equal(f.plays().length, 2);
    now += 6000; queue.update(); f.render(); f.rendered.visible = false; f.post();
    assert.equal(queue.snapshot().active.boss.id, 'B-H-4'); assert.equal(f.plays().length, 2);
    now += 5000; queue.update(); f.render(); f.rendered.visible = true; f.post();
    assert.equal(queue.snapshot().active.boss, null); assert.equal(f.plays().length, 2);
    queue.enqueue('B-P2-1'); f.render(); f.post(); assert.equal(f.plays().length, 3);
    queue.setLanguage('en'); f.render(); f.post(); assert.equal(f.plays().length, 3);
    f.scene.events.emit('battle-retry'); queue.reset(); f.render(); f.post();
    assert.equal(f.adapter.owned.size, 0);
    queue.enqueue('B-S-1'); f.render(); f.post(); assert.equal(f.plays().length, 4);
    f.close(); queue.destroy();
  });
} else {
  console.log('SKIP optional external AI queue: set AUDIO_BATTLE_TEXT_SOURCE to its BattleText.js or worktree root.');
}
console.log('PASS battle text audio: ' + checks + ' checks; shared Mixer UI transport, visible-only subtitle cues and owned cleanup.');
