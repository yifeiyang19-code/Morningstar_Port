import assert from 'node:assert/strict';
import FullPortArena from '../src/Systems/full-port/FullPortArena.js';
import {bridgeTarget,cutBridge} from '../src/Systems/full-port/FullPortBridgeCut.js';
let passed=0;const check=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
function setup(){const s={art:{invalidate(){}},platformBodies:{}},a=s.arena=new FullPortArena(s);a.createTiledMapOrAdapter();s.layout=a.data;
 a.createStaticRect=(name,x,y,w,h)=>({body:{enable:true,x,y,width:w,height:h},destroy(){this.body.enable=false;this.destroyed=true;}});
 for(const r of [...a.data.solids,...a.data.platforms].filter(r=>!r.requiresB))a.bindings.set(r.id,a.createStaticRect(r.name,r.x,r.y,r.w,r.h));return s;}
check('only live main bridge near actor feet is selected',()=>{const s=setup();assert(bridgeTarget(s,14000,480));assert.equal(bridgeTarget(s,14000,700),null);assert.equal(bridgeTarget(s,14000,1392),null);const t=bridgeTarget(s,14000,480);s.arena.open(t.row);assert.equal(bridgeTarget(s,14000,480),null);});
check('middle cut splits exact physics, art, data and navigation intervals',()=>{const s=setup(),a=s.arena,t=bridgeTarget(s,14000,480),old=a.bindings.get(t.row.id),solids=JSON.stringify(a.solidRects);
 assert.equal(cutBridge(s,t,13800,14500),700);assert(old.destroyed);assert.equal(JSON.stringify(a.solidRects),solids);
 const parts=a.data.platforms.filter(r=>r.fractureRoot===t.rootId);assert.deepEqual(parts.map(r=>[r.x,r.w]),[[12960,840],[14500,2640]]);
 for(const p of parts){assert(a.bindings.has(p.id));assert(a.platformRects.some(r=>r[0]===p.x&&r[2]===p.w));assert(a.data.art.some(r=>r.id===p.id&&r.w===p.w));assert(a.data.art.some(r=>r.kind==='trussRun'&&r.x===p.x&&r.w===p.w));}
 assert(!a.allRects.some(r=>r[1]===480&&r[0]<14500&&r[0]+r[2]>13800));assert.equal(bridgeTarget(s,14000,480),null);
});
check('repeated and overlapping cuts never restore geometry',()=>{const s=setup(),t=bridgeTarget(s,14000,480);assert.equal(cutBridge(s,t,13800,14000),200);assert.equal(cutBridge(s,t,13800,14000),0);assert.equal(cutBridge(s,t,13900,14200),200);assert.equal(cutBridge(s,t,14200,14500),300);assert.equal(s.arena.data.platforms.filter(r=>r.fractureRoot===t.rootId).reduce((n,r)=>n+r.w,0),t.rect[2]-700);});
check('unlimited cumulative cuts can remove every main bridge without extra platforms',()=>{const s=setup(),a=s.arena,original=a.data.platforms.filter(r=>r.breakable).map(r=>({...r})),other=a.data.platforms.filter(r=>!r.breakable).map(r=>r.id);let total=0;
 for(const r of original){const t=bridgeTarget(s,r.x+1,r.y);for(let x=r.x;x<r.x+r.w;x+=700)total+=cutBridge(s,t,x,x+700);}
 assert.equal(total,original.reduce((n,r)=>n+r.w,0));assert.equal(a.data.platforms.filter(r=>r.breakable).length,0);assert.deepEqual(a.data.platforms.map(r=>r.id),other);assert(!a.data.art.some(r=>r.kind==='trussRun'));
});
check('cuts preserve unrelated coincident surfaces and other roots',()=>{const s=setup(),a=s.arena,t=bridgeTarget(s,14000,480),copy=[...t.rect],other=bridgeTarget(s,18000,288);a.platformRects.push(copy);a.sync();cutBridge(s,t,13800,14500);assert(a.allRects.includes(copy));assert(a.bindings.has(other.row.id));});
check('baseline Arena compatibility also removes one-way navigation and truss',()=>{const s=setup(),a=s.arena,t=bridgeTarget(s,14000,480);a.rectBindings=undefined;a.open=r=>{a.bindings.get(r.id)?.destroy();a.bindings.delete(r.id);a.data.art=a.data.art.filter(o=>o.id!==r.id);a.sync();};cutBridge(s,t,13800,14500);assert(!a.allRects.some(r=>r[1]===480&&r[0]<14500&&r[0]+r[2]>13800));assert(!a.data.art.some(r=>r.kind==='trussRun'&&r.x===12960&&r.w===4180));});
console.log(`PASS bridge cut: ${passed} scenarios`);
