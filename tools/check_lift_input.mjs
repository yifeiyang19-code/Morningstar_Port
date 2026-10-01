import assert from 'node:assert/strict';
import PlayerController from '../src/Controllers/PlayerController.js';
import InputBuffer from '../src/Systems/InputBuffer.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
globalThis.Phaser={Input:{Keyboard:{JustDown(k){const down=k.fresh;k.fresh=false;return !!down;}}}};
const s={time:{now:100},cursors:{space:{}},keyW:{},keyS:{},keyA:{},keyD:{},keyQ:{}};
const c=new PlayerController(s);c.inputBuffer=new InputBuffer(s);c.directionalDash={lastTap:{W:50,S:50},interrupt(){}};c.blinkAbility={interrupt(){}};
for(const key of ['W','S','A','D']){s['key'+key].fresh=true;c.sampleInput();assert.equal(s.inputState.jumpPressed,false);assert(s.inputState.dashTap[key]);}
s.cursors.space.fresh=true;c.sampleInput();assert.equal(s.inputState.jumpPressed,true);c.sampleInput();assert.equal(s.inputState.jumpPressed,false,'Holding space does not repeat');
for(const spec of buildFullPort().lifts)for(const direction of ['W','S']){
 const f=Object.create(FullPortFacilities.prototype),start=direction==='W'?Math.max(...spec.ys):Math.min(...spec.ys),l={...spec,y:start,at:spec.ys.indexOf(start),phase:'open',door:1,passenger:false};
 f.s=s;f.lifts=[l];f.gDone=true;f.e={say(){},log(){}};s.player={body:{center:{x:l.x+l.w/2},bottom:l.y}};s['key'+direction].fresh=true;c.sampleInput();f.handleLiftInput(c);
 assert.equal(l.phase,'closing');assert(l.passenger);assert.equal(l.ys[l.target],direction==='W'?Math.min(...spec.ys):Math.max(...spec.ys));
 assert.equal(s.inputState.dashTap.W,false);assert.equal(s.inputState.dashTap.S,false);assert.equal(s.inputState.jumpPressed,false);assert.equal(c.directionalDash.lastTap[direction],-Infinity);
}
console.log('PASS Space-only jump; all three lifts consume W/S before Dash, choose both endpoints, lock only after selection.');
