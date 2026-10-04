import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import SpeedEventPresentation, { SPEED_EVENT_NAMES, SPEED_INTERACTION_SLOTS } from '../src/Systems/vfx/SpeedEventPresentation.js';
import { packageKey } from '../src/Systems/vfx/VfxAssetPackage.js';

// Real production events are tested as observations here, never as a replacement
// for the separate real-player scene checks. Asset integrity remains in check_speed_vfx.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = file => JSON.parse(readFileSync(resolve(ROOT, file), 'utf8'));
const manifests = ['scare', 'slaughter'].map(skill => json('assets/vfx/skills/' + skill + '/manifest.json'));
const mech = json('assets/vfx/mech/shared/dash-strike/manifest.json');
const interactionPackage = json('assets/vfx/skills/slaughter/interaction/manifest.json');
const protectedPaths = ['src/Systems/vfx/SpeedPreviewPresentation.js', ...['scare', 'slaughter'].map(s => 'assets/vfx/skills/' + s + '/manifest.json')];
const digest = path => createHash('sha256').update(readFileSync(resolve(ROOT, path))).digest('hex');
const protectedBefore = protectedPaths.map(digest);
let passed = 0; const failures = [];
function check(name, fn) { try { fn(); passed++; console.log('PASS: ' + name); } catch (e) { failures.push(name); console.error('FAIL: ' + name + '\n' + e.stack); } }
const near = (a, b, label = 'coordinate') => assert(Math.abs(a - b) < 1e-6, `${label}: ${a} != ${b}`);
class Sprite {
  constructor(x = 0, y = 0, key = '', frame = 0) { Object.assign(this, { x, y, texture: { key }, frame: { name: frame }, active: true, visible: true, alpha: 1, flipX: false, originX: 0, originY: 0, scaleX: 1, scaleY: 1, depth: 0, rotation: 0 }); }
  setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; } setDepth(v) { this.depth = v; return this; }
  setOrigin(x, y = x) { this.originX = x; this.originY = y; return this; } setBlendMode(v) { this.blendMode = v; return this; }
  setPosition(x, y) { this.x = x; this.y = y; return this; } setFlipX(v) { this.flipX = v; return this; }
  setFrame(v) { this.frame = { name: v }; return this; } setVisible(v) { this.visible = v; return this; }
  setAlpha(v) { this.alpha = v; return this; } setCrop(...v) { this.crop = v; return this; }
  clearTint() { return this; } setTint(v) { this.tint = v; return this; } setRotation(v) { this.rotation = v; return this; }
  destroy() { this.active = false; this.visible = false; }
}
function fixture(options = {}) {
  const cache = new Map([...manifests, mech, ...(options.withInteractions ? [interactionPackage] : [])].map(m => [packageKey(m.packageId), m]));
  const s = { encounter: { clock: 0, result: null, pressure: { action: null, arsenal: { action: null } } },
    clocks: { worldNow: 0, worldPaused: false, worldDelta: 0, worldScale: 1 }, inspection: false, overviewOpen: false, exporting: false,
    events: new EventEmitter(), cache: { json: { get: k => cache.get(k), exists: k => cache.has(k) } }, textures: { exists: () => true },
    uiCamera: { ignore() {} }, add: { sprite: (x, y, key, frame) => new Sprite(x, y, key, frame) },
    cameras: { main: { zoom: .48 } }, scale: { width: 1920, height: 1080 }, arena: { allRects: [], solidRects: [] },
    boss: new Sprite(1000, 2000, 'blue-idle') };
  s.boss.body = { center: { x: 1000, y: 1800 }, bottom: 2000, top: 1600, width: 200, height: 400 };
  s.encounter.pressure.fx = new Sprite();
  const v = new SpeedEventPresentation(s, { search: '?speedPreview=1', range: 1800, ...options });
  const tick = time => { s.clocks.worldDelta = time - s.encounter.clock; s.encounter.clock = s.clocks.worldNow = time; s.events.emit('postupdate'); };
  const emit = (name, data) => s.events.emit(name, data);
  return { s, v, tick, emit };
}
const warning = (segment = 1, at = 0, facing = 1) => ({ castId: 'rush-test', segment, count: 3, worldMs: at, x: 1000, y: 2000,
  targetX: 1000 + facing * 500, targetY: 2000, dx: facing, dy: 0, warningMs: segment === 1 ? 800 : 350 });
