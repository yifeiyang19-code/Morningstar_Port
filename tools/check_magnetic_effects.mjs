import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import MagneticEffects, { selectApprovedMagneticAssets } from '../src/Systems/vfx/MagneticEffects.js';
import MagneticPresentation from '../src/Systems/vfx/MagneticPresentation.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';

const ID = 'skill.rail-tether', FIELD = 'magnetic-field', ROOT = 'assets/vfx/skills/rail-tether';
const manifest = JSON.parse(readFileSync(new URL('../' + ROOT + '/manifest.json', import.meta.url)));
const delivery = JSON.parse(readFileSync(new URL('../' + ROOT + '/integration.json', import.meta.url)));
const clone = value => structuredClone(value);
let passed = 0;

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function context(id = 'cast-a') {
  return { id, at: 1000, stage: 'gather', ended: false, endReason: null,
    crates: new Map(), magnetized: null, objects: [] };
}

function fixture() {
  const json = new Map(), textures = new Set(), events = new EventEmitter();
  const records = { loads: [], sprites: [], ignored: [], forbidden: [] };
  let centre = { x: 3600, y: 4200 }, state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [] });
  const forbidden = name => (...args) => {
    records.forbidden.push({ name, args });
    throw new Error('Unapproved effect operation: ' + name);
  };
  const s = {
    events, overviewOpen: false, inspection: false, exporting: false,
    boss: { depth: 30, body: { center: { x: 100, y: 200 } }, getCenter: () => centre },
    encounter: { clock: 1000, result: null, pressure: { magnetic: { presentationState: () => state } } },
    cache: {
      json: { exists: key => json.has(key), get: key => json.get(key), add: (key, value) => json.set(key, value) },
      audio: { exists: () => false }
    },
    textures: { exists: key => textures.has(key) },
    load: {
      spritesheet(key, path, config) { records.loads.push({ kind: 'spritesheet', key, path, config }); textures.add(key); },
      json: forbidden('load.json'), audio: forbidden('load.audio'), once: forbidden('load.once')
    },
    add: {
      sprite(x, y, key, frame) {
        const sprite = { x, y, key, frame, active: true, visible: true, alpha: 1,
          scaleX: 1, scaleY: 1, originX: 0.5, originY: 0.5, depth: 0,
          destroyCalls: 0, tintCalls: 0, blendCalls: 0,
          setScale(a, b = a) { this.scaleX = a; this.scaleY = b; return this; },
          setOrigin(a, b = a) { this.originX = a; this.originY = b; return this; },
          setDepth(value) { this.depth = value; return this; },
          setFrame(value) { this.frame = value; return this; },
          setVisible(value) { this.visible = value; return this; },
          setPosition(a, b) { this.x = a; this.y = b; return this; },
          setFlipX(value) { this.flipX = value; return this; },
          setTint(...args) { this.tintCalls++; forbidden('sprite.setTint')(...args); },
          setAlpha(...args) { forbidden('sprite.setAlpha')(...args); },
          setBlendMode(...args) { this.blendCalls++; forbidden('sprite.setBlendMode')(...args); },
          play: forbidden('sprite.play'),
          destroy() { this.destroyCalls++; this.active = false; this.visible = false; }
        };
        records.sprites.push(sprite);
        return sprite;
      },
      image: forbidden('add.image'), graphics: forbidden('add.graphics'), particles: forbidden('add.particles')
    },
    sound: { add: forbidden('sound.add'), play: forbidden('sound.play') },
    time: { addEvent: forbidden('time.addEvent'), delayedCall: forbidden('time.delayedCall') },
    tweens: { add: forbidden('tweens.add') },
    uiCamera: { ignore: sprite => records.ignored.push(sprite) }
  };
  MagneticEffects.preload(s);
  const effects = new MagneticEffects(s), a = context();
  return {
    s, effects, a, records, json, textures,
    setCentre(value) { centre = value; },
    get centre() { return centre; },
    snapshot(patch = {}) { state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [], ...patch }); },
    gather(c = a, p = {}) { effects.play('gather', { castId: c.id, boss: { x: 100, y: 200, facing: 1 }, ...p }, c); return records.sprites.at(-1); },
    at(now, c = a) { s.encounter.clock = now; effects.update(c, now); },
    cleanup() { effects.destroy(); }
  };
}

