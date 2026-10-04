import {BATTLE_TEXT_CATALOG, normalizeBattleLanguage, renderBattleText} from './BattleTextCatalog.js';

export const BATTLE_TEXT_DEFAULTS = Object.freeze({lineCooldownMs: 30000, bossIntervalMs: 6000, assistIntervalMs: 8000, queueLifetimeMs: 10000, queueLimit: 4});
export const BATTLE_TEXT_SETTINGS_KEY = 'morningstar.battleText.assistEnabled';
const FLOWS = ['boss', 'assist'];
const PLOY_HIT_LINES = Object.freeze({'shaft-herding': 'B-T-1', 'blink-bait': 'B-T-2', 'cut-retreat': 'B-T-3', 'neat-gap': 'B-T-4', 'facility-ambush': 'B-T-5', 'fake-recovery': 'B-T-6'});
const PLOY_ASSIST_LINES = Object.freeze({'shaft-herding': 'A-S-1', 'blink-bait': 'A-S-2', 'cut-retreat': 'A-S-3', 'neat-gap': 'A-S-4', 'facility-ambush': 'A-S-5', 'fake-recovery': 'A-S-6'});
const defaultUiNow = () => globalThis.performance?.now?.() ?? Date.now();

/** Pure real-time scheduler. It never inspects player input or invents facility events. */
export class BattleTextQueue {
  constructor({getUiNow = defaultUiNow, language = 'zh', assistEnabled = true, random = Math.random, onShow = () => {}, onHide = () => {}, tuning = {}} = {}) {
    this.getUiNow = getUiNow;
    this.language = normalizeBattleLanguage(language);
    this.assistEnabled = !!assistEnabled;
    this.random = random;
    this.onShow = onShow;
    this.onHide = onHide;
    this.tuning = {...BATTLE_TEXT_DEFAULTS, ...tuning};
    this.active = {boss: null, assist: null};
    this.pending = {boss: [], assist: []};
    this.lastShown = new Map();
    this.lastFlow = {boss: -Infinity, assist: -Infinity};
    this.suppressedAssist = new Set();
    this.breakCounts = new Map();
    this.now = -Infinity;
    this.destroyed = false;
  }

  _time(value = this.getUiNow()) {
    if (!Number.isFinite(value)) throw new TypeError('Battle text requires a finite interface-clock time in milliseconds.');
    this.now = Math.max(this.now, value);
    return this.now;
  }

  _allowed(id) {
    const line = BATTLE_TEXT_CATALOG[id];
    return !!line && (line.flow !== 'assist' || (this.assistEnabled && !this.suppressedAssist.has(id)));
  }

  enqueue(id, params = {}, meta = {}, uiNow) {
    if (this.destroyed || !this._allowed(id)) return false;
    const now = this._time(uiNow);
    const rendered = renderBattleText(id, this.language, params);
    if (!rendered) return false;
    const priority = rendered.kind === 'phase' || meta.kind === 'ending';
    const flow = rendered.flow;
    if (!priority && (now - (this.lastShown.get(id) ?? -Infinity) < this.tuning.lineCooldownMs || this.pending[flow].some(item => item.id === id))) return false;
    const item = {...rendered, params: {...params}, meta: {...meta}, queuedAt: now, priority};
    if (priority) {
      this._hide(flow, 'priority');
      this.pending[flow] = [item];
    } else {
      this.pending[flow].push(item);
      if (this.pending[flow].length > this.tuning.queueLimit) this.pending[flow].shift();
    }
    this.update(now);
    return true;
  }

