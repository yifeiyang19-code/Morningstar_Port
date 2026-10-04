// Event-presentation rehearsal in the real FullPortScene. This deliberately does
// not accept the new chained rush physics/rules: those are not in this checkout.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'artifacts/vfx/speed-events-1004', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, { recursive: true });
if (fs.existsSync(path.join(out, 'checks.json'))) {
  const attemptId = Date.now(); fs.copyFileSync(path.join(out, 'checks.json'), path.join(out, 'previous-attempt-' + attemptId + '.json'));
  for (const image of ['manual-diagonal-warning-live.png', 'manual-diagonal-warning-gray.png', 'manual-phantom-interaction-live.png', 'manual-phantom-interaction-gray.png']) if (fs.existsSync(path.join(out, image))) fs.copyFileSync(path.join(out, image), path.join(out, 'previous-attempt-' + attemptId + '-' + image));
}
const bundled = path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const { chromium } = createRequire(bundled)('playwright');
const names = ['rush-warning', 'rush-dash', 'rush-stop', 'rush-hit', 'rush-end', 'phantom-release', 'phantom-pass-terrain', 'phantom-hit', 'phantom-parried'];
const files = ['tools/check_speed_events_live.cjs', 'src/Scenes/FullPortScene.js', 'src/Systems/vfx/SpeedEventPresentation.js', 'src/Systems/vfx/SpeedPreviewPresentation.js',
  'src/Systems/full-port/FullPortPressure.js', 'src/Systems/full-port/FullPortArsenal.js', 'assets/vfx/skills/scare/manifest.json', 'assets/vfx/skills/slaughter/manifest.json', 'src/Systems/vfx/PhantomInteractionPreview.js', 'assets/vfx/skills/slaughter/interaction/manifest.json', 'src/Systems/vfx/BossVfx.js', 'src/Systems/vfx/MissileWarning.js', 'src/Systems/vfx/ShaftJetSteamPresentation.js', 'src/Systems/vfx/ShaftJetWarningEffects.js', 'src/Systems/vfx/VfxAssetPackage.js'];
const sha = name => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
const report = { status: 'FAIL', started: new Date().toISOString(), checks: [], errors: [], fixtures: [], images: [], events: [],
  scope: 'Real 1920x1080 FullPortScene/COMBAT_ZOOM: normal URL defaults and separate shaftSteamPreview=1 / missileVfxPreview=1 initialization gates, followed by speed event rehearsal on explicit speedPreview=1. Pressure warning remains enabled by default; steam dynamics and the historical missile library are not approved default performance. Rush events are manual presentation fixtures: no new rush action, motion, collision, hit, damage, range or chained-skill acceptance is claimed. Boss coordinates remain its real body; rush payload speed is read from the current unmodified production getter. Phantom uses the real current slaughter action, actual motion and observed releases, then manually emits observation events. Initial actor positioning and isolation of unrelated navigation/skill selection are explicit fixtures; no geometry, damage, energy, velocity parameters, world clock, production source or material contract edits.',
  sourceHashes: Object.fromEntries(files.map(n => [n, sha(n)])), knownGaps: ['New boss-core rush/phantom events have not been merged; native new-event integration remains pending.',
    'Rush event rehearsal does not prove 2600/s,1800 swept travel, damage125/cap250, prediction, walls, learning or Parry interruption rules.',
    'FX remain animation candidates with formal integration and dynamic visual approval false.', 'Phantom contact artwork is delivered and technical-preview-authorized only; manual contact events do not prove real terrain/hit/Parry triggers. Rush-hit/caster-separation slots remain empty.'], outputDirectory: out };
