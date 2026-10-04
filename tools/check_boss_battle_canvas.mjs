import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {BattleTextQueue} from '../src/Systems/boss-ai/BattleText.js';
import {battleTextCanvasLayout, installBattleTextCanvas} from '../src/Systems/boss-ai/BattleTextCanvas.js';

let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log('PASS ' + name); };
class ObjectStub {
  constructor(scene, text = '') { this.scene = scene; this.text = text; this.cameraFilter = 0; this.visible = true; this.x = 0; this.y = 0; this.style = {}; }
  setScrollFactor(value) { this.scrollFactor = value; return this; }
  setDepth(value) { this.depth = value; return this; }
  setVisible(value) { this.visible = value; return this; }
  setOrigin(x, y) { this.originX = x; this.originY = y; return this; }
  setPosition(x, y) { this.x = x; this.y = y; return this; }
  setText(text) { this.text = text; return this; }
  setStyle(style) { Object.assign(this.style, style); return this; }
  setFixedSize(w, h) { this.fixedWidth = w; this.fixedHeight = h; return this; }
  destroy() { this.destroyed = true; this.scene = null; for (const child of this.list ?? []) child.destroy(); }
}
class CameraStub {
  constructor(id, width, height) { this.id = id; this.width = width; this.height = height; this.zoom = 1; }
  ignore(object) { if (object.isParent) for (const child of object.getChildren()) this.ignore(child); else object.cameraFilter |= this.id; return this; }
  setBackgroundColor(value) { this.backgroundColor = value; return this; }
  setZoom(value) { this.zoom = value; return this; }
  setScroll(x, y) { this.scrollX = x; this.scrollY = y; return this; }
  setViewport(x, y, width, height) { Object.assign(this, {x, y, width, height}); return this; }
}
function fixture(options = {}) {
  const scene = {events: new EventEmitter(), scale: {width: 1920, height: 1080}, children: {list: []}, inspection: false};
  scene.add = {
    container() { const root = new ObjectStub(scene); root.list = []; root.add = child => { root.list.push(child); child.parentContainer = root; scene.children.list = scene.children.list.filter(o => o !== child); return root; }; scene.children.list.push(root); return root; },
    text(x, y, text, style) { const object = new ObjectStub(scene, text); object.setStyle(style); scene.children.list.push(object); return object; }
  };
  const main = new CameraStub(1, 1920, 1080), originalUi = new CameraStub(2, 1920, 1080);
  main.zoom = 0.48; main.scrollX = 16000; main.scrollY = 3000;
  scene.uiCamera = originalUi;
  scene.cameras = {main, cameras: [main, originalUi], add(x, y, width, height) { const cam = new CameraStub(4, width, height); this.cameras.push(cam); return cam; },
    remove(camera) { this.cameras = this.cameras.filter(c => c !== camera); camera.destroyed = true; }};
  const world = new ObjectStub(scene), originalHud = new ObjectStub(scene);
  world.cameraFilter = 64; originalHud.cameraFilter = 1;
  scene.children.list.push(world, originalHud);
  const renderer = installBattleTextCanvas(scene, options);
  return {scene, renderer, world, originalHud, main, originalUi};
}

