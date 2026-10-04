import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import VfxAssetPackage, { validatePackage, packageKey, sheetKey, animationSample } from '../src/Systems/vfx/VfxAssetPackage.js';
import { shaftJetFront, SHAFT_JET_TUNING } from '../src/Systems/full-port/FullPortShaftJet.js';
import ShaftJetSteamPresentation, {
  SHAFT_JET_STEAM_SPEC, shaftSteamGeometry, shaftSteamUV, shaftSteamPulse, shaftSteamField, shaftSteamFloorRows
} from '../src/Systems/vfx/ShaftJetSteamPresentation.js';

// Approved source pixels and read-only preview runtime; whole steam performance is not visually approved. Input/real screenshots require explicit shaftSteamPreview=1.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = resolve(ROOT, 'assets/vfx/skills/shaft-jet');
const ID = 'skill.shaft-jet', SCALE = 25 / 12, WARNING_BASELINE = 'a92adf8';
const RELEASE = '4cb2472e479e4f57493396e53127d123c9288884';
const NOZZLE_RELEASE = 'bc258751c73952a5099fbd6a55c1ba0359af8a19';
// Preserve legacy offset40 coverage when reading that producer, and test current floor-top payloads as delivered.
const ORIGIN_OFFSET = SHAFT_JET_TUNING.bottomOffset ?? 0, FIXTURE_BOTTOM = 4000 + ORIGIN_OFFSET;
assert([0, 40].includes(ORIGIN_OFFSET), 'Unexpected producer origin offset needs an explicit fixture review');
console.log('NOTE: origin fixture effective bottomOffset=' + ORIGIN_OFFSET + ', fieldPresent=' + Object.hasOwn(SHAFT_JET_TUNING, 'bottomOffset'));
const HOT='generated-nozzle-static',WARN='generated-nozzle-warning-static',COOL='generated-nozzle-cool-static';
const manifest = validatePackage(JSON.parse(readFileSync(resolve(DIR, 'manifest.json'), 'utf8')));
const sheets = new Map(manifest.sheets.map(s => [s.id, s]));
const animations = new Map(manifest.animations.map(a => [a.id, a]));
const gitFile = (ref, path) => execFileSync('git', ['show', ref + ':' + path], { cwd: ROOT, maxBuffer: 32 * 1024 * 1024 });
const previous = JSON.parse(gitFile(WARNING_BASELINE, 'assets/vfx/skills/shaft-jet/manifest.json'));
const originalSteamRelease=JSON.parse(gitFile(RELEASE,'assets/vfx/skills/shaft-jet/manifest.json'));
const near = (a, b, label = '') => assert(Math.abs(a - b) < 1e-6, label + ': ' + a + ' != ' + b);
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed++; console.log('PASS: ' + name); }
  catch (error) { failures.push(name); console.error('FAIL: ' + name + '\n' + error.stack); }
}
function png(file) {
  const bytes = readFileSync(file), chunks = []; let ihdr;
  assert(bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
  for (let p = 8; p + 12 <= bytes.length;) {
    const n = bytes.readUInt32BE(p), type = bytes.toString('ascii', p + 4, p + 8);
    assert(p + n + 12 <= bytes.length);
    if (type === 'IHDR') ihdr = bytes.subarray(p + 8, p + 8 + n);
    if (type === 'IDAT') chunks.push(bytes.subarray(p + 8, p + 8 + n));
    p += n + 12; if (type === 'IEND') break;
  }
  assert(ihdr && chunks.length); assert.equal(ihdr[8],8); assert.equal(ihdr[9],6, 'RGBA delivery');
  assert.deepEqual([...ihdr.subarray(10)], [0,0,0], 'Non-interlaced PNG');
  const width = ihdr.readUInt32BE(0), height = ihdr.readUInt32BE(4), stride = width * 4;
  const raw = inflateSync(Buffer.concat(chunks)), data = new Uint8ClampedArray(stride * height);
  assert.equal(raw.length, (stride + 1) * height);
  const paeth = (a,b,c) => { const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c); return pa<=pb&&pa<=pc?a:pb<=pc?b:c; };
  for (let y=0;y<height;y++) {
    const p=y*(stride+1), f=raw[p]; assert(f>=0&&f<=4);
    for(let x=0;x<stride;x++) {
      const left=x>=4?data[y*stride+x-4]:0, up=y?data[(y-1)*stride+x]:0, ul=y&&x>=4?data[(y-1)*stride+x-4]:0;
      data[y*stride+x]=(raw[p+x+1]+[0,left,up,Math.floor((left+up)/2),paeth(left,up,ul)][f])&255;
    }
  }
  return { width,height,data };
}
const pixels = new Map(), pixelFrames = new Map();
for (const s of manifest.sheets) {
  const image = png(resolve(DIR, s.file)); pixels.set(s.id, image);
  const frames = [];
  for (let frame=0;frame<s.frameCount;frame++) {
    const x=(frame%s.columns)*s.frameWidth,y=Math.floor(frame/s.columns)*s.frameHeight;
    const data = new Uint8ClampedArray(s.frameWidth*s.frameHeight*4);
    for(let row=0;row<s.frameHeight;row++) data.set(image.data.subarray(((y+row)*image.width+x)*4,((y+row)*image.width+x+s.frameWidth)*4),row*s.frameWidth*4);
    frames.push(data);
  }
  pixelFrames.set(s.id, frames);
}
check('formal authorized package contains22 sheets116 frames,with original24 animations plus formal nozzle definitions', () => {
  assert.equal(manifest.packageId,ID); assert.equal(manifest.status,'user-approved');
  assert.equal(manifest.authorizedForCoreIntegration,true); assert.equal(manifest.authorization,'已授权交给核心接入');
  assert.equal(manifest.sheets.length,22); assert.equal(manifest.sheets.reduce((n,s)=>n+s.frameCount,0),116);
  assert.match(NOZZLE_RELEASE,/^[0-9a-f]{40}$/,'Formal nozzle delivery must be pinned before this test can pass');
  const formal=JSON.parse(gitFile(NOZZLE_RELEASE,'assets/vfx/skills/shaft-jet/manifest.json'));assert.equal(manifest.animations.length,formal.animations.length);
  const newSheets=manifest.sheets.filter(s=>s.id.startsWith('eruption-'));
  assert.equal(newSheets.length,9); assert.equal(newSheets.reduce((n,s)=>n+s.frameCount,0),80);
  assert(manifest.approvals.some(a=>a.date==='2026-10-03'&&a.status==='user-approved'));
});
check('approved pressure definitions,frameData,sources,approval and all10 PNGs are preserved exactly', () => {
  assert.equal(previous.sheets.length,10); assert.equal(previous.animations.length,13);
  for(const old of previous.sheets) {
    assert.deepEqual(sheets.get(old.id),old); assert.deepEqual(manifest.frameData[old.id],previous.frameData[old.id]);
    assert(readFileSync(resolve(DIR,old.file)).equals(gitFile(WARNING_BASELINE,'assets/vfx/skills/shaft-jet/'+old.file)),old.file+' approved bytes');
  }
  for(const old of previous.animations) assert.deepEqual(animations.get(old.id),old);
  for(const old of previous.sources) assert(manifest.sources.some(s=>JSON.stringify(s)===JSON.stringify(old)));
  for(const old of previous.approvals) assert(manifest.approvals.some(s=>JSON.stringify(s)===JSON.stringify(old)));
});
check('original19 sheets retain4cb2472 bytes and definitions,new mouths match their independent formal release', () => {
  for(const s of originalSteamRelease.sheets){assert.deepEqual(sheets.get(s.id),s);assert.deepEqual(manifest.frameData[s.id],originalSteamRelease.frameData[s.id]);assert(readFileSync(resolve(DIR,s.file)).equals(gitFile(RELEASE,'assets/vfx/skills/shaft-jet/'+s.file)),s.id+' original release byte identity');}
  for(const a of originalSteamRelease.animations)assert.deepEqual(animations.get(a.id),a);
  assert.match(NOZZLE_RELEASE,/^[0-9a-f]{40}$/);const formal=JSON.parse(gitFile(NOZZLE_RELEASE,'assets/vfx/skills/shaft-jet/manifest.json'));
  for(const id of [HOT,WARN,COOL]){const sheet=sheets.get(id);assert(sheet);assert.deepEqual(sheet,formal.sheets.find(s=>s.id===id));assert.deepEqual(manifest.frameData[id],formal.frameData[id]);assert(readFileSync(resolve(DIR,sheet.file)).equals(gitFile(NOZZLE_RELEASE,'assets/vfx/skills/shaft-jet/'+sheet.file)),id+' approved exact source');}
});
check('real PNG dimensions,nonempty alpha bounds and native sockets match all116 frame records', () => {
  const empty=[];
  for(const s of manifest.sheets) {
    const image=pixels.get(s.id); assert.equal(image.width,s.frameWidth*s.columns); assert.equal(image.height,s.frameHeight*s.rows);
    near(s.scale.numerator/s.scale.denominator,SCALE,s.id); assert.equal(s.stretch,'none');
    for(const f of manifest.frameData[s.id]) {
      const data=pixelFrames.get(s.id)[f.frame]; let l=s.frameWidth,t=s.frameHeight,r=-1,b=-1;
      for(let y=0;y<s.frameHeight;y++)for(let x=0;x<s.frameWidth;x++)if(data[(y*s.frameWidth+x)*4+3]) { l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y); }
      const actual=r<0?{x:0,y:0,width:0,height:0}:{x:l,y:t,width:r-l+1,height:b-t+1};
      assert.deepEqual(f.bounds,actual,s.id+' frame'+f.frame+' actual pixel bounds');
      if(r<0) empty.push(s.id+':'+f.frame);
      for(const p of Object.values(f.sockets)) assert(p.x>=0&&p.x<=s.frameWidth&&p.y>=0&&p.y<=s.frameHeight);
    }
  }
  assert.deepEqual(empty.sort(),['eruption-core-fade:7','eruption-outer-fade:7']);
});
check('delivered core and outer UV fields have seamless equal first/last rows in every pulse phase', () => {
  for(const id of ['eruption-core-pulse','eruption-outer-pulse'])for(const frame of pixelFrames.get(id))
    assert.deepEqual(frame.subarray(0,120*4),frame.subarray(383*120*4,384*120*4),id+' periodic seam');
  assert.equal(sheets.get('eruption-core-pulse').frameHeight,384); assert.equal(sheets.get('eruption-outer-pulse').frameHeight,384);
});
check('authored mechanical/fade timing remains90/80/400/160ms with shared70ms pulse', () => {
  const total=id=>animations.get(id).durationsMs.reduce((a,b)=>a+b,0);
  assert.equal(total('eruption-root-open'),90); assert.equal(total('eruption-root-close'),400);
  assert.equal(total('eruption-floor-open'),80); assert.equal(total('eruption-floor-close'),160);
  for(const id of ['eruption-core-pulse','eruption-outer-pulse','eruption-head']) assert(animations.get(id).durationsMs.every(ms=>ms===70));
  for(const id of ['eruption-core-fade','eruption-outer-fade']) {
    assert.equal(total(id),400); assert.equal(animationSample(animations.get(id),350).frame,7); assert.equal(animationSample(animations.get(id),400).visible,false);
  }
  assert.equal(animationSample(animations.get('eruption-root-open'),90).frame,7);
  assert.equal(animationSample(animations.get('eruption-floor-open'),80).frame,3);
});
check('new source records contain8 modifications and1 new asset without unrelated candidate packages', () => {
  const sources=manifest.sources.filter(s=>s.files.some(f=>f.startsWith('eruption-')));
  assert.equal(sources.length,9); assert.equal(sources.filter(s=>s.classification==='modified').length,8); assert.equal(sources.filter(s=>s.classification==='new').length,1);
  assert(manifest.sheets.every(s=>!/(common|slaughter|scare|draft|source)/.test(s.file)));
});
check('front/body registration converts actual source sockets with exact25/12 scale', () => {
  const column={x:5000,width:180,bottomY:4040,topY:1900,frontY:3200};
  const g=shaftSteamGeometry(column); near(g.frontY,3200); near(g.headTop,3187.5); near(g.bodyStart,3312.5);
  const head=sheets.get('eruption-head-loop');
  for(const f of manifest.frameData[head.id]) {
    near(g.headTop+f.sockets.front.y*SCALE,g.frontY); near(g.headTop+f.sockets.bodyStart.y*SCALE,g.bodyStart);
  }
  assert.deepEqual(column,{x:5000,width:180,bottomY:4040,topY:1900,frontY:3200},'read-only geometry');
});
check('continuous UV units are sourcepx/s,not world speed,and use one384px period', () => {
  near(shaftSteamUV(4000+SCALE,4000,100,1550),156); near(shaftSteamUV(4000+SCALE,4000,100,410),42);
  near(shaftSteamUV(4000+384*SCALE,4000,100,1550),155); near(shaftSteamUV(4000-2*SCALE,4000,0,410),382);
  near(shaftSteamUV(4000,4000,1000,1550),14); near(shaftSteamUV(4000,4000,1000,410),26);
  near(SHAFT_JET_STEAM_SPEC.scale,SCALE);
});
check('full-column pulse uses prepainted70ms phases including all8 phases', () => {
  assert.deepEqual([0,69,70,139,140,489,490,559,560].map(shaftSteamPulse),[0,0,1,1,2,6,7,7,0]);
});
check('pixel field crops retain absolute UV rows across wrap and arbitrary-height cuts', () => {
  const source=pixelFrames.get('eruption-core-pulse')[0];
  const field=shaftSteamField({source,width:120,period:384,height:420,sourceY:370,revealOffsetPx:100});
  assert(field instanceof Uint8ClampedArray || field instanceof Uint8Array); assert.equal(field.length,120*420*4);
  for(const y of [0,13,14,15,100,383,419]) {
    const srcRow=(370+y)%384;
    assert.deepEqual(field.subarray(y*120*4,(y+1)*120*4),source.subarray(srcRow*120*4,(srcRow+1)*120*4),'source row'+srcRow);
  }
  const cut=shaftSteamField({source,width:120,period:384,height:101,sourceY:370+201,revealOffsetPx:301});
  assert.deepEqual(cut,field.subarray(201*120*4,302*120*4),'crop must not reset worldUV');
});

