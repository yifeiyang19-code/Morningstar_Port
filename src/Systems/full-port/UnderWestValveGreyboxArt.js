// Structure preview only: static canvas blocks, with no physics or skill ownership.
// Activate from the underWest region art initializer after layout metadata exists.
const GREY = {
 wall: '#263942', rear: '#354952', floor: '#9fafb7', edge: '#ced7da',
 border: '#192a31', trunk: '#9a927c', cover: '#61717b', text: '#edf1ef',
 rooms: ['#293c45', '#2d4048', '#243841', '#30434b'],
 branches: ['#668b94', '#87966c', '#9a7c70'],
};
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rect = value => Array.isArray(value) ? {x:value[0], y:value[1], w:value[2], h:value[3]} : value;
const cssColor = (value, fallback) => typeof value === 'number' ? `#${(value >>> 0).toString(16).padStart(6, '0').slice(-6)}` : typeof value === 'string' && value ? value : fallback;
const segments = value => Array.isArray(value) ? value : value?.segments || [];

export default class UnderWestValveGreyboxArt {
 constructor(art, s, data) {
  this.art = art; this.s = s; this.station = data.underWestValveStation;
  if (!this.station?.bounds) return;
  this.bounds = rect(this.station.bounds);
  this.groups = this.station.ventGroups || this.station.branches || this.station.branch || [];
  if (!Array.isArray(this.groups)) this.groups = Object.values(this.groups);
  const oldWall = art.wall, oldObject = art.object, oldRender = art.render, helper = this;
  art.wall = function(c, o, view) {
   if (!intersects(o, helper.bounds)) return oldWall.call(this, c, o, view);
   helper.outside(c, view, () => oldWall.call(this, c, o, view));
   helper.inside(c, view, () => {
    c.fillStyle = GREY.wall; c.fillRect(o.x, o.y, o.w, o.h);
    helper.roomBackground(c, o);
   });
  };
  art.object = function(c, o, view) {
   const box = helper.objectBounds(o);
   if (!box || !intersects(box, helper.bounds)) return oldObject.call(this, c, o, view);
   helper.outside(c, view, () => oldObject.call(this, c, o, view));
   helper.inside(c, view, () => helper.legacyBlock(c, o, box));
  };
  art.render = function(c, view, layer) {
   oldRender.call(this, c, view, layer);
   helper.inside(c, view, () => helper.draw(c, view, layer));
   // These two existing shared interface walls are map-art-owned. Show their real
   // rectangles, including the right wall just outside the region; never add bodies.
   if(layer==='front')for(const wall of helper.station.interfaceWalls||[])if(intersects(wall,view))helper.block(c,wall,'#61717b');
  };
 }
 objectBounds(o) {
  if (o.kind === 'stairs') return {x:Math.min(o.x1,o.x2), y:Math.min(o.y1,o.y2), w:Math.abs(o.x2-o.x1), h:Math.abs(o.y2-o.y1)+40};
  if (o.kind === 'part' || o.kind === 'label') return this.art.bounds(o);
  return Number.isFinite(o.x) && Number.isFinite(o.y) && o.w > 0 && o.h > 0 ? o : null;
 }
 inside(c, view, draw) {
  if (!intersects(this.bounds, view)) return;
  c.save(); c.beginPath(); c.rect(this.bounds.x,this.bounds.y,this.bounds.w,this.bounds.h);
  c.clip(); draw(); c.restore();
 }
 outside(c, view, draw) {
  const b = this.bounds, x = Math.max(view.x,b.x), y = Math.max(view.y,b.y);
  const right = Math.min(view.x+view.w,b.x+b.w), bottom = Math.min(view.y+view.h,b.y+b.h);
  if (right <= x || bottom <= y) { draw(); return; }
  c.save(); c.beginPath();
  const add = (rx,ry,rw,rh) => { if (rw > 0 && rh > 0) c.rect(rx,ry,rw,rh); };
  add(view.x,view.y,view.w,y-view.y); add(view.x,bottom,view.w,view.y+view.h-bottom);
  add(view.x,y,x-view.x,bottom-y); add(right,y,view.x+view.w-right,bottom-y);
  c.clip(); draw(); c.restore();
 }
 legacyBlock(c, o, box) {
  if (o.kind === 'label' || o.kind === 'westNote' || o.kind === 'westFormer' || o.kind === 'pipe') return;
  if (o.kind === 'part' && /lamp|door|equipment|dial/i.test(o.part || '')) return;
  if (o.kind === 'stairs') { this.ramp(c,o,GREY.floor); return; }
  const name = o.name || '';
  const cover = /cover|shield|baffle|掩体|挡板|隔墙/i.test(name);
  const floor = !cover && (o.kind === 'deck' || o.kind === 'sampleDeck' || /floor|landing|step|hatch|threshold|stand|平台|盖板|台阶|落脚|楼板|走道/i.test(name));
  const structural = o.kind === 'underWestBlock';
  // underWestBlock is a real layout body. Keep its full visual footprint; only
  // metadata selects its grey, never turn a cover or standing face invisible.
  c.fillStyle = cssColor(o.fill, floor ? GREY.floor : structural || cover ? GREY.cover : GREY.rear);
  c.fillRect(box.x,box.y,box.w,box.h);
  if (floor) { c.fillStyle = GREY.edge; c.fillRect(box.x,box.y,box.w,Math.min(10,box.h)); }
 }
 ramp(c, o, color) {
  if (![o.x1,o.y1,o.x2,o.y2].every(Number.isFinite)) return;
  c.fillStyle = color; c.beginPath(); c.moveTo(o.x1,o.y1); c.lineTo(o.x2,o.y2);
  c.lineTo(o.x2,o.y2+40); c.lineTo(o.x1,o.y1+40); c.closePath(); c.fill();
 }
 block(c, value, color) {
  const r = rect(value);
  if (!r || ![r.x,r.y,r.w,r.h].every(Number.isFinite) || r.w <= 0 || r.h <= 0) return;
  c.fillStyle = color; c.fillRect(r.x,r.y,r.w,r.h);
 }
 roomBackground(c, wall) {
  c.save(); c.beginPath(); c.rect(wall.x,wall.y,wall.w,wall.h); c.clip();
  (this.station.rooms || []).forEach((room,i) => this.block(c,room,GREY.rooms[i % GREY.rooms.length]));
  c.restore();
 }
 groupColor(group, index) { return cssColor(group?.color, GREY.branches[index % GREY.branches.length]); }
 label(c, text, x, y, size = 46, align = 'center', color = GREY.text) {
  c.save(); c.fillStyle = color; c.font = `bold ${size}px 'Microsoft YaHei',sans-serif`;
  c.textAlign = align; c.textBaseline = 'middle'; c.fillText(text,x,y); c.restore();
 }
 draw(c, view, layer) {
  if (layer === 'back') {
   // All supply pipes are rear-wall diagrams without bodies. Low contrast keeps
   // even the vertical branches distinct from the real foreground cover blocks.
   c.save(); c.globalAlpha *= .38;
   for (const p of segments(this.station.trunk)) this.block(c,p,GREY.trunk);
   this.groups.forEach((g,i) => { for (const p of segments(g.pipe)) this.block(c,p,this.groupColor(g,i)); });
   c.restore(); return;
  }
  if (layer !== 'front') return;
  (this.station.rooms || []).forEach(room => {
   const name = [room.floor,room.name].filter(Boolean).join(' · ');
   this.label(c,name,room.x+room.w/2,room.y+54,36,'center','#82969e');
  });
  this.groups.forEach((g,i) => {
   const color = this.groupColor(g,i), name = String(g.label || g.id || `G${i+1}`);
   (g.vents || []).forEach((v,j) => {
    const r = rect(v); this.block(c,r,GREY.border);
    this.block(c,{x:r.x+6,y:r.y+5,w:r.w-12,h:Math.max(6,r.h-10)},color);
    if (j === 0) this.label(c,name,r.x+r.w/2,r.y-38,40);
   });
  });
  (this.station.valves || []).forEach((v,i) => this.wheel(c,v,i));
  this.returnGhost(c);
 }
 wheel(c, v, index) {
  const groupIndex = this.groups.findIndex(g => g.id === v.groupId || g.valveId === v.id);
  const group = this.groups[groupIndex], main = v.kind === 'main' || v.type === 'main';
  const color = main ? GREY.trunk : cssColor(v.color,this.groupColor(group,Math.max(0,groupIndex)));
  const diameter = Number.isFinite(v.wheelDiameter) ? v.wheelDiameter : 140;
  const feet = v.feet ?? v.y+(v.h || 140);
  const cy = Number.isFinite(v.wheelCenterY) ? v.wheelCenterY : feet-70;
  const radius = diameter/2, x = v.x;
  if (![x,cy,diameter].every(Number.isFinite) || diameter <= 0) return;
  // A full-size, noncolliding handwheel, not a rectangular device silhouette.
  // The centre is at feet-70 and the 140-diameter wheel touches the floor.
  // Standing Dash intersects the wheel; it remains visual, not a stepping body.
  c.save(); c.translate(x,cy);
  c.fillStyle = GREY.border; c.beginPath(); c.arc(0,0,radius,0,Math.PI*2); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(0,0,radius-6,0,Math.PI*2); c.fill();
  c.fillStyle = GREY.border; c.beginPath(); c.arc(0,0,Math.max(1,radius-19),0,Math.PI*2); c.fill();
  for (let spoke=0;spoke<4;spoke++) {
   c.save(); c.rotate(spoke*Math.PI/4); c.fillStyle = color;
   c.fillRect(-radius+14,-4,diameter-28,8); c.restore();
  }
  c.fillStyle = color; c.beginPath(); c.arc(0,0,27,0,Math.PI*2); c.fill();
  c.restore();
  const name = String(v.label || v.id || `V${index+1}`);
  this.label(c,/^V/i.test(name) ? name : `V${index+1}`,x,cy,30);
  this.label(c,`直径 ${diameter}`,x,cy-radius-32,27);
 }
 returnGhost(c) {
  const path = this.station.returnPath;
  if (!path || this.s.facilities?.returnUnlocked) return;
  const objects = Array.isArray(path) ? path : path.art || path.parts || [...(path.ramps || path.stairs || []), ...(path.landing ? [path.landing] : [])];
  c.save(); c.globalAlpha *= .42;
  for (let o of objects) {
   if (Array.isArray(o) && o.length === 4) o = {x1:o[0],y1:o[1],x2:o[2],y2:o[3]};
   if (Number.isFinite(o.x1)) this.ramp(c,o,'#829399'); else this.block(c,o,'#829399');
  }
  c.restore();
  const at = path.label || {x:this.bounds.x+1020,y:this.bounds.y+130};
  this.label(c,at.text || '返梯：三支阀开过后开放（规则待核心接入）',at.x,at.y,28,'left');
 }
}
