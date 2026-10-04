import ShaftJetPresentation, { shaftJetGeometry } from './ShaftJetPresentation.js';
import { SHAFT_JET_TUNING } from '../full-port/FullPortShaftJet.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const validId = value => typeof value === 'string' && value.length > 0 || typeof value === 'number' && Number.isFinite(value);
const MAX_COLUMNS = 4, MAX_OBJECTS = 320;

/** Real v2 events/state feed the existing native artwork; no independent projectile clock. */
export default class ShaftJetRuntimePresentation extends ShaftJetPresentation {
  constructor(scene, { assets, review = false, stateReader, fadeMs = SHAFT_JET_TUNING.fade,
    sustainMs = SHAFT_JET_TUNING.sustain } = {}) {
    super(scene, { assets, review, drawWarning: false, subscribe: false, maxObjects: MAX_OBJECTS });
    this.groups = new Map();
    this.endedCasts = new Set();
    this.fadeMs = Number.isFinite(fadeMs) && fadeMs > 0 ? fadeMs : SHAFT_JET_TUNING.fade;
    this.sustainMs = Number.isFinite(sustainMs) && sustainMs >= 0 ? sustainMs : SHAFT_JET_TUNING.sustain;
    this.stateReader = stateReader === false ? null : typeof stateReader === 'function' ? stateReader
      : () => scene.encounter?.pressure?.shaftJet?.presentationState?.();
    this.listeners = [
      ['shaft-jet-warning', data => this.play('shaft-jet.warning', data)],
      ['shaft-jet-erupt', data => this.play('shaft-jet.erupt', data)],
      ['shaft-jet-front', data => this.play('shaft-jet.front', data)],
      ['shaft-jet-sustain', data => this.play('shaft-jet.sustain', data)],
      ['shaft-jet-end', data => this.play('shaft-jet.end', data)],
      ['postupdate', () => this.update()],
      ['shutdown', () => this.destroy()]
    ];
    for (const [event, fn] of this.listeners) scene.events.on(event, fn);
  }

  normalizeColumn(column) {
    if (!validId(column?.id)) return null;
    const geometry = shaftJetGeometry({ x: column.x, width: column.width, top: column.topY,
      bottom: column.bottomY, frontY: column.frontY });
    return geometry ? { id: column.id, x: geometry.x, width: geometry.width, topY: geometry.top,
      bottomY: geometry.bottom, frontY: geometry.frontY ?? geometry.bottom,
      stage: column.stage || 'warning', topAt: column.topAt, sustainMs: this.sustainMs } : null;
  }

  warning(data, now) {
    if (!Array.isArray(data.columns) || !Number.isFinite(data.warningMs) || data.warningMs <= 0) return;
    this.clearCast(data.castId);
    this.endedCasts.delete(data.castId);
    const group = { castId: data.castId, warningAt: Number.isFinite(data.at) ? data.at : now,
      warningMs: data.warningMs, releasedAt: data.releasedAt, review: this.review || data.review === true, columns: new Map() };
    for (const input of data.columns.slice(0, MAX_COLUMNS)) {
      const column = this.normalizeColumn(input);
      if (column && !group.columns.has(column.id)) group.columns.set(column.id, column);
    }
    if (!group.columns.size) return;
    this.groups.set(group.castId, group);
    for (const column of group.columns.values()) this.applyColumn(group, column, now);
  }

  applyColumn(group, column, now) {
    if (column.stage === 'done') {
      const record = this.findRecord(group.castId, column.id);
      if (record) this.remove(record);
      return;
    }
    // Fade follows the core's actual top timestamp and hold duration; never a post-end tail.
    const fadeAt = Number.isFinite(column.topAt) ? column.topAt + column.sustainMs : null;
    const fade = column.stage === 'fade' ? fadeAt === null ? 1 : clamp((now - fadeAt) / this.fadeMs, 0, 1) : 0;
    super.play('shaft-jet.state', { castId: group.castId, columnId: column.id,
      x: column.x, width: column.width, top: column.topY, bottom: column.bottomY, frontY: column.frontY,
      stage: column.stage, warningAt: group.warningAt, warningMs: group.warningMs,
      releasedAt: Number.isFinite(group.releasedAt) ? group.releasedAt : now,
      authoritativeFadeProgress: fade, review: group.review });
  }

  play(name, data = {}) {
    if (this.dead || !this.ready || !validId(data.castId)) return;
    const now = this.now();
    this.syncClock(now);
    if (name === 'shaft-jet.end') { this.endedCasts.add(data.castId); this.clearCast(data.castId); return; }
    if (this.paused() || !this.review && !data.review && (this.s.inspection || this.s.encounter?.result)) return;
    if (name === 'shaft-jet.warning') { this.warning(data, now); return; }
    const group = this.groups.get(data.castId), column = group?.columns.get(data.columnId);
    if (!column) return;
    if (name === 'shaft-jet.erupt') {
      column.stage = 'rise';
      if (!Number.isFinite(group.releasedAt)) group.releasedAt = now;
      // The supplied speed describes gameplay. It does not drive a second visual front.
    } else if (name === 'shaft-jet.front') {
      if (!Number.isFinite(data.frontY)) return;
      column.frontY = clamp(data.frontY, column.topY, column.bottomY);
    } else if (name === 'shaft-jet.sustain') {
      column.stage = 'sustain';
      if (Number.isFinite(data.durationMs) && data.durationMs >= 0) column.sustainMs = data.durationMs;
    } else return;
    this.applyColumn(group, column, now);
  }

  syncState(now) {
    if (!this.stateReader) return;
    const snapshot = this.stateReader();
    if (snapshot === undefined) return;
    if (snapshot === null) { this.clear(); return; }
    if (!validId(snapshot.castId) || !Array.isArray(snapshot.columns)) return;
    if (this.endedCasts.has(snapshot.castId)) return;
    let group = this.groups.get(snapshot.castId);
    if (!group) {
      this.warning(snapshot, now);
      group = this.groups.get(snapshot.castId);
      if (!group) return;
    }
    if (Number.isFinite(snapshot.releasedAt)) group.releasedAt = snapshot.releasedAt;
    if (Number.isFinite(snapshot.at)) group.warningAt = snapshot.at;
    const seen = new Set();
    for (const input of snapshot.columns.slice(0, MAX_COLUMNS)) {
      const source = this.normalizeColumn(input);
      if (!source || seen.has(source.id)) continue;
      seen.add(source.id);
      let column = group.columns.get(source.id);
      if (!column) { column = source; group.columns.set(source.id, column); }
      // Persist the per-column duration received by sustain; the core provides geometry and exact front.
      const duration = column.sustainMs;
      Object.assign(column, source, { sustainMs: duration });
      this.applyColumn(group, column, now);
    }
    for (const [id, column] of group.columns) if (!seen.has(id)) {
      const record = this.findRecord(group.castId, id);
      if (record) this.remove(record);
      group.columns.delete(id);
    }
    for (const id of [...this.groups.keys()]) if (id !== snapshot.castId) this.clearCast(id);
  }

  update() {
    if (this.dead || !this.ready) return;
    const now = this.now();
    this.syncClock(now);
    if (this.paused()) return;
    if (!this.review && (this.s.inspection || this.s.encounter?.result)) { this.clear(); return; }
    this.syncState(now);
    this.render(now);
  }

  clearCast(castId) {
    for (const record of [...this.records.values()]) if (record.castId === castId) this.remove(record);
    this.groups.delete(castId);
  }
  clear() { super.clear(); this.groups?.clear(); this.endedCasts?.clear(); }
}
