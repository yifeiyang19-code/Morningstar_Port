import VfxAssetPackage, { animationSample, packageKey, sheetKey, validatePackage } from './VfxAssetPackage.js';
import { COMBAT_ZOOM } from '../CombatView.js';
import { PHANTOM_INTERVAL, PHANTOM_TUNING } from '../full-port/FullPortArsenal.js';

const MECH = 'mech.shared.dash-strike';
const PACKAGES = Object.freeze({ scare: 'skills.scare', slaughter: 'skills.slaughter' });
const KEYS = ['blue-keys', 'purple-keys', 'green-keys'];
const finite = (...values) => values.every(Number.isFinite);
export const SPEED_PREVIEW_SPEC = Object.freeze({
  ghostAgesMs: Object.freeze([32, 80, 152, 256]), ghostLifeMs: 300,
  transparentAtMs: 260, brakeMs: 200, startupMs: 150,
  mechScale: 25 / 6, fxScale: 25 / 12, scareWarningMs: 900, scareRecoverMs: 650
});

export function speedPreviewEnabled(search = globalThis.location?.search || '') {
  return new URLSearchParams(search).get('speedPreview') === '1';
}

/** Reflect both the physical attachment and the noncentral bitmap pivot. No rotation/resizing of the actor. */
export function attachmentWorld(sheet, actorX, feet, facing = 1) {
  const socket = sheet?.mechSocket;
  if (!socket || !finite(actorX, feet, socket.position?.x, socket.position?.y)) return null;
  const sign = facing < 0 ? -1 : 1, scale = socket.sourceScale.numerator / socket.sourceScale.denominator;
  return { x: actorX + sign * (socket.position.x - socket.sourcePivot.x) * scale,
    y: feet + (socket.position.y - socket.sourcePivot.y) * scale,
    directionDeg: sign < 0 ? 180 - socket.directionDeg : socket.directionDeg,
    socket: socket.socket, unit: socket.unit, pose: socket.pose,
    source: { x: socket.position.x, y: socket.position.y },
    pivot: { x: sign < 0 ? sheet.frameWidth - sheet.pivot.x : sheet.pivot.x, y: sheet.pivot.y },
    origin: { x: (sign < 0 ? sheet.frameWidth - sheet.pivot.x : sheet.pivot.x) / sheet.frameWidth,
      y: sheet.pivot.y / sheet.frameHeight } };
}

/** Historical passage time is interpolated from observed positions, not an emission timer. */
export function sampleSpeedHistory(history, distanceWorld) {
  if (!history?.length || !Number.isFinite(distanceWorld) || distanceWorld < history[0].distance - 1e-6
      || distanceWorld > history.at(-1).distance + 1e-6) return null;
  for (let index = 1; index < history.length; index++) {
    const b = history[index], a = history[index - 1];
    if (distanceWorld > b.distance + 1e-6) continue;
    const span = b.distance - a.distance, fraction = span > 1e-9 ? Math.max(0, Math.min(1, (distanceWorld - a.distance) / span)) : 0;
    return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction,
      at: a.at + (b.at - a.at) * fraction, distance: distanceWorld };
  }
  const p = history.at(-1); return { x: p.x, y: p.y, at: p.at, distance: p.distance };
}

/** Time samples retain the historical point's passage clock; nonuniform ages never alter skill velocity. */
export function sampleSpeedHistoryAt(history, at) {
  if (!history?.length || !Number.isFinite(at) || at < history[0].at - 1e-6 || at > history.at(-1).at + 1e-6) return null;
  for (let index = 1; index < history.length; index++) {
    const b = history[index], a = history[index - 1];
    if (at > b.at + 1e-6) continue;
    const span = b.at - a.at, fraction = span > 1e-9 ? Math.max(0, Math.min(1, (at - a.at) / span)) : 0;
    return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction,
      distance: a.distance + (b.distance - a.distance) * fraction, at };
  }
  const p = history.at(-1); return { x: p.x, y: p.y, distance: p.distance, at };
}

export function speedGhostSamples(history, zoom = COMBAT_ZOOM, agesMs = SPEED_PREVIEW_SPEC.ghostAgesMs) {
  const last = history?.at(-1), scale = Number.isFinite(zoom) && zoom > 0 ? zoom : COMBAT_ZOOM;
  return agesMs.map(sampleAgeMs => {
    const point = last ? sampleSpeedHistoryAt(history, last.at - sampleAgeMs) : null;
    const distanceWorld = point ? last.distance - point.distance : 0;
    return point ? { ...point, sampleAgeMs, distanceWorld, distancePx: distanceWorld * scale,
      bornAt: point.at, expiresAt: point.at + SPEED_PREVIEW_SPEC.ghostLifeMs } : null;
  });
}
export function speedJetReach(sheet, frameData, facing = 1) {
  const b = frameData?.bounds, angle = sheet?.mechSocket?.directionDeg;
  if (!b || !finite(b.x, b.y, b.width, b.height, angle) || b.width <= 0 || b.height <= 0) return 0;
  const radians = angle * Math.PI / 180, dx = Math.cos(radians), dy = Math.sin(radians);
  const scale = sheet.scale.numerator / sheet.scale.denominator;
  return Math.max(0, ...[b.x, b.x + b.width].flatMap(x => [b.y, b.y + b.height]
    .map(y => ((x - sheet.pivot.x) * dx + (y - sheet.pivot.y) * dy) * scale)));
}

/** Nearest finite visual ray: walls block farther floors; no collision data is modified. */
export function jetFloorContact(attachment, reach, rects) {
  if (!attachment || !finite(attachment.x, attachment.y, attachment.directionDeg, reach) || reach <= 0) return null;
  const radians = attachment.directionDeg * Math.PI / 180, dx = Math.cos(radians), dy = Math.sin(radians);
  if (dy <= 1e-9) return null;
  let nearest = null;
  for (const raw of rects || []) {
    const rect = Array.isArray(raw) ? raw : [raw.x, raw.y, raw.width ?? raw.w, raw.height ?? raw.h];
    const [x, y, w, h] = rect;
    if (!finite(x, y, w, h) || w <= 0 || h <= 0) continue;
    let enter = -Infinity, leave = Infinity, face = null, blocked = false;
    for (const [origin, delta, lo, hi, positiveFace, negativeFace] of [
      [attachment.x, dx, x, x + w, 'left', 'right'], [attachment.y, dy, y, y + h, 'top', 'bottom']]) {
      if (Math.abs(delta) < 1e-9) { if (origin < lo || origin > hi) blocked = true; continue; }
      let a = (lo - origin) / delta, b = (hi - origin) / delta;
      const side = delta > 0 ? positiveFace : negativeFace;
      if (a > b) [a, b] = [b, a];
      if (a > enter + 1e-7) { enter = a; face = side; }
      else if (Math.abs(a - enter) <= 1e-7 && face !== side) face = 'corner';
      leave = Math.min(leave, b);
    }
    if (blocked || enter > leave || leave < 0 || enter > reach) continue;
    const distance = Math.max(0, enter), contact = { point: { x: attachment.x + dx * distance, y: attachment.y + dy * distance },
      rect: [x, y, w, h], face: enter < 0 ? 'inside' : face, distance, range: reach,
      source: { x: attachment.x, y: attachment.y, directionDeg: attachment.directionDeg } };
    if (!nearest || contact.distance < nearest.distance) nearest = contact;
  }
  return nearest?.face === 'top' ? { ...nearest, normal: { x: 0, y: -1 }, contactKind: 'jet-floor' } : null;
}
function enqueueMech(scene, data) {
  const manifest = validatePackage(data);
  if (manifest.packageId !== MECH) throw new Error('Speed preview mech id mismatch');
  for (const sheet of manifest.sheets) if (KEYS.includes(sheet.id) && !scene.textures.exists(sheetKey(MECH, sheet.id))) {
    scene.load.spritesheet(sheetKey(MECH, sheet.id), 'assets/vfx/mech/shared/dash-strike/' + sheet.file,
      { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight, startFrame: 0, endFrame: sheet.frameCount - 1 });
  }
}

/** Temporary, explicit-URL presentation only. It never writes actions, clocks, bodies, damage or approved artwork. */
export default class SpeedPreviewPresentation {
  static preload(scene) {
    if (!speedPreviewEnabled()) return false;
    for (const [kind, id] of Object.entries(PACKAGES)) VfxAssetPackage.preload(scene, id, 'assets/vfx/skills/' + kind);
    const key = packageKey(MECH);
    if (scene.cache.json.exists(key)) enqueueMech(scene, scene.cache.json.get(key));
    else {
      scene.load.once('filecomplete-json-' + key, (_key, _type, data) => enqueueMech(scene, data));
      scene.load.json(key, 'assets/vfx/mech/shared/dash-strike/manifest.json');
    }
    return true;
  }

  constructor(scene, options = {}) {
    this.s = scene; this.ready = false; this.dead = false;
    this.enabled = speedPreviewEnabled(options.search ?? globalThis.location?.search ?? '');
    this.records = new Map(); this.phantoms = new Map(); this.scare = null;
    this.tails = new Map(); this._owned = new Set(); this.hidden = new Map();
    this.serial = 0; this.tailSerial = 0; this.lastClock = null; this.listeners = [];
    this.metrics = { selectedSamples: 0, cleaned: 0, maxOwned: 0, groundContactCount: 0 };
    if (!this.enabled) return;
    this.packages = new Map();
    for (const [kind, id] of Object.entries(PACKAGES)) {
      const pack = new VfxAssetPackage(scene, id);
      if (pack.manifest.authorizedForCoreIntegration !== false || pack.manifest.review?.runtimePreviewAuthorized !== true)
        throw new Error('Speed preview requires explicit preview-only authorization: ' + id);
      this.packages.set(kind, pack);
    }
    this.mech = new VfxAssetPackage(scene, MECH);
    for (const sheet of KEYS) if (!this.mech.sheets.has(sheet) || !scene.textures.exists(sheetKey(MECH, sheet)))
      throw new Error('Missing preview key-pose sheet: ' + sheet);
    this.ready = true;
    this.listeners = [['postupdate', () => this.update()], ['shutdown', () => this.destroy()]];
    for (const [event, listener] of this.listeners) scene.events.on(event, listener);
  }

  get ownedSprites() { return [...this._owned].filter(sprite => sprite.active !== false); }
  now() { return Number.isFinite(this.s.encounter?.clock) ? this.s.encounter.clock : 0; }
  paused() { return !!(this.s.overviewOpen || this.s.exporting || this.s.sys?.isPaused?.()); }
  cameraZoom() { const zoom = this.s.cameras?.main?.zoom; return Number.isFinite(zoom) && zoom > 0 ? zoom : COMBAT_ZOOM; }
  own(sprite, info) { sprite.speedPreviewSource = info; this._owned.add(sprite); return sprite; }
  drop(sprite) { if (!sprite) return; if (sprite.active !== false) sprite.destroy(); this._owned.delete(sprite); }
  hide(sprite) { if (!sprite || sprite.active === false) return; if (!this.hidden.has(sprite)) this.hidden.set(sprite, sprite.visible); sprite.setVisible(false); }
  restore(sprite) { if (!this.hidden.has(sprite)) return; if (sprite.active !== false && !(sprite === this.s.boss && this.s.encounter?.result === 'victory')) sprite.setVisible(this.hidden.get(sprite)); this.hidden.delete(sprite); }
  fxName(record, prefix) { return record.unit === 'blue' && ['dash-smear', 'directional-speed-lines'].includes(prefix) ? prefix : prefix + '-' + record.unit; }

  makeRecord(action, id, unit, x, feet, facing, kind, source) {
    const record = { id, castId: action.castId || id, action, kind, unit, source, facing: facing < 0 ? -1 : 1,
      position: { x, y: feet }, phase: 'warning', stage: 'warning', bornAt: action.at, ended: false,
      sprites: new Map(), ghosts: new Map(), history: [], attachments: {}, groundContacts: [], groundContactKind: null };
    this.records.set(id, record); return record;
  }

  actor(record, frame) {
    let sprite = record.sprites.get('actor');
    if (!sprite) {
      sprite = this.own(this.mech.create(record.unit + '-keys', record.position.x, record.position.y, 49),
        { role: 'actor', packageId: MECH, sheetId: record.unit + '-keys', recordId: record.id });
      record.sprites.set('actor', sprite);
    }
    this.mech.place(sprite, record.unit + '-keys', record.position.x, record.position.y, record.facing < 0);
    sprite.setFrame(frame).setAlpha(1).setVisible(true);
    record.actorFrame = frame;
    this.hide(record.source);
  }

  continuous(record, key, sheetId, animation, age, x, y, depth) {
    const pack = this.packages.get(record.kind);
    let sprite = record.sprites.get(key);
    if (!sprite) {
      sprite = this.own(pack.create(sheetId, x, y, depth), { role: key, packageId: pack.id, sheetId, recordId: record.id });
      record.sprites.set(key, sprite);
    }
    pack.place(sprite, sheetId, x, y, record.facing < 0); pack.sample(sprite, animation, age);
    sprite.setAlpha(1); return sprite;
  }