check('layout uses canvas size and reserves middle forty percent', () => {
  for (const [width, height] of [[1920, 1080], [1280, 720], [2560, 1440]]) {
    const l = battleTextCanvasLayout(width, height);
    assert.equal(l.panelWidth, Math.floor(width * 0.28));
    assert(l.boss.x + l.panelWidth <= width * 0.301);
    assert(l.assist.x - l.panelWidth >= width * 0.699);
    assert.equal(l.boss.y, Math.round(height * 0.92));
    assert.equal(l.assist.y, l.boss.y);
  }
  assert.throws(() => battleTextCanvasLayout(0, 1080));
});
check('new camera draws only its root and leaves original camera state unchanged', () => {
  const {renderer, world, originalHud, main, originalUi} = fixture();
  assert.equal(renderer.camera.zoom, 1);
  assert.equal(renderer.camera.backgroundColor, 'rgba(0,0,0,0)');
  assert.equal(renderer.camera.inputEnabled, false);
  assert.equal(renderer.root.cameraFilter & main.id, main.id);
  assert.equal(renderer.root.cameraFilter & originalUi.id, originalUi.id);
  assert.equal(renderer.root.cameraFilter & renderer.camera.id, 0);
  assert.equal(world.cameraFilter, 64 | 4);
  assert.equal(originalHud.cameraFilter, 1 | 4);
  assert.equal(main.zoom, 0.48);
  assert.equal(main.scrollX, 16000);
  renderer.destroy();
});
check('postupdate isolates new hazards and dynamically added cameras', () => {
  const {scene, renderer} = fixture();
  const hazard = new ObjectStub(scene); hazard.cameraFilter = 16; scene.children.list.push(hazard);
  const laterCamera = new CameraStub(8, 1920, 1080); scene.cameras.cameras.push(laterCamera);
  scene.events.emit('postupdate');
  assert.equal(hazard.cameraFilter, 16 | 4);
  assert.equal(renderer.root.cameraFilter & 8, 8);
  assert.equal(hazard.cameraFilter & 1, 0);
  renderer.destroy();
  assert.equal(hazard.cameraFilter, 16);
});
check('Group children inherit only the new camera exclusion', () => {
  const {scene, renderer} = fixture();
  const child = new ObjectStub(scene); child.cameraFilter = 32;
  const group = {isParent: true, getChildren: () => [child]};
  scene.children.list.push(group);
  scene.events.emit('postupdate');
  assert.equal(child.cameraFilter, 32 | 4);
  renderer.destroy();
  assert.equal(child.cameraFilter, 32);
});
check('a previously scanned Group excludes later members absent from the top-level display list', () => {
  const {scene, renderer} = fixture();
  const old = new ObjectStub(scene), later = new ObjectStub(scene); later.cameraFilter = 32;
  const members = [old], group = {isParent: true, getChildren: () => members};
  scene.children.list.push(group); renderer.update();
  members.push(later); renderer.update();
  assert.equal(later.cameraFilter, 32 | renderer.camera.id);
  assert.equal(scene.children.list.includes(later), false);
  renderer.destroy(); assert.equal(later.cameraFilter, 32);
});
check('real Layer semantics filter its display object without altering child camera bits', () => {
  const {scene, renderer} = fixture();
  const layer = new ObjectStub(scene), child = new ObjectStub(scene);
  layer.cameraFilter = 32; layer.getChildren = () => [child];
  scene.children.list.push(layer); renderer.update();
  assert.equal(layer.cameraFilter, 32 | renderer.camera.id);
  assert.equal(child.cameraFilter, 0);
  renderer.destroy(); assert.equal(layer.cameraFilter, 32); assert.equal(child.cameraFilter, 0);
});
check('initial active queue and language changes reuse one real-time schedule', () => {
  let now = 0, updates = 0;
  const queue = new BattleTextQueue({getUiNow: () => now});
  queue.enqueue('B-S-1'); queue.enqueue('A-S-1');
  const originalUpdate = queue.update.bind(queue);
  queue.update = (...args) => { updates++; return originalUpdate(...args); };
  const {renderer, scene} = fixture({queue});
  assert.equal(renderer.panes.boss.text, queue.active.boss.text);
  assert.equal(renderer.panes.assist.text, queue.active.assist.text);
  queue.setLanguage('en');
  scene.events.emit('postupdate');
  assert.equal(renderer.panes.boss.text, queue.active.boss.text);
  assert.equal(renderer.panes.assist.text, queue.active.assist.text);
  assert.equal(updates, 0);
  now = 5000; queue.update(); renderer.update();
  assert.equal(renderer.panes.boss.visible, false);
  assert.equal(renderer.panes.assist.visible, false);
  renderer.destroy();
});
check('shown strings are literal text and stale hidden events cannot erase the newer line', () => {
  const {scene, renderer} = fixture();
  const old = {flow: 'boss', id: 'old', text: 'old', shownAt: 1};
  const current = {flow: 'boss', id: 'new', text: '<script>{place}</script> & 玩家', shownAt: 2};
  scene.events.emit('battle-text-shown', old);
  scene.events.emit('battle-text-shown', current);
  scene.events.emit('battle-text-hidden', old);
  assert.equal(renderer.panes.boss.text, current.text);
  assert.equal(renderer.panes.boss.visible, true);
  scene.events.emit('battle-text-hidden', current);
  assert.equal(renderer.panes.boss.text, '');
  assert.equal(renderer.panes.boss.visible, false);
  renderer.destroy();
});
check('canvas resizing changes subtitle positions and wraps without world zoom influence', () => {
  const {scene, renderer, main} = fixture();
  main.zoom = 0.4896;
  scene.scale = {width: 2560, height: 1440};
  scene.events.emit('postupdate');
  assert.equal(renderer.camera.width, 2560); assert.equal(renderer.camera.height, 1440);
  assert.equal(renderer.panes.boss.x, Math.round(2560 * 0.02));
  assert.equal(renderer.panes.assist.x, Math.round(2560 * 0.98));
  assert.equal(renderer.panes.boss.y, Math.round(1440 * 0.92));
  assert.equal(renderer.panes.boss.fixedWidth, Math.floor(2560 * 0.28));
  assert.equal(renderer.camera.zoom, 1);
  assert.equal(main.zoom, 0.4896);
  renderer.destroy();
});
check('inspection, map and capture hide the root without pausing or resetting the queue', () => {
  const {scene, renderer} = fixture();
  scene.events.emit('battle-text-shown', {flow: 'assist', id: 'alert', text: '真实提示', shownAt: 1});
  for (const flag of ['inspection', 'overviewOpen', 'exporting']) {
    scene[flag] = true; renderer.update(); assert.equal(renderer.root.visible, false);
    assert.equal(renderer.panes.assist.text, '真实提示');
    scene[flag] = false; renderer.update(); assert.equal(renderer.root.visible, true);
  }
  renderer.destroy();
});
check('explicit visibility override supports caller suppression', () => {
  let hidden = true; const {renderer} = fixture({isHidden: () => hidden});
  assert.equal(renderer.root.visible, false);
  hidden = false; renderer.update(); assert.equal(renderer.root.visible, true);
  renderer.destroy();
});
check('retry clears both streams and shutdown removes handlers and only owned filter bits', () => {
  const {scene, renderer, world, originalHud} = fixture();
  scene.events.emit('battle-text-shown', {flow: 'boss', id: 'b', text: 'Boss'});
  scene.events.emit('battle-text-shown', {flow: 'assist', id: 'a', text: 'AI'});
  scene.events.emit('battle-retry');
  assert.equal(renderer.panes.boss.visible, false); assert.equal(renderer.panes.assist.visible, false);
  const camera = renderer.camera;
  scene.events.emit('shutdown');
  assert.equal(renderer.snapshot().destroyed, true);
  assert.equal(scene.events.listenerCount('battle-text-shown'), 0);
  assert.equal(scene.events.listenerCount('battle-text-hidden'), 0);
  assert.equal(scene.events.listenerCount('postupdate'), 0);
  assert.equal(scene.events.listenerCount('battle-retry'), 0);
  assert.equal(world.cameraFilter, 64); assert.equal(originalHud.cameraFilter, 1);
  assert.equal(scene.cameras.cameras.includes(camera), false);
  assert.equal(renderer.root.destroyed, true);
  renderer.destroy();
});
check('repeat installs reuse one camera and clean reinstall works after removal', () => {
  const {scene, renderer} = fixture();
  assert.equal(installBattleTextCanvas(scene), renderer);
  assert.equal(scene.cameras.cameras.length, 3);
  renderer.destroy();
  const next = installBattleTextCanvas(scene);
  assert.notEqual(next, renderer);
  assert.equal(scene.cameras.cameras.length, 3);
  next.destroy();
});
console.log('Battle text canvas checks: ' + checks + ' passed, 0 failed.');
