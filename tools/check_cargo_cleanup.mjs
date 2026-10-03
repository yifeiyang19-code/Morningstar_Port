import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EventEmitter} from 'node:events';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import installCargoCleanup from '../src/Systems/full-port/regions/cargo.cleanup.js';

// Optional: node tools/check_cargo_cleanup.mjs path/to/layout-before.json
// The normal check uses only the committed fixture, never local acceptance artifacts.
const args=process.argv.slice(2);
assert(args.length<=1,'Usage: node tools/check_cargo_cleanup.mjs [baseline JSON]');
const d=buildFullPort(),shape=r=>[r.x,r.y,r.w,r.h],endpoints=r=>[r.x1,r.y1,r.x2,r.y2];
const west=r=>r.name==='Boarding gangway'&&r.x1===12100&&r.y1===6272&&r.x2===13350&&r.y2===5408;
assert(!d.stairs.some(west),'The Cargo-side boarding gangway has no walking surface');
assert(!d.art.some(west),'The removed gangway has no deck, joints or railing artwork');
assert.deepEqual(d.stairs.filter(r=>r.name==='Boarding gangway').map(endpoints),[
 [20770,5408,21700,6272],
],'The east boarding gangway remains the one unchanged ship entrance');
const approach=d.stairs.filter(r=>r.tag==='E');
assert.equal(approach.length,1,'Cargo keeps exactly one E approach');
assert.deepEqual(endpoints(approach[0]),[11064,4992,11664,4608]);
assert(d.art.some(o=>o.id===approach[0].id&&o.kind==='stairs'),'E retains its artwork binding');
const landing=d.solids.filter(r=>r.tag==='E landing');
assert.equal(landing.length,1,'E keeps one solid landing');
assert.deepEqual(shape(landing[0]),[11664,4608,550,72]);
assert(d.art.some(o=>o.id===landing[0].id),'E landing retains its artwork binding');
assert.deepEqual(d.stairs.filter(r=>r.name==='Drydock stair').map(endpoints),[
 [12614,6272,13000,6464],[13000,6464,13300,6656],[13300,6656,13600,6848],
 [20000,6848,20400,6656],[20400,6656,21020,6272],
],'All five drydock return slopes remain at their authored endpoints');
assert.deepEqual(d.solids.filter(r=>['dock west rim','dock east rim','drydock floor'].includes(r.name)).map(r=>[r.name,...shape(r)]),[
 ['dock west rim',11264,6272,1350,100],['dock east rim',21020,6272,996,100],
 ['drydock floor',12500,6848,8450,128],
],'Both banks and the continuous floor beneath the ship remain');

const committed=JSON.parse(fs.readFileSync(new URL('./fixtures/region-split-before.json',import.meta.url),'utf8')).layout;
// This historical fixture predates the approved merged east-ground interface;
// its sequential IDs are offset. Stable tags and every authored property are
// compared here; the optional current baseline also checks exact numeric IDs.
const authored=rows=>rows.map(({id,...properties})=>properties);
for(const field of ['front','beams','posts'])assert.deepEqual(authored(d.cargoMass[field]),authored(committed.cargoMass[field]),`Cargo ${field} geometry and authored properties remain unchanged`);
assert.deepEqual(authored(d.crates.filter(r=>r.cluster==='cargo')),authored(committed.crates.filter(r=>r.cluster==='cargo')),'Every real Cargo crate remains in the spawn/collision source');
for(const crate of d.cargoMass.front)assert.equal(d.crates.find(r=>r.id===crate.id),crate,'Every real crate keeps its actual source ID: '+crate.tag);
for(const beam of d.cargoMass.beams)assert(d.solids.some(r=>r.id===beam.id),'The load-bearing beam remains solid: '+beam.tag);
for(const post of d.cargoMass.posts)assert(d.art.some(r=>r.id===post.id),'The load-bearing post retains its presentation source: '+post.tag);
if(args.length){
 const before=JSON.parse(fs.readFileSync(args[0],'utf8')),expected=structuredClone(before);
 const removed=before.stairs.filter(west);
 assert.equal(removed.length,1,'Baseline must contain exactly the removed west gangway');
 const id=removed[0].id;
 assert.equal(before.art.filter(o=>o.id===id).length,1,'Baseline gangway must have one matching artwork entry');
 expected.stairs=expected.stairs.filter(r=>r.id!==id);
 expected.art=expected.art.filter(o=>o.id!==id);
 assert.deepEqual(d,expected,'Only the west gangway stair/art removal may differ from the supplied complete baseline');
}