globalThis.Phaser = { BlendModes: { ADD:'add', MULTIPLY:'multiply' } };
function fixture(options={}) {
  const events=new EventEmitter(), log={sprites:[],textures:[],removed:[],forbidden:[],ignored:[]};
  let state=null;
  const native=new Map(manifest.sheets.map(s=>[sheetKey(ID,s.id),s])), textures=new Map();
  for(const [key,s] of native) textures.set(key,{key,width:s.frameWidth,height:s.frameHeight,get:()=>({width:s.frameWidth,height:s.frameHeight}),refresh(){}});
  const forbid=name=>(...args)=>{log.forbidden.push(name);throw Error('Forbidden: '+name);};
  const canvasFactory=(width,height,key)=>{
    const context={imageSmoothingEnabled:false,createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},putImageData(image){canvas.pixels=new Uint8ClampedArray(image.data);}};
    const canvas={width,height,key,pixels:null,getContext:()=>context};return canvas;
  };
  const scene={
    encounter:{clock:1000},events,overviewOpen:false,exporting:false,inspection:false,
    sys:{isPaused:()=>false},cameras:{main:{worldView:options.worldView??null}},
    cache:{json:{exists:key=>key===packageKey(ID),get:key=>key===packageKey(ID)?structuredClone(manifest):null},audio:{exists:()=>false}},
    textures:{
      exists:key=>textures.has(key),get:key=>textures.get(key),
      addCanvas(key,canvas) { assert(!textures.has(key),'unique dynamic canvas key');const t={key,canvas,width:canvas.width,height:canvas.height,get:()=>({width:canvas.width,height:canvas.height}),add(){},setSize(w,h){this.width=w;this.height=h;return this;},refresh(){return this;}};textures.set(key,t);log.textures.push(t);return t; },
      remove(key){assert(textures.has(key),'No duplicate texture removal');textures.delete(key);log.removed.push(key);}
    },
    uiCamera:{ignore:s=>log.ignored.push(s)},
    add:{
      sprite(x,y,key,frame=0) {
        assert(textures.has(key),'uses approved or exact derived texture,never other packages: '+key);
        const s={x,y,key,frame,active:true,visible:true,alpha:1,originX:.5,originY:.5,scaleX:1,scaleY:1,depth:0,crop:null,destroyCalls:0,
          setPosition(x,y){assert([x,y].every(Number.isFinite));this.x=x;this.y=y;return this;},
          setOrigin(x,y=x){this.originX=x;this.originY=y;return this;},
          setScale(x,y=x){near(x,SCALE,'Native X');near(y,SCALE,'Native Y');this.scaleX=x;this.scaleY=y;return this;},
          setFrame(f){assert(Number.isInteger(f)&&f>=0);if(native.has(this.key))assert(f<native.get(this.key).frameCount);this.frame=f;return this;},
          setTexture(k,f=0){assert(textures.has(k));this.key=k;this.setFrame(f);return this;},
          setFlipX(v){this.flipX=v;return this;},setVisible(v){this.visible=v;return this;},setDepth(v){this.depth=v;return this;},
          setAlpha(v){assert(Number.isFinite(v)&&v>=0&&v<=1);this.alpha=v;return this;},setBlendMode(v){this.blend=v;return this;},
          setCrop(x,y,width,height){assert([x,y,width,height].every(Number.isFinite));this.crop={x,y,width,height};return this;},
          setDisplaySize:forbid('setDisplaySize'),setSize:forbid('setSize'),setRotation:forbid('setRotation'),play:forbid('independent animation clock'),
          destroy(){assert(this.active,'No duplicate owned sprite destruction');this.active=false;this.visible=false;this.destroyCalls++;}
        };log.sprites.push(s);return s;
      },
      image(...args){return scene.add.sprite(...args);},graphics:forbid('graphics'),particles:forbid('particles'),tileSprite:forbid('NPOT tileSprite resampling'),rectangle:forbid('rectangle')
    },
    time:{addEvent:forbid('addEvent'),delayedCall:forbid('delayedCall')},tweens:{add:forbid('tween')},
    get physics(){return forbid('physics mutation')();},get player(){return forbid('player mutation')();},get facilities(){return forbid('facility mutation')();}
  };
  const assets=new VfxAssetPackage(scene,ID);
  const floorReader=(column)=>options.floors??[4000,3400,2800,2200,1600,1000,400].map(y=>({x:column.x,y}));
  const driver=new ShaftJetSteamPresentation(scene,{assets,pixelFrames:new Map(pixelFrames),canvasFactory,floorReader,stateReader:options.eventOnly?false:()=>state});
  assert(driver.ready,'Actual approved package becomes playable');
  const setState=value=>{state=value===null?null:frozen(structuredClone(value));};
  return {scene,events,log,assets,driver,textures,canvasFactory,get state(){return state;},setState,
    group(n=3,castId='cast-a',patch={}) {
      const columns=Array.from({length:n},(_,i)=>({id:'column-'+i,x:4200+i*375,width:180,bottomY:FIXTURE_BOTTOM,topY:[2540,1940,1340,640][i],frontY:FIXTURE_BOTTOM,stage:'warning',...patch}));
      setState({castId,stage:'warning',at:scene.encounter.clock,warningMs:1800,columns});
      events.emit('shaft-jet-warning',frozen({castId,columns:columns.map(({id,x,width,bottomY,topY})=>({id,x,width,bottomY,topY})),warningMs:1800}));return columns;
    },
    active(releasedAt=2800) {
      scene.encounter.clock=releasedAt;const next=structuredClone(state);next.stage='active';next.releasedAt=releasedAt;
      for(const c of next.columns){c.stage='rise';c.topAt=releasedAt+90;}setState(next);
      for(const c of state.columns)events.emit('shaft-jet-erupt',{castId:state.castId,columnId:c.id,riseSpeed:1});
    },
    front(id,frontY){const next=structuredClone(state),c=next.columns.find(c=>c.id===id);c.frontY=frontY;setState(next);events.emit('shaft-jet-front',frozen({castId:state.castId,columnId:id,frontY}));},
    hold(){const next=structuredClone(state);for(const c of next.columns){c.stage='sustain';c.frontY=c.topY;c.topAt=next.releasedAt+90;}setState(next);for(const c of state.columns)events.emit('shaft-jet-sustain',{castId:state.castId,columnId:c.id,durationMs:1200});},
    at(now){scene.encounter.clock=now;events.emit('postupdate');},
    record(id){return [...driver.records.values()].find(r=>r.column?.id===id||r.columnId===id);},
    sprites(id){return driver.ownedSprites.filter(s=>s.active&&s.visible&&(!id||s.steamSource?.sheetId===id));},
    cleanup(){driver.destroy();}
  };
}
function runtime(name,fn,options={}) {
  check(name,()=>{const f=fixture(options);try{fn(f);assert.deepEqual(f.log.forbidden,[]);}finally{f.cleanup();}});
}
function visualSnapshot(f) {
  return f.driver.ownedSprites.map(s=>({key:s.key,x:s.x,y:s.y,frame:s.frame,alpha:s.alpha,crop:s.crop,visible:s.visible,scaleX:s.scaleX,scaleY:s.scaleY,
    source:s.steamSource,...(f.textures.get(s.key)?.canvas?.pixels?{pixels:Buffer.from(f.textures.get(s.key).canvas.pixels).toString('hex')}:{} )}));
}
function allHold(f,n=3) {f.group(n);f.active();for(const c of f.state.columns)f.front(c.id,c.topY);f.hold();f.at(2890);}

