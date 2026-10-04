import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import VfxAssetPackage, { validatePackage, packageKey, animationSample } from '../src/Systems/vfx/VfxAssetPackage.js';
import SpeedPreviewPresentation, { SPEED_PREVIEW_SPEC, speedPreviewEnabled, attachmentWorld, sampleSpeedHistory, sampleSpeedHistoryAt, speedGhostSamples, speedJetReach, jetFloorContact } from '../src/Systems/vfx/SpeedPreviewPresentation.js';

// Delivery and presentation checks. Real player operation and canvas recordings remain separate evidence.
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const BASELINE='6c91962', MECH_RELEASE='9cf06b7', FX_SCALE=25/12, MECH_SCALE=25/6;
const gitFile=(ref,path)=>execFileSync('git',['show',ref+':'+path],{cwd:ROOT,maxBuffer:32*1024*1024});
const hash=data=>createHash('sha256').update(data).digest('hex');
const json=path=>JSON.parse(readFileSync(resolve(ROOT,path),'utf8'));
const near=(a,b,message='coordinate')=>assert(Math.abs(a-b)<1e-6,`${message}: ${a} != ${b}`);
let passed=0;const failures=[];
function check(name,fn){try{fn();passed++;console.log('PASS: '+name);}catch(error){failures.push(name);console.error('FAIL: '+name+'\n'+error.stack);}}
const manifests=['scare','slaughter'].map(skill=>({skill,base:'assets/vfx/skills/'+skill,m:validatePackage(json('assets/vfx/skills/'+skill+'/manifest.json'))}));
const mech=validatePackage(json('assets/vfx/mech/shared/dash-strike/manifest.json'));
const frozen=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(frozen);Object.freeze(value);}return value;};
function png(path){
 const bytes=readFileSync(resolve(ROOT,path)),chunks=[];let header;
 assert(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
 for(let p=8;p+12<=bytes.length;){const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);assert(p+n+12<=bytes.length);if(type==='IHDR')header=bytes.subarray(p+8,p+8+n);if(type==='IDAT')chunks.push(bytes.subarray(p+8,p+8+n));p+=n+12;if(type==='IEND')break;}
 assert(header&&chunks.length);assert.equal(header[8],8);assert.equal(header[9],6,'RGBA delivery');assert.deepEqual([...header.subarray(10)],[0,0,0]);
 const width=header.readUInt32BE(0),height=header.readUInt32BE(4),stride=width*4,raw=inflateSync(Buffer.concat(chunks)),data=Buffer.alloc(stride*height);assert.equal(raw.length,(stride+1)*height);
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){const offset=y*(stride+1),filter=raw[offset];assert(filter<=4);for(let x=0;x<stride;x++){const left=x>=4?data[y*stride+x-4]:0,up=y?data[(y-1)*stride+x]:0,ul=y&&x>=4?data[(y-1)*stride+x-4]:0;data[y*stride+x]=(raw[offset+x+1]+[0,left,up,Math.floor((left+up)/2),paeth(left,up,ul)][filter])&255;}}
 return {width,height,data};
}
const images=new Map();
for(const p of manifests)for(const sheet of p.m.sheets)images.set(p.skill+':'+sheet.id,png(p.base+'/'+sheet.file));
function framePixels(image,sheet,index){const x=index%sheet.columns*sheet.frameWidth,y=Math.floor(index/sheet.columns)*sheet.frameHeight,data=Buffer.alloc(sheet.frameWidth*sheet.frameHeight*4);for(let row=0;row<sheet.frameHeight;row++)image.data.copy(data,row*sheet.frameWidth*4,((y+row)*image.width+x)*4,((y+row)*image.width+x+sheet.frameWidth)*4);return data;}
const frames=new Map();for(const p of manifests)for(const sheet of p.m.sheets)frames.set(p.skill+':'+sheet.id,Array.from({length:sheet.frameCount},(_,i)=>framePixels(images.get(p.skill+':'+sheet.id),sheet,i)));
check('26 sheets190 frames remain candidates,only explicit preview authorized',()=>{
 assert.equal(manifests.reduce((n,p)=>n+p.m.sheets.length,0),26);assert.equal(manifests.reduce((n,p)=>n+p.m.sheets.reduce((v,s)=>v+s.frameCount,0),0),190);
 for(const {skill,m} of manifests){assert.equal(m.packageId,'skills.'+skill);assert.equal(m.status,'implemented-awaiting-review');assert.equal(m.authorizedForCoreIntegration,false);assert.equal(m.review.runtimePreviewAuthorized,true);assert.equal(m.review.dynamicVisualApproved,false);assert.equal(m.review.wholeSkillUserApproved,false);const scope=m.review.runtimePreviewScope;assert.equal(scope.type,'preview-only');assert.equal(scope.mergeToMain,false);assert.equal(scope.formalIntegrationAuthorized,false);assert.equal(scope.dynamicVisualApproved,false);assert.deepEqual(scope.canvas,{width:1920,height:1080,zoom:.48});assert.deepEqual(scope.playbackSpeeds,[1,.25]);}
});
check('actual PNG grids,bounds,hashes,source paths and fixed scales match delivery',()=>{
 for(const {skill,base,m} of manifests){
  for(const s of m.sheets){const im=images.get(skill+':'+s.id);assert.equal(im.width,s.frameWidth*s.columns);assert.equal(im.height,s.frameHeight*s.rows);assert(Math.max(im.width,im.height)<=2048);assert.deepEqual(s.scale,{numerator:25,denominator:12});assert.equal(s.stretch,'none');assert.equal(s.blendMode,'normal');assert.equal(hash(readFileSync(resolve(ROOT,base,s.file))),s.pngSha256);
   for(const f of m.frameData[s.id]){const data=frames.get(skill+':'+s.id)[f.frame];assert.equal(hash(data),s.frameRgbaSha256[f.frame]);let l=s.frameWidth,t=s.frameHeight,r=-1,b=-1;for(let y=0;y<s.frameHeight;y++)for(let x=0;x<s.frameWidth;x++)if(data[(y*s.frameWidth+x)*4+3]){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}assert.deepEqual(f.bounds,r<0?{x:0,y:0,width:0,height:0}:{x:l,y:t,width:r-l+1,height:b-t+1});}
  }
  for(const src of m.sources){for(const file of src.files)assert(readFileSync(resolve(ROOT,base,file)).length);for(const ref of src.originalChain||[]){assert(!ref.file.includes('..')&&!ref.file.includes(':'));assert.equal(hash(readFileSync(resolve(ROOT,base,ref.file))),ref.sha256);}}
 }
});
check('B and D socket copies equal independent9cf06b7 source,all three colors',()=>{
 for(const p of manifests)for(const kind of ['thruster','brake']){const local=json(p.base+'/source/speed-package/socket-mech-'+kind+'-sockets.json'),release=JSON.parse(gitFile(MECH_RELEASE,'assets/vfx/mech/shared/dash-strike/source/'+kind+'-sockets.json'));assert.deepEqual(local,release);for(const unit of ['blue','purple','green'])assert(local.poses.some(row=>row.unit===unit&&row.pose===(kind==='thruster'?'dash':'brake')));}
 const base='assets/vfx/mech/shared/dash-strike/';assert.deepEqual(mech,JSON.parse(gitFile(MECH_RELEASE,base+'manifest.json')));
 for(const unit of ['blue','purple','green'])for(const pose of ['dash','brake'])assert(readFileSync(resolve(ROOT,base+unit+'-'+pose+'.png')).equals(gitFile(MECH_RELEASE,base+unit+'-'+pose+'.png')));
});
class Sprite {
 constructor(x=0,y=0,key='',frame=0){Object.assign(this,{x,y,texture:{key},frame:{name:frame},active:true,visible:true,alpha:1,flipX:false,originX:0,originY:0,scaleX:1,scaleY:1,depth:0});}
 setScale(x,y=x){this.scaleX=x;this.scaleY=y;return this;}setDepth(v){this.depth=v;return this;}setOrigin(x,y=x){this.originX=x;this.originY=y;return this;}setBlendMode(v){this.blendMode=v;return this;}setPosition(x,y){this.x=x;this.y=y;return this;}setFlipX(v){this.flipX=v;return this;}setFrame(v){this.frame={name:v};return this;}setVisible(v){this.visible=v;return this;}setAlpha(v){this.alpha=v;return this;}setCrop(...v){this.crop=v;return this;}clearTint(){return this;}setTint(v){this.tint=v;return this;}setRotation(v){this.rotation=v;return this;}destroy(){this.active=false;this.visible=false;}
}
function makeScene(){
 const cache=new Map([...manifests.map(p=>[packageKey(p.m.packageId),p.m]),[packageKey(mech.packageId),mech]]),sprites=[];
 const scene={encounter:{clock:0,result:null,pressure:{action:null,arsenal:{action:null}}},inspection:false,overviewOpen:false,exporting:false,events:new EventEmitter(),cache:{json:{get:k=>cache.get(k),exists:k=>cache.has(k)},audio:{exists:()=>false}},textures:{exists:()=>true},uiCamera:{ignore:()=>{}},add:{sprite:(x,y,key,frame)=>{const s=new Sprite(x,y,key,frame);sprites.push(s);return s;}},cameras:{main:{zoom:.48}},scale:{width:1920,height:1080},arena:{allRects:[],solidRects:[]},boss:new Sprite(1000,2000,'blue_idle'),sprites};scene.boss.body={center:{x:1000,y:1800},bottom:2000,top:1600,x:900,y:1600,width:200,height:400,velocity:{x:0,y:0},blocked:{down:false},touching:{down:false}};return scene;
}
const pkgScene=makeScene(),mechPackage=new VfxAssetPackage(pkgScene,mech.packageId),fxPackages=new Map(manifests.map(p=>[p.skill,new VfxAssetPackage(pkgScene,p.m.packageId)]));
check('all three B/D mouths coincide in world space after noncentered FX mirroring',()=>{
 const golden={blue:{dash:[58.868752551313676,66.82093762448],brake:[96,112.5]},purple:{dash:[70.27179119346489,69.65164171151912],brake:[103,111.5]},green:{dash:[59.32109413515044,64.71088554211023],brake:[105,113.5]}};
 for(const unit of ['blue','purple','green'])for(const flip of [false,true])for(const pose of ['dash','brake']){
  const xy=golden[unit][pose],mouth=mechPackage.socket(unit+'-keys',pose==='dash'?1:2,pose==='dash'?'thruster-main':'brake-jet-front',1000,2000,flip);near(mouth.x,1000+(xy[0]-96)*MECH_SCALE*(flip?-1:1));near(mouth.y,2000+(xy[1]-128)*MECH_SCALE);
  const skill=unit==='blue'?'scare':'slaughter',pkg=fxPackages.get(skill),id='thruster-'+pose+'-'+unit,s=pkg.sheets.get(id),sprite=pkg.create(id,0,0);pkg.place(sprite,id,mouth.x,mouth.y,flip);const p=manifests.find(q=>q.skill===skill).m.frameData[id][0].sockets.outlet;
  assert.notEqual(s.pivot.x/s.frameWidth,.5);near(sprite.originX,(flip?s.frameWidth-s.pivot.x:s.pivot.x)/s.frameWidth);near(sprite.x+((flip?s.frameWidth-p.x:p.x)-sprite.originX*s.frameWidth)*sprite.scaleX,mouth.x);near(sprite.y+(p.y-sprite.originY*s.frameHeight)*sprite.scaleY,mouth.y);assert.equal(sprite.flipX,flip);sprite.destroy();
 }
});
check('actual three B residuals preserve source RGB/silhouette and independent300ms baked fade',()=>{
 for(const unit of ['blue','purple','green']){const skill=unit==='blue'?'scare':'slaughter',m=manifests.find(p=>p.skill===skill).m,id='afterimage-'+unit,s=m.sheets.find(s=>s.id===id),a=m.animations.find(a=>a.sheet===id),source=png('assets/vfx/mech/shared/dash-strike/'+unit+'-dash.png'),alphas=unit==='green'?[144,112,80,56,32,0]:[128,96,64,48,32,0];assert.deepEqual(s.pivot,{x:192,y:256});assert.equal(a.durationsMs.reduce((n,d)=>n+d,0),300);assert.equal(animationSample(a,259).frame,4);assert.equal(animationSample(a,260).frame,5);assert.equal(animationSample(a,299).visible,true);assert.equal(animationSample(a,300).visible,false);
  for(let f=0;f<s.frameCount;f++){const data=frames.get(skill+':'+id)[f];for(let y=0;y<384;y++)for(let x=0;x<384;x++){const i=(y*384+x)*4,j=(Math.floor(y/2)*192+Math.floor(x/2))*4,opaque=source.data[j+3]>0;assert.equal(data[i+3],opaque?alphas[f]:0);if(opaque&&alphas[f])assert.deepEqual(data.subarray(i,i+3),source.data.subarray(j,j+3));}}
 }
});
check('presentation changes preserve exact main/baseline or fixed canonical core source ownership after002',()=>{
 const refs=['main',BASELINE,'98ae396909787d63171b01c8787c70dcda2e687e','f66fa9828d7538d865c8575a7b09d2be39efdc2c','a8c7af5ebd5bbecee6d5c6f93d4fd51bcb9b0063','da67b6fbbd977e628547ade96086bf912d581386'];
 const clean=bytes=>bytes.toString('utf8').replace(/\r\n/g,'\n');
 for(const file of ['src/Systems/full-port/FullPortPressure.js','src/Systems/full-port/FullPortArsenal.js','src/Systems/ReworkBossPressure.js','src/Systems/vfx/PhantomWarningLine.js']){
  const actual=hash(clean(readFileSync(resolve(ROOT,file))));
  const matching=refs.find(ref=>actual===hash(clean(gitFile(ref,file))));
  assert(matching,file+' changed outside main or a fixed canonical core snapshot');
 }
});
check('formal scene loads/creates the preview only for explicit speedPreview=1 URLs',()=>{
 const source=readFileSync(resolve(ROOT,'src/Scenes/FullPortScene.js'),'utf8'),lines=source.split(/\r?\n/),calls=lines.filter(line=>line.includes('SpeedEventPresentation')&&!line.trim().startsWith('import '));assert.equal(calls.length,2,'Only the two explicit scene gate statements');
 for(const search of ['', '?scene=rework', '?speedPreview=0', '?speedPreview=true', '?scene=rework&speedPreview=1']){let loaded=0,created=0;class Preview{static preload(){loaded++;}constructor(){created++;}}const scene={};new Function('location','SpeedEventPresentation','URLSearchParams',calls.join('\n')).call(scene,{search},Preview,URLSearchParams);const expected=search.endsWith('speedPreview=1')?1:0;assert.equal(loaded,expected);assert.equal(created,expected);assert.equal(!!scene.speedPreviewPresentation,!!expected);}
});
check('runtime admission is explicit preview only and refuses formal-authorized candidates',()=>{
 for(const search of ['', '?scene=rework', '?speedPreview=0', '?speedPreview=true']){assert.equal(speedPreviewEnabled(search),false);const scene=makeScene(),preview=new SpeedPreviewPresentation(scene,{search});assert.equal(preview.ready,false);assert.equal(preview.ownedSprites.length,0);assert.equal(scene.events.listenerCount('postupdate'),0);preview.destroy();}
 assert.equal(speedPreviewEnabled('?scene=rework&speedPreview=1'),true);
 const scene=makeScene(),preview=new SpeedPreviewPresentation(scene,{search:'?speedPreview=1'});assert.equal(preview.ready,true);assert.equal(scene.events.listenerCount('postupdate'),1);preview.destroy();assert.equal(scene.events.listenerCount('postupdate'),0);assert.equal(scene.events.listenerCount('shutdown'),0);
 const bad=makeScene(),manifest=structuredClone(manifests[0].m);manifest.authorizedForCoreIntegration=true;const get=bad.cache.json.get;bad.cache.json.get=key=>key===packageKey(manifest.packageId)?manifest:get(key);assert.throws(()=>new SpeedPreviewPresentation(bad,{search:'?speedPreview=1'}),/preview-only authorization/);
});
check('runtime attachment uses actual source socket and mirrors the FX pivot on every color',()=>{
 for(const {m} of manifests)for(const sheet of m.sheets.filter(s=>s.id.startsWith('thruster-')))for(const facing of [1,-1]){const p=attachmentWorld(sheet,1000,2000,facing),socket=sheet.mechSocket,world=mechPackage.socket(socket.unit+'-keys',socket.pose==='dash'?1:2,socket.socket,1000,2000,facing<0);near(p.x,world.x);near(p.y,world.y);near(p.origin.x,(facing<0?sheet.frameWidth-sheet.pivot.x:sheet.pivot.x)/sheet.frameWidth);near(p.origin.y,sheet.pivot.y/sheet.frameHeight);const degrees=facing<0?socket.mirroredDirectionDeg:socket.directionDeg;near(Math.cos(p.directionDeg*Math.PI/180),Math.cos(degrees*Math.PI/180));near(Math.sin(p.directionDeg*Math.PI/180),Math.sin(degrees*Math.PI/180));}
 assert.equal(attachmentWorld({},1000,2000,1),null);
});
check('four fixed time ages follow2600 and2100 true histories without changing their original birth',()=>{
 assert.deepEqual(SPEED_PREVIEW_SPEC.ghostAgesMs,[32,80,152,256]);assert.equal(SPEED_PREVIEW_SPEC.ghostLifeMs,300);assert.equal(SPEED_PREVIEW_SPEC.brakeMs,200);
 for(const speed of [2600,2100])for(const facing of [1,-1]){const history=frozen(Array.from({length:15},(_,i)=>({at:1000+i*50,x:1000+facing*speed*i*.05,y:2000,distance:speed*i*.05}))),before=JSON.stringify(history),samples=speedGhostSamples(history,.48);assert.equal(samples.length,4);
  for(let i=0;i<4;i++){const p=samples[i],age=[32,80,152,256][i];near(p.bornAt,1700-age);near(p.expiresAt,p.bornAt+300);near(p.at,p.bornAt);near(p.x,1000+facing*speed*(700-age)/1000);near(p.distancePx,speed*age/1000*.48);assert.notEqual(p.bornAt,1700);}
  assert.deepEqual(speedGhostSamples(history,.48),samples,'Repeated stopped history must not renew any birth');const changedZoom=speedGhostSamples(history,.36);for(let i=0;i<4;i++){near(changedZoom[i].bornAt,samples[i].bornAt);near(changedZoom[i].x,samples[i].x);near(changedZoom[i].distancePx,samples[i].distancePx*.75);}assert.equal(JSON.stringify(history),before);
 }
 const curved=frozen([{at:0,x:100,y:200,distance:0},{at:100,x:100,y:500,distance:300},{at:200,x:500,y:500,distance:700}]);assert.deepEqual(sampleSpeedHistory(curved,400),{x:200,y:500,at:125,distance:400});assert.deepEqual(sampleSpeedHistoryAt(curved,150),{x:300,y:500,distance:500,at:150});assert.equal(sampleSpeedHistoryAt(curved,-1),null);assert.equal(sampleSpeedHistory(curved,701),null);assert.deepEqual(speedGhostSamples([],.48),[null,null,null,null]);
});
function newPreview(){const scene=makeScene(),preview=new SpeedPreviewPresentation(scene,{search:'?speedPreview=1'});return {scene,preview};}
function scareFixture(){
 const {scene,preview}=newPreview(),action={kind:'scare',castId:'scare-test',at:0,stage:'warning',dir:1,startX:1000,startY:1800,distance:1800,grounded:false};scene.encounter.pressure.action=action;preview.update();action.stage='rush';action.rushAt=900;scene.encounter.clock=900;preview.update();
 for(let i=1;i<=12;i++){scene.encounter.clock=900+i*50;scene.boss.body.center.x=1000+2600*i*.05;preview.update();}return {scene,preview,action,stopAt:1500};
}
function phantomFixture(index=0,skipRecover=false,facing=1){
 const {scene,preview}=newPreview(),releaseAt=1600+index*700,stopAt=releaseAt+400,source=new Sprite(1000,2000,index%2?'green_melee_original':'purple_melee_original'),strike={index,sx:1000,ex:1000+facing*2000,feet:2000,facing,previous:1000,mech:source,ghosts:[],released:true,done:false},action={kind:'slaughter',castId:'phantom-test-'+index,at:0,strikes:[strike]};scene.encounter.pressure.arsenal.action=action;
 for(let elapsed=0;elapsed<=400;elapsed+=50){if(skipRecover&&elapsed===400)break;scene.encounter.clock=releaseAt+elapsed;strike.mech.x=1000+facing*2100*elapsed/1000;strike.previous=strike.mech.x;preview.update();}
 strike.mech.x=1000+facing*840;strike.previous=strike.mech.x;strike.endedAt=stopAt;if(!skipRecover){scene.encounter.clock=stopAt;preview.update();}return {scene,preview,strike,action,releaseAt,stopAt};
}
function runningPhantomFixture(index=0,facing=1){const fixture=phantomFixture(index,true,facing);delete fixture.strike.endedAt;fixture.strike.mech.x=1000+facing*735;fixture.strike.previous=fixture.strike.mech.x;return fixture;}
function renderedState(preview){return preview.ownedSprites.map(s=>({x:s.x,y:s.y,frame:s.frame.name,alpha:s.alpha,visible:s.visible,flip:s.flipX,origin:[s.originX,s.originY],source:s.speedPreviewSource}));}
check('scare warns orange until actual rush edge,then50ms white flash coexists with the immediate native jet',()=>{
 for(const facing of [1,-1]){
  const {scene,preview}=newPreview(),action={kind:'scare',castId:'warning-test',at:0,stage:'warning',dir:facing,startX:1000,startY:1800,distance:1123,grounded:false};scene.encounter.pressure.action=action;const protectedBefore=JSON.stringify({distance:action.distance,startX:action.startX,startY:action.startY,dir:action.dir,at:action.at,body:scene.boss.body});preview.update();assert(preview.presentationState().scare.warningSegments>1);
  for(const time of [849,850,899]){scene.encounter.clock=time;preview.update();assert.equal(preview.presentationState().scare.warningFlash,false,'No premature flash before true release');}
  action.stage='rush';action.rushAt=900;scene.encounter.clock=900;preview.update();let state=preview.presentationState();assert.equal(state.scare.actorFrame,1);assert.equal(state.scare.warningFlash,true);assert(state.scare.warningSegments>0);near(state.scare.whiteFlashBornAt,900);near(state.scare.whiteFlashExpiresAt,950);assert(preview.ownedSprites.some(s=>s.speedPreviewSource.role==='long-jet'),'Jet must start in actual release update');assert(preview.ownedSprites.filter(s=>s.speedPreviewSource.role.startsWith('warning')).every(s=>s.frame.name===4&&s.alpha===1&&s.scaleX===FX_SCALE));
  scene.encounter.clock=949;preview.update();assert.equal(preview.presentationState().scare.warningFlash,true);scene.encounter.clock=950;preview.update();state=preview.presentationState();assert.equal(state.scare.warningSegments,0);assert.equal(state.scare.warningFlash,false);assert(preview.ownedSprites.some(s=>s.speedPreviewSource.role==='long-jet'));assert.equal(JSON.stringify({distance:action.distance,startX:action.startX,startY:action.startY,dir:action.dir,at:action.at,body:scene.boss.body}),protectedBefore);assert.equal(scene.encounter.clock,950);preview.destroy();
 }
 const fixture=scareFixture(),state=fixture.preview.presentationState();assert.equal(state.scare.ghosts.length,4);assert(state.scare.ghosts.every(g=>g.spriteAlpha===1));const mouth=state.scare.attachments.dash,jet=fixture.preview.ownedSprites.find(s=>s.speedPreviewSource.role==='long-jet');near(jet.x,mouth.x);near(jet.y,mouth.y);fixture.preview.destroy();
});
check('left/right warning repeats mirror their own pivot and crop to one continuous actual route',()=>{
 for(const facing of [1,-1]){
  const {scene,preview}=newPreview(),action={kind:'scare',castId:'route-'+facing,at:0,stage:'warning',dir:facing,startX:1000,startY:1800,distance:1123,grounded:false};scene.encounter.pressure.action=action;preview.update();const repeats=preview.ownedSprites.filter(s=>s.speedPreviewSource.role==='warning-repeat'),repeat=fxPackages.get('scare').sheets.get('warning-line-repeat'),cap=fxPackages.get('scare').sheets.get('warning-line-end'),end=action.startX+facing*action.distance;
  const intervals=repeats.map(sprite=>{assert.equal(sprite.flipX,facing<0);near(sprite.originX,facing<0?1:0);near(sprite.scaleX,FX_SCALE);assert.equal(sprite.scaleY,sprite.scaleX);const [x,,width]=sprite.crop;assert(x>=0&&width>0&&x+width<=repeat.frameWidth);const nativeA=facing<0?repeat.frameWidth-x:x,nativeB=facing<0?repeat.frameWidth-x-width:x+width,worldA=sprite.x+(nativeA-sprite.originX*repeat.frameWidth)*sprite.scaleX,worldB=sprite.x+(nativeB-sprite.originX*repeat.frameWidth)*sprite.scaleX;return [Math.min(worldA,worldB),Math.max(worldA,worldB)];}).sort((a,b)=>a[0]-b[0]);
  assert(repeats.some(s=>s.crop[2]<repeat.frameWidth),'Fixture exercises a partial last tile');near(intervals[0][0],facing<0?end+cap.frameWidth*FX_SCALE:action.startX);near(intervals.at(-1)[1],facing<0?action.startX:end-cap.frameWidth*FX_SCALE);for(let i=1;i<intervals.length;i++)near(intervals[i-1][1],intervals[i][0],'No warning overlap/gap');preview.destroy();
 }
});
check('M and export freeze combat-clock frames,positions,history births and independent tails',()=>{
 const {scene,preview,action,stopAt}=scareFixture();action.stage='recover';action.recoverAt=stopAt;preview.update();const expected=renderedState(preview),ghosts=preview.presentationState().ghosts,tails=preview.presentationState().tails,clock=scene.encounter.clock;scene.overviewOpen=true;for(let i=0;i<10;i++)preview.update();assert.deepEqual(renderedState(preview),expected);assert.deepEqual(preview.presentationState().ghosts,ghosts);assert.deepEqual(preview.presentationState().tails,tails);assert.equal(scene.encounter.clock,clock);scene.overviewOpen=false;scene.exporting=true;preview.update();assert.deepEqual(renderedState(preview),expected);scene.exporting=false;scene.encounter.clock+=25;preview.update();assert.notDeepEqual(renderedState(preview),expected);preview.destroy();
});
for(const index of [0,1])for(const skipRecover of [false,true])check(`${index?'green':'purple'} complete after150ms keeps brake200ms and frozen final ghost births300ms${skipRecover?' even when recover update was skipped':''}`,()=>{
 const {scene,preview,strike,action,stopAt}=phantomFixture(index,skipRecover,index?-1:1);strike.done=true;scene.encounter.clock=stopAt+150;preview.update();scene.encounter.pressure.arsenal.action=null;preview.update();let state=preview.presentationState();const brake=state.tails.find(t=>t.kind==='thruster-brake');assert(brake,'Normal completion must retain its200ms D short jet');near(brake.bornAt,stopAt);near(brake.expiresAt,stopAt+200);const heldPose=state.tails.find(t=>t.kind==='brake-actor');assert(heldPose,'The D pose must remain attached until its short jet ends');near(heldPose.expiresAt,stopAt+200);assert(preview.ownedSprites.some(s=>s.speedPreviewSource.role==='actor'&&s.frame.name===2&&s.visible));assert(state.ghosts.some(g=>g.visible),'Latest300ms ghost must survive150ms core recovery');assert(state.ghosts.every(g=>g.frozen));const births=state.ghosts.map(g=>({at:g.bornAt,expire:g.expiresAt,x:g.x}));
 scene.encounter.clock=stopAt+199;preview.update();state=preview.presentationState();assert(state.tails.some(t=>t.kind==='thruster-brake'));assert.deepEqual(state.ghosts.map(g=>({at:g.bornAt,expire:g.expiresAt,x:g.x})),births);scene.encounter.clock=stopAt+200;preview.update();assert(!preview.presentationState().tails.some(t=>t.kind==='thruster-brake'));assert(preview.presentationState().ghosts.some(g=>g.visible));const deadline=Math.max(...births.map(g=>g.expire));scene.encounter.clock=deadline;preview.update();assert.equal(preview.ownedSprites.length,0);assert.equal(preview.presentationState().recordCount,0);assert.equal(preview.presentationState().tails.length,0);preview.destroy();
});
check('supplied A0/B/D contacts stay empty,so foot skid/rain never appears from a nearby platform',()=>{
 for(const unit of ['blue','purple','green'])assert(mech.frameData[unit+'-keys'].every(f=>f.contacts.length===0));
 for(const fixture of [scareFixture(),phantomFixture(0),phantomFixture(1)]){const {scene,preview}=fixture;scene.arena.allRects=[[0,scene.boss.body.bottom+10,5000,100]];scene.boss.body.blocked.down=false;scene.boss.body.touching.down=false;preview.update();const state=preview.presentationState();assert(!preview.ownedSprites.some(s=>/ground-skid|ground-rain/.test(s.speedPreviewSource.sheetId)));assert.equal(state.dynamicTextures.length,0);preview.destroy();}
});
check('finite plume rays select only the nearest floor top,with earlier walls and out-of-reach slabs blocking dust',()=>{
 const point={x:0,y:0,directionDeg:45},floor=[-100,50,200,20],wall=[20,-10,10,200];const contact=jetFloorContact(point,100,[floor]);assert(contact);near(contact.point.x,50);near(contact.point.y,50);near(contact.distance,Math.sqrt(5000));assert.deepEqual(contact.normal,{x:0,y:-1});assert.deepEqual(contact.rect,floor);assert.equal(jetFloorContact(point,100,[floor,wall]),null);assert.equal(jetFloorContact(point,100,[wall,floor]),null);assert.equal(jetFloorContact(point,100,[[-100,120,300,20]]),null);assert.equal(jetFloorContact({x:0,y:0,directionDeg:186},100,[floor]),null);
 for(const {m} of manifests)for(const s of m.sheets.filter(s=>s.id.startsWith('thruster-dash-')))for(const f of m.frameData[s.id]){const right=speedJetReach(s,f,1),left=speedJetReach(s,f,-1);assert(Number.isFinite(right)&&right>0);near(right,left,'Mirrored native bounds preserve finite ray reach');}
});
check('blue/green true near-floor plume contacts register native dust with a global two-instance budget',()=>{
 for(const index of [-1,1]){const fixture=index===-1?scareFixture():runningPhantomFixture(index),{scene,preview}=fixture,floor=[-10000,2000,20000,100];scene.arena.allRects=[floor];scene.arena.solidRects=[floor];scene.encounter.clock+=1;preview.update();let state=preview.presentationState(),dust=preview.ownedSprites.filter(s=>s.speedPreviewSource.sheetId==='ground-dust');assert(dust.length>0,'Downward rear plume must interact with a real reachable floor');assert(dust.length<=2);assert(state.groundContacts.length>0);assert(state.groundContacts.every(c=>c.contactKind==='jet-floor'));
  for(const contact of state.groundContacts){near(contact.point.y,floor[1]);assert(Number.isFinite(contact.point.x));assert(contact.range>0);assert.deepEqual(contact.rect,floor);near(contact.expiresAt-contact.bornAt,320);assert.equal(contact.sheetId,'ground-dust');assert(dust.some(s=>Math.abs(s.x-contact.point.x)<1e-6&&Math.abs(s.y-contact.point.y)<1e-6));}
  for(const sprite of dust){near(sprite.scaleX,FX_SCALE);near(sprite.scaleY,FX_SCALE);near(sprite.originY,72/96);assert.equal(sprite.alpha,1);}
  scene.overviewOpen=true;const rendered=renderedState(preview),contacts=preview.presentationState().groundContacts;for(let n=0;n<10;n++)preview.update();assert.deepEqual(renderedState(preview),rendered);assert.deepEqual(preview.presentationState().groundContacts,contacts);scene.overviewOpen=false;
  for(let i=1;i<=15;i++){scene.encounter.clock+=25;if(index===-1)scene.boss.body.center.x+=65;else{fixture.strike.mech.x+=52.5;delete fixture.strike.endedAt;}preview.update();assert(preview.ownedSprites.filter(s=>s.speedPreviewSource.sheetId==='ground-dust').length<=2);}
  scene.encounter.pressure.action=null;scene.encounter.pressure.arsenal.action=null;preview.clear('cancel');assert.equal(preview.ownedSprites.length,0);assert.equal(preview.presentationState().groundContacts.length,0);preview.destroy();
 }
});
check('purple upward plume,walls before ground,and distant floors never manufacture dust',()=>{
 for(const mode of ['purple','wall-first','out-of-reach']){const fixture=mode==='purple'?runningPhantomFixture(0):scareFixture(),{scene,preview}=fixture;let floor=[-10000,mode==='out-of-reach'?10000:2000,20000,100],rows=[floor];if(mode==='wall-first'){const point=preview.presentationState().scare.attachments.dash;rows.push([point.x-30,point.y-10,20,1000]);}scene.arena.allRects=rows;scene.arena.solidRects=rows;scene.encounter.clock+=1;preview.update();assert(!preview.ownedSprites.some(s=>/ground-dust|ground-skid|ground-rain/.test(s.speedPreviewSource.sheetId)),mode);assert.equal(preview.presentationState().groundContacts.length,0,mode);preview.destroy();}
});
check('R shutdown removes active real floor-dust patches and the next scene starts clean',()=>{
 const {scene,preview}=scareFixture(),floor=[-10000,2000,20000,100];scene.arena.allRects=[floor];scene.arena.solidRects=[floor];scene.encounter.clock++;preview.update();assert(preview.presentationState().groundPatchCount>0);assert(preview.ownedSprites.some(s=>s.speedPreviewSource.sheetId==='ground-dust'));scene.events.emit('shutdown');assert.equal(preview.ownedSprites.length,0);assert.equal(preview.presentationState().groundPatchCount,0);assert.equal(preview.presentationState().groundContacts.length,0);assert.equal(scene.events.listenerCount('postupdate'),0);assert.equal(scene.events.listenerCount('shutdown'),0);const next=newPreview();next.preview.update();assert.equal(next.preview.ownedSprites.length,0);next.preview.destroy();
});
check('retired caster preserves its released phantom until the genuine endpoint',()=>{
 const {scene,preview,action,strike,stopAt}=phantomFixture();delete strike.endedAt;action.viewStopped=true;scene.encounter.clock=stopAt+25;strike.mech.x+=52.5;preview.update();assert.equal(preview.presentationState().phantoms[0].phase,'rush');assert(preview.ownedSprites.length>0);preview.destroy();
});
check('true cancellation,inspection,result,clock rollback and R shutdown leave no owned objects/listeners',()=>{
 for(const reason of ['cancel','inspection','result','clock rollback','shutdown']){const {scene,preview}=scareFixture();if(reason==='cancel'){scene.encounter.pressure.action=null;preview.update();}else if(reason==='inspection'){scene.inspection=true;preview.update();}else if(reason==='result'){scene.boss.setVisible(false);scene.encounter.result='victory';preview.update();}else if(reason==='clock rollback'){scene.encounter.clock=0;preview.update();}else scene.events.emit('shutdown');assert.equal(preview.ownedSprites.length,0,reason);assert.equal(preview.presentationState().recordCount,0,reason);assert.equal(preview.presentationState().tails.length,0,reason);assert.equal(scene.boss.visible,reason!=='result',reason+' original actor visibility');preview.destroy();assert.equal(scene.events.listenerCount('postupdate'),0);assert.equal(scene.events.listenerCount('shutdown'),0);}
 const restarted=newPreview();restarted.preview.update();assert.equal(restarted.preview.ownedSprites.length,0);restarted.preview.destroy();
});

console.log(`Speed VFX checks: ${passed} passed, ${failures.length} failed`);
if(failures.length)process.exitCode=1;
