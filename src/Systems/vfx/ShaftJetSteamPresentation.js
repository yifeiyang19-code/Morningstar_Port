import VfxAssetPackage, { animationSample, packageKey, sheetKey } from './VfxAssetPackage.js';
import { SHAFT_JET_TUNING } from '../full-port/FullPortShaftJet.js';
import { shaftJetWarningFloors, shaftJetWarningFloorRows, shaftJetWarningOrigin } from './ShaftJetWarningEffects.js';

const ID = 'skill.shaft-jet', BASE = 'assets/vfx/skills/shaft-jet';
const SCALE = 25 / 12, PERIOD = 384, MAX_COLUMNS = 4, MAX_FLOORS = 6;
const ROOT = 'eruption-root-grate', ROOT_VAPOR = 'eruption-root-vapor-loop';
const FLOOR = 'eruption-floor-grate', FLOOR_VAPOR = 'eruption-floor-vapor-loop';
const HEAD = 'eruption-head-loop', OUTER = 'eruption-outer-pulse', CORE = 'eruption-core-pulse';
const OUTER_FADE = 'eruption-outer-fade', CORE_FADE = 'eruption-core-fade';
const NOZZLE = 'generated-nozzle-static', COOL_NOZZLE = 'generated-nozzle-cool-static', COOL_MS = 1500;
const SHEETS = [ROOT, ROOT_VAPOR, FLOOR, FLOOR_VAPOR, HEAD, OUTER, CORE, OUTER_FADE, CORE_FADE];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mod = (n, d) => ((n % d) + d) % d;
const finite = (...v) => v.every(Number.isFinite);
const validId = v => typeof v === 'string' && v.length > 0 || typeof v === 'number' && Number.isFinite(v);
const ALPHA = [0, 32, 64, 96, 128, 160, 192, 224, 240, 255];
const FADE_FACTORS = [1, .45, .82, .36, .62, .24, .10, 0];

export const SHAFT_JET_STEAM_SPEC = Object.freeze({ scale: SCALE, period: PERIOD, coreSpeed: 1550,
  outerSpeed: 410, pulseMs: 70, maxColumns: MAX_COLUMNS, maxFloors: MAX_FLOORS, maxObjects: 44, maxCooling: 4, coolingMs: COOL_MS,
  riseMs: SHAFT_JET_TUNING.riseMs, sustainMs: SHAFT_JET_TUNING.sustain, fadeMs: SHAFT_JET_TUNING.fade });

export function shaftSteamGeometry(column) {
  if (!column || !finite(column.x, column.width, column.topY, column.bottomY) || column.width <= 0 || column.topY >= column.bottomY) return null;
  const frontY = clamp(Number.isFinite(column.frontY) ? column.frontY : column.bottomY, column.topY, column.bottomY);
  const headTop = frontY - 6 * SCALE;
  return { x: column.x, width: column.width, topY: column.topY, bottomY: column.bottomY, frontY,
    headTop, bodyStart: headTop + 60 * SCALE };
}
export const shaftSteamPulse = ageMs => mod(Math.floor(Math.max(0, ageMs) / 70), 8);
export const shaftSteamUV = (worldY, originWorldY, ageMs, speed) =>
  mod(Math.floor((worldY - originWorldY) / SCALE) + Math.floor(speed * Math.max(0, ageMs) / 1000), PERIOD);

/** Only row copies/crops of approved RGBA; the first20 source rows use the approved stepped alpha caps. */
export function shaftSteamField({ source, width = 120, period = PERIOD, height, sourceY, revealOffsetPx = 0, target }) {
  height = Math.max(0, Math.ceil(height));
  if (!source || source.length !== width * period * 4 || !finite(sourceY, revealOffsetPx)) throw new Error('Invalid approved steam field');
  const output = target && target.length === width * height * 4 ? target : new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4, first = Math.floor(sourceY);
  for (let row = 0; row < height; row++) {
    const begin = mod(first + row, period) * rowBytes, dst = row * rowBytes;
    output.set(source.subarray(begin, begin + rowBytes), dst);
    const revealRow = row + revealOffsetPx;
    if (revealRow < 20) {
      const cap = [0, 64, 128, 192, 240][clamp(Math.floor(revealRow / 4), 0, 4)];
      for (let x = dst + 3; x < dst + rowBytes; x += 4) output[x] = Math.min(output[x], cap);
    }
  }
  return output;
}

