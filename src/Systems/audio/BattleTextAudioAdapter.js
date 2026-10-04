// Passive presentation adapter: the canvas snapshot, never enqueue/log/shown,
// decides whether a subtitle is visible. No queue tick or gameplay mutation.
// There is no uniform core provenance contract; reject explicit preview markers
// without inventing a source identity for otherwise visible Boss/assist text.
import { LICENSED_AUDIO } from './LicensedAudioCatalog.js';

export const DEFAULT_BATTLE_TEXT_AUDIO_CUES = Object.freeze({
  boss: Object.freeze({ key: 'cc0_ui_confirm', volume: 0.14 }),
  assist: Object.freeze({ key: 'cc0_ui_confirm', volume: 0.12 })
});
const FLOWS = ['boss', 'assist'];
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const preview = value => object(value) && (value.previewData === true ||
  typeof value.source === 'string' && /preview/i.test(value.source) ||
  object(value.meta) && (value.meta.previewData === true ||
    typeof value.meta.source === 'string' && /preview/i.test(value.meta.source)));
let serial = 0;

export default class BattleTextAudioAdapter {
  constructor(scene, { system = scene?.audioSystem, cues = {}, retryMs = 100 } = {}) {
    if (!scene?.events?.on || !system?.playKey || !system?.stopSound || !system?.clockNow) {
      throw new TypeError('BattleTextAudioAdapter requires scene events and the shared mixer.');
    }
    this.scene = scene; this.system = system; this.destroyed = false;
    this.cues = { ...DEFAULT_BATTLE_TEXT_AUDIO_CUES, ...cues };
    this.retryMs = Number.isFinite(retryMs) ? Math.max(0, retryMs) : 100;
    this.ownerId = ++serial; this.owned = new Set();
    this.queue = null; this.generation = 0; this.states = new WeakMap();
    this.listeners = new Map([
      ['postupdate', () => this.update()],
      ['battle-retry', () => this.reset()],
      ['boss-ai-reset', () => this.reset()],
      ['shutdown', () => this.destroy()],
      ['destroy', () => this.destroy()]
    ]);
    for (const [name, listener] of this.listeners) scene.events.on(name, listener);
  }

  queueState(queue) {
    if (this.queue !== queue) { this.stop(); this.queue = queue; }
    let state = this.states.get(queue);
    if (!state) {
      state = { seen: new Set(), retryAt: new Map() };
      this.states.set(queue, state);
    }
    return state;
  }

  play(flow) {
    const configured = this.cues[flow];
    const cue = typeof configured === 'string' ? { key: configured } : configured;
    if (!object(cue) || !LICENSED_AUDIO.some(row => row.key === cue.key && row.license === 'CC0 1.0')) return null;
    const cache = this.scene.cache?.audio;
    if (!(cache?.exists?.(cue.key) || cache?.has?.(cue.key))) return null;
    const sound = this.system.playKey(cue.key, {
      bus: 'ui', clockDomain: 'ui', loop: false,
      volume: cue.volume ?? DEFAULT_BATTLE_TEXT_AUDIO_CUES[flow].volume,
      rate: cue.rate, detune: cue.detune,
      category: 'battle-text:' + this.ownerId + ':' + flow,
      cooldownMs: 0, maxConcurrent: 2
    });
    if (!sound) return null;
    this.owned.add(sound);
    sound.once?.('destroy', () => this.owned.delete(sound));
    return sound;
  }

  update() {
    if (this.destroyed) return 0;
    const scene = this.scene, queue = scene.battleText?.queue, canvas = scene.battleTextCanvas;
    if (!object(queue) || typeof queue.snapshot !== 'function' || typeof canvas?.snapshot !== 'function') {
      this.stop(); this.queue = null; return 0;
    }
    const state = this.queueState(queue);
    if (scene.gameOver || scene.encounter?.result || queue.destroyed ||
        scene.battleText?.destroyed || canvas.destroyed || this.system.destroyed) {
      this.stop(); state.retryAt.clear(); return 0;
    }
    if (scene.inspection || scene.overviewOpen || scene.exporting ||
        this.system.paused || this.system.enabled === false ||
        preview(scene) || preview(scene.battleText) || preview(queue) || preview(canvas)) return 0;
    let queued, rendered;
    try { queued = queue.snapshot(); rendered = canvas.snapshot(); }
    catch { return 0; }
    if (!object(queued) || !object(rendered) || queued.destroyed || rendered.destroyed) {
      this.stop(); state.retryAt.clear(); return 0;
    }
    if (rendered.visible !== true || !object(queued.active) || !object(rendered.panes) ||
        preview(queued) || preview(rendered)) return 0;
    const now = this.system.clockNow('ui');
    if (!Number.isFinite(now)) return 0;
    let played = 0;
    const visible = new Set();
    for (const flow of FLOWS) {
      const item = queued.active[flow], pane = rendered.panes[flow];
      if (!object(item) || !object(pane) || item.flow !== flow || pane.visible !== true ||
          typeof item.id !== 'string' || !item.id || typeof item.text !== 'string' || !item.text ||
          !Number.isFinite(item.shownAt) || item.id !== pane.id || item.text !== pane.text ||
          preview(item) || preview(pane)) continue;
      const id = JSON.stringify([this.generation, flow, item.id, item.shownAt]);
      visible.add(id);
      if (state.seen.has(id) || now < (state.retryAt.get(id) ?? -Infinity)) continue;
      // UI retry time is mixer-relative. Absolute queuedAt/shownAt/expiresAt are
      // display identities only and never participate in mixer scheduling.
      state.retryAt.set(id, now + this.retryMs);
      let sound;
      try { sound = this.play(flow); } catch { sound = null; }
      if (sound) {
        state.seen.add(id); state.retryAt.delete(id); played++;
      }
    }
    for (const id of state.retryAt.keys()) if (!visible.has(id)) state.retryAt.delete(id);
    return played;
  }

  stop() {
    for (const sound of [...this.owned]) this.system.stopSound(sound);
    this.owned.clear();
  }

  reset() {
    if (this.destroyed) return;
    this.stop(); this.generation++; this.queue = null; this.states = new WeakMap();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const [name, listener] of this.listeners) this.scene.events.off?.(name, listener);
    this.stop(); this.listeners.clear(); this.queue = null; this.states = new WeakMap();
  }
}