  enqueueChoice(ids, params = {}, meta = {}, uiNow) {
    const now = this._time(uiNow);
    const candidates = ids.filter(id => {
      const line = BATTLE_TEXT_CATALOG[id];
      if (!this._allowed(id) || !renderBattleText(id, this.language, params)) return false;
      return line.kind === 'phase' || meta.kind === 'ending' || (now - (this.lastShown.get(id) ?? -Infinity) >= this.tuning.lineCooldownMs && !this.pending[line.flow].some(item => item.id === id));
    });
    if (!candidates.length) return false;
    const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(this.random() * candidates.length)));
    return this.enqueue(candidates[index], params, meta, now);
  }

  _hide(flow, reason) {
    const current = this.active[flow];
    if (!current) return;
    this.active[flow] = null;
    this.onHide({...current, hideReason: reason});
  }

  update(uiNow) {
    if (this.destroyed) return this.snapshot();
    const now = this._time(uiNow);
    for (const flow of FLOWS) {
      if (this.active[flow] && this.active[flow].expiresAt <= now) this._hide(flow, 'expired');
      this.pending[flow] = this.pending[flow].filter(item => this._allowed(item.id) && now - item.queuedAt <= this.tuning.queueLifetimeMs);
      if (this.active[flow] || !this.pending[flow].length) continue;
      const item = this.pending[flow][0];
      const interval = flow === 'boss' ? this.tuning.bossIntervalMs : this.tuning.assistIntervalMs;
      if (!item.priority && now - this.lastFlow[flow] < interval) continue;
      this.pending[flow].shift();
      this.lastShown.set(item.id, now);
      this.lastFlow[flow] = now;
      this.active[flow] = {...item, shownAt: now, expiresAt: now + item.durationMs};
      this.onShow({...this.active[flow]});
    }
    return this.snapshot();
  }

  setAssistEnabled(enabled) {
    this.assistEnabled = !!enabled;
    if (!this.assistEnabled) {
      this.pending.assist.length = 0;
      this._hide('assist', 'disabled');
    }
    return this.assistEnabled;
  }

  setLanguage(language) {
    this.language = normalizeBattleLanguage(language);
    for (const flow of FLOWS) {
      this.pending[flow] = this.pending[flow].flatMap(item => {
        const translated = renderBattleText(item.id, this.language, item.params);
        return translated ? [{...item, ...translated}] : [];
      });
      if (this.active[flow]) {
        const current = this.active[flow];
        const translated = renderBattleText(current.id, this.language, current.params);
        if (!translated) { this._hide(flow, 'missing-translation'); continue; }
        this.active[flow] = {...current, ...translated};
        this.onShow({...this.active[flow], languageChanged: true});
      }
    }
    return this.language;
  }

  /** Consecutive successes are supplied by the controller, never guessed here. */
  setConsecutiveBreaks(ployId, count) {
    if (typeof ployId !== 'string' || !Number.isFinite(count) || count < 0) return;
    this.breakCounts.set(ployId, count);
    if (count < 2) return;
    const id = PLOY_ASSIST_LINES[ployId];
    if (!id) return;
    this.suppressedAssist.add(id);
    this.pending.assist = this.pending.assist.filter(item => item.id !== id);
    if (this.active.assist?.id === id) this._hide('assist', 'learned');
  }

  handleEvent(type, event = {}, uiNow) {
    if (this.destroyed) return false;
    const now = this._time(uiNow);
    if (type === 'boss-line' || type === 'assist-line') {
      const flow = type === 'boss-line' ? 'boss' : 'assist';
      const ids = event.ids ?? [event.lineId ?? event.id];
      return this.enqueueChoice(ids.filter(id => BATTLE_TEXT_CATALOG[id]?.flow === flow), event.params, event, now);
    }
    const ployId = event.ployId ?? event.id;
    const params = event.params ?? {};
    // Explicit IDs make future facilities wait for their actual integration signals.
    const explicit = () => {
      let shown = false;
      if (BATTLE_TEXT_CATALOG[event.bossLineId]?.flow === 'boss') shown = this.enqueue(event.bossLineId, params, event, now) || shown;
      if (BATTLE_TEXT_CATALOG[event.assistLineId]?.flow === 'assist') shown = this.enqueue(event.assistLineId, params, event, now) || shown;
      return shown;
    };
    if (type === 'ploy-start') {
      const shown = explicit();
      return (event.bossLineId ? false : this.enqueue('B-S-1', params, event, now)) || shown;
    }
    if (type === 'ploy-spring') return explicit();
    if (type === 'ploy-result') {
      if (event.result === 'aborted') return false;
      this.setConsecutiveBreaks(ployId, event.consecutiveBreaks);
      const shown = explicit();
      if (event.bossLineId) return shown;
      if (event.result === 'hit') return this.enqueueChoice([PLOY_HIT_LINES[ployId], 'B-T-7'].filter(Boolean), params, event, now) || shown;
      if (event.result === 'countered') return this.enqueue('B-C-4', params, event, now) || shown;
      if (event.result === 'evaded') {
        const ids = event.consecutiveBreaks >= 2 ? ['B-C-2'] : ['B-C-1'];
        if (event.phase >= 3) ids.push('B-C-3');
        return this.enqueueChoice(ids, params, event, now) || shown;
      }
    }
    return false;
  }

  reset() {
    for (const flow of FLOWS) this._hide(flow, 'reset');
    this.pending = {boss: [], assist: []};
    this.lastShown.clear();
    this.lastFlow = {boss: -Infinity, assist: -Infinity};
    this.suppressedAssist.clear();
    this.breakCounts.clear();
    this.now = -Infinity;
  }

  snapshot() {
    return {language: this.language, assistEnabled: this.assistEnabled, active: {boss: this.active.boss ? {...this.active.boss} : null, assist: this.active.assist ? {...this.active.assist} : null}, pending: {boss: this.pending.boss.map(item => item.id), assist: this.pending.assist.map(item => item.id)}, suppressedAssist: [...this.suppressedAssist]};
  }

  destroy() {
    if (this.destroyed) return;
    this.reset();
    this.destroyed = true;
  }
}

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