/** Architectural slabs only; dynamic crates/lift floors and wall tops never get eruption grates. */
export function shaftSteamFloorRows(arena) {
  return arena?.data ? shaftJetWarningFloorRows(arena) : [];
}
/** Actual v2 fronts drive the approved continuous steam material. No independent ballistic simulation. */
export default class ShaftJetSteamPresentation {
  static preload(scene) { VfxAssetPackage.preload(scene, ID, BASE); }

  constructor(scene, { assets, review = false, stateReader, floorReader, pixelFrames, canvasFactory } = {}) {
    this.s = scene; this.assets = assets || new VfxAssetPackage(scene, ID);
    this.review = review === true; this.dead = false; this.serial = 0;
    this.records = new Map(); this.groups = new Map(); this.endedCasts = new Set(); this.cooling = new Map();
    this.pixelFrames = pixelFrames || new Map(); this.fadeTextures = new Map();
    this.canvasFactory = canvasFactory || ((width, height) => {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
    });
    this.floorReader = floorReader || (column => shaftJetWarningFloors(column,
      shaftSteamFloorRows(scene.arena), MAX_FLOORS + 1));
    this.stateReader = stateReader === false ? null : typeof stateReader === 'function' ? stateReader
      : () => scene.encounter?.pressure?.shaftJet?.presentationState?.();
    this.lastClock = this.now();
    this.ready = this.assets.manifest.authorizedForCoreIntegration === true && [...SHEETS, NOZZLE, COOL_NOZZLE].every(id => this.assets.sheets.has(id));
    if (this.ready) this.ready = this.readApprovedPixels();
    this.listeners = [
      ['shaft-jet-warning', data => this.play('shaft-jet.warning', data)],
      ['shaft-jet-erupt', data => this.play('shaft-jet.erupt', data)],
      ['shaft-jet-front', data => this.play('shaft-jet.front', data)],
      ['shaft-jet-sustain', data => this.play('shaft-jet.sustain', data)],
      ['shaft-jet-end', data => this.play('shaft-jet.end', data)],
      ['postupdate', () => this.update()], ['shutdown', () => this.destroy()]
    ];
    for (const [name, fn] of this.listeners) scene.events.on(name, fn);
  }

