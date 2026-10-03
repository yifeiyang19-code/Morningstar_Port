import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import MagneticEffects, { selectApprovedMagneticAssets, nativeMagneticCrateVariant, MAGNETIC_CARGO_DEPTH } from '../src/Systems/vfx/MagneticEffects.js';
import MagneticPresentation from '../src/Systems/vfx/MagneticPresentation.js';
import VfxAssetPackage, { packageKey, sheetKey, validatePackage } from '../src/Systems/vfx/VfxAssetPackage.js';
import { COMBAT_ZOOM } from '../src/Systems/CombatView.js';

const ID = 'skill.rail-tether', SCALE = 25 / 12, FIELD = 'magnetic-field';
const WRAP = 'magnetic-cargo-wrap', BODY = 'terrain-magnetic-body', DUST = 'departure-dust', SPARK = 'departure-sparks';
const IDS = [FIELD, WRAP, BODY, DUST, SPARK,
  'terrain-magnetic-body-red-256', 'terrain-magnetic-body-yellow-256',
  'magnetic-cargo-wrap-224', 'terrain-magnetic-body-blue-224', 'terrain-magnetic-body-red-224', 'terrain-magnetic-body-yellow-224',
  'magnetic-cargo-wrap-176', 'terrain-magnetic-body-blue-176', 'terrain-magnetic-body-red-176', 'terrain-magnetic-body-yellow-176',
  'lock-line-body','lock-line-field','lock-line-pulse','lock-line-flash'];
const ROOT = 'assets/vfx/skills/rail-tether/';
const SOURCE = { blue: [585, 275], red: [584, 275], yellow: [584, 271] };
const TIERS = {
  256: { native: [262, 123], wrap: WRAP, wrapFrame: [336, 216], wrapPivot: [168, 108], bodyPivot: [131, 61.5], visible: { blue: [262, 123], red: [261, 123], yellow: [261, 121] } },
  224: { native: [229, 108], wrap: 'magnetic-cargo-wrap-224', wrapFrame: [300, 192], wrapPivot: [150, 95.5], bodyPivot: [114.5, 54], visible: { blue: [229, 108], red: [228, 108], yellow: [228, 106] } },
  176: { native: [180, 84], wrap: 'magnetic-cargo-wrap-176', wrapFrame: [240, 156], wrapPivot: [119.5, 77.5], bodyPivot: [90, 42], visible: { blue: [180, 84], red: [179, 84], yellow: [179, 83] } }
};
const bodyId = (colour, height) => colour === 'blue' && height === 256 ? BODY : 'terrain-magnetic-body-' + colour + '-' + height;
const manifest = JSON.parse(readFileSync(new URL('../' + ROOT + 'manifest.json', import.meta.url)));
const delivery = JSON.parse(readFileSync(new URL('../' + ROOT + 'integration.json', import.meta.url)));
let passed = 0;
const failed = [];
const copy = value => structuredClone(value);
const near = (actual, expected, message) => assert(Math.abs(actual - expected) < 1e-8, message || actual + ' != ' + expected);

function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function context(id = 'cast-a') {
  return { id, at: 1000, stage: 'gather', ended: false, endReason: null, crates: new Map(), magnetized: null, objects: [] };
}
function fixture() {
  const events = new EventEmitter(), cache = new Map(), textures = new Set();
  const log = { sprites: [], loads: [], ignored: [], forbidden: [] };
  let state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [] });
  const forbid = name => (...args) => { log.forbidden.push({ name, args }); throw Error('Unapproved operation: ' + name); };
  const s = {
    events, overviewOpen: false, exporting: false, inspection: false, crateSprites: [],
    boss: { depth: 30, getCenter: () => ({ x: 3500, y: 5000 }) },
    arena: { solidRects: [] },
    encounter: { clock: 1000, result: null, pressure: { magnetic: { presentationState: () => state } } },
    player: { body: { center: { x: 6000, y: 5000 } } },
    cache: { json: { add: (key, value) => cache.set(key, value), exists: key => cache.has(key), get: key => cache.get(key) }, audio: { exists: () => false } },
    textures: { exists: key => textures.has(key) },
    load: { spritesheet(key, path, config) { log.loads.push({ key, path, config }); textures.add(key); },
      json: forbid('load.json'), audio: forbid('load.audio'), once: forbid('load.once') },
    add: {
      sprite(x, y, key, frame) {
        const o = { x, y, key, frame, active: true, visible: true, alpha: 1, depth: 0, destroyCalls: 0,
          scaleX: 1, scaleY: 1, originX: 0.5, originY: 0.5,
          setScale(a, b = a) { this.scaleX = a; this.scaleY = b; return this; },
          setOrigin(a, b = a) { this.originX = a; this.originY = b; return this; },
          setDepth(a) { this.depth = a; return this; },
          setPosition(a, b) { this.x = a; this.y = b; return this; },
          setFrame(a) { this.frame = a; return this; },
          setVisible(a) { this.visible = a; return this; },
          setFlipX(a) { this.flipX = a; return this; },
          setFlipY(a) { this.flipY = a; return this; },
          setCrop(...a) { this.crop=a;return this; },
          setTint(a) {if(/^cargo-(?:east-built-crate-|final-built-|east-gap-crate-)/.test(this.key)){this.tint=a;return this;}return forbid('sprite.setTint')(a);},
          setTexture(a,b) {if(/^cargo-(?:east-built-crate-|final-built-|east-gap-crate-)/.test(this.key)){this.key=a;this.texture={key:a};this.frame=b;return this;}return forbid('sprite.setTexture')(a,b);},
          setAlpha(a) {if(/magnetic-cargo-wrap|terrain-magnetic-body/.test(this.key)||/^cargo-(?:east-built-crate-|final-built-|east-gap-crate-)/.test(this.key)){this.alpha=a;return this;}return forbid('sprite.setAlpha')(a);},
          setBlendMode: forbid('sprite.setBlendMode'),
          play: forbid('sprite.play'),
          destroy() { this.active = false; this.visible = false; this.destroyCalls++; }
        };
        log.sprites.push(o); return o;
      },
      image: forbid('add.image'), graphics: forbid('add.graphics'), particles: forbid('add.particles')
    },
    sound: { add: forbid('sound.add'), play: forbid('sound.play') },
    tweens: { add: forbid('tweens.add') }, time: { addEvent: forbid('time.addEvent'), delayedCall: forbid('time.delayedCall') },
    uiCamera: { ignore: o => log.ignored.push(o) }
  };
  MagneticEffects.preload(s);
  const effects = new MagneticEffects(s), c = context();
  const f = {
    s, effects, c, log, cache,
    box(id = 'box-1', patch = {}) {
      const h = patch.h ?? 256, b = { id, x: 4200, y: 5100, h, w: 585 / 275 * h, hp: 3, ...patch };
      b.values = [b.x, b.y, b.w, b.h];
      const texture = patch.texture ?? 'port-part-boxBlue';
      const colour = Object.keys(SOURCE).find(c => texture === 'port-part-box' + c[0].toUpperCase() + c.slice(1));
      const source = SOURCE[colour] ?? SOURCE.blue;
      b.sprite = { active: true, depth: 452, alpha: 0.7, tint: 0x89939c,
        displayWidth: patch.displayWidth ?? source[0] * h / 275,
        displayHeight: patch.displayHeight ?? source[1] * h / 275,
        texture: { key: texture }, setScale: forbid('crate.setScale'),
        setTexture: forbid('crate.setTexture'), setTint: forbid('crate.setTint'),
        setPosition: forbid('crate.setPosition'), destroy: forbid('crate.destroy') };
      s.crateSprites.push(b); return b;
    },
    row(b, mode = 'gather', castId = c.id, patch = {}) {
      return { castId, crateId: b.id, mode, x: b.x + b.w / 2, y: b.y + b.h / 2,
        vx: 0, vy: 0, targetX: null, targetY: null, lockAt: null, lockMs: null, ...patch };
    },
    gather(boxes, target = c, patch = {}) {
      for (const b of boxes) target.crates.set(b.id, this.row(b, 'gather', target.id));
      effects.play('gather', { castId: target.id, boss: { x: 0, y: 0 },
        crates: [...target.crates.values()].map(r => ({ id: r.crateId, x: r.x, y: r.y })), ...patch }, target);
      return target;
    },
    mode(b, mode, target = c) {
      const row = target.crates.get(b.id), previous = row.mode;
      row.mode = mode; effects.onCrateMode(row, previous, target); return row;
    },
    move(b, x, y, target = c) {
      b.x = x; b.y = y; b.values[0] = x; b.values[1] = y;
      if(Number.isFinite(b.sprite.x)){b.sprite.x=x;b.sprite.y=y;}
      const row = target.crates.get(b.id); if (row) { row.x = x + b.w / 2; row.y = y + b.h / 2; }
    },
    at(now, target = c) { s.encounter.clock = now; effects.update(target, now); },
    record(b, target = c) { return effects.cargo.get(target.id)?.get(b.id); },
    sprites(id, active = false) { return log.sprites.filter(o => o.key === sheetKey(ID, id) && (!active || o.active)); },
    activeCargo() { return log.sprites.filter(o => o.active && o.key !== sheetKey(ID, FIELD)); },
    snapshot(patch = {}) { state = freeze({ castId: null, stage: 'idle', magnetized: null, crates: [], ...patch }); return state; },
    cleanup() { effects.destroy(); }
  };
  return f;
}
function nativeBox(f,id='square',width=123,colour='red') {
 const scale=25/12,b=f.box(id,{w:width*scale,h:256,texture:`cargo-east-built-crate-${colour}-${width}-123`,displayWidth:width*scale,displayHeight:123*scale});
 Object.assign(b.sprite,{x:b.x,y:b.y,scaleX:scale,scaleY:scale,originX:0,originY:(123*scale-b.h)/(123*scale),flipX:false,flipY:false,frame:{name:'__BASE',cutWidth:width,cutHeight:123}});
 return b;
}
function nativeGeometryBox(f,key,w,h,id=key) {
 const width=Math.round(w*.48),height=Math.round(h*.48);
 const b=f.box(id,{w,h,texture:key,displayWidth:width*SCALE,displayHeight:height*SCALE});
 Object.assign(b.sprite,{x:b.x,y:b.y,depth:-12,scaleX:SCALE,scaleY:SCALE,
  originX:(width*SCALE-w)/(2*width*SCALE),originY:(height*SCALE-h)/(height*SCALE),
  flipX:false,flipY:false,frame:{name:'__BASE',cutWidth:width,cutHeight:height}});
 return b;
}
function assertNativeParts(f,b) {
 const before=JSON.stringify(b.sprite),variant=nativeMagneticCrateVariant(b);assert(variant,'Native Cargo must be adapted: '+b.sprite.texture.key);
 const start=f.s.encounter.clock;f.gather([b]);f.at(start+80);const e=f.record(b),[fw,fh]=variant.wrapFrame,[pw,ph]=variant.paddedFootprint;
 const rects=e.wrapParts.map((o,i)=>{
  assert.deepEqual(o.crop,variant.parts[i].crop);near(o.scaleX,SCALE);near(o.scaleY,SCALE);
  assert(o.crop[0]>=0&&o.crop[1]>=0&&o.crop[2]>0&&o.crop[3]>0&&o.crop[0]+o.crop[2]<=fw&&o.crop[1]+o.crop[3]<=fh);
  assert(o.active&&o.visible);assert.equal(o.depth,MAGNETIC_CARGO_DEPTH.wrap);assert.equal(o.frame,1);
  near(o.x,b.x+b.w/2);near(o.y,b.y+b.h/2);
  return [(o.crop[0]-o.originX*fw),(o.crop[1]-o.originY*fh),o.crop[2],o.crop[3]];
 });
 const left=Math.min(...rects.map(r=>r[0])),right=Math.max(...rects.map(r=>r[0]+r[2]));
 const top=Math.min(...rects.map(r=>r[1])),bottom=Math.max(...rects.map(r=>r[1]+r[3]));
 near(right-left,pw);near(bottom-top,ph);near(rects.reduce((a,r)=>a+r[2]*r[3],0),pw*ph);
 for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
  const a=rects[i],b=rects[j];assert(Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0])<1e-8||Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1])<1e-8,'Repeated native pieces must not overlap');
 }
 assert.equal(JSON.stringify(b.sprite),before);assert.equal(e.body.key,b.sprite.texture.key);assert.equal(e.body.frame,'__BASE');
 near(e.body.originX,b.sprite.originX);near(e.body.originY,b.sprite.originY);near(e.body.scaleX,SCALE);near(e.body.scaleY,SCALE);
 assert.equal(e.body.depth,MAGNETIC_CARGO_DEPTH.body);assert.equal(e.body.tint,0xc781ff);return {e,variant};
}
function check(name, run) {
  let f;
  try {
    f = fixture(); run(f); assert.deepEqual(f.log.forbidden, []);
    console.log('PASS: ' + name); passed++;
  } catch (error) { failed.push({ name, error }); console.error('FAIL: ' + name + '\n' + (error.stack || error)); }
  finally { f?.cleanup(); }
}
function assertPurpleGone(entry) {
  assert(!entry?.wrap?.active, 'Purple envelope must be removed');
  assert(!entry?.body?.active, 'Purple terrain body must be removed');
}