runtime('warning stores locked group geometry but does not render steam or duplicate approved pressure',f=>{
  f.group();f.at(1400);assert.equal(f.driver.records.size,3);assert.equal(f.driver.ownedSprites.length,0);
});
runtime('2/3/4 different-height groups follow every sampled real90ms ballistic front without changing data',f=>{
  for(const n of [2,3,4]) {
    f.driver.clear();f.scene.encounter.clock=1000;f.group(n);f.active();
    for(const elapsed of [0,16,33,50,89,90]) {
      for(const c of f.state.columns)f.front(c.id,shaftJetFront(c,elapsed));
      const before=structuredClone(f.state);f.at(2800+elapsed);assert.deepEqual(f.state,before);
      assert.equal(f.driver.records.size,n);
      for(const c of f.state.columns)near(f.record(c.id).geometry.frontY,c.frontY,'Actual rule front');
      if(elapsed>0)assert(f.driver.ownedSprites.length>0,'Real front reveals authored steam');assert(f.driver.ownedSprites.length<=68);
    }
    assert(f.driver.ownedSprites.every(s=>f.log.ignored.includes(s)));
  }
});
runtime('no event-only predicted speed substitutes for an actual front event',f=>{
  f.group(2);f.active();f.at(2800);assert.equal(f.sprites('eruption-head-loop').length,0);
  f.front('column-0',3600);f.front('column-1',3300);f.at(2880);
  near(f.record('column-0').geometry.frontY,3600);near(f.record('column-1').geometry.frontY,3300);
  f.at(60000);near(f.record('column-0').geometry.frontY,3600);near(f.record('column-1').geometry.frontY,3300);
},{eventOnly:true});
runtime('missed events reconcile immutable actual snapshots and keep sustained endpoints locked',f=>{
  f.group(3);const next=structuredClone(f.state);next.stage='active';next.releasedAt=2800;
  for(const c of next.columns){c.stage='sustain';c.frontY=c.topY;c.topAt=2890;}f.setState(next);const before=structuredClone(f.state);f.at(2960);
  assert.deepEqual(f.state,before);assert(f.driver.ownedSprites.length>0);
  f.at(60000);assert.equal(f.driver.records.size,3);for(const c of f.state.columns)near(f.record(c.id).geometry.frontY,c.topY);
});
runtime('root texture sits on actual floor4000 and respects the imported producer origin offset',f=>{
  allHold(f);
  for(const c of f.state.columns){const r=f.record(c.id);near(r.rootFloor.y,4000);near(r.visual.rootY,4000);if(ORIGIN_OFFSET===40)assert.notEqual(r.visual.rootY,c.bottomY);else assert.equal(r.visual.rootY,c.bottomY,'Current producer bottom is the actual floor top');}
  for(const s of f.sprites(HOT))near(s.y,4000);
});

