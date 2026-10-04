const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
function playwright() {
  try {return require('playwright');} catch (error) {
    const bundled = path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
    if (fs.existsSync(bundled)) return createRequire(bundled)('playwright');
    throw new Error('Playwright is unavailable.', {cause:error});
  }
}
const out = path.join(root, 'artifacts/acceptance/world-clock', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[],
  scope:'World-clock infrastructure only. D movement uses real keyboard input. Bullet-time/pause calls and native timing probes are explicit diagnostic fixtures; no console UI or second-camera acceptance is claimed.'};
const sources = new Map();
function snapshot(dir) {
  for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) snapshot(file);
    else if (/\.(js|json)$/.test(file)) sources.set(file, fs.readFileSync(file));
  }
}
snapshot(path.join(root, 'src')); sources.set(path.join(root, 'index.html'), fs.readFileSync(path.join(root, 'index.html')));
report.sourceHashes = Object.fromEntries([...sources].map(([file, bytes]) => [path.relative(root, file), crypto.createHash('sha256').update(bytes).digest('hex')]));
try {
  report.gitHead = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).trim();
  report.gitStatus = execFileSync('git', ['status', '--short'], {cwd:root, encoding:'utf8'});
} catch {}
let browser, context, page, server, current = 'setup';
const write = () => fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(report, null, 2));
const read = () => page.evaluate(() => window.__timeTest.read());
const wait = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, {timeout, polling:'raf'});
async function frames(count = 2) {
  const start = (await read()).frame;
  await wait(frame => window.__timeTest.read().frame >= frame, start + count);
}
async function tap(key) {await page.keyboard.down(key); await frames(2); await page.keyboard.up(key); await frames(2);}
async function step(name, action) {
  current = name; console.log(`RUN ${name}`); const start = Date.now();
  const evidence = await action(); assert.deepEqual(report.errors, [], 'Browser errors / failed resources');
  await page.screenshot({path:path.join(out, `${String(report.steps.length + 1).padStart(2, '0')}-${name}.png`)});
  report.steps.push({name, status:'PASS', ms:Date.now() - start, evidence, state:await read()}); write(); console.log(`PASS ${name}`);
}
async function restart() {
  const old = await page.evaluate(() => {
    const h = window.__timeTest, s = h.scene(); h.previousClock = s.clocks; h.previousAudio = s.audioSystem;
    return {generation:h.generation, listeners:s.events.listenerCount('update')};
  });
  await tap('r');
  await wait(generation => {const h = window.__timeTest,state=h.read(); return state.ready && h.scene().clocks !== h.previousClock && h.generation > generation;}, old.generation, 60000);
  await frames(4); return old;
}
async function sample(ms) {
  return page.evaluate(ms => window.__timeTest.sample(ms), ms);
}
async function walk(scale) {
  await restart();
  await page.evaluate(scale => window.__timeTest.scene().clocks.setBulletTime(scale < 1), scale);
  await frames(3);
  const start = await read();
  await page.keyboard.down('d');
  let end;
  try {
    await wait(world => window.__timeTest.read().clock.worldNow >= world, start.clock.worldNow + 250);
    end = await read();
  } finally {await page.keyboard.up('d');}
  await frames(3);
  const distance = end.player.x - start.player.x, elapsed = end.clock.worldNow - start.clock.worldNow;
  assert.equal(end.dashing, false, 'Single D hold must not become Dash');
  assert(distance > 65 && distance < 135, 'Short walk stays on the supported spawn route');
  assert(Math.abs(distance / elapsed * 1000 - 380) < 80, 'Normal movement speed is measured in world seconds');
  return {scale, start, end, distance, elapsedWorldMs:elapsed, averageWorldSpeed:distance / elapsed * 1000};
}