check('nineteen authorized sheets use the real delivery loader and preserve the approved scope', f => {
  validatePackage(manifest); assert(f.effects.assets instanceof VfxAssetPackage);
  assert.deepEqual(delivery.scope, IDS);
  const skillLoads=f.log.loads.filter(o=>o.key.startsWith(packageKey(ID)+':'));
  assert.deepEqual(skillLoads.map(o => o.key), IDS.map(id => sheetKey(ID, id)));
  assert.equal(skillLoads.length, 19);
  assert.equal(f.log.loads.length, 32);
  for (const { key, path, config } of skillLoads) {
    assert(!path.includes('/draft/') && !path.includes('/source/'));
    const sheet = manifest.sheets.find(s => sheetKey(ID, s.id) === key);
    assert.deepEqual(config, { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight, startFrame: 0, endFrame: sheet.frameCount - 1 });
  }
  const fieldOnly = selectApprovedMagneticAssets(manifest, { ...delivery, scope: [FIELD] });
  assert.deepEqual(fieldOnly.sheets.map(s => s.id), [FIELD]);
});

check('handoff approves exactly nine native colour and size cases while reflected cyan stays unavailable', () => {
  assert.deepEqual(delivery.visualSupport.cargoColours, ['blue', 'red', 'yellow']);
  assert.equal(delivery.visualSupport.status, 'user-approved');
  assert.equal(delivery.visualSupport.authorization, '已授权交给核心接入');
  assert.deepEqual(delivery.visualSupport.scale, { numerator: 25, denominator: 12 });
  assert.equal(delivery.visualSupport.variants.length, 9);
  for (const colour of Object.keys(SOURCE)) for (const height of [256, 224, 176]) {
    const matches = delivery.visualSupport.variants.filter(v => v.colour === colour && v.worldHeight === height);
    assert.equal(matches.length, 1);
    const v = matches[0], tier = TIERS[height];
    assert.deepEqual(v.nativeFootprint, tier.native);
    assert.deepEqual(v.bodyVisibleBounds, [0, 0, ...tier.visible[colour]]);
    assert.equal(v.wrap, tier.wrap); assert.equal(v.terrainBody, bodyId(colour, height));
  }
  assert.equal(delivery.reflectionDelivery.cyanSheetDelivered, false);
  assert.equal(delivery.reflectionDelivery.runtimeColourMappingApproved, false);
  assert(delivery.crateLifetime.retainRecordAfterBossEnd.includes('shot'));
  assert(delivery.crateLifetime.retainRecordAfterBossEnd.includes('reflect'));
  assert(!manifest.sheets.some(s => /cyan|reflect/.test(s.id)));
});

check('authorization gate rejects unapproved package, delivery or missing approved material', () => {
  for (const patch of [{ status: 'draft' }, { authorization: 'pending' }, { authorizedForCoreIntegration: false }, { packageId: 'skill.other' }]) {
    assert.throws(() => selectApprovedMagneticAssets({ ...manifest, ...patch }, delivery), /not authorized/);
  }
  for (const patch of [{ status: 'draft' }, { authorization: 'pending' }, { scope: [WRAP] }, { scope: null }]) {
    assert.throws(() => selectApprovedMagneticAssets(manifest, { ...delivery, ...patch }), /not authorized/);
  }
  assert.throws(() => selectApprovedMagneticAssets({ ...manifest, sheets: manifest.sheets.filter(s => s.id !== 'magnetic-cargo-wrap-224') }, delivery), /missing/);
  assert.throws(() => selectApprovedMagneticAssets({ ...manifest, animations: manifest.animations.filter(a => a.id !== 'terrain-magnetic-body-yellow-176') }, delivery), /missing/);
});