function check(name, run) {
  const f = fixture();
  try {
    run(f);
    assert.deepEqual(f.records.forbidden, [], 'No unapproved particles, audio, tint, blend or independent timers');
    console.log('PASS: ' + name); passed++;
  } finally { f.cleanup(); }
}

check('approved manifest and PNG retain the delivered 576px registration and eight 100ms frames', f => {
  validatePackage(manifest);
  const selected = selectApprovedMagneticAssets(manifest, delivery), sheet = selected.sheets[0], animation = selected.animations[0];
  assert.equal(selected.packageId, ID);
  assert.deepEqual([sheet.id, sheet.frameWidth, sheet.frameHeight, sheet.columns, sheet.rows, sheet.frameCount],
    [FIELD, 576, 576, 3, 3, 8]);
  assert.deepEqual(sheet.pivot, { x: 288, y: 288 });
  assert.deepEqual(sheet.scale, { numerator: 25, denominator: 12 });
  assert.equal(sheet.blendMode, 'normal');
  assert.equal(sheet.stretch, 'none');
  assert.deepEqual(animation.frames, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(animation.durationsMs, Array(8).fill(100));
  assert.equal(animation.loop, false); assert.equal(animation.holdLast, false);
  const png = readFileSync(new URL('../' + ROOT + '/magnetic-field.png', import.meta.url));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.readUInt32BE(16), 1728); assert.equal(png.readUInt32BE(20), 1728);
  assert.ok(f.effects.assets instanceof VfxAssetPackage, 'Tests use the real delivery-contract loader');
});

check('preload requests nineteen approved skill PNGs plus thirteen approved motion sheets and no source or audio', f => {
  assert.deepEqual(f.records.loads.filter(r=>r.key.startsWith(packageKey(ID)+':')), manifest.sheets.map(s => ({
    kind: 'spritesheet', key: sheetKey(ID, s.id), path: ROOT + '/' + s.file,
    config: { frameWidth: s.frameWidth, frameHeight: s.frameHeight, startFrame: 0, endFrame: s.frameCount - 1 }
  })));
  assert.equal(f.json.get(packageKey(ID)).sheets.length, 19);
  assert.deepEqual(f.json.get(packageKey(ID)).audio, []);
  MagneticEffects.preload(f.s);
  assert.equal(f.records.loads.length, 32, 'Already loaded skill and mech textures are reused');
});

check('authorization gate rejects unapproved manifest and delivery independently', () => {
  const rejectManifest = [
    { packageId: 'skill.other' },
    { status: 'implemented-awaiting-review' },
    { authorizedForCoreIntegration: false },
    { authorizedForCoreIntegration: 'true' },
    { authorization: 'awaiting approval' }
  ];
  for (const patch of rejectManifest)
    assert.throws(() => selectApprovedMagneticAssets({ ...clone(manifest), ...patch }, clone(delivery)), /not authorized/);
  for (const patch of [{ status: 'implemented-awaiting-review' }, { authorization: '' }, { scope: [] }, { scope: ['magnetic-lock'] }, { scope: 'magnetic-field' }])
    assert.throws(() => selectApprovedMagneticAssets(clone(manifest), { ...clone(delivery), ...patch }), /not authorized/);
  assert.throws(() => selectApprovedMagneticAssets(clone(manifest), null), /not authorized/);
  assert.throws(() => selectApprovedMagneticAssets(null, clone(delivery)), /not authorized/);
});

check('approval for the field never loads another same-package sheet or audio and does not mutate delivery data', f => {
  const m = clone(manifest), d = { ...clone(delivery), scope: [FIELD] };
  m.sheets.push({ ...clone(m.sheets[0]), id: 'rail-launch', file: 'draft/rail-launch.png' });
  m.animations.push({ ...clone(m.animations[0]), id: 'rail-launch', sheet: 'rail-launch' });
  m.frameData['rail-launch'] = clone(m.frameData[FIELD]);
  m.audio = [{ id: 'unapproved-sound', file: 'draft/unapproved.wav', gain: 1, loop: false }];
  const before = JSON.stringify({ m, d });
  freeze(m); freeze(d);
  const selected = selectApprovedMagneticAssets(m, d);
  assert.equal(JSON.stringify({ m, d }), before);
  assert.deepEqual(selected.sheets.map(s => s.id), [FIELD]);
  assert.deepEqual(selected.animations.map(a => a.id), [FIELD]);
  assert.deepEqual(Object.keys(selected.frameData), [FIELD]);
  assert.deepEqual(selected.audio, []);
  const count = f.records.loads.length;
  f.textures.clear(); f.s.cache.json.add(packageKey(ID), selected);
  VfxAssetPackage.preload(f.s, ID, ROOT);
  assert.equal(f.records.loads.length, count + 1);
  assert.equal(f.records.loads.at(-1).path, ROOT + '/magnetic-field.png');
});

