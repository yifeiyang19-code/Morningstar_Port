const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const bundle = path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const { chromium } = createRequire(bundle)('playwright');
const out = path.resolve(__dirname, '../artifacts/audio');
const prefix = process.env.AUDIO_PHASE_EVIDENCE_PREFIX || 'phase-fixture-1004-';
assert.match(prefix, /^[a-zA-Z0-9-]+$/, 'local phase evidence prefix');
const scope = 'energy-speed fixture; actual Phaser and keyboard, not normal 12-minute balance/traversal or console coverage';
const url = 'http://127.0.0.1:8010/?scene=rework&combatLog=1&audioReview=1&debug=1&debugEnergySeconds=60';
const reportFile = path.join(out, prefix + 'runtime-check.json');
const liveJson = path.join(out, prefix + 'audio-core-live.json');
const liveVideo = path.join(out, prefix + 'audio-core-live.webm');
const result = { date: '2026-10-04', scope, url, query: new URL(url).search,
  fixture: { debug: true, debugEnergySeconds: 60, ordinaryPrimaryEnergySeconds: 720 },
  inputs: [], errors: [], status: 'FAIL' };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const file of [reportFile, liveJson, liveVideo]) assert(!fs.existsSync(file), `new evidence must not overwrite an earlier run: ${file}`);
  let browser, page, recordingStarted = false, recordingStopped = false;
  const downloadTasks = [], downloadedNames = [], downloadEvents = new Set();
  const read = () => page.evaluate(() => window.__audioPhaseFixture.read());
  const alive = state => assert(!state.result && state.hp > 0, 'natural combat ended before the requested phase evidence; keep FAIL without changing HP');
  const tapF = async label => {
    result.inputs.push({ action: 'F down/up', label, wallMs: Date.now() });
    await page.keyboard.down('f');
    try { await page.waitForTimeout(50); } finally { await page.keyboard.up('f'); }
    await page.waitForTimeout(150);
  };
  const stopRecording = async () => {
    if (!recordingStarted || recordingStopped || !page) return;
    const state = await page.evaluate(() => window.__audioGame?.scene.getScene('FullPortScene')?.audioReview?.recorder?.state);
    if (state === 'recording') {
      await page.locator('[data-record]').click();
      await page.waitForFunction(() => document.querySelectorAll('a[download="audio-core-live.webm"],a[download="audio-core-live.json"]').length === 2,
        null, { timeout: 20000 });
    }
    // DOM links can appear before Playwright delivers either download event.
    // Do not close the browser or mark recording saved until both arrive.
    const deadline = Date.now() + 20000;
    while (downloadEvents.size < 2) {
      assert(Date.now() < deadline, 'both recording download events must arrive before closing the browser');
      await page.waitForTimeout(100);
    }
    await Promise.all(downloadTasks);
    recordingStopped = true;
  };
  try {
    browser = await chromium.launch({ headless: true, channel: 'msedge' });
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('download', download => {
      const name = download.suggestedFilename();
      downloadEvents.add(name);
      const task = (async () => {
        assert(['audio-core-live.webm', 'audio-core-live.json'].includes(name), `only new review recordings are expected: ${name}`);
        const target = path.join(out, prefix + name);
        assert(!fs.existsSync(target), `recording cannot overwrite earlier evidence: ${target}`);
        await download.saveAs(target); downloadedNames.push(prefix + name);
      })();
      // Retain failures for the final awaited gate without an unhandled rejection.
      task.catch(() => {}); downloadTasks.push(task);
    });
    // Expose the existing game for read-only observation; gameplay config stays intact.
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch(), body = await response.text();
      assert(body.includes('new Phaser.Game(config);'), 'existing Phaser entry point');
      await route.fulfill({ response, body: body.replace('new Phaser.Game(config);', 'window.__audioGame=new Phaser.Game(config);') });
    });
    if (process.env.AUDIO_PHASER_CACHE) {
      const body = fs.readFileSync(process.env.AUDIO_PHASER_CACHE, 'utf8');
      assert(body.includes('3.80.1'), 'optional Phaser cache matches the pinned engine');
      await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js', route => route.fulfill({ status: 200, contentType: 'text/javascript', body }));
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__audioGame?.scene.getScene('FullPortScene')?.ready,
      null, { timeout: 90000 });
    await page.evaluate(() => {
      const scene = window.__audioGame.scene.getScene('FullPortScene');
      const observer = window.__audioPhaseFixture = { history: [], inputs: [], maxMusicUpdateDeltaMs: 0 };
      observer.read = () => {
        const e = scene.encounter, ambience = scene.regionAmbience;
        return { frame: scene.game.loop.frame, wallMs: performance.now(), ready: scene.ready,
          inspection: scene.inspection, overview: scene.overviewOpen, result: e.result, hp: e.hp,
          clock: e.clock, energy: { debug: e.debugEnergy, primaryMs: e.energy.primaryMs,
            phase: e.energy.phase, remaining: e.energy.remaining, elapsed: e.energy.elapsed,
            drainMultiplier: e.energy.drainMultiplier },
          parry: { start: Number.isFinite(e.parryStart) ? e.parryStart : null, until: e.parryUntil,
            pending: e.parryPending, ready: e.parryReady, count: e.parries, fDown: e.keyF.isDown },
          audio: scene.audioSystem.state, bgm: scene.bgm.snapshot(),
          fallbackChecked: document.querySelector('input[data-bgm-crossfade]')?.checked ?? null,
          environment: { region: ambience.region, missing: ambience.missing, slots: [...ambience.voices.keys()] } };
      };
      observer.listener = () => {
        const row = observer.read(), previous = observer.history.at(-1);
        row.musicUpdateDeltaMs = previous ? Math.max(0, row.audio.elapsedMs - previous.audio.elapsedMs) : 0;
        if (row.bgm.started && !row.audio.paused) observer.maxMusicUpdateDeltaMs = Math.max(observer.maxMusicUpdateDeltaMs, row.musicUpdateDeltaMs);
        observer.history.push(row);
      };
      // Read-only postupdate snapshots and passive key observations; no mixer wrapper.
      scene.events.on('postupdate', observer.listener);
      for (const type of ['keydown', 'keyup']) document.addEventListener(type, event => {
        if (!['KeyF', 'KeyM', 'KeyA', 'KeyD', 'Space'].includes(event.code)) return;
        observer.inputs.push({ type, key: event.key, code: event.code, repeat: event.repeat,
          wallMs: performance.now(), focus: document.activeElement?.tagName });
      }, { passive: true });
      observer.listener();
    });
    result.exploration = await read();
    assert.equal(result.exploration.energy.debug, true, 'formal debug query was activated');
    assert.equal(result.exploration.energy.primaryMs, 60000, 'energy fixture is 60 seconds');
    assert(result.exploration.inspection, 'start from the existing inspection state');
    assert(!result.exploration.audio.voices.some(voice => voice.bus === 'music'), 'precombat has no music');
    assert(result.exploration.audio.voices.every(voice => voice.bus === 'ambience'), 'precombat only has ambience');
    assert.equal(result.exploration.fallbackChecked, false);
    assert.equal(result.exploration.bgm.completeSongCrossfade, false);

    await page.locator('canvas').click({ position: { x: 1000, y: 500 } });
    await page.locator('[data-record]').click();
    await page.waitForFunction(() => window.__audioGame.scene.getScene('FullPortScene').audioReview?.recorder?.state === 'recording',
      null, { timeout: 15000 });
    recordingStarted = true;
    result.inputs.push({ action: 'canvas focus / review record / enter combat', wallMs: Date.now() });
    await page.locator('[data-combat]').click();
    await page.locator('canvas').click({ position: { x: 1000, y: 500 } });
    await page.waitForFunction(() => {
      const s = window.__audioGame.scene.getScene('FullPortScene');
      return s.encounter.result || (!s.inspection && s.bgm.snapshot().state === 'phase1' && s.audioSystem.state.voices.some(voice => voice.bus === 'music'));
    }, null, { timeout: 15000 });
    result.combatStart = await read(); alive(result.combatStart);
    assert.equal(result.combatStart.bgm.state, 'phase1');
    await page.waitForFunction(() => {
      const s = window.__audioGame.scene.getScene('FullPortScene'), audio = s.audioSystem.state;
      return s.encounter.result || (audio.duckGain < 0.51 && audio.voices.some(voice => voice.bus === 'warning'));
    }, null, { timeout: 25000 });
    result.warning = await read(); alive(result.warning);
    assert(result.warning.audio.voices.some(voice => voice.bus === 'warning'), 'an actual natural warning voice is active');
    assert(Math.abs(20 * Math.log10(result.warning.audio.duckGain) + 6) < 0.0001, 'natural warning ducks by six dB');

    const beforeF = result.warning.parry.start ?? -1e9;
    await tapF('first natural-warning defensive tap');
    await page.waitForFunction(previous => window.__audioPhaseFixture.history.some(row => row.parry.start !== null && row.parry.start > previous),
      beforeF, { timeout: 5000 });
    result.fInput = await read(); alive(result.fInput);
    await page.locator('canvas').click({ position: { x: 1000, y: 500 } });
    await page.keyboard.press('m'); result.inputs.push({ action: 'M pause', wallMs: Date.now() });
    await page.waitForFunction(() => {
      const s = window.__audioGame.scene.getScene('FullPortScene'); return s.overviewOpen && s.audioSystem.paused;
    }, null, { timeout: 10000 });
    result.paused = await read();
    await page.waitForTimeout(350);
    const held = await read();
    for (const field of ['elapsedMs', 'worldElapsedMs']) assert.equal(held.audio[field], result.paused.audio[field], `M freezes ${field}`);
    assert.equal(held.bgm.positionMs, result.paused.bgm.positionMs, 'M freezes musical transport');
    assert.equal(held.clock, result.paused.clock, 'M freezes combat time');
    assert.equal(held.energy.remaining, result.paused.energy.remaining, 'M freezes fixture energy');
    assert(held.audio.voices.every(voice => voice.paused), 'M holds all actual mixer voices');
    await page.locator('canvas').click({ position: { x: 1000, y: 500 } });
    await page.keyboard.press('m'); result.inputs.push({ action: 'M resume', wallMs: Date.now() });
    await page.waitForFunction(previous => {
      const s = window.__audioGame.scene.getScene('FullPortScene'), a = s.audioSystem.state, b = s.bgm.snapshot();
      return !s.overviewOpen && !a.paused && a.elapsedMs > previous.ui + 30 &&
        a.worldElapsedMs > previous.world + 30 && b.positionMs > previous.music + 30;
    }, { ui: result.paused.audio.elapsedMs, world: result.paused.audio.worldElapsedMs, music: result.paused.bgm.positionMs }, { timeout: 15000 });
    result.resumed = await read(); alive(result.resumed);
    await page.locator('canvas').click({ position: { x: 1000, y: 500 } });

    // Move and jump through actual input to avoid standing in repeated attack lanes.
    // This is a second real-player attempt; HP, energy and attacks stay untouched.
    const deadline = Date.now() + 180000;
    let moveKey = 'd', nextTurnAt = Date.now() + 1500, nextJumpAt = Date.now();
    await page.keyboard.down(moveKey); result.inputs.push({ action: 'D move', wallMs: Date.now() });
    while (true) {
      const state = await read(); alive(state);
      const transitions = state.bgm.transitions || [];
      if (transitions.some(row => row.from === 'phase1' && row.to === 'phase2') &&
          transitions.some(row => row.from === 'phase2' && row.to === 'phase3') &&
          state.audio.voices.some(voice => voice.key === 'boss_machine_bed_phase_3_clean' && voice.outputVolume > 0)) break;
      assert(Date.now() < deadline, 'natural energy thresholds did not complete phase1 -> phase2 -> phase3 within the fixture timeout');
      if (Date.now() >= nextTurnAt) {
        await page.keyboard.up(moveKey); moveKey = moveKey === 'd' ? 'a' : 'd';
        await page.keyboard.down(moveKey); nextTurnAt = Date.now() + 1500;
        result.inputs.push({ action: moveKey.toUpperCase() + ' move', wallMs: Date.now() });
      }
      if (Date.now() >= nextJumpAt) {
        await page.keyboard.down('Space'); await page.waitForTimeout(50); await page.keyboard.up('Space');
        nextJumpAt = Date.now() + 1100; result.inputs.push({ action: 'Space jump', wallMs: Date.now() });
      }
      await tapF('natural combat defence while energy drains');
    }
    await page.keyboard.up(moveKey);
    result.phase3 = await read(); alive(result.phase3);
    await page.waitForTimeout(1200);
    result.final = await read(); alive(result.final);
    result.observation = await page.evaluate(() => ({ history: window.__audioPhaseFixture.history,
      inputs: window.__audioPhaseFixture.inputs, maxMusicUpdateDeltaMs: window.__audioPhaseFixture.maxMusicUpdateDeltaMs,
      audit: window.__audioGame.scene.getScene('FullPortScene').encounter.audit }));
    const history = result.observation.history;
    assert(history.length > 2, 'actual postupdate history was recorded');
    for (const row of history) {
      assert.equal(row.bgm.completeSongCrossfade, false, 'fallback remains disabled in every observed snapshot');
      assert.equal(row.fallbackChecked, false, 'fallback checkbox is never enabled');
      assert.equal(row.energy.primaryMs, 60000); assert.equal(row.energy.debug, true);
      for (const voice of row.audio.voices) {
        if (voice.bus === 'music' || voice.category === 'bgm:transition') assert.equal(voice.clockDomain, 'ui', 'musical playback and transition cues remain real-time');
        if (voice.bus === 'ambience') assert.equal(voice.clockDomain, 'world', 'all environment and machinery layers remain world-timed');
      }
    }
    const transitions = result.final.bgm.transitions;
    const first = transitions.find(row => row.from === 'exploration' && row.to === 'phase1');
    assert(first, 'natural combat started the first music phase');
    const switches = [transitions.find(row => row.from === 'phase1' && row.to === 'phase2'),
      transitions.find(row => row.from === 'phase2' && row.to === 'phase3')];
    assert(switches.every(Boolean), 'both actual threshold-driven music changes occurred');
    const maxDelta = result.observation.maxMusicUpdateDeltaMs;
    assert(Number.isFinite(maxDelta) && maxDelta > 0, 'actual maximum musical update increment recorded');
    result.barTiming = { barMs: result.final.bgm.barMs, maximumObservedMusicUpdateDeltaMs: maxDelta,
      allowedErrorMs: maxDelta + 1, scope: 'runtime frame-bound observation only; tools/check_audio_bgm.mjs fixed pure-check tolerance is unchanged', transitions: switches };
    for (const transition of switches) {
      const bars = (transition.boundaryMs - first.boundaryMs) / result.final.bgm.barMs;
      assert(Math.abs(bars - Math.round(bars)) < 1e-6, `${transition.to} selected an actual bar boundary`);
      assert.equal(transition.errorMs, transition.appliedAtMs - transition.boundaryMs);
      assert(transition.errorMs >= -1e-6 && transition.errorMs <= maxDelta + 1,
        `${transition.to} boundary error fits the recorded real maximum update increment plus one ms`);
      const atSwitch = history.find(row => row.bgm.transitions?.some(item => item.to === transition.to && item.appliedAtMs === transition.appliedAtMs));
      assert(atSwitch, `${transition.to} has a real postupdate observation`);
      assert.equal(atSwitch.energy.phase, 'primary');
      assert(atSwitch.energy.remaining <= (transition.to === 'phase2' ? 2 / 3 : 1 / 3) + 1e-7,
        `${transition.to} follows an actually depleted energy threshold`);
      assert(atSwitch.hp > 0 && !atSwitch.result, 'player survived the actual transition');
    }
    for (const phase of [1, 2, 3]) {
      assert(history.some(row => row.bgm.state === `phase${phase}` && row.audio.voices.some(voice =>
        voice.key === `boss_machine_bed_phase_${phase}_clean` && voice.bus === 'ambience' && voice.clockDomain === 'world')),
      `actual phase ${phase} machine layer was observed`);
    }
    for (const [category, key] of [['rainFar', 'cc0_rain_far'], ['rainNear', 'cc0_rain_near'], ['waves', 'cc0_ocean_waves']]) {
      assert(history.some(row => row.audio.voices.some(voice => voice.category === `environment:${category}` &&
        voice.assetKey === key && voice.bus === 'ambience' && voice.clockDomain === 'world' && voice.outputVolume > 0)),
      `actual ${category} environment is audible and world-timed`);
    }
    assert(history.some(row => row.audio.voices.some(voice => voice.category === 'bgm:transition')), 'phase transition one-shot actually reached the mixer');
    assert(result.observation.inputs.some(row => row.type === 'keydown' && row.code === 'KeyF' && !row.repeat), 'actual F keyboard input recorded');
    assert.equal(result.observation.inputs.filter(row => row.type === 'keydown' && row.code === 'KeyM' && !row.repeat).length, 2, 'two actual M inputs recorded');
    await stopRecording();
    assert.deepEqual(downloadedNames.sort(), [prefix + 'audio-core-live.json', prefix + 'audio-core-live.webm'].sort(), 'both new review recordings downloaded');
    assert(fs.statSync(liveVideo).size > 0, 'recorded canvas and audio video contains data');
    const recorded = JSON.parse(fs.readFileSync(liveJson, 'utf8'));
    assert(Number.isFinite(recorded.peakDbfs) && recorded.peakDbfs < 0, 'actual captured sample-peak estimate remains below full scale');
    assert(recorded.measurements.some(row => row.phase === 'phase2') && recorded.measurements.some(row => row.phase === 'phase3'), 'recording includes both new phases');
    assert(recorded.measurements.some(row => Math.abs(row.duckDb + 6) < 0.0001), 'recording contains actual warning ducking');
    assert(recorded.measurements.some(row => row.paused), 'recording contains the M pause');
    assert.deepEqual(result.errors, []);
    result.recordedPeakDbfs = recorded.peakDbfs; result.status = 'PASS';
    console.log(`PASS energy-speed fixture: real F/M input, natural warning -6dB, threshold-driven music phase1 -> phase2 -> phase3, bar errors within measured ${maxDelta.toFixed(3)} ms frame increment + 1 ms, world ambience, default fallback off; new audible recording. ${scope}`);
  } catch (error) {
    result.status = 'FAIL'; result.failure = String(error);
    if (page) try {
      result.failureState = await read();
      result.observation = await page.evaluate(() => ({ history: window.__audioPhaseFixture?.history || [],
        inputs: window.__audioPhaseFixture?.inputs || [], maxMusicUpdateDeltaMs: window.__audioPhaseFixture?.maxMusicUpdateDeltaMs || 0,
        audit: window.__audioGame?.scene.getScene('FullPortScene')?.encounter?.audit || [] }));
    } catch (observationError) { result.observationFailure = String(observationError); }
    throw error;
  } finally {
    try { await stopRecording(); } catch (error) { result.status = 'FAIL'; result.recordingFailure = String(error); process.exitCode = 1; }
    result.downloadedNames = downloadedNames;
    try {
      if (fs.existsSync(liveJson)) {
        const recorded = JSON.parse(fs.readFileSync(liveJson, 'utf8'));
        recorded.originalRecorderScope = recorded.scope; recorded.scope = scope;
        recorded.fixture = result.fixture; recorded.status = result.status;
        recorded.barTiming = result.barTiming || null; recorded.failure = result.failure || result.recordingFailure || null;
        fs.writeFileSync(liveJson, JSON.stringify(recorded, null, 2));
      }
    } catch (error) { result.status = 'FAIL'; result.metadataFailure = String(error); process.exitCode = 1; }
    try { fs.writeFileSync(reportFile, JSON.stringify(result, null, 2)); }
    catch (error) { console.error('Unable to save new fixture report:', error); process.exitCode = 1; }
    if (page) try { await page.evaluate(() => {
      const s = window.__audioGame?.scene.getScene('FullPortScene');
      if (s && window.__audioPhaseFixture?.listener) s.events.off('postupdate', window.__audioPhaseFixture.listener);
    }); } catch {}
    if (browser) await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