check('scope intersection omits candidate sheets and audio even if same-package metadata lists them', () => {
  const extra = copy(manifest), sheet = { ...copy(manifest.sheets.find(s => s.id === WRAP)), id: 'magnetic-lock', file: 'draft/magnetic-lock.png' };
  extra.sheets.push(sheet);
  extra.animations.push({ ...copy(manifest.animations.find(a => a.id === WRAP)), id: sheet.id, sheet: sheet.id });
  extra.frameData[sheet.id] = copy(manifest.frameData[WRAP]);
  extra.audio = [{ id: 'draft-sound', file: 'draft/sound.wav', gain: 1 }];
  const selected = selectApprovedMagneticAssets(extra, { ...delivery, scope: [...delivery.scope, sheet.id] });
  assert.deepEqual(selected.sheets.map(s => s.id), IDS);
  assert.deepEqual(selected.animations.map(a => a.id), IDS);
  assert.deepEqual(Object.keys(selected.frameData), IDS);
  assert.deepEqual(selected.audio, []);
});

check('a scope missing either selected wrap or body leaves that dedicated cargo variant empty', f => {
  const b = f.box('red-small', { h: 176, texture: 'port-part-boxRed' });
  for (const omitted of ['magnetic-cargo-wrap-176', 'terrain-magnetic-body-red-176']) {
    const limited = selectApprovedMagneticAssets(manifest, { ...delivery, scope: delivery.scope.filter(id => id !== omitted) });
    f.cache.set(packageKey(ID), limited);
    const effects = new MagneticEffects(f.s), c = context('scope-' + omitted), row = f.row(b, 'gather', c.id);
    try {
      c.crates.set(b.id, row); effects.onCrateMode(row, null, c);
      assert.equal(effects.variant(b), undefined); assert.equal(effects.supported(b), false);
      assertPurpleGone(effects.cargo.get(c.id)?.get(b.id)); assert.equal(c.objects.length, 0);
    } finally { effects.destroy(); }
  }
});

for (const colour of Object.keys(SOURCE)) for (const height of [256, 224, 176]) {
  check(colour + '-' + height + ' selects approved original structure, precise padded registration and fixed scale', f => {
    const tier = TIERS[height], b = f.box(colour + '-' + height, { h: height, texture: 'port-part-box' + colour[0].toUpperCase() + colour.slice(1) });
    const before = JSON.stringify({ x: b.x, y: b.y, w: b.w, h: b.h, values: b.values, sprite: b.sprite });
    const v = f.effects.variant(b);
    assert.equal(v.colour, colour); assert.equal(v.worldHeight, height);
    assert.deepEqual(v.nativeFootprint, tier.native); assert.deepEqual(v.bodyVisibleBounds, [0, 0, ...tier.visible[colour]]);
    f.gather([b]); f.at(1080);
    const e = f.record(b), row = f.c.crates.get(b.id);
    assert(e.wrap.active && e.body.active); assert.equal(e.wrap.key, sheetKey(ID, tier.wrap));
    assert.equal(e.body.key, sheetKey(ID, bodyId(colour, height)));
    near(e.wrap.originX, tier.wrapPivot[0] / tier.wrapFrame[0]); near(e.wrap.originY, tier.wrapPivot[1] / tier.wrapFrame[1]);
    near(e.body.originX, tier.bodyPivot[0] / tier.native[0]); near(e.body.originY, tier.bodyPivot[1] / tier.native[1]);
    for (const sprite of [e.wrap, e.body]) {
      near(sprite.scaleX, SCALE); near(sprite.scaleY, SCALE); near(sprite.x, row.x); near(sprite.y, row.y);
      assert(f.c.objects.includes(sprite)); assert(f.log.ignored.includes(sprite));
    }
    assert.equal(e.wrap.frame, 1); assert.equal(e.body.visible, false);
    f.s.arena.solidRects = freeze([[b.x + 20, b.y + 20, 40, 40]]); f.at(1160);
    assert.equal(e.body.visible, true); near(e.body.x, e.wrap.x); near(e.body.y, e.wrap.y);
    const bodySheet = manifest.sheets.find(s => s.id === v.terrainBody), wrapSheet = manifest.sheets.find(s => s.id === v.wrap);
    assert.deepEqual(bodySheet.pivot, { x: tier.bodyPivot[0], y: tier.bodyPivot[1] });
    assert.deepEqual(wrapSheet.pivot, { x: tier.wrapPivot[0], y: tier.wrapPivot[1] });
    // Source-aligned transparent padding is retained; the smaller yellow visible region is never re-centred.
    assert.equal(e.body.originY, 0.5); assert.equal(e.body.originX, 0.5);
    assert(Math.abs(b.sprite.displayWidth * COMBAT_ZOOM - tier.visible[colour][0]) <= 1);
    assert(Math.abs(b.sprite.displayHeight * COMBAT_ZOOM - tier.visible[colour][1]) <= 1);
    assert.equal(JSON.stringify({ x: b.x, y: b.y, w: b.w, h: b.h, values: b.values, sprite: b.sprite }), before);
  });
}

check('native blue cargo receives one centred wrap and body without changing real cargo or stretching', f => {
  const b = f.box(), before = JSON.stringify({ x: b.x, y: b.y, w: b.w, h: b.h, values: b.values, sprite: b.sprite });
  f.gather([b]); f.at(1000);
  const e = f.record(b), row = f.c.crates.get(b.id);
  assert(e?.wrap?.active && e?.body?.active);
  assert.equal(f.sprites(WRAP).length, 1); assert.equal(f.sprites(BODY).length, 1);
  for (const o of [e.wrap, e.body]) {
    near(o.x, row.x); near(o.y, row.y); near(o.scaleX, SCALE); near(o.scaleY, SCALE);
    near(o.originX, 0.5); near(o.originY, 0.5);
    assert(f.c.objects.includes(o)); assert(f.log.ignored.includes(o)); assert.equal(o.alpha, 1);
  }
  assert(e.wrap.depth > e.body.depth && e.body.depth > b.sprite.depth);
  assert.equal(e.body.visible, false);
  assert.equal(JSON.stringify({ x: b.x, y: b.y, w: b.w, h: b.h, values: b.values, sprite: b.sprite }), before);
});

check('native matching keeps one-pixel registration tolerance and one-world-unit tier tolerance distinct', f => {
  const within = f.box('near', { w: (262 + 0.9) / COMBAT_ZOOM, h: 256.5 });
  const wrongWidth = f.box('wrong-width', { w: (262 + 1.1) / COMBAT_ZOOM, h: 256 });
  const wrongTier = f.box('wrong-tier', { h: 258 });
  const small = f.box('small', { h: 176 }), middle = f.box('middle', { h: 224 });
  f.gather([within, wrongWidth, wrongTier, small, middle]);
  assert(f.record(within).wrap?.active);
  for (const b of [wrongWidth, wrongTier]) assertPurpleGone(f.record(b));
  assert.equal(f.record(small).wrap.key, sheetKey(ID, TIERS[176].wrap));
  assert.equal(f.record(middle).wrap.key, sheetKey(ID, TIERS[224].wrap));
  assert.equal(f.sprites(WRAP).length, 1); assert.equal(f.sprites(BODY).length, 1);
  assert.equal(f.sprites(DUST).length, 5); assert.equal(f.sprites(SPARK).length, 15);
});

check('red and yellow retain their original artwork while receiving the approved matching dedicated body', f => {
  const red = f.box('red', { texture: 'port-part-boxRed' }), yellow = f.box('yellow', { texture: 'port-part-boxYellow' });
  f.gather([red, yellow]);
  assert(f.record(red).wrap.active && f.record(yellow).wrap.active);
  assert.equal(f.record(red).body.key, sheetKey(ID, 'terrain-magnetic-body-red-256'));
  assert.equal(f.record(yellow).body.key, sheetKey(ID, 'terrain-magnetic-body-yellow-256'));
  assert.equal(f.sprites(WRAP).length, 2); assert.equal(f.sprites(BODY).length, 0);
  assert.equal(f.sprites(DUST).length, 2); assert.equal(f.sprites(SPARK).length, 6);
  assert.equal(red.sprite.texture.key, 'port-part-boxRed'); assert.equal(yellow.sprite.texture.key, 'port-part-boxYellow');
  assert(yellow.sprite.displayHeight < yellow.h, 'Yellow retains its original 271/275 source height');
});

