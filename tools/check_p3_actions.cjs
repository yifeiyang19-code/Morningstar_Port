const {chromium}=require('playwright');
const fs=require('fs');
const assert=require('assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/phaser.min.js',r=>r.fulfill({path:process.env.PHASER_TEST_FILE,contentType:'application/javascript'}));
  await page.route('**/src/main.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('new Phaser.Game(config);','window.__testGame=new Phaser.Game(config);')});});
  await page.goto('http://127.0.0.1:8000/?scene=rework&map=p3');
  await page.waitForFunction(()=>window.__testGame?.scene.getScene('MapReworkScene')?.encounter);
  await page.evaluate(()=>{
   window.actionSamples={};
   const s=window.__testGame.scene.getScene('MapReworkScene');
   s.events.on('postupdate',()=>{
    for(const [name,actor] of [['player',s.player],['boss',s.boss]]){
     const key=actor.anims.currentAnim?.key;if(!key)return;
     const id=name+':'+key;
     window.actionSamples[id]??={frames:[],sizes:[]};
     const sample=window.actionSamples[id],frame=actor.frame.name,size=[actor.body.width,actor.body.height];
     if(!sample.frames.includes(frame))sample.frames.push(frame);
     if(!sample.sizes.some(v=>v[0]===size[0]&&v[1]===size[1]))sample.sizes.push(size);
    }
   });
  });
  // Unsuccessful early parry must visibly finish all three stages.
  await page.keyboard.press('f',{delay:60});await page.waitForTimeout(600);
  await page.waitForFunction(()=>{const e=window.__testGame.scene.getScene('MapReworkScene').encounter;return e.action?.kind==='pulse'&&e.clock-e.action.at>710;});
  await page.keyboard.press('f',{delay:60});
  await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.parries===1);
  await page.screenshot({path:'docs/map-rework/P3-parry-action.png'});
  // Pause during success and verify both simulation time and sprite frame remain frozen.
  await page.keyboard.press('m',{delay:60});
  const before=await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return [s.encounter.clock,s.player.frame.name];});
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(()=>{const s=window.__testGame.scene.getScene('MapReworkScene');return [s.encounter.clock,s.player.frame.name];}),before);
  await page.keyboard.press('m',{delay:60});
  // Standing still subsequently exercises firing, hurt and death clips.
  await page.waitForFunction(()=>window.__testGame.scene.getScene('MapReworkScene').encounter.result==='defeat',null,{timeout:30000});
  await page.waitForTimeout(900);
  const samples=await page.evaluate(()=>window.actionSamples);
  for(const key of ['p3_parry_raise','p3_parry_hold','p3_parry_recover','p3_parry_success','player_hurt_anim','player_dead_anim'])assert(samples['player:'+key],key+' did not play');
  assert(samples['boss:p3_boss_fire']);assert(samples['boss:boss_hurt_anim']);
  assert(samples['boss:boss_walk_anim']?.frames.length>1,'Ground pursuit must advance walking frames');
  for(const [key,sample] of Object.entries(samples))assert.deepEqual(sample.sizes,key.startsWith('player:')?[[34,70]]:[[117,175.5]],key+' changed physics size');
  assert.deepEqual(errors,[]);
  fs.writeFileSync('docs/map-rework/P3-action-results.json',JSON.stringify({samples,errors,pause:true},null,2));
  console.log('Action stages, hit reactions, defeat, pause and constant body sizes passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});


