const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/acceptance/underwest-returns-20261004');
const expected={V1:[7350,7808],V2:[6800,7808],V3:[8050,7040],V4:[10320,7040]};
const targets=process.argv.find(v=>v.startsWith('--targets='))?.slice(10).split(',')||Object.keys(expected);
assert(targets.length&&targets.every(t=>expected[t]),'Use --targets=V1,V2,V3,V4');
const runId=new Date().toISOString().replace(/[:.]/g,'-')+'-'+targets.join('-');
const url=process.env.UNDERWEST_RETURN_URL||'http://localhost:8002/?scene=rework&map=full&area=underWest&underWestGreybox=1&v=underwest-returns';
const engineCache=path.join(root,'artifacts/acceptance/c3-impact-20261004/phaser-3.80.1.min.js');
const pw=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const report={runId,status:'RUNNING',url,cases:[],errors:[],ruleImplementation:'NOT TESTED: valve hits, three-branch unlock and Boss combat remain boss-core work.',scope:'Each valve has one initial placement only. Continuous A/D + Space route, with exactly one normal S drop-through from the contacted east ramp per case, to B2 shaft foot, then westward via middle B2-B1 ramp, retained B1 boxes and unlocked B1 return stairs to G. Cargo chute is a one-way descent; B2 foot is not the G mouth. Return opening is an explicit arena.unlockReturn() structural fixture after the B2-foot phase. No Dash/Blink, speed edits, crate edits or intermediate placements. S is used once on the real east ramp; its keydown and ramp contact are recorded.'};
const files=['src/Systems/full-port/regions/underWest.js','src/Systems/full-port/regions/interfaces.js','src/Systems/full-port/RampTraversal.js','src/PlayerAbilities/PlayerAbilityConfig.js','src/Systems/full-port/CratePush.js'];
report.sourceHashes=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(path.join(out,runId+'.json'),JSON.stringify(report,null,2));
(async()=>{
 assert(fs.existsSync(engineCache),'Cached Phaser 3.80.1 required: '+engineCache);
 const browser=await pw.chromium.launch({headless:true,channel:'msedge'});
 try{
  for(const target of targets){
   const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});
   const page=await context.newPage(),route={target,status:'RUNNING',placementCount:1,legs:[],samples:[],keyboardEvents:[],jumpPresses:[],fixtures:[],captures:[],errors:[]};
   report.cases.push(route);save();let held='';const lastDown=new Map();
   page.on('pageerror',e=>route.errors.push(String(e)));
   page.on('requestfailed',r=>route.errors.push(r.url()+':'+r.failure()?.errorText));
   const read=()=>page.evaluate(()=>{const s=window.__underWestReturn.s(),b=s.player.body;return {x:b.center.x,y:b.bottom,ground:!!(b.blocked.down||b.touching.down),clock:s.time.now,dash:s.playerController.directionalDash.isDashing,blink:s.playerController.blinkAbility.isBlinking,ramp:s.rampContact,jumps:s.jumpCount,vx:b.velocity.x,vy:b.velocity.y,returnOpen:!!s.facilities.returnUnlocked};});
   async function readCrates(){return page.evaluate(()=>{const s=window.__underWestReturn.s(),ids=new Set(s.layout.crates.filter(b=>b.x>=160&&b.x<10844&&b.y>=6376&&b.y<8192).map(b=>b.id));return s.crateSprites.filter(b=>ids.has(b.id)).map(b=>({id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,hp:b.hp}));});}
   async function evidence(){route.keyboardEvents=await page.evaluate(()=>window.__underWestReturn.keyboardEvents||[]);save();}
   async function hold(k){if(held===k)return;if(held)await page.keyboard.up(held);held='';if(k){let at=await read();if(lastDown.has(k)&&at.clock-lastDown.get(k)<320){await page.waitForTimeout(360);at=await read();assert(at.clock-lastDown.get(k)>280,'Neutral pause must avoid direction double-tap, without changing input rules');}await page.keyboard.down(k);lastDown.set(k,at.clock);}held=k;}
   async function until(fn,name){const deadline=Date.now()+45000;while(true){const s=await read();route.samples.push(s);assert(!s.dash&&!s.blink,'Only ordinary A/D + Space and one normal S drop-through, without Dash/Blink');if(fn(s))return s;assert(Date.now()<deadline,name+' stalled at '+s.x+','+s.y);await page.waitForTimeout(35);}}
   let prevClock;
   async function mark(name){const at=await read();route.legs.push({name,seconds:(at.clock-prevClock)/1000,at});prevClock=at.clock;await evidence();console.log(target+' PASS '+name);}
   // Keep the actual key down until the game acknowledges the jump. A 40ms tap
   // can disappear between slow scene updates; no frame or gameplay is forced.
   async function pressJump(label,ordinal){
    const before=await read(),press={label,ordinal,before,status:'PENDING'};route.jumpPresses.push(press);save();
    assert.equal(before.jumps,ordinal-1,label+' starts with the expected real jump count');
    try{
     await page.keyboard.down('Space');
     const deadline=Date.now()+6000;
     while(true){
      const s=await read();route.samples.push(s);assert(!s.dash&&!s.blink,'Jump acknowledgement does not use Dash/Blink');
      if(s.jumps===ordinal&&s.vy<0){press.confirmed=s;press.status='CONFIRMED';return s;}
      assert(Date.now()<deadline,label+' was not acknowledged as real jump '+ordinal+'; count='+s.jumps+', vy='+s.vy);
      await page.waitForTimeout(35);
     }
    }catch(e){press.status='FAIL';press.failure=String(e);throw e;}
    finally{
     await page.keyboard.up('Space');
     try{press.released=await read();await evidence();}catch(e){press.releaseEvidenceFailure=String(e);save();}
    }
   }
   // Coordinate goals only determine keyboard input and completion; never move an actor.
   async function go(name,x,y,jump=0,tolerance=20){
    let jumpAt=null,second=false;const deadline=Date.now()+45000;
    while(true){
     const s=await read();route.samples.push(s);assert(!s.dash&&!s.blink,'No Dash/Blink during '+name);
     if(Math.abs(s.x-x)<tolerance&&Math.abs(s.y-y)<11&&s.ground)break;
     assert(Date.now()<deadline,name+' stalled at '+s.x+','+s.y+'; wanted '+x+','+y);
     const k=Math.abs(s.x-x)>Math.min(10,tolerance/2)?(s.x<x?'d':'a'):'';await hold(k);
     if(jump&&jumpAt===null&&s.ground){jumpAt=(await pressJump(name+' first jump',1)).clock;}
     if(jump===2&&jumpAt!==null&&!second&&s.clock-jumpAt>450){await pressJump(name+' second jump',2);second=true;}
     await page.waitForTimeout(35);
    }
    await hold('');await mark(name);
   }
   async function photo(name){
    const at=await read();await page.evaluate(async({name,x,feet})=>{const s=window.__underWestReturn.s(),capture=(await import('/src/Systems/full-port/FullPortCapture.js')).default;await capture(s,{bounds:[x-2000,feet-1160,4000,2250],zoom:.48,filename:name+'.png'});},{name,x:at.x,feet:at.y});
    const a=await page.locator('[data-capture-file="'+name+'.png"]').evaluate(a=>({data:a.dataset.localArtifact,metadata:JSON.parse(a.dataset.capture)}));assert(!a.metadata.generated&&a.metadata.uiHidden);fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(a.data.split(',')[1],'base64'));route.captures.push({path:path.join(out,name+'.png'),...a.metadata});save();
   }
   try{
    await page.route('**/*phaser*.js',r=>r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(engineCache)}));
    await page.route('**/src/main.js*',async r=>{const response=await r.fetch(),src=(await response.text()).replace('new Phaser.Game(config);','const g=new Phaser.Game(config);window.__underWestReturn={s:()=>g.scene.getScene("FullPortScene"),keyboardEvents:[]};');assert(src.includes('window.__underWestReturn'),'Expose scene without changing gameplay');await r.fulfill({response,body:src});});
    await page.goto(url);await page.waitForFunction(()=>window.__underWestReturn?.s()?.ready,null,{timeout:60000});
    const fixture=await page.evaluate(({target,wanted})=>{const s=window.__underWestReturn.s(),v=s.layout.underWestValveStation.valves.find(v=>v.id===target);if(!v||v.x!==wanted[0]||v.feet!==wanted[1])throw Error('Valve geometry changed; update explicit route expectations');s.boss.body.enable=false;s.place(s.player,v.x,v.feet);const keyEvent=e=>{const b=s.player.body;window.__underWestReturn.keyboardEvents.push({type:e.type,code:e.code,repeat:e.repeat,trusted:e.isTrusted,clock:s.time.now,x:b.center.x,y:b.bottom,ramp:s.rampContact});};document.addEventListener('keydown',keyEvent);document.addEventListener('keyup',keyEvent);return {operation:'One initial placement at '+target+'; inspection Boss physics disabled only',position:[v.x,v.feet],phaser:Phaser.VERSION,eastRamp:s.layout.underWestValveStation.connections.find(r=>r.name.includes('east')).id};},{target,wanted:expected[target]});
    assert.equal(fixture.phaser,'3.80.1');route.fixtures.push(fixture);
    await page.waitForFunction(feet=>{const b=window.__underWestReturn.s().player.body;return Math.abs(b.bottom-feet)<5&&(b.blocked.down||b.touching.down);},expected[target][1]);
    route.start=await read();prevClock=route.start.clock;
    if(target==='V1'||target==='V2'){
     await go('B2 approach new V1 cover from west',7440,7808);
     await go('Space eastward over V1 cover [7660,7632,120,176]',8080,7808,1);
     await go('B2 east ramp low-end approach',9590,7808,0,8);

    }else{
     if(target==='V3'){
      await go('B1 east opening approach',9805,7040,0,6);
      await hold('d');await until(s=>s.ramp===fixture.eastRamp&&s.y>7090,'Fall from B1 opening onto real east ramp');await mark('B1 opening → east ramp contact');
     }
     await go('A descend real east ramp to B2',9590,7808,0,8);
    }
    await go('D contact real east ramp at 9660/7731.2',9660,7731.2,0,8);
    const dropBefore=await read();
    assert(dropBefore.ramp===fixture.eastRamp&&dropBefore.ground,'S drop-through starts on the real east ramp');
    await page.keyboard.press('s',{delay:40});
    await until(s=>Math.abs(s.y-7808)<8&&s.ground,'Single S drop-through reaches B2 floor');
    route.sDrop={operation:'Exactly one normal S key press on the real east ramp; existing drop-through rule only',before:dropBefore,after:await read(),expectedRamp:fixture.eastRamp};
    await mark('Single S drop-through east ramp → B2 floor');
    await go('D below east ramp toward B2 shaft foot',10320,7808);
    await go('B2 shaft foot reached (not Cargo G mouth)',10780,7808);
    route.b2Foot={...await read(),seconds:(prevClock-route.start.clock)/1000,description:'Inside west underground, left of the single-direction Cargo drop shaft. No return to G through this shaft is claimed.'};
    const before=await read();await page.evaluate(()=>window.__underWestReturn.s().arena.unlockReturn());const after=await read();
    assert(after.returnOpen,'Explicit return structure fixture must unlock');assert(Math.abs(before.x-after.x)<20&&Math.abs(before.y-after.y)<5,'Unlock fixture must not position the player');
    route.fixtures.push({operation:'arena.unlockReturn() at B2 foot; opens existing return hatch and requiresB surfaces only; NOT evidence of three valves being opened',before,after});
    route.gReturnStart=after;prevClock=after.clock;
    await go('B2 westward to V1 cover east side',7980,7808);
    await go('Space westward over new V1 cover',7350,7808,1);
    await go('B2 approach V2 cover east side',6770,7808);
    await go('Space westward over V2 cover [6480,7632,120,176]',6200,7808,1);
    await go('Middle B2-B1 ramp foot',5800,7808,0,8);
    await go('D climb middle ramp onto B1',6630,7040,0,8);
    await go('Space double-jump across middle opening onto retained small box',6050,6864,2);
    await go('Leave small box westward onto B1 floor',5650,7040);
    await go('Approach retained B1 stack [4850] from east',5440,7040);
    await go('Space double-jump onto retained B1 stack [4850]',5030,6688,2);
    await go('Leave retained stack [4850] westward',4650,7040);
    route.cratesBeforeRelocatedStack={at:await read(),boxes:await readCrates()};save();
    await go('Approach relocated retained B1 stack [3400] from east',4300,7040);
    await go('Space double-jump onto retained B1 stack [3400]',3570,6688,2);
    await go('Leave retained stack [3400] westward',3180,7040);
    await go('B1 existing return stair foot',1880,7040);
    route.b1ReturnStart=await read();
    await go('D lower return ramp to middle landing',2600,6656);
    await go('Space leave lower ramp onto middle landing',2400,6656,1);
    await go('A approach upper return ramp foot',2160,6656);
    await go('A upper return ramp reaches G',1788,6272);
    await go('Leave return aperture onto solid G floor',1700,6272);
    route.finish=await read();route.gReturnSeconds=(route.finish.clock-route.gReturnStart.clock)/1000;route.b1StairSeconds=(route.finish.clock-route.b1ReturnStart.clock)/1000;route.totalSeconds=(route.finish.clock-route.start.clock)/1000;
    await evidence();assert(route.placementCount===1);assert(route.keyboardEvents.length>0&&route.keyboardEvents.every(e=>['KeyA','KeyD','Space','KeyS'].includes(e.code)&&e.trusted),'Actual permitted keyboard events recorded');const sDown=route.keyboardEvents.filter(e=>e.code==='KeyS'&&e.type==='keydown');assert.equal(sDown.length,1,'Exactly one S keydown per complete return case');assert(sDown[0].trusted&&!sDown[0].repeat&&sDown[0].ramp===fixture.eastRamp,'The one trusted S keydown occurs on the real east ramp');assert.deepEqual(route.errors,[]);route.status='PASS';save();
    await photo(runId+'-'+target+'-G-return');console.log(target+' PASS valve → B2 foot '+route.b2Foot.seconds.toFixed(2)+'s; unlocked west return → G '+route.gReturnSeconds.toFixed(2)+'s');
   }catch(e){route.status='FAIL';route.failure=String(e.stack);try{route.last=await read();route.cratesAtFailure=await readCrates();await evidence();const failurePath=path.join(out,runId+'-'+target+'-FAIL.png');await page.screenshot({path:failurePath});route.failureScreenshot=failurePath;}catch(extra){route.evidenceFailure=String(extra);}save();console.error(target+' '+route.failure);}
   finally{await hold('').catch(()=>{});await context.close();}
  }
  report.status=report.cases.every(c=>c.status==='PASS')?'PASS':'FAIL';report.finished=new Date().toISOString();save();assert.equal(report.status,'PASS','Some real return routes failed; consult preserved run evidence');console.log('PASS all selected valve-to-B2-foot and explicit-unlocked-return-to-G cases: '+path.join(out,runId+'.json'));
 }finally{await browser.close();}
})().catch(e=>{if(report.status==='RUNNING'){report.status='FAIL';report.fatal=String(e.stack);save();}console.error(e.stack);process.exitCode=1;});