check('unknown artwork, unknown size, bad world footprint and wrong visible contours remain unadapted', f => {
  const boxes = [
    f.box('unknown-art', { texture: 'port-part-boxGreen' }),
    f.box('unknown-tier', { h: 192 }),
    f.box('bad-width', { w: (262 + 1.01) / COMBAT_ZOOM }),
    f.box('wrong-contour-width', { displayWidth: (262 + 1.01) / COMBAT_ZOOM }),
    f.box('wrong-contour-height', { displayHeight: (123 + 1.01) / COMBAT_ZOOM }),
    f.box('yellow-wrong-contour', { texture: 'port-part-boxYellow', displayHeight: (121 + 1.01) / COMBAT_ZOOM })
  ];
  f.gather(boxes);
  for (const b of boxes) { assert.equal(f.effects.variant(b), undefined); assertPurpleGone(f.record(b)); }
  assert.equal(f.activeCargo().length, 4 * boxes.length, 'Only independently approved departure bursts remain');
  assert.deepEqual(f.effects.missingCrateTypes, new Set(boxes.map(b => b.sprite.texture.key + ':' + b.w + 'x' + b.h)), 'Unadapted types are recorded once per actual artwork/geometry');
});

check('missing, destroyed and inactive real entities cannot create cargo overlays or departure bursts', f => {
  const destroyed = f.box('dead', { hp: 0 }), inactive = f.box('inactive'); inactive.sprite.active = false;
  f.c.crates.set('missing', { castId: f.c.id, crateId: 'missing', mode: 'gather', x: 5000, y: 5300 });
  f.gather([destroyed, inactive]);
  assert.equal(f.activeCargo().length, 0);
});

check('one envelope survives gather-array-lock-shot-wall with continuous 80ms animation', f => {
  const b = f.box(); f.gather([b]); const e = f.record(b), wrap = e.wrap, body = e.body;
  for (const [mode, now, frame] of [['gather', 1079, 0], ['array', 1080, 1], ['lock', 1240, 3], ['shot', 1560, 7], ['shot', 1640, 0]]) {
    f.mode(b, mode); f.move(b, 4300 + frame * 5, 5000 - frame * 4); f.at(now);
    assert.equal(e.wrap, wrap); assert.equal(e.body, body); assert.equal(wrap.frame, frame);
    near(wrap.x, f.c.crates.get(b.id).x); near(wrap.y, f.c.crates.get(b.id).y);
  }
  assert.equal(f.sprites(WRAP).length, 1); assert.equal(f.sprites(BODY).length, 1);
});

check('terrain crossing uses read-only real-rect overlap, never a second envelope or offset ghost', f => {
  const b = f.box(); f.gather([b]); const e = f.record(b), wrap = e.wrap, body = e.body;
  const rects = freeze([[b.x + 40, b.y + 50, 30, 40], [0, 0, 10, 10]]), before = JSON.stringify(rects);
  f.s.arena.solidRects = rects; f.at(1100); assert.equal(body.visible, true);
  near(body.x, wrap.x); near(body.y, wrap.y);
  assert.equal(JSON.stringify(rects), before);
  f.move(b, b.x + b.w + 100, b.y); f.at(1120); assert.equal(body.visible, false); assert.equal(e.wrap, wrap);
  assert.equal(f.sprites(WRAP).length, 1); assert.equal(f.sprites(BODY).length, 1);
});

check('obstruction includes platform rectangles, ignores the box own rect, and edge contact alone is clear', f => {
  const b = f.box(); f.gather([b]); const body = f.record(b).body;
  f.s.arena.allRects = [b.values]; f.at(1000); assert.equal(body.visible, false);
  f.s.arena.allRects = freeze([[b.x + b.w, b.y, 50, b.h]]); f.at(1000); assert.equal(body.visible, false);
  f.s.arena.allRects = freeze([[b.x + 30, b.y + 60, 100, 10]]); f.at(1000); assert.equal(body.visible, true);
  delete f.s.arena.allRects; delete f.s.arena.solidRects;
  f.at(1000); assert.equal(body.visible, false);
});

check('departure uses the initial event centre plus actual half-height and remains fixed at that ground contact', f => {
  const b = f.box(), initial = { x: 7000, y: 6000 };
  f.c.crates.set(b.id, f.row(b, 'gather', f.c.id, initial));
  f.effects.play('gather', { castId: f.c.id, crates: [{ id: b.id, ...initial }] }, f.c);
  const dust = f.sprites(DUST)[0], sparks = f.sprites(SPARK), groundY = initial.y + b.h / 2;
  assert.equal(sparks.length, 3); near(dust.x, initial.x); near(dust.y, groundY);
  near(dust.originX, 96 / 192); near(dust.originY, 80 / 96);
  const offsets = [[-28, -5], [0, 0], [28, -8]];
  sparks.forEach((o, i) => { near(o.x, initial.x + offsets[i][0] * SCALE); near(o.y, groundY + offsets[i][1] * SCALE); near(o.originX, 0.5); near(o.originY, 1); });
  const positions = [dust, ...sparks].map(o => [o.x, o.y]);
  f.move(b, 8000, 3000); f.at(1090);
  assert.deepEqual([dust, ...sparks].map(o => [o.x, o.y]), positions);
  assert(dust.depth < f.record(b).wrap.depth); assert(sparks.every(o => o.depth > b.sprite.depth));
});

check('departure dust and sparks follow the exact delivered frames and end at 480ms and 240ms', f => {
  const b = f.box(); f.gather([b]); const dust = f.sprites(DUST)[0], sparks = f.sprites(SPARK);
  f.at(1029); assert.equal(dust.frame, 0); assert(sparks.every(o => o.frame === 0));
  f.at(1030); assert(sparks.every(o => o.frame === 1));
  f.at(1060); assert.equal(dust.frame, 1); assert(sparks.every(o => o.frame === 2));
  f.at(1239); assert.equal(dust.frame, 3); assert(sparks.every(o => o.frame === 7 && o.active));
  f.at(1240); assert(sparks.every(o => !o.active && o.destroyCalls === 1)); assert.equal(dust.active, true);
  f.at(1479); assert.equal(dust.frame, 7); assert.equal(dust.active, true);
  f.at(1480); assert.equal(dust.active, false); assert.equal(dust.destroyCalls, 1);
  assert.equal(f.effects.departures.get(f.c.id)?.length || 0, 0);
  assert(f.record(b).wrap.active && f.record(b).body.active);
});

check('repeated gather never duplicates departures, changes their ground point or restarts them after expiry', f => {
  const b = f.box(); f.gather([b]); const wrap = f.record(b).wrap, original = f.log.sprites.length;
  f.at(1100); f.gather([b]); assert.equal(f.log.sprites.length, original); assert.equal(f.record(b).wrap, wrap);
  f.at(1500); f.gather([b]); assert.equal(f.log.sprites.length, original);
  assert.equal(f.sprites(DUST).length, 1); assert.equal(f.sprites(SPARK).length, 3);
  assert.equal(f.sprites(DUST, true).length, 0); assert.equal(f.sprites(SPARK, true).length, 0);
});

for (const reason of ['complete', 'cancel', 'stunned']) {
  check('Boss end(' + reason + ') leaves every released shot envelope and record alive', f => {
    const a = f.box('a'), b = f.box('b', { x: 5000 }); f.gather([a, b]); f.mode(a, 'shot'); f.mode(b, 'shot');
    const ea = f.record(a), eb = f.record(b);
    f.effects.play('end', { castId: f.c.id, reason }, f.c); f.at(1200);
    assert.equal(f.effects.fields.get(f.c.id)?.sprite?.active || false, false);
    assert.equal(f.record(a), ea); assert.equal(f.record(b), eb);
    assert(ea.wrap.active && eb.wrap.active);
    assert.equal(f.sprites(DUST, true).length, 2); assert.equal(f.sprites(SPARK, true).length, 6);
    f.at(1480); assert.equal(f.effects.departures.get(f.c.id)?.length || 0, 0); assert(ea.wrap.active && eb.wrap.active);
  });
}

check('reflection removes only that crate purple layers and retains its record without unauthorized cyan tint', f => {
  const a = f.box('a'), b = f.box('b', { x: 5000 }); f.gather([a, b]);
  const ea = f.record(a), ew = ea.wrap, body = ea.body, eb = f.record(b);
  f.mode(a, 'reflect'); assertPurpleGone(ea); assert.equal(f.record(a), ea); assert.equal(ea.reflected, true);
  assert.equal(ew.destroyCalls, 1); assert.equal(body.destroyCalls, 1); assert(eb.wrap.active);
  f.effects.play('end', { castId: f.c.id, reason: 'stunned' }, f.c); f.at(1600);
  assert.equal(f.record(a), ea); assert(eb.wrap.active);
  f.mode(a, 'shot'); f.at(1680); assertPurpleGone(ea); assert.equal(f.sprites(WRAP).length, 2, 'Ownership cannot return to purple from a stale old phase');
});

