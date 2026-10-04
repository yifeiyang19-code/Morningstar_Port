import VfxAssetPackage, { animationSample, packageKey, sheetKey, validatePackage } from './VfxAssetPackage.js';

export const PHANTOM_INTERACTION_PACKAGE = 'skills.slaughter.interaction';
export const PHANTOM_INTERACTION_BASE = 'assets/vfx/skills/slaughter/interaction';
export const PHANTOM_INTERACTION_EVENTS = Object.freeze(['phantom-release', 'phantom-pass-terrain', 'phantom-hit', 'phantom-parried']);
export const PHANTOM_INTERACTION_DEPTHS = Object.freeze({ surface: 48, actor: 49, contact: 60, warning: 710 });
const SHEETS = ['terrain-cut-purple', 'terrain-cut-green', 'terrain-sparks', 'hit-slash-purple', 'hit-slash-green', 'parry-sparks'];
const finite = (...values) => values.every(Number.isFinite);
const enabled = search => new URLSearchParams(search ?? globalThis.location?.search ?? '').get('speedPreview') === '1';
const identity = data => JSON.stringify([data.castId, data.index]);
const rect = value => Array.isArray(value) && value.length === 4 && finite(...value) && value[2] > 0 && value[3] > 0 ? [...value] : null;
const authorized = data => data?.packageId === PHANTOM_INTERACTION_PACKAGE && data.deliveryStage === 'animation-candidate'
  && data.authorizedForCoreIntegration === false && data.review?.runtimePreviewAuthorized === true && data.review?.dynamicVisualApproved === false;

/** Native source-pixel crop of a decal at a reported intersection. The event
 * point stays fixed; no new collision point, line or stretched bitmap is made. */
