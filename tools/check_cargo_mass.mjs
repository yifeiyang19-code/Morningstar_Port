import assert from 'node:assert/strict';
import {buildFullPort,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
const d=buildFullPort(),m=d.cargoMass;
assert.equal(m.tiers.length,7,'Seven principal rack tiers');
assert(m.front.every(c=>c.loose&&!c.fixed),'All foreground storage crates must permit pushing');
for(const b of m.beams)assert(d.solids.some(r=>r.id===b.id)&&!d.platforms.some(r=>r.id===b.id),`${b.tag} is a solid beam, including its underside`);
assert.equal(d.cranes.length,2,'Exactly two portal cranes carry loads; summit frame and shore boom are separate');
assert(m.features.some(f=>f.tag==='C3')&&m.features.some(f=>f.tag==='D'));
assert(d.solids.some(p=>p.tag==='A2'&&p.x===3232&&p.y===4096&&p.x+p.w===4350),'Approved Cargo A2 remains at y4096 and joins R5 without a gap');
assert(d.platforms.some(p=>p.name==='Broken bridge main'&&p.x===3232&&p.y===128),'A1 is continuous with the tower roof');
assert(d.stairs.some(p=>p.tag==='E'&&p.x1===11064&&p.x2===11664),'Cargo has an actual playable quay slope');
const hit=(a,b)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)+.01&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y)+.01;
for(const plane of ['front','rear'])for(const c of m[plane]){
 const base=c.bearing==='G'?{x:160,y:6272,w:12454}:m[plane].find(b=>b.tag===c.bearing)||m.beams.find(b=>b.tag===c.bearing);
 assert(base,`${c.tag} has a named bearing`);assert.equal(c.y+c.h,base.y,`${c.tag} has zero vertical bearing gap`);
 assert(c.x>=base.x&&c.x+c.w<=base.x+base.w,`${c.tag} fully fits its bearing`);
 for(const p of m.posts)assert(!hit(c,p),`${c.tag} must not intersect ${p.tag}`);
 if(plane==='front')for(const b of m.beams)assert(!hit(c,b),`${c.tag} must not intersect beam ${b.tag}`);
}
for(const p of m.posts)assert.equal(p.y+p.h,6272,`${p.tag} reaches G`);
for(const b of m.beams)for(const tag of b.supports){const p=m.posts.find(p=>p.tag===tag);assert(p&&p.x>=b.x&&p.x+p.w<=b.x+b.w&&p.y<=b.y+b.h,`${b.tag} is borne by ${tag}`);}
assert(Math.abs(Math.min(...m.front.map(c=>c.y),...m.rear.map(c=>c.y))-2560)<=128,'Approved Cargo silhouette stays at y2560 independently of the rebuilt tower floors');
assert(m.front.some(c=>c.w===c.h)&&m.front.some(c=>c.w/c.h>=2),'Square and long front crates');
assert(m.front.some(c=>c.h===176)&&m.front.some(c=>c.h===512),'Several crate sizes');
assert(m.rear.length>m.front.length&&!d.crates.some(c=>c.plane==='rear'),'Rear cargo provides depth without hidden collision');
assert(m.front.filter(c=>c.maze).length>=40,'Physical maze has at least forty additional supported boxes');
for(const c of m.front){
 for(const other of m.front)if(other!==c)assert(!hit(c,other),`${c.tag} overlaps ${other.tag}`);
 for(const p of [...d.solids,...d.platforms])assert(!hit(c,p),`${c.tag} intersects platform/solid ${p.name}`);
 for(const p of d.art.filter(o=>o.kind==='cargoBlock'&&['DP1','DP2','CP'].includes(o.tag)))assert(!hit(c,p),`${c.tag} intersects frame ${p.tag}`);
}
for(const tier of m.tiers)assert(m.front.filter(c=>c.y+c.h===tier).length>=2,`Tier ${tier} contains several physical obstacles`);
for(const crane of d.cranes){const bottom=crane.clawY+20+74+crane.loadW*Math.sin(.13*.65)+crane.loadH;const left=crane.loadX-162-crane.loadH*Math.sin(.13*.65),right=crane.loadX+162+crane.loadW+crane.loadH*Math.sin(.13*.65);
 const top=Math.min(...[...m.front,...m.beams].filter(r=>r.x<right&&r.x+r.w>left&&r.y>=bottom).map(r=>r.y));
 assert(top-bottom>=Math.max(256,crane.loadH),`${crane.id} keeps a full crate height of clearance over its whole conservative swing envelope`);
}
console.log(`PASS whole Cargo: 7 tiers, ${m.front.length} front / ${m.rear.length} rear crates, A1/A2/A3, D, 2 loaded cranes + C3, dock slope, bearing and clearance checks.`);
