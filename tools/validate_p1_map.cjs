const fs = require('node:fs');
const assert = require('node:assert/strict');
const map = JSON.parse(fs.readFileSync('assets/tilemaps/MorningstarPort_P1.json','utf8'));
const layer = name => map.layers.find(l => l.name === name).objects;
const solids = layer('COLLISION_SOLID');
const objects = map.layers.flatMap(l=>l.objects);
assert.equal(new Set(objects.map(o=>o.id)).size,objects.length,'duplicate Tiled object IDs');
for (const o of [...solids,...layer('COLLISION_ONEWAY')]) {
  assert(o.width>0 && o.height>0 && !o.rotation,`invalid collision: ${o.name}`);
  assert(o.x>=0 && o.y>=0 && o.x+o.width<=map.width*map.tilewidth && o.y+o.height<=map.height*map.tileheight,`out of world: ${o.name}`);
}
for (const o of layer('LADDERS')) {
  // 68px envelope covers both facing-dependent offsets of the 34px player body.
  const left=o.x+o.width/2-34, right=left+68;
  const top=o.y+96, bottom=o.y+o.height-32;
  for (const s of solids) {
    assert(!(right>s.x && left<s.x+s.width && bottom>s.y && top<s.y+s.height),`ladder ${o.name} blocked by ${s.name}`);
  }
}
assert.equal(layer('REGIONS').length,7);
assert(layer('DYNAMIC').every(o=>o.properties.some(p=>p.name==='status' && p.value.includes('not operational'))));
console.log(`P1 geometry validation passed: ${objects.length} objects, ${solids.length} solids, ${layer('LADDERS').length} unobstructed ladder cores.`);

