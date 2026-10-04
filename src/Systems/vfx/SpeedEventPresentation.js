import SpeedPreviewPresentation, { SPEED_PREVIEW_SPEC } from './SpeedPreviewPresentation.js';
import PhantomInteractionPreview from './PhantomInteractionPreview.js';

export const SPEED_EVENT_NAMES = Object.freeze([
  'rush-warning', 'rush-dash', 'rush-stop', 'rush-hit', 'rush-end',
  'phantom-release', 'phantom-pass-terrain', 'phantom-hit', 'phantom-parried'
]);
export const SPEED_INTERACTION_SLOTS = Object.freeze({
  'rush-hit': 'actual-hit',
  'phantom-release': 'caster-separation',
  'phantom-pass-terrain': 'terrain-cut-and-sparks',
  'phantom-hit': 'hit-slash',
  'phantom-parried': 'parry-sparks'
});
const finite = (...values) => values.every(Number.isFinite);
const positive = value => Number.isFinite(value) && value > 0;
const rushId = data => 'speed-rush:' + data.castId + ':' + data.segment;
const phantomId = data => data.castId + ':' + data.index;

/** Event adapter for the existing, explicitly authorized candidate preview.
 * Events observe production actions. This class never changes skill rules or motion.
 * An explicit range option (number or read-only function) is needed until the
 * production rush publishes a range/tuning getter; there is no private range default.
 */
export default class SpeedEventPresentation extends SpeedPreviewPresentation {
  static preload(scene) {
    if (!super.preload(scene)) return false;
    PhantomInteractionPreview.preload(scene);
    return true;
  }

  constructor(scene, options = {}) {
    super(scene, options);
    this.rangeOption = options.range;
    this.eventQueue = []; this.eventSerial = 0;
    this.eventRushObserved = false; this.eventPhantomObserved = false;
    this.seenEvents = new Set(); this.finishedRushCasts = new Set();
    this.phantomReleases = new Map(); this.interactionEvents = [];
    this.eventDiagnostics = []; this.eventCounts = {};
    if (!this.ready) return;
    this.interactionPreview = new PhantomInteractionPreview(scene, { search: options.search });
    for (const name of SPEED_EVENT_NAMES) {
      const listener = data => this.enqueue(name, data);
      this.listeners.push([name, listener]); scene.events.on(name, listener);
    }
  }

  get ownedSprites() { return [...super.ownedSprites, ...(this.interactionPreview?.ownedSprites || [])]; }