runtime('single hot mouth stays frame0 with independent looping root vapor,then becomes only cold mouth at actual done',f=>{
  f.group(2);f.active();f.front('column-0',3500);f.front('column-1',3300);
  for(const elapsed of [0,9,10,60,75,90,1200]) {
    f.at(2800+elapsed);assert.equal(f.sprites(HOT).length,2);assert(f.sprites(HOT).every(v=>v.frame===0&&v.alpha===1));
    assert.equal(f.sprites('eruption-root-grate').length,0);assert.equal(f.sprites('pressure-base-grate').length,0);
    assert.equal(f.sprites('eruption-root-vapor-loop').length,2);assert(f.sprites('eruption-root-vapor-loop').every(v=>v.frame===Math.floor(elapsed/80)%8));
  }
  f.hold();const next=structuredClone(f.state);for(const c of next.columns)c.stage='fade';f.setState(next);
  for(const elapsed of [0,49,50,200,350,399]) {
    f.at(4090+elapsed);assert.equal(f.sprites(HOT).length,2);assert(f.sprites(HOT).every(v=>v.frame===0&&v.alpha===1));
    assert.equal(f.sprites('eruption-floor-grate').length,0);
  }
  const done=structuredClone(f.state);for(const c of done.columns)c.stage='done';f.setState(done);f.at(4490);
  assert.equal(f.driver.records.size,0);assert.equal(f.driver.ownedSprites.length,2);assert.equal(f.sprites(COOL).length,2);
  assert.equal(f.sprites('eruption-root-vapor-loop').length,0);assert.equal(f.sprites('eruption-core-fade').length,0);assert.equal(f.sprites('eruption-outer-fade').length,0);
  assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(v=>sheetKey(ID,v.id)).sort(),'Done retains no dynamic texture besides native cold mouth');
  for(const c of f.driver.cooling.values()){near(c.coolAt,4490);near(c.deadline,5990);near(c.expiresAt,c.deadline);}
  f.setState(null);f.at(5989);assert.equal(f.sprites(COOL).length,2);f.at(5990);assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.cooling.size,0);
});