  removeContinuous(record) {
    for (const key of ['long-jet', 'smear', 'speed-lines']) { this.drop(record.sprites.get(key)); record.sprites.delete(key); }
  }

  burst(record, kind, bornAt, x, y, attachment = null) {
    const pack = this.packages.get(record.kind), sheetId = this.fxName(record, kind);
    const animation = sheetId + (kind === 'startup-ring' ? '-burst' : '-stop');
    const id = record.id + ':' + kind;
    if (this.tails.has(id)) return this.tails.get(id);
    const sprite = this.own(pack.create(sheetId, x, y, kind === 'startup-ring' ? 47 : 50),
      { role: kind, packageId: pack.id, sheetId, recordId: record.id });
    pack.place(sprite, sheetId, x, y, record.facing < 0);
    const lifetime = pack.animations.get(animation).durationsMs.reduce((sum, n) => sum + n, 0);
    const tail = { id, recordId: record.id, castId: record.castId, unit: record.unit, kind, sprite, pack,
      sheetId, animation, bornAt, expiresAt: bornAt + lifetime, x, y, facing: record.facing, attachment };
    this.tails.set(id, tail); return tail;
  }

  history(record, x, y, at) {
    const last = record.history.at(-1);
    if (!finite(x, y, at) || last && at < last.at) return;
    if (last && at === last.at) return;
    record.history.push({ x, y, at, distance: last ? last.distance + Math.hypot(x - last.x, y - last.y) : 0 });
    if (record.history.length > 512) record.history.splice(0, record.history.length - 512);
  }

  ghosts(record, now, select = false) {
    const pack = this.packages.get(record.kind), sheetId = this.fxName(record, 'afterimage');
    if (select) {
      const samples = speedGhostSamples(record.history, record.sampleZoom);
      for (let index = 0; index < samples.length; index++) {
        const point = samples[index], sampleAgeMs = SPEED_PREVIEW_SPEC.ghostAgesMs[index];
        if (!point) continue;
        let ghost = record.ghosts.get(sampleAgeMs);
        if (!ghost) { ghost = { sprite: null, sampleAgeMs }; record.ghosts.set(sampleAgeMs, ghost); }
        // A nonuniform age slot chooses an observed path point. Its birth is that point's immutable passage time.
        Object.assign(ghost, point, { frozen: false, sheetId, unit: record.unit, recordId: record.id });
        this.metrics.selectedSamples++;
      }
    }
    for (const ghost of record.ghosts.values()) {
      const age = now - ghost.bornAt, sample = animationSample(pack.animations.get(sheetId + '-fade'), age);
      const alphas = record.unit === 'green' ? [144, 112, 80, 56, 32, 0] : [128, 96, 64, 48, 32, 0];
      ghost.frame = sample.frame; ghost.alpha = age >= 0 && sample.visible ? alphas[sample.frame] / 255 : 0;
      if (age < 0 || age >= SPEED_PREVIEW_SPEC.ghostLifeMs || !sample.visible || ghost.alpha === 0) {
        this.drop(ghost.sprite); ghost.sprite = null; continue;
      }
      if (!ghost.sprite) ghost.sprite = this.own(pack.create(sheetId, ghost.x, ghost.y, 47),
        { role: 'afterimage', packageId: pack.id, sheetId, recordId: record.id, distancePx: ghost.distancePx });
      pack.place(ghost.sprite, sheetId, ghost.x, ghost.y, record.facing < 0);
      pack.sample(ghost.sprite, sheetId + '-fade', age);
      // All fade alpha is already baked into the six approved source frames.
      ghost.sprite.setAlpha(1);
    }
  }

