import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// One G-floor seam repair using the already accepted B2 raster kit.
// Layout, shared lift geometry and the accepted UnderEast package stay unchanged.
export const EAST_GROUND_PIXEL_SCALE=25/12;
export const EAST_GROUND_KEY_PREFIX='east-ground-material:';
const MATERIAL_PATH='assets/images/regions/underEast/monitor-wall/';
const S=EAST_GROUND_PIXEL_SCALE;
export const EAST_GROUND_MATERIAL_ASSETS=Object.freeze([
 {id:'wall',file:'lift-shaft-wall.png',width:212,height:688},
 {id:'pier',file:'lift-exterior-wall.png',width:154,height:872},
 {id:'surround',file:'lift-door-surround.png',width:247,height:148},
 {id:'button',file:'lift-call-wallplate.png',width:58,height:74},
 {id:'threshold',file:'lift-threshold.png',width:211,height:12},
 {id:'floor-light',file:'lift-floor-light.png',width:302,height:38},
 {id:'floor-extension',file:'lift-floor-extension.png',width:154,height:38},
].map(a=>Object.freeze({...a,key:EAST_GROUND_KEY_PREFIX+a.id,url:MATERIAL_PATH+a.file})));
export const EAST_GROUND_MATERIAL_SPEC=Object.freeze({
 groundY:6272,b2Y:7808,b2TranslationY:-1536,clock:'world',collision:false,
 sampleEnvelope:Object.freeze([29376,5024,3392,1352]),
 mainWall:Object.freeze([29376,5024,3072,1248]),
 shaft:Object.freeze([32008,5024,440,1352]),
 exterior:Object.freeze([32448,5024,320,1352]),
 piers:Object.freeze([Object.freeze([29376,5024,112,1248]),Object.freeze([32336,5024,112,1248])]),
 buttonAnchor:Object.freeze([31918,6272]),
 surround:Object.freeze([31970.708333333332,5988.666666666667]),
 threshold:Object.freeze([32008.208333333332,6272]),
 button:Object.freeze([31860,6104]),
 light:Object.freeze([31818,6272]),
 frameAperture:Object.freeze([18,16,211,132]),
 originalCarFrame:Object.freeze([32008.208333333332,6022,439.58333333333337,275]),
 portalStrips:Object.freeze([
  Object.freeze([30212,5912,52,360]),Object.freeze([30536,5912,52,360]),
  Object.freeze([30212,5860,376,52]),Object.freeze([30212,6272,376,24]),
 ]),
});
const asset=id=>EAST_GROUND_MATERIAL_ASSETS.find(a=>a.id===id);
const rect=r=>({x:r[0],y:r[1],w:r[2],h:r[3]});
const area=r=>r.w*r.h;
const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function minus(r,cut){
 if(!intersects(r,cut))return [r];
 const x=Math.max(r.x,cut.x),y=Math.max(r.y,cut.y),right=Math.min(r.x+r.w,cut.x+cut.w),bottom=Math.min(r.y+r.h,cut.y+cut.h);
 return [{x:r.x,y:r.y,w:r.w,h:y-r.y},{x:r.x,y:bottom,w:r.w,h:r.y+r.h-bottom},
  {x:r.x,y,w:x-r.x,h:bottom-y},{x:right,y,w:r.x+r.w-right,h:bottom-y}]
  .filter(p=>p.w>1e-8&&p.h>1e-8);
}
export function preloadEastGroundMaterial(s){
 // Independent east keys make the reused raster dependency explicit. Never
 // replace, recolour or release the approved UnderEast texture keys/PNGs.
 for(const a of EAST_GROUND_MATERIAL_ASSETS)if(!s.textures.exists(a.key))s.load.image(a.key,a.url);
}
export const EAST_GROUND_MATERIAL_LOAD=Object.freeze({order:25,load:preloadEastGroundMaterial});
export function makeEastGroundMaterialPlan(data){
 const plan=[],spec=EAST_GROUND_MATERIAL_SPEC;
 const portal=(data?.eastTowerGreybox?.decorations||[]).filter(o=>o.name?.startsWith('East portal '));
 const masks=(portal.length?portal:spec.portalStrips.map(rect)).map(o=>({x:o.x,y:o.y,w:o.w,h:o.h}));
 const put=(role,id,world,depth,sourceX=0,sourceY=0,extra={})=>{
  const a=asset(id),source={x:sourceX,y:sourceY,w:world.w/S,h:world.h/S};
  if(!a||source.x<-.000001||source.y<-.000001||source.x+source.w>a.width+.000001||source.y+source.h>a.height+.000001)
   throw new Error('East G crop outside original raster: '+role);
  plan.push({role,assetId:id,key:a.key,file:a.file,visibleRect:{...world},sourceCrop:source,
   position:{x:world.x-source.x*S,y:world.y-source.y*S},nativeSize:{width:a.width,height:a.height},
   scale:S,depth,collision:false,...extra});
 };
 const wall=rect(spec.mainWall),tileWidth=asset('wall').width*S;
 const wallPhaseX=((wall.x-spec.shaft[0])/S%asset('wall').width+asset('wall').width)%asset('wall').width;
 const wallPhaseY=((wall.y-6376)/S%asset('wall').height+asset('wall').height)%asset('wall').height;
 const pierPhaseY=((spec.exterior[1]-6376)/S%asset('pier').height+asset('pier').height)%asset('pier').height;
 // Seven native columns. Only columns crossing the four existing grey portal
 // frame strips are split; the aperture keeps the same continuous wall behind it.
 for(let column=0,x=wall.x;x<wall.x+wall.w-1e-8;column++){
  const sourceStartX=column===0?wallPhaseX:0;
  const tile={x,y:wall.y,w:Math.min(tileWidth-sourceStartX*S,wall.x+wall.w-x),h:wall.h};
  let pieces=[tile];for(const mask of masks)pieces=pieces.flatMap(p=>minus(p,mask));
  pieces.forEach((p,i)=>put('main-wall','wall',p,-75,sourceStartX+(p.x-tile.x)/S,wallPhaseY+(p.y-tile.y)/S,{column,fragment:i}));
  x+=tile.w;
 }
 // Repeat the same twelve native wall crops to match the accepted room brightness.
 // The overlay adds no geometry, raster, lamp or freehand artwork.
 const exposureSources=plan.filter(p=>p.role==='main-wall');
 for(const p of exposureSources)plan.push({...p,role:'main-wall-exposure',depth:-74.5,alpha:.30,blendMode:'ADD',
  position:{...p.position},sourceCrop:{...p.sourceCrop},visibleRect:{...p.visibleRect},nativeSize:{...p.nativeSize},
  exposureOf:{column:p.column,fragment:p.fragment}});
 spec.piers.forEach((r,i)=>put('outer-pier','pier',rect(r),-74,i?asset('pier').width-r[2]/S:0,pierPhaseY,{side:i?'right':'left'}));
 put('shaft-back','wall',rect(spec.shaft),-30,0,wallPhaseY);
 put('outer-exterior','pier',rect(spec.exterior),-74,0,pierPhaseY);
 const native=(role,id,point,depth,extra={})=>{const a=asset(id);put(role,id,{x:point[0],y:point[1],w:a.width*S,h:a.height*S},depth,0,0,extra);};
 native('door-surround','surround',spec.surround,25,{hollow:true,aperture:[...spec.frameAperture]});
 native('button-wallplate','button',spec.button,10);
 native('threshold','threshold',spec.threshold,25);
 native('floor-light','floor-light',spec.light,24.5,{alpha:0,worldAnimated:true});
 put('outer-floor-extension','floor-extension',{x:32448,y:6272,w:320,h:asset('floor-extension').height*S},24);
 return {scale:S,spec,masks,tiles:plan,mainWallTileColumns:7,
  mainWallFragments:plan.filter(p=>p.role==='main-wall').length,
  exposureCopies:exposureSources.length,mainWallExposure:{alpha:.30,blendMode:'ADD',depth:-74.5},
  expectedMainWallArea:area(wall)-masks.filter(m=>intersects(m,wall)).reduce((sum,m)=>sum+area({x:Math.max(m.x,wall.x),y:Math.max(m.y,wall.y),w:Math.min(m.x+m.w,wall.x+wall.w)-Math.max(m.x,wall.x),h:Math.min(m.y+m.h,wall.y+wall.h)-Math.max(m.y,wall.y)}),0)};
}
const worldNow=s=>Number.isFinite(s.clocks?.worldNow)?s.clocks.worldNow:Number.isFinite(s.encounter?.clock)?s.encounter.clock:0;
const frozen=s=>!s.ready||s.exporting||s.overviewOpen||s.clocks?.worldPaused||s.time?.paused||s.anims?.paused||s.physics?.world?.isPaused||s.sys?.isPaused?.();
const clamp=n=>Math.max(0,Math.min(1,n));
export function initializeEastGroundMaterial(art,s,data){
 if(art.eastGroundMaterial&&!art.eastGroundMaterial.snapshot().destroyed)return art.eastGroundMaterial;
 const plan=makeEastGroundMaterialPlan(data),objects=[];let destroyed=false,lastWorldNow=worldNow(s),updates=0,arrival=false,doorAlpha=0;
 for(const p of plan.tiles){
  const a=asset(p.assetId);if(!s.textures.exists(p.key))throw new Error('East G raster was not preloaded: '+p.key);
  const source=s.textures.get(p.key).getSourceImage();if(source.width!==a.width||source.height!==a.height)throw new Error('East G raster native dimensions changed: '+p.key);
  const image=s.add.image(p.position.x,p.position.y,p.key).setOrigin(0).setScale(S).setDepth(p.depth)
   .setCrop(p.sourceCrop.x,p.sourceCrop.y,p.sourceCrop.w,p.sourceCrop.h)
   .setName('east-ground-material:'+p.role).setData('region','east').setData('eastGroundMaterial',true);
  if(Number.isFinite(p.alpha))image.setAlpha(p.alpha);if(p.blendMode)image.setBlendMode(p.blendMode);
  s.uiCamera?.ignore(image);objects.push({p,image});
 }
 const light=objects.find(o=>o.p.role==='floor-light');
 const update=()=>{
  if(destroyed)return;const inputNow=worldNow(s);
  if(frozen(s)){lastWorldNow=inputNow;return;}
  const dt=inputNow-lastWorldNow;lastWorldNow=inputNow;if(dt<=0)return;
  const lift=s.facilities?.lifts?.find(l=>l.id==='east');
  arrival=!!(lift&&!lift.moving&&Math.abs(lift.y-EAST_GROUND_MATERIAL_SPEC.groundY)<=1);
  doorAlpha=arrival&&Number.isFinite(lift.door)?clamp(lift.door):0;
  light.image.setAlpha(.7*doorAlpha);updates++;
 };
 const runtime={snapshot(){return {
  stage:'G-seam-sample',region:'east',slice:'G-only',clock:'world',destroyed,worldNow:lastWorldNow,
  clockSource:Number.isFinite(s.clocks?.worldNow)?'clocks.worldNow':'encounter.clock',frozen:!!frozen(s),updates,
  collision:false,geometryChanged:false,sharedLiftChanged:false,underEastChanged:false,
  mainWall:[...EAST_GROUND_MATERIAL_SPEC.mainWall],shaft:[...EAST_GROUND_MATERIAL_SPEC.shaft],exterior:[...EAST_GROUND_MATERIAL_SPEC.exterior],
  columns:plan.mainWallTileColumns,wallFragments:plan.mainWallFragments,portalPreservedByNativeCrop:plan.masks,
  exposureCopies:plan.exposureCopies,mainWallExposure:{...plan.mainWallExposure},
  light:{actualGArrival:arrival,doorFraction:doorAlpha,alpha:light.image.alpha,liftId:'east',floorY:6272,
   currentLift:(()=>{const l=s.facilities?.lifts?.find(l=>l.id==='east');return l?{y:l.y,moving:!!l.moving,phase:l.phase??null,door:l.door}:null;})()},
  sprites:objects.map(({p,image})=>({role:p.role,assetId:p.assetId,key:p.key,sourceFile:p.file,
   active:!!image.active,x:image.x,y:image.y,scaleX:image.scaleX,scaleY:image.scaleY,depth:image.depth,
   alpha:image.alpha,blendMode:image.blendMode,configuredBlendMode:p.blendMode??'NORMAL',exposureOf:p.exposureOf?{...p.exposureOf}:null,sourceCrop:{...p.sourceCrop},visibleRect:{...p.visibleRect},nativeSize:{...p.nativeSize},
   hasPhysicsBody:!!image.body,collision:!!image.body,region:image.active?image.getData('region'):null})),
  objectCount:objects.length,listenerCount:destroyed?0:s.events.listeners('postupdate').filter(f=>f===update).length,
  textureKeys:EAST_GROUND_MATERIAL_ASSETS.map(a=>a.key),
 };},destroy(){
  if(destroyed)return;destroyed=true;s.events.off('postupdate',update);s.events.off('shutdown',shutdown);
  for(const {image} of objects)image.destroy();
  for(const a of EAST_GROUND_MATERIAL_ASSETS)if(s.textures.exists(a.key))s.textures.remove(a.key);
  if(art.eastGroundMaterial===runtime)art.eastGroundMaterial=null;
 }};
 const shutdown=()=>runtime.destroy();s.events.on('postupdate',update);s.events.once('shutdown',shutdown);art.eastGroundMaterial=runtime;
 return runtime;
}


// Right tower shares the accepted lift kit. This delivery is a greybox assembly;
// dedicated tower, antenna and moving-platform assets come after review.
// The G-floor seam alone reuses the approved B2 wall and lift surround kit.
export default {
 id:'east',parts:{...WALL_PARTS,...RAMP_PARTS},
 initialize(art,s,data){
  const tower=data.eastTowerGreybox;if(!tower)return;
  initializeEastGroundMaterial(art,s,data);
  // Chunk textures begin at world y=0. The antenna extends above the map edge,
  // so only its negative-y portion is also drawn by native scene rectangles.
  // The same data stays in art for region thumbnails and other static captures.
  const above=[];
  for(const o of tower.decorations)if(o.y<0){
   const height=Math.min(o.h,-o.y);if(height<=0)continue;
   const image=s.add.rectangle(o.x,o.y,o.w,height,Number.parseInt(o.fill.slice(1),16))
    .setOrigin(0).setDepth(-76).setName(o.name).setData('region','east')
    .setData('eastTowerGreybox',true);
   above.push(image);s.uiCamera?.ignore(image);
  }
  s.events.once('shutdown',()=>{for(const image of above)image.destroy();});
 },
 assets:[SHARED_ASSETS.lift,SHARED_ASSETS.elevator,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,EAST_GROUND_MATERIAL_LOAD],
};