  paused() { return super.paused() || !!this.s.clocks?.worldPaused; }
  rushEventMode() { return this.eventRushObserved || !!this.s.encounter?.pressure?.rush; }
  phantomEventMode() {
    return this.eventPhantomObserved || typeof this.s.encounter?.pressure?.arsenal?.phantomEvent === 'function';
  }
  diagnose(message, data = {}) {
    this.eventDiagnostics.push({ message, ...data });
    if (this.eventDiagnostics.length > 32) this.eventDiagnostics.shift();
  }
  enqueue(name, value) {
    if (!this.ready || this.dead || !value || typeof value.castId !== 'string' || !value.castId
        || !Number.isFinite(value.worldMs) || value.worldMs < 0) return false;
    const rush = name.startsWith('rush-');
    if (rush && (!Number.isInteger(value.segment) || value.segment < 1 || !Number.isInteger(value.count) || value.count < value.segment)) return false;
    if (!rush && (!Number.isInteger(value.index) || value.index < 0 || !['purple', 'green'].includes(value.unit))) return false;
    const data = structuredClone(value);
    if (rush) this.eventRushObserved = true; else this.eventPhantomObserved = true;
    this.eventQueue.push({ name, data, sequence: ++this.eventSerial });
    if (this.eventQueue.length > 1024) { this.eventQueue.shift(); this.diagnose('event queue budget exceeded'); }
    return true;
  }
  eventKey(name, data) {
    const identity = name.startsWith('rush-') ? data.castId + ':' + data.segment : phantomId(data);
    const terrain = name === 'phantom-pass-terrain' ? ':' + JSON.stringify(data.terrain) : '';
    return name + ':' + identity + terrain;
  }
  rangeFor(data) {
    const live = this.s.encounter?.pressure?.rush;
    const configured = typeof this.rangeOption === 'function' ? this.rangeOption(this.s, data) : this.rangeOption;
    const range = live?.range ?? live?.tuning?.range ?? configured;
    if (positive(range)) return range;
    this.diagnose('rush range unavailable; warning bitmap withheld', { castId: data.castId, segment: data.segment });
    return null;
  }
  interaction(name, data) {
    const slot = SPEED_INTERACTION_SLOTS[name];
    if (!slot) return;
    // The delivered interaction package is authorized only for this explicit
    // technical preview. Caster separation and rush-hit still have empty slots.
    const delivered = name.startsWith('phantom-') && name !== 'phantom-release';
    const materialReady = delivered && !!this.interactionPreview?.ready;
    if (name.startsWith('phantom-')) this.interactionPreview?.enqueue(name, data);
    this.interactionEvents.push({ name, slot, data: structuredClone(data), materialReady,
      ...(materialReady ? { authorization: 'temporary-core-branch-technical-preview-only' } : {}) });
    if (this.interactionEvents.length > 128) this.interactionEvents.shift();
  }
  drain(now, cleanupOnly = false) {
    const remaining = [];
    for (const item of this.eventQueue) {
      if (item.data.worldMs > now || cleanupOnly && item.name !== 'rush-end') { remaining.push(item); continue; }
      const { name, data } = item, key = this.eventKey(name, data);
      if (this.seenEvents.has(key)) continue;
      if (name.startsWith('rush-') && this.finishedRushCasts.has(data.castId)) continue;
      this.seenEvents.add(key); this.eventCounts[name] = (this.eventCounts[name] || 0) + 1;
      if (this.seenEvents.size > 4096) this.seenEvents.delete(this.seenEvents.values().next().value);
      if (name === 'rush-warning') this.onRushWarning(data);
      else if (name === 'rush-dash') this.onRushDash(data);
      else if (name === 'rush-stop') this.onRushStop(data);
      else if (name === 'rush-end') this.onRushEnd(data);
      else if (name === 'phantom-release') {
        if (finite(data.spawnX, data.spawnY, data.endX, data.facing, data.speed) && data.speed > 0)
          this.phantomReleases.set(phantomId(data), data);
        else this.diagnose('phantom-release lacks actual spawn coordinates', { castId: data.castId, index: data.index });
      }
      this.interaction(name, data);
    }
    this.eventQueue = remaining.filter(item => !item.name.startsWith('rush-') || !this.finishedRushCasts.has(item.data.castId));
  }
  onRushWarning(data) {
    if (!finite(data.x, data.y, data.dx, data.dy, data.warningMs) || data.warningMs <= 0 || Math.hypot(data.dx, data.dy) < 1e-9) {
      this.diagnose('rush-warning lacks locked direction or warning time', { castId: data.castId, segment: data.segment }); return;
    }
    if (this.scare && !this.scare.ended) this.endRecord(this.scare, !!this.scare.eventStop);
    const sign = data.dx < 0 ? -1 : 1, range = this.rangeFor(data);
    const action = { kind: 'scare', castId: data.castId, at: data.worldMs, startX: 0, startY: 0, dir: sign, distance: range };
    const record = this.makeRecord(action, rushId(data), 'blue', data.x, data.y, sign, 'scare', this.s.boss);
    record.eventWarning = data; record.eventStage = 'warning'; record.warningMs = data.warningMs;
    record.segment = data.segment; record.count = data.count; record.range = range; this.scare = record;
  }
  onRushDash(data) {
    const record = this.records.get(rushId(data));
    if (!record || record.ended || !finite(data.x, data.y, data.dx, data.dy, data.speed)) return;
    record.eventDash = data; record.eventStage = 'rush'; record.action.rushAt = data.worldMs;
    record.rushAt = data.worldMs; record.sampleZoom = this.cameraZoom();
    this.history(record, data.x, data.y, data.worldMs);
    this.burst(record, 'startup-ring', data.worldMs, data.x, data.y - (128 - 80) * SPEED_PREVIEW_SPEC.mechScale);
  }
  onRushStop(data) {
    const record = this.records.get(rushId(data));
    if (!record || record.ended || !finite(data.x, data.y)) return;
    record.eventStop = data; record.eventStage = 'recover';
    this.removeWarning(record); record.position = { x: data.x, y: data.y };
    this.recover(record, this.now(), data.worldMs);
  }
  onRushEnd(data) {
    const complete = data.reason === 'complete';
    for (const record of [...this.records.values()]) if (record.kind === 'scare' && record.castId === data.castId) {
      if (!complete && record.ended) {
        for (const [id, tail] of [...this.tails]) if (tail.recordId === record.id) { this.drop(tail.sprite); this.tails.delete(id); }
        this.removeRecord(record);
      } else this.endRecord(record, complete);
    }
    if (this.scare?.castId === data.castId) this.scare = null;
    this.finishedRushCasts.add(data.castId);
    if (this.finishedRushCasts.size > 128) this.finishedRushCasts.delete(this.finishedRushCasts.values().next().value);
  }