  jetGround(record, jetSprite, sheetId, now) {
    const pack = this.packages.get(record.kind), sheet = pack.sheets.get(sheetId);
    const frame = Number(jetSprite.frame?.name ?? jetSprite.frame);
    const data = pack.manifest.frameData[sheetId].find(item => item.frame === frame);
    const range = speedJetReach(sheet, data, record.facing), arena = this.s.arena;
    const rects = [...new Set([...(arena?.allRects || []), ...(arena?.solidRects || [])])];
    const hit = jetFloorContact(record.attachments.dash, range, rects);
    record.currentJetFloorHit = hit ? { ...hit, frame, sheetId } : null;
    if (!hit) return;
    const activeDust = [...this.tails.values()].filter(tail => tail.kind === 'ground-dust' && tail.expiresAt > now);
    if (activeDust.length >= 2) return;
    if (record.lastDustPoint && Math.hypot(hit.point.x - record.lastDustPoint.x, hit.point.y - record.lastDustPoint.y) < 96 / record.sampleZoom) return;
    const id = record.id + ':ground-dust:' + (++this.tailSerial), dust = 'ground-dust', animation = 'ground-dust-burst';
    const sprite = this.own(pack.create(dust, hit.point.x, hit.point.y, 46),
      { role: 'ground-dust', packageId: pack.id, sheetId: dust, recordId: record.id, contactKind: 'jet-floor' });
    pack.place(sprite, dust, hit.point.x, hit.point.y, record.facing < 0);
    const duration = pack.animations.get(animation).durationsMs.reduce((sum, ms) => sum + ms, 0);
    const contact = { ...hit, frame, jetSheetId: sheetId, sheetId: dust, bornAt: now, expiresAt: now + duration };
    const tail = { id, recordId: record.id, castId: record.castId, unit: record.unit, kind: 'ground-dust', sprite, pack,
      sheetId: dust, animation, bornAt: now, expiresAt: now + duration, x: hit.point.x, y: hit.point.y,
      facing: record.facing, attachment: null, groundContact: contact };
    this.tails.set(id, tail); record.lastDustPoint = { ...hit.point };
    record.groundContacts.push(contact); if (record.groundContacts.length > 24) record.groundContacts.shift();
    record.groundContactKind = 'jet-floor'; this.metrics.groundContactCount++;
  }
  rush(record, now, releaseAt, departure) {
    if (record.phase !== 'rush') {
      record.rushAt = releaseAt; record.sampleZoom = this.cameraZoom();
      this.history(record, departure.x, departure.y, releaseAt);
      this.burst(record, 'startup-ring', releaseAt, departure.x, departure.y - (128 - 80) * SPEED_PREVIEW_SPEC.mechScale);
    }
    record.phase = record.stage = 'rush'; this.actor(record, 1);
    this.history(record, record.position.x, record.position.y, now);
    const pack = this.packages.get(record.kind), jet = this.fxName(record, 'thruster-dash');
    const point = attachmentWorld(pack.sheets.get(jet), record.position.x, record.position.y, record.facing);
    record.attachments.dash = point;
    const jetSprite = this.continuous(record, 'long-jet', jet, jet + '-loop', now - releaseAt, point.x, point.y, 50);
    this.jetGround(record, jetSprite, jet, now);
    const smear = this.fxName(record, 'dash-smear'), speed = this.fxName(record, 'directional-speed-lines');
    const centerY = record.position.y - (128 - 80) * SPEED_PREVIEW_SPEC.mechScale;
    this.continuous(record, 'smear', smear, smear + '-loop', now - releaseAt, record.position.x, centerY, 46);
    this.continuous(record, 'speed-lines', speed, speed + '-loop', now - releaseAt, record.position.x, centerY, 46);
    this.ghosts(record, now, true);
  }

  recover(record, now, recoverAt) {
    if (record.phase !== 'recover') {
      this.history(record, record.position.x, record.position.y, recoverAt);
      this.ghosts(record, recoverAt, true);
      for (const ghost of record.ghosts.values()) ghost.frozen = true;
      record.recoverAt = recoverAt;
      const pack = this.packages.get(record.kind), jet = this.fxName(record, 'thruster-brake');
      const point = attachmentWorld(pack.sheets.get(jet), record.position.x, record.position.y, record.facing);
      record.attachments.brake = point;
      this.burst(record, 'thruster-brake', recoverAt, point.x, point.y, point);
      this.removeContinuous(record);
    }
    record.phase = record.stage = 'recover'; this.actor(record, 2); this.ghosts(record, now);
  }