let browser, page;
const write = () => fs.writeFileSync(path.join(out, 'checks.json'), JSON.stringify(report, null, 2));
const wait = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { polling: 'raf', timeout });
const read = () => page.evaluate(() => window.__eventRead());
async function frames(n = 3) { const start = await page.evaluate(() => window.__eventGame.loop.frame); await wait(end => window.__eventGame.loop.frame >= end, start + n); }
async function tap(key) { await page.keyboard.down(key); await frames(3); await page.keyboard.up(key); await frames(2); }
async function step(name, fn) { console.log('RUN ' + name); await fn(); assert.deepEqual(report.errors, []); report.checks.push({ name, status: 'PASS' }); write(); console.log('PASS ' + name); }
async function installRoute() {
  const cachedPhaser = process.env.PHASER_TEST_FILE || path.join(process.env.LOCALAPPDATA, 'Temp/morningstar-phaser-3.80.1.js');
  if (fs.existsSync(cachedPhaser)) {
    const engine = fs.readFileSync(cachedPhaser, 'utf8'); assert(engine.includes('VERSION:"3.80.1"'), 'Cached test engine must be the configured version');
    report.engineTransport = { file: cachedPhaser, sha256: crypto.createHash('sha256').update(engine).digest('hex'), version: '3.80.1', scope: 'Existing exact-version engine cache replaces CDN transport only; game source remains original' };
    await page.route('**/phaser.min.js', route => route.fulfill({ path: cachedPhaser, contentType: 'application/javascript' }));
  }
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch(), source = await response.text(), marker = 'new Phaser.Game(config);';
    assert.equal(source.split(marker).length, 2); await route.fulfill({ response, body: source.replace(marker, 'window.__eventGame=new Phaser.Game(config);') });
  });
}
async function open(preview, extra = '') {
  await page.goto('http://127.0.0.1:8004/?scene=rework&area=underWest&combatLog=1' + (preview ? '&speedPreview=1' : '') + extra, { waitUntil: 'domcontentloaded', timeout: 55000 });
  await wait(preview => { const s = window.__eventGame?.scene.getScene('FullPortScene'); return s?.ready && (!preview || s.speedPreviewPresentation?.ready); }, preview, 55000);
  await page.evaluate(() => {
    window.__eventRead = () => {
      const s = window.__eventGame.scene.getScene('FullPortScene'), v = s.speedPreviewPresentation, e = s.encounter;
      const sprite = o => ({ x: o.x, y: o.y, frame: o.frame?.name, alpha: o.alpha, visible: o.visible, active: o.active, rotation: o.rotation,
        flipX: o.flipX, origin: [o.originX, o.originY], scale: [o.scaleX, o.scaleY], role: o.speedPreviewSource?.role ?? o.phantomInteractionSource?.role });
      const a = e.pressure.arsenal.action;
      return { clock: e.clock, frame: s.game.loop.frame, canvas: [s.game.canvas.width, s.game.canvas.height], zoom: s.cameras.main.zoom,
        overview: s.overviewOpen, inspection: s.inspection, hp: e.hp, result: e.result,
        player: { x: s.player.body.center.x, feet: s.player.body.bottom, vx: s.player.body.velocity.x },
        boss: { x: s.boss.body.center.x, feet: s.boss.body.bottom, vx: s.boss.body.velocity.x, vy: s.boss.body.velocity.y },
        vfx: v?.presentationState() ?? null, sprites: v?.ownedSprites.map(sprite) ?? [],
        phantom: a?.kind === 'slaughter' ? { at: a.at, castId: a.castId, strikes: a.strikes.map(q => ({ index: q.index, sx: q.sx, ex: q.ex,
          feet: q.feet, x: q.mech.x, facing: q.facing, released: q.released, done: q.done, endedAt: q.endedAt })) } : null };
    };
  });
}
async function setup() {
  const data = await page.evaluate(async () => {
    const s = window.__eventGame.scene.getScene('FullPortScene'), e = s.encounter, p = e.pressure, t = s.bossTraversal;
    const { COMBAT_ZOOM } = await import('/src/Systems/CombatView.js');
    t.cancelApproach('initial event-rehearsal fixture'); s.place(s.player, 7000, 7808); s.place(s.boss, 6500, 7808);
    // Isolation only. Real player movement, physics, collision, damage, timers and
    // the real slaughter executor remain unchanged.
    t.update = () => s.boss.setVelocity(0, 0); t.prepareAttack = () => true; t.consumeAttackReady = () => {}; p.selectAttack = () => false;
    s.panel.style.display = 'block';
    window.__eventCast = null; window.__manualEventRows = []; window.__realReleaseRows = [];
    if (Phaser.VERSION !== '3.80.1') throw Error('Wrong runtime engine version');
    return { engineVersion: Phaser.VERSION, canvas: [s.game.canvas.width, s.game.canvas.height], zoom: s.cameras.main.zoom, expectedZoom: COMBAT_ZOOM,
      grounded: t.hasGroundSupport(), blocked: t.blocked(s.boss.body.center.x, s.boss.body.center.y),
      playerX: s.player.body.center.x, bossX: s.boss.body.center.x, feet: s.boss.body.bottom, currentRushGetter: p.rushSpeed,
      existingRushEventModule: !!p.rush, existingNativePhantomEmitter: typeof p.arsenal.phantomEvent === 'function' };
  });
  assert.deepEqual(data.canvas, [1920, 1080]); assert.equal(data.zoom, data.expectedZoom); assert.equal(data.blocked, false);
  report.fixtures.push(data); await page.locator('[data-combat]').click(); await page.evaluate(() => window.__eventGame.scene.getScene('FullPortScene').panel.style.display = 'none'); await frames(5);
}
async function emitRush(kind, segment, vector, castId = 'manual-rush-drill') {
  const data = await page.evaluate(({ kind, segment, vector, castId }) => {
    const s = window.__eventGame.scene.getScene('FullPortScene'), e = s.encounter, b = s.boss.body;
    const base = { castId, segment, count: 3, worldMs: e.clock };
    let data;
    if (kind === 'warning') data = { ...base, x: b.center.x, y: b.bottom, dx: vector[0], dy: vector[1],
      targetX: b.center.x + vector[0] * 500, targetY: b.bottom + vector[1] * 500, warningMs: segment === 1 ? 800 : 350 };
    else if (kind === 'dash') data = { ...base, x: b.center.x, y: b.bottom, dx: vector[0], dy: vector[1], speed: e.pressure.rushSpeed };
    else if (kind === 'stop') data = { ...base, x: b.center.x, y: b.bottom, reason: 'manual-event-drill' };
    else data = { ...base, reason: 'cancel' };
    s.events.emit('rush-' + kind, data); window.__manualEventRows.push({ name: 'rush-' + kind, data }); return data;
  }, { kind, segment, vector, castId });
  report.events.push({ name: 'rush-' + kind, data, source: 'manual-presentation-fixture' }); await frames(2); return data;
}
async function elapsed(from, duration) { await wait(({ from, duration }) => window.__eventRead().clock >= from + duration, { from, duration }, 10000); }
async function pauseFreeze(label) {
  await tap('m'); const before = await read(); assert(before.overview); await frames(14); const after = await read();
  assert.equal(after.clock, before.clock); assert.deepEqual(after.sprites, before.sprites); assert.deepEqual(after.vfx, before.vfx);
  report[label] = { clock: before.clock, owned: before.sprites.length, heldFrames: after.frame - before.frame }; await tap('m');
}
async function screenshot(prefix = 'manual-diagonal-warning') {
  const src = await page.evaluate(() => new Promise(resolve => window.__eventGame.renderer.snapshot(image => resolve(image.src))));
  const normal = path.join(out, prefix + '-live.png'); fs.writeFileSync(normal, Buffer.from(src.split(',')[1], 'base64'));
  const gray = await page.evaluate(async src => {
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0); const data = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < data.data.length; i += 4) { const y = Math.round(.2126 * data.data[i] + .7152 * data.data[i + 1] + .0722 * data.data[i + 2]); data.data[i] = data.data[i + 1] = data.data[i + 2] = y; }
    let visiblePixels = 0; for (let i = 0; i < data.data.length; i += 4) if (data.data[i + 3] > 0 && data.data[i] > 0) visiblePixels++;
    if (c.width !== 1920 || c.height !== 1080 || visiblePixels < 10000) throw Error('Actual renderer snapshot must be a nonblack1920x1080 frame');
    ctx.putImageData(data, 0, 0); return c.toDataURL('image/png');
  }, src);
  const grayPath = path.join(out, prefix + '-gray.png'); fs.writeFileSync(grayPath, Buffer.from(gray.split(',')[1], 'base64'));
  report.images.push({ normal, gray: grayPath, canvas: [1920, 1080], source: 'Original Phaser post-render snapshot; gray only Rec.709 luminance conversion, no overlays or generated artwork', state: await read() });
}
async function frozenWorldScreenshot(prefix) {
  const before = await read(); assert(before.overview, 'Capture retains the real M pause');
  const visible = await page.evaluate(() => {
    const s = window.__eventGame.scene.getScene('FullPortScene');
    if (!s.overviewOpen || !s.overview.visible) throw Error('Expected a visible M overview before temporary capture hiding');
    const original = s.overview.visible; s.overview.setVisible(false); return original;
  });
  try {
    await frames(2); await screenshot(prefix);
    report.images.at(-1).captureVisibility = { overviewHiddenForCapture: true, pauseSource: 'Real M key; overviewOpen stays true', scope: 'Only the full-map display is temporarily hidden; world, actors, timers and presentation remain frozen' };
  } finally {
    await page.evaluate(visible => { window.__eventGame.scene.getScene('FullPortScene').overview.setVisible(visible); }, visible);
  }
  await frames(2); const after = await read(); assert(after.overview);
  assert.equal(after.clock, before.clock); assert.deepEqual(after.sprites, before.sprites); assert.deepEqual(after.vfx, before.vfx);
  assert.equal(await page.evaluate(() => window.__eventGame.scene.getScene('FullPortScene').overview.visible), visible);
  report.frozenWorldCapture = { clock: before.clock, heldFrames: after.frame - before.frame, restoredOverview: visible };
}
(async () => {
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true }); page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(20000); report.consoleMessages = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') report.consoleMessages.push({ type: m.type(), text: m.text() }); }); page.on('pageerror', error => report.errors.push(String(error))); page.on('response', r => { if (r.status() >= 400) report.errors.push(r.status() + ' ' + r.url()); });
    await installRoute(); await open(false);
    await step('normal-URL-does-not-create-or-subscribe-preview', async () => {
      const state = await page.evaluate(names => { const s = window.__eventGame.scene.getScene('FullPortScene'); return { preview: !!s.speedPreviewPresentation,
        steam: !!s.shaftJetPresentation, missile: !!s.vfx, pressureWarning: !!s.shaftJetWarningVfx?.ready, alternateMissileTexture: s.textures.exists('vfx-explosion'), steamOnlyTextures:s.textures.getTextureKeys().filter(k=>k.startsWith('vfx-package:skill.shaft-jet:eruption-')||k==='vfx-package:skill.shaft-jet:generated-nozzle-static'||k==='vfx-package:skill.shaft-jet:generated-nozzle-cool-static'), subscriptions: Object.fromEntries(names.map(n => [n, s.events.listenerCount(n)])), previewTextures: s.textures.getTextureKeys().filter(k => k.startsWith('vfx-package:skills.scare:') || k.startsWith('vfx-package:skills.slaughter:') || k.startsWith('vfx-package:skills.slaughter.interaction:')) }; }, names);
      assert.equal(state.preview, false); assert.equal(state.steam,false); assert.equal(state.missile,false); assert.equal(state.pressureWarning,true); assert.equal(state.alternateMissileTexture,false); assert.equal(state.steamOnlyTextures.length,0); assert.deepEqual(Object.values(state.subscriptions), names.map(() => 0)); assert.equal(state.previewTextures.length, 0); report.normalURL = state;
    });
    await open(false, '&shaftSteamPreview=1');
    await step('explicit-steam-preview-keeps-default-approved-pressure-warning', async () => {
      const state = await page.evaluate(() => { const s = window.__eventGame.scene.getScene('FullPortScene');
        return { steam:!!s.shaftJetPresentation?.ready, pressure:!!s.shaftJetWarningVfx?.ready,
          missile:!!s.vfx, speed:!!s.speedPreviewPresentation, owned:s.shaftJetPresentation?.ownedSprites.length }; });
      assert(state.steam && state.pressure); assert(!state.missile && !state.speed); assert.equal(state.owned,0); report.steamPreviewGate=state;
    });
    await open(false, '&missileVfxPreview=1');
    await step('explicit-old-missile-library-preview-does-not-change-production-skill', async () => {
      const state = await page.evaluate(() => { const s = window.__eventGame.scene.getScene('FullPortScene');
        return { missile:!!s.vfx, texture:s.textures.exists('vfx-explosion'), steam:!!s.shaftJetPresentation,
          speed:!!s.speedPreviewPresentation, effects:s.vfx?.effects.length, warning:!!s.vfx?.warning }; });
      assert(state.missile && state.texture); assert(!state.steam && !state.speed); assert.equal(state.effects,0); assert(!state.warning); report.missileLibraryGate=state;
    });
    await open(true); await setup();
    await step('real-D-moves-player-with-unchanged-physics', async () => {
      const before = await read(); await page.keyboard.down('d'); try { await wait(x => window.__eventRead().player.x > x + 60, before.player.x); } finally { await page.keyboard.up('d'); }
      await frames(4); const after = await read(); assert(after.player.x > before.player.x + 50); report.realD = { before: before.player, after: after.player, clockDelta: after.clock - before.clock };
    });
    await step('manual-first-warning800-and-real-M-freeze', async () => {
      const warning = await emitRush('warning', 1, [Math.sqrt(3) / 2, -.5]); const state = await read(); assert.equal(state.vfx.rushSegment.warningMs, 800);
      assert.equal(state.vfx.rushSegment.warningAt, warning.worldMs); assert(state.vfx.scare.warningSegments > 1); assert.equal(state.vfx.scare.actorFrame, 0);
      await pauseFreeze('warningPause'); await elapsed(warning.worldMs, 800); report.firstWarningElapsed = (await read()).clock - warning.worldMs;
    });
    await step('manual-release-attaches-to-real-body-and-M-freezes-rush', async () => {
      const data = await emitRush('dash', 1, [Math.sqrt(3) / 2, -.5]); let state = await read(); assert.equal(state.vfx.scare.actorFrame, 1);
      assert.equal(state.vfx.rushSegment.releaseAt, data.worldMs); assert.equal(data.speed, report.fixtures[0].currentRushGetter);
      assert(state.sprites.some(s => s.role === 'long-jet')); assert(Math.abs(state.vfx.scare.position.x - state.boss.x) < 1);
      assert(Math.abs(state.vfx.scare.position.y - state.boss.feet) < 1); await pauseFreeze('rushPause');
      report.manualRushMotion = { scope: 'Presentation only: real Boss is stationary in the AI-isolation fixture; no chained-rush physics or speed claim', state };
      await elapsed(data.worldMs, 300); const stopped = await emitRush('stop', 1, [0, 0]); state = await read(); assert.equal(state.vfx.scare.actorFrame, 2);
      assert.equal(state.vfx.rushSegment.stopAt, stopped.worldMs); assert(state.vfx.tails.some(t => t.kind === 'thruster-brake' && t.expiresAt - t.bornAt === 200));
    });
    await step('manual-second-and-third350-left-right-diagonal-segments', async () => {
      await elapsed((await read()).vfx.rushSegment.stopAt, 250);
      for (const [segment, direction] of [[2, [-Math.sqrt(3) / 2, -.5]], [3, [Math.sqrt(3) / 2, -.5]]]) {
        const w = await emitRush('warning', segment, direction), state = await read(); assert.equal(state.vfx.rushSegment.segment, segment); assert.equal(state.vfx.rushSegment.warningMs, 350);
        const warningSprites = state.sprites.filter(s => s.role === 'warning-repeat' || s.role === 'warning-end'); assert(warningSprites.length > 1);
        assert(warningSprites.every(s => s.scale[0] === 25 / 12 && s.scale[1] === 25 / 12));
        assert(warningSprites.every(s => s.flipX === (direction[0] < 0))); assert(warningSprites.every(s => Math.abs(s.rotation) > .4));
        assert(state.sprites.filter(s => s.role === 'actor').every(s => s.rotation === 0));
        if (segment === 3) await screenshot(); await elapsed(w.worldMs, 350); await emitRush('dash', segment, direction);
        const current = await read(); report['segment' + segment] = { warning: w, state: current };
        if (segment === 2) { await elapsed(current.vfx.rushSegment.releaseAt, 300); const stop = await emitRush('stop', segment, [0, 0]); await elapsed(stop.worldMs, 250); }
      }
      assert.equal((await read()).vfx.eventCounts['rush-warning'], 3); assert.equal((await read()).vfx.eventCounts['rush-dash'], 3);
    });
    await step('manual-cancel-end-clears-all-segments-and-tail-objects', async () => {
      assert((await read()).sprites.length > 0); await emitRush('stop', 3, [0, 0]); await emitRush('end', 3, [0, 0]);
      const state = await read(); assert.equal(state.sprites.length, 0); assert.equal(state.vfx.recordCount, 0); assert.equal(state.vfx.tails.length, 0); assert.equal(state.vfx.queuedEvents, 0);
      report.cancelState = state;
    });
    await step('real-slaughter-observed-release-events-follow-real-phantom-motion', async () => {
      const started = await page.evaluate(async () => {
        const s = window.__eventGame.scene.getScene('FullPortScene'), e = s.encounter, a = e.pressure.arsenal;
        const { PHANTOM_TUNING } = await import('/src/Systems/full-port/FullPortArsenal.js');
        const original = a.update, seen = new Set();
        // Observation wrapper calls the real executor exactly once, returning its
        // untouched result. Only already-released real strikes emit the fixture event.
        a.update = function (delta) {
          const result = original.call(this, delta), action = this.action;
          if (action?.kind === 'slaughter') for (const strike of action.strikes) if (strike.released) {
            const id = action.castId + ':' + strike.index; if (seen.has(id)) continue; seen.add(id);
            const data = { castId: action.castId, index: strike.index, unit: strike.index % 2 ? 'green' : 'purple', worldMs: e.clock,
              x: s.boss.body.center.x, y: s.boss.body.center.y, spawnX: strike.sx, spawnY: strike.feet, endX: strike.ex,
              facing: strike.facing, speed: PHANTOM_TUNING.speed };
            s.events.emit('phantom-release', data); window.__realReleaseRows.push(data);
          }
          return result;
        };
        window.__restorePhantomObserver = () => { a.update = original; };
        if (!a.start('slaughter')) throw Error('Actual slaughter start refused'); return { at: a.action.at, castId: a.action.castId, actualSpeed: PHANTOM_TUNING.speed };
      });
      await wait(() => window.__eventRead().vfx.phantoms.some(p => p.phase === 'rush'), null, 12000); await frames(3);
      const before = await read(), rec = before.vfx.phantoms.find(p => p.phase === 'rush'), strike = before.phantom.strikes.find(q => q.index === Number(rec.id.split(':').at(-1)));
      assert(Math.abs(rec.position.x - strike.x) < 1); assert.equal(rec.position.y, strike.feet); await frames(8); const after = await read();
      const same = after.phantom.strikes.find(q => q.index === strike.index); assert(!same.done);
      const measured = (same.x - strike.x) / ((after.clock - before.clock) / 1000); assert(Math.abs(Math.abs(measured) - started.actualSpeed) < .001);
      const emitted = await page.evaluate(() => window.__realReleaseRows); const event = emitted.find(q => q.index === strike.index);
      assert.equal(rec.rushAt, event.worldMs); assert.equal(event.spawnX, strike.sx); assert.equal(event.spawnY, strike.feet);
      assert.notEqual(event.spawnX, event.x, 'Actual screen-edge phantom must not be spawned at caster center');
      report.realPhantom = { started, before, after, measuredSpeed: measured, observedReleaseEvents: emitted,
        scope: 'Untouched real current slaughter movement; only release observation events are manually bridged, not native new-core interface acceptance' };
      const contacts = await page.evaluate(index => {
        const s = window.__eventGame.scene.getScene('FullPortScene'), e = s.encounter;
        const action = e.pressure.arsenal.action, q = action.strikes.find(q => q.index === index);
        const p = s.player.body.center, rects = s.arena.solidRects;
        const rect = rects.map(r => Array.isArray(r) ? [...r] : [r.x,r.y,r.w??r.width,r.h??r.height])
          .filter(r => r.every(Number.isFinite) && r[2] > 0 && r[3] > 0)
          .sort((a,b) => Math.abs(a[1]-q.feet)-Math.abs(b[1]-q.feet))[0];
        if (!rect || !s.speedPreviewPresentation.interactionPreview?.ready) throw Error('Delivered preview or real terrain unavailable');
        const common = { castId: action.castId, index, unit: index % 2 ? 'green' : 'purple', worldMs: e.clock };
        const terrain = { ...common, terrain: rect, x: Math.max(rect[0],Math.min(rect[0]+rect[2],p.x)), y: rect[1]+rect[3]/2 };
        const hit = { ...common, x:p.x, y:p.y, amount:90 }, parry = { ...common, x:p.x, y:p.y };
        s.events.emit('phantom-pass-terrain', terrain); s.events.emit('phantom-hit', hit); s.events.emit('phantom-parried', parry);
        return { terrain, hit, parry, beforeX:q.mech.x, facing:q.facing,
          scope:'Manual material event rehearsal at actual terrain/player coordinates; no claimed terrain traversal, damage or F-Parry success' };
      }, strike.index);
      await frames(2); const contactState = await read();
      const contactPreview = contactState.vfx.interactionPreview;
      assert.equal(contactPreview.ownedSprites,4); assert.equal(contactPreview.recordCount,3);
      assert(contactPreview.interactions.every(i => i.facing === contacts.facing));
      assert(!contactState.phantom.strikes.find(q => q.index === strike.index).done);
      report.manualContactRehearsal={...contacts,state:contactState};
      await tap('m'); await frames(3); await frozenWorldScreenshot('manual-phantom-interaction');
      const frozenContacts = await read(); await frames(14);
      assert.deepEqual((await read()).vfx.interactionPreview.interactions, frozenContacts.vfx.interactionPreview.interactions);
      await tap('m');
      // Wait for an actual endpoint before exercising hard cancellation. An
      // endedAt on one slash must not turn interruption into whole-cast completion.
      await wait(() => window.__eventRead().phantom?.strikes.some(q => Number.isFinite(q.endedAt)), null, 12000);
      await tap('m'); const pausedBeforeCancel = await read(); assert(pausedBeforeCancel.overview); assert(pausedBeforeCancel.sprites.length > 0);
      assert(pausedBeforeCancel.phantom.strikes.some(q => Number.isFinite(q.endedAt)), 'Hard-cancel fixture reached an actual native endpoint');
      await page.evaluate(() => { const s = window.__eventGame.scene.getScene('FullPortScene'); s.encounter.pressure.cancel('event-rehearsal-cancel'); window.__restorePhantomObserver(); });
      await frames(4); const pausedAfterCancel = await read(); assert.equal(pausedAfterCancel.clock, pausedBeforeCancel.clock);
      assert.equal(pausedAfterCancel.sprites.length, 0, 'A true destroyed-source cancellation must clear presentation even while M freezes world time');
      report.realPhantom.pausedHardCancel = { before: pausedBeforeCancel, after: pausedAfterCancel }; await tap('m');
    });
    await step('R-removes-old-objects-and-subscriptions-and-creates-clean-adapter', async () => {
      await emitRush('warning', 1, [1, 0], 'restart-drill'); await emitRush('dash', 1, [1, 0], 'restart-drill');
      await page.evaluate(() => { const s = window.__eventGame.scene.getScene('FullPortScene'); window.__oldEventAdapter = s.speedPreviewPresentation;
        window.__oldEventEncounter = s.encounter; window.__oldEventSprites = [...s.speedPreviewPresentation.ownedSprites]; window.__oldEventCallbacks = [...s.speedPreviewPresentation.listeners]; });
      await tap('r'); await wait(() => { const s = window.__eventGame.scene.getScene('FullPortScene'); return s.ready && s.inspection && s.encounter !== window.__oldEventEncounter && s.speedPreviewPresentation !== window.__oldEventAdapter && s.speedPreviewPresentation?.ready; }, null, 55000); await frames(5);
      const clean = await page.evaluate(() => { const s = window.__eventGame.scene.getScene('FullPortScene'), old = window.__oldEventAdapter;
        return { oldDead: old.dead, oldOwned: old.ownedSprites.length, oldSpriteActive: window.__oldEventSprites.filter(o => o.active).length,
          oldQueue: old.eventQueue.length, oldListeners: old.listeners.length, oldCallbacksStillAttached: window.__oldEventCallbacks.filter(([name, fn]) => s.events.listeners(name).includes(fn)).length,
          newOwned: s.speedPreviewPresentation.ownedSprites.length, state: s.speedPreviewPresentation.presentationState() }; });
      assert(clean.oldDead); for (const key of ['oldOwned', 'oldSpriteActive', 'oldQueue', 'oldListeners', 'oldCallbacksStillAttached', 'newOwned']) assert.equal(clean[key], 0, key);
      assert.equal(clean.state.queuedEvents, 0); assert.equal(clean.state.recordCount, 0); assert.equal(clean.state.phantomReleaseCount, 0); report.restart = clean;
    });
    for (const name of files) assert.equal(sha(name), report.sourceHashes[name], 'Source remained stable: ' + name);
    assert.deepEqual(report.errors, []); assert.deepEqual(report.consoleMessages.filter(m => m.type === 'error'), [], 'No console resource/runtime errors'); report.status = 'PASS-EVENT-REHEARSAL'; console.log(report.status + '; native new-core rule/event integration still pending');
  } catch (error) {
    report.failure = error.stack || String(error); console.error(error); process.exitCode = 1;
    if (page) {
      try { report.failureState = await read(); } catch { report.failurePage = await page.evaluate(() => ({ url: location.href, phaserReady: !!window.Phaser, gameExposed: !!window.__eventGame, scene: window.__eventGame?.scene.keys.FullPortScene ? { ready: window.__eventGame.scene.keys.FullPortScene.ready, status: window.__eventGame.scene.keys.FullPortScene.sys.settings.status, preview: !!window.__eventGame.scene.keys.FullPortScene.speedPreviewPresentation } : null, bootError: document.querySelector('#boot-error')?.textContent })); }
      try { await page.screenshot({ path: path.join(out, 'FAIL.png') }); } catch {}
    }
  } finally { report.finished = new Date().toISOString(); write(); if (browser) await browser.close(); console.log('Evidence: ' + out); }
})();