runtime('crossed floors trigger once per column and use actual floor coordinates',f=>{
  f.group(2);f.active();f.front('column-0',3300);f.front('column-1',2700);f.at(2830);
  const r=f.record('column-0'),floor=[...r.floors.values()].find(v=>v.y===3400);
  assert(floor);assert.equal(floor.triggerCount,1);const triggeredAt=floor.triggeredAt;
  for(const now of [2850,2880,3000,3200]){f.at(now);assert.equal(floor.triggerCount,1);assert.equal(floor.triggeredAt,triggeredAt);}
  assert([...r.floors.values()].every(v=>v.y!==4000),'Root is not duplicated as crossing floor');
  assert.equal(f.sprites('eruption-floor-grate').length,0,'Real front crossings do not produce metal');assert(f.sprites('eruption-floor-vapor-loop').every(s=>[3400,2800].includes(s.y)));
});
runtime('crossing vapor keeps80ms authored loop and400ms fade without opening or closing extra metal',f=>{
  f.group(2,'cast-a',{topY:3300});f.active();f.front('column-0',3300);f.front('column-1',3300);f.at(2810);
  const floor=[...f.record('column-0').floors.values()].find(v=>v.y===3400),at=floor.triggeredAt;
  for(const [now,frame] of [[2810,0],[2879,0],[2880,1],[2959,1],[2960,2]]) {
    f.at(now);assert.equal(f.sprites('eruption-floor-grate').length,0);assert.equal(f.sprites('eruption-floor-vapor-loop').length,2);assert(f.sprites('eruption-floor-vapor-loop').every(s=>s.frame===frame));
  }
  f.hold();const next=structuredClone(f.state);for(const c of next.columns)c.stage='fade';f.setState(next);
  for(const [elapsed,frame] of [[0,3],[239,3],[240,4],[279,4],[280,5],[320,6],[360,7],[399,7]]) {
    f.at(4090+elapsed);assert.equal(f.sprites('eruption-floor-grate').length,0,'No crossing metal during fade '+elapsed);assert.equal(f.sprites('eruption-floor-vapor-loop').length,2);assert(f.sprites('eruption-floor-vapor-loop').every(s=>s.frame===Math.floor((1290+elapsed)/80)%8),'Crossing vapor retains actual-clock animation');
  }
});
runtime('head and continuous body fields use the delivered join and one UV origin across heights and crops',f=>{
  allHold(f);
  for(const c of f.state.columns) {
    const r=f.record(c.id);near(r.visual.headTop,c.topY-12.5);near(r.visual.bodyStart,c.topY+112.5);
    for(const [layer,speed] of [['core',1550],['outer',410]]) {
      const field=r.visual.fields[layer];assert(field);near(field.originWorldY,4000);
      near(field.sourceY,shaftSteamUV(field.top,4000,r.visual.ageMs,speed),'Absolute body UV');assert.equal(field.frame,r.visual.phase);
      near(field.top,r.visual.bodyStart);
    }
  }
  const phase=f.record('column-0').visual.phase;
  assert([...f.driver.records.values()].every(r=>r.visual.phase===phase),'No per-slice pulse');
  f.scene.cameras.main.worldView={x:3000,y:3000,width:4000,height:500};f.at(2960);
  for(const c of f.state.columns){const r=f.record(c.id);for(const [layer,speed] of [['core',1550],['outer',410]]) {
    const field=r.visual.fields[layer];if(field)near(field.sourceY,shaftSteamUV(field.top,4000,r.visual.ageMs,speed),'Culling retains full-field phase');
  }}
});
runtime('M/export/scene pause freeze pixels,frames,registration and authoritative reconciliation together',f=>{
  f.group(3);f.active();for(const c of f.state.columns)f.front(c.id,c.bottomY-500);f.at(2840);
  for(const flag of ['overviewOpen','exporting','scenePaused']) {
    const before=visualSnapshot(f);
    if(flag==='scenePaused')f.scene.sys.isPaused=()=>true;else f.scene[flag]=true;
    const next=structuredClone(f.state);next.columns[0].frontY-=50;f.setState(next);f.at(f.scene.encounter.clock+100);
    assert.deepEqual(visualSnapshot(f),before);
    if(flag==='scenePaused')f.scene.sys.isPaused=()=>false;else f.scene[flag]=false;
    f.at(f.scene.encounter.clock);near(f.record('column-0').geometry.frontY,next.columns[0].frontY);
  }
});

runtime('complete retains only finite cold mouths,cancel deletes everything,and stale snapshots cannot replay active steam',f=>{
  for(const reason of ['complete','cancel']) {
    f.scene.encounter.clock=1000;allHold(f,4);const stale=structuredClone(f.state),owned=[...f.driver.ownedSprites];assert(owned.length>0);
    f.at(5190);f.events.emit('shaft-jet-end',{castId:'cast-a',reason});assert.equal(f.driver.records.size,0);assert.equal(f.driver.groups.size,0);
    assert(owned.every(v=>!v.active&&v.destroyCalls===1));assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(v=>sheetKey(ID,v.id)).sort(),'End deletes all fields and quantized fades');
    f.setState(stale);f.at(5191);assert.equal(f.driver.records.size,0);assert.equal(f.sprites(HOT).length,0);
    if(reason==='complete') {
      assert.equal(f.sprites(COOL).length,4);assert.equal(f.driver.cooling.size,4);
      const deadlines=[...f.driver.cooling.values()].map(c=>c.deadline);
      for(const c of f.driver.cooling.values())near(c.deadline-c.coolAt,1500);
      f.setState(null);f.at(Math.max(...deadlines));assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.cooling.size,0);
    } else {assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.cooling.size,0);}
  }
});

