import VfxAssetPackage, { animationSample } from './VfxAssetPackage.js';

const ID = 'common.steam', BASE = 'assets/vfx/common/steam';
const SCALE = 25 / 12, MAX_OBJECTS = 180, DISSIPATE_MS = 750;
const IDS = ['steam-front', 'steam-body', 'steam-base', 'steam-core', 'steam-smoke', 'steam-warning'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (...values) => values.every(Number.isFinite);

/** Read-only geometry. The core's advancing front, rather than elapsed time, reveals the column. */
export function shaftJetGeometry(data) {
  if (!finite(data?.x, data?.width, data?.top, data?.bottom) || data.width <= 0 || data.top >= data.bottom) return null;
  const frontY = Number.isFinite(data.frontY) ? clamp(data.frontY, data.top, data.bottom) : null;
  return { x: data.x, width: data.width, left: data.x - data.width / 2, right: data.x + data.width / 2,
    top: data.top, bottom: data.bottom, frontY };
}

/** Disjoint native cap/body areas. Short travel clips both caps at one shared seam. */
export function shaftJetSections(geometry, frontSheet, baseSheet, { frontJoinY = frontSheet.frameHeight, baseJoinY = 0 } = {}) {
  const g = geometry;
  if (!g || !Number.isFinite(g.frontY) || g.frontY >= g.bottom) return null;
  const frontScale = frontSheet.scale.numerator / frontSheet.scale.denominator;
  const baseScale = baseSheet.scale.numerator / baseSheet.scale.denominator;
  const headLength = (frontJoinY - frontSheet.pivot.y) * frontScale;
  const baseLength = (baseSheet.pivot.y - baseJoinY) * baseScale;
  const length = g.bottom - g.frontY;
  const short = length < headLength + baseLength;
  const sharedSeam = g.frontY + length * headLength / (headLength + baseLength);
  const headEnd = short ? sharedSeam : g.frontY + headLength;
  const baseStart = short ? sharedSeam : g.bottom - baseLength;
  const rect = (top, bottom) => ({ left: g.left, right: g.right, top, bottom });
  return { front: rect(g.frontY, headEnd), body: rect(headEnd, baseStart), base: rect(baseStart, g.bottom) };
}

/** Delivered sprite artwork only. This adapter never owns collision, damage, lift motion or a projectile clock. */
export default class ShaftJetPresentation {
  static preload(scene) { VfxAssetPackage.preload(scene, ID, BASE); }

  constructor(scene, { assets, review = false } = {}) {
    this.s = scene;
    this.assets = assets || new VfxAssetPackage(scene, ID);
    this.ready = IDS.every(id => this.assets.sheets.has(id) && this.assets.animations.has(id)) &&
      ['steam-front', 'steam-base'].every(id => this.assets.manifest.frameData[id].every(frame => {
        const join = frame.sockets.bodyJoin, sheet = this.assets.sheets.get(id);
        return finite(join?.x, join?.y) && join.x === sheet.pivot.x &&
          (id === 'steam-front' ? join.y > sheet.pivot.y && join.y <= sheet.frameHeight : join.y >= 0 && join.y < sheet.pivot.y);
      }));
    this.records = new Map();
    this.review = review === true;
    this.dead = false;
    this.lastClock = this.now();
    this.listeners = [
      ['shaft-jet-warning', data => this.play('shaft-jet.warning', data)],
      ['shaft-jet-fired', data => this.play('shaft-jet.fired', data)],
      ['shaft-jet-ended', data => this.play('shaft-jet.ended', data)],
      ['postupdate', () => this.update()],
      ['shutdown', () => this.destroy()]
    ];
    for (const [event, fn] of this.listeners) scene.events.on(event, fn);
  }

  get ownedSprites() { return [...this.records.values()].flatMap(record => [...record.sprites.values()]); }

  now() { return Number.isFinite(this.s.encounter?.clock) ? this.s.encounter.clock : 0; }
  paused() { return this.s.overviewOpen || this.s.exporting || this.s.sys?.isPaused?.(); }
  syncClock(now) {
    if (now < this.lastClock) this.clear();
    this.lastClock = now;
  }

  play(name, params = {}) {
    if (this.dead || !this.ready || !params.castId || !name.startsWith('shaft-jet.')) return;
    const type = name.slice('shaft-jet.'.length), now = this.now();
    this.syncClock(now);
    if (type === 'ended') {
      const record = this.records.get(params.castId);
      if (!record) return;
      if (params.reason !== 'complete') this.remove(record);
      else { record.phase = 'fade'; record.fadeAt = now; }
      if (!this.paused()) this.render(now);
      return;
    }
    if (!['warning', 'fired', 'state'].includes(type) || this.paused()) return;
    const previous = this.records.get(params.castId);
    const review = params.review === true || previous?.review === true || this.review;
    if ((this.s.inspection || this.s.encounter?.result) && !review) return;
    if (previous?.phase === 'fade') return;
    const data = { ...previous?.data, ...params };
    const geometry = shaftJetGeometry(data);
    if (!geometry) return;
    const warningAt = Number.isFinite(data.warningAt) ? data.warningAt : Number.isFinite(data.at) ? data.at : previous?.warningAt ?? now;
    const releasedAt = Number.isFinite(data.releasedAt) ? data.releasedAt : previous?.releasedAt ?? now;
    const record = previous || { id: params.castId, sprites: new Map(), review };
    Object.assign(record, { data, geometry, warningAt, releasedAt,
      phase: type === 'warning' || (type === 'state' && data.stage === 'warning') ? 'warning' : 'jet' });
    this.records.set(record.id, record);
    this.render(now);
  }

  view() {
    const view = this.s.cameras?.main?.worldView;
    if (!view || !finite(view.x, view.y, view.width, view.height) || view.width <= 0 || view.height <= 0) return null;
    return { left: view.x - 200, right: view.x + view.width + 200, top: view.y - 200, bottom: view.y + view.height + 200 };
  }

  intersects(rect, view) { return !view || rect.right > view.left && rect.left < view.right && rect.bottom > view.top && rect.top < view.bottom; }

  // Native tiles are intersected with the actual rectangle. End segments change crop, never scale.
  tiles(specs, id, rect, age, alpha, depth, view, prefix = id) {
    const sheet = this.assets.sheets.get(id), scale = sheet.scale.numerator / sheet.scale.denominator;
    const width = sheet.frameWidth * scale, height = sheet.frameHeight * scale;
    const columns = Math.ceil((rect.right - rect.left) / width), gridLeft = (rect.left + rect.right - columns * width) / 2;
    const rows = Math.ceil((rect.bottom - rect.top) / height);
    const firstColumn = view ? clamp(Math.floor((view.left - gridLeft) / width), 0, columns) : 0;
    const lastColumn = view ? clamp(Math.ceil((view.right - gridLeft) / width), 0, columns) : columns;
    const firstRow = view ? clamp(Math.floor((rect.bottom - view.bottom) / height), 0, rows) : 0;
    const lastRow = view ? clamp(Math.ceil((rect.bottom - view.top) / height), 0, rows) : rows;
    for (let row = firstRow; row < lastRow && specs.length < MAX_OBJECTS; row++) {
      const y = rect.bottom - (row + 1) * height, top = Math.max(rect.top, y), bottom = Math.min(rect.bottom, y + height);
      for (let col = firstColumn; col < lastColumn && specs.length < MAX_OBJECTS; col++) {
        const x = gridLeft + col * width, left = Math.max(rect.left, x), right = Math.min(rect.right, x + width);
        if (right <= left || bottom <= top) continue;
        specs.push({ key: `${prefix}:${col}:${row}`, id, x: x + sheet.pivot.x * scale, y: y + sheet.pivot.y * scale,
          crop: [(left - x) / scale, (top - y) / scale, (right - left) / scale, (bottom - top) / scale], age, alpha, depth });
      }
    }
  }

  stamp(specs, id, x, y, rect, age, alpha, depth, view, prefix = id) {
    const sheet = this.assets.sheets.get(id), scale = sheet.scale.numerator / sheet.scale.denominator;
    const span = sheet.frameWidth * scale, columns = Math.ceil((rect.right - rect.left) / span);
    const left = (rect.left + rect.right - columns * span) / 2;
    const first = view ? clamp(Math.floor((view.left - left) / span), 0, columns) : 0;
    const last = view ? clamp(Math.ceil((view.right - left) / span), 0, columns) : columns;
    for (let col = first; col < last && specs.length < MAX_OBJECTS; col++) {
      const fullLeft = left + col * span, fullTop = y - sheet.pivot.y * scale;
      const box = { left: Math.max(rect.left, fullLeft), right: Math.min(rect.right, fullLeft + span),
        top: Math.max(rect.top, fullTop), bottom: Math.min(rect.bottom, fullTop + sheet.frameHeight * scale) };
      if (box.right <= box.left || box.bottom <= box.top || !this.intersects(box, view)) continue;
      specs.push({ key: `${prefix}:${col}`, id, x: fullLeft + sheet.pivot.x * scale, y,
        crop: [(box.left - fullLeft) / scale, (box.top - fullTop) / scale, (box.right - box.left) / scale,
          (box.bottom - box.top) / scale], age, alpha, depth });
    }
  }

  specifications(record, now, view) {
    const { geometry: g, data } = record, specs = [];
    const fade = record.phase === 'fade' ? clamp((now - record.fadeAt) / DISSIPATE_MS, 0, 1) : 0;
    const alpha = 1 - fade, age = Math.max(0, now - record.releasedAt);
    if (record.phase !== 'fade') {
      const warningSheet = this.assets.sheets.get('steam-warning');
      const halfWidth = warningSheet.frameWidth * SCALE / 2;
      const duration = Number.isFinite(data.warningMs) && data.warningMs > 0 ? data.warningMs : 1;
      const progress = clamp((now - record.warningAt) / duration, 0, 1);
      for (const [side, x] of [['left', g.left], ['right', g.right]]) {
        const start = specs.length;
        this.tiles(specs, 'steam-warning', { left: x - halfWidth, right: x + halfWidth, top: g.top, bottom: g.bottom },
          0, 1, 463, view, 'warning-' + side);
        for (let i = start; i < specs.length; i++) specs[i].frame = Math.min(warningSheet.frameCount - 1, Math.floor(progress * warningSheet.frameCount));
      }
    }
    if (record.phase === 'warning' || g.frontY === null || g.frontY >= g.bottom || alpha <= 0) return specs;
    const join = id => {
      const frame = animationSample(this.assets.animations.get(id), age).frame;
      return this.assets.manifest.frameData[id].find(data => data.frame === frame).sockets.bodyJoin;
    };
    const sections = shaftJetSections(g, this.assets.sheets.get('steam-front'), this.assets.sheets.get('steam-base'),
      { frontJoinY: join('steam-front').y, baseJoinY: join('steam-base').y });
    this.stamp(specs, 'steam-front', g.x, g.frontY, sections.front, age, alpha, 466, view);
    this.stamp(specs, 'steam-base', g.x, g.bottom, sections.base, age, alpha, 465, view);
    // Body/core stay registered together but neither is drawn beneath either cap.
    this.tiles(specs, 'steam-body', sections.body, age, alpha, 460, view);
    this.tiles(specs, 'steam-core', sections.body, age, .48 * alpha, 462, view);
    const smokeY = g.frontY + 70 - fade * 80, smokeRect = { left: g.left - 50, right: g.right + 50,
      top: g.frontY - fade * 100, bottom: g.bottom };
    this.stamp(specs, 'steam-smoke', g.x, smokeY, smokeRect, age, .65 * alpha, 464, view);
    return specs;
  }

  render(now) {
    const view = this.view(), desired = new Map(), all = [];
    for (const record of this.records.values()) {
      const specs = this.specifications(record, now, view);
      desired.set(record.id, new Map());
      all.push(...specs.map(spec => ({ record, spec })));
    }
    // Keep foreground registration points and warning edges before optional far-away body segments.
    const priority = spec => spec.id === 'steam-front' || spec.id === 'steam-base' ? 0 : spec.id === 'steam-warning' ? 1 : 2;
    all.sort((a, b) => priority(a.spec) - priority(b.spec));
    for (const { record, spec } of all.slice(0, MAX_OBJECTS)) desired.get(record.id).set(spec.key, spec);
    for (const record of this.records.values()) for (const [key, sprite] of record.sprites) {
      if (!desired.get(record.id).has(key)) { sprite.destroy(); record.sprites.delete(key); }
    }
    for (const record of this.records.values()) for (const [key, spec] of desired.get(record.id)) {
      let sprite = record.sprites.get(key);
      if (!sprite) { sprite = this.assets.create(spec.id, spec.x, spec.y, spec.depth); record.sprites.set(key, sprite); }
      this.assets.sample(sprite, spec.id, spec.age);
      if (spec.frame !== undefined) sprite.setFrame(spec.frame);
      sprite.setPosition(spec.x, spec.y).setDepth(spec.depth).setAlpha(spec.alpha).setCrop(...spec.crop);
    }
  }

  update() {
    if (this.dead || !this.ready) return;
    const now = this.now();
    this.syncClock(now);
    if (this.paused()) return;
    for (const record of [...this.records.values()]) {
      if ((!record.review && (this.s.inspection || this.s.encounter?.result)) ||
          record.phase === 'fade' && now - record.fadeAt >= DISSIPATE_MS) this.remove(record);
    }
    this.render(now);
  }

  remove(record) {
    for (const sprite of record.sprites.values()) if (sprite.active !== false) sprite.destroy();
    record.sprites.clear();
    this.records.delete(record.id);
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