for (const mode of ['return', 'drop']) {
  check(mode + ' removes that unsupported dedicated purple role without clearing another shot', f => {
    const a = f.box('a'), b = f.box('b', { x: 5000 }); f.gather([a, b]); f.mode(b, 'shot');
    const ew = f.record(a).wrap; f.mode(a, mode); f.at(1500);
    assertPurpleGone(f.record(a)); assert.equal(ew.destroyCalls, 1); assert(f.record(b).wrap.active);
  });
}

for (const mode of ['home-windup', 'home']) {
  check(mode + ' uses the approved crate purple role until authoritative demagnetization', f => {
    const a=f.box('a'),b=f.box('b',{x:5000});f.gather([a,b]);f.mode(b,'shot');
    const wrap=f.record(a).wrap,body=f.record(a).body;f.mode(a,mode);f.at(1500);
    assert.equal(f.record(a).wrap,wrap);assert(wrap.active);assert(body.active);assert(f.record(b).wrap.active);
    f.mode(a,'drop');f.at(1516);assertPurpleGone(f.record(a));assert.equal(wrap.destroyCalls,1);assert(f.record(b).wrap.active);
  });
}

check('home-windup begins at0.1 purple alpha and follows only clamped authoritative windup progress',f=>{
 const b=f.box();f.gather([b]);const e=f.record(b),before=JSON.stringify(b.sprite);
 f.mode(b,'home-windup');near(e.wrap.alpha,.1);near(e.body.alpha,.1);
 const row=f.c.crates.get(b.id);
 for(const [progress,expected]of [[undefined,.1],[NaN,.1],[Infinity,.1],[-2,.1],[0,.1],[.25,.325],[.5,.55],[.75,.775],[1,1],[2,1]]){
  row.windupProgress=progress;f.at(5000);near(e.wrap.alpha,expected);near(e.body.alpha,expected);
 }
 assert.equal(JSON.stringify(b.sprite),before);
});
check('home-windup waits at full purple after400ms and never advances opacity from its own age',f=>{
 const b=f.box();f.gather([b]);f.mode(b,'home-windup');const e=f.record(b),row=f.c.crates.get(b.id);
 Object.assign(row,{windupProgress:.5,waitingVolley:true,windupAt:1000,windupMs:400});
 f.at(50000);near(e.wrap.alpha,.55);near(e.body.alpha,.55);
 row.windupProgress=1;
 for(const time of [50400,55000,100000]){f.at(time);near(e.wrap.alpha,1);near(e.body.alpha,1);assert(e.wrap.active&&e.body.active);}
 assert.equal(f.c.crates.get(b.id).mode,'home-windup');
});
check('all other purple modes restore full alpha immediately even when windup fields remain in the record',f=>{
 const b=f.box();f.gather([b]);const e=f.record(b),wrap=e.wrap,body=e.body,row=f.c.crates.get(b.id);
 for(const mode of ['gather','array','lock','shot','home']){
  f.mode(b,'home-windup');row.windupProgress=.25;f.at(1300);near(wrap.alpha,.325);
  f.mode(b,mode);near(wrap.alpha,1);near(body.alpha,1);assert.equal(e.wrap,wrap);assert.equal(e.body,body);
 }
});
check('all nine legacy native tiers brighten both purple layers without recolouring or changing scale',f=>{
 for(const colour of ['blue','red','yellow'])for(const h of [256,224,176]){
  const b=f.box(colour+h,{h,texture:'port-part-box'+colour[0].toUpperCase()+colour.slice(1)});f.gather([b]);const e=f.record(b);
  f.mode(b,'home-windup');f.c.crates.get(b.id).windupProgress=.5;f.at(1500);
  near(e.wrap.alpha,.55);near(e.body.alpha,.55);near(e.wrap.scaleX,SCALE);near(e.wrap.scaleY,SCALE);near(e.body.scaleX,SCALE);near(e.body.scaleY,SCALE);
 }
});
check('square wide and tall cropped wraps share the same windup alpha across every piece and own-source terrain layer',f=>{
 for(const [key,w,h]of [['cargo-east-built-crate-red-123-123',256,256],['cargo-east-built-crate-yellow-246-84',512,176],
  ['cargo-east-built-crate-blue-tall-261-184',544,384],['cargo-final-built-upper-yellow-large-246-246-frame',512,512]]){
  const b=nativeGeometryBox(f,key,w,h),{e}=assertNativeParts(f,b),parts=[...e.wrapParts],crops=parts.map(p=>p.crop);
  f.mode(b,'home-windup');const row=f.c.crates.get(b.id);f.s.arena.solidRects=[[row.x-1,row.y-1,2,2]];
  for(const progress of [0,.2,.5,1]){row.windupProgress=progress;f.at(2000);assert.equal(e.body.visible,true);near(e.body.alpha,.1+.9*progress);
   for(const [i,p]of parts.entries()){near(p.alpha,e.body.alpha);assert.deepEqual(p.crop,crops[i]);near(p.scaleX,SCALE);near(p.scaleY,SCALE);assert(p.active);}
  }
 }
});
check('real adapter keeps core-shaken wrap and actual-source body aligned once, freezes alpha in overview and brightens on launch',f=>{
 const b=nativeGeometryBox(f,'cargo-final-built-crate-red-123-84-frame',256,176),view=new MagneticPresentation(f.s,f.effects),row=f.row(b,'home-windup','waiting');
 f.snapshot({castId:'waiting',stage:'volley',crates:[{...row,windupProgress:.5,waitingVolley:true,windupAt:1000,windupMs:400}]});
 f.s.events.emit('magnetic-home',{castId:'waiting',crateId:b.id,x:row.x,y:row.y,windupMs:400});
 f.move(b,b.x+12,b.y-8);f.snapshot({castId:'waiting',stage:'volley',crates:[{...row,x:b.x+b.w/2,y:b.y+b.h/2,windupProgress:.5,waitingVolley:true}]});
 view.update();const c=view.casts.get('waiting'),e=f.record(b,c),parts=[...e.wrapParts];
 for(const p of parts){near(p.x,b.x+b.w/2);near(p.y,b.y+b.h/2);near(p.alpha,.55);}near(e.body.x,b.sprite.x);near(e.body.y,b.sprite.y);near(e.body.alpha,.55);
 const before=[...parts,e.body].map(p=>[p.x,p.y,p.alpha,p.frame]);f.s.overviewOpen=true;
 f.snapshot({castId:'waiting',stage:'volley',crates:[{...row,x:6000,y:4200,windupProgress:1,waitingVolley:true}]});f.s.encounter.clock=5000;view.update();
 assert.deepEqual([...parts,e.body].map(p=>[p.x,p.y,p.alpha,p.frame]),before);
 f.s.overviewOpen=false;view.update();assert(parts.every(p=>p.x===6000&&p.y===4200&&p.alpha===1));
 f.snapshot({castId:'waiting',stage:'recover',crates:[{...row,mode:'home',windupProgress:0,waitingVolley:false}]});view.update();
 assert(parts.every(p=>p.active&&p.alpha===1));near(e.body.alpha,1);view.destroy();assert(parts.every(p=>p.destroyCalls===1));
});
check('home-windup dimming leaves approved Boss field and fixed departure burst opacity untouched',f=>{
 const b=f.box();f.gather([b]);const untouched=[...f.sprites(FIELD),...f.sprites(DUST),...f.sprites(SPARK)];
 f.mode(b,'home-windup');f.c.crates.get(b.id).windupProgress=.2;f.at(1080);assert(untouched.every(o=>o.alpha===1));near(f.record(b).wrap.alpha,.28);
});

check('real player impact preserves the same purple cargo layers through continuing flight until range end', f => {
  const a=f.box('a'),b=f.box('b',{x:5000}),view=new MagneticPresentation(f.s,f.effects);
  const rows=[f.row(a,'gather','live'),f.row(b,'gather','live')];
  f.snapshot({castId:'live',stage:'gather',crates:rows});
  f.s.events.emit('magnetic-gather',{castId:'live',crates:rows.map(row=>({id:row.crateId,x:row.x,y:row.y}))});
  f.snapshot({castId:'live',stage:'volley',crates:rows.map(row=>({...row,mode:'shot'}))});view.update();
  const c=view.casts.get('live'),first=f.record(a,c),second=f.record(b,c),wrap=first.wrap,body=first.body;
  f.s.events.emit('magnetic-hit',{castId:'live',crateId:a.id,x:5100,y:5200,target:'player'});
  assert.equal(c.crates.get(a.id).mode,'shot');assert.equal(c.crates.get(a.id).playerHit,true);
  assert.equal(first.wrap,wrap);assert(wrap.active);assert(body.active);assert(second.wrap.active);
  f.snapshot({castId:'live',stage:'recover',crates:[{...rows[0],mode:'shot',playerHit:true,x:5600},{...rows[1],mode:'shot'}]});
  f.s.encounter.clock+=80;view.update();assert.equal(wrap.x,5600);assert(wrap.active);assert(body.active);
  f.s.events.emit('magnetic-hit',{castId:'live',crateId:a.id,x:6000,y:5200,target:'range-end'});
  assertPurpleGone(first);assert.equal(wrap.destroyCalls,1);assert(second.wrap.active);view.destroy();
});

