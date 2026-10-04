import VfxAssetPackage, { packageKey, sheetKey } from './VfxAssetPackage.js';
import { SHAFT_JET_TUNING } from '../full-port/FullPortShaftJet.js';

const ID = 'skill.shaft-jet', BASE = 'assets/vfx/skills/shaft-jet';
const SCALE = 25 / 12, MAX_OBJECTS = 512, MAX_COLUMNS = 4, MAX_FLOORS = 6;
const GRATE = 'generated-nozzle-warning-static', RIPPLE = 'pressure-base-ripple';
const EDGE = 'pressure-graphic-edge-left', DASH = 'pressure-graphic-edge-dashed';
const CORNER = 'pressure-graphic-corner-top-left', ARROW = 'pressure-graphic-arrow-up';
const LINE = 'pressure-front-line', CLOUD = 'pressure-steam-front';
const LEAK = 'pressure-steam-leak', FRAGMENTS = 'pressure-steam-fragments';
const SHEETS = [GRATE, RIPPLE, EDGE, DASH, CORNER, ARROW, LINE, CLOUD, LEAK, FRAGMENTS];
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const finite = (...values) => values.every(Number.isFinite);
const intersects = (a, b) => !b || a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
const validId = value => typeof value === 'string' && value.length > 0 || typeof value === 'number' && Number.isFinite(value);

// These are the approved compose() palettes; variants recolor existing pixels only.
export const SHAFT_JET_WARNING_VARIANTS = Object.freeze({
  'edge-hot': { sheet: EDGE, palette: [0xfff4e0, 0xffdc89, 0xffb44a] },
  'edge-warm': { sheet: EDGE, palette: [0xffb44a, 0xff792e] },
  'edge-danger': { sheet: EDGE, palette: [0xff4c20, 0xff792e, 0xe63c1a] },
  'edge-flash': { sheet: EDGE, palette: [0xfff4e0] },
  'arrow-warm': { sheet: ARROW, palette: [0xffdc89, 0xffb44a, 0xff792e] },
  'arrow-danger': { sheet: ARROW, palette: [0xff4c20, 0xff792e] },
  'arrow-flash': { sheet: ARROW, palette: [0xfff4e0] },
  'corner-flash': { sheet: CORNER, palette: [0xfff4e0] },
  'front-flash': { sheet: LINE, palette: [0xfff4e0] }
});

/** Exactly the preview's Euclidean nearest-RGB mapping; alpha and zero-alpha pixels are preserved. */
export function shaftJetWarningRecolor(rgba, palette) {
  if (!rgba || rgba.length % 4 || !Array.isArray(palette) || palette.length === 0) throw new Error('Invalid pressure-warning pixel data/palette');
  const colors = palette.map(hex => [(hex >>> 16) & 255, (hex >>> 8) & 255, hex & 255]);
  const output = new Uint8ClampedArray(rgba), lookup = new Map();
  for (let i = 0; i < output.length; i += 4) {
    if (output[i + 3] === 0) continue;
    const r = output[i], g = output[i + 1], b = output[i + 2], key = r * 65536 + g * 256 + b;
    let color = lookup.get(key);
    if (!color) {
      let distance = Infinity;
      for (const candidate of colors) {
        const d = (r - candidate[0]) ** 2 + (g - candidate[1]) ** 2 + (b - candidate[2]) ** 2;
        if (d < distance) { distance = d; color = candidate; }
      }
      lookup.set(key, color);
    }
    output[i] = color[0]; output[i + 1] = color[1]; output[i + 2] = color[2];
  }
  return output;
}

/** Presentation only. The final cue occupies the last 200ms of the existing warning. */
export function shaftJetWarningPhase(age, warningMs) {
  const duration = Math.max(1, warningMs), finalMs = Math.min(200, duration);
  const rampMs = duration - finalMs, time = clamp(age, 0, duration);
  const progress = rampMs > 0 ? clamp(time / rampMs, 0, 1) : 1;
  const late = time >= rampMs, last = late ? (time - rampMs) / finalMs : 0;
  const seconds = time / 1000;
  return { age: time, progress, late, flash: late && time - rampMs < Math.min(80, finalMs),
    insetPx: late ? Math.round(4 * Math.sin(Math.PI * last)) : 0,
    heat: Math.min(3, Math.floor(progress * 4)),
    scrollPx: Math.round(32 * seconds + 160 * seconds ** 3 / (3 * (duration / 1000) ** 2)) % 120,
    density: clamp(Math.floor((progress - .36) * 6), 0, 3) };
}