  warning(record, action, now) {
    record.phase = record.stage = 'warning'; this.actor(record, 0);
    if (record.kind !== 'scare') return;
    const pack = this.packages.get('scare'), repeat = pack.sheets.get('warning-line-repeat'), cap = pack.sheets.get('warning-line-end');
    if (!record.warningSegments) {
      record.warningSegments = [];
      const scale = repeat.scale.numerator / repeat.scale.denominator;
      const end = action.startX + record.facing * action.distance;
      const capLength = cap.frameWidth * scale, tiled = Math.max(0, action.distance - capLength);
      for (let offset = 0; offset < tiled; offset += repeat.frameWidth * scale) {
        const width = Math.min(repeat.frameWidth, (tiled - offset) / scale);
        const cropX = record.facing < 0 ? repeat.frameWidth - width : 0;
        const logicalX = action.startX + record.facing * offset;
        // Phaser3.80.1 reflects crop UVs independently of its quad: offset the partial native frame only.
        const x = logicalX + (record.facing < 0 ? cropX * scale : 0);
        const sprite = this.own(pack.create(repeat.id, x, action.startY, 710),
          { role: 'warning-repeat', packageId: pack.id, sheetId: repeat.id, recordId: record.id });
        pack.place(sprite, repeat.id, x, action.startY, record.facing < 0);
        sprite.setCrop(cropX, 0, width, repeat.frameHeight);
        record.warningSegments.push({ sprite, end: false, width });
      }
      const sprite = this.own(pack.create(cap.id, end, action.startY, 710),
        { role: 'warning-end', packageId: pack.id, sheetId: cap.id, recordId: record.id });
      pack.place(sprite, cap.id, end, action.startY, record.facing < 0);
      if (action.distance < capLength) {
        const shown = action.distance / scale;
        if (record.facing < 0) {
          pack.place(sprite, cap.id, end - (cap.frameWidth - shown) * scale, action.startY, true);
          sprite.setCrop(0, 0, shown, cap.frameHeight);
        } else sprite.setCrop(cap.frameWidth - shown, 0, shown, cap.frameHeight);
      }
      record.warningSegments.push({ sprite, end: true, width: Math.min(cap.frameWidth, action.distance / scale) });
    }
    const age = now - action.at;
    for (const segment of record.warningSegments) {
      const id = segment.end ? 'warning-line-end-loop' : 'warning-line-loop';
      pack.sample(segment.sprite, id, age); segment.sprite.setAlpha(1);
    }
    record.warningFlash = false;
  }

  flashWarning(record, action, now) {
    if (!Number.isFinite(record.whiteFlashBornAt)) {
      record.whiteFlashBornAt = action.rushAt ?? now;
      record.whiteFlashExpiresAt = record.whiteFlashBornAt + 50;
      if (!record.warningSegments && now < record.whiteFlashExpiresAt) this.warning(record, action, now);
    }
    if (now >= record.whiteFlashExpiresAt) { this.removeWarning(record); return; }
    record.warningFlash = true;
    const pack = this.packages.get('scare');
    for (const segment of record.warningSegments || []) {
      const id = segment.end ? 'warning-line-end-lock-flash' : 'warning-line-lock-flash';
      pack.sample(segment.sprite, id, now - record.whiteFlashBornAt); segment.sprite.setAlpha(1);
    }
  }
  removeWarning(record) {
    for (const segment of record.warningSegments || []) this.drop(segment.sprite);
    record.warningSegments = null; record.warningFlash = false;
  }