const dash = (segment = 1, at = 800, facing = 1) => ({ castId: 'rush-test', segment, count: 3, worldMs: at, x: 1000, y: 2000, dx: facing, dy: 0, speed: 2600 });
const stop = (segment = 1, at = 1400) => ({ castId: 'rush-test', segment, count: 3, worldMs: at, x: 2560, y: 2000, reason: 'range' });
const end = (at = 2300, reason = 'complete') => ({ castId: 'rush-test', segment: 3, count: 3, worldMs: at, reason });
function runningRush() {
  const f = fixture(); f.emit('rush-warning', warning()); f.tick(0); f.emit('rush-dash', dash()); f.tick(800);
  for (let at = 850; at <= 1400; at += 50) { f.s.boss.body.center.x = 1000 + 2600 * (at - 800) / 1000; f.tick(at); }
  return f;
}
function runningPhantom(index = 0, facing = 1, options = {}) {
  const f = fixture(options), releasedAt = 1700 + index * 700;
  const strike = { index, sx: 1000, ex: 1000 + facing * 2000, feet: 2000, facing, previous: 1000,
    mech: new Sprite(1000, 2000, 'source-phantom'), warning: new Sprite(), ghosts: [], released: true, done: false };
  const action = { kind: 'slaughter', castId: 'phantom-test', at: 0, strikes: [strike] };
  f.s.encounter.pressure.arsenal.action = action; f.s.encounter.pressure.arsenal.phantomEvent = () => {};
  const payload = { castId: action.castId, index, unit: index % 2 ? 'green' : 'purple', worldMs: releasedAt,
    x: 5000, y: 1000, spawnX: 1000, spawnY: 2000, endX: strike.ex, facing, speed: 2100 };
  f.emit('phantom-release', payload); f.tick(releasedAt);
  for (let elapsed = 50; elapsed <= 400; elapsed += 50) { strike.mech.x = 1000 + facing * 2100 * elapsed / 1000; f.tick(releasedAt + elapsed); }
  return { ...f, strike, action, payload, releasedAt, stopAt: releasedAt + 400 };
}
const rendered = v => v.ownedSprites.map(s => ({ x: s.x, y: s.y, frame: s.frame.name, alpha: s.alpha, visible: s.visible, rotation: s.rotation, role: s.speedPreviewSource.role }));
check('explicit preview gate and candidate authorization remain required', () => {
  const f = fixture({ search: '?scene=rework' }); assert.equal(f.v.ready, false); assert.equal(f.s.events.listenerCount('rush-warning'), 0); f.v.destroy();
  for (const m of manifests) { assert.equal(m.authorizedForCoreIntegration, false); assert.equal(m.review.runtimePreviewAuthorized, true); assert.equal(m.review.dynamicVisualApproved, false); }
  const g = fixture(); assert.equal(g.v.ready, true); for (const name of SPEED_EVENT_NAMES) assert.equal(g.s.events.listenerCount(name), 1); g.v.destroy();
});
check('events are copied and defer all rendering until the postupdate world clock', () => {
  const f = fixture(), data = warning(), expected = structuredClone(data); f.emit('rush-warning', data); data.x = -9000;
  assert.equal(f.v.ownedSprites.length, 0); f.tick(0); near(f.v.scare.eventWarning.x, expected.x); assert.equal(f.v.scare.warningMs, 800); f.v.destroy();
});
check('each continuous segment has its own warning, release, braking and immutable history', () => {
  const f = runningRush(); f.emit('rush-stop', stop()); f.tick(1400); const old = f.v.scare, births = [...old.ghosts.values()].map(g => g.bornAt);
  const data = warning(2, 1650, -1); data.x = 2560; f.emit('rush-warning', data); f.tick(1650);
  assert.equal(old.ended, true); assert.equal(f.v.scare.segment, 2); assert.equal(f.v.scare.warningMs, 350); assert.equal(f.v.scare.facing, -1);
  assert.notEqual(f.v.scare.id, old.id); assert.deepEqual([...old.ghosts.values()].map(g => g.bornAt), births);
  f.s.boss.body.center.x = 2560; f.tick(1668); assert.equal(f.s.boss.visible, false, 'Old ghost retirement cannot reveal the core actor over the new segment');
  f.emit('rush-dash', { ...dash(2, 2000, -1), x: 2560 }); f.tick(2000);
  const rings = [...f.v.tails.values()].filter(t => t.kind === 'startup-ring'); assert.equal(rings.length, 1); near(rings[0].x, 2560);
  assert.equal(f.v.scare.whiteFlashBornAt, 2000); assert.equal(f.v.scare.whiteFlashExpiresAt, 2050);
  f.tick(2049); assert.equal(f.v.scare.warningFlash, true); f.tick(2050); assert.equal(f.v.presentationState().scare.warningSegments, 0); f.v.destroy();
});
check('batched stop and next-warning preserve the actual stop history without replaying expired jets', () => {
  const f = runningRush(); f.emit('rush-stop', stop()); const next = { ...warning(2, 1650, -1), x: 2560 };
  f.emit('rush-warning', next); f.tick(1650); const old = [...f.v.records.values()].find(r => r.segment === 1);
  near(old.recoverAt, 1400); near(old.history.at(-1).x, 2560); near(old.history.at(-1).at, 1400);
  assert(!f.v.ownedSprites.some(s => s.speedPreviewSource.role === 'long-jet'));
  assert(![...f.v.tails.values()].some(t => t.recordId === old.id && t.kind === 'thruster-brake'));
  assert.equal(f.v.scare.warningMs, 350); f.v.destroy();
});
check('a five-segment cast preserves each locked direction and true body position without changing rules', () => {
  const f = fixture(), castId = 'rage-fixture'; let at = 0;
  for (let segment = 1; segment <= 5; segment++) {
    const facing = segment % 2 ? 1 : -1, x = 1000 + segment * 100;
    const w = { ...warning(segment, at, facing), castId, count: 5, x };
    f.emit('rush-warning', w); f.tick(at); assert.equal(f.v.scare.segment, segment); assert.equal(f.v.scare.count, 5);
    at += w.warningMs; f.s.boss.body.center.x = x + facing * 37;
    f.emit('rush-dash', { ...dash(segment, at, facing), castId, count: 5, x }); f.tick(at);
    near(f.v.scare.position.x, x + facing * 37, 'Follows actual body instead of integrating another trajectory');
    const rec = f.v.scare, ring = f.v.tails.get(rec.id + ':startup-ring'); near(ring.x, x);
    at += 100; const point = { ...stop(segment, at), castId, count: 5, x: x + facing * 297 };
    f.emit('rush-stop', point); f.tick(at); near(f.v.scare.position.x, point.x); assert.equal(f.v.scare.actorFrame, 2);
    if (segment < 5) at += 250;
  }
  at += 900; f.emit('rush-end', { castId, segment: 5, count: 5, worldMs: at, reason: 'complete' }); f.tick(at);
  assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.eventCounts['rush-warning'], 5);
  assert.equal(f.v.eventCounts['rush-dash'], 5); assert.equal(f.v.eventCounts['rush-stop'], 5); assert.equal(f.v.eventCounts['rush-end'], 1); f.v.destroy();
});
check('locked diagonal warning uses rotated native repeated bitmaps and keeps the machine upright', () => {
  for (const facing of [1, -1]) {
    const f = fixture({ range: 1123 }), data = { ...warning(1, 0, facing), dx: facing * Math.sqrt(3) / 2, dy: .5 };
    f.emit('rush-warning', data); f.tick(0); const rec = f.v.scare, angle = Math.atan2(data.dy, data.dx) - (facing < 0 ? Math.PI : 0);
    assert(rec.warningSegments.length > 1); const actor = rec.sprites.get('actor'); near(actor.rotation, 0);
    let total = 0; const intervals = [];
    for (const part of rec.warningSegments) {
      const sprite = part.sprite, p = part.localPosition; near(sprite.rotation, angle); near(sprite.scaleX, 25 / 12); near(sprite.scaleY, 25 / 12);
      near(sprite.x, data.x + p.x * Math.cos(angle) - p.y * Math.sin(angle)); near(sprite.y, data.y + p.x * Math.sin(angle) + p.y * Math.cos(angle));
      const sheet = f.v.packages.get('scare').sheets.get(part.end ? 'warning-line-end' : 'warning-line-repeat');
      const [cropX, , width] = sprite.crop || [0, 0, sheet.frameWidth];
      const nativeA = facing < 0 ? sheet.frameWidth - cropX : cropX;
      const nativeB = facing < 0 ? sheet.frameWidth - cropX - width : cropX + width;
      const a = p.x + (nativeA - sprite.originX * sheet.frameWidth) * sprite.scaleX;
      const b = p.x + (nativeB - sprite.originX * sheet.frameWidth) * sprite.scaleX;
      intervals.push([Math.min(a, b), Math.max(a, b)]); total += width * sprite.scaleX;
    }
    near(total, 1123); intervals.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < intervals.length; i++) near(intervals[i - 1][1], intervals[i][0], 'No rotated warning gap or overlap');
    near(intervals[0][0], facing < 0 ? -1123 : 0); near(intervals.at(-1)[1], facing < 0 ? 0 : 1123); f.v.destroy();
  }
});
check('range comes from the public data getter or an explicit option and never a hidden default', () => {
  const f = fixture({ range: 900 }); f.s.encounter.pressure.rush = { get range() { return 1234; }, trails: new Set() };
  f.emit('rush-warning', warning()); f.tick(0); assert.equal(f.v.scare.range, 1234); f.v.destroy();
  const g = fixture({ range: undefined }); g.emit('rush-warning', warning()); g.tick(0); assert.equal(g.v.scare.range, null); assert(!g.v.scare.warningSegments);
  assert(g.v.presentationState().diagnostics.some(d => d.message.includes('range unavailable'))); g.v.destroy();
});
check('stop freezes the D endpoint and 200ms ankle jet while histories keep original 300ms births', () => {
  const f = runningRush(); f.emit('rush-stop', stop()); f.tick(1400); const rec = f.v.scare, births = [...rec.ghosts.values()].map(g => ({ born: g.bornAt, end: g.expiresAt }));
  for (const item of births) near(item.end - item.born, 300); const brake = f.v.tails.get(rec.id + ':thruster-brake'); near(brake.bornAt, 1400); near(brake.expiresAt, 1600);
  const endpoint = { ...rec.position }; f.s.boss.body.center.x = -100; f.s.boss.body.bottom = -200; f.tick(1599);
  assert.deepEqual(rec.position, endpoint); assert.equal(rec.actorFrame, 2); near(brake.x, rec.attachments.brake.x); near(brake.y, rec.attachments.brake.y);
  assert.deepEqual([...rec.ghosts.values()].map(g => ({ born: g.bornAt, end: g.expiresAt })), births); f.tick(1600); assert(!f.v.tails.has(rec.id + ':thruster-brake')); f.v.destroy();
});
check('complete preserves eligible tails whereas cancel/parry clear every segment and reject late duplicates', () => {
  for (const reason of ['complete', 'cancel', 'parry']) {
    const f = runningRush(); f.emit('rush-stop', stop()); f.tick(1400); f.emit('rush-end', end(1450, reason)); f.tick(1450);
    if (reason === 'complete') assert(f.v.ownedSprites.length > 0, 'Normal independent tails must survive'); else assert.equal(f.v.ownedSprites.length, 0);
    f.emit('rush-dash', dash()); f.emit('rush-warning', warning()); f.tick(1460); assert.equal(f.v.scare, null); f.tick(1800); assert.equal(f.v.ownedSprites.length, 0); f.v.destroy();
  }
});
check('M/world pause freeze rendering and event births; paused cancellation still cleans', () => {
  const f = runningRush(), expected = rendered(f.v), state = f.v.presentationState(); f.s.overviewOpen = true;
  f.emit('rush-stop', stop()); f.tick(1400); assert.deepEqual(rendered(f.v), expected); assert.equal(f.v.presentationState().queuedEvents, 1);
  assert.deepEqual(f.v.presentationState().ghosts, state.ghosts); f.s.overviewOpen = false; f.s.clocks.worldPaused = true; f.tick(1400); assert.deepEqual(rendered(f.v), expected);
  f.emit('rush-end', end(1400, 'parry')); f.tick(1400); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.eventQueue.length, 0); f.v.destroy();
});
check('world slow time advances frames by world milliseconds rather than real duration', () => {
  const f = fixture(); f.emit('rush-warning', warning()); f.tick(0); f.emit('rush-dash', dash()); f.tick(800);
  f.s.clocks.worldScale = .2; f.s.time = { now: 900000 }; f.s.boss.body.center.x = 1052; f.tick(820);
  assert.equal(f.v.scare.whiteFlashBornAt, 800); assert.equal(f.v.scare.warningFlash, true); near(f.v.scare.history.at(-1).at, 820);
  f.s.time.now += 100000; f.tick(849); assert.equal(f.v.scare.warningFlash, true); f.tick(850); assert.equal(f.v.scare.warningFlash, false); f.v.destroy();
});
check('legacy core ghosts are hidden without being destroyed or added to presentation ownership', () => {
  const f = fixture(), source = new Sprite(); f.s.encounter.pressure.rush = { trails: new Set([source]), range: 1800 };
  f.emit('rush-warning', warning()); f.tick(0); assert.equal(source.visible, false); assert.equal(source.active, true); assert(!f.v.ownedSprites.includes(source));
  f.emit('rush-end', end(0, 'cancel')); f.tick(0); assert.equal(source.active, true); f.v.destroy(); assert.equal(source.visible, true);
});
check('phantom release is authoritative, uses screen-edge feet and deduplicates startup', () => {
  const f = fixture(), source = new Sprite(1200, 2000), strike = { index: 0, sx: 1000, ex: 3000, feet: 2000, facing: 1, mech: source, ghosts: [], released: true };
  f.s.encounter.pressure.arsenal = { action: { kind: 'slaughter', castId: 'p', at: 0, strikes: [strike] }, phantomEvent() {} };
  f.tick(1700); assert(!f.v.ownedSprites.some(s => s.speedPreviewSource.role === 'long-jet'), 'No guessed release before the production event');
  const data = { castId: 'p', index: 0, unit: 'purple', worldMs: 1710, x: 9999, y: 555, spawnX: 1000, spawnY: 2000, endX: 3000, facing: 1, speed: 2100 };
  f.emit('phantom-release', data); f.emit('phantom-release', data); f.tick(1710); const rec = f.v.phantoms.get('p:0'); near(rec.rushAt, 1710);
  const ring = [...f.v.tails.values()].find(t => t.kind === 'startup-ring'); near(ring.x, 1000); near(ring.y, 1800); assert.equal(f.v.eventCounts['phantom-release'], 1);
  assert.equal([...f.v.tails.values()].filter(t => t.kind === 'startup-ring').length, 1); assert.equal(rec.source, source); f.v.destroy();
});
check('terrain/hit/parry slots remain empty of artwork and never end the released phantom', () => {
  const f = runningPhantom(), base = { castId: f.action.castId, index: 0, unit: 'purple', worldMs: f.stopAt };
  const events = [['phantom-pass-terrain', { ...base, x: 1500, y: 1955, terrain: [1500, 1800, 200, 400] }],
    ['phantom-hit', { ...base, x: 1700, y: 1900, amount: 90 }], ['phantom-parried', { ...base, x: 1800, y: 1900 }]];
  const before = f.v.ownedSprites.length; for (const [name, data] of events) { f.emit(name, data); f.emit(name, data); } f.tick(f.stopAt);
  const state = f.v.presentationState(); assert.equal(state.phantoms[0].phase, 'rush'); assert.equal(f.v.ownedSprites.length, before);
  for (const [name] of events) { assert.equal(state.eventCounts[name], 1); assert.equal(state.interactions.filter(e => e.name === name).length, 1); }
  assert(state.interactions.every(e => !e.materialReady)); assert.deepEqual(state.interactionSlots, SPEED_INTERACTION_SLOTS); assert.equal(f.strike.done, false); f.v.destroy();
});
check('released phantom survives caster retirement and retains brake200/ghost300 beyond core recovery150', () => {
  for (const index of [0, 1]) {
    const f = runningPhantom(index, index ? -1 : 1); f.action.viewStopped = true; f.tick(f.stopAt);
    assert.equal(f.v.phantoms.values().next().value.phase, 'rush'); f.strike.endedAt = f.stopAt; f.tick(f.stopAt);
    f.strike.done = true; f.strike.mech.setVisible(false); f.tick(f.stopAt + 150);
    assert.equal(f.strike.mech.visible, false, 'Never resurrect the retired core phantom beneath its held D pose'); f.s.encounter.pressure.arsenal.action = null; f.tick(f.stopAt + 150);
    const state = f.v.presentationState(); assert(state.tails.some(t => t.kind === 'thruster-brake')); assert(state.tails.some(t => t.kind === 'brake-actor')); assert(state.ghosts.some(g => g.visible));
    f.tick(f.stopAt + 200); assert(!f.v.presentationState().tails.some(t => t.kind === 'thruster-brake')); f.tick(f.stopAt + 300); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.phantomReleases.size, 0); f.v.destroy();
  }
});
check('old main falls back to the old preview once without double playing either skill', () => {
  const f = fixture(); f.s.encounter.pressure.action = { kind: 'scare', castId: 'old', at: 0, stage: 'warning', dir: 1, startX: 1000, startY: 1800, distance: 1100 };
  f.tick(0); assert.equal(f.v.presentationState().eventModes.rush, false); assert.equal(f.v.records.size, 1); assert.equal(f.v.scare.action.castId, 'old');
  f.s.encounter.pressure.action.stage = 'rush'; f.s.encounter.pressure.action.rushAt = 900; f.tick(900);
  assert.equal(f.v.ownedSprites.filter(s => s.speedPreviewSource.role === 'long-jet').length, 1); f.v.destroy();
  const g = fixture(), strike = { index: 0, sx: 1000, ex: 3000, feet: 2000, facing: 1, mech: new Sprite(1000, 2000), ghosts: [], released: true };
  g.s.encounter.pressure.arsenal.action = { kind: 'slaughter', castId: 'old-phantom', at: 0, strikes: [strike] }; g.tick(1600);
  assert.equal(g.v.presentationState().eventModes.phantom, false); assert.equal(g.v.ownedSprites.filter(s => s.speedPreviewSource.role === 'long-jet').length, 1); g.v.destroy();
});
check('inspection/result/rollback and R shutdown clear all objects, queued payloads and event subscriptions', () => {
  for (const reason of ['inspection', 'result', 'rollback', 'shutdown']) {
    const f = runningRush(); f.emit('rush-warning', warning(2, 3000));
    if (reason === 'inspection') { f.s.inspection = true; f.tick(1400); } else if (reason === 'result') { f.s.encounter.result = 'victory'; f.s.boss.setVisible(false); f.tick(1400); }
    else if (reason === 'rollback') f.tick(0); else f.s.events.emit('shutdown');
    assert.equal(f.v.ownedSprites.length, 0, reason); assert.equal(f.v.eventQueue.length, 0, reason); assert.equal(f.v.phantomReleases.size, 0, reason);
    if (reason === 'result') assert.equal(f.s.boss.visible, false); f.v.destroy();
    for (const name of [...SPEED_EVENT_NAMES, 'postupdate', 'shutdown']) assert.equal(f.s.events.listenerCount(name), 0);
  }
  const fresh = fixture(); fresh.tick(0); assert.equal(fresh.v.records.size, 0); assert.equal(fresh.v.seenEvents.size, 0); fresh.v.destroy();
});
check('no skill source, old preview or material contract writes are introduced', () => {
  assert.deepEqual(protectedPaths.map(digest), protectedBefore);
  const source = readFileSync(resolve(ROOT, 'src/Systems/vfx/SpeedEventPresentation.js'), 'utf8');
  assert(!/\.setVelocity|\.hurt\(|\.damage\(|\.lineBetween|\.lineStyle|\.setDisplaySize|\.setScale/.test(source));
});
check('same-clock rush release observes final body position without a false double-speed first interval', () => {
  const f = fixture(), dt = 1000 / 60, speed = 2600;
  f.emit('rush-warning', warning()); f.tick(0);
  f.s.boss.body.center.x = 1000 + speed * dt / 1000;
  f.emit('rush-dash', dash()); f.tick(800);
  const r = f.v.scare;
  assert.equal(r.history.length, 1); near(r.history[0].x, f.s.boss.body.center.x);
  near(r.history[0].at, 800); near(r.history[0].distance, 0);
  near(f.v.tails.get(r.id + ':startup-ring').x, 1000, 'Startup remains at the actual release packet');
  for (let step = 1; step <= 2; step++) {
    f.s.boss.body.center.x = 1000 + speed * (step + 1) * dt / 1000; f.tick(800 + step * dt);
  }
  const a = r.history[0], b = r.history[1]; near((b.x - a.x) / (b.at - a.at) * 1000, speed);
  const ghost = r.ghosts.get(32); assert(ghost);
  near(ghost.x, f.s.boss.body.center.x - speed * .032); near(ghost.distanceWorld, speed * .032);
  near(ghost.distancePx, speed * .032 * .48);
  const at = f.s.encounter.clock;
  f.emit('rush-stop', { ...stop(1, at), x: f.s.boss.body.center.x + 10 }); f.tick(at);
  const births = [...r.ghosts.values()].map(g => [g.bornAt, g.expiresAt]);
  f.tick(at); f.tick(at + 25);
  assert.deepEqual([...r.ghosts.values()].map(g => [g.bornAt, g.expiresAt]), births, 'Stopped corrections do not renew ghost birth');
  f.v.destroy();
});
check('same-clock phantom release overshoot observes true first position and preserves its spawn ring', () => {
  const f = fixture(), dt = 1000 / 60, at = 1610;
  const strike = { index: 0, sx: 1000, ex: 3000, feet: 2000, facing: 1, previous: 1021,
    mech: new Sprite(1021, 2000), warning: new Sprite(), ghosts: [], released: true, done: false };
  const action = { kind: 'slaughter', castId: 'phantom-first', at: 0, strikes: [strike] };
  f.s.encounter.pressure.arsenal.action = action;
  f.emit('phantom-release', { castId: action.castId, index: 0, unit: 'purple', worldMs: at,
    x: 5000, y: 1000, spawnX: 1000, spawnY: 2000, endX: 3000, facing: 1, speed: 2100 });
  f.tick(at);
  const r = f.v.records.get(action.castId + ':0'); assert(r);
  assert.equal(r.history.length, 1); near(r.history[0].x, 1021); near(r.history[0].at, at);
  near(f.v.tails.get(r.id + ':startup-ring').x, 1000);
  strike.mech.x += 2100 * dt / 1000; f.tick(at + dt);
  const [a, b] = r.history; near((b.x - a.x) / (b.at - a.at) * 1000, 2100);
  f.v.destroy();
});
check('explicit destroyed-source phantom cancellation cleans immediately during M without ending live released phantoms', () => {
  const f = runningPhantom(), at = f.s.encounter.clock;
  f.s.overviewOpen = true; f.s.clocks.worldPaused = true;
  const before = f.v.ownedSprites.length; assert(before > 0);
  f.s.encounter.pressure.arsenal.action = null; f.v.update();
  assert.equal(f.v.ownedSprites.length, before, 'Caster retirement alone does not cancel a still-live phantom');
  f.strike.mech.destroy(); f.strike.done = true; f.v.update();
  assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.records.size, 0); assert.equal(f.v.phantomReleases.size, 0);
  near(f.s.encounter.clock, at); f.v.destroy();
});

check('delivered contacts share one observation listener, exact release facing and true coordinates', () => {
  const f = runningPhantom(1, -1, { withInteractions: true }), at = f.stopAt;
  assert(f.v.interactionPreview.ready); assert.equal(f.s.events.listenerCount('postupdate'), 1);
  for (const name of SPEED_EVENT_NAMES) assert.equal(f.s.events.listenerCount(name), 1);
  const common = { castId: f.action.castId, index: 1, unit: 'green', worldMs: at, x: 1400, y: 1900 };
  const physics = structuredClone(f.s.boss.body), sourceX = f.strike.mech.x;
  for (const name of ['phantom-pass-terrain', 'phantom-hit', 'phantom-parried']) {
    const data = name === 'phantom-pass-terrain' ? { ...common, terrain: [1380, 1850, 100, 100] } : { ...common, amount: 90 };
    f.emit(name, data); f.emit(name, data);
  }
  f.tick(at); const state = f.v.presentationState().interactionPreview;
  assert.equal(state.ownedSprites, 4); assert.equal(state.recordCount, 3);
  for (const c of state.interactions) { assert.equal(c.facing, -1); assert.equal(c.unit, 'green');
    assert.deepEqual(c.position, { x: 1400, y: 1900 }); assert.equal(c.bornAt, at); }
  assert(f.v.interactionPreview.ownedSprites.every(s => s.flipX && s.scaleX === 25 / 12 && s.scaleY === 25 / 12));
  assert.deepEqual(f.s.boss.body, physics); assert.equal(f.strike.mech.x, sourceX); assert.equal(f.strike.done, false);
  assert(f.v.interactionEvents.filter(e => e.name !== 'phantom-release').every(e => e.materialReady));
  assert.equal(f.v.interactionEvents.find(e => e.name === 'phantom-release').materialReady, false);
  assert.equal(f.v.ownedSprites.length, f.v._owned.size + 4);
  f.v.destroy(); assert.equal(f.s.events.listenerCount('shutdown'), 0);
});
check('M freezes contacts; hard source cancellation clears both queues and rejects late contact art', () => {
  const f = runningPhantom(0, 1, { withInteractions: true });
  const common = { castId: f.action.castId, index: 0, unit: 'purple', worldMs: f.stopAt, x: 1450, y: 1900, amount: 90 };
  f.emit('phantom-hit', common); f.tick(f.stopAt);
  const before = f.v.interactionPreview.presentationState(); assert.equal(before.ownedSprites, 1);
  f.s.overviewOpen = f.s.clocks.worldPaused = true; f.tick(f.stopAt);
  assert.deepEqual(f.v.interactionPreview.presentationState().interactions, before.interactions);
  f.emit('phantom-parried', { ...common, worldMs: f.stopAt + 500 });
  f.strike.mech.destroy(); f.tick(f.stopAt);
  assert.equal(f.v.interactionPreview.ownedSprites.length, 0); assert.equal(f.v.interactionPreview.queue.length, 0);
  f.s.overviewOpen = f.s.clocks.worldPaused = false; f.tick(f.stopAt + 600);
  assert.equal(f.v.interactionPreview.ownedSprites.length, 0); f.v.destroy();
});
check('caster retirement and normal endpoints keep finite contacts; R clears every candidate and subscription', () => {
  const f = runningPhantom(0, 1, { withInteractions: true }), at = f.stopAt;
  f.emit('phantom-hit', { castId: f.action.castId, index: 0, unit: 'purple', worldMs: at, x: 1400, y: 1900, amount: 90 });
  f.tick(at); f.action.retired = true; f.action.viewStopped = true; f.tick(at + 25);
  assert.equal(f.v.interactionPreview.ownedSprites.length, 1); assert.equal(f.strike.done, false);
  f.strike.endedAt = at + 50; f.strike.done = true; f.strike.mech.destroy(); f.tick(at + 50);
  assert.equal(f.v.interactionPreview.ownedSprites.length, 1);
  f.tick(at + 340); assert.equal(f.v.interactionPreview.ownedSprites.length, 1);
  f.tick(at + 341); assert.equal(f.v.interactionPreview.ownedSprites.length, 0);
  f.s.events.emit('shutdown'); assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.interactionPreview.queue.length, 0);
  for (const name of [...SPEED_EVENT_NAMES, 'postupdate', 'shutdown']) assert.equal(f.s.events.listenerCount(name), 0);
  const clean = fixture({ withInteractions: true }); clean.tick(0); assert.equal(clean.v.interactionPreview.ownedSprites.length, 0); clean.v.destroy();
});
check('hard cancellation clears endpoint recovery and retired tails immediately during M', () => {
  for (const retired of [false, true]) {
    const f = runningPhantom(0, 1, { withInteractions: true }), at = f.stopAt;
    f.emit('phantom-hit', { castId: f.action.castId, index: 0, unit: 'purple', worldMs: at, x: 1400, y: 1900, amount: 90 });
    f.strike.endedAt = at; f.strike.done = retired; f.tick(at);
    const record = f.v.records.get(f.action.castId + ':0'); assert(record);
    assert.equal(record.ended, retired); assert(f.v.ownedSprites.length > 0);
    // Another native slash has yet to finish; this endpoint is not whole-cast completion.
    f.action.strikes.push({ index: 1, done: false, skipped: false });
    f.s.overviewOpen = f.s.clocks.worldPaused = true;
    f.emit('phantom-parried', { castId: f.action.castId, index: 0, unit: 'purple', worldMs: at + 500, x: 1400, y: 1900 });
    f.s.encounter.pressure.arsenal.action = null; f.strike.mech.destroy(); f.v.update();
    assert.equal(f.v.ownedSprites.length, 0, retired ? 'Hard cancel releases an already-retired tail' : 'Hard cancel releases endpoint recovery');
    assert.equal(f.v.records.size, 0); assert.equal(f.v.tails.size, 0); assert.equal(f.v.phantomReleases.size, 0);
    assert.equal(f.v.eventQueue.length, 0); assert.equal(f.v.interactionPreview.queue.length, 0);
    near(f.s.encounter.clock, at, 'Cancellation cleans without advancing the paused world');
    f.s.overviewOpen = f.s.clocks.worldPaused = false; f.tick(at + 600);
    assert.equal(f.v.ownedSprites.length, 0, 'Cancelled contact never reappears on resume'); f.v.destroy();
  }
});
check('completed whole-cast endpoint tails remain frozen during M and expire after resume', () => {
  const f = runningPhantom(), at = f.stopAt;
  f.strike.endedAt = at; f.strike.done = true; f.tick(at);
  const record = f.v.records.get(f.action.castId + ':0'); assert(record?.ended);
  f.strike.mech.destroy(); f.s.encounter.pressure.arsenal.action = null;
  f.s.overviewOpen = f.s.clocks.worldPaused = true;
  const before = rendered(f.v); assert(before.length > 0); f.v.update();
  assert.deepEqual(rendered(f.v), before, 'Normal completion keeps its finite tails frozen');
  f.s.overviewOpen = f.s.clocks.worldPaused = false; f.tick(at + 300);
  assert.equal(f.v.ownedSprites.length, 0); assert.equal(f.v.records.size, 0); f.v.destroy();
});
console.log(`Speed event VFX checks: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exitCode = 1;


