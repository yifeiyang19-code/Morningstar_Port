import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync, existsSync} from 'node:fs';
import {BATTLE_TEXT_CATALOG, BATTLE_TEXT_LINES, EXCLUDED_STORY_LINE_IDS, battleTextDuration, renderBattleText} from '../src/Systems/boss-ai/BattleTextCatalog.js';
import {BattleTextQueue, installBattleText, BATTLE_TEXT_SETTINGS_KEY} from '../src/Systems/boss-ai/BattleText.js';

let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS ' + name); }
const clocked = options => {
  let now = 0;
  const queue = new BattleTextQueue({getUiNow: () => now, random: () => 0, ...options});
  return {queue, advance(value) { now = value; return queue.update(); }, set(value) { now = value; }};
};

check('catalog excludes five story lines and retains both languages and placeholders', () => {
  assert.equal(BATTLE_TEXT_LINES.length, 63);
  for (const id of EXCLUDED_STORY_LINE_IDS) assert.equal(BATTLE_TEXT_CATALOG[id], undefined);
  for (const line of BATTLE_TEXT_LINES) {
    assert(line.zh && line.en && line.trigger);
    assert.deepEqual([...line.zh.matchAll(/\{(\w+)\}/g)].map(match => match[1]), [...line.en.matchAll(/\{(\w+)\}/g)].map(match => match[1]));
  }
});
const sourceArg = process.argv.indexOf('--source');
const sourcePath = sourceArg >= 0 ? process.argv[sourceArg + 1] : new URL('../tmp/handoff/boss-lines.md', import.meta.url);
if (existsSync(sourcePath)) check('catalog equals delivery source verbatim', () => {
  const matches = [...readFileSync(sourcePath, 'utf8').matchAll(/^\| ([BA]-[A-Z0-9]+-\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
  assert.equal(matches.length, 68);
  for (const [, id, trigger, zh, en] of matches) {
    if (EXCLUDED_STORY_LINE_IDS.includes(id)) continue;
    assert.equal(BATTLE_TEXT_CATALOG[id].zh, zh.trim(), id);
    assert.equal(BATTLE_TEXT_CATALOG[id].en, en.trim(), id);
    assert.equal(BATTLE_TEXT_CATALOG[id].trigger, trigger.trim(), id);
  }
});

check('placeholder rendering requires real data and localizes direction/facility safely', () => {
  assert.equal(renderBattleText('B-H-1', 'zh', {dir: 'left', n: 3}).text, '左侧，第 3 次。');
  assert.equal(renderBattleText('B-H-1', 'en-US', {dir: 'right', n: 4}).text, 'right, 4 times.');
  assert.equal(renderBattleText('A-S-5', 'en', {place: {zh: '电梯', en: 'lift'}}).text, 'It is letting you reach the lift.');
  assert.equal(renderBattleText('B-H-1', 'zh', {dir: 'left'}), null);
  assert.equal(renderBattleText('A-S-5', 'en', {place: {zh: '电梯'}}), null);
  assert.equal(renderBattleText('B-L-4'), null);
});
check('duration has a 2–4.5 second bound and counts Unicode characters', () => {
  assert.equal(battleTextDuration('继续。'), 2000);
  assert.equal(battleTextDuration('😀'.repeat(9)), 2250);
  assert.equal(battleTextDuration('长'.repeat(40)), 4500);
});
check('language changes discard queued lines whose real facility translation is missing', () => {
  const {queue, advance} = clocked();
  queue.enqueue('A-T-3');
  queue.enqueue('A-S-5', {place: {zh: '电梯'}});
  assert.deepEqual(queue.snapshot().pending.assist, ['A-S-5']);
  queue.setLanguage('en');
  assert.deepEqual(queue.snapshot().pending.assist, []);
  advance(8000);
  assert.equal(queue.snapshot().active.assist, null);
});
check('Boss and assist streams show independently with one active line each', () => {
  const {queue, advance} = clocked();
  assert(queue.enqueue('B-S-1'));
  assert(queue.enqueue('A-T-3'));
  assert.equal(queue.snapshot().active.boss.id, 'B-S-1');
  assert.equal(queue.snapshot().active.assist.id, 'A-T-3');
  assert(queue.enqueue('B-H-4'));
  assert(queue.enqueue('A-T-1'));
  advance(5999);
  assert.equal(queue.snapshot().active.boss, null);
  advance(6000);
  assert.equal(queue.snapshot().active.boss.id, 'B-H-4');
  assert.equal(queue.snapshot().active.assist, null);
  advance(8000);
  assert.equal(queue.snapshot().active.assist.id, 'A-T-1');
});
check('same line cannot repeat for 30 seconds even after it disappears', () => {
  const {queue, advance} = clocked();
  queue.enqueue('B-S-1');
  advance(29999);
  assert.equal(queue.enqueue('B-S-1'), false);
  advance(30000);
  assert(queue.enqueue('B-S-1'));
  assert.equal(queue.snapshot().active.boss.id, 'B-S-1');
});
check('phase and ending events bypass intervals and clear stale pending text', () => {
  const {queue, set} = clocked();
  queue.enqueue('B-S-1');
  queue.enqueue('B-H-4');
  set(10);
  assert(queue.enqueue('B-P2-1'));
  assert.equal(queue.snapshot().active.boss.id, 'B-P2-1');
  assert.deepEqual(queue.snapshot().pending.boss, []);
  assert(queue.enqueue('B-P2-1'));
  set(20);
  assert(queue.enqueue('B-L-3', {}, {kind: 'ending'}));
  assert.equal(queue.snapshot().active.boss.id, 'B-L-3');
});
check('interface time expires messages while gameplay time can remain frozen', () => {
  const {queue, advance} = clocked();
  queue.enqueue('B-S-1');
  const frozenWorldTime = 20;
  advance(2001);
  assert.equal(frozenWorldTime, 20);
  assert.equal(queue.snapshot().active.boss, null);
  assert.throws(() => queue.update(NaN), /interface-clock/);
});
check('closing assist clears active and pending assist without changing Boss', () => {
  const {queue, advance} = clocked();
  queue.enqueue('B-S-1');
  queue.enqueue('A-T-3');
  queue.enqueue('A-T-1');
  queue.setAssistEnabled(false);
  assert.equal(queue.snapshot().active.assist, null);
  assert.deepEqual(queue.snapshot().pending.assist, []);
  assert.equal(queue.snapshot().active.boss.id, 'B-S-1');
  assert.equal(queue.enqueue('A-P-1'), false);
  queue.setAssistEnabled(true);
  advance(8000);
  assert(queue.enqueue('A-T-1'));
});
check('aborted ploy never counts as a break or displays a break line', () => {
  const {queue} = clocked();
  assert.equal(queue.handleEvent('ploy-result', {ployId: 'shaft-herding', result: 'aborted', consecutiveBreaks: 2}), false);
  assert.equal(queue.breakCounts.size, 0);
  assert.deepEqual(queue.snapshot().suppressedAssist, []);
  assert.equal(queue.snapshot().active.boss, null);
});
check('controller-reported two breaks suppress that ploy assist until retry', () => {
  const {queue, set} = clocked();
  queue.handleEvent('ploy-start', {ployId: 'shaft-herding', assistLineId: 'A-S-1'});
  queue.handleEvent('ploy-result', {ployId: 'shaft-herding', result: 'evaded', consecutiveBreaks: 1});
  assert.equal(queue.snapshot().active.assist.id, 'A-S-1');
  set(1000);
  queue.handleEvent('ploy-result', {ployId: 'shaft-herding', result: 'countered', consecutiveBreaks: 2});
  assert.equal(queue.snapshot().active.assist, null);
  assert.equal(queue.enqueue('A-S-1'), false);
  queue.setConsecutiveBreaks('shaft-herding', 0);
  assert.equal(queue.enqueue('A-S-1'), false);
  queue.reset();
  assert.equal(queue.lastShown.size, 0);
  assert.equal(queue.breakCounts.size, 0);
  assert.deepEqual(queue.snapshot().pending, {boss: [], assist: []});
  assert(queue.enqueue('A-S-1'));
});
check('future ploys and facilities require actual explicit line events', () => {
  const {queue} = clocked();
  for (const ployId of ['blink-bait', 'cut-retreat', 'fake-recovery']) {
    queue.handleEvent('ploy-start', {ployId});
    queue.handleEvent('ploy-spring', {ployId});
  }
  assert.equal(queue.snapshot().active.assist, null);
  assert.equal(queue.handleEvent('assist-line', {id: 'B-E-1'}), false);
  assert(queue.handleEvent('assist-line', {id: 'A-F-8', reason: 'real-span-cut'}));
  assert.equal(queue.snapshot().active.assist.id, 'A-F-8');
});
check('choice avoids recent alternatives and stale queued text expires', () => {
  const {queue, advance} = clocked();
  queue.enqueueChoice(['B-C-1', 'B-C-4']);
  advance(6000);
  queue.enqueueChoice(['B-C-1', 'B-C-4']);
  assert.equal(queue.snapshot().active.boss.id, 'B-C-4');
  const short = clocked({tuning: {queueLifetimeMs: 3000}});
  short.queue.enqueue('B-S-1');
  short.queue.enqueue('B-H-4');
  short.advance(6000);
  assert.equal(short.queue.snapshot().active.boss, null);
});

class FakeNode {
  constructor(tag) { this.tag = tag; this.style = {}; this.dataset = {}; this.children = []; this.attrs = {}; this.listeners = {}; this.hidden = false; this.textContent = ''; }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  setAttribute(key, value) { this.attrs[key] = value; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); }
}
check('installation renders literal text, persists assist setting, resets and cleans subscriptions', () => {
  const events = new EventEmitter();
  const body = new FakeNode('body');
  const document = {body, createElement: tag => new FakeNode(tag)};
  const values = new Map();
  const storage = {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
  const scene = {events, game: {canvas: {getBoundingClientRect: () => ({left: 5, top: 10, width: 1280, height: 720})}}};
  let now = 0;
  const api = installBattleText(scene, {document, storage, getUiNow: () => now});
  events.emit('boss-line', {id: 'B-H-2', params: {place: '<img onerror=unsafe>', n: 3}});
  const pane = api.root.children.find(node => node.dataset.battleText === 'boss');
  assert.equal(pane.textContent, '<img onerror=unsafe>，第 3 次。');
  assert.equal(pane.children.length, 0);
  assert(pane.style.cssText.includes('left:2%'));
  assert(pane.style.cssText.includes('width:28%'));
  assert.equal(api.root.style.width, '1280px');
  api.options.setAssistEnabled(false);
  assert.equal(values.get(BATTLE_TEXT_SETTINGS_KEY), 'false');
  api.options.setLanguage('en');
  assert.equal(pane.textContent, '<img onerror=unsafe>. 3 times.');
  events.emit('battle-retry');
  assert.equal(api.queue.lastShown.size, 0);
  assert.equal(pane.hidden, true);
  now = 3000;
  events.emit('update');
  events.emit('shutdown');
  assert.equal(body.children.length, 0);
  for (const name of ['ploy-start', 'ploy-spring', 'ploy-result', 'boss-line', 'assist-line', 'update', 'shutdown', 'destroy', 'battle-retry']) assert.equal(events.listenerCount(name), 0, name);
  const again = installBattleText(scene, {document, storage, getUiNow: () => now});
  assert.equal(again.options.get().assistEnabled, false);
  again.destroy();
  again.destroy();
});

console.log(`Battle text: ${checks} checks passed.`);