  syncScare(action, now) {
    if (action?.kind !== 'scare' || !Number.isFinite(action.at) || action.at > now) action = null;
    const old = this.scare;
    if (old && !old.ended && old.action !== action) {
      const recoveryAt = old.action.recoverAt;
      const normal = old.action.stage === 'recover' && Number.isFinite(recoveryAt) && now >= recoveryAt + SPEED_PREVIEW_SPEC.scareRecoverMs;
      if (normal && old.phase !== 'recover') this.recover(old, now, recoveryAt);
      this.endRecord(old, normal);
    }
    if (!action) return;
    const body = this.s.boss?.body;
    if (!body?.center || !finite(body.center.x, body.bottom)) return;
    let record = this.scare;
    if (!record || record.action !== action || record.ended) {
      record = this.makeRecord(action, 'speed-scare-' + (++this.serial), 'blue', body.center.x, body.bottom, action.dir, 'scare', this.s.boss);
      this.scare = record;
    }
    record.position = { x: body.center.x, y: body.bottom };
    this.hide(this.s.encounter?.pressure?.fx);
    if (action.stage === 'warning') this.warning(record, action, now);
    else if (action.stage === 'rush') {
      this.flashWarning(record, action, now);
      this.rush(record, now, action.rushAt ?? now, { x: action.startX, y: record.history[0]?.y ?? body.bottom });
    } else if (action.stage === 'recover') {
      this.removeWarning(record); this.recover(record, now, action.recoverAt ?? now);
    }
  }
  syncPhantoms(action, now) {
    if (action?.kind !== 'slaughter' || !Number.isFinite(action.at) || action.at > now) action = null;
    const seen = new Set();
    for (const strike of action?.strikes || []) {
      const id = action.castId + ':' + strike.index; seen.add(id);
      let record = this.phantoms.get(id);
      if (strike.skipped || strike.done) {
        if (record && !record.ended) {
          const complete = Number.isFinite(strike.endedAt);
          if (complete && record.phase !== 'recover') {
            record.position = { x: strike.mech?.x ?? strike.ex, y: strike.feet };
            this.recover(record, now, action.at + strike.endedAt);
          }
          this.endRecord(record, complete);
        }
        continue;
      }
      if (!record) {
        record = this.makeRecord(action, id, strike.index % 2 ? 'green' : 'purple', strike.mech?.x ?? strike.sx,
          strike.feet, strike.facing, 'slaughter', strike.mech);
        record.strike = strike; this.phantoms.set(id, record);
      }
      if (record.ended) continue;
      record.position = { x: strike.mech?.x ?? strike.previous ?? strike.sx, y: strike.feet };
      // Legacy ghost lifetime/alpha is not inherited. Keep its ownership with the skill's existing cleanup.
      for (const ghost of strike.ghosts || []) this.hide(ghost.sprite);
      if (!strike.released) { this.hide(strike.warning); this.warning(record, action, now); }
      else if (Number.isFinite(strike.endedAt)) this.recover(record, now, action.at + strike.endedAt);
      else {
        const releaseAt = record.rushAt ?? action.at + strike.index * PHANTOM_INTERVAL + PHANTOM_TUNING.warning;
        this.rush(record, now, releaseAt, { x: strike.sx, y: strike.feet });
      }
    }
    for (const record of this.phantoms.values()) {
      if (record.ended || seen.has(record.id)) continue;
      const normal = record.action.strikes?.every(strike => strike.done || strike.skipped) && Number.isFinite(record.strike.endedAt);
      this.endRecord(record, normal);
    }
  }

  endRecord(record, complete) {
    if (record.ended) return;
    record.ended = true; this.removeWarning(record); this.removeContinuous(record);
    const actor = record.sprites.get('actor'), brake = this.tails.get(record.id + ':thruster-brake');
    if (complete && actor && brake && this.now() < brake.expiresAt) {
      const id = record.id + ':brake-actor';
      this.tails.set(id, { id, recordId: record.id, castId: record.castId, unit: record.unit, kind: 'brake-actor',
        sprite: actor, pack: this.mech, sheetId: record.unit + '-keys', fixedFrame: 2,
        bornAt: brake.bornAt, expiresAt: brake.expiresAt, x: record.position.x, y: record.position.y,
        facing: record.facing, attachment: null });
    } else this.drop(actor);
    record.sprites.delete('actor'); this.restore(record.source);
    this.restore(record.strike?.warning);
    if (record.kind === 'scare') this.restore(this.s.encounter?.pressure?.fx);
    if (!complete) {
      for (const ghost of record.ghosts.values()) this.drop(ghost.sprite);
      for (const [id, tail] of this.tails) if (tail.recordId === record.id) { this.drop(tail.sprite); this.tails.delete(id); }
      this.removeRecord(record); return;
    }
    record.phase = record.stage = 'tail';
    for (const ghost of record.ghosts.values()) ghost.frozen = true;
    record.retireAt = Math.max(this.now(), ...[...record.ghosts.values()].map(ghost => ghost.expiresAt),
      ...[...this.tails.values()].filter(tail => tail.recordId === record.id).map(tail => tail.expiresAt));
  }

  removeRecord(record) {
    for (const sprite of record.sprites.values()) this.drop(sprite);
    for (const ghost of record.ghosts.values()) this.drop(ghost.sprite);
    this.removeWarning(record); this.restore(record.source);
    this.records.delete(record.id); this.phantoms.delete(record.id);
    if (this.scare === record) this.scare = null;
    this.metrics.cleaned++;
  }

  renderTails(now) {
    for (const [id, tail] of this.tails) {
      if (now >= tail.expiresAt || now < tail.bornAt) { this.drop(tail.sprite); this.tails.delete(id); continue; }
      if (Number.isFinite(tail.fixedFrame)) tail.sprite.setFrame(tail.fixedFrame).setVisible(true);
      else tail.pack.sample(tail.sprite, tail.animation, now - tail.bornAt);
      tail.sprite.setAlpha(1);
    }
    for (const record of [...this.records.values()]) if (record.ended) {
      this.ghosts(record, now);
      if (now >= record.retireAt) this.removeRecord(record);
    }
  }