  endRecord(record, complete) {
    const wasEnded = record.ended;
    const retiredSource = record.kind === 'slaughter' && record.strike?.done && record.source?.visible === false;
    super.endRecord(record, complete);
    if (!wasEnded && !complete && record.kind === 'slaughter')
      this.interactionPreview?.remove(record.castId, record.strike.index);
    if (retiredSource && record.source?.active !== false) record.source?.setVisible(false);
    // Segments share the physical Boss. Once its presentation has been restored
    // at the segment boundary, a retiring old ghost must not restore it again
    // while the next segment is hiding it beneath its own pose.
    if (!wasEnded && record.eventWarning) record.source = null;
  }

  history(record, x, y, at) {
    const last = record.history.at(-1);
    // Core emits release before moving in the same world update. The final
    // postupdate position is the actual observation for that clock, not a
    // second point at a made-up earlier time. Keep startup's event origin.
    if ((record.eventDash || record.eventRelease) && last && at === last.at && finite(x, y, at)) {
      const previous = record.history.at(-2);
      Object.assign(last, { x, y, distance: previous
        ? previous.distance + Math.hypot(x - previous.x, y - previous.y) : 0 });
      return;
    }
    super.history(record, x, y, at);
  }

  cleanDestroyedPhantoms() {
    for (const record of [...this.phantoms.values()]) {
      // An individual endpoint is not whole-cast completion. Hard cancellation
      // can destroy its source during recovery or after its tails were retired.
      const complete = Number.isFinite(record.strike?.endedAt)
        && record.action.strikes?.every(strike => strike.done || strike.skipped);
      if (record.source?.active === false && !complete) {
        if (record.ended) {
          for (const [id, tail] of [...this.tails]) if (tail.recordId === record.id) {
            this.drop(tail.sprite); this.tails.delete(id);
          }
          this.removeRecord(record);
        } else this.endRecord(record, false);
        this.phantomReleases.delete(record.id);
        this.eventQueue = this.eventQueue.filter(item => item.name.startsWith('rush-') || phantomId(item.data) !== record.id);
        this.interactionPreview?.remove(record.castId, record.strike.index);
      }
    }
  }

