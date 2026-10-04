// Compatibility entry: the 2026-10-03 valve rules supersede A/B calibration.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import './check_west_valves.mjs';
const f=Object.create(FullPortFacilities.prototype),nodes=[];
f.s={};f.d={controls:[{id:'A',kind:'dial'},{id:'B',kind:'dial'},{id:'G',kind:'power',x:1,y:2}],chuteGate:{x:0,y:0,w:10,h:10}};
f.node=(kind,id)=>{nodes.push({kind,id});return {};};f.renderer={sprite(){return {setVisible(){return this;}};}};
f.createControls();assert.deepEqual(nodes,[{kind:'power',id:'G'}],'obsolete dial devices never become interactive');
assert.equal(typeof FullPortFacilities.prototype.pauseDial,'undefined','no calibration minigame remains');
const source=readFileSync(new URL('../src/Systems/full-port/FullPortFacilities.js',import.meta.url),'utf8');
assert(!source.includes('this.dark'),'B1 has no conditional blackout layer');
assert(!source.includes('this.qte'),'calibration cannot immobilize the player');
assert(!source.includes('this.aDone')&&!source.includes('this.bDone'),'old energy completion flags are retired');
console.log('PASS retired A/B calibration: 5 integration assertions; valve replacement checks above');
