const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),acceptanceRoot=path.join(root,'artifacts/acceptance');
const outOption=process.argv.find(v=>v.startsWith('--out='));assert(!outOption||outOption.slice(6).trim(),'--out requires a directory');
const out=path.resolve(root,outOption?outOption.slice(6):'artifacts/acceptance/underwest-valve-revised-20261004');
const assertInside=(base,target)=>{const relative=path.relative(base,target);assert(relative&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Output directory must stay inside this worktree artifacts/acceptance');};
const realDirectory=directory=>{const suffix=[];let existing=directory;while(!fs.existsSync(existing)){suffix.unshift(path.basename(existing));existing=path.dirname(existing);}return path.resolve(fs.realpathSync(existing),...suffix);};
assertInside(acceptanceRoot,out);assertInside(realDirectory(acceptanceRoot),realDirectory(out));fs.mkdirSync(out,{recursive:true});
const pw=createRequire(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'))('playwright');
const connectionOnly=process.argv.includes('--connections-only'),photoOnly=process.argv.includes('--photos-only');
const report={status:'FAIL',outputDirectory:out,routes:[],captures:[],errors:[],scope:'Four independent continuous A/D + Space routes from Cargo G shaft lip, including descent. One initial local placement and G-on fixture per route; no Dash/Blink/intermediate positioning.'};
const save=()=>fs.writeFileSync(path.join(out,connectionOnly?'result-connections.json':photoOnly?'capture-only.json':'result.json'),JSON.stringify(report,null,2));
(async()=>{const browser=await pw.chromium.launch({headless:true,channel:'msedge'});let page;try{
 page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});await page.route('**/*phaser.min.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'artifacts/acceptance/c3-impact-20261004/phaser-3.80.1.min.js'))}));page.on('pageerror',e=>report.errors.push(String(e)));page.on('requestfailed',r=>report.errors.push(r.url()+':'+r.failure()?.errorText));
 await page.route('**/src/main.js*',async r=>{const response=await r.fetch();const src=(await response.text()).replace('new Phaser.Game(config);','const g=new Phaser.Game(config);window.__valve={s:()=>g.scene.getScene("FullPortScene")};');await r.fulfill({response,body:src});});
 const read=()=>page.evaluate(()=>{const s=window.__valve.s(),b=s.player.body;return {x:b.center.x,y:b.bottom,ground:!!(b.blocked.down||b.touching.down),clock:s.time.now,dash:s.playerController.directionalDash.isDashing,blink:s.playerController.blinkAbility.isBlinking,ramp:s.rampContact};});
 async function photo(name,bounds,zoom=.48){await page.evaluate(async({name,bounds,zoom})=>{const s=window.__valve.s(),capture=(await import('/src/Systems/full-port/FullPortCapture.js')).default;await capture(s,{bounds,zoom,filename:name+'.png'});},{name,bounds,zoom});const a=await page.locator('[data-capture-file="'+name+'.png"]').evaluate(a=>({data:a.dataset.localArtifact,metadata:JSON.parse(a.dataset.capture)}));assert(!a.metadata.generated&&a.metadata.uiHidden);fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(a.data.split(',')[1],'base64'));report.captures.push(a.metadata);save();}
 let held='';async function key(k){if(held===k)return;if(held)await page.keyboard.up(held);if(k)await page.keyboard.down(k);held=k;}
 async function until(fn,route,name){const t=Date.now()+45000;while(true){const s=await read();route.samples.push(s);assert(!s.dash&&!s.blink,'Only ordinary run/jump is used');if(fn(s))return s;assert(Date.now()<t,name+' stalled at '+s.x+','+s.y);await page.waitForTimeout(35);}}
 const targets=(process.argv.find(v=>v.startsWith('--targets='))?.slice(10).split(',')||['V1','V2','V3','V4']);
 for(const target of (connectionOnly?[]:targets)){
  await page.goto('http://localhost:8002/?scene=rework&map=full&area=underWest&underWestGreybox=1&v=valve-revised');await page.waitForFunction(()=>window.__valve?.s()?.ready,null,{timeout:60000});
  await page.evaluate(()=>{const s=window.__valve.s();s.facilities.gDone=true;s.facilities.gRemaining=90;s.arena.setGateOpen(s.layout.chuteGate,true);s.boss.body.enable=false;s.place(s.player,10912,6272);});
  if(photoOnly){const v=await page.evaluate(id=>window.__valve.s().layout.underWestValveStation.valves.find(v=>v.id===id),target);await page.evaluate(v=>{const s=window.__valve.s();s.place(s.player,v.x+(v.id==='V4'?140:-160),v.feet);s.boss.setOrigin(.5,1).setScale(400/s.boss.frame.realHeight).setPosition(8560,7040);},v);await photo(target+'-formal-camera',[v.x-2000,v.feet-1160,4000,2250]);continue;}
  await page.waitForFunction(()=>{const b=window.__valve.s().player.body;return Math.abs(b.bottom-6272)<4&&(b.blocked.down||b.touching.down);});held='';
  const route={target,start:await read(),legs:[],samples:[],placementCount:1};report.routes.push(route);const start=route.start.clock;let prev=start;
  async function mark(name){const s=await read();route.legs.push({name,seconds:(s.clock-prev)/1000,at:s});prev=s.clock;save();}
  await key('d');await until(s=>s.x>=11030,route,'enter real open chute');await key('');await until(s=>s.y>=7700,route,'descend chute');await key('a');await until(s=>s.x<=10800&&s.ground&&Math.abs(s.y-7808)<8,route,'leave shaft into B2');await mark('G入口→B2井脚');
  if(target==='V1'||target==='V2'){
   const x=target==='V1'?7350:6800;
   await until(s=>s.x<=7980&&s.ground,route,'new V1 cover approach');await mark('井脚→中段掩体东侧');await page.keyboard.press('Space',{delay:40});
   if(target==='V2'){await until(s=>s.x<=7356&&s.ground,route,'reach revised V1 bay');await mark('单跳越掩体→V1');}
   await until(s=>s.x<=x+6&&s.ground&&Math.abs(s.y-7808)<8,route,'reach '+target);await key('');await mark(target==='V1'?'单跳越掩体→V1':'V1→V2');
  }else{
   await until(s=>s.x<=9604,route,'east ramp foot');await mark('井脚→东坡脚');await key('d');
   await until(s=>s.x>=10230&&s.ground&&Math.abs(s.y-7040)<8,route,'east ramp ascent');await mark('东坡→B1');
   if(target==='V3'){await page.keyboard.press('Space',{delay:40});await key('a');await until(s=>s.x<=9790&&s.ground&&Math.abs(s.y-7040)<8,route,'jump east opening');await mark('单跳越东开口');await until(s=>s.x<=8056&&s.ground&&Math.abs(s.y-7040)<8,route,'V3');await key('');await mark('B1→V3');}
   else{await until(s=>s.x>=10314&&s.ground&&Math.abs(s.y-7040)<8,route,'V4');await key('');await mark('B1→V4');}
  }
  route.finish=await read();route.seconds=(route.finish.clock-start)/1000;route.status=route.seconds<=15?'PASS':'OVER_15_SECONDS';save();console.log(target+' '+route.seconds.toFixed(2)+'s '+route.status);
  const v=await page.evaluate(id=>window.__valve.s().layout.underWestValveStation.valves.find(v=>v.id===id),target);
  await page.evaluate(v=>{const s=window.__valve.s();s.boss.setOrigin(.5,1).setScale(400/s.boss.frame.realHeight).setPosition(v.x+500,v.feet);},v);
  await photo(target+'-formal-camera',[v.x-2000,v.feet-1160,4000,2250]);
 }
 if(!connectionOnly)await photo('UnderWest-revised-whole',[96,6160,11320,1960],.32);
 if(photoOnly){assert.deepEqual(report.errors,[]);report.status='PASS_CAPTURE';save();console.log('PASS final revised captures '+out);return;}
 if(connectionOnly){await page.goto('http://localhost:8002/?scene=rework&map=full&area=underWest&underWestGreybox=1&v=connections');await page.waitForFunction(()=>window.__valve?.s()?.ready,null,{timeout:60000});}
 // Both new connections are tested bidirectionally in one extra locally-started
 // structural case. This is separate from the four entry-to-valve speed runs.
 await key('');await page.evaluate(()=>{const s=window.__valve.s();s.place(s.player,10240,7040);});await page.waitForTimeout(350);
 const connection={target:'both-connections-return',samples:[],steps:[]};report.connection=connection;
 await key('a');await until(s=>s.x<=9600&&Math.abs(s.y-7808)<8&&s.ground,connection,'east slope down');connection.steps.push('east B1→B2');
 await until(s=>s.x<=7980&&s.ground,connection,'cover one approach');await page.keyboard.press('Space',{delay:40});await until(s=>s.x<=6770&&s.ground,connection,'cover two approach');await page.keyboard.press('Space',{delay:40});await until(s=>s.x<=5804&&Math.abs(s.y-7808)<8&&s.ground,connection,'middle foot');await key('d');await until(s=>s.x>=6630&&Math.abs(s.y-7040)<8&&s.ground,connection,'middle up');connection.steps.push('middle B2→B1');
 await key('a');await until(s=>s.x<=5800&&Math.abs(s.y-7808)<8&&s.ground,connection,'middle down');connection.steps.push('middle B1→B2');await key('');connection.status='PASS';
 assert.deepEqual(report.errors,[]);assert(report.routes.every(r=>r.status==='PASS'),'Every entry-to-valve route <=15 sec');report.status=connectionOnly?'PASS_CONNECTIONS':'PASS';save();console.log('PASS four entry timings, fixed-camera captures and both ramp directions: '+out);
}catch(e){report.failure=String(e.stack);if(page){report.last=await page.evaluate(()=>{const s=window.__valve?.s();return s&&{x:s.player.body.center.x,y:s.player.body.bottom};});await page.screenshot({path:path.join(out,'FAIL.png')});}save();throw e;}finally{await browser.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