(async () => {
  try {
    server = http.createServer((req, res) => {
      let file;
      try {file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));} catch {res.writeHead(400).end(); return;}
      if (file !== root && !file.startsWith(root + path.sep)) {res.writeHead(403).end(); return;}
      if (file === root) file = path.join(root, 'index.html');
      const types = {'.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.mp3':'audio/mpeg', '.wav':'audio/wav'};
      const send = (err, bytes) => {
        if (err) {res.writeHead(404).end(); return;}
        res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'}); res.end(bytes);
      };
      if (sources.has(file)) send(null, sources.get(file)); else fs.readFile(file, send);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await playwright().chromium.launch({headless:!process.argv.includes('--headed'), channel:process.env.BROWSER_CHANNEL || 'msedge'});
    context = await browser.newContext({viewport:{width:1920, height:1080}, deviceScaleFactor:1,
      recordVideo:{dir:path.join(out, 'video'), size:{width:1280, height:720}}});
    page = await context.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', error => report.errors.push(error.stack || String(error)));
    page.on('console', message => {report.console.push({type:message.type(), text:message.text()}); if (message.type() === 'error') report.errors.push(message.text());});
    page.on('requestfailed', request => report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));
    page.on('response', response => {if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`);});
    // Keep the exact pinned engine reproducible when the CDN connection changes.
    const phaserCache=path.join(process.env.LOCALAPPDATA||'', 'Temp', 'morningstar-phaser-3.80.1.js');
    if(fs.existsSync(phaserCache)){
      const bytes=fs.readFileSync(phaserCache);
      assert(bytes.includes(Buffer.from('3.80.1')), 'Cached engine must match the pinned Phaser version');
      report.engine={version:'3.80.1',source:phaserCache,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
      await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:bytes}));
    }
    // Test-only injection, served from an immutable source snapshot. No production UI changes.
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch(), source = await response.text(), marker = 'new Phaser.Game(config);';
      if (source.split(marker).length !== 2) throw new Error('Clock acceptance initialization marker changed');
      await route.fulfill({response, body:source.replace(marker, `const timeAcceptanceGame = new Phaser.Game(config);
window.__timeTest = {
 generation:0, physicsSteps:0,
 scene() {return timeAcceptanceGame.scene.getScene('FullPortScene');},
 instrument() {
  const s=this.scene(),clock=s?.clocks,world=s?.physics?.world;
  if(!s?.ready||!clock||clock.dead||!world||this.currentClock===clock)return;
  this.detachProbe?.(); this.currentClock=clock; this.generation++; this.physicsSteps=0;
  const listener=()=>{if(this.currentClock===clock&&!clock.dead)this.physicsSteps++;};
  const cleanup=()=>{
   world.off('worldstep',listener);s.events.off('shutdown',cleanup);
   if(this.currentClock===clock)this.currentClock=null;
   if(this.detachProbe===cleanup)this.detachProbe=null;
  };
  this.detachProbe=cleanup;world.on('worldstep',listener);s.events.once('shutdown',cleanup);
 },
 read() {
  this.instrument(); const s=this.scene(),e=s?.encounter,b=s?.player?.body;
  const world=s?.physics?.world;
  return {ready:!!s?.ready&&!!s?.clocks&&!s.clocks.dead,generation:this.generation,frame:timeAcceptanceGame.loop.frame,actualFps:timeAcceptanceGame.loop.actualFps,
   clock:s?.clocks?.snapshot(),physicsSteps:this.physicsSteps,physicsPaused:s?.physics?.world?.isPaused,
   physics:{fixedStep:world?.fixedStep,timeScale:world?.timeScale,fps:world?.fps,msPerFrame:world?._frameTimeMS,accumulator:world?._elapsed,lastStep:world?.stepsLastFrame,worldstepListeners:world?.listenerCount('worldstep')},
   player:{x:b?.center.x,y:b?.bottom,vx:b?.velocity.x,vy:b?.velocity.y,grounded:!!(b?.blocked.down||b?.touching.down)},
   dashing:!!s?.playerController?.directionalDash?.isDashing,overview:!!s?.overviewOpen,inspection:s?.inspection,
   encounterClock:e?.clock,energy:e?.energy?{remaining:e.energy.remaining,elapsed:e.energy.elapsed,environmentHits:e.energy.environmentHits,primaryMs:e.energy.primaryMs}:null,
   audio:s?.audioSystem?{locked:s.sound.locked,contextState:s.sound.context?.state,realMs:s.audioSystem.elapsedMs,worldMs:s.audioSystem.worldElapsedMs,
    tracks:[...s.audioSystem.tracks.values()].map(t=>({id:t.id,key:t.key,bus:t.bus,domain:t.clockDomain,baseRate:t.baseRate,rate:t.sound.rate,detune:t.sound.detune,seek:t.sound.seek,playing:t.sound.isPlaying,paused:t.sound.isPaused}))}:null,
   canvas:[timeAcceptanceGame.canvas.width,timeAcceptanceGame.canvas.height]};
 },
 sample(ms) {
  const start=this.read(),at=performance.now();
  return new Promise(resolve=>{const tick=()=>{const elapsed=performance.now()-at;if(elapsed<ms){requestAnimationFrame(tick);return;}
   const end=this.read();resolve({start,end,realMs:elapsed,frames:end.frame-start.frame,fps:(end.frame-start.frame)/elapsed*1000,
    uiMs:end.clock.uiNow-start.clock.uiNow,worldMs:end.clock.worldNow-start.clock.worldNow,physicsSteps:end.physicsSteps-start.physicsSteps});};requestAnimationFrame(tick);});
 },
 probes() {
  const s=this.scene(),p=this.native={at:s.clocks.snapshot(),events:[]};
  const stamp=kind=>p.events.push({kind,...s.clocks.snapshot()});
  p.worldTimer=s.time.delayedCall(100,()=>stamp('world-timer'));
  p.uiTimer=s.clocks.register(s.time.delayedCall(100,()=>stamp('ui-timer')),{domain:'ui'});
  p.worldTarget={alpha:1};p.uiTarget={alpha:1};
  p.worldTween=s.tweens.add({targets:p.worldTarget,alpha:0,duration:100,onComplete:()=>stamp('world-tween')});
  p.uiTween=s.clocks.register(s.tweens.add({targets:p.uiTarget,alpha:0,duration:100,onComplete:()=>stamp('ui-tween')}),{domain:'ui'});
  const source=s.player.frame,animation='clock-acceptance-anim';
  if(!s.anims.exists(animation))s.anims.create({key:animation,frames:Array.from({length:6},()=>({key:s.player.texture.key,frame:source.name})),frameRate:10,repeat:-1});
  p.worldSprite=s.add.sprite(s.player.x,s.player.y,s.player.texture.key,source.name).setVisible(false);
  p.uiSprite=s.clocks.register(s.add.sprite(s.player.x,s.player.y,s.player.texture.key,source.name).setVisible(false),{domain:'ui'});
  p.worldUpdates=0;p.uiUpdates=0;
  p.worldSprite.on('animationupdate',()=>p.worldUpdates++);p.uiSprite.on('animationupdate',()=>p.uiUpdates++);
  p.worldSprite.play(animation);p.uiSprite.play(animation);
  p.particle=s.add.particles(s.player.x,s.player.y,s.player.texture.key,{frame:source.name,lifespan:100,speed:0,emitting:false}).setVisible(false);
  p.particle.explode(1);return this.probeRead();
 },
 probeRead(){const p=this.native;return {at:p.at,events:p.events,worldAlpha:p.worldTarget.alpha,uiAlpha:p.uiTarget.alpha,
  worldUpdates:p.worldUpdates,uiUpdates:p.uiUpdates,particles:p.particle.getAliveParticleCount()};},
 clearProbes(){const p=this.native;if(!p)return;p.worldSprite.destroy();p.uiSprite.destroy();p.particle.destroy();p.worldTimer.remove(false);p.uiTimer.remove(false);p.worldTween.remove();p.uiTween.remove();this.native=null;}
};`)});
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?scene=rework&combatLog=1`);
    await wait(() => window.__timeTest?.read().ready, null, 60000);
    await step('boot-default-clock', async () => {
      await frames(4); const state = await read(); assert.equal(state.clock.worldScale, 1);
      assert.equal(state.clock.worldPaused, false); assert.equal(state.inspection, true);
      assert(Math.abs(state.player.x - 2210) < 5); return {clock:state.clock};
    });
    if (process.argv.includes('--verify-failure')) await step('intentional-failure', async () => assert.fail('Failure evidence self-check'));
    await step('real-d-movement-normal', async () => {report.normalWalk = await walk(1); return report.normalWalk;});
    await step('real-d-movement-bullet-time', async () => {
      report.slowWalk = await walk(.2);
      assert(Math.abs(report.slowWalk.averageWorldSpeed / report.normalWalk.averageWorldSpeed - 1) < .22, 'Bullet time preserves world movement speed');
      return report.slowWalk;
    });
    await step('ten-real-frames-ratio', async () => {
      const start = await read(); await frames(10); const end = await read();
      const ratio = (end.clock.worldNow - start.clock.worldNow) / (end.clock.uiNow - start.clock.uiNow);
      assert(Math.abs(ratio - .2) < .01, 'World clock advances at 20% across real frames'); return {start,end,ratio};
    });
    await step('native-timer-tween-sprite-particle-domains', async () => {
      const initial = await page.evaluate(() => window.__timeTest.probes());
      await wait(ui => window.__timeTest.read().clock.uiNow >= ui, initial.at.uiNow + 250);
      const early = await page.evaluate(() => window.__timeTest.probeRead());
      assert(early.events.some(e => e.kind === 'ui-timer')); assert(early.events.some(e => e.kind === 'ui-tween'));
      assert(!early.events.some(e => e.kind === 'world-timer')); assert(!early.events.some(e => e.kind === 'world-tween'));
      assert(early.uiAlpha < .01 && early.worldAlpha > .2); assert(early.uiUpdates > early.worldUpdates);
      assert.equal(early.particles, 1, 'World particles survive before their 100 world ms lifespan');
      await wait(world => window.__timeTest.read().clock.worldNow >= world, initial.at.worldNow + 150);
      const complete = await page.evaluate(() => window.__timeTest.probeRead());
      assert(complete.events.some(e => e.kind === 'world-timer')); assert(complete.events.some(e => e.kind === 'world-tween'));
      assert.equal(complete.particles, 0); await page.evaluate(() => window.__timeTest.clearProbes());
      return {initial,early,complete};
    });
    await step('combat-audio-energy-and-fps-at-normal-speed', async () => {
      await restart(); await page.locator('[data-combat]').click();
      await wait(() => {const s=window.__timeTest.read();return !s.inspection && s.audio.tracks.some(t=>t.bus==='music'&&t.playing);});
      assert.equal((await read()).audio.locked, false, 'Real combat-button click unlocks sound');
      report.normalMetrics = await sample(1000); assert(report.normalMetrics.fps > 5);
      return report.normalMetrics;
    });
    await step('three-real-seconds-world-physics-energy-and-music', async () => {
      await page.evaluate(() => {
        const s=window.__timeTest.scene();s.clocks.setBulletTime(true);
        window.__timeTest.probeSfx=s.audioSystem.playKey('player_dash_clean',{bus:'sfx',category:'clock-acceptance-sfx',loop:true,volume:0,cooldownMs:0});
      });
      await frames(3); report.slowMetrics = await sample(3000);
      const q = report.slowMetrics, ratio = q.worldMs / q.uiMs;
      assert(Math.abs(ratio - .2) < .02, 'Three-second simulation ratio remains 20%');
      assert(Math.abs(q.physicsSteps - q.worldMs / (1000 / 60)) < 2.5, 'Arcade fixed steps consume the world clock');
      assert.equal(q.start.energy.environmentHits, q.end.energy.environmentHits, 'Energy sample has no environmental damage');
      const drain = q.start.energy.remaining - q.end.energy.remaining;
      const expected = (q.end.energy.elapsed - q.start.energy.elapsed) / q.start.energy.primaryMs * (1 + q.start.energy.environmentHits * .025);
      assert(Math.abs(drain - expected) < 1e-8, 'Primary energy drains only by world elapsed time');
      const musicStart = q.start.audio.tracks.find(t => t.bus === 'music' && t.playing);
      const musicEnd = q.end.audio.tracks.find(t => t.id === musicStart?.id);
      assert(musicStart && musicEnd, 'Same real music voice survives the sample');
      assert.equal(musicStart.rate, musicStart.baseRate); assert.equal(musicEnd.rate, musicEnd.baseRate);
      assert.equal(musicEnd.detune, musicStart.detune);
      assert(Math.abs((musicEnd.seek - musicStart.seek) * 1000 - q.realMs) < 650, 'Music seek advances in real time');
      const sound = q.end.audio.tracks.find(t => t.key === 'player_dash_clean' && t.bus === 'sfx');
      assert(sound?.playing && sound.domain === 'world'); assert(Math.abs(sound.rate - sound.baseRate * .2) < 1e-8);
      assert(q.fps > 5); report.fps = {normal:q.start.frame ? report.normalMetrics.fps : null, bulletTime:q.fps,
        note:'Same main camera; no panel/second-camera performance claim.'};
      return {...q, ratio, drain, expected, musicSeekMs:(musicEnd.seek - musicStart.seek) * 1000};
    });
    await step('hit-stop-keeps-real-ui-and-music-live', async () => {
      const initial = await page.evaluate(() => {
        const h=window.__timeTest,s=h.scene();h.hitStop={start:h.read(),uiFired:false,worldFired:false};
        s.clocks.pause('acceptance-hit-stop',{durationMs:200});
        s.clocks.register(s.time.delayedCall(100,()=>{h.hitStop.uiFired=true;h.hitStop.uiAt=h.read();}),{domain:'ui'});
        h.hitStop.worldTimer=s.time.delayedCall(100,()=>{h.hitStop.worldFired=true;});
        return h.hitStop.start;
      });
      await wait(() => window.__timeTest.hitStop.uiFired);
      const during = await page.evaluate(() => ({...window.__timeTest.hitStop,worldTimer:undefined,current:window.__timeTest.read()}));
      assert.equal(during.uiAt.clock.worldPaused, true); assert.equal(during.uiAt.clock.worldNow, initial.clock.worldNow);
      assert.equal(during.worldFired, false); assert(during.uiAt.audio.tracks.some(t => t.bus === 'music' && t.playing));
      await wait(() => !window.__timeTest.read().clock.worldPaused);
      assert.equal((await read()).clock.worldScale, .2);
      await page.evaluate(() => window.__timeTest.hitStop.worldTimer.remove(false)); return during;
    });
    await step('m-overview-stacks-and-restores-bullet-time', async () => {
      await tap('m'); const start = await read(); assert.equal(start.overview, true); assert.equal(start.clock.worldPaused, true);
      const q = await sample(250); assert.equal(q.worldMs, 0); assert.equal(q.physicsSteps, 0); assert(q.uiMs > 150);
      await tap('m'); const end = await read(); assert.equal(end.overview, false); assert.equal(end.clock.worldScale, .2);
      return {start,paused:q,end};
    });
    await step('bullet-time-recovery-is-real-time', async () => {
      const start = await page.evaluate(() => window.__timeTest.scene().clocks.setBulletTime(false));
      await wait(() => window.__timeTest.read().clock.worldScale === 1); const end = await read();
      assert(end.clock.uiNow - start.uiNow >= 190 && end.clock.uiNow - start.uiNow < 400);
      return {start,end,recoveryUiMs:end.clock.uiNow - start.uiNow};
    });
    await step('r-restart-restores-clock-and-cleans-old-adapters', async () => {
      await page.evaluate(() => window.__timeTest.scene().clocks.setBulletTime(true)); const old = await restart();
      const state = await read(); assert.equal(state.clock.worldScale, 1); assert.equal(state.clock.worldPaused, false);
      assert.equal(state.inspection, true); assert(Math.abs(state.player.x - 2210) < 5);
      const cleanup = await page.evaluate(() => ({oldClockDead:window.__timeTest.previousClock.dead,
        oldAudioDestroyed:window.__timeTest.previousAudio.destroyed,listeners:window.__timeTest.scene().events.listenerCount('update')}));
      assert.equal(cleanup.oldClockDead, true); assert.equal(cleanup.oldAudioDestroyed, true);
      assert.equal(cleanup.listeners, old.listeners, 'Restart does not duplicate update listeners'); return {old,cleanup,state};
    });
    report.status = 'PASS'; console.log('PASS world-clock acceptance');
  } catch (error) {
    report.failedStep = current; report.failure = error.stack || String(error); process.exitCode = 1;
    console.error(`FAIL ${current}: ${error.message}`);
    if (page) {
      try {report.failureState = await read();} catch (e) {report.stateReadError = String(e);}
      try {await page.screenshot({path:path.join(out, 'FAIL.png')});} catch (e) {report.screenshotError = String(e);}
    }
  } finally {
    if (page) {for (const key of ['a','d','m','r']) try {await page.keyboard.up(key);} catch {}}
    if (context) try {await context.close(); report.video = await page.video()?.path();} catch (e) {report.videoError = String(e);}
    if (browser) await browser.close(); if (server) await new Promise(resolve => server.close(resolve));
    report.finished = new Date().toISOString(); write(); console.log(`Evidence: ${out}`);
  }
})();