  readApprovedPixels() {
    for (const id of SHEETS) {
      const sheet = this.assets.sheets.get(id);
      if (this.pixelFrames.has(id)) continue;
      const image = this.s.textures?.get(sheetKey(ID, id))?.getSourceImage?.();
      if (!image) return false;
      const canvas = this.canvasFactory(sheet.frameWidth, sheet.frameHeight, id), ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return false;
      ctx.imageSmoothingEnabled = false;
      const frames = [];
      for (let frame = 0; frame < sheet.frameCount; frame++) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, frame % sheet.columns * sheet.frameWidth, Math.floor(frame / sheet.columns) * sheet.frameHeight,
          sheet.frameWidth, sheet.frameHeight, 0, 0, sheet.frameWidth, sheet.frameHeight);
        frames.push(new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
      }
      this.pixelFrames.set(id, frames);
    }
    return SHEETS.every(id => this.pixelFrames.get(id)?.length === this.assets.sheets.get(id).frameCount);
  }

  now() { return Number.isFinite(this.s.encounter?.clock) ? this.s.encounter.clock : 0; }
  paused() { return this.s.overviewOpen || this.s.exporting || this.s.sys?.isPaused?.(); }
  syncClock(now) { if (now < this.lastClock) { this.clear(); this.endedCasts.clear(); } this.lastClock = now; }
  get ownedSprites() { return [...this.records.values(), ...this.cooling.values()].flatMap(r => [...r.sprites.values()]); }
  findRecord(castId, columnId) { return [...this.records.values()].find(r => r.castId === castId && r.columnId === columnId); }

  warning(data, now) {
    if (!Array.isArray(data.columns) || !Number.isFinite(data.warningMs) || data.warningMs <= 0) return;
    this.clearCast(data.castId); this.endedCasts.delete(data.castId);
    const group = { castId: data.castId, warningAt: finite(data.at) ? data.at : now, warningMs: data.warningMs,
      releasedAt: data.releasedAt, review: this.review || data.review === true, columns: new Map() };
    for (const input of data.columns.slice(0, MAX_COLUMNS)) {
      const geometry = shaftSteamGeometry(input);
      if (!geometry || !validId(input.id) || group.columns.has(input.id)) continue;
      const column = { ...geometry, id: input.id, stage: input.stage || 'warning', topAt: input.topAt,
        sustainMs: SHAFT_JET_TUNING.sustain };
      group.columns.set(input.id, column);
      const points = (this.floorReader(column, this.s) || []).filter(p => finite(p.x, p.y) && p.y >= geometry.topY && p.y <= geometry.bottomY)
        .sort((a, b) => b.y - a.y);
      const floors = []; for (const point of points) if (!floors.some(p => Math.abs(p.y - point.y) < 1)) floors.push({ x: point.x, y: point.y });
      const rootFloor = shaftJetWarningOrigin(column, floors), crossings = floors.filter(p => !rootFloor || Math.abs(p.y - rootFloor.y) >= 1).slice(0, MAX_FLOORS);
      const key = Object.freeze({ castId: data.castId, columnId: input.id });
      const record = { key, serial: ++this.serial, castId: data.castId, columnId: input.id, column, geometry,
        stage: column.stage, rootFloor, floors: new Map(crossings.map(p => [p.y, { ...p, triggeredAt: null, triggerCount: 0 }])),
        previousFrontY: geometry.bottomY, sprites: new Map(), fields: new Map(), visual: null };
      record.objects = record.sprites;
      this.records.set(key, record);
    }
    if (group.columns.size) this.groups.set(data.castId, group);
  }

  applyColumn(group, column, now) {
    const record = this.findRecord(group.castId, column.id);
    if (!record) return;
    if (column.stage === 'done') { this.beginCooling(group, column, record, now); this.remove(record); return; }
    const geometry = shaftSteamGeometry(column); if (!geometry) return;
    for (const floor of record.floors.values()) {
      if (floor.triggerCount === 0 && record.previousFrontY > floor.y && geometry.frontY <= floor.y) {
        floor.triggeredAt = now; floor.triggerCount = 1;
      }
    }
    record.geometry = geometry; record.column = column; record.stage = column.stage;
    record.previousFrontY = geometry.frontY;
  }

  play(name, data = {}) {
    if (this.dead || !this.ready || !validId(data.castId)) return;
    const now = this.now(); this.syncClock(now);
    if (name === 'shaft-jet.end') {
      const complete = data.reason === 'complete';
      if (complete && !this.endedCasts.has(data.castId) && !this.s.inspection && !this.s.encounter?.result) {
        const group = this.groups.get(data.castId);
        for (const record of [...this.records.values()]) if (record.castId === data.castId && group)
          this.beginCooling(group, record.column, record, now);
        this.clearActiveCast(data.castId);
      } else if (!complete || this.s.inspection || this.s.encounter?.result) this.clearCast(data.castId);
      this.endedCasts.add(data.castId);
      if (!this.paused()) this.renderCooling(now);
      return;
    }
    if (this.paused() || !this.review && !data.review && (this.s.inspection || this.s.encounter?.result)) return;
    if (name === 'shaft-jet.warning') { this.warning(data, now); this.render(now); return; }
    const group = this.groups.get(data.castId), column = group?.columns.get(data.columnId);
    if (!column) return;
    if (name === 'shaft-jet.erupt') { column.stage = 'rise'; if (!Number.isFinite(group.releasedAt)) group.releasedAt = now; }
    else if (name === 'shaft-jet.front') { if (!Number.isFinite(data.frontY)) return; column.frontY = clamp(data.frontY, column.topY, column.bottomY); }
    else if (name === 'shaft-jet.sustain') { column.stage = 'sustain'; if (!Number.isFinite(column.topAt)) column.topAt = now;
      if (Number.isFinite(data.durationMs) && data.durationMs >= 0) column.sustainMs = data.durationMs; }
    else return;
    this.applyColumn(group, column, now);
    // The postupdate samples the final authoritative state once, after all same-frame events.
  }

  syncState(now) {
    if (!this.stateReader) return;
    const state = this.stateReader();
    if (state === undefined) return;
    if (state === null) { this.clearActive(); return; }
    // A rollback cannot revive a stale cast that began or released in the old future.
    if (Number.isFinite(state.at) && state.at > now || Number.isFinite(state.releasedAt) && state.releasedAt > now) return;
    if (!validId(state.castId) || !Array.isArray(state.columns) || this.endedCasts.has(state.castId)) return;
    let group = this.groups.get(state.castId);
    if (!group) { this.warning(state, now); group = this.groups.get(state.castId); if (!group) return; }
    if (Number.isFinite(state.releasedAt)) group.releasedAt = state.releasedAt;
    if (Number.isFinite(state.at)) group.warningAt = state.at;
    const seen = new Set();
    for (const input of state.columns.slice(0, MAX_COLUMNS)) {
      const geometry = shaftSteamGeometry(input), column = group.columns.get(input?.id);
      if (!geometry || !column || seen.has(input.id)) continue;
      seen.add(input.id);
      Object.assign(column, geometry, { stage: input.stage || column.stage, topAt: input.topAt });
      this.applyColumn(group, column, now);
    }
    for (const record of [...this.records.values()]) if (record.castId === state.castId && !seen.has(record.columnId)) this.remove(record);
    for (const castId of [...this.groups.keys()]) if (castId !== state.castId) this.clearActiveCast(castId);
  }

  sample(name, age) { const animation = this.assets.animations.get(name); return animation ? animationSample(animation, Math.max(0, age)).frame : 0; }
  view() {
    const v = this.s.cameras?.main?.worldView;
    return v && finite(v.x, v.y, v.width, v.height) && v.width > 0 && v.height > 0
      ? { left: v.x - 360, right: v.x + v.width + 360, top: v.y - 32 * SCALE, bottom: v.y + v.height + 32 * SCALE } : null;
  }

  /** Quantize alpha exactly like the approved preview; RGB and positions remain original. */
  fadeTexture(id, fadeFrame) {
    const name = `${id}:${fadeFrame}`;
    if (this.fadeTextures.has(name)) return this.fadeTextures.get(name);
    const key = `${packageKey(ID)}:steam-fade:${id}:${fadeFrame}`;
    const sheet = this.assets.sheets.get(id), width = sheet.frameWidth * sheet.columns, height = sheet.frameHeight * sheet.rows;
    if (!this.s.textures.exists(key)) {
      const canvas = this.canvasFactory(width, height, key), ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
      const pixels = ctx.createImageData(width, height), factor = FADE_FACTORS[fadeFrame];
      for (let frame = 0; frame < sheet.frameCount; frame++) {
        const source = this.pixelFrames.get(id)[frame], ox = frame % sheet.columns * sheet.frameWidth, oy = Math.floor(frame / sheet.columns) * sheet.frameHeight;
        for (let y = 0; y < sheet.frameHeight; y++) for (let x = 0; x < sheet.frameWidth; x++) {
          const src = (y * sheet.frameWidth + x) * 4, dst = ((oy + y) * width + ox + x) * 4;
          const alpha = source[src + 3] * factor;
          let nearest = ALPHA[0]; for (const candidate of ALPHA) if (Math.abs(alpha - candidate) < Math.abs(alpha - nearest)) nearest = candidate;
          if (nearest) { pixels.data[dst] = source[src]; pixels.data[dst + 1] = source[src + 1]; pixels.data[dst + 2] = source[src + 2]; pixels.data[dst + 3] = nearest; }
        }
      }
      ctx.putImageData(pixels, 0, 0);
      const texture = this.s.textures.addCanvas(key, canvas);
      for (let frame = 0; frame < sheet.frameCount; frame++) texture.add(frame, 0, frame % sheet.columns * sheet.frameWidth,
        Math.floor(frame / sheet.columns) * sheet.frameHeight, sheet.frameWidth, sheet.frameHeight);
    }
    this.fadeTextures.set(name, key); return key;
  }

  stamp(record, desired, id, key, x, y, frame, depth, { clip, fadeFrame = -1 } = {}, view) {
    const sheet = this.assets.sheets.get(id);
    const left = x - sheet.pivot.x * SCALE, top = y - sheet.pivot.y * SCALE;
    const right = left + sheet.frameWidth * SCALE, bottom = top + sheet.frameHeight * SCALE;
    const cropTop = Math.max(top, clip?.top ?? -Infinity), cropBottom = Math.min(bottom, clip?.bottom ?? Infinity);
    if (cropBottom <= cropTop || view && (right <= view.left || left >= view.right || cropBottom <= view.top || cropTop >= view.bottom)) return;
    let sprite = record.sprites.get(key);
    if (!sprite) { sprite = this.assets.create(id, x, y, depth); record.sprites.set(key, sprite); }
    const textureKey = fadeFrame >= 0 ? this.fadeTexture(id, fadeFrame) : sheetKey(ID, id);
    const prior = sprite.steamSource;
    if (!prior || prior.textureKey !== textureKey || prior.frame !== frame) sprite.setTexture(textureKey, frame);
    this.assets.place(sprite, id, x, y);
    sprite.setDepth(depth).setAlpha(1).setCrop(0, (cropTop - top) / SCALE, sheet.frameWidth, (cropBottom - cropTop) / SCALE);
    sprite.steamSource = { sheetId: id, frame, field: false, textureKey };
    desired.add(key);
  }

  field(record, desired, layer, id, frame, ageMs, depth, view) {
    const g = record.geometry, originWorldY = record.rootFloor?.y ?? g.bottomY;
    // The gameplay origin is40 units below a slab; visible white core stops at its real outlet.
    const visualBottom = record.rootFloor?.y ?? g.bottomY;
    const top = Math.max(g.bodyStart, view?.top ?? -Infinity), bottom = Math.min(visualBottom, view?.bottom ?? Infinity);
    if (bottom <= top || view && (g.x + 60 * SCALE <= view.left || g.x - 60 * SCALE >= view.right)) return null;
    const sourceTop = Math.max(0, Math.floor((top - g.bodyStart) / SCALE));
    const fieldTop = g.bodyStart + sourceTop * SCALE;
    const height = Math.min(2048, Math.ceil((bottom - fieldTop) / SCALE));
    const speed = layer === 'core' ? 1550 : 410;
    const sourceY = shaftSteamUV(fieldTop, originWorldY, ageMs, speed);
    let field = record.fields.get(layer);
    if (!field) {
      const textureKey = `${packageKey(ID)}:steam-field:${record.serial}:${layer}`;
      const canvas = this.canvasFactory(120, height, textureKey), context = canvas.getContext('2d'); context.imageSmoothingEnabled = false;
      const texture = this.s.textures.addCanvas(textureKey, canvas);
      const sprite = this.s.add.image(g.x, fieldTop, textureKey).setOrigin(.5, 0).setScale(SCALE).setDepth(depth);
      this.s.uiCamera?.ignore(sprite);
      field = { textureKey, canvas, context, texture, sprite, imageData: null };
      record.fields.set(layer, field); record.sprites.set(layer, sprite);
    }
    if (field.canvas.height !== height) { field.canvas.height = height; field.imageData = null; field.texture.setSize?.(120, height); }
    if (!field.imageData) field.imageData = field.context.createImageData(120, height);
    shaftSteamField({ source: this.pixelFrames.get(id)[frame], height, sourceY, revealOffsetPx: sourceTop, target: field.imageData.data });
    field.context.putImageData(field.imageData, 0, 0); field.texture.refresh();
    field.sprite.setPosition(g.x, fieldTop).setOrigin(.5, 0).setScale(SCALE).setDepth(depth).setAlpha(1)
      .setCrop(0, 0, 120, (bottom - fieldTop) / SCALE);
    field.sprite.steamSource = { sheetId: id, frame, field: true, textureKey: field.textureKey };
    desired.add(layer);
    return { top: fieldTop, bottom, originWorldY, sourceY, uv: sourceY, frame, textureId: id, textureKey: field.textureKey, height };
  }

  render(now) {
    const view = this.view();
    for (const record of this.records.values()) {
      const desired = new Set(), group = this.groups.get(record.castId), g = record.geometry, c = record.column;
      if (!group || record.stage === 'warning') { this.prune(record, desired); continue; }
      const ageMs = Math.max(0, now - (Number.isFinite(group.releasedAt) ? group.releasedAt : now));
      const fadeAt = Number.isFinite(c.topAt) ? c.topAt + c.sustainMs : now;
      const fadeAge = record.stage === 'fade' ? Math.max(0, now - fadeAt) : -1;
      const fadeFrame = fadeAge >= 0 ? clamp(Math.floor(fadeAge / 50), 0, 7) : -1;
      const phase = shaftSteamPulse(ageMs), loop = this.sample('eruption-root-vapor', ageMs);
      const visualBottom = record.rootFloor?.y ?? g.bottomY;
      const fields = {};
      fields.outer = this.field(record, desired, 'outer', fadeFrame >= 0 ? OUTER_FADE : OUTER, fadeFrame >= 0 ? fadeFrame : phase, ageMs, 560, view);
      fields.core = this.field(record, desired, 'core', fadeFrame >= 0 ? CORE_FADE : CORE, fadeFrame >= 0 ? fadeFrame : phase, ageMs, 561, view);
      this.stamp(record, desired, HEAD, 'head', g.x, g.frontY, phase, 562,
        { clip: { top: g.frontY, bottom: visualBottom }, fadeFrame }, view);
      if (record.rootFloor) {
        const root = record.rootFloor;
        // The approved root vapor includes a native lower-side plume. Its artwork
        // bounds are independent of the producer's floor-top collision bottom.
        this.stamp(record, desired, ROOT_VAPOR, 'root-vapor', root.x, root.y, loop, 564,
          { clip: { top: g.frontY }, fadeFrame }, view);
        // The user-approved generated outlet is independent of the animated root vapor.
        this.stamp(record, desired, NOZZLE, 'root-nozzle', root.x, root.y, 0, 563, {}, view);
      }
      for (const floor of record.floors.values()) {
        const crossed = floor.triggerCount > 0;
        if (!crossed) continue;

        if (crossed) this.stamp(record, desired, FLOOR_VAPOR, 'floor-vapor:' + floor.y, floor.x, floor.y,
          this.sample('eruption-floor-vapor', ageMs), 565, { clip: { top: g.frontY, bottom: g.bottomY }, fadeFrame }, view);
      }
      record.visual = { frontY: g.frontY, headTop: g.headTop, bodyStart: g.bodyStart, rootY: record.rootFloor?.y ?? null,
        phase, fadeFrame, ageMs, stage: record.stage, visualBottom, fields };
      this.prune(record, desired);
    }
  }

  /** A normal column finish fixes this deadline once; the core's700ms recovery cannot extend it. */
  beginCooling(group, column, record, now) {
    if (!record.rootFloor || !Number.isFinite(group?.releasedAt) || column.stage === 'warning') return;
    if ([...this.cooling.values()].some(r => r.castId === record.castId && r.columnId === record.columnId)) return;
    const coolAt = Number.isFinite(column.topAt)
      ? Math.min(now, column.topAt + column.sustainMs + SHAFT_JET_TUNING.fade) : now;
    const deadline = coolAt + COOL_MS;
    if (now >= deadline) return;
    // Separate old casts can never accumulate more than four harmless cooling outlets.
    while (this.cooling.size >= MAX_COLUMNS) this.removeCooling(this.cooling.values().next().value);
    const origin = Object.freeze({ ...record.rootFloor });
    this.cooling.set(record.key, { key: record.key, castId: record.castId, columnId: record.columnId,
      origin, rootFloor: origin, x: origin.x, y: origin.y, coolAt, deadline, expiresAt: deadline,
      review: group.review, sprites: new Map(), sprite: null });
  }

  renderCooling(now) {
    const view = this.view();
    for (const record of [...this.cooling.values()]) {
      if (now >= record.deadline) { this.removeCooling(record); continue; }
      const desired = new Set();
      this.stamp(record, desired, COOL_NOZZLE, 'cool-nozzle', record.x, record.y, 0, 566, {}, view);
      this.prune(record, desired);
      record.sprite = record.sprites.get('cool-nozzle') || null;
      if (record.sprite) record.sprite.setAlpha(clamp((record.deadline - now) / COOL_MS, 0, 1));
    }
  }
  removeCooling(record) {
    for (const sprite of record.sprites.values()) sprite.destroy();
    record.sprites.clear(); record.sprite = null; this.cooling.delete(record.key);
  }

  prune(record, desired) {
    for (const [key, sprite] of record.sprites) if (!desired.has(key)) {
      sprite.destroy(); record.sprites.delete(key);
      const field = record.fields?.get(key);
      if (field) { this.s.textures.remove(field.textureKey); record.fields.delete(key); }
    }
  }
  update() {
    if (this.dead || !this.ready) return;
    const now = this.now(); this.syncClock(now);
    if (this.paused()) return;
    if (!this.review && (this.s.inspection || this.s.encounter?.result)) { this.clear(); return; }
    this.syncState(now); this.render(now); this.renderCooling(now);
  }
  releaseFadeTextures() {
    for (const key of this.fadeTextures.values()) if (this.s.textures.exists(key)) this.s.textures.remove(key);
    this.fadeTextures.clear();
  }
  remove(record) { this.prune(record, new Set()); this.records.delete(record.key); if (!this.records.size) this.releaseFadeTextures(); }
  clearActiveCast(castId) {
    for (const record of [...this.records.values()]) if (record.castId === castId) this.remove(record);
    this.groups.delete(castId);
  }
  clearCast(castId) {
    this.clearActiveCast(castId);
    for (const record of [...this.cooling.values()]) if (record.castId === castId) this.removeCooling(record);
  }
  clearActive() { for (const record of [...this.records.values()]) this.remove(record); this.groups.clear(); this.releaseFadeTextures(); }
  clear() { this.clearActive(); for (const record of [...this.cooling.values()]) this.removeCooling(record); }
  presentationState() {
    return { ready: this.ready, dead: this.dead, objectCount: this.ownedSprites.length, groups: this.groups.size, activeObjectCount: [...this.records.values()].reduce((n,r) => n + r.sprites.size, 0),
      cooling: [...this.cooling.values()].map(r => ({ castId: r.castId, columnId: r.columnId, origin: { ...r.origin }, rootFloor: { ...r.rootFloor },
        x: r.x, y: r.y, coolAt: r.coolAt, deadline: r.deadline, expiresAt: r.expiresAt,
        sprites: [...r.sprites].map(([key,sprite]) => ({ key, ...sprite.steamSource, x: sprite.x, y: sprite.y, alpha: sprite.alpha,
          scaleX: sprite.scaleX, scaleY: sprite.scaleY, depth: sprite.depth })) })),
      columns: [...this.records.values()].map(r => ({ castId: r.castId, columnId: r.columnId, stage: r.stage,
        geometry: { ...r.geometry }, rootFloor: r.rootFloor ? { ...r.rootFloor } : null,
        floors: [...r.floors.values()].map(f => ({ ...f })), visual: r.visual ? JSON.parse(JSON.stringify(r.visual)) : null,
        sprites: [...r.sprites].map(([key, sprite]) => ({ key, ...sprite.steamSource, x: sprite.x, y: sprite.y,
          scaleX: sprite.scaleX, scaleY: sprite.scaleY, depth: sprite.depth })) })) };
  }
  destroy() {
    if (this.dead) return;
    this.clear(); for (const [event, fn] of this.listeners) this.s.events.off(event, fn); this.listeners.length = 0;
    this.releaseFadeTextures(); this.pixelFrames.clear(); this.endedCasts.clear(); this.dead = true;
  }
}