check('native Cargo square and shorter rectangles crop the approved wrap edges without stretching or changing true artwork',f=>{
 for(const [width,colour]of [[123,'red'],[180,'blue'],[262,'yellow']]){
  const b=nativeBox(f,'native-'+width,width,colour),before=JSON.stringify(b.sprite),v=nativeMagneticCrateVariant(b);
  assert.equal(v.status,'runtime-adaptation-awaiting-review');assert.equal(v.cloneTerrain,true);assert.deepEqual(v.nativeFootprint,[width,123]);
  f.gather([b]);f.at(1080);const e=f.record(b);assert.equal(e.wrapParts.length,2);assert.equal(e.wrap,e.wrapParts[0]);
  const bounds=e.wrapParts.map((o,i)=>{near(o.scaleX,25/12);near(o.scaleY,25/12);assert.deepEqual(o.crop,v.parts[i].crop);
   return [o.x+(o.crop[0]-o.originX*336)*25/12,o.x+(o.crop[0]+o.crop[2]-o.originX*336)*25/12];});
  near(bounds[0][1],bounds[1][0]);near(bounds[1][1]-bounds[0][0],(width+74)*25/12);
  near((bounds[0][0]+bounds[1][1])/2,b.x+b.w/2);assert.equal(JSON.stringify(b.sprite),before);
  assert.equal(e.body.key,b.sprite.texture.key);assert.equal(e.body.frame,b.sprite.frame.name);near(e.body.originX,b.sprite.originX);near(e.body.originY,b.sprite.originY);
  near(e.body.scaleX,b.sprite.scaleX);near(e.body.scaleY,b.sprite.scaleY);assert.equal(e.body.tint,0xc781ff);
 }
});
check('123-square crop is exactly 99 plus 98 source pixels with a 139-pixel middle omission',f=>{
 const b=nativeBox(f),v=nativeMagneticCrateVariant(b);assert.deepEqual(v.parts.map(p=>p.crop),[[0,0,99,216],[238,0,98,216]]);
 assert.equal(v.parts[1].crop[0]-v.parts[0].crop[2],139);assert.equal(v.parts[0].crop[2]+v.parts[1].crop[2],197);
});
check('native adaptation rejects unknown colours, tall tiers, excess width, wrong scale, wrong collision and wrong texture frame',f=>{
 const good=nativeBox(f);assert(nativeMagneticCrateVariant(good));
 for(const patch of [{w:good.w+2},{h:258},{sprite:{...good.sprite,texture:{key:'cargo-east-built-crate-green-123-123'}}},
  {sprite:{...good.sprite,texture:{key:'cargo-east-built-crate-red-263-123'}}},{sprite:{...good.sprite,scaleX:2}},
  {sprite:{...good.sprite,displayHeight:260}},{sprite:{...good.sprite,frame:{...good.sprite.frame,cutWidth:122}}},
  {sprite:{...good.sprite,texture:{key:'cargo-east-built-crate-red-tall-123-123'}}}])assert.equal(nativeMagneticCrateVariant({...good,...patch}),undefined);
});
check('native two-piece wrap retains all eight frames and actual-source terrain visibility while following its real crate',f=>{
 const b=nativeBox(f);f.gather([b]);const e=f.record(b),parts=[...e.wrapParts],source=e.body;
 for(let frame=0;frame<8;frame++){f.move(b,4200+frame*50,5100-frame*20);f.at(1000+frame*80);
  for(const p of parts){assert.equal(p.frame,frame);near(p.x,b.x+b.w/2);near(p.y,b.y+b.h/2);}
  near(source.x,b.sprite.x);near(source.y,b.sprite.y);assert.equal(source.visible,false);
 }
 const row=f.c.crates.get(b.id);f.s.arena.solidRects.push([row.x-1,row.y-1,2,2]);f.at(1600);assert.equal(source.visible,true);
 f.s.arena.solidRects=[];f.at(1680);assert.equal(source.visible,false);
});
check('native player hit and Boss ending preserve both wrap pieces until actual range end and remove all owned layers once',f=>{
 const b=nativeBox(f),view=new MagneticPresentation(f.s,f.effects),row=f.row(b,'gather','live');
 f.snapshot({castId:'live',stage:'gather',crates:[row]});f.s.events.emit('magnetic-gather',{castId:'live',crates:[{id:b.id,x:row.x,y:row.y}]});
 f.snapshot({castId:'live',stage:'volley',crates:[{...row,mode:'shot'}]});view.update();const c=view.casts.get('live'),e=f.record(b,c),parts=[...e.wrapParts],body=e.body;
 f.s.events.emit('magnetic-hit',{castId:'live',crateId:b.id,x:row.x,y:row.y,target:'player'});
 f.s.events.emit('magnetic-end',{castId:'live',reason:'complete'});assert(parts.every(p=>p.active));assert(body.active);
 f.move(b,5500,4800,c);f.snapshot({crates:[{...row,mode:'shot',playerHit:true,x:b.x+b.w/2,y:b.y+b.h/2}]});f.s.encounter.clock=1800;view.update();
 assert(parts.every(p=>p.active&&p.x===b.x+b.w/2));assert.equal(body.x,b.sprite.x);
 f.s.events.emit('magnetic-hit',{castId:'live',crateId:b.id,x:6000,y:4800,target:'range-end'});
 assert(parts.every(p=>p.destroyCalls===1));assert.equal(body.destroyCalls,1);assert.equal(e.wrapParts,null);assertPurpleGone(e);view.destroy();
});
check('native reflection and R shutdown each destroy both crop parts and clone without altering real crate',f=>{
 for(const mode of ['reflect','shutdown']){const b=nativeBox(f,mode),before=JSON.stringify(b.sprite);f.gather([b]);const e=f.record(b),owned=[...e.wrapParts,e.body];
  if(mode==='reflect')f.mode(b,'reflect');else f.effects.clear(f.c);assert(owned.every(o=>o.destroyCalls===1));assert.equal(JSON.stringify(b.sprite),before);
 }
});