export function phantomTerrainCrop(sheet, x, y, facing, terrain) {
  const r = rect(terrain), scale = sheet?.scale?.numerator / sheet?.scale?.denominator;
  if (!r || !finite(x, y, scale, sheet?.pivot?.x, sheet?.pivot?.y) || scale <= 0) return null;
  const [rx, ry, width, height] = r, sign = facing < 0 ? -1 : 1;
  const a = sheet.pivot.x + sign * (rx - x) / scale, b = sheet.pivot.x + sign * (rx + width - x) / scale;
  const left = Math.max(0, Math.ceil(Math.min(a, b) - 1e-9));
  const right = Math.min(sheet.frameWidth, Math.floor(Math.max(a, b) + 1e-9));
  const top = Math.max(0, Math.ceil(sheet.pivot.y + (ry - y) / scale - 1e-9));
  const bottom = Math.min(sheet.frameHeight, Math.floor(sheet.pivot.y + (ry + height - y) / scale + 1e-9));
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

/** Phaser's crop rectangle is expressed in pre-flip display coordinates and
 * its UVs select the opposite source interval when flipX is set. Compensate
 * both that interval and the cropped display origin, keeping the true contact
 * point fixed and the original native-pixel registration unchanged. */
export function phantomCropRegistration(sheet, nativeCrop, facing) {
  const flip = facing < 0, width = sheet.frameWidth;
  return { crop: { ...nativeCrop, x: flip ? width - nativeCrop.x - nativeCrop.width : nativeCrop.x },
    origin: { x: (flip ? 2 * nativeCrop.x + nativeCrop.width - sheet.pivot.x : sheet.pivot.x) / width,
      y: sheet.pivot.y / sheet.frameHeight } };
}
/** Candidate contact artwork only. The parent owns event subscriptions and
 * postupdate calls. Missing candidate caches leave an empty, compatible slot. */
export default class PhantomInteractionPreview {
  static preload(scene, options = {}) {
    if (!enabled(options.search)) return false;
    const key = packageKey(PHANTOM_INTERACTION_PACKAGE);
    const enqueue = data => {
      if (!authorized(data)) return false;
      const manifest = validatePackage(data);
      for (const sheet of manifest.sheets) if (!scene.textures.exists(sheetKey(manifest.packageId, sheet.id)))
        scene.load.spritesheet(sheetKey(manifest.packageId, sheet.id), PHANTOM_INTERACTION_BASE + '/' + sheet.file,
          { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight, startFrame: 0, endFrame: sheet.frameCount - 1 });
      return true;
    };
    if (scene.cache.json.exists(key)) return enqueue(scene.cache.json.get(key));
    scene.load.once('filecomplete-json-' + key, (_key, _type, data) => enqueue(data));
    scene.load.json(key, PHANTOM_INTERACTION_BASE + '/manifest.json'); return true;
  }

  constructor(scene, options = {}) {
    this.s = scene; this.enabled = enabled(options.search); this.ready = false; this.dead = false;
    this.maxSprites = Math.max(1, Math.min(12, Number.isInteger(options.maxSprites) ? options.maxSprites : 12));
    this.depths = { ...PHANTOM_INTERACTION_DEPTHS, ...options.depths };
    this.queue = []; this.records = new Map(); this.releases = new Map(); this.seen = new Set();
    this.closedCasts = new Set(); this.closedStrikes = new Set(); this.listeners = []; this.lastClock = null; this.serial = 0;
    this.diagnostics = []; this.metrics = { accepted: 0, rendered: 0, omittedTerrain: 0, evicted: 0, expired: 0, maxOwned: 0 };
    if (!this.enabled) return;
    const data = scene.cache.json.get(packageKey(PHANTOM_INTERACTION_PACKAGE));
    if (!data) { this.diagnose('candidate cache unavailable; interaction slot empty'); return; }
    if (!authorized(data)) { this.diagnose('candidate preview authorization unavailable; interaction slot empty'); return; }
    try { this.pack = new VfxAssetPackage(scene, PHANTOM_INTERACTION_PACKAGE); } catch (error) { this.diagnose(error.message); return; }
    for (const id of SHEETS) {
      const sheet = this.pack.sheets.get(id), animation = this.pack.animations.get(id);
      if (!sheet || !animation || !scene.textures.exists(sheetKey(PHANTOM_INTERACTION_PACKAGE, id)) || sheet.scale.numerator !== 25
          || sheet.scale.denominator !== 12 || sheet.stretch !== 'none' || sheet.blendMode !== 'normal' || !sheet.mirrorX
          || animation.sheet !== id || animation.loop || animation.holdLast) {
        this.diagnose('candidate sheet unavailable or incompatible: ' + id); return;
      }
    }
    const d = this.depths;
    if (!finite(d.surface, d.actor, d.contact, d.warning) || !(d.surface < d.actor && d.actor < d.contact && d.contact < d.warning)) {
      this.diagnose('interaction layer order must be surface < actor < contact < warning'); return;
    }
    this.ready = true;
    this.listeners.push(['shutdown', () => this.destroy()]);
    for (const [name, callback] of this.listeners) scene.events.on(name, callback);
  }

  get ownedSprites() { return [...this.records.values()].flatMap(record => record.parts.map(part => part.sprite)).filter(sprite => sprite.active !== false); }
  get sprites() { return this.ownedSprites; }
  now() { return this.s.clocks?.worldNow ?? this.s.encounter?.clock ?? 0; }
  paused() { return !!(this.s.overviewOpen || this.s.exporting || this.s.clocks?.worldPaused || this.s.sys?.isPaused?.()); }
  diagnose(message, data = {}) { this.diagnostics.push({ message, ...data }); if (this.diagnostics.length > 32) this.diagnostics.shift(); }
  tombstone(set, key) { set.add(key); if (set.size > 512) set.delete(set.values().next().value); }
  enqueue(name, value) {
    if (!this.ready || this.dead || !PHANTOM_INTERACTION_EVENTS.includes(name) || !value || typeof value.castId !== 'string' || !value.castId
        || !Number.isInteger(value.index) || value.index < 0 || !['purple', 'green'].includes(value.unit)
        || !finite(value.worldMs) || value.worldMs < 0 || this.closedCasts.has(value.castId) || this.closedStrikes.has(identity(value))) return false;
    if (name === 'phantom-release' ? ![1, -1].includes(value.facing) : !finite(value.x, value.y)) return false;
    if (name === 'phantom-hit' && (!Number.isFinite(value.amount) || value.amount <= 0)) return false;
    if (name === 'phantom-pass-terrain' && !rect(value.terrain)) return false;
    this.queue.push({ name, data: structuredClone(value), sequence: ++this.serial }); this.metrics.accepted++;
    if (this.queue.length > 1024) {
      const removable = this.queue.findIndex(item => item.name === 'phantom-pass-terrain');
      this.queue.splice(removable < 0 ? 0 : removable, 1); this.diagnose('interaction event queue budget exceeded');
    }
    return true;
  }
  play(name, data) { return this.enqueue(name, data); }
  eventKey(name, data) { return JSON.stringify([name, data.castId, data.index, name === 'phantom-pass-terrain' ? data.terrain : null]); }
  duration(id) { return this.pack.animations.get(id).durationsMs.reduce((sum, value) => sum + value, 0); }
  drop(record, evicted = false) {
    if (!record || !this.records.has(record.id)) return;
    for (const part of record.parts) part.sprite.destroy(); this.records.delete(record.id);
    if (evicted) this.metrics.evicted++;
  }
  prune(now) {
    for (const record of [...this.records.values()]) {
      for (const part of [...record.parts]) if (now >= part.expiresAt) {
        part.sprite.destroy(); record.parts.splice(record.parts.indexOf(part), 1); this.metrics.expired++;
      }
      if (!record.parts.length) this.records.delete(record.id);
    }
  }
  reserve(count, priority) {
    if (priority === 1 && this.ownedSprites.length + count > this.maxSprites) { this.metrics.omittedTerrain++; return false; }
    while (this.ownedSprites.length + count > this.maxSprites) {
      const oldest = [...this.records.values()].sort((a, b) => a.priority - b.priority || a.bornAt - b.bornAt || a.sequence - b.sequence)[0];
      if (!oldest) return false; this.drop(oldest, true);
    }
    return true;
  }
  renderContact(name, data, now, key, sequence) {
    const release = this.releases.get(identity(data));
    if (!release || release.worldMs > data.worldMs || release.unit !== data.unit) {
      this.diagnose('contact lacks its authoritative release direction', { name, castId: data.castId, index: data.index }); return;
    }
    const facing = release.facing, specs = [];
    if (name === 'phantom-pass-terrain') {
      const [x, y, w, h] = data.terrain;
      if (data.x < x - 1e-6 || data.x > x + w + 1e-6 || data.y < y - 1e-6 || data.y > y + h + 1e-6) {
        this.diagnose('reported terrain contact is outside its real rectangle', { castId: data.castId, index: data.index }); return;
      }
      const id = 'terrain-cut-' + release.unit, crop = phantomTerrainCrop(this.pack.sheets.get(id), data.x, data.y, facing, data.terrain);
      if (crop) specs.push({ id, crop, depth: this.depths.surface });
      specs.push({ id: 'terrain-sparks', depth: this.depths.contact });
    } else specs.push({ id: name === 'phantom-hit' ? 'hit-slash-' + release.unit : 'parry-sparks', depth: this.depths.contact });
    const alive = specs.filter(spec => now < data.worldMs + this.duration(spec.id));
    if (!alive.length) { this.metrics.expired++; return; }
    const priority = name === 'phantom-pass-terrain' ? 1 : 2;
    if (!this.reserve(alive.length, priority)) return;
    const record = { id: key, name, castId: data.castId, index: data.index, unit: release.unit, facing, priority, sequence,
      bornAt: data.worldMs, position: { x: data.x, y: data.y }, terrain: data.terrain ? [...data.terrain] : null, parts: [] };
    for (const spec of alive) {
      const sprite = this.pack.create(spec.id, data.x, data.y, spec.depth);
      this.pack.place(sprite, spec.id, data.x, data.y, facing < 0);
      if (spec.crop) {
        const registered = phantomCropRegistration(this.pack.sheets.get(spec.id), spec.crop, facing);
        sprite.setOrigin(registered.origin.x, registered.origin.y)
          .setCrop(registered.crop.x, registered.crop.y, registered.crop.width, registered.crop.height);
      }
      sprite.phantomInteractionSource = { packageId: PHANTOM_INTERACTION_PACKAGE, sheetId: spec.id, role: spec.id,
        event: name, castId: data.castId, index: data.index, bornAt: data.worldMs };
      this.pack.sample(sprite, spec.id, now - data.worldMs);
      record.parts.push({ sprite, sheetId: spec.id, crop: spec.crop ?? null, expiresAt: data.worldMs + this.duration(spec.id) });
    }
    this.records.set(key, record); this.metrics.rendered++; this.metrics.maxOwned = Math.max(this.metrics.maxOwned, this.ownedSprites.length);
  }
  update(worldMs = this.now()) {
    if (!this.ready || this.dead || !finite(worldMs) || worldMs < 0) return;
    if (this.lastClock !== null && worldMs < this.lastClock) { this.clear('clock rollback'); this.lastClock = worldMs; return; }
    if (this.s.inspection || this.s.encounter?.result) { this.clear(this.s.inspection ? 'inspection' : 'result'); this.lastClock = worldMs; return; }
    if (this.paused()) return;
    this.lastClock = worldMs; this.prune(worldMs);
    const pending = []; this.queue.sort((a, b) => a.data.worldMs - b.data.worldMs || a.sequence - b.sequence);
    for (const { name, data, sequence } of this.queue) {
      if (this.closedCasts.has(data.castId) || this.closedStrikes.has(identity(data))) continue;
      if (data.worldMs > worldMs) { pending.push({ name, data, sequence }); continue; }
      const key = this.eventKey(name, data); if (this.seen.has(key)) continue; this.tombstone(this.seen, key);
      if (name === 'phantom-release') {
        this.releases.set(identity(data), data);
        if (this.releases.size > 512) this.releases.delete(this.releases.keys().next().value);
      } else this.renderContact(name, data, worldMs, key, sequence);
    }
    this.queue = pending;
    for (const record of this.records.values()) for (const part of record.parts) this.pack.sample(part.sprite, part.sheetId, worldMs - record.bornAt);
  }
  remove(castId, index) {
    const id = identity({ castId, index }); this.tombstone(this.closedStrikes, id); this.releases.delete(id);
    this.queue = this.queue.filter(item => identity(item.data) !== id);
    for (const record of [...this.records.values()]) if (record.castId === castId && record.index === index) this.drop(record);
  }
  clearCast(castId) {
    this.tombstone(this.closedCasts, castId);
    for (const [id, release] of this.releases) if (release.castId === castId) this.releases.delete(id);
    this.queue = this.queue.filter(item => item.data.castId !== castId);
    for (const record of [...this.records.values()]) if (record.castId === castId) this.drop(record);
  }
  clear(reason = 'cancel') {
    for (const release of this.releases.values()) this.tombstone(this.closedCasts, release.castId);
    for (const item of this.queue) this.tombstone(this.closedCasts, item.data.castId);
    for (const record of [...this.records.values()]) this.drop(record);
    this.queue = []; this.releases.clear(); this.seen.clear(); this.lastClock = null; this.clearReason = reason;
  }
  destroy() {
    if (this.dead) return; this.clear('shutdown'); this.dead = true; this.ready = false;
    for (const [name, callback] of this.listeners) this.s.events.off(name, callback); this.listeners = [];
  }
  presentationState() {
    return { enabled: this.enabled, ready: this.ready, dead: this.dead, previewOnly: true, authorizedForCoreIntegration: false,
      clock: this.lastClock, paused: this.paused(), recordCount: this.records.size, queuedEvents: this.queue.length, releaseCount: this.releases.size,
      ownedSprites: this.ownedSprites.length, maxSprites: this.maxSprites, independentParticleEmitters: 0, depths: { ...this.depths },
      metrics: { ...this.metrics }, diagnostics: structuredClone(this.diagnostics), clearReason: this.clearReason ?? null,
      interactions: [...this.records.values()].map(record => ({ name: record.name, castId: record.castId, index: record.index, unit: record.unit,
        facing: record.facing, bornAt: record.bornAt, position: { ...record.position }, terrain: record.terrain ? [...record.terrain] : null,
        sheets: record.parts.map(part => ({ id: part.sheetId, frame: part.sprite.frame?.name, expiresAt: part.expiresAt,
          crop: part.crop ? { ...part.crop } : null, depth: part.sprite.depth })) })) };
  }
}

