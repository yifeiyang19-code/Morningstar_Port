import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WestTowerWorld,FLOORS,BOX_SECONDS} from '../src/Systems/WestTowerWorld.js';

// Diagnostic probes of the current prototype, NOT acceptance tests asserting
// these design limitations should remain in future versions.
const pressure=[];
for(const [location,x,y] of [['G',2050,FLOORS.G],['5F',2050,FLOORS['5F']],['B1-east',6380,FLOORS.B1]]){
  const w=new WestTowerWorld();Object.assign(w.player,{x,y,grounded:true});
  for(let i=0;i<120*120;i++)w.tick(1/120);
  pressure.push({location,seconds:120,playerHp:w.player.hp,bossWarnings:w.events.filter(e=>e.type==='boss-warning').length,bossX:w.boss.x,bossY:w.boss.y});
}
const w=new WestTowerWorld(),initialHp=w.boss.hp,fuels=w.crates.filter(c=>c.explosive);
// Place Boss inside each explosion to measure the best-case damage ceiling.
// This is an upper bound, not evidence that all hits are achievable in play.
for(const c of fuels){
  Object.assign(w.player,{x:2050,y:FLOORS.G});
  Object.assign(w.boss,{x:c.x+c.w/2,y:c.y+c.h});
  w.damageCrate(c);
}
const report={
  scope:'Standalone WestTowerWorld sample only; original Cargo and P7 full map not revalidated',
  overall:'needs-revision',
  method:'Source inspection plus controlled simulation; not an uninterrupted combat playthrough',
  passivePressureProbes:pressure,
  bestCaseExplosives:{initialBossHp:initialHp,crateCount:fuels.length,damage:initialHp-w.boss.hp,remainingHp:w.boss.hp},
  repair:{boxes:w.boxes.length,secondsEach:BOX_SECONDS,minimumTotalSeconds:w.boxes.length*BOX_SECONDS},
  limitations:['No other Boss damage source in this sample','No completed combat victory loop','No proof of Boss pursuit reaching the 2F shuttle','No full P7 integration or all-skills validation']
};
assert.ok(report.bestCaseExplosives.remainingHp>0,'The design changed; revise the audit instead of preserving this limitation.');
fs.writeFileSync('docs/map-rework/Left-tower-design-audit-v5.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
