const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '..');
function playwright() {
  try { return require('playwright'); } catch (error) {
    const bundled = path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
    if (fs.existsSync(bundled)) return createRequire(bundled)('playwright');
    throw new Error('Playwright missing.', {cause:error});
  }
}
const out = path.join(root, 'artifacts/acceptance/console-rules', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, {recursive:true});
const report = {
  status:'FAIL', started:new Date().toISOString(), steps:[], errors:[], console:[], fixtures:[],
  scope:'Stage A compatibility fixture: installed console effect adapters are explicitly disposed to retain the original pending/no-charge assertions. Production registrations are tested separately by acceptance_console_effects.cjs. No panel/camera/UI acceptance. Initial actors are placed at the actual console, unrelated AI is isolated, and partial battery values are explicit fixtures. E/Esc/D/Space/F/R are real input. A released Support bullet runs original movement/collision/25 damage; no HP, geometry or clock timestamps are written. Offline uses a configurable core duration and central clock API. These screenshots do not prove a finished panel or installed B-D effects.'
};
const sources = new Map();
function snapshot(dir) {
  for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) snapshot(file);
    else if (/\.(js|json)$/.test(file)) sources.set(file, fs.readFileSync(file));
  }
}
snapshot(path.join(root, 'src'));
sources.set(path.join(root, 'index.html'), fs.readFileSync(path.join(root, 'index.html')));
report.sourceHashes = Object.fromEntries([...sources].map(([file, bytes]) => [path.relative(root, file), crypto.createHash('sha256').update(bytes).digest('hex')]));
report.scriptHash = crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');
try {
  report.gitHead = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).trim();
  report.gitStatus = execFileSync('git', ['status', '--short'], {cwd:root, encoding:'utf8'});
} catch {}
let browser, context, page, server, current = 'setup';
const write = () => fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(report, null, 2));
const read = () => page.evaluate(() => window.__consoleRead());
const wait = (fn, arg, timeout=15000) => page.waitForFunction(fn, arg, {timeout, polling:'raf'});
async function frames(n=2) {
  const frame = (await read()).frame;
  await wait(target => window.__consoleRead().frame >= target, frame+n);
}
async function tap(key) {
  await page.keyboard.down(key); await frames(2);
  await page.keyboard.up(key); await frames(1);
}
async function elapsedUI(ms) {
  const initial = await read();
  await wait(target => window.__consoleRead().uiMs >= target, initial.uiMs+ms);
  return {initial, final:await read()};
}
async function step(name, action) {
  current = name; console.log('RUN '+name); const start = Date.now();
  await action();
  assert.deepEqual(report.errors, [], 'Browser errors / failed resources');
  const state = await read();
  const screenshot = `${String(report.steps.length+1).padStart(2,'0')}-${name}.png`;
  await page.screenshot({path:path.join(out, screenshot)});
  report.steps.push({name, status:'PASS', ms:Date.now()-start, screenshot, state});
  write(); console.log('PASS '+name);
}
function checkCoreEvent(event, name) {
  assert(event, 'Missing '+name);
  assert.equal(event.source, 'core'); assert.equal(event.previewData, false);
  assert.equal(event.consoleId, 'underEast-console');
  assert(Number.isFinite(event.worldMs)); assert(Number.isFinite(event.uiMs));
}
async function settleRecovery() {
  await wait(() => window.__consoleRead().worldScale === 1 && !window.__consoleRead().console.isOpen);
}
(async () => {
  try {
    server = http.createServer((req, res) => {
      let file;
      try { file = path.resolve(root, '.'+decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
      catch { res.writeHead(400).end(); return; }
      if (file !== root && !file.startsWith(root+path.sep)) { res.writeHead(403).end(); return; }
      if (file === root) file = path.join(root, 'index.html');
      const types = {'.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.mp3':'audio/mpeg', '.wav':'audio/wav'};
      const send = (error, data) => {
        if (error) { res.writeHead(404).end(); return; }
        res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'}); res.end(data);
      };
      if (sources.has(file)) send(null, sources.get(file)); else fs.readFile(file, send);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    report.testUrl = `http://127.0.0.1:${server.address().port}`;
    const {chromium} = playwright();
    browser = await chromium.launch({headless:!process.argv.includes('--headed'), channel:process.env.BROWSER_CHANNEL || 'msedge'});
    context = await browser.newContext({viewport:{width:1920, height:1080}, deviceScaleFactor:1});
    page = await context.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', error => report.errors.push(error.stack || String(error)));
    page.on('console', message => {
      report.console.push({type:message.type(), text:message.text()});
      if (message.type() === 'error') report.errors.push(message.text());
    });
    page.on('requestfailed', request => report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));
    page.on('response', response => { if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`); });
    const phaserCache = path.join(process.env.LOCALAPPDATA || '', 'Temp', 'morningstar-phaser-3.80.1.js');
    if (fs.existsSync(phaserCache)) {
      const bytes = fs.readFileSync(phaserCache); assert(bytes.includes(Buffer.from('3.80.1')), 'Pinned Phaser cache version');
      report.engine = {version:'3.80.1', source:phaserCache, sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
      await page.route('https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js', route => route.fulfill({status:200, contentType:'text/javascript', body:bytes}));
    }
    // Only expose a game handle in this test response; production files stay unchanged.
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch(), source = await response.text(), marker = 'new Phaser.Game(config);';
      assert.equal(source.split(marker).length, 2, 'Test hook marker changed');
      await route.fulfill({response, body:source.replace(marker, 'window.__consoleAcceptanceGame = new Phaser.Game(config);')});
    });
    await page.goto(`${report.testUrl}/?scene=rework&area=underEast&combatLog=1`);
    await wait(() => window.__consoleAcceptanceGame?.scene.getScene('FullPortScene')?.ready, null, 60000);
    await page.evaluate(() => {
      window.__consoleScene = () => window.__consoleAcceptanceGame.scene.getScene('FullPortScene');
      window.__consoleRead = () => {
        const s = window.__consoleScene(), b = s?.player?.body, e = s?.encounter, c = s?.clocks;
        return {ready:!!s?.ready, frame:window.__consoleAcceptanceGame.loop.frame,
          uiMs:c?.uiNow, worldMs:c?.worldNow, worldScale:c?.worldScale, targetScale:c?.targetScale,
          x:b?.center.x, feet:b?.bottom, vx:b?.velocity.x, vy:b?.velocity.y,
          grounded:!!(b?.blocked.down || b?.touching.down), bodyEnabled:b?.enable,
          controlsLocked:!!s?.controlsLocked, consoleControlsLocked:!!s?.consoleControlsLocked,
          inspection:s?.inspection, hp:e?.hp, parries:e?.parries,
          parryStart:Number.isFinite(e?.parryStart)?e.parryStart:null, parryPending:!!e?.parryPending,
          parryUntil:e?.parryUntil,parryGraceUntil:e?.parryGraceUntil,
          dash:!!s?.playerController?.directionalDash?.isDashing, blink:!!s?.playerController?.blinkAbility?.isBlinking,
          console:s?.consoleRules?.snapshot(), logs:e?.audit?.slice(-45),
          events:window.__consoleEvents?.slice(-45) || []};
      };
    });
    const fixture = await page.evaluate(() => {
      const s = window.__consoleScene(), e = s.encounter, node = s.layout.underEastControlRoom.console;
      s.consoleEffects.destroy(); // Explicit Stage A compatibility fixture, never production behavior.
      e.pressure.cancel('inspection'); s.place(s.player, node.x, node.y); s.place(s.boss, node.x-620, node.y-80);
      e.nextAttack = Infinity; e.pressure.selectAttack = () => false;
      s.bossTraversal.update = () => s.boss.setVelocity(0,0);
      window.__consoleEvents = [];
      for (const type of ['console-open','console-close','console-power','console-region','console-key-begin','console-key-progress','console-key-fire','console-key-reject']) {
        s.events.on(type, data => window.__consoleEvents.push({type, ...JSON.parse(JSON.stringify(data))}));
      }
      return {type:'stage-A-unregistered-effects-and-isolated-initial-actors', player:{x:node.x, feet:node.y}, boss:{x:node.x-620, feet:node.y-80}, consoleId:node.id, consoleGeometry:{...node.bounds}, aiIsolated:true, routeVerification:false};
    });
    report.fixtures.push(fixture);
    await page.locator('[data-combat]').click();
    await page.evaluate(() => window.__consoleScene().panel.style.display='none');
    await wait(() => { const r=window.__consoleRead(); return r.grounded && !r.inspection && window.__consoleScene().consoleRules.nearConsole(); });
    await frames(3);

    await step('core-snapshot-six-keys-and-pending-effects', async () => {
      const state = await read(), snapshot = state.console;
      assert.equal(snapshot.isOpen, false); assert.equal(snapshot.power,100); assert.equal(snapshot.capacity,100);
      assert.equal(snapshot.previewData, false); assert.equal(snapshot.online,true);
      assert.deepEqual(snapshot.keys.map(row => [row.key,row.name,row.cost]), [[1,'TURRET',20],[2,'EMP PULSE',70],[3,'PORT POWER',15],[4,'PORT HEAT',50],[5,'GATE',30],[6,'DECOY',30]]);
      assert.deepEqual(Object.keys(snapshot.functionStates).sort(), ['1','2','3','4','5','6','orbital','platform'].sort());
      assert(snapshot.keys.every(row => row.enabled===false && row.status==='pending'));
      assert.equal(snapshot.functionStates.orbital.cost,40); assert.equal(snapshot.functionStates.platform.cost,10);
      report.initialSnapshot = snapshot;
    });
    await step('real-E-opens-world-point20-and-locks-D-Space-F', async () => {
      await tap('f'); const previousParry=await read(); assert(previousParry.parryPending,'Real F establishes an ordinary parry before opening');
      await tap('e'); const opened = await read(); assert(opened.console.isOpen);
      assert.equal(opened.worldScale,.20); assert(opened.controlsLocked && opened.consoleControlsLocked);
      assert.equal(opened.parryPending,false,'Opening removes an existing parry instead of carrying protection into the console');
      assert(opened.parryUntil<=opened.worldMs,'Opening removes the pending parry window');
      assert.equal(opened.parryGraceUntil,previousParry.parryGraceUntil,'Opening adds no protection and preserves existing successful-parry rules');
      checkCoreEvent(opened.events.find(row => row.type==='console-open'), 'console-open');
      const before = await read();
      await page.keyboard.down('d'); await page.keyboard.down('Space'); await page.keyboard.down('f');
      let measurement;
      try { measurement = await elapsedUI(1000); } finally { for (const key of ['d','Space','f']) await page.keyboard.up(key); }
      await frames(2); const after = await read();
      assert(Math.abs(after.x-before.x)<1, 'D cannot move while console owns controls');
      assert(Math.abs(after.feet-before.feet)<2 && after.grounded, 'Space cannot jump while console is open');
      assert.equal(after.parryStart,before.parryStart); assert.equal(after.parryPending,false); assert.equal(after.parries,before.parries);
      assert.equal(after.dash,false); assert.equal(after.blink,false);
      const ratio=(measurement.final.worldMs-measurement.initial.worldMs)/(measurement.final.uiMs-measurement.initial.uiMs);
      assert(Math.abs(ratio-.20)<.02, 'World clock advances at one fifth of interface time');
      report.openTiming={...measurement, ratio,previousParry};
    });
    await step('stage-A-functions-reject-and-open-battery-does-not-regen', async () => {
      const result = await page.evaluate(() => {
        const r=window.__consoleScene().consoleRules; r.power=50;
        const results=[1,2,3,4,5,6,'orbital','platform'].map(key=>({key,begin:r.begin(key),fire:r.fire(key)}));
        return {results, power:r.power, worldMs:window.__consoleRead().worldMs};
      });
      report.fixtures.push({type:'partial-battery', power:50, purpose:'measure open no-regeneration without capacity saturation'});
      assert(result.results.every(row=>row.begin===false && row.fire===false)); assert.equal(result.power,50);
      const measured=await elapsedUI(1000); assert.equal(measured.final.console.power,50);
      assert(!measured.final.events.some(row=>row.type==='console-key-fire'));
      assert(measured.final.events.filter(row=>row.type==='console-key-reject').every(row=>row.reason==='busy'));
      report.pending=result;
    });
    await step('real-E-closes-and-restores-world-in200-UI-ms', async () => {
      await tap('e'); const close=await read(); assert.equal(close.console.isOpen,false);
      assert.equal(close.consoleControlsLocked,false); assert.equal(close.controlsLocked,false);
      const event=close.events.filter(row=>row.type==='console-close').at(-1); checkCoreEvent(event,'console-close'); assert.equal(event.reason,'manual');
      assert(close.worldScale>=.20 && close.worldScale<1, 'Recovery is gradual immediately after E');
      assert.equal(close.targetScale,1);
      await wait(at=>window.__consoleRead().uiMs>=at,event.uiMs+230); const recovered=await read();
      assert.equal(recovered.worldScale,1); report.ERecovery={close,event,recovered};
    });
    await step('real-E-and-Esc-repeat-without-leaking-control-lock', async () => {
      await tap('e'); assert.equal((await read()).console.isOpen,true); assert.equal((await read()).worldScale,.20);
      await tap('Escape'); const state=await read(); assert.equal(state.console.isOpen,false);
      assert.equal(state.consoleControlsLocked,false); assert.equal(state.controlsLocked,false);
      assert.equal(await page.evaluate(()=>window.__consoleScene().sys.isActive()),true,'Esc closes console instead of leaving formal scene');
      await settleRecovery();
    });
    await step('closed-online-power-recovers-one-per-world-second', async () => {
      report.fixtures.push({type:'partial-battery',power:40,purpose:'measure closed online world-clock regeneration'});
      const initial=await page.evaluate(()=>{window.__consoleScene().consoleRules.power=40;return window.__consoleRead();});
      await wait(at=>window.__consoleRead().worldMs>=at,initial.worldMs+1100);
      const final=await read(),elapsed=final.worldMs-initial.worldMs;
      assert(Math.abs(final.console.power-initial.console.power-elapsed/1000)<.03,'Closed online power recovers 1 per world second');
      report.onlineRegen={initial,final,elapsed};
    });
    await step('offline-world-deadline-no-regeneration-and-no-backlog', async () => {
      const initial=await page.evaluate(()=>{
        const s=window.__consoleScene();s.consoleRules.power=40;s.consoleRules.setOffline(1200);
        s.clocks.setWorldScale(.20,{reason:'acceptance-offline-clock'});
        return {...window.__consoleRead(),deadline:s.consoleRules.blockedUntil};
      });
      report.fixtures.push({type:'offline-duration-and-central-scale',durationMs:1200,worldScale:.20,power:40,purpose:'short deadline fixture, no clock timestamps changed'});
      const slow=await elapsedUI(1700); assert.equal(slow.final.console.online,false); assert.equal(slow.final.console.power,40);
      assert(slow.final.console.offlineRemainingMs>700, 'Offline deadline follows the slowed world clock');
      await tap('e'); const rejected=await read(); assert.equal(rejected.console.isOpen,false);
      const event=rejected.events.filter(row=>row.type==='console-key-reject').at(-1); assert.equal(event.reason,'offline'); checkCoreEvent(event,'console-key-reject');
      await wait(at=>window.__consoleRead().worldMs>=at,initial.deadline+240,15000);
      const restored=await read(); assert(restored.console.online);
      const expected=40+(restored.worldMs-initial.deadline)/1000;
      assert(Math.abs(restored.console.power-expected)<.03, 'Only time after offline deadline recharges, without backlog');
      await page.evaluate(()=>window.__consoleScene().clocks.setWorldScale(1,{reason:'acceptance-offline-complete'}));
      report.offline={initial,slow,rejected,restored,expected};
    });
    await step('real25-damage-support-projectile-forces-console-close', async () => {
      await tap('e'); const opened=await read(); assert(opened.console.isOpen); assert.equal(opened.worldScale,.20);
      const fixture=await page.evaluate(()=>{
        const s=window.__consoleScene(),e=s.encounter,k=e.pressure.support,p=s.player.body;
        const id='console-rules-released-bullet',x=p.left-260,y=p.center.y;
        const bullet={id,index:1,x,y,dx:1,dy:0,travel:0,sprite:k.sprite('blue_bullet_1','full_port_machine_bullet',x,y,.76).setRotation(0)};
        k.casts.add(id);k.bullets.push(bullet);
        return {type:'released-production-support-bullet',castId:id,x,y,direction:{x:1,y:0},damage:25,originalMovementAndCollision:true};
      });
      report.fixtures.push(fixture);
      await wait(id=>window.__consoleRead().logs.some(row=>row.kind==='player-hit' && row.castId===id),fixture.castId,10000);
      const final=await read(),hit=final.logs.find(row=>row.kind==='player-hit' && row.castId===fixture.castId);
      assert.equal(hit.source,'火力压制'); assert.equal(hit.amount,25); assert(hit.amount<150);
      assert.equal(final.console.isOpen,false);assert.equal(final.controlsLocked,false);assert.equal(final.consoleControlsLocked,false);
      const close=final.events.filter(row=>row.type==='console-close').at(-1);checkCoreEvent(close,'console-close');assert.equal(close.reason,'hit');
      assert(close.worldMs<=hit.at+2, 'Actual low damage closes console on its production hit frame');
      report.lowDamageHit={opened,fixture,hit,close,final};await settleRecovery();
    });
    await step('real-R-destroys-old-rules-and-restarts-clean-clocks', async () => {
      await tap('e'); assert((await read()).console.isOpen);
      const before=await page.evaluate(()=>{
        const s=window.__consoleScene();window.__oldConsoleRules=s.consoleRules;
        return {shutdownListeners:s.events.listenerCount('shutdown'),oldPower:s.consoleRules.power};
      });
      await tap('r');await wait(()=>{
        const s=window.__consoleScene();return s.ready && s.inspection && s.consoleRules!==window.__oldConsoleRules;
      });
      const cleanup=await page.evaluate(()=>{
        const s=window.__consoleScene(),old=window.__oldConsoleRules;
        s.consoleEffects.destroy(); // Restore the same explicitly unregistered Stage A fixture after R.
        return {oldDestroyed:old.destroyed,oldOpen:old.isOpen,oldEffects:old.effects.size,
          oldShutdownRegistered:s.events.listeners('shutdown').includes(old.onShutdown),
          newShutdownOccurrences:s.events.listeners('shutdown').filter(fn=>fn===s.consoleRules.onShutdown).length,
          shutdownListeners:s.events.listenerCount('shutdown')};
      });
      const state=await read();assert(cleanup.oldDestroyed);assert.equal(cleanup.oldOpen,false);assert.equal(cleanup.oldEffects,0);
      assert.equal(cleanup.oldShutdownRegistered,false);assert.equal(cleanup.newShutdownOccurrences,1);
      assert.equal(cleanup.shutdownListeners,before.shutdownListeners,'R does not accumulate shutdown listeners');
      assert.equal(state.console.isOpen,false);assert.equal(state.console.power,100);assert.equal(state.console.online,true);
      assert.equal(state.worldScale,1);assert.equal(state.consoleControlsLocked,false);assert.equal(state.controlsLocked,false);
      report.retry={before,cleanup,state};
    });
    report.status='PASS'; console.log('PASS Console rules acceptance: '+report.steps.length+' steps');
  } catch (error) {
    report.failedStep=current;report.failure=error.stack || String(error);console.error(`FAIL ${current}: ${error.message}`);process.exitCode=1;
    if(page){
      try{report.failureState=await read();}catch(e){report.stateReadError=String(e);}
      try{await page.screenshot({path:path.join(out,'FAIL.png')});}catch(e){report.screenshotError=String(e);}
    }
  } finally {
    if(context)await context.close();if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
    report.finished=new Date().toISOString();write();console.log('Evidence: '+out);
  }
})();