for(const family of ['east-built','final-built'])for(const colour of ['blue','red','yellow'])check(`${family} ${colour} Cargo covers native84/123 heights and world256/384/512 widths with own terrain structure`,f=>{
 for(const h of [176,256])for(const w of [256,384,512]){
  const key=`cargo-${family}-crate-${colour}-${Math.round(w*.48)}-${Math.round(h*.48)}${family==='final-built'?'-frame':''}`;
  const b=nativeGeometryBox(f,key,w,h),{variant}=assertNativeParts(f,b);
  assert.equal(variant.wrap,h===176?'magnetic-cargo-wrap-176':WRAP);assert.equal(variant.colour,colour);
 }
 assert.equal(f.effects.missingCrateTypes.size,0);
});
check('native224 height selects the approved108-pixel tier without borrowing the123-pixel art',f=>{
 for(const colour of ['blue','red','yellow']){const b=nativeGeometryBox(f,`cargo-final-built-crate-${colour}-123-108-frame`,256,224);
  const {variant}=assertNativeParts(f,b);assert.equal(variant.wrap,'magnetic-cargo-wrap-224');assert.deepEqual(variant.wrapFrame,[300,192]);}
});
check('actual tall184 and upper-yellow246 heights extend approved pixels vertically without gaps or stretching',f=>{
 for(const colour of ['blue','red','yellow']){const b=nativeGeometryBox(f,`cargo-east-built-crate-${colour}-tall-261-184`,544,384);
  const {variant}=assertNativeParts(f,b);assert.equal(variant.wrap,WRAP);assert.deepEqual(variant.paddedFootprint,[335,277]);assert.equal(variant.parts.length,10);}
 const upper=nativeGeometryBox(f,'cargo-final-built-upper-yellow-large-246-246-frame',512,512),{variant}=assertNativeParts(f,upper);
 assert.deepEqual(variant.paddedFootprint,[320,339]);assert.equal(variant.parts.length,16);
});
check('all four independent East gap crates and their damaged states retain their actual native source',f=>{
 for(const [tag,w,h]of [['F10',544,256],['F51',256,256],['F52',512,256],['F53',256,176]])for(const suffix of ['','-damaged'])
  assertNativeParts(f,nativeGeometryBox(f,'cargo-east-gap-crate-'+tag+suffix,w,h));
});
check('wide176 wrap repeats exactly66 native middle pixels with untouched120-pixel edges',f=>{
 const b=nativeGeometryBox(f,'cargo-east-built-crate-yellow-246-84',512,176),{variant}=assertNativeParts(f,b);
 assert.deepEqual(variant.parts.map(p=>p.crop),[[0,0,120,156],[108,0,24,156],[108,0,24,156],[108,0,18,156],[120,0,120,156]]);
 assert.deepEqual(variant.paddedFootprint,[306,156]);
});
check('damaged native crates select valid geometry and terrain layer tracks source texture, frame and orientation changes',f=>{
 const b=nativeGeometryBox(f,'cargo-final-built-crate-red-123-84-frame',256,176);const {e}=assertNativeParts(f,b);
 const wraps=[...e.wrapParts];b.sprite.texture.key='cargo-final-built-crate-damaged-123-84-frame';b.sprite.frame.name='damaged';b.sprite.flipX=true;b.sprite.flipY=true;
 f.at(1600);assert(f.effects.supported(b));assert.equal(e.body.key,b.sprite.texture.key);assert.equal(e.body.frame,'damaged');assert.equal(e.body.flipX,true);assert.equal(e.body.flipY,true);
 assert.deepEqual(e.wrapParts,wraps);assert(wraps.every(p=>p.active));
 assertNativeParts(f,nativeGeometryBox(f,'cargo-east-built-crate-damaged-tall-261-184',544,384));
});
check('static-depth and later-depth-reset crates preserve wrap454/body453 through every purple mode without altering original depth',f=>{
 const b=nativeGeometryBox(f,'cargo-final-built-crate-blue-123-84-frame',256,176);const {e}=assertNativeParts(f,b);
 for(const mode of ['array','lock','shot','home-windup','home']){f.mode(b,mode);for(const depth of [-12,452,480]){
  b.sprite.depth=depth;f.at(2000);assert(e.wrapParts.every(p=>p.depth===Math.max(depth,452)+2&&p.active&&p.visible));assert.equal(e.body.depth,Math.max(depth,452)+1);assert.equal(b.sprite.depth,depth);
 }}
});
for(const mode of ['shot','home'])check(`extended crates keep every eight-frame piece during ${mode} player hit and Boss end until per-crate range end`,f=>{
  const b=nativeGeometryBox(f,'cargo-final-built-upper-yellow-large-246-246-frame',512,512,mode);
  const view=new MagneticPresentation(f.s,f.effects),row=f.row(b,'gather',mode);
  f.snapshot({castId:mode,stage:'gather',crates:[row]});f.s.events.emit('magnetic-gather',{castId:mode,crates:[{id:b.id,x:row.x,y:row.y}]});
  f.snapshot({castId:mode,stage:'volley',crates:[{...row,mode}]});view.update();const c=view.casts.get(mode),e=f.record(b,c),owned=[...e.wrapParts,e.body];
  f.s.events.emit('magnetic-hit',{castId:mode,crateId:b.id,x:row.x,y:row.y,target:'player'});f.s.events.emit('magnetic-end',{castId:mode,reason:'complete'});
  for(let i=0;i<10;i++){f.move(b,5000+i*100,4400,c);f.snapshot({crates:[{...row,mode,playerHit:true,x:b.x+b.w/2,y:b.y+b.h/2}]});f.s.encounter.clock=4000+i*80;view.update();
   assert(owned.every(p=>p.active));assert(e.wrapParts.every(p=>p.frame===Math.floor((f.s.encounter.clock-1000)/80)%8&&p.visible&&p.depth>=454));}
  f.s.events.emit('magnetic-hit',{castId:mode,crateId:b.id,x:6000,y:4400,target:'range-end'});assert(owned.every(p=>p.destroyCalls===1));view.destroy();
});
check('wide and tall native wrappers clear every piece on reflect/drop/removal/shutdown without stale purple',f=>{
 for(const terminal of ['reflect','drop','removed','shutdown']){const b=nativeGeometryBox(f,'cargo-final-built-upper-yellow-large-246-246-frame',512,512,terminal),{e}=assertNativeParts(f,b),owned=[...e.wrapParts,e.body];
  if(terminal==='removed')f.effects.onCrateRemoved(f.c.crates.get(b.id),f.c);else if(terminal==='shutdown')f.effects.clear(f.c);else f.mode(b,terminal);
  assert(owned.every(p=>p.destroyCalls===1));assertPurpleGone(e);assert.equal(e.wrapParts,null);
 }
});
check('native unknown families/heights, dimensions beyond current Cargo, incorrect scale and invalid frames remain unadapted',f=>{
 const good=nativeGeometryBox(f,'cargo-final-built-upper-yellow-large-246-246-frame',512,512);
 for(const patch of [{sprite:{...good.sprite,texture:{key:'unapproved-crate-246-246'}}},
  {sprite:{...good.sprite,texture:{key:'cargo-final-built-upper-yellow-large-246-169-frame'}}},
  {w:good.w+2},{sprite:{...good.sprite,scaleY:3}},{sprite:{...good.sprite,frame:{name:'__BASE',cutWidth:246,cutHeight:245}}}])assert.equal(nativeMagneticCrateVariant({...good,...patch}),undefined);
});
check('ten largest actual Cargo crates are bounded at210 cargo objects during gathering and170 in flight, with no new loads or emitter',f=>{
 const boxes=Array.from({length:10},(_,i)=>nativeGeometryBox(f,'cargo-final-built-upper-yellow-large-246-246-frame',512,512,'large-'+i));
 f.gather(boxes);assert.equal(f.activeCargo().length,210);assert.equal(f.c.objects.length,211);assert.equal(f.log.loads.length,32);
 f.gather(boxes);assert.equal(f.activeCargo().length,210);f.at(1800);assert.equal(f.activeCargo().length,170);
 for(const b of boxes)f.mode(b,'shot');f.effects.play('end',{castId:f.c.id,reason:'complete'},f.c);f.at(5000);assert.equal(f.activeCargo().length,170);
 for(const b of boxes)f.mode(b,'drop');assert.equal(f.activeCargo().length,0);assert.equal(f.c.objects.length,0);
});

check('one actual entity removal clears only its crate record and owned purple sprites', f => {
  const a = f.box('a'), b = f.box('b', { x: 5000 }); f.gather([a, b]); const removed = f.record(a), other = f.record(b);
  f.effects.onCrateRemoved(f.c.crates.get(a.id), f.c); f.c.crates.delete(a.id);
  assert.equal(f.record(a), undefined); assertPurpleGone(removed); assert.equal(f.record(b), other); assert(other.wrap.active);
  f.at(1500); assert(other.wrap.active);
});

check('ten native blue crates stay within sixty dedicated cargo objects, all registered, with no emitter', f => {
  const boxes = Array.from({ length: 10 }, (_, i) => f.box('box-' + i, { x: 4500 + i * 100 }));
  f.gather(boxes); assert.equal(f.activeCargo().length, 60);
  assert.equal(f.sprites(WRAP).length, 10); assert.equal(f.sprites(BODY).length, 10);
  assert.equal(f.sprites(DUST).length, 10); assert.equal(f.sprites(SPARK).length, 30);
  assert.equal(f.c.objects.length, 61, 'The already approved Boss field is a separate object');
  assert(f.log.sprites.every(o => f.c.objects.includes(o)));
  assert(f.log.sprites.every(o => o.scaleX === SCALE && o.scaleY === SCALE));
  f.gather(boxes); assert.equal(f.activeCargo().length, 60);
  f.at(1240); assert.equal(f.activeCargo().length, 30);
  f.at(1480); assert.equal(f.activeCargo().length, 20);
  f.at(1800); assert.equal(f.c.objects.length, 20);
});