/** DOM communication panels track the fitted canvas and leave its centre clear. */
export function installBattleText(scene, options = {}) {
  const events = options.events ?? scene?.events;
  const lifecycle = scene?.events;
  const storage = options.storage === undefined ? browserStorage() : options.storage;
  let assistEnabled = options.assistEnabled;
  if (assistEnabled === undefined) {
    try { assistEnabled = storage?.getItem(BATTLE_TEXT_SETTINGS_KEY) !== 'false'; } catch { assistEnabled = true; }
  }
  const doc = options.document ?? globalThis.document;
  const mount = options.mount ?? doc?.body;
  const root = mount && doc ? doc.createElement('div') : null;
  const panes = {};
  let settingInput = null, settingLabel = null, destroyed = false;
  const bound = [];
  // Formal scenes share the central interface clock; old cores keep real time.
  // Read it on every event/update rather than accumulating another clock.
  const getUiNow = options.getUiNow ?? (() => {
    const now = scene?.clocks?.uiNow;
    return Number.isFinite(now) ? now : defaultUiNow();
  });
  const queue = new BattleTextQueue({...options, getUiNow, assistEnabled,
    onShow(item) {
      if (panes[item.flow]) { panes[item.flow].textContent = item.text; panes[item.flow].hidden = false; }
      options.onShow?.(item);
      if (!item.languageChanged) events?.emit?.('battle-text-shown', item);
    },
    onHide(item) {
      if (panes[item.flow]) { panes[item.flow].textContent = ''; panes[item.flow].hidden = true; }
      options.onHide?.(item);
      events?.emit?.('battle-text-hidden', item);
    }
  });

  const languageLabels = () => {
    if (!root) return;
    root.lang = queue.language;
    for (const flow of FLOWS) panes[flow].setAttribute('aria-label', flow === 'boss' ? 'Boss' : (queue.language === 'zh' ? '机甲辅助系统' : 'Mech assist'));
    if (settingLabel) settingLabel.textContent = queue.language === 'zh' ? 'AI 提醒' : 'AI alerts';
  };
  const layout = () => {
    if (!root) return;
    const canvas = options.canvas ?? scene?.game?.canvas;
    const rect = canvas?.getBoundingClientRect?.() ?? {left: 0, top: 0, width: globalThis.innerWidth ?? 1920, height: globalThis.innerHeight ?? 1080};
    Object.assign(root.style, {left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', fontSize: Math.max(12, Math.min(20, rect.width / 96)) + 'px'});
    root.hidden = rect.width <= 0 || rect.height <= 0 || !!options.isHidden?.();
  };
  if (root) {
    root.className = 'morningstar-battle-text';
    root.style.cssText = 'position:fixed;z-index:8000;pointer-events:none;overflow:hidden;box-sizing:border-box';
    for (const flow of FLOWS) {
      const pane = doc.createElement('div');
      pane.dataset.battleText = flow;
      pane.setAttribute('role', 'status');
      pane.setAttribute('aria-live', 'polite');
      pane.hidden = true;
      const boss = flow === 'boss';
      pane.style.cssText = `position:absolute;${boss ? 'left' : 'right'}:2%;bottom:8%;width:28%;max-height:18%;overflow:hidden;box-sizing:border-box;padding:.65em .85em;border:1px solid ${boss ? '#6d527a' : '#3b7476'};background:${boss ? '#1c1323ed' : '#102225ed'};color:${boss ? '#e4c9ef' : '#b9eeed'};font-family:${boss ? 'monospace' : 'sans-serif'};line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 2px 10px #0008`;
      panes[flow] = pane;
      if(options.renderPanels !== false)root.append(pane);
    }
    if (options.showOptions !== false) {
      const label = doc.createElement('label');
      label.style.cssText = 'position:absolute;right:2%;bottom:2%;pointer-events:auto;color:#b9eeed;background:#102225ed;padding:.3em .5em;font:inherit';
      settingInput = doc.createElement('input');
      settingInput.type = 'checkbox';
      settingInput.checked = queue.assistEnabled;
      settingLabel = doc.createElement('span');
      label.append(settingInput, settingLabel);
      root.append(label);
      settingInput.addEventListener('change', () => api.options.setAssistEnabled(settingInput.checked));
    }
    languageLabels();
    mount.append(root);
  }
  const bind = (emitter, type, fn) => {
    if (!emitter?.on) return;
    emitter.on(type, fn);
    bound.push([emitter, type, fn]);
  };
  const api = {
    queue,
    root,
    update(uiNow) {
      if (destroyed) return queue.snapshot();
      const language = options.getLanguage?.();
      if (language && normalizeBattleLanguage(language) !== queue.language) api.options.setLanguage(language);
      const state = queue.update(uiNow);
      layout();
      return state;
    },
    handleEvent: (type, event, uiNow) => queue.handleEvent(type, event, uiNow),
    reset: () => queue.reset(),
    options: {
      get: () => ({assistEnabled: queue.assistEnabled, language: queue.language}),
      setLanguage(language) { queue.setLanguage(language); languageLabels(); return queue.language; },
      setAssistEnabled(enabled) {
        queue.setAssistEnabled(enabled);
        if (settingInput) settingInput.checked = queue.assistEnabled;
        try { storage?.setItem(BATTLE_TEXT_SETTINGS_KEY, String(queue.assistEnabled)); } catch { /* Private browsing may refuse persistence. */ }
        return queue.assistEnabled;
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const [emitter, type, fn] of bound) emitter.off?.(type, fn);
      bound.length = 0;
      queue.destroy();
      root?.remove();
    }
  };
  for (const type of ['ploy-start', 'ploy-spring', 'ploy-result', 'boss-line', 'assist-line']) bind(events, type, event => api.handleEvent(type, event));
  for (const type of ['boss-ai-reset', 'battle-retry']) bind(events, type, api.reset);
  if (options.autoUpdate !== false) bind(lifecycle, 'update', () => api.update());
  bind(lifecycle, 'shutdown', api.destroy);
  bind(lifecycle, 'destroy', api.destroy);
  layout();
  return api;
}
