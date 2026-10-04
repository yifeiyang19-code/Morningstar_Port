/** Delivery-contract v1 loader. Timing is sampled from the encounter clock, never Phaser timers. */
export const packageKey=id=>'vfx-package:'+id;
export const sheetKey=(id,sheet)=>packageKey(id)+':'+sheet;
const preloadQueues=new WeakMap();
function preloadQueue(loader){
 let pending=preloadQueues.get(loader);if(!pending){pending=new Set();preloadQueues.set(loader,pending);loader.once('complete',()=>preloadQueues.delete(loader));}return pending;
}
const localPath=p=>typeof p==='string'&&p.length>0&&!p.includes('\\')&&!p.split('/').some(x=>x==='..'||x==='.'||!x)&&!p.includes(':');
export function validatePackage(m){
 const fail=message=>{throw new Error(`VFX package ${m?.packageId||'?'}: ${message}`);};
 if(m?.schemaVersion!==1||! /^[a-z0-9.-]+$/.test(m.packageId||''))fail('invalid version/id');
 if(!Array.isArray(m.sheets)||!m.sheets.length||!Array.isArray(m.animations))fail('missing sheets/animations');
 const ids=new Set();
 for(const s of m.sheets){
  if(ids.has(s.id)||! /^[a-z0-9-]+$/.test(s.id||''))fail('duplicate/invalid sheet id');ids.add(s.id);
  if(!localPath(s.file))fail('non-local file path');
  for(const k of ['frameWidth','frameHeight','columns','rows','frameCount'])if(!Number.isInteger(s[k])||s[k]<1)fail('invalid '+k);
  if(s.frameWidth*s.columns>2048||s.frameHeight*s.rows>2048||s.frameCount>s.columns*s.rows||s.margin!==0||s.spacing!==0)fail('invalid grid');
  if(!Number.isFinite(s.scale?.numerator)||!Number.isFinite(s.scale?.denominator)||s.scale.numerator<=0||s.scale.denominator<=0)fail('invalid scale');
  if(!Number.isFinite(s.pivot?.x)||!Number.isFinite(s.pivot?.y)||s.pivot.x<0||s.pivot.x>s.frameWidth||s.pivot.y<0||s.pivot.y>s.frameHeight)fail('invalid pivot');
  if(!['normal','add','multiply'].includes(s.blendMode))fail('invalid blend');
  const frames=m.frameData?.[s.id];
  if(!Array.isArray(frames)||frames.length!==s.frameCount||new Set(frames.map(f=>f.frame)).size!==s.frameCount)fail('incomplete frame data');
  for(const f of frames){const b=f.bounds;if(!Number.isInteger(f.frame)||f.frame<0||f.frame>=s.frameCount||!b||![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.x<0||b.y<0||b.width<0||b.height<0||b.x+b.width>s.frameWidth||b.y+b.height>s.frameHeight)fail('invalid bounds');if(!f.sockets||!Array.isArray(f.contacts))fail('missing sockets/contacts');for(const p of [...Object.values(f.sockets),...f.contacts])if(!Number.isFinite(p.x)||!Number.isFinite(p.y))fail('invalid point');}
 }
 const animations=new Set();for(const a of m.animations){const s=m.sheets.find(s=>s.id===a.sheet);if(!s||animations.has(a.id)||!Array.isArray(a.frames)||!a.frames.length||a.frames.length!==a.durationsMs?.length||a.frames.some(f=>!Number.isInteger(f)||f<0||f>=s.frameCount)||a.durationsMs.some(n=>!Number.isFinite(n)||n<=0))fail('invalid animation');animations.add(a.id);}
 for(const a of m.audio||[])if(!localPath(a.file)||!Number.isFinite(a.gain)||a.gain<0||a.gain>1)fail('invalid audio');
 return m;
}
export function animationSample(animation,age){
 const duration=animation.durationsMs.reduce((sum,n)=>sum+n,0),ended=!animation.loop&&age>=duration;
 let time=Math.max(0,age);if(animation.loop)time%=duration;
 for(let i=0;i<animation.frames.length;i++){if(time<animation.durationsMs[i])return {frame:animation.frames[i],ended:false,visible:true};time-=animation.durationsMs[i];}
 return {frame:animation.frames.at(-1),ended,visible:!!animation.holdLast};
}
export default class VfxAssetPackage {
 static preload(scene,id,base,{sheets}={}){
  if(sheets!==undefined&&(!Array.isArray(sheets)||!sheets.length||new Set(sheets).size!==sheets.length))throw new Error('Invalid VFX preload sheet selection');
  const selection=sheets===undefined?null:new Set(sheets),pending=preloadQueue(scene.load);
  const key=packageKey(id),enqueue=data=>{
   const m=validatePackage(data);if(m.packageId!==id)throw new Error('VFX package id mismatch');
   if(selection&&[...selection].some(id=>!m.sheets.some(s=>s.id===id)))throw new Error('Unknown VFX preload sheet selection');
   for(const s of m.sheets.filter(s=>!selection||selection.has(s.id))){
    const texture=sheetKey(id,s.id),queued='sheet:'+texture;
    if(!scene.textures.exists(texture)&&!pending.has(queued)){pending.add(queued);scene.load.spritesheet(texture,base+'/'+s.file,{frameWidth:s.frameWidth,frameHeight:s.frameHeight,startFrame:0,endFrame:s.frameCount-1});}
   }
   for(const a of m.audio||[]){
    const audio=sheetKey(id,a.id),queued='audio:'+audio;
    if(!scene.cache.audio.exists(audio)&&!pending.has(queued)){pending.add(queued);scene.load.audio(audio,base+'/'+a.file);}
   }
  };
  if(scene.cache.json.exists(key))enqueue(scene.cache.json.get(key));else{
   scene.load.once('filecomplete-json-'+key,(_key,_type,data)=>enqueue(data));
   if(!pending.has('json:'+key)){pending.add('json:'+key);scene.load.json(key,base+'/manifest.json');}
  }
 }

 constructor(scene,id){this.s=scene;this.manifest=validatePackage(scene.cache.json.get(packageKey(id)));this.id=id;this.sheets=new Map(this.manifest.sheets.map(s=>[s.id,s]));this.animations=new Map(this.manifest.animations.map(a=>[a.id,a]));}
 create(id,x,y,depth=440){const s=this.sheets.get(id);if(!s)throw new Error('Missing VFX sheet '+id);const sprite=this.s.add.sprite(x,y,sheetKey(this.id,id),0).setScale(s.scale.numerator/s.scale.denominator).setDepth(depth).setOrigin(s.pivot.x/s.frameWidth,s.pivot.y/s.frameHeight);if(s.blendMode!=='normal')sprite.setBlendMode(s.blendMode==='add'?Phaser.BlendModes.ADD:Phaser.BlendModes.MULTIPLY);this.s.uiCamera?.ignore(sprite);return sprite;}
 place(sprite,id,x,y,flip=false){const s=this.sheets.get(id);if(flip&&!s.mirrorX)throw new Error('Sheet cannot mirror '+id);sprite.setPosition(x,y).setFlipX(flip).setOrigin((flip?s.frameWidth-s.pivot.x:s.pivot.x)/s.frameWidth,s.pivot.y/s.frameHeight);return sprite;}
 sample(sprite,id,age){const a=this.animations.get(id);if(!a)throw new Error('Missing VFX animation '+id);const result=animationSample(a,age);sprite.setFrame(result.frame).setVisible(result.visible);return result;}
 socket(id,frame,name,x,y,flip=false){const s=this.sheets.get(id),p=this.manifest.frameData[id].find(f=>f.frame===frame)?.sockets[name];if(!p)throw new Error('Missing VFX socket '+name);const scale=s.scale.numerator/s.scale.denominator;return {x:x+(p.x-s.pivot.x)*scale*(flip?-1:1),y:y+(p.y-s.pivot.y)*scale};}
}