check('ten mixed approved variants still use sixty cargo sprites and each terminal clears only its own structure', f => {
  const specs = Object.keys(SOURCE).flatMap(colour => [256, 224, 176].map(height => ({ colour, height })));
  specs.push({ colour: 'blue', height: 256 });
  const boxes = specs.map(({ colour, height }, i) => f.box('mixed-' + i, { x: 4500 + i * 100, h: height, texture: 'port-part-box' + colour[0].toUpperCase() + colour.slice(1) }));
  f.gather(boxes); assert.equal(f.activeCargo().length, 60); assert.equal(f.c.objects.length, 61);
  for (const b of boxes) { assert(f.record(b).wrap.active && f.record(b).body.active); f.mode(b, 'shot'); }
  f.effects.play('end', { castId: f.c.id, reason: 'complete' }, f.c); f.at(1480);
  assert.equal(f.activeCargo().length, 20);
  for (const [index, b] of boxes.entries()) {
    const mode = index % 2 ? 'reflect' : 'drop'; f.mode(b, mode);
    assertPurpleGone(f.record(b));
    assert.equal(f.activeCargo().length, 2 * (boxes.length - index - 1));
    for (const remaining of boxes.slice(index + 1)) assert(f.record(remaining).wrap.active && f.record(remaining).body.active);
  }
  assert.equal(f.c.objects.length, 0); assert.equal(f.effects.hasActive(f.c), false);
});

check('concurrent cast cleanup cannot touch another cast wrappers or departure burst timing', f => {
  const a = f.box('a'), b = f.box('b', { x: 5200 }), other = context('cast-b');
  f.gather([a]); f.s.encounter.clock = 1120; f.gather([b], other);
  f.at(1240); f.at(1240, other);
  assert.equal(f.sprites(SPARK, true).length, 3);
  const remaining = [...other.objects]; f.effects.clear(f.c);
  assert.equal(f.effects.cargo.has(f.c.id), false); assert.equal(f.effects.departures.has(f.c.id), false);
  assert(remaining.every(o => o.active)); assert(f.record(b, other).wrap.active);
  f.at(1600, other); assert(f.record(b, other).wrap.active);
  f.effects.clear(other); assert(remaining.every(o => !o.active));
});

check('destroy clears even empty crate registries after a removed entity and remains idempotent', f => {
  const b = f.box(), row = f.row(b);
  f.c.crates.set(b.id, row); f.effects.onCrateMode(row, null, f.c);
  f.effects.onCrateRemoved(row, f.c); f.c.crates.delete(b.id); f.at(1100);
  f.effects.destroy(); f.effects.destroy();
  assert.equal(f.effects.cargo.size, 0); assert.equal(f.effects.departures.size, 0); assert.equal(f.effects.fields.size, 0);
  assert(f.log.sprites.every(o => !o.active && o.destroyCalls === 1));
});

check('real adapter hit/range-end and reflected impact clear only their own actual cargo', f => {
  const a = f.box('a'), b = f.box('b', { x: 5200 }), view = new MagneticPresentation(f.s, f.effects);
  f.snapshot({ castId: 'live', stage: 'gather', crates: [f.row(a, 'gather', 'live'), f.row(b, 'gather', 'live')] });
  f.s.events.emit('magnetic-gather', { castId: 'live', crates: [a, b].map(box => ({ id: box.id, x: box.x + box.w / 2, y: box.y + box.h / 2 })) });
  const c = view.casts.get('live'), ea = f.record(a, c), eb = f.record(b, c);
  f.s.events.emit('magnetic-fire', { castId: 'live', crateId: a.id, x: 4500, y: 5200, dx: 1, dy: 0, speed: 3200 });
  f.s.events.emit('magnetic-hit', { castId: 'live', crateId: a.id, x: 5100, y: 5200, target: 'range-end' });
  assertPurpleGone(ea); assert(eb.wrap.active);
  f.s.events.emit('magnetic-reflect', { castId: 'live', crateId: b.id, x: 5200, y: 5200, dx: -1, dy: 0 });
  assertPurpleGone(eb); assert.equal(f.record(b, c), eb);
  f.s.events.emit('magnetic-reflect-hit', { castId: 'live', crateId: b.id, x: 3500, y: 5200 });
  assert.equal(c.crates.get(b.id).mode, 'drop'); assertPurpleGone(eb);
  view.destroy();
});

check('real adapter M overview freezes wrapper position, animation and departure timer, then R clears every object and listener', f => {
  const b = f.box(), view = new MagneticPresentation(f.s, f.effects);
  const row = f.row(b, 'gather', 'live'); f.snapshot({ castId: 'live', stage: 'gather', crates: [row] });
  f.s.events.emit('magnetic-gather', { castId: 'live', crates: [{ id: b.id, x: row.x, y: row.y }] });
  f.s.encounter.clock = 1090; f.s.events.emit('postupdate');
  const before = f.log.sprites.map(o => [o.x, o.y, o.frame, o.active]), original = [...f.log.sprites];
  f.s.overviewOpen = true; f.snapshot({ castId: 'live', stage: 'volley', crates: [{ ...row, mode: 'shot', x: 6200, y: 4000 }] });
  for (let i = 0; i < 20; i++) f.s.events.emit('postupdate');
  assert.deepEqual(f.log.sprites.map(o => [o.x, o.y, o.frame, o.active]), before);
  f.s.overviewOpen = false; f.s.encounter.clock = 1120; f.s.events.emit('postupdate');
  const c = view.casts.get('live'), e = f.record(b, c); near(e.wrap.x, 6200); near(e.wrap.y, 4000); assert.equal(e.wrap.frame, 1);
  f.s.events.emit('shutdown'); assert.equal(view.casts.size, 0);
  assert(original.every(o => !o.active && o.destroyCalls === 1));
  assert.equal(f.effects.fields.size, 0); assert.equal(f.effects.cargo.size, 0); assert.equal(f.effects.departures.size, 0);
  assert.deepEqual(f.s.events.eventNames(), []); view.destroy();
});

check('ended live shot record outlives Boss casting until its authoritative crate disappears', f => {
  const b = f.box(), view = new MagneticPresentation(f.s, f.effects), row = f.row(b, 'gather', 'live');
  f.snapshot({ castId: 'live', stage: 'gather', crates: [row] });
  f.s.events.emit('magnetic-gather', { castId: 'live', crates: [{ id: b.id, x: row.x, y: row.y }] });
  f.s.events.emit('magnetic-fire', { castId: 'live', crateId: b.id, x: row.x, y: row.y, dx: 1, dy: 0, speed: 3200 });
  const c = view.casts.get('live'), e = f.record(b, c);
  f.s.events.emit('magnetic-end', { castId: 'live', reason: 'complete' });
  f.snapshot({ crates: [{ ...row, mode: 'shot' }] }); f.s.encounter.clock = 1500; f.s.events.emit('postupdate');
  assert.equal(view.casts.get('live'), c); assert.equal(f.record(b, c), e); assert(e.wrap.active); assert.equal(c.ended, true);
  f.snapshot({}); f.s.events.emit('postupdate');
  assert.equal(view.casts.size, 0); assert.equal(f.effects.cargo.size, 0); assert.equal(f.effects.departures.size, 0); view.destroy();
});

check('a cancelled removed crate keeps only its independent ground burst until the delivered lifetime ends', f => {
  const b = f.box(), view = new MagneticPresentation(f.s, f.effects), row = f.row(b, 'gather', 'live');
  f.snapshot({ castId: 'live', stage: 'gather', crates: [row] });
  f.s.events.emit('magnetic-gather', { castId: 'live', crates: [{ id: b.id, x: row.x, y: row.y }] });
  f.s.events.emit('magnetic-end', { castId: 'live', reason: 'cancel' }); f.snapshot({});
  f.s.encounter.clock = 1050; f.s.events.emit('postupdate');
  assert.equal(view.casts.size, 1, 'A ground burst still owns its short-lived presentation context');
  assert.equal(f.sprites(WRAP, true).length, 0); assert.equal(f.sprites(BODY, true).length, 0);
  assert.equal(f.sprites(DUST, true).length, 1); assert.equal(f.sprites(SPARK, true).length, 3);
  f.s.encounter.clock = 1240; f.s.events.emit('postupdate');
  assert.equal(view.casts.size, 1); assert.equal(f.sprites(SPARK, true).length, 0); assert.equal(f.sprites(DUST, true).length, 1);
  f.s.encounter.clock = 1480; f.s.events.emit('postupdate');
  assert.equal(view.casts.size, 0); assert.equal(f.activeCargo().length, 0);
  assert.equal(f.effects.cargo.size, 0); assert.equal(f.effects.departures.size, 0); view.destroy();
});

console.log('Magnetic cargo checks: ' + passed + ' passed, ' + failed.length + ' failed. Browser operation and visual approval remain separate.');
if (failed.length) process.exitCode = 1;