// Run the actual regional policy against scene objects. Front and rear crates
// deliberately share texture families, so texture-only blanket hiding fails.
const sprite=(key,depth=-12,x=0,width=1024,scaleX=1)=>({
 texture:{key,getSourceImage:()=>({width,height:256})},depth,x,scaleX,visible:true,crop:null,
 setVisible(value){this.visible=value;return this;},
 setCrop(...value){this.crop=value;return this;},
});
const foreground=[sprite('cargo-final-built-crate-blue-123-123'),sprite('cargo-east-built-crate-red-262-123'),sprite('cargo-c1-post',-48),sprite('cargo-right-edge-mast-lower',-53)];
const rear=[sprite('cargo-final-built-crate-blue-123-123',-65),sprite('cargo-east-built-crate-red-262-123',-65)];
const walls=['cargo-c1-wall','cargo-c3-warehouse','cargo-wall-sample','cargo-west-neighbor-wall'].map(key=>sprite(key,-70));
const nightLeft=sprite('full-port-night',-280,0,1024,4),nightCross=sprite('full-port-night',-280,8192,1024,4),nightDock=sprite('full-port-night',-280,12288,1024,4);
const events=new EventEmitter(),scene={children:{list:[...foreground,...rear,...walls,nightLeft,nightCross,nightDock]},events};
const drawn=[],art={object(c,o){drawn.push(o);},wall(c,o){c.paint(o.name,o.x,o.y);},invalidate(){this.invalidations=(this.invalidations||0)+1;}};
const policy=installCargoCleanup(art,scene,d);
assert(foreground.every(o=>o.visible),'Cleanup must preserve physical foreground crates and structural columns');
assert([...rear,...walls].every(o=>!o.visible),'Rear crates and regional wall images are hidden');
assert(!nightLeft.visible,'Night scenery entirely inside Cargo/west is hidden');
assert(nightCross.visible&&nightCross.crop,'A night image spanning the regional boundary is cropped');
const [cropX,,cropWidth]=nightCross.crop;
assert.equal(nightCross.x+cropX*nightCross.scaleX,11264,'The retained night image begins exactly at Dock');
assert.equal(cropWidth*nightCross.scaleX,1024,'The Dock portion of the boundary image is retained');
assert(nightDock.visible&&nightDock.crop===null,'Dock night scenery remains visible');

// Minimal canvas clipping semantics, independent of the cleanup policy: parity
// of rectangular subpaths models Canvas evenodd clips at actual paint probes.
const painted=[],canvas={paths:[],clips:[],stack:[],
 save(){this.stack.push([...this.clips]);},restore(){this.clips=this.stack.pop();},
 beginPath(){this.paths=[];},rect(...r){this.paths.push(r);},
 clip(rule){assert.equal(rule,'evenodd');const paths=this.paths.map(r=>[...r]);this.clips.push((x,y)=>paths.filter(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h).length%2===1);},
 paint(name,x,y){if(this.clips.every(test=>test(x,y)))painted.push(name);},
};
const view={x:0,y:0,w:32768,h:8192};
for(const [name,x,y] of [['west wall',1500,3000],['cargo wall',8500,5000],['west underground',8500,7000],['dock wall',12000,5000]])art.wall(canvas,{name,x,y},view);
assert.deepEqual(painted,['west underground','dock wall'],'Wall masking removes only Cargo/west above ground and preserves adjacent regions');
assert.equal(canvas.stack.length,0,'Wall mask restores the drawing state');
for(const o of d.art.filter(o=>['Cargo quiet backdrop','Cargo distant silhouette','Cargo rear stack','West enclosed interior'].includes(o.name)))art.object(canvas,o,view);
assert.equal(drawn.length,0,'Actual greybox/rear-wall source objects cannot reappear through chunk rendering');
for(const o of [...d.cargoMass.posts,...d.cargoMass.beams])art.object(canvas,o,view);
assert.equal(drawn.length,d.cargoMass.posts.length+d.cargoMass.beams.length,'All actual Cargo posts and load decks reach the renderer');
const lateFront=sprite('cargo-east-built-crate-yellow-184-123'),lateRear=sprite('cargo-east-built-crate-yellow-184-123',-65);
scene.children.list.push(lateFront,lateRear);
events.emit('postupdate');
assert(lateFront.visible&&!lateRear.visible,'Late-created real crates remain visible while late scenery is cleared');
walls[0].visible=true;art.invalidate();
assert.equal(art.invalidations,1,'The original chunk invalidation still runs');
assert(!walls[0].visible&&foreground.every(o=>o.visible),'Chunk rebuild cannot restore removed backgrounds or hide real cargo');
assert.equal(events.listenerCount('postupdate'),1);
events.emit('shutdown');
assert.equal(events.listenerCount('postupdate'),0,'Scene shutdown removes the cleanup listener');
assert.equal(typeof policy.sync,'function');

console.log(`PASS Cargo cleanup: west gangway removed; E/east gangway/5 drydock slopes and floor retained; ${d.cargoMass.front.length} real crates, ${d.cargoMass.beams.length} load decks and ${d.cargoMass.posts.length} posts unchanged; foreground visibility, regional wall/night masks, late sprites and lifecycle${args.length?'; complete baseline differs only by the west gangway':''}. Real player traversal and visual approval remain separate.`);
