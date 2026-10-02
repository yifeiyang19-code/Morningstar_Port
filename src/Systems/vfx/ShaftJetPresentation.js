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


/** Choose native cross-sections by their real trunk and silhouette; no resampling. */
export function shaftJetConnections(g, frontSheet, baseSheet, bodySheet, sockets) {
  const { front, base, body } = sockets, scale = bodySheet.scale.numerator / bodySheet.scale.denominator;
  const profile = (points, row) => [points['flow-' + row].x, points['left-' + row].x, points['right-' + row].x];
  const score = (a, b) => Math.abs(a[1] - a[0] - b[1] + b[0]) + Math.abs(a[2] - a[0] - b[2] + b[0]);
  const frontJoinY = front.bodyJoin.y;
  const headLength = (frontJoinY - frontSheet.pivot.y) * scale;
  let baseJoinY = base.bodyJoin.y, best = Infinity;
  if (g.bottom - g.frontY > headLength + (baseSheet.pivot.y - 56) * scale) {
    for (let row = 56; row <= 76; row++) {
      const pixels = (g.bottom - g.frontY - headLength) / scale - (baseSheet.pivot.y - row);
      const last = (Math.ceil(pixels - 1e-7) - 1) % bodySheet.frameHeight;
      const cost = score(profile(base, row), profile(body, last)) + .05 * Math.abs(row - base.bodyJoin.y);
      if (cost < best) { best = cost; baseJoinY = row; }
    }
  }
  const sections = shaftJetSections(g, frontSheet, baseSheet, { frontJoinY, baseJoinY });
  const headRow = clamp(Math.ceil(frontSheet.pivot.y + (sections.front.bottom - g.frontY) / scale - 1e-7) - 1, 0, frontSheet.frameHeight - 1);
  const baseRow = clamp(Math.floor(baseSheet.pivot.y + (sections.base.top - g.bottom) / scale + 1e-7), 0, baseSheet.frameHeight - 1);
  const pixels = (sections.body.bottom - sections.body.top) / scale;
  const endRow = clamp((Math.ceil(pixels - 1e-7) - 1) % bodySheet.frameHeight, 0, bodySheet.frameHeight - 1);
  return { sections, frontJoinY, baseJoinY, headRow, baseRow, endRow,
    headOffsetX: ((pixels > 0 ? body['flow-0'].x : 48) - front['flow-' + headRow].x) * scale,
    baseOffsetX: ((pixels > 0 ? body['flow-' + endRow].x : 48) - base['flow-' + baseRow].x) * scale };
}

/** Delivered sprite artwork only. This adapter never owns collision, damage, lift motion or a projectile clock. */
export default class ShaftJetPresentation {
  static preload(scene) { VfxAssetPackage.preload(scene, ID, BASE); }

  constructor(scene, { assets, review = false, drawWarning = true, subscribe = true, maxObjects = MAX_OBJECTS } = {}) {
    this.s = scene;
    this.assets = assets || new VfxAssetPackage(scene, ID);
    this.ready = IDS.every(id => this.assets.sheets.has(id) && this.assets.animations.has(id)) &&
      ['steam-front', 'steam-body', 'steam-base'].every(id => this.assets.manifest.frameData[id].every(frame => {
        const sheet = this.assets.sheets.get(id), join = frame.sockets.bodyJoin;
        const validRows = ['flow-', 'left-', 'right-'].every(prefix =>
          Array.from({ length: sheet.frameHeight }, (_, row) => frame.sockets[prefix + row])
            .every((p, row) => finite(p?.x, p?.y) && p.x >= 0 && p.x <= sheet.frameWidth && p.y === row + .5));
        return validRows &&
          (id === 'steam-body' || finite(join?.x, join?.y) && join.x >= 0 && join.x <= sheet.frameWidth &&
            (id === 'steam-front' ? join.y > sheet.pivot.y && join.y <= sheet.frameHeight : join.y >= 0 && join.y < sheet.pivot.y));
      }));
    this.drawWarning = drawWarning !== false;
    this.maxObjects = Number.isFinite(maxObjects) ? clamp(Math.floor(maxObjects), 1, 1024) : MAX_OBJECTS;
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
    if (subscribe) for (const [event, fn] of this.listeners) scene.events.on(event, fn);
    else this.listeners.length = 0;
  }

  get ownedSprites() { return [...this.records.values()].flatMap(record => [...record.sprites.values()]); }

  now() { return Number.isFinite(this.s.encounter?.clock) ? this.s.encounter.clock : 0; }
  paused() { return this.s.overviewOpen || this.s.exporting || this.s.sys?.isPaused?.(); }
  syncClock(now) {
    if (now < this.lastClock) this.clear();
    this.lastClock = now;
  }

  // Group members share castId and use a stable columnId. Legacy single-column IDs remain direct map keys.
  findRecord(castId, columnId) {
    if (columnId === undefined) return this.records.get(castId);
    return [...this.records.values()].find(record => record.castId === castId && record.columnId === columnId);
  }

  play(name, params = {}) {
    if (this.dead || !this.ready || !params.castId || !name.startsWith('shaft-jet.')) return;
    if (params.columnId !== undefined && !(typeof params.columnId === 'string' && params.columnId.length > 0 ||
        typeof params.columnId === 'number' && Number.isFinite(params.columnId))) return;
    const type = name.slice('shaft-jet.'.length), now = this.now();
    this.syncClock(now);
    if (type === 'ended') {
      // A cast-level end cleans every column; a column-level end leaves siblings running.
      const records = params.columnId === undefined
        ? [...this.records.values()].filter(record => record.castId === params.castId)
        : [this.findRecord(params.castId, params.columnId)].filter(Boolean);
      if (!records.length) return;
      for (const record of records) {
        if (params.reason !== 'complete') this.remove(record);
        else if (record.phase !== 'fade') { record.phase = 'fade'; record.fadeAt = now; }
      }
      if (!this.paused()) this.render(now);
      return;
    }
    if (!['warning', 'fired', 'state'].includes(type) || this.paused()) return;
    const previous = this.findRecord(params.castId, params.columnId);
    const review = params.review === true || previous?.review === true || this.review;
    if ((this.s.inspection || this.s.encounter?.result) && !review) return;
    if (previous?.phase === 'fade') return;
    const data = { ...previous?.data, ...params };
    const geometry = shaftJetGeometry(data);
    if (!geometry) return;
    const warningAt = Number.isFinite(data.warningAt) ? data.warningAt : Number.isFinite(data.at) ? data.at : previous?.warningAt ?? now;
    const releasedAt = Number.isFinite(data.releasedAt) ? data.releasedAt : previous?.releasedAt ?? now;
    // Object keys cannot collide with a legacy string ID or a differently typed columnId.
    const record = previous || { id: params.columnId === undefined ? params.castId : Object.freeze({ castId: params.castId, columnId: params.columnId }),
      castId: params.castId, columnId: params.columnId, sprites: new Map(), review };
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
  tiles(specs, id, rect, age, alpha, depth, view, prefix = id, fromTop = false) {
    const sheet = this.assets.sheets.get(id), scale = sheet.scale.numerator / sheet.scale.denominator;
    const width = sheet.frameWidth * scale, height = sheet.frameHeight * scale;
    const columns = Math.ceil((rect.right - rect.left) / width), gridLeft = (rect.left + rect.right - columns * width) / 2;
    const rows = Math.ceil((rect.bottom - rect.top) / height);
    const firstColumn = view ? clamp(Math.floor((view.left - gridLeft) / width), 0, columns) : 0;
    const lastColumn = view ? clamp(Math.ceil((view.right - gridLeft) / width), 0, columns) : columns;
    const firstRow = view ? clamp(Math.floor(fromTop ? (view.top - rect.top) / height : (rect.bottom - view.bottom) / height), 0, rows) : 0;
    const lastRow = view ? clamp(Math.ceil(fromTop ? (view.bottom - rect.top) / height : (rect.bottom - view.top) / height), 0, rows) : rows;
    for (let row = firstRow; row < lastRow && specs.length < this.maxObjects; row++) {
      const y = fromTop ? rect.top + row * height : rect.bottom - (row + 1) * height;
      const top = Math.max(rect.top, y), bottom = Math.min(rect.bottom, y + height);
      for (let col = firstColumn; col < lastColumn && specs.length < this.maxObjects; col++) {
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
    // x is the registered cap location, including the measured flow-axis offset.
    const left = x - columns * span / 2;
    const minColumn = Math.floor((rect.left - left) / span), maxColumn = Math.ceil((rect.right - left) / span);
    const first = view ? clamp(Math.floor((view.left - left) / span), minColumn, maxColumn) : minColumn;
    const last = view ? clamp(Math.ceil((view.right - left) / span), minColumn, maxColumn) : maxColumn;
    for (let col = first; col < last && specs.length < this.maxObjects; col++) {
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
    const fade = Number.isFinite(data.authoritativeFadeProgress) ? clamp(data.authoritativeFadeProgress, 0, 1)
      : record.phase === 'fade' ? clamp((now - record.fadeAt) / DISSIPATE_MS, 0, 1) : 0;
    const alpha = 1 - fade, age = Math.max(0, now - record.releasedAt);
    if (this.drawWarning && record.phase !== 'fade') {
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
    const sockets = id => {
      const frame = animationSample(this.assets.animations.get(id), age).frame;
      return this.assets.manifest.frameData[id].find(data => data.frame === frame).sockets;
    };
    const frontSheet = this.assets.sheets.get('steam-front'), baseSheet = this.assets.sheets.get('steam-base');
    const front = sockets('steam-front'), base = sockets('steam-base'), body = sockets('steam-body');
    const connection = shaftJetConnections(g, frontSheet, baseSheet, this.assets.sheets.get('steam-body'), { front, base, body });
    const { sections, headOffsetX, baseOffsetX } = connection;
    this.stamp(specs, 'steam-front', g.x + headOffsetX, g.frontY, sections.front, age, alpha, 466, view);
    this.stamp(specs, 'steam-base', g.x + baseOffsetX, g.bottom, sections.base, age, alpha, 465, view);
    // Start body source row 0 at the head join for every height; crop only its final segment.
    this.tiles(specs, 'steam-body', sections.body, age, alpha, 460, view, 'steam-body', true);
    this.tiles(specs, 'steam-core', sections.body, age, .48 * alpha, 462, view, 'steam-core', true);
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
    const priority = spec => spec.id === 'steam-front' || spec.id === 'steam-base' ? 0 : spec.id === 'steam-warning' || spec.id === 'steam-body' ? 1 : 2;
    all.sort((a, b) => priority(a.spec) - priority(b.spec));
    for (const { record, spec } of all.slice(0, this.maxObjects)) desired.get(record.id).set(spec.key, spec);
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