/** Actual, current map top faces only. No fixed floor coordinates or collision writes. */
export function shaftJetWarningFloors(column, rects, limit = MAX_FLOORS) {
  if (!Number.isFinite(limit) || limit <= 0) return [];
  const left = column.x - column.width / 2, right = column.x + column.width / 2;
  const candidates = [];
  for (const rect of rects || []) {
    const [x, y, width, height] = Array.isArray(rect) ? rect : [rect.x, rect.y, rect.w ?? rect.width, rect.h ?? rect.height];
    if (!finite(x, y, width, height) || width <= 0 || height <= 0 || x >= right || x + width <= left || y < column.topY || y > column.bottomY) continue;
    const overlapLeft = Math.max(left, x), overlapRight = Math.min(right, x + width);
    candidates.push({ x: clamp(column.x, overlapLeft, overlapRight), y, left: overlapLeft, right: overlapRight });
  }
  candidates.sort((a, b) => b.y - a.y || Math.abs(a.x - column.x) - Math.abs(b.x - column.x));
  const points = [];
  for (const point of candidates) {
    if (!points.some(old => Math.abs(old.y - point.y) < 1)) points.push(point);
    if (points.length >= limit) break;
  }
  return points;
}

/** Only live building slabs locate the effect's outlet; map grate artwork is never consulted. */
export function shaftJetWarningFloorRows(arena) {
  if (!arena?.data) return arena?.allRects ?? arena?.solidRects ?? [];
  const active = new Set(arena.allRects || []), rows = [];
  for (const r of [...(arena.data.solids || []), ...(arena.data.platforms || [])]) {
    if (!finite(r.x, r.y, r.w, r.h) || r.w <= r.h || r.partition || r.shaftWall) continue;
    const row = arena.rectBindings?.get(r.id);
    if (row && active.has(row)) rows.push(row);
  }
  return rows;
}

/** Lock one outlet at the event X and its starting slab top, never a later crossed platform. */
export function shaftJetWarningOrigin(column, points = []) {
  if (!column || !finite(column.x, column.bottomY)) return null;
  const surface = points.find(p => finite(p.x, p.y) && Math.abs(p.x - column.x) <= 1e-6 &&
    column.bottomY >= p.y && column.bottomY - p.y <= (SHAFT_JET_TUNING.bottomOffset ?? 0) + 1);
  return surface ? { x: column.x, y: surface.y } : null;
}
/** Approved pressure-warning textures; this object never controls the real front or damage. */
export default class ShaftJetWarningEffects {
  static preload(scene) { VfxAssetPackage.preload(scene, ID, BASE, { sheets: SHEETS }); }

  constructor(scene, { assets, review = false, variants } = {}) {
    this.s = scene;
    this.assets = assets || new VfxAssetPackage(scene, ID);
    this.ready = this.assets.manifest.authorizedForCoreIntegration === true && SHEETS.every(id => this.assets.sheets.has(id));
    this.variants = this.ready ? variants || this.prepareVariants() : new Map();
    this.ready = this.ready && Object.keys(SHAFT_JET_WARNING_VARIANTS).every(id => this.variants.has(id));
    this.records = new Map();
    this.review = review === true;
    this.lastClock = this.now();
    this.dead = false;
    this.listeners = [
      ['shaft-jet-warning', data => this.play('shaft-jet.warning', data)],
      ['shaft-jet-erupt', data => this.play('shaft-jet.erupt', data)],
      ['shaft-jet-end', data => this.play('shaft-jet.end', data)],
      ['postupdate', () => this.update()],
      ['shutdown', () => this.destroy()]
    ];
    for (const [event, fn] of this.listeners) scene.events.on(event, fn);
  }

