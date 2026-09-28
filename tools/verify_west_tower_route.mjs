import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WestTowerWorld,FLOORS} from '../src/Systems/WestTowerWorld.js';
// Actual movement inputs from reset. Boss is disabled only to isolate route geometry.
const w=new WestTowerWorld({random:()=>.5});w.boss.active=false;const route=[];
const step=(s,input={})=>{for(let i=0;i<Math.ceil(s*120);i++)w.tick(1/120,input);};
const walk=x=>{for(let i=0;i<120*45&&Math.abs(w.player.x-x)>5;i++)w.tick(1/120,{dir:Math.sign(x-w.player.x)});assert.ok(Math.abs(w.player.x-x)<8,`walk ${x}: ${w.player.x},${w.player.y}`);};
const jump=x=>{let again=false;for(let i=0;i<120*4;i++){const p=w.player,second=!again&&i>5&&p.vy>=-90&&!p.grounded;if(second)again=true;w.tick(1/120,{dir:Math.abs(p.x-x)>5?Math.sign(x-p.x):0,jump:i===0||second});if(i>5&&p.grounded&&Math.abs(p.x-x)<8)break;}assert.ok(Math.abs(w.player.x-x)<8,`jump ${x}: ${w.player.x},${w.player.y}`);};
const calibrate=id=>{assert.equal(w.interaction()?.node?.id,id,JSON.stringify({x:w.player.x,y:w.player.y,surface:w.player.surface}));w.tick(1/120,{usePressed:true});let n=0;while(w.qte&&n++<4000){const q=w.qteState();w.tick(1/120,Math.abs(q.cursor-q.target)<.03?{judge:q.direction}:{});}assert.equal(w.energy[id].on,true);};
walk(2312);step(16.1,{useHeld:true});assert.equal(w.boxes[0].done,true);route.push('Reset → G E0 / repair');
walk(3310);for(const x of [3770,4190,4900,5430,5920,6470,6780])jump(x);step(7,{climb:1});assert.equal(w.player.y,FLOORS.B2);route.push('Double-jump across Cargo stacks → unlocked Cargo shaft → B2');
walk(6500);walk(4800);jump(4300);walk(3660);jump(3160);jump(2770);walk(2410);walk(2070);step(.8,{descend:true});calibrate('A');route.push('Pushable / explosive crate route → S through stair → A lighting');
walk(2410);walk(1010);walk(2600);jump(3130);jump(3750);walk(4900);jump(5500);jump(5980);walk(6380);calibrate('B');assert.equal(w.b1StairOpen,true);route.push('B2 stairs → B1 crates → push low-duct blocker → B calibration / turret 2');
// Use the same Cargo service route to return, with the repaired lights and open shortcut preserved.
step(1.4,{descend:true});assert.equal(w.player.y,FLOORS.B2);walk(6936);step(7,{climb:-1});assert.equal(w.player.y,FLOORS.G);walk(7850);assert.equal(w.interaction()?.node?.id,2);assert.equal(w.turrets[1].remaining,14);step(1.5,{useHeld:true});assert.ok(w.events.some(e=>e.type==='turret-fired'));route.push('B1 drop to B2 → Cargo ladder back to G → powered Defense turret fires');
const result={status:'pass',scope:'Uninterrupted model traversal from reset using movement, double jump, S, climbing, repair and gauge inputs. Boss disabled to isolate navigation; no player coordinate writes or review teleports.',elapsed:+w.time.toFixed(2),route};fs.writeFileSync('docs/map-rework/Left-tower-route-checks-v7.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