check('gather uses sprite visual centre instead of the event physics centre and preserves exact scale, pivot and depth', f => {
  const sprite = f.gather(f.a, { boss: { x: -9999, y: -8888 } });
  assert.equal(f.records.sprites.length, 1);
  assert.deepEqual([sprite.x, sprite.y], [3600, 4200]);
  assert.notDeepEqual([sprite.x, sprite.y], [f.s.boss.body.center.x, f.s.boss.body.center.y]);
  assert.equal(sprite.key, sheetKey(ID, FIELD));
  assert.deepEqual([sprite.scaleX, sprite.scaleY, sprite.originX, sprite.originY, sprite.depth], [25 / 12, 25 / 12, 0.5, 0.5, 29]);
  assert.equal(sprite.scaleX * 576 * 0.48, 576, 'One source pixel equals one formal camera pixel');
  assert.equal(sprite.alpha, 1); assert.equal(sprite.tintCalls, 0); assert.equal(sprite.blendCalls, 0);
  assert.deepEqual(f.a.objects, [sprite]); assert.deepEqual(f.records.ignored, [sprite]);
  assert.equal(f.effects.hasActive(f.a), true);
});

check('all eight delivered animation frames advance at exact encounter-clock boundaries', f => {
  const sprite = f.gather();
  for (let frame = 0; frame < 8; frame++) {
    f.at(1000 + frame * 100);
    assert.equal(sprite.frame, frame); assert.equal(sprite.active, true); assert.equal(sprite.visible, true);
    f.at(1099 + frame * 100);
    assert.equal(sprite.frame, frame); assert.equal(sprite.active, true);
  }
  f.at(1800);
  assert.equal(sprite.active, false); assert.equal(sprite.destroyCalls, 1);
  assert.equal(f.effects.hasActive(f.a), false); assert.equal(f.a.objects.length, 0);
  f.at(9000); assert.equal(sprite.destroyCalls, 1, 'Expired objects are never destroyed twice');
});

check('unchanged encounter clock freezes animation and resumed updates follow the actual Boss visual centre', f => {
  const sprite = f.gather();
  f.at(1350); assert.equal(sprite.frame, 3);
  for (let i = 0; i < 30; i++) f.at(1350);
  assert.equal(sprite.frame, 3); assert.equal(sprite.destroyCalls, 0);
  f.setCentre({ x: 3777, y: 4333 }); f.at(1400);
  assert.deepEqual([sprite.x, sprite.y, sprite.frame], [3777, 4333, 4]);
});

check('repeated gather cannot create a second field or restart an expired field for the same cast', f => {
  const sprite = f.gather();
  f.at(1475); f.gather(); f.at(1500);
  assert.equal(f.records.sprites.length, 1); assert.equal(sprite.frame, 5);
  assert.deepEqual(f.a.objects, [sprite]);
  f.at(1800); f.gather(); f.at(1850);
  assert.equal(f.records.sprites.length, 1); assert.equal(f.effects.hasActive(f.a), false);
});

check('concurrent casts have separate start clocks and ending one preserves the other', f => {
  const first = f.gather(), b = context('cast-b');
  f.at(1250); const second = f.gather(b);
  f.at(1450); f.at(1450, b);
  assert.equal(first.frame, 4); assert.equal(second.frame, 2);
  f.effects.play('end', { castId: f.a.id, reason: 'cancel' }, f.a);
  assert.equal(first.active, false); assert.equal(second.active, true);
  assert.deepEqual(f.a.objects, []); assert.deepEqual(b.objects, [second]);
  f.at(2050, b); assert.equal(second.active, false);
});

for (const reason of ['complete', 'cancel', 'stunned']) {
  check('end(' + reason + ') immediately removes the field and prevents late duplicate gather', f => {
    const sprite = f.gather();
    f.effects.play('end', { castId: f.a.id, reason }, f.a);
    assert.equal(sprite.active, false); assert.equal(sprite.destroyCalls, 1);
    assert.equal(f.effects.hasActive(f.a), false); assert.deepEqual(f.a.objects, []);
    f.effects.play('end', { castId: f.a.id, reason }, f.a); f.gather();
    assert.equal(sprite.destroyCalls, 1); assert.equal(f.records.sprites.length, 1);
  });
}