  prepareVariants() {
    const variants = new Map(), textures = this.s.textures;
    if (!textures?.get || !textures?.addCanvas || typeof document === 'undefined') return variants;
    for (const [id, definition] of Object.entries(SHAFT_JET_WARNING_VARIANTS)) {
      const key = packageKey(ID) + ':variant:' + id;
      if (!textures.exists(key)) {
        const source = textures.get(sheetKey(ID, definition.sheet))?.getSourceImage?.();
        if (!source) return new Map(); // No approximate tint fallback for missing source artwork.
        const sheet = this.assets.sheets.get(definition.sheet), canvas = document.createElement('canvas');
        canvas.width = sheet.frameWidth; canvas.height = sheet.frameHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return new Map();
        context.drawImage(source, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        pixels.data.set(shaftJetWarningRecolor(pixels.data, definition.palette));
        context.putImageData(pixels, 0, 0);
        const texture = textures.addCanvas(key, canvas);
        texture.add(0, 0, 0, 0, canvas.width, canvas.height);
      }
      variants.set(id, key);
    }
    return variants;
  }

  get ownedSprites() { return [...this.records.values()].flatMap(record => [...record.sprites.values()]); }
  now() { return Number.isFinite(this.s.encounter?.clock) ? this.s.encounter.clock : 0; }
  paused() { return this.s.overviewOpen || this.s.exporting || this.s.sys?.isPaused?.(); }
  syncClock(now) { if (now < this.lastClock) this.clear(); this.lastClock = now; }

  play(name, data = {}) {
    if (this.dead || !this.ready || !validId(data.castId)) return;
    const now = this.now();
    this.syncClock(now);
    if (name === 'shaft-jet.erupt' || name === 'shaft-jet.end') {
      for (const record of [...this.records.values()]) {
        if (record.castId === data.castId && (name === 'shaft-jet.end' || data.columnId === undefined || record.columnId === data.columnId)) this.remove(record);
      }
      return;
    }
    if (name !== 'shaft-jet.warning' || this.paused() || !Array.isArray(data.columns) || !Number.isFinite(data.warningMs) || data.warningMs <= 0) return;
    const review = this.review || data.review === true;
    if (!review && (this.s.inspection || this.s.encounter?.result)) return;
    // Repeated group delivery replaces only this cast, preserving unrelated casts.
    for (const record of [...this.records.values()]) if (record.castId === data.castId) this.remove(record);
    const ids = new Set();
    for (const column of data.columns.slice(0, MAX_COLUMNS)) {
      if (!validId(column?.id) || ids.has(column.id) || !finite(column.x, column.width, column.topY, column.bottomY) || column.width <= 0 || column.topY >= column.bottomY) continue;
      ids.add(column.id);
      const origin = shaftJetWarningOrigin(column, shaftJetWarningFloors(column, shaftJetWarningFloorRows(this.s.arena)));
      const key = Object.freeze({ castId: data.castId, columnId: column.id });
      this.records.set(key, { key, castId: data.castId, columnId: column.id, index: ids.size - 1,
        column: { id: column.id, x: column.x, width: column.width, topY: column.topY, bottomY: column.bottomY },
        origin, warningAt: Number.isFinite(data.at) ? data.at : now, warningMs: data.warningMs, review, sprites: new Map() });
    }
    this.render(now);
  }

  view() {
    const v = this.s.cameras?.main?.worldView;
    return v && finite(v.x, v.y, v.width, v.height) && v.width > 0 && v.height > 0
      ? { left: v.x - 320, right: v.x + v.width + 320, top: v.y - 120, bottom: v.y + v.height + 120 } : null;
  }

  // Placement starts from a mirrored registration point, then maps the visible crop back into source pixels.
  stamp(specs, id, key, x, y, { frame = 0, alpha = 1, depth = 600, flip = false, variant, clip, priority = 2 } = {}, view) {
    const sheet = this.assets.sheets.get(id);
    const px = flip ? sheet.frameWidth - sheet.pivot.x : sheet.pivot.x;
    const fullLeft = x - px * SCALE, fullTop = y - sheet.pivot.y * SCALE;
    const fullRight = fullLeft + sheet.frameWidth * SCALE, fullBottom = fullTop + sheet.frameHeight * SCALE;
    const rect = { left: clip ? Math.max(fullLeft, clip.left) : fullLeft, right: clip ? Math.min(fullRight, clip.right) : fullRight,
      top: clip ? Math.max(fullTop, clip.top) : fullTop, bottom: clip ? Math.min(fullBottom, clip.bottom) : fullBottom };
    if (rect.right <= rect.left || rect.bottom <= rect.top || !intersects(rect, view)) return;
    const sourceLeft = (rect.left - fullLeft) / SCALE, sourceRight = (rect.right - fullLeft) / SCALE;
    specs.push({ id, key, x, y, frame, alpha, depth, flip, variant, priority,
      rect, crop: [flip ? sheet.frameWidth - sourceRight : sourceLeft, (rect.top - fullTop) / SCALE,
        sourceRight - sourceLeft, (rect.bottom - rect.top) / SCALE] });
  }

  // A row begins at the region's authored origin, independent of culling. The last row is clipped.
  vertical(specs, id, prefix, x, top, bottom, options, view, variantAt) {
    if (bottom <= top) return;
    const sheet = this.assets.sheets.get(id), step = sheet.frameHeight * SCALE;
    const first = view ? Math.max(0, Math.floor((view.top - top) / step)) : 0;
    const last = view ? Math.min(Math.ceil((bottom - top) / step), Math.ceil((view.bottom - top) / step)) : Math.ceil((bottom - top) / step);
    for (let row = first; row < last; row++) {
      const y = top + row * step, height = Math.min(step, bottom - y);
      this.stamp(specs, id, prefix + ':' + row, x, y + sheet.pivot.y * SCALE,
        { ...options, variant: variantAt?.(y + height / 2) ?? options.variant,
          clip: { left: -Infinity, right: Infinity, top, bottom } }, view);
    }
  }

  specifications(record, now, view) {
    const c = record.column, p = shaftJetWarningPhase(now - record.warningAt, record.warningMs), specs = [];
    const left = c.x - c.width / 2, right = c.x + c.width / 2, height = c.bottomY - c.topY;
    const front = p.progress >= 1 ? c.topY : clamp(c.bottomY - Math.round(height / SCALE * p.progress) * SCALE, c.topY, c.bottomY), inset = p.insetPx * SCALE;
    const inner = { left: left + 12 * SCALE, right: right - 12 * SCALE, top: front, bottom: c.bottomY };
    const rects = this.s.arena?.allRects ?? this.s.arena?.solidRects ?? [];
    const floors = shaftJetWarningFloors(c, rects);
    const heatVariant = y => p.flash ? 'edge-flash' : c.bottomY - y < 96 * SCALE ? 'edge-hot' : c.bottomY - y < 192 * SCALE ? 'edge-warm' : 'edge-danger';
    // Precise ceiling corners and empty dashed outer bounds are visible from warning entry.
    for (const [side, x, flip] of [['left', left, false], ['right', right, true]]) {
      this.stamp(specs, CORNER, 'corner-' + side, x + (flip ? -inset : inset), c.topY,
        { flip, alpha: p.flash ? .70 : .58, variant: p.flash ? 'corner-flash' : undefined, depth: 611, priority: -1 }, view);
      this.vertical(specs, DASH, 'dash-' + side, x, c.topY, front,
        { flip, alpha: .32, depth: 600, priority: 0 }, view);
      this.vertical(specs, EDGE, 'edge-' + side, x + (flip ? -inset : inset), front, c.bottomY,
        { flip, alpha: p.flash ? .62 : .46, depth: 602, priority: 0 }, view, heatVariant);
    }
    // One generated outlet at the locked start slab. Crossed levels only emit weak steam.
    const origin = record.origin;
    if (origin) {
      this.stamp(specs, GRATE, 'grate-0', origin.x, origin.y,
        { frame: 0, alpha: .55 + .15 * p.heat, depth: 605, priority: 1 }, view);
      this.stamp(specs, RIPPLE, 'ripple', origin.x, origin.y,
        { frame: (Math.floor(p.age / (90 - 30 * p.progress)) + record.index) % 6,
          alpha: .28 + .20 * p.heat / 3, depth: 604, priority: 2 }, view);
    }
    for (let i = 0; i < floors.length; i++) {
      const floor = floors[i];
      if (front <= floor.y && (!origin || Math.abs(floor.y - origin.y) >= 1)) this.stamp(specs, LEAK, 'leak-' + i, floor.x, floor.y,
        { frame: (Math.floor(p.age / 80) + record.index) % 6, alpha: .55 + .10 * p.heat, depth: 607, priority: 3 }, view);
    }
    // Native arrows ascend at an accelerating speed, with a second sparse lane appearing in discrete alpha levels.
    for (let lane = 0; lane < 2; lane++) {
      if (lane === 1 && p.density === 0) continue;
      const start = c.bottomY - (lane * 60 + p.scrollPx - 120) * SCALE, step = 120 * SCALE;
      const first = view ? Math.max(0, Math.floor((start - view.bottom - 48 * SCALE) / step)) : 0;
      const last = Math.ceil((start - Math.max(c.topY - 96 * SCALE, view ? view.top - 48 * SCALE : -Infinity)) / step);
      for (let row = first; row < last; row++) {
        const y = start - row * step;
        this.stamp(specs, ARROW, 'arrow-' + lane + '-' + row, c.x, y,
          { alpha: p.flash ? .64 : lane === 0 ? .38 : [0, .12, .22, .32][p.density],
            depth: 603, variant: p.flash ? 'arrow-flash' : c.bottomY - y < 160 * SCALE ? 'arrow-warm' : 'arrow-danger', clip: inner, priority: 2 }, view);
      }
    }
    const h = height / SCALE, distances = [12, 66, 120, Math.max(180, Math.round(h * .36)), Math.round(h * .58), Math.round(h * .78)];
    for (let j = 0; j < 6; j++) {
      this.stamp(specs, FRAGMENTS, 'fragments-' + j, c.x + [-12, 12, 0][j % 3] * SCALE, c.bottomY - distances[j] * SCALE + 48 * SCALE,
        { frame: (Math.floor(p.age / 60) + j) % 6, alpha: [.64, .50, .42, .28, .20, .16][j], depth: 608, clip: inner, priority: 3 }, view);
    }
    this.stamp(specs, CLOUD, 'cloud', c.x, front,
      { frame: (Math.floor(p.age / 80) + record.index) % 6, alpha: .60, depth: 609, priority: 1 }, view);
    // Width varies by native repetition and an end crop; no scaleX/scaleY or rectangular fills.
    const lineWidth = this.assets.sheets.get(LINE).frameWidth * SCALE, span = right - left - 2 * inset;
    const first = view ? Math.max(0, Math.floor((view.left - left - inset) / lineWidth)) : 0;
    const last = Math.ceil(span / lineWidth);
    for (let col = first; col < last; col++) {
      const x = left + inset + col * lineWidth;
      this.stamp(specs, LINE, 'front-' + col, x + this.assets.sheets.get(LINE).pivot.x * SCALE, front,
        { alpha: p.flash ? .78 : .70, variant: p.flash ? 'front-flash' : undefined, depth: 610, clip: { left: left + inset, right: right - inset, top: front, bottom: front + 2 * SCALE }, priority: -1 }, view);
    }
    return specs;
  }

  render(now) {
    const view = this.view(), desired = new Map(), all = [];
    for (const record of this.records.values()) {
      desired.set(record.key, new Map());
      for (const spec of this.specifications(record, now, view)) all.push({ record, spec });
    }
    all.sort((a, b) => a.spec.priority - b.spec.priority);
    for (const { record, spec } of all.slice(0, MAX_OBJECTS)) desired.get(record.key).set(spec.key, spec);
    for (const record of this.records.values()) {
      const next = desired.get(record.key);
      for (const [key, sprite] of record.sprites) if (!next.has(key)) { sprite.destroy(); record.sprites.delete(key); }
      for (const [key, spec] of next) {
        let sprite = record.sprites.get(key);
        if (!sprite) { sprite = this.assets.create(spec.id, spec.x, spec.y, spec.depth); record.sprites.set(key, sprite); }
        sprite.setTexture(spec.variant ? this.variants.get(spec.variant) : sheetKey(ID, spec.id), spec.frame);
        this.assets.place(sprite, spec.id, spec.x, spec.y, spec.flip);
        sprite.setDepth(spec.depth).setAlpha(spec.alpha).setCrop(...spec.crop);
        sprite.clearTint();
      }
    }
  }

  update() {
    if (this.dead || !this.ready) return;
    const now = this.now();
    this.syncClock(now);
    if (this.paused()) return;
    for (const record of [...this.records.values()]) if (now - record.warningAt >= record.warningMs || !record.review && (this.s.inspection || this.s.encounter?.result)) this.remove(record);
    this.render(now);
  }
  remove(record) {
    for (const sprite of record.sprites.values()) sprite.destroy();
    record.sprites.clear();
    this.records.delete(record.key);
  }
  clear() { for (const record of [...this.records.values()]) this.remove(record); }
  destroy() {
    if (this.dead) return;
    this.clear();
    for (const [event, fn] of this.listeners) this.s.events.off(event, fn);
    this.listeners.length = 0;
    this.dead = true;
  }
}
