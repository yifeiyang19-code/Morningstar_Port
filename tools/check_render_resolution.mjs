import assert from 'node:assert/strict';
import {GAME_WIDTH,GAME_HEIGHT,portScreenLayout} from '../src/Systems/ScreenLayout.js';
import {COMBAT_ZOOM} from '../src/Systems/CombatView.js';
import {fixedPortViews} from '../src/Systems/full-port/FullPortCapture.js';
import {REGIONS,WORLD} from '../src/Systems/full-port/FullPortLayout.js';
assert.deepEqual([GAME_WIDTH,GAME_HEIGHT,COMBAT_ZOOM],[1920,1080,.48]);
for(const [w,h] of [[1920,1080],[1280,720],[960,540]]){
 const l=portScreenLayout(w,h);
 for(const box of [l.mini,l.overview]){
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=w&&box.y+box.height<=h);
  assert.equal(box.width/box.height,WORLD.width/WORLD.height,'Maps keep their world aspect ratio');
 }
 assert.equal(l.mini.x+l.mini.width,w-18,'Minimap stays right aligned');
 assert.equal(l.overview.x+l.overview.width/2,w/2);
 assert.equal(l.overview.y+l.overview.height/2,h/2);
}
const before=fixedPortViews(1280,720,.32),after=fixedPortViews(GAME_WIDTH,GAME_HEIGHT);
assert.equal(after.length,8);assert.equal(new Set(after.map(v=>v.id)).size,8);
for(const [i,v] of after.entries()){
 assert.deepEqual(v.center,[REGIONS[i].entry[0],REGIONS[i].entry[1]-35]);
 assert.deepEqual(v.bounds,before[i].bounds,'Identical world framing before/after');
 assert.deepEqual(v.bounds.slice(2),[4000,2250]);
}
// Exercise the actual scene method: no fixed old-size viewport may remain in its wiring.
globalThis.Phaser={Scene:class{}};
const {default:FullPortScene}=await import('../src/Scenes/FullPortScene.js');
const scene={overviewOpen:false,player:{body:{center:{x:5000,y:3000}}},cameras:{main:{width:GAME_WIDTH,height:GAME_HEIGHT,zoom:COMBAT_ZOOM}},boss:{body:{x:6800,y:3000,width:100,height:160}}};
assert.equal(FullPortScene.prototype.canBossAttack.call(scene),true,'Boss inside newly configured view');
scene.boss.body.x=6870;assert.equal(FullPortScene.prototype.canBossAttack.call(scene),false,'Right edge must reject clipped margin');
scene.boss.body.x=5000;scene.overviewOpen=true;assert.equal(FullPortScene.prototype.canBossAttack.call(scene),false);
console.log('PASS: 1920×1080, identical world FOV, UI bounds, eight fixed centers, live scene visibility wiring.');