check('other magnetic events cannot synthesize unapproved art or change crate styling', f => {
  const crate = { x: 120, y: 130, alpha: 0.7, tint: 0x909090, scale: 2 }, before = clone(crate);
  f.a.crates.set('box-1', crate);
  for (const type of ['lock', 'fire', 'hit', 'magnetize', 'home', 'demagnetize', 'reflect', 'reflect-hit', 'unknown'])
    f.effects.play(type, { castId: f.a.id, crateId: 'box-1', x: 50, y: 60 }, f.a);
  assert.equal(f.records.sprites.length, 0); assert.deepEqual(crate, before);
  assert.equal(f.effects.hasActive(f.a), false);
});

check('missing or invalid visual centre does not substitute gameplay coordinates', f => {
  f.setCentre({ x: NaN, y: 400 }); f.gather();
  f.setCentre({ x: 300, y: Infinity }); f.gather();
  f.s.boss.getCenter = undefined; f.gather();
  assert.equal(f.records.sprites.length, 0); assert.deepEqual(f.a.objects, []);
});

check('clear and destroy release every owned sprite once and are idempotent', f => {
  const first = f.gather(), b = context('cast-b'), second = f.gather(b);
  f.effects.clear(f.a); f.effects.clear(f.a);
  assert.equal(first.destroyCalls, 1); assert.equal(second.active, true);
  assert.deepEqual(f.a.objects, []);
  f.effects.destroy(); f.effects.destroy();
  assert.equal(second.destroyCalls, 1); assert.deepEqual(b.objects, []);
  assert.equal(f.effects.hasActive(b), false);
  f.gather(context('cast-c')); assert.equal(f.records.sprites.length, 2);
});

check('real presentation adapter freezes rendering while M overview is open and R shutdown clears sprites and listeners', f => {
  const view = new MagneticPresentation(f.s, f.effects);
  f.snapshot({ castId: 'live', stage: 'gather' });
  f.s.events.emit('magnetic-gather', { castId: 'live', boss: { x: 100, y: 200 }, crates: [] });
  const sprite = f.records.sprites[0];
  f.s.encounter.clock = 1300; f.s.events.emit('postupdate'); assert.equal(sprite.frame, 3);
  f.s.overviewOpen = true; f.setCentre({ x: 999, y: 888 });
  for (let i = 0; i < 10; i++) f.s.events.emit('postupdate');
  assert.equal(sprite.frame, 3); assert.deepEqual([sprite.x, sprite.y], [3600, 4200]);
  f.s.overviewOpen = false; f.s.encounter.clock = 1400; f.s.events.emit('postupdate');
  assert.equal(sprite.frame, 4); assert.deepEqual([sprite.x, sprite.y], [999, 888]);
  f.s.events.emit('shutdown');
  assert.equal(sprite.active, false); assert.equal(sprite.destroyCalls, 1);
  assert.equal(view.casts.size, 0); assert.deepEqual(f.s.events.eventNames(), []);
  f.s.events.emit('magnetic-gather', { castId: 'after-retry', boss: {}, crates: [] });
  assert.equal(f.records.sprites.length, 1);
  view.destroy(); assert.equal(sprite.destroyCalls, 1);
});

for (const mode of ['inspection', 'result', 'rollback']) {
  check('real adapter clears an active field on ' + mode, f => {
    const view = new MagneticPresentation(f.s, f.effects);
    f.snapshot({ castId: 'live', stage: 'gather' });
    f.s.events.emit('magnetic-gather', { castId: 'live', boss: {}, crates: [] });
    const sprite = f.records.sprites[0];
    if (mode === 'inspection') f.s.inspection = true;
    else if (mode === 'result') f.s.encounter.result = 'player-dead';
    else f.s.encounter.clock = 0;
    f.s.events.emit('postupdate');
    assert.equal(sprite.active, false); assert.equal(sprite.destroyCalls, 1); assert.equal(view.casts.size, 0);
    view.destroy();
  });
}

console.log('Magnetic approved field checks: ' + passed + ' passed. Browser controls and visual approval remain separate.');