runtime('one done column clears only itself while active siblings continue using actual front',f=>{
  allHold(f);const owned=[...f.record('column-0').sprites.values()];const next=structuredClone(f.state);next.columns[0].stage='done';f.setState(next);f.at(4490);
  assert(!f.record('column-0'));assert(owned.every(s=>!s.active));assert(f.record('column-1')&&f.record('column-2'));assert.equal(f.driver.cooling.size,1);assert.equal(f.sprites(COOL).length,1);
});
runtime('R clock rollback allows fresh serial reuse and shutdown leaves external listeners intact',f=>{
  allHold(f,4);const owned=[...f.driver.ownedSprites];f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'cancel'});f.setState(null);f.at(0);
  assert(owned.every(s=>!s.active));f.group(2);f.active(100);for(const c of f.state.columns)f.front(c.id,c.topY);f.at(190);
  assert.equal(f.driver.records.size,2);assert(f.driver.ownedSprites.length>0);
  const external=()=>{};f.events.on('shaft-jet-front',external);f.events.emit('shutdown');assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.records.size,0);assert.equal(f.driver.groups.size,0);
  for(const name of ['shaft-jet-warning','shaft-jet-erupt','shaft-jet-sustain','shaft-jet-end','postupdate'])assert.equal(f.events.listenerCount(name),0);
  assert.deepEqual(f.events.listeners('shaft-jet-front'),[external]);assert.equal(f.log.textures.length,f.log.removed.length);
});
runtime('maximum4 columns and6 fog-only crossings use at most44 visuals with no lost root/head/field',f=>{
  f.group(4,'cast-a',{topY:100});f.active();const next=structuredClone(f.state);
  for(const c of next.columns){c.topY=100;c.frontY=100;c.stage='sustain';c.topAt=2890;}f.setState(next);f.at(2900);
  assert.equal(f.driver.records.size,4);assert(f.driver.ownedSprites.length<=68);assert(f.driver.ownedSprites.length<=44);assert.equal(SHAFT_JET_STEAM_SPEC.maxObjects,44);assert.equal(f.driver.ownedSprites.length,44,'Four generated nozzles plus six fog-only crossings per column');
  for(const r of f.driver.records.values()){assert.equal(r.floors.size,6);assert(r.visual.fields.core&&r.visual.fields.outer);assert(r.sprites.has('head')&&r.sprites.has('root-nozzle'));}
  assert.equal(f.sprites(HOT).length,4);assert.equal(f.sprites('eruption-floor-grate').length,0);assert.equal(f.sprites('eruption-floor-vapor-loop').length,24);
});
runtime('unrelated/malformed events allocate nothing and cannot replace locked valid geometry',f=>{
  for(const data of [{},{castId:'bad',columns:[],warningMs:1800},{castId:'bad',columns:[{id:'x',x:NaN,width:180,topY:0,bottomY:4000}],warningMs:1800}])f.events.emit('shaft-jet-warning',data);
  assert.equal(f.driver.records.size,0);allHold(f);const before=visualSnapshot(f);
  f.events.emit('shaft-jet-front',{castId:'else',columnId:'column-0',frontY:2000});
  f.events.emit('shaft-jet-front',{castId:'cast-a',columnId:'column-0',frontY:NaN});
  f.events.emit('shaft-jet-end',{castId:'else',reason:'cancel'});assert.deepEqual(visualSnapshot(f),before);
});
check('formal scene defaults to approved pressure warning; steam adapter is explicit preview only,without old columns or unrelated candidates',()=>{
  const scene=readFileSync(resolve(ROOT,'src/Scenes/FullPortScene.js'),'utf8');
  assert.match(scene,/ShaftJetSteamPresentation\.preload\(this\)/);assert.match(scene,/new ShaftJetSteamPresentation\(this\)/);
  // Material handoff authorization does not approve the whole steam performance or enable it by default.
  const steamPreloads=scene.match(/ShaftJetSteamPresentation\.preload\(this\)/g)||[];
  const steamConstructors=scene.match(/new ShaftJetSteamPresentation\(this\)/g)||[];
  assert.equal(steamPreloads.length,1,'Exactly one preview preload path');
  assert.equal(steamConstructors.length,1,'Exactly one preview constructor path');
  assert.match(scene,/^\s*if\s*\(new URLSearchParams\(location\.search\)\.get\('shaftSteamPreview'\)\s*===\s*'1'\)\s*ShaftJetSteamPresentation\.preload\(this\);\s*$/m,'Steam preload requires shaftSteamPreview=1');
  assert.match(scene,/^\s*if\s*\(new URLSearchParams\(location\.search\)\.get\('shaftSteamPreview'\)\s*===\s*'1'\)\s*this\.shaftJetPresentation\s*=\s*new ShaftJetSteamPresentation\(this\);\s*$/m,'Steam constructor requires shaftSteamPreview=1');
  assert.match(scene,/^\s*ShaftJetWarningEffects\.preload\(this\);\s*$/m,'Approved pressure warning preload remains unconditional');
  assert.match(scene,/^\s*this\.shaftJetWarningVfx\s*=\s*new ShaftJetWarningEffects\(this\);\s*$/m,'Approved pressure warning remains enabled by default');
  assert.doesNotMatch(scene,/ShaftJet(?:Runtime)?Presentation\.preload\(this\)|new ShaftJet(?:Runtime)?Presentation\(this\)/);
  const source=readFileSync(resolve(ROOT,'src/Systems/vfx/ShaftJetSteamPresentation.js'),'utf8');
  assert.doesNotMatch(source,/assets\/vfx\/common\/steam|assets\/vfx\/skills\/(?:slaughter|scare)/);
});


check('default floorRows accepts only live architectural slabs,excluding crates/lifts/walls and removed floors',()=>{
  const root={id:'root',x:3000,y:4000,w:2500,h:100},platform={id:'platform',x:3000,y:3400,w:1800,h:64};
  const wall={id:'wall',x:3100,y:2500,w:100,h:1400},partition={id:'partition',x:3000,y:2800,w:1600,h:100,partition:true};
  const shaftWall={id:'shaft-wall',x:3000,y:2200,w:1000,h:80,shaftWall:true},removed={id:'removed',x:3000,y:1600,w:1600,h:80};
  const rootRow=[3000,4000,2500,100],platformRow=[3000,3400,1800,64],wallRow=[3100,2500,100,1400],partitionRow=[3000,2800,1600,100];
  const shaftRow=[3000,2200,1000,80],removedRow=[3000,1600,1600,80],crateRow=[4100,3700,300,256],liftRow=[4000,3200,600,50];
  const arena={data:frozen({solids:[root,wall,partition,shaftWall,removed],platforms:[platform]}),
    allRects:[rootRow,platformRow,wallRow,partitionRow,shaftRow,crateRow,liftRow],
    rectBindings:new Map([[root.id,rootRow],[platform.id,platformRow],[wall.id,wallRow],[partition.id,partitionRow],[shaftWall.id,shaftRow],[removed.id,removedRow]])};
  const before=structuredClone(arena.data),rectCount=arena.allRects.length,bindingCount=arena.rectBindings.size;
  assert.deepEqual(shaftSteamFloorRows(arena),[rootRow,platformRow]);
  assert.deepEqual(arena.data,before);assert.equal(arena.allRects.length,rectCount);assert.equal(arena.rectBindings.size,bindingCount);
  assert.deepEqual(shaftSteamFloorRows(null),[]);
});
runtime('floors not reached by the real front receive neither grate nor steam before crossing',f=>{
  f.group(2);f.active();f.front('column-0',3800);f.front('column-1',3800);f.at(2830);
  assert.equal(f.sprites('eruption-floor-grate').length,0);assert.equal(f.sprites('eruption-floor-vapor-loop').length,0);
  f.front('column-0',3300);f.front('column-1',3300);f.at(2850);
  assert.equal(f.sprites('eruption-floor-grate').length,0);assert.equal(f.sprites('eruption-floor-vapor-loop').length,2);
  assert(f.sprites('eruption-floor-vapor-loop').every(s=>s.y===3400));
});
runtime('cancel during authored fade deletes all field textures and quantized-alpha cache textures',f=>{
  allHold(f,4);const next=structuredClone(f.state);for(const c of next.columns)c.stage='fade';f.setState(next);f.at(4290);
  assert(f.driver.fadeTextures.size>0,'Real head/root/floor fade textures were created');
  assert(f.textures.size>manifest.sheets.length,'Own dynamic fields/fade cache are present before cancel');
  const owned=[...f.driver.ownedSprites],created=f.log.textures.map(t=>t.key);
  f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'cancel'});
  assert.equal(f.driver.fadeTextures.size,0);assert.equal(f.driver.ownedSprites.length,0);assert(owned.every(s=>!s.active));
  assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(s=>sheetKey(ID,s.id)).sort(),'Only native approved textures remain');
  assert(created.every(key=>f.log.removed.includes(key)),'All own dynamic textures have actual remove calls');
});


runtime('body and head stop at true root-floor outlet while collision bottom/front and lower vapor stay unchanged',f=>{
  f.group(2);f.active();f.front('column-0',4010);f.front('column-1',4010);f.at(2810);
  for(const r of f.driver.records.values()){assert(!r.sprites.has('head'),'No head before front emerges above true floor');assert(!r.sprites.has('core')&&!r.sprites.has('outer'),'No white-core/body below actual outlet');}
  f.front('column-0',3960);f.front('column-1',3960);f.at(2830);
  for(const r of f.driver.records.values()) {
    near(r.geometry.bottomY,FIXTURE_BOTTOM,'Actual collision bottom retained');near(r.geometry.frontY,3960,'Actual rising front retained');
    const head=r.sprites.get('head');assert(head&&head.crop,'Near-root head visible');
    const sheet=sheets.get(head.steamSource.sheetId);
    const bottom=head.y-sheet.pivot.y*SCALE+(head.crop.y+head.crop.height)*SCALE;
    near(bottom,4000,'Head cropped exactly at true root-floor outlet');
  }
  for(const c of f.state.columns)f.front(c.id,c.topY);f.hold();f.at(2890);
  for(const r of f.driver.records.values()) {
    near(r.geometry.bottomY,FIXTURE_BOTTOM);near(r.geometry.frontY,r.column.topY);
    near(r.visual.fields.core.bottom,4000,'White core stops at the real origin without an extra producer offset shaft');
    near(r.visual.fields.outer.bottom,4000,'Outer field stops at the real origin without an extra producer offset shaft');
    const vapor=r.sprites.get('root-vapor'),sheet=sheets.get(vapor.steamSource.sheetId);
    const vaporBottom=vapor.y-sheet.pivot.y*SCALE+(vapor.crop.y+vapor.crop.height)*SCALE;
    assert(vaporBottom>4000,'Approved native lower-side root vapor remains visible');
    near(vaporBottom,4000+(sheet.frameHeight-sheet.pivot.y)*SCALE,'Root vapor retains its exact authored lower boundary independently of producer bottom');
  }
  const fallback=fixture({floors:[]});
  try {
    allHold(fallback,2);
    for(const r of fallback.driver.records.values()) {
      assert.equal(r.rootFloor,null,'No floating source lid without its actual initial floor');near(r.visual.fields.core.bottom,FIXTURE_BOTTOM);near(r.visual.fields.outer.bottom,FIXTURE_BOTTOM);
    }
  }finally{fallback.cleanup();}
});


runtime('each repeated cast and view round trip has one initial root lid and no metal on crossing floors',f=>{
  allHold(f,4);const before=[...f.driver.ownedSprites];f.group(4);f.active(3000);for(const c of f.state.columns)f.front(c.id,c.topY);f.hold();f.at(3090);
  assert(before.every(s=>!s.active&&s.destroyCalls===1));assert.equal(f.sprites(HOT).length,4);assert.equal(f.sprites('eruption-floor-grate').length,0);
  f.scene.cameras.main.worldView={x:100000,y:100000,width:4000,height:2250};f.at(3120);assert.equal(f.driver.ownedSprites.length,0);
  f.scene.cameras.main.worldView=null;f.at(3160);assert.equal(f.sprites(HOT).length,4);assert.equal(f.sprites('eruption-floor-grate').length,0);
  assert(f.log.sprites.filter(s=>s.active&&s.steamSource?.sheetId===HOT).length===4,'Only the four current lids survive restored view');
  for(const r of f.driver.records.values())assert([...r.sprites.keys()].every(k=>!k.startsWith('floor-grate:')));
});
runtime('inspection/end/cancel/R/shutdown clean the single root lid and cannot leave detached metal',f=>{
  allHold(f,4);const first=[...f.driver.ownedSprites];f.scene.inspection=true;f.at(2920);assert.equal(f.driver.ownedSprites.length,0);assert(first.every(s=>!s.active));assert.equal(f.driver.records.size,0);
  f.scene.inspection=false;f.setState(null);f.at(0);
  for(const reason of ['complete','cancel']) {
    allHold(f,4);const owned=[...f.driver.ownedSprites];f.events.emit('shaft-jet-end',{castId:'cast-a',reason});f.setState(null);
    if(reason==='complete'){assert.equal(f.sprites(COOL).length,4);f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'cancel'});}
    assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.groups.size,0);assert(owned.every(s=>!s.active&&s.destroyCalls===1));
    f.at(0);
  }
  allHold(f,4);const live=[...f.driver.ownedSprites];f.setState(null);f.at(0);assert(live.every(s=>!s.active));assert.equal(f.driver.ownedSprites.length,0);
  allHold(f,4);f.events.emit('shutdown');assert.equal(f.driver.ownedSprites.length,0);assert(f.log.sprites.every(s=>!s.active));assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(s=>sheetKey(ID,s.id)).sort());
});


runtime('only middle platforms cannot become an origin or produce floating source metal',()=>{
  const f=fixture({floors:[{x:4200,y:3400},{x:4200,y:2800}]});
  try {
    f.group(2);f.active();for(const c of f.state.columns)f.front(c.id,c.topY);f.hold();f.at(2890);
    for(const r of f.driver.records.values()){assert.equal(r.rootFloor,null);assert.equal(r.visual.rootY,null);near(r.visual.fields.core.bottom,FIXTURE_BOTTOM);}
    assert.equal(f.sprites(HOT).length,0);
    assert.equal(f.sprites('eruption-floor-grate').length,0);assert(f.sprites('eruption-floor-vapor-loop').length>0);
  }finally{f.cleanup();}
});


check('all three approved nozzle states are standalone native96x48 single frames registered at48x32',()=>{
  for(const id of [HOT,WARN,COOL]){const s=sheets.get(id);assert(s);assert.equal(s.frameCount,1);assert.equal(s.frameWidth,96);assert.equal(s.frameHeight,48);assert.deepEqual(s.pivot,{x:48,y:32});assert.deepEqual(s.scale,{numerator:25,denominator:12});assert.equal(s.stretch,'none');}
  assert(!sheets.has('generated-nozzle-root-static'),'Combined root preview is not a second runtime steam/root layer');
});


function finishActualSteam(f,n=4) {
  allHold(f,n);const next=structuredClone(f.state);next.stage='recover';for(const c of next.columns)c.stage='done';f.setState(next);f.at(4490);
}
runtime('cooling starts at actual fade end,survives null state and ends1500ms later without complete deadline resets',f=>{
  finishActualSteam(f);assert.equal(f.driver.cooling.size,4);assert.equal(f.driver.records.size,0);
  const entries=[...f.driver.cooling.values()],keys=entries.map(v=>v.key),deadlines=entries.map(v=>v.deadline);
  for(const c of entries){near(c.coolAt,4490);near(c.deadline,5990);near(c.origin.x,c.x);near(c.origin.y,c.y);near(c.y,4000);}
  f.setState(null);f.at(5000);assert.equal(f.sprites(COOL).length,4);
  f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'complete'});f.at(5190);
  assert.deepEqual([...f.driver.cooling.keys()],keys);assert.deepEqual([...f.driver.cooling.values()].map(v=>v.deadline),deadlines);
  const before=f.driver.ownedSprites.map(v=>v);
  f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'complete'});f.at(5200);
  assert.deepEqual([...f.driver.cooling.values()].map(v=>v.deadline),deadlines);assert.deepEqual(f.driver.ownedSprites,before,'Repeated complete does not replace cold objects');
  f.at(5989);assert.equal(f.sprites(COOL).length,4);f.at(5990);assert.equal(f.driver.ownedSprites.length,0);assert.equal(f.driver.cooling.size,0);
  f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'complete'});f.at(6100);assert.equal(f.driver.ownedSprites.length,0,'Expired cold mouths cannot revive');
});
runtime('M/export/scene pause freeze cold-mouth pixels and opacity without changing the absolute cold deadline',f=>{
  finishActualSteam(f);f.setState(null);
  for(const flag of ['overviewOpen','exporting','scenePaused']) {
    const before=visualSnapshot(f),deadlines=[...f.driver.cooling.values()].map(v=>v.deadline);
    if(flag==='scenePaused')f.scene.sys.isPaused=()=>true;else f.scene[flag]=true;
    f.at(f.scene.encounter.clock+100);assert.deepEqual(visualSnapshot(f),before);assert.deepEqual([...f.driver.cooling.values()].map(v=>v.deadline),deadlines);
    if(flag==='scenePaused')f.scene.sys.isPaused=()=>false;else f.scene[flag]=false;
    f.at(f.scene.encounter.clock);assert.equal(f.sprites(COOL).length,4);
  }
});
runtime('cold mouths immediately clear on cancel,R,inspection,result and shutdown rather than waiting for their deadline',f=>{
  for(const mode of ['cancel','retry','inspection','result','shutdown']) {
    f.setState(null);f.at(0);f.scene.inspection=false;f.scene.encounter.result=null;finishActualSteam(f,2);
    const cold=[...f.driver.ownedSprites];assert.equal(cold.length,2);
    if(mode==='cancel')f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'cancel'});
    if(mode==='retry'){f.setState(null);f.at(0);}
    if(mode==='inspection'){f.scene.inspection=true;f.at(4491);}
    if(mode==='result'){f.scene.encounter.result='victory';f.at(4491);}
    if(mode==='shutdown')f.events.emit('shutdown');
    assert.equal(f.driver.ownedSprites.length,0,mode+' clears every cold sprite');assert.equal(f.driver.cooling.size,0,mode+' clears every cold record');assert(cold.every(v=>!v.active&&v.destroyCalls===1));
    assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(v=>sheetKey(ID,v.id)).sort());
  }
});
runtime('warning-only complete and unexpected null-state abort cannot fabricate cold mouths',f=>{
  f.group(2);f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'complete'});f.setState(null);f.at(1200);
  assert.equal(f.driver.cooling.size,0);assert.equal(f.driver.ownedSprites.length,0);
  f.setState(null);f.at(0);allHold(f,2);f.setState(null);f.at(3000);assert.equal(f.driver.cooling.size,0);assert.equal(f.driver.ownedSprites.length,0);
});
runtime('new same-cast warning replaces finite cold mouths once and cannot double the number of visible sources',f=>{
  finishActualSteam(f);const cold=[...f.driver.ownedSprites];f.group(4);f.active(4600);for(const c of f.state.columns)f.front(c.id,c.topY);f.at(4690);
  assert(cold.every(v=>!v.active&&v.destroyCalls===1));assert.equal(f.driver.cooling.size,0);assert.equal(f.sprites(HOT).length,4);
  assert.equal(f.sprites(COOL).length,0);assert.equal(f.sprites('pressure-base-grate').length,0);assert.equal(f.sprites('eruption-root-grate').length,0);
});

runtime('new hot mouth is above head/body and below independent authored root-vapor without composite duplicates',f=>{
  allHold(f,2);
  for(const r of f.driver.records.values()) {
    const mouth=r.sprites.get('root-nozzle'),vapor=r.sprites.get('root-vapor'),head=r.sprites.get('head'),core=r.sprites.get('core'),outer=r.sprites.get('outer');
    assert(mouth&&vapor&&head&&core&&outer);assert.equal(mouth.steamSource.sheetId,HOT);
    assert.equal(mouth.frame,0);assert.equal(mouth.alpha,1);assert.equal(vapor.steamSource.sheetId,'eruption-root-vapor-loop');
    assert(mouth.depth>head.depth&&mouth.depth>core.depth&&mouth.depth>outer.depth,'Native outlet covers the approved body/head base');
    assert(vapor.depth>mouth.depth,'Independent original animated side-vapor remains above the mouth');
  }
  assert(f.driver.ownedSprites.every(v=>v.steamSource?.sheetId!=='generated-nozzle-root-static'),'Preview composite never doubles native root vapor');
});
runtime('unexpected complete cannot defer cooling beyond event time using a future topAt',f=>{
  f.group(2);f.active(2800);const next=structuredClone(f.state);
  for(const c of next.columns){c.topAt=10000;c.stage='rise';}
  f.setState(next);f.at(2830);f.events.emit('shaft-jet-end',{castId:'cast-a',reason:'complete'});
  assert.equal(f.driver.records.size,0);assert.equal(f.driver.cooling.size,2);
  for(const c of f.driver.cooling.values()){near(c.coolAt,2830);near(c.deadline,4330);assert.equal(c.sprite.steamSource.sheetId,COOL);}
  f.setState(null);f.at(4329);assert.equal(f.sprites(COOL).length,2);f.at(4330);assert.equal(f.driver.ownedSprites.length,0);
});

runtime('R rejects stale future warning/released snapshots without cold-mouth revival,then accepts a genuine new cast',f=>{
  finishActualSteam(f,2);const stale=structuredClone(f.state),cold=[...f.driver.ownedSprites];
  f.at(0);assert.equal(f.driver.records.size,0);assert.equal(f.driver.groups.size,0);assert.equal(f.driver.cooling.size,0);assert.equal(f.driver.ownedSprites.length,0);
  assert(cold.every(v=>!v.active&&v.destroyCalls===1));
  f.at(500);assert.equal(f.driver.ownedSprites.length,0,'Future at/released snapshot cannot restore an old outlet after retry');
  const oldWarning=structuredClone(stale);oldWarning.stage='warning';delete oldWarning.releasedAt;for(const c of oldWarning.columns)c.stage='warning';
  f.setState(oldWarning);f.at(550);assert.equal(f.driver.records.size,0,'Future warning origin is also stale');
  const oldRelease=structuredClone(stale);oldRelease.at=0;f.setState(oldRelease);f.at(600);
  assert.equal(f.driver.records.size,0);assert.equal(f.driver.cooling.size,0,'Future release must be rejected even when warningAt fits the new clock');
  assert.deepEqual([...f.textures.keys()].sort(),manifest.sheets.map(v=>sheetKey(ID,v.id)).sort());
  f.group(2);f.active(2400);for(const c of f.state.columns)f.front(c.id,c.topY);f.hold();f.at(2490);
  assert.equal(f.driver.records.size,2);assert.equal(f.sprites(HOT).length,2,'Fresh real warning can reuse IDs after the retry reset');
  assert.equal(f.sprites(COOL).length,0);assert.deepEqual(stale.columns.map(v=>v.stage),['done','done'],'Snapshot ownership remains read-only');
});

console.log('\n'+passed+' PASS, '+failures.length+' FAIL');
if(failures.length)process.exitCode=1;
