import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WestTowerWorld,FLOORS,WORLD,BOX_SECONDS,TURRET_SECONDS,body,overlap} from '../src/Systems/WestTowerWorld.js';
const report=[];
const fresh=(random=()=>.51)=>{const w=new WestTowerWorld({random});w.boss.active=false;return w;};
const seconds=(w,s,input={})=>{for(let i=0;i<Math.ceil(s*120);i++)w.tick(1/120,input);};
const place=(w,x,y,surface=null)=>Object.assign(w.player,{x,y,vx:0,vy:0,grounded:true,surface,jumps:0,climbing:false,descendHeld:false,dropThrough:null});
const walk=(w,x,limit=45)=>{for(let i=0;i<limit*120&&Math.abs(w.player.x-x)>5;i++)w.tick(1/120,{dir:Math.sign(x-w.player.x)});assert.ok(Math.abs(w.player.x-x)<7,`Cannot walk to ${x}: ${JSON.stringify(w.player)}`);};
function finishQte(w,id){
 const n=w.energy[id];place(w,n.x+n.w/2,n.y+n.h);assert.ok(w.startQte(id));
 let attempts=0;while(w.qte&&attempts++<4000){const q=w.qteState();w.tick(1/120,Math.abs(q.cursor-q.target)<.03?{judge:q.direction}:{});}
 assert.equal(n.round,6);assert.equal(n.on,true);
}
{
 const w=fresh(),e=w.boxes[0];assert.deepEqual(w.boxes.map(b=>b.id),['E0']);assert.equal(BOX_SECONDS,16);
 place(w,e.x+32,FLOORS.G);seconds(w,4,{useHeld:true,dir:1,jump:true});assert.equal(w.player.x,e.x+32);assert.equal(e.done,false);
 seconds(w,2);const saved=e.progress;place(w,2600,FLOORS.G);seconds(w,1,{useHeld:true});assert.equal(e.progress,saved);
 place(w,e.x+32,FLOORS.G);seconds(w,12.1,{useHeld:true});assert.equal(e.done,true);assert.equal(w.crownPowered,true);
 report.push('Only E0 remains; 16-second repair locks movement, preserves interruption and rejects remote progress; E0 powers Cargo access and roof lift');
}
{
 const w=fresh();place(w,6780,FLOORS.G);seconds(w,3,{descend:true,climb:1});assert.equal(w.player.y,FLOORS.G);
 assert.equal(w.callLift(w.freight,'B2'),false);assert.equal(w.callLift(w.freight,'B1'),false);
 w.boxes[0].done=true;seconds(w,7,{climb:1});assert.equal(w.player.y,FLOORS.B2);walk(w,6500);assert.equal(w.player.y,FLOORS.B2);
 walk(w,6936);seconds(w,7,{climb:-1});assert.equal(w.player.y,FLOORS.G);walk(w,7140);assert.equal(w.player.y,FLOORS.G);
 report.push('Cargo G↔B2 requires E0; continuous ladder descent, B2 west exit, return climb and G east exit; neither underground floor is a lift stop');
}
{
 const w=fresh();place(w,1100,FLOORS.G);
 for(const f of ['1F','2F','3F','4F','5F']){walk(w,1900);walk(w,1180);assert.ok(Math.abs(w.player.y-FLOORS[f])<8,`stairs ${f}`);if(f!=='5F')walk(w,1100);}
 place(w,2400,FLOORS.B2);walk(w,1040);assert.ok(Math.abs(w.player.y-FLOORS.B1)<4);
 assert.equal(w.activeRamps().filter(r=>r.requiresB).length,0);assert.ok(w.staticSolids().some(r=>r.id==='B1-G-hatch'));
 finishQte(w,'B');assert.equal(w.b1StairOpen,true);assert.equal(w.activeRamps().filter(r=>r.requiresB).length,2);
 place(w,1880,FLOORS.B1);walk(w,2600);walk(w,1880);assert.ok(Math.abs(w.player.y-FLOORS.G)<4,`B1 return stair: ${JSON.stringify(w.player)}`);
 // Descending the upper flight, then S releases the turning landing onto B1.
 walk(w,2600);w.tick(1/120,{descend:true});seconds(w,2);assert.equal(w.player.y,FLOORS.B1);
 report.push('All G→5F stairs ascend through actual movement; B2→B1 remains; first B success opens a physical G hatch and two flights with verified up/down travel');
}
{
 const w=fresh(),n=w.energy.A;place(w,n.x+56,FLOORS.B2);assert.ok(w.startQte('A'));assert.equal(w.judge(1),false);seconds(w,.5);assert.equal(w.judge(-1),true);w.cancelOperation();assert.equal(n.round,1);assert.equal(w.lightsB1,false);
 finishQte(w,'A');assert.equal(w.lightsB1,true);assert.equal(w.b1StairOpen,false);assert.equal(w.turrets.filter(t=>t.powered).length,0);
 for(const [random,id] of [[0,1],[.5,2],[.999,3]]){const v=fresh(()=>random);finishQte(v,'B');assert.deepEqual(v.turrets.filter(t=>t.powered).map(t=>t.id),[id]);assert.equal(v.turrets[id-1].remaining,TURRET_SECONDS);}
 finishQte(w,'B');seconds(w,90);assert.equal(w.turrets[1].remaining,TURRET_SECONDS,'Travel must not drain the battery');
 place(w,w.turrets[1].x+50,FLOORS.G);seconds(w,TURRET_SECONDS+.2,{useHeld:true});assert.equal(w.turrets[1].powered,false);assert.ok(w.events.some(e=>e.type==='turret-fired'));
 finishQte(w,'B');assert.equal(w.turrets.filter(t=>t.powered).length,1);assert.equal(w.b1StairOpen,true);
 report.push('A/B six-round gauges preserve progress; A restores lighting only; all three B random outcomes activate exactly one full turret; 14 seconds of firing drains it; B can recharge it without re-locking the stair');
}
{
 const w=fresh(),l=w.freight;assert.equal(l.floor,'5F');assert.equal(w.callLift(l,'G'),true);
 place(w,980,FLOORS.G);seconds(w,3);assert.equal(l.state,'moving');seconds(w,8);assert.equal(l.state,'open');assert.equal(l.floor,'G');
 walk(w,760);assert.equal(l.floor,'1F');assert.equal(w.player.y,FLOORS['1F']);assert.equal(l.state,'open');seconds(w,2);assert.equal(l.floor,'1F','No repeated teleport while inside');
 walk(w,980);assert.equal(l.exitRequired,false);walk(w,760);assert.equal(l.floor,'5F');assert.equal(w.player.y,FLOORS['5F']);
 walk(w,980);walk(w,760);assert.equal(l.floor,'1F');
 assert.equal(w.events.filter(e=>e.type==='lift-transfer').length,3);assert.equal(w.selectFloor('B2'),false);
 // Intermediate floors can call an unpowered lift too.
 walk(w,980);place(w,980,FLOORS['3F']);assert.ok(w.callLift(l,'3F'));seconds(w,6);walk(w,760);assert.equal(w.player.y,FLOORS['1F']);
 const v=fresh(),c=v.crown;assert.equal(v.callLift(c,'5F'),false);v.boxes[0].done=true;place(v,3160,FLOORS['5F']);assert.ok(v.callLift(c,'5F'));seconds(v,2);walk(v,2920);assert.equal(v.player.y,FLOORS.T);assert.equal(v.completed,true);seconds(v,2);assert.equal(c.floor,'T');walk(v,3160);walk(v,2920);assert.equal(v.player.y,FLOORS['5F']);
 report.push('Physical empty-car calling; automatic instant G→1F→5F and other-floor→1F; exit latch prevents loops; G-gated 5F↔T instant lift; actual boarding and exit motion tested');
}
{
 const w=fresh(),c=w.crates.find(c=>c.id==='duct-blocker');place(w,c.x-13,FLOORS.B1);const start=c.x;seconds(w,1,{dir:1});assert.ok(c.x-start>35&&c.x-start<50);const pushed=c.x;
 seconds(w,1,{dir:-1,useHeld:true});assert.ok(c.x<pushed-35,'Pull the same box back');assert.equal(overlap(body(w.player),c),false);
 const low=w.crates[0],upper=w.crates[1],old=upper.x;place(w,low.x-13,FLOORS.B2);seconds(w,.5,{dir:1});assert.ok(upper.x>old);assert.equal(upper.x,low.x);
 w.damageCrate(low);seconds(w,1);assert.equal(upper.y+upper.h,FLOORS.B2);
 const fuel=w.crates.find(c=>c.id==='fuel-B2');w.boss.active=true;w.boss.x=fuel.x+160;w.boss.y=FLOORS.B2;place(w,2100,FLOORS.B2);const hp=w.boss.hp;w.damageCrate(fuel);assert.equal(w.boss.hp,hp-70);assert.equal(w.boss.stunUntil,w.time+3);
 for(const cargo of w.crates.filter(c=>c.cargo))assert.ok(Math.abs(cargo.w/cargo.h-(cargo.color==='red'?438/233:450/234))<1e-10);
 const stack=w.crates.filter(c=>c.cargo&&c.x===5180);assert.equal(stack.length,3);const delta=stack.map(c=>c.x);assert.ok(w.pushCrate(stack[0],-8));assert.ok(stack.every((c,i)=>c.x===delta[i]-8));
 report.push('Push, pull, multi-level stack carrying, support destruction, explosive Boss damage/stun, all container texture aspect ratios preserved');
}
{
 for(const victim of ['player','boss']){const w=fresh();w.crates=w.crates.filter(c=>c.id==='crate-B2-east');const c=w.crates[0];c.y=FLOORS.B2-430;const a=w[victim];Object.assign(a,{x:c.x+c.w/2,y:FLOORS.B2});const hp=a.hp;seconds(w,1);assert.ok(a.hp<hp,`${victim} should be crushed`);assert.equal(overlap(body(a),c),false,`${victim} must not be trapped in landed solid`);assert.equal(c.destroyed,false);assert.equal(c.y+c.h,FLOORS.B2);}
 const w=fresh(),t=w.turrets[1];Object.assign(t,{powered:true,remaining:14});place(w,t.x+50,FLOORS.G);Object.assign(w.boss,{active:true,x:t.x-380,y:FLOORS.G,nextAttack:999,stunUntil:999});const hp=w.boss.hp;seconds(w,1.2,{useHeld:true});assert.ok(w.boss.hp<hp,'Actual turret projectile must hit Boss');
 const v=fresh(),u=v.turrets[1];Object.assign(u,{powered:true,remaining:14});place(v,u.x+50,FLOORS.G);Object.assign(v.boss,{active:true,x:u.x-500,y:FLOORS.G,nextAttack:999,stunUntil:999});v.layout.walls.push({id:'test-cover',x:u.x-250,y:FLOORS.G-300,w:60,h:300});seconds(v,1.5,{useHeld:true});assert.equal(v.boss.hp,420,'Real cover blocks turret rounds');
 report.push('Falling crates damage either actor and retain real landed collision without entombing them; turret rounds damage Boss and are blocked by geometry');
}
{
 const w=fresh();place(w,3160,FLOORS['2F']);w.activateShuttle();const s=w.shuttle;place(w,s.x+135,s.y,'shuttle');seconds(w,2);assert.ok(w.player.x>3450);w.damageShuttle();const y=w.player.y;seconds(w,.5);assert.ok(w.player.y>y);place(w,4610,FLOORS['2F']);w.activateShuttle();assert.equal(s.hp,2);
 report.push('Existing destructible shuttle still carries, drops and redeploys');
}
{
 const w=new WestTowerWorld();Object.assign(w.boss,{engaged:true,x:7200,y:FLOORS.B2});place(w,7800,FLOORS.G);
 let phased=false;for(let i=0;i<120*6;i++){w.tick(1/120);if(w.boss.quantum){phased=true;assert.equal(w.boss.mode,'flight');assert.equal(w.boss.attackCount,0);}}
 assert.ok(phased);assert.ok(Math.abs(w.boss.y-FLOORS.G)<5);assert.ok(w.boss.attackCount>0);
 report.push('Boss follows the underground return across structure, cannot attack while quantum phasing, and gives a fresh warning on arrival');
}
const result={status:'pass',checks:report,scope:'West Tower / Cargo playable sample with connected Defense battery; not merged into P7',world:WORLD};
fs.writeFileSync('docs/map-rework/Left-tower-runtime-checks.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