  update() {
    if (!this.ready || this.dead) return;
    const now = this.now();
    if (this.lastClock !== null && now < this.lastClock) { this.clear('clock rollback'); this.lastClock = now; return; }
    if (this.s.inspection || this.s.encounter?.result) { this.clear(this.s.inspection ? 'inspection' : 'result'); this.lastClock = now; return; }
    if (this.paused()) return;
    this.lastClock = now;
    const pressure = this.s.encounter?.pressure;
    this.syncScare(pressure?.action, now); this.syncPhantoms(pressure?.arsenal?.action, now);
    this.renderTails(now); this.metrics.maxOwned = Math.max(this.metrics.maxOwned, this.ownedSprites.length);
    for (const sprite of [...this.hidden.keys()]) if (sprite.active === false) this.hidden.delete(sprite);
  }

  clear(reason = 'cancel') {
    for (const sprite of this._owned) if (sprite.active !== false) sprite.destroy();
    this._owned.clear(); for (const sprite of [...this.hidden.keys()]) this.restore(sprite);
    this.records.clear(); this.phantoms.clear(); this.tails.clear(); this.scare = null; this.lastClearReason = reason;
  }

  presentationState() {
    const serialize = record => ({ id: record.id, castId: record.castId, kind: record.kind, unit: record.unit,
      phase: record.phase, stage: record.stage, facing: record.facing, position: { ...record.position }, actorFrame: record.actorFrame,
      bornAt: record.bornAt, rushAt: record.rushAt, recoverAt: record.recoverAt, ended: record.ended,
      warningFlash: !!record.warningFlash, whiteFlashBornAt: record.whiteFlashBornAt, whiteFlashExpiresAt: record.whiteFlashExpiresAt, warningSegments: (record.warningSegments || []).length,
      attachments: structuredClone(record.attachments), groundContacts: structuredClone(record.groundContacts), groundContactKind: record.groundContactKind,
      currentJetFloorHit: record.currentJetFloorHit ? structuredClone(record.currentJetFloorHit) : null,
      ghosts: [...record.ghosts.values()].map(({ sprite, ...ghost }) => ({ ...ghost, visible: !!sprite?.visible,
        spriteAlpha: sprite?.alpha ?? null, spriteOriginX: sprite?.originX ?? null, spriteOriginY: sprite?.originY ?? null })) });
    return { enabled: this.enabled, ready: this.ready, dead: this.dead, clock: this.lastClock, paused: this.paused(),
      scare: this.scare ? serialize(this.scare) : null, phantoms: [...this.phantoms.values()].map(serialize),
      ghosts: [...this.records.values()].flatMap(record => serialize(record).ghosts),
      tails: [...this.tails.values()].map(tail => ({ id: tail.id, recordId: tail.recordId, castId: tail.castId,
        kind: tail.kind, unit: tail.unit, sheetId: tail.sheetId, bornAt: tail.bornAt, expiresAt: tail.expiresAt,
        position: { x: tail.x, y: tail.y }, facing: tail.facing, attachment: tail.attachment ? structuredClone(tail.attachment) : null,
        groundContact: tail.groundContact ? structuredClone(tail.groundContact) : null })),
      groundContacts: [...this.tails.values()].filter(tail => tail.groundContact).map(tail => structuredClone(tail.groundContact)),
      groundContactKinds: [...this.tails.values()].filter(tail => tail.groundContact).map(() => 'jet-floor'),
      groundPatchCount: [...this.tails.values()].filter(tail => tail.kind === 'ground-dust').length, owned: this.ownedSprites.length, recordCount: this.records.size, metrics: { ...this.metrics },
      dynamicTextures: [], lastClearReason: this.lastClearReason ?? null,
      limitations: ['Preview only; candidate/core authorizations remain false.',
        'All key poses have no foot contacts: no skids or rain; dust only at the nearest real top face reached by the current finite jet frame.',
        'Four actual-history ages32/80/152/256ms: spacing follows each skill true velocity; no forced320px phantom ghost.'] };
  }

  destroy() {
    if (this.dead) return; this.clear('shutdown'); this.dead = true; this.ready = false;
    for (const [event, listener] of this.listeners) this.s.events.off(event, listener); this.listeners = [];
  }
}