  warning(record, action, now) {
    if (!record.eventWarning) return super.warning(record, action, now);
    if (!positive(record.range)) { record.phase = record.stage = 'warning'; this.actor(record, 0); return; }
    super.warning(record, action, now);
    const w = record.eventWarning, direction = Math.atan2(w.dy, w.dx) - (record.facing < 0 ? Math.PI : 0);
    const cos = Math.cos(direction), sin = Math.sin(direction);
    for (const part of record.warningSegments || []) {
      if (!part.localPosition) part.localPosition = { x: part.sprite.x, y: part.sprite.y };
      const p = part.localPosition;
      part.sprite.setPosition(w.x + p.x * cos - p.y * sin, w.y + p.x * sin + p.y * cos).setRotation(direction);
    }
    record.warningDirection = { x: w.dx, y: w.dy, rotation: direction };
  }
  rush(record, now, releaseAt, departure) {
    if (record.kind === 'slaughter' && this.phantomEventMode()) {
      const event = this.phantomReleases.get(record.id);
      if (!event) { this.hide(record.strike?.warning); this.warning(record, record.action, now); return; }
      releaseAt = event.worldMs; departure = { x: event.spawnX, y: event.spawnY };
      record.eventRelease = event;
    }
    super.rush(record, now, releaseAt, departure);
  }
  syncEventRush(now) {
    const record = this.scare;
    if (!record || record.ended || !record.eventWarning) return;
    if (positive(record.range)) this.hide(this.s.encounter?.pressure?.fx);
    else this.restore(this.s.encounter?.pressure?.fx);
    const body = this.s.boss?.body;
    if (record.eventStage !== 'recover' && body?.center && finite(body.center.x, body.bottom))
      record.position = { x: body.center.x, y: body.bottom };
    if (record.eventStage === 'warning') this.warning(record, record.action, now);
    else if (record.eventStage === 'rush' && record.eventDash) {
      this.flashWarning(record, record.action, now);
      this.rush(record, now, record.eventDash.worldMs, { x: record.eventDash.x, y: record.eventDash.y });
    } else if (record.eventStage === 'recover' && record.eventStop) {
      this.removeWarning(record); record.position = { x: record.eventStop.x, y: record.eventStop.y };
      this.recover(record, now, record.eventStop.worldMs);
    }
  }
  update() {
    if (!this.ready || this.dead) return;
    const now = this.now();
    if (this.lastClock !== null && now < this.lastClock) { this.clear('clock rollback'); this.lastClock = now; return; }
    if (this.s.inspection || this.s.encounter?.result) { this.clear(this.s.inspection ? 'inspection' : 'result'); this.lastClock = now; return; }
    if (this.paused()) { this.drain(now, true); this.cleanDestroyedPhantoms(); return; }
    this.lastClock = now; this.drain(now);
    const pressure = this.s.encounter?.pressure;
    if (this.rushEventMode()) {
      this.syncEventRush(now);
      if (this.scare && !this.scare.ended) for (const sprite of pressure?.rush?.trails || []) this.hide(sprite);
    } else this.syncScare(pressure?.action, now);
    this.syncPhantoms(pressure?.arsenal?.action, now);
    this.renderTails(now);
    this.interactionPreview?.update(now);
    const activeCast = pressure?.arsenal?.action?.castId;
    for (const [id, data] of this.phantomReleases) if (data.castId !== activeCast && !this.records.has(id)) this.phantomReleases.delete(id);
    this.metrics.maxOwned = Math.max(this.metrics.maxOwned, this.ownedSprites.length);
    for (const sprite of [...this.hidden.keys()]) if (sprite.active === false) this.hidden.delete(sprite);
  }
  clear(reason = 'cancel') {
    super.clear(reason);
    this.interactionPreview?.clear(reason);
    this.eventQueue = []; this.seenEvents?.clear(); this.finishedRushCasts?.clear(); this.phantomReleases?.clear();
    this.interactionEvents = []; this.eventCounts = {}; this.eventDiagnostics = [];
    this.eventRushObserved = false; this.eventPhantomObserved = false;
  }
  destroy() {
    if (this.dead) return;
    super.destroy();
    this.interactionPreview?.destroy();
  }

  presentationState() {
    const base = super.presentationState(), record = this.scare;
    return { ...base, adapter: 'skill-observation-events',
      eventModes: { rush: this.rushEventMode(), phantom: this.phantomEventMode() },
      eventCounts: { ...this.eventCounts }, queuedEvents: this.eventQueue.length,
      rushSegment: record?.eventWarning ? { castId: record.castId, segment: record.segment, count: record.count,
        warningMs: record.warningMs, warningAt: record.eventWarning.worldMs, releaseAt: record.eventDash?.worldMs,
        stopAt: record.eventStop?.worldMs, range: record.range, direction: record.warningDirection ?? null } : null,
      interactionSlots: { ...SPEED_INTERACTION_SLOTS }, interactions: structuredClone(this.interactionEvents),
      diagnostics: structuredClone(this.eventDiagnostics),
      phantomReleaseCount: this.phantomReleases.size,
      interactionPreview: this.interactionPreview?.presentationState() ?? null,
      limitations: [...base.limitations,
        'Phantom interactions are temporary technical preview candidates, not formally approved.',
        'Rush-hit and caster separation have no delivered animated package; those slots remain empty.'] };
  }
}



