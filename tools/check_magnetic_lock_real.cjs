const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), { createRequire } = require('node:module'), { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { chromium } = createRequire(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const base = process.env.VFX_PREVIEW_URL || 'http://127.0.0.1:8004';
const out = path.join(root, 'artifacts/vfx/magnetic-lock-real'); fs.mkdirSync(out, { recursive: true });
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const report = { runId, status: 'FAIL', scope: 'True FullPortMagnetic choose/start/events and actual D/A/M/R inputs; positions and isolated AI are explicit fixtures. No synthetic magnetic events, no geometry, collision, core-clock or trajectory replacement. Dedicated warning art only, not speed/mech/full-skill approval.', checks: [], fixtures: [], errors: [], uncovered: [],
  sourceHashes: Object.fromEntries(['src/Scenes/FullPortScene.js', 'src/Systems/full-port/FullPortMagnetic.js', 'src/Systems/vfx/MagneticPresentation.js', 'src/Systems/vfx/MagneticEffects.js', 'src/Systems/vfx/MagneticLockEffects.js', 'src/Systems/audio/SkillAudioAdapter.js', 'tools/check_magnetic_lock_real.cjs', 'assets/vfx/skills/rail-tether/manifest.json', 'assets/vfx/skills/rail-tether/integration.json'].map(f => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')])) };
(async () => {
 const browser = await chromium.launch({ headless: true, channel: 'msedge' }); let page;
 try {
  page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => report.errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`); });
  await page.route('**/*', async route => {
   const url = new URL(route.request().url()); if (url.origin !== new URL(base).origin) return route.continue();
   let file = path.resolve(root, '.' + decodeURIComponent(url.pathname)); if (file === root) file = path.join(root, 'index.html');
   if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: 'Missing source-snapshot file' });
   let body = fs.readFileSync(file);
   if (file === path.join(root, 'src/main.js')) { const text = body.toString('utf8'), marker = 'new Phaser.Game(config);'; assert.equal(text.split(marker).length, 2); body = text.replace(marker, 'window.__lockGame=new Phaser.Game(config);'); }
   const mime = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
   return route.fulfill({ status: 200, contentType: mime[path.extname(file)] || 'application/octet-stream', body, headers: { 'Cache-Control': 'no-store' } });
  });
  const wait = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout, polling: 'raf' });
  const nextFrames = async n => { const frame = await page.evaluate(() => window.__lockGame.loop.frame); await wait(({ frame, n }) => window.__lockGame.loop.frame >= frame + n, { frame, n }, 5000); };
  async function fresh(config) {
   await page.goto(base + '/?scene=rework&area=cargo'); await wait(() => window.__lockGame?.scene.getScene('FullPortScene')?.ready, null, 60000);
   const fixture = await page.evaluate(async config => {
    const s = window.__lockGame.scene.getScene('FullPortScene'), e = s.encounter, { magneticCandidates } = await import('/src/Systems/full-port/FullPortMagnetic.js');
    s.place(s.player, config.playerX, config.feet); s.place(s.boss, config.bossX, config.bossFeet);
    s.bossTraversal.phasing = false; e.nextAttack = Infinity; e.pressure.selectAttack = () => false; s.bossTraversal.update = () => s.boss.setVelocity(0, 0);
    // Boss is approved to hover. Search only an unoccupied initial hover point if the old fixed point now meets new Cargo geometry.
    const b = s.boss.body, desired = { x: b.center.x, y: b.center.y }, options = [];
    for (let dx = -640; dx <= 640; dx += 64) for (let dy = -512; dy <= 512; dy += 64) {
     const origin = { x: desired.x + dx, y: desired.y + dy };
     if (s.bossTraversal.blocked(origin.x, origin.y)) continue;
     const candidates = magneticCandidates(s, origin, 1200);
     if (candidates.length >= 2) options.push({ ...origin, count: candidates.length, score: dx * dx + dy * dy });
    }
    options.sort((a, b) => a.score - b.score);
    if (!options.length) throw Error('No actual two-crate unoccupied hover fixture near ' + config.label);
    const chosen = options[0]; s.place(s.boss, chosen.x, chosen.y + b.height / 2);
    const candidates = magneticCandidates(s, { ...s.boss.body.center }, 1200);
    window.__lockAudit = { events: [], frames: [], faults: [], fires: [], owned: [], ids: new WeakMap(), serial: 0, maxObjects: 0, angles: [], removedFlashes: [] };
    const a = window.__lockAudit, near = (x, y) => Math.abs(x - y) <= .001, clamp = u => Math.max(0, Math.min(1, u));
    const spriteId = sprite => { if (!a.ids.has(sprite)) a.ids.set(sprite, ++a.serial); return a.ids.get(sprite); };
    const fail = data => a.faults.push({ at: e.clock, ...data });
    const describe = sprite => ({ id: spriteId(sprite), active: !!sprite.active, key: sprite.texture?.key, frame: Number(sprite.frame?.name), x: sprite.x, y: sprite.y, rotation: sprite.rotation, scaleX: sprite.scaleX, scaleY: sprite.scaleY, alpha: sprite.alpha, visible: sprite.visible, depth: sprite.depth, crop: sprite.isCropped ? { x: sprite._crop.x, y: sprite._crop.y, width: sprite._crop.width, height: sprite._crop.height } : null });
    const listener = (event, fn) => { s.events.on(event, fn); a.owned.push([event, fn]); };
    for (const type of ['gather', 'lock', 'fire', 'hit', 'magnetize', 'home', 'demagnetize', 'reflect', 'reflect-hit', 'end']) listener('magnetic-' + type, p => {
     a.events.push({ type, at: e.clock, payload: JSON.parse(JSON.stringify(p)) });
     const view = s.magneticPresentation, warning = view.effects.lockWarnings, record = warning.records.get(p.castId)?.get(p.crateId);
     if (type === 'fire') {
      const f = e.pressure.magnetic.flights.find(f => f.id === p.castId && f.b.id === p.crateId), preceding = [...a.frames].reverse().find(frame => frame.castId === p.castId && frame.crateId === p.crateId && frame.phase === 'lock');
      const body = record?.body.map(describe) || [];
      a.fires.push({ castId: p.castId, crateId: p.crateId, at: e.clock, lockMs: view.casts.get(p.castId)?.crates.get(p.crateId)?.lockMs, corePhase: f?.phase, speed: Math.hypot(f?.vx || 0, f?.vy || 0), phase: record?.phase, fireAt: record?.fireAt, ray: record?.ray, body, previousBodyIds: preceding?.body.map(o => o.id) || [], field: record?.field.length, pulses: record?.pulses.length });
      if (record?.phase !== 'flash' || f?.phase !== 'shot' || !near(record.fireAt, e.clock) || !body.length || record.field.length || record.pulses.length) fail({ error: 'fire must already be real shot and simultaneous texture flash', crateId: p.crateId });
      if (body.some(o => !o.key.endsWith(':lock-line-flash')) || !near(record?.ray.x, p.x) || !near(record?.ray.y, p.y)) fail({ error: 'fire geometry/texture', crateId: p.crateId });
      if (preceding && body.length === preceding.body.length && body.some((o, i) => o.id !== preceding.body[i].id)) fail({ error: 'flash did not reuse native body sprites' });
     }
     if (type === 'end') {
      if ([...warning.records.get(p.castId)?.values() || []].some(r => r.phase !== 'flash')) fail({ error: 'end leaves un-fired warning' });
      for (const crate of view.casts.get(p.castId)?.crates.values() || []) if (crate.mode === 'shot') {
       const b = s.crateSprites.find(b => b.id === crate.crateId), purple = view.effects.cargo.get(p.castId)?.get(crate.crateId);
       if (view.effects.supported(b) && !purple?.wrap?.active) fail({ error: 'end prematurely cleared shot purple', crateId: crate.crateId });
      }
     }
    });
    const audit = () => {
     const view = s.magneticPresentation, w = view.effects.lockWarnings;
     let activeCount = 0;
     for (const c of view.casts.values()) activeCount += c.objects.filter(o => o.active).length;
     a.maxObjects = Math.max(a.maxObjects, activeCount);
     for (const [castId, records] of w.records) for (const record of records.values()) {
      const c = view.casts.get(castId), crate = c?.crates.get(record.crateId), ray = record.ray;
      const snap = { at: e.clock, castId, crateId: record.crateId, phase: record.phase, lockAt: crate?.lockAt, lockMs: crate?.lockMs, crate: crate ? { x: crate.x, y: crate.y, targetX: crate.targetX, targetY: crate.targetY, mode: crate.mode } : null, ray: { ...ray }, body: record.body.map(describe), field: record.field.map(describe), pulses: record.pulses.map(describe) };
      a.frames.push(snap);
      if (record.phase === 'lock') {
       if (crate?.mode !== 'lock' || !near(ray.x, crate.x) || !near(ray.y, crate.y) || !near(ray.targetX, crate.targetX) || !near(ray.targetY, crate.targetY) || !near(ray.length, Math.hypot(crate.targetX - crate.x, crate.targetY - crate.y))) fail({ error: 'stale source/target/length', castId, crateId: record.crateId });
       const angle = Math.atan2(ray.dy, ray.dx); a.angles.push(angle);
       const age = Math.max(0, e.clock - crate.lockAt), u = clamp(age / crate.lockMs), finalAge = Math.max(0, age - Math.max(0, crate.lockMs - 200));
       const expected = Math.ceil(ray.length / 250), frames = [Math.floor(age / 100) % 4, Math.floor((age + finalAge * 80 / 50) / 80) % 8];
       if (record.body.length !== expected || record.field.length !== expected || record.pulses.length !== 2 || crate.lockMs < 400 || crate.lockMs > 600) fail({ error: 'native tile count, two pulses or actual lock window' });
       for (const [layer, list] of [[0, snap.body], [1, snap.field]]) for (const [i, sprite] of list.entries()) {
        const position = i * 250 + 125, width = Math.min(120, (ray.length - i * 250) / (25 / 12));
        if (!near(sprite.x, ray.x + ray.dx * position) || !near(sprite.y, ray.y + ray.dy * position) || !near(sprite.rotation, ray.rotation) || sprite.scaleX !== 25 / 12 || sprite.scaleY !== 25 / 12 || !near(sprite.crop?.width, width) || sprite.frame !== frames[layer]) fail({ error: 'tile position, crop, fixed scale or frame', castId, crateId: record.crateId, layer, index: i, sprite });
       }
       if (snap.field.some(sprite => !near(sprite.alpha, 1 - .65 * clamp(finalAge / 200)))) fail({ error: 'field fade does not use actual progress' });
       for (let i = 0; i < 2; i++) {
        const fraction = i ? (Math.pow(u, 1.4) + .5) % 1 : Math.pow(u, 1.4), sprite = snap.pulses[i], distance = fraction * ray.length;
        if (!sprite || !near(sprite.x, ray.x + ray.dx * distance) || !near(sprite.y, ray.y + ray.dy * distance) || sprite.scaleX !== 25 / 12 || sprite.scaleY !== 25 / 12 || !sprite.visible) fail({ error: 'real-progress pulse position' });
       }
      } else if (record.phase === 'flash') {
       const age = e.clock - record.fireAt;
       if (age >= 50 || record.field.length || record.pulses.length || snap.body.some(o => !o.key.endsWith(':lock-line-flash'))) fail({ error: 'flash not bounded to 50ms or wrong layers' });
      }
     }
     for (const fire of a.fires) if (e.clock - fire.at >= 50 && !a.removedFlashes.some(f => f.castId === fire.castId && f.crateId === fire.crateId)) {
      const remaining = w.records.get(fire.castId)?.get(fire.crateId);
      if (remaining?.phase === 'flash') fail({ error: 'flash survives its actual 50ms deadline', crateId: fire.crateId });
      a.removedFlashes.push({ castId: fire.castId, crateId: fire.crateId, firstObservedGoneAt: e.clock, age: e.clock - fire.at });
     }
    };
    listener('postupdate', audit); s.events.once('shutdown', () => { for (const [event, fn] of a.owned) s.events.off(event, fn); });
    return { label: config.label, player: { x: s.player.body.center.x, feet: s.player.body.bottom }, boss: { x: s.boss.body.center.x, feet: s.boss.body.bottom }, bossBody: [b.width, b.height], selectedFromActualNearbyCrates: candidates.map(c => ({ id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, texture: c.sprite.texture.key })), inspectedPlacement: true };
   }, config);
   await page.locator('[data-combat]').click(); await page.evaluate(() => window.__lockGame.scene.getScene('FullPortScene').panel.style.display = 'none');
   report.fixtures.push(fixture); return fixture;
  }
  async function start() { return page.evaluate(() => { const s = window.__lockGame.scene.getScene('FullPortScene'), m = s.encounter.pressure.magnetic; m.readyAt = 0; if (!m.choose() || !m.start()) throw Error('Real magnetic choose/start refused this fixture'); return { castId: m.action.id, at: m.action.at, count: m.action.entries.length, lockMs: m.action.lockMs }; }); }
  const state = () => page.evaluate(() => { const s = window.__lockGame.scene.getScene('FullPortScene'), v = s.magneticPresentation, warning = v.effects.lockWarnings; return { clock: s.encounter.clock, overview: s.overviewOpen, player: { x: s.player.body.center.x, y: s.player.body.center.y }, core: s.encounter.pressure.magnetic.presentationState(), ready: warning.ready, lines: [...warning.records].flatMap(([castId, map]) => [...map.values()].map(r => ({ castId, crateId: r.crateId, phase: r.phase, ray: r.ray, body: r.body.map(o => ({ x: o.x, y: o.y, frame: Number(o.frame.name), crop: { width: o._crop.width }, active: o.active })), field: r.field.map(o => ({ frame: Number(o.frame.name), alpha: o.alpha, active: o.active })), pulses: r.pulses.map(o => ({ x: o.x, y: o.y, active: o.active })) }))), audit: { ...window.__lockAudit, ids: undefined, owned: undefined }, textures: s.textures.getTextureKeys().filter(k => k.startsWith('vfx-package:skill.rail-tether:')), canvas: [s.scale.width, s.scale.height], zoom: s.cameras.main.zoom }; });
  async function mapKey(open) { await page.keyboard.up('m'); await nextFrames(2); await page.keyboard.down('m'); try { await wait(open => window.__lockGame.scene.getScene('FullPortScene').overviewOpen === open, open, 5000); } finally { await page.keyboard.up('m'); } await nextFrames(2); }
  const west = { label: 'west G approach / actual nearby movable Cargo crates', playerX: 3280, feet: 6272, bossX: 3800, bossFeet: 5980 };
  await fresh(west); report.primaryCast = await start(); assert(report.primaryCast.count >= 2);
  await wait(() => [...window.__lockGame.scene.getScene('FullPortScene').magneticPresentation.effects.lockWarnings.records.values()].some(m => [...m.values()].some(r => r.phase === 'lock')));
  const beginning = await state(); assert(beginning.ready); assert.deepEqual(beginning.canvas, [1920, 1080]); assert.equal(beginning.zoom, .48);
  assert.equal(beginning.textures.length, 19); assert(!beginning.textures.some(k => /rail-launch|magnetic-lock:|player-magnetic/.test(k)));
  const oldX = beginning.player.x; await page.keyboard.down('d'); try { await nextFrames(6); } finally { await page.keyboard.up('d'); } const movedD = await state(); assert(movedD.player.x > oldX + 5);
  await page.keyboard.down('a'); try { await nextFrames(5); } finally { await page.keyboard.up('a'); } const movedA = await state(); assert(movedA.player.x < movedD.player.x - 5);
  report.checks.push({ name: 'true lock events, approved nineteen-sheet gate and actual D/A move target', count: report.primaryCast.count, heldRenderingFrames: {d:6,a:5}, movementD: movedD.player.x - oldX, movementA: movedA.player.x - movedD.player.x });
  await wait(() => [...window.__lockGame.scene.getScene('FullPortScene').magneticPresentation.effects.lockWarnings.records.values()].some(m => [...m.values()].some(r => r.phase === 'lock')));
  await mapKey(true); const paused = await state(); assert(paused.lines.some(l => l.phase === 'lock')); await page.waitForTimeout(300); const frozen = await state(); assert.equal(frozen.clock, paused.clock); assert.deepEqual(frozen.core, paused.core); assert.deepEqual(frozen.lines, paused.lines);
  report.checks.push({ name: 'actual M freezes core clock, crate states, line frames and both pulses', clock: paused.clock }); await mapKey(false);
  const image = await page.evaluate(() => new Promise(resolve => window.__lockGame.renderer.snapshot(img => resolve(img.src))));
  const warningFile = path.join(out, 'warning-' + runId + '.png'); fs.writeFileSync(warningFile, Buffer.from(image.split(',')[1], 'base64')); report.warningScreenshot = warningFile;
  const py = path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
  const grayFile = warningFile.replace('.png', '-gray.png');
  const grayscale = spawnSync(py, ['-c', 'from PIL import Image\nimport sys\nim=Image.open(sys.argv[1]).convert("RGB")\nim.convert("L",(0.2126,0.7152,0.0722,0)).save(sys.argv[2])', warningFile, grayFile], { encoding: 'utf8' }); assert.equal(grayscale.status, 0, grayscale.stderr); report.grayScreenshot = grayFile;
  await wait(() => window.__lockAudit.events.some(e => e.type === 'end' && e.payload.reason === 'complete')); await nextFrames(5);
  const complete = await state(); assert.deepEqual(complete.audit.faults, []); assert(complete.audit.fires.length >= 2); assert.equal(complete.audit.fires.length, report.primaryCast.count); assert(complete.audit.fires.every(f => f.corePhase === 'shot' && f.phase === 'flash' && f.fireAt === f.at));
  for (const fire of complete.audit.fires) { const lock = complete.audit.events.find(e => e.type === 'lock' && e.payload.crateId === fire.crateId); assert(fire.at - lock.at >= lock.payload.lockMs && fire.at - lock.at < lock.payload.lockMs + 51); }
  assert.equal(complete.audit.removedFlashes.length, complete.audit.fires.length); assert.equal(complete.lines.length, 0); report.primary = complete;
  report.checks.push({ name: 'live orbiting crates/targets retain exact tile geometry, body4/field8/pulse samples and simultaneous body-reuse50ms flash', sampledFrames: complete.audit.frames.length, fired: complete.audit.fires.length, lockWindows: [...new Set(complete.audit.events.filter(e => e.type === 'lock').map(e => e.payload.lockMs))], maxVfxObjects: complete.audit.maxObjects });
  report.checks.push({ name: 'real complete clears warnings and audits each released purple lifetime without changing fire time' });
  // Extra legal starting fixtures only; movement/geometry remains the real formal scene.
  for (const config of [{ label: 'R2 aisle', playerX: 4920, feet: 5376, bossX: 5600, bossFeet: 5150 }, { label: 'R3 west aisle', playerX: 4770, feet: 4992, bossX: 4200, bossFeet: 4780 }]) {
   await fresh(config); const cast = await start();
   if (config.label === 'R2 aisle') {
    // Choose a real lock frame inside the unchanged follow camera. Never move crates or change camera framing for this capture.
    const visibleLock = await wait(() => {
     const s = window.__lockGame.scene.getScene('FullPortScene'), camera = s.cameras.main, v = camera.worldView;
     return [...s.magneticPresentation.effects.lockWarnings.records.values()].some(map => [...map.values()].some(r => {
      if (r.phase !== 'lock') return false;
      const crate = r.context.crates.get(r.crateId), b = s.crateSprites.find(b => b.id === r.crateId), age = s.encounter.clock - crate.lockAt;
      const x = (r.ray.x - v.x) * camera.zoom, y = (r.ray.y - v.y) * camera.zoom, hw = b.w * camera.zoom / 2, hh = b.h * camera.zoom / 2;
      return age >= 120 && age <= 450 && x - hw > 120 && x + hw < 1800 && y - hh > 220 && y + hh < 900;
     }));
    }, null, 6000).then(() => true).catch(() => false);
    if (visibleLock) {
     const captured = await page.evaluate(() => new Promise(resolve => {
      const s = window.__lockGame.scene.getScene('FullPortScene'), camera = s.cameras.main, v = camera.worldView;
      const records = [...s.magneticPresentation.effects.lockWarnings.records.values()].flatMap(map => [...map.values()]);
      const locks = records.filter(r => r.phase === 'lock').map(r => ({ crateId: r.crateId, ray: r.ray, age: s.encounter.clock - r.context.crates.get(r.crateId).lockAt, sourceCanvas: { x: (r.ray.x-v.x)*camera.zoom, y: (r.ray.y-v.y)*camera.zoom }, bodyFrames: r.body.map(o=>Number(o.frame.name)), fieldFrames: r.field.map(o=>Number(o.frame.name)), pulses: r.pulses.map(o=>({x:o.x,y:o.y})) }));
      window.__lockGame.renderer.snapshot(img => resolve({ image: img.src, at: s.encounter.clock, locks, zoom: camera.zoom, worldView: {x:v.x,y:v.y,width:v.width,height:v.height} }));
     }));
     const file = path.join(out, 'warning-R2-' + runId + '.png'), gray = file.replace('.png','-gray.png');
     fs.writeFileSync(file, Buffer.from(captured.image.split(',')[1],'base64'));
     const converted = spawnSync(py, ['-c', 'from PIL import Image\nimport sys\nim=Image.open(sys.argv[1]).convert("RGB")\nim.convert("L",(0.2126,0.7152,0.0722,0)).save(sys.argv[2])', file, gray], {encoding:'utf8'}); assert.equal(converted.status,0,converted.stderr);
     const {image, ...metadata} = captured; report.supplementalWarning = {fixture:config.label, screenshot:file,grayScreenshot:gray,...metadata};
    } else report.uncovered.push('R2 source-box-complete warning screenshot: no legal complete lock frame inside unchanged follow camera');
   }
   await wait(() => window.__lockAudit.events.some(e => e.type === 'end')); await nextFrames(4); const sampled = await state(); assert.deepEqual(sampled.audit.faults, []); report.fixtures.at(-1).cast = cast; report.fixtures.at(-1).samples = sampled.audit;
  }
  const allFrames = [report.primary.audit.frames, ...report.fixtures.map(f => f.samples?.frames || [])].flat().filter(f => f.phase === 'lock');
  const coverage = { horizontal: allFrames.some(f => Math.abs(f.ray.dy) < .2), diagonal: allFrames.some(f => Math.abs(f.ray.dy) >= .2 && Math.abs(f.ray.dy) <= .95), nearVertical: allFrames.some(f => Math.abs(f.ray.dx) < .15), right: allFrames.some(f => f.ray.dx > .1), left: allFrames.some(f => f.ray.dx < -.1) };
  report.angleCoverage = coverage; for (const [key, covered] of Object.entries(coverage)) if (!covered) report.uncovered.push('Real angle fixture not observed: ' + key);
  report.checks.push({ name: 'real-angle source and target sampling across legal unchanged-map fixtures', coverage, samples: allFrames.length });
  await fresh(west); const cancellingCast = await start(); await wait(() => window.__lockAudit.events.some(e => e.type === 'lock')); await page.keyboard.down('a'); try { await wait(() => window.__lockGame.scene.getScene('FullPortScene').player.body.center.x < 3210); } finally { await page.keyboard.up('a'); }
  await wait(() => window.__lockAudit.events.some(e => e.type === 'end' && e.payload.reason === 'cancel')); await nextFrames(4); const cancelled = await state(); assert.equal(cancelled.lines.length, 0); assert.deepEqual(cancelled.audit.faults, []); report.cancelled = cancelled;
  report.checks.push({ name: 'actual A crossing Cargo boundary cancels and clears un-fired warnings', cast: cancellingCast, firesBeforeCancel: cancelled.audit.fires.length });
  await fresh(west); await start(); await wait(() => [...window.__lockGame.scene.getScene('FullPortScene').magneticPresentation.effects.lockWarnings.records.values()].some(m => m.size));
  await page.evaluate(() => {
   const s = window.__lockGame.scene.getScene('FullPortScene'); window.__oldLockScene = s; window.__oldLockView = s.magneticPresentation; window.__oldSkillAudio = s.skillAudio || null;
   // Preserve function identities before shutdown clears the audio handler map.
   window.__oldVfxHandlers = [...s.magneticPresentation.handlers];
   window.__oldAudioHandlers = [...s.skillAudio?.handlers || []].filter(([event]) => s.magneticPresentation.handlers.has(event));
   window.__oldLineObjects = [...s.magneticPresentation.effects.lockWarnings.records.values()].flatMap(m => [...m.values()].flatMap(r => [...r.body, ...r.field, ...r.pulses]));
  });
  await page.keyboard.down('r'); try { await wait(() => window.__oldLockView.dead, null, 5000); } finally { await page.keyboard.up('r'); }
  await wait(() => { const s = window.__lockGame.scene.getScene('FullPortScene'); return s.ready && s.inspection; }, null, 60000);
  const reset = await page.evaluate(() => {
   const s = window.__lockGame.scene.getScene('FullPortScene'), view = s.magneticPresentation, audio = s.skillAudio;
   const identityCount = (emitter, event, fn) => fn ? emitter.listeners(event).filter(listener => listener === fn).length : 0;
   const oldIdentities = pairs => pairs.map(([event, fn]) => ({event, oldScene:identityCount(window.__oldLockScene.events,event,fn), newScene:identityCount(s.events,event,fn)}));
   return {
    oldDead: window.__oldLockView.dead, oldRecords: window.__oldLockView.effects.lockWarnings.records.size, oldActive: window.__oldLineObjects.filter(o => o.active).length, oldCount: window.__oldLineObjects.length,
    oldAudioPresent: !!window.__oldSkillAudio, oldAudioDestroyed: window.__oldSkillAudio?.destroyed ?? null,
    oldVfxHandlers: oldIdentities(window.__oldVfxHandlers), oldAudioHandlers: oldIdentities(window.__oldAudioHandlers),
    newRecords: view.effects.lockWarnings.records.size, newCasts: view.casts.size,
    handlers: [...view.handlers].map(([event, vfx]) => {
     const audioHandler = audio?.handlers.get(event), audioExpected = audioHandler ? 1 : 0;
     return {event, vfx:identityCount(s.events,event,vfx), audio:identityCount(s.events,event,audioHandler), audioExpected, distinct:!audioHandler || audioHandler!==vfx, total:s.events.listenerCount(event), expectedTotal:1+audioExpected};
    }), core: s.encounter.pressure.magnetic.presentationState()
   };
  });
  assert(reset.oldCount > 0 && reset.oldDead); assert.equal(reset.oldRecords, 0); assert.equal(reset.oldActive, 0); assert.equal(reset.newRecords, 0); assert.equal(reset.newCasts, 0);
  assert.equal(reset.oldVfxHandlers.length,10); assert(reset.oldVfxHandlers.every(h=>h.oldScene===0 && h.newScene===0));
  if(reset.oldAudioPresent) { assert.equal(reset.oldAudioDestroyed,true); assert.equal(reset.oldAudioHandlers.length,10); }
  assert(reset.oldAudioHandlers.every(h=>h.oldScene===0 && h.newScene===0));
  assert.equal(reset.handlers.length,10); assert(reset.handlers.every(h=>h.vfx===1 && h.audio===h.audioExpected && h.distinct && h.total===h.expectedTotal));
  assert.deepEqual(reset.core.crates, []); report.reset = reset;
  report.checks.push({ name: 'actual R destroys line sprites/records, removes old VFX/audio function identities and recreates each handler exactly once', lineObjectsDestroyed: reset.oldCount, magneticEvents:reset.handlers.length, expectedListenersPerEvent:reset.handlers.map(h=>h.expectedTotal) });
  assert.deepEqual(report.errors, []); report.status = 'PASS'; console.log('PASS magnetic lock real: ' + report.checks.length + ' checks; real choose/start/D/A/M/R; angles ' + JSON.stringify(report.angleCoverage));
 } catch (error) {
  report.failure = error.stack || String(error); if (page) { try { report.failureState = await page.evaluate(() => ({ audit: { ...window.__lockAudit, ids: undefined, owned: undefined }, s: (() => { const s = window.__lockGame?.scene.getScene('FullPortScene'); return s ? { clock: s.encounter.clock, player: { x: s.player.body.center.x, y: s.player.body.center.y }, canAttack: s.encounter.canBossAttack(), core: s.encounter.pressure.magnetic.presentationState() } : null; })() })); } catch {} try { await page.screenshot({ path: path.join(out, 'FAIL-' + runId + '.png') }); } catch {} }
  throw error;
 } finally { fs.writeFileSync(path.join(out, 'checks-' + runId + '.json'), JSON.stringify(report, null, 2)); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });