import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

const PIXEL_SCALE=25/12;
const PACKAGE_PATH='assets/images/regions/underEast/monitor-wall';
const MANIFEST_KEY='underEast-monitor-wall-manifest';
const textureKey=id=>'underEast-monitor-wall:'+id;
const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
const randomBetween=(min,max)=>min+Math.random()*(max-min);
const worldNow=s=>Number.isFinite(s.clocks?.worldNow)?s.clocks.worldNow:
 Number.isFinite(s.encounter?.clock)?s.encounter.clock:0;
const frozen=s=>!s.ready||s.exporting||s.overviewOpen||s.clocks?.worldPaused||
 s.time?.paused||s.anims?.paused||s.physics?.world?.isPaused||s.sys?.isPaused?.();

function validateManifest(m){
 if(m?.schemaVersion!==1||m.scale?.numerator!==25||m.scale?.denominator!==12)
  throw new Error('UnderEast monitor-wall requires schema 1 and native 25/12 scale.');
 const assets=new Map();
 for(const a of m.assets||[]){
  if(!a.id||assets.has(a.id)||!['image','spritesheet'].includes(a.type)||
   typeof a.file!=='string'||!a.file||a.file.includes('\\')||a.file.includes(':')||
   a.file.split('/').some(p=>!p||p==='.'||p==='..'))throw new Error('Invalid UnderEast monitor-wall asset.');
  if(a.type==='spritesheet'&&(!Number.isInteger(a.frameWidth)||a.frameWidth<1||
   !Number.isInteger(a.frameHeight)||a.frameHeight<1))throw new Error('Invalid UnderEast monitor-wall frame size.');
  assets.set(a.id,a);
 }
 const requireAsset=id=>{if(!assets.has(id))throw new Error('Missing UnderEast monitor-wall asset '+id);};
 for(const item of [...(m.static||[]),...(m.feeds||[]),...(m.ambientLights||[]),...(m.landingIndicators||[])]){
  requireAsset(item.assetId);
  if(!Number.isFinite(item.x)||!Number.isFinite(item.y))throw new Error('Invalid UnderEast monitor-wall position.');
 }
 for(const feed of m.feeds||[]){
  if(!['working','snow'].includes(feed.type))throw new Error('Invalid UnderEast monitor-wall feed type.');
  for(const id of [feed.normalAssetId,feed.scanAssetId,feed.lightAssetId])if(id)requireAsset(id);
 }
 for(const item of m.landingIndicators||[]){
  requireAsset(item.offAssetId);
  if(!item.liftId||!Number.isFinite(item.floorY))throw new Error('Invalid UnderEast landing indicator.');
 }
 for(const item of m.ambientLights||[])if(item.role==='lift-floor'&&(!item.liftId||!Number.isFinite(item.floorY)))
  throw new Error('Invalid UnderEast lift floor light.');
 if(m.sparks){
  requireAsset(m.sparks.flashAssetId);requireAsset(m.sparks.particleAssetId);
  if(m.sparks.glowAssetId)requireAsset(m.sparks.glowAssetId);
  if(!Array.isArray(m.sparks.flashDurationsMs)||!m.sparks.flashDurationsMs.length||
   m.sparks.flashDurationsMs.some(ms=>!Number.isFinite(ms)||ms<=0))throw new Error('Invalid UnderEast spark durations.');
  if(!Array.isArray(m.sparks.intervalMs)||m.sparks.intervalMs.length!==2||
   m.sparks.intervalMs.some(ms=>!Number.isFinite(ms)||ms<=0)||m.sparks.intervalMs[1]<m.sparks.intervalMs[0])
   throw new Error('Invalid UnderEast spark interval.');
 }
 return m;
}

function preloadMonitorWall(s){
 const enqueue=raw=>{
  const m=validateManifest(raw);
  for(const a of m.assets){
   const key=textureKey(a.id);if(s.textures.exists(key))continue;
   if(a.type==='spritesheet')s.load.spritesheet(key,PACKAGE_PATH+'/'+a.file,{frameWidth:a.frameWidth,frameHeight:a.frameHeight});
   else s.load.image(key,PACKAGE_PATH+'/'+a.file);
  }
 };
 if(s.cache.json.exists(MANIFEST_KEY))enqueue(s.cache.json.get(MANIFEST_KEY));
 else{
  s.load.once('filecomplete-json-'+MANIFEST_KEY,(_key,_type,data)=>enqueue(data));
  s.load.json(MANIFEST_KEY,PACKAGE_PATH+'/manifest.json');
 }
}

// All motion is sampled after the scene has advanced its world clock. No Phaser
// timers, tweens or autonomous Sprite animations can run during M or capture.
function makeMonitorWall(art,s,room,manifest){
 const m=validateManifest(manifest),assets=new Map(m.assets.map(a=>[a.id,a]));
 const objects=new Set(),statics=[],feeds=[],lights=[],landingIndicators=[],sources=[],particles=[];
 let destroyed=false,now=worldNow(s),lastWorldNow=now,time=0;
 const startWorldNow=now,interval=m.sparks?.intervalMs||[4000,15000];
 const liftAtLanding=item=>{
  const lift=s.facilities?.lifts?.find(l=>l.id===item.liftId);
  return lift&&!lift.moving&&Math.abs(lift.y-item.floorY)<=1?lift:null;
 };
 const frameNames=id=>{
  const a=assets.get(id),texture=s.textures.get(textureKey(id));
  return a.type==='spritesheet'?texture.getFrameNames().filter(name=>name!=='__BASE'):['__BASE'];
 };
 const frames=new Map(m.assets.map(a=>[a.id,frameNames(a.id)]));
 const makeSprite=(id,x,y,depth,center=false)=>{
  const key=textureKey(id),a=assets.get(id);
  if(!a||!s.textures.exists(key))throw new Error('UnderEast monitor-wall texture not loaded: '+id);
  const image=s.add.sprite(x,y,key,frames.get(id)[0]).setOrigin(center ? .5 : 0)
   .setScale(PIXEL_SCALE).setDepth(depth).setName('underEast-monitor-wall:'+id).setData('region','underEast');
  if(a.pivot){const f=image.frame;image.setOrigin(a.pivot.x/f.realWidth,a.pivot.y/f.realHeight);}
  s.uiCamera?.ignore(image);objects.add(image);return image;
 };
 const sample=(image,id,index=0)=>{
  const names=frames.get(id),name=names[((Math.floor(index)%names.length)+names.length)%names.length];
  if(image.texture.key!==textureKey(id))image.setTexture(textureKey(id),name);
  else if(image.frame.name!==name)image.setFrame(name);
  return name;
 };
 for(const item of m.static||[]){
  const image=makeSprite(item.assetId,item.x,item.y,item.depth??-75);
  if(Number.isFinite(item.alpha))image.setAlpha(clamp(item.alpha));
  statics.push({item,image});
 }
 const makeLight=(item,role)=>{
  const image=makeSprite(item.assetId,item.x,item.y,item.depth??-65);
  const light={item,image,role,baseAlpha:clamp(item.alpha??1)};lights.push(light);return light;
 };
 (m.feeds||[]).forEach((item,i)=>{
  const image=makeSprite(item.assetId,item.x,item.y,item.depth??-69);
  const feed={item,image,index:i,phase:i*317+randomBetween(0,211),period:Math.max(1,item.frameMs??90),
   mode:item.type,frame:frames.get(item.assetId)[0],nextRestoreAt:randomBetween(7000,17000),restoreUntil:-1,
   scanPeriod:5200+i*431,scan:null,light:null};
  if(item.scanAssetId){
   const scan=makeSprite(item.scanAssetId,item.x,item.y,item.scanDepth??-68);
   const height=image.frame.realHeight*PIXEL_SCALE,stripHeight=scan.frame.realHeight*PIXEL_SCALE;
   let range=item.scanRangeWorld;
   if(Array.isArray(range))range=[range[0],range[1]];
   else range=[0,Number.isFinite(range)?range:Math.max(0,height-stripHeight)];
   feed.scan={image:scan,range};
  }
  if(item.lightAssetId)feed.light=makeLight({assetId:item.lightAssetId,x:item.lightX??item.x,
   y:item.lightY??item.y,depth:item.lightDepth??-65,alpha:item.lightAlpha??1},item.type==='snow'?'snow':'cyan');
  feeds.push(feed);
 });
 for(const item of m.ambientLights||[])makeLight(item,item.role||'ambient');
 for(const item of m.landingIndicators||[]){
  const image=makeSprite(item.offAssetId,item.x,item.y,item.depth??25);
  landingIndicators.push({item,image,arrived:false,mode:'off',frame:frames.get(item.offAssetId)[0]});
 }
 const sparkConfig=m.sparks;
 if(sparkConfig){
  for(const source of sparkConfig.sources||room.screens.cutCableEnds||[]){
   const flash=makeSprite(sparkConfig.flashAssetId,source.x,source.y,-55,true).setVisible(false);
   const glow=sparkConfig.glowAssetId?makeSprite(sparkConfig.glowAssetId,source.x,source.y,-56,true).setVisible(false):null;
   sources.push({id:source.id,x:source.x,y:source.y,flash,glow,nextAt:randomBetween(...interval),
    startedAt:-Infinity,phase:'idle',frame:null,bursts:0});
  }
 }
 const flashDuration=sparkConfig?.flashDurationsMs.reduce((sum,ms)=>sum+ms,0)||0;
 const removeParticle=particle=>{objects.delete(particle.image);particle.image.destroy();};
 const burst=source=>{
  source.startedAt=time;source.nextAt=time+randomBetween(...interval);source.phase='flash';source.bursts++;
  for(let i=0;i<4&&particles.length<24;i++){
   const image=makeSprite(sparkConfig.particleAssetId,source.x,source.y,-54,true);
   const radius=image.frame.realHeight*PIXEL_SCALE*.5;
   particles.push({sourceId:source.id,image,x:source.x,y:source.y,vx:randomBetween(-150,150),
    vy:randomBetween(-190,-70),bornAt:time,bounceCount:0,groundY:(sparkConfig.floorY??room.floor.y)-radius,
    maxAge:2800,frame:frames.get(sparkConfig.particleAssetId)[0]});
  }
 };
 const updateParticles=dt=>{
  for(let i=particles.length-1;i>=0;i--){
   const p=particles[i],age=time-p.bornAt;
   let remaining=dt/1000,dead=age>=p.maxAge;
   while(!dead&&remaining>0){
    const step=Math.min(remaining,.025);remaining-=step;
    p.x+=p.vx*step;p.y+=p.vy*step+.5*(sparkConfig.gravity??900)*step*step;p.vy+=(sparkConfig.gravity??900)*step;
    if(p.y>=p.groundY){
     p.y=p.groundY;
     if(p.bounceCount<(sparkConfig.bounce??1)){p.vy=-Math.abs(p.vy)*.22;p.vx*=.58;p.bounceCount++;}
     else dead=true;
    }
   }
   if(dead){removeParticle(p);particles.splice(i,1);continue;}
   p.frame=sample(p.image,sparkConfig.particleAssetId,Math.floor(age/70));
   p.image.setPosition(p.x,p.y).setAlpha(clamp((p.maxAge-age)/400));
  }
 };
 const drawSignals=()=>{
  for(const feed of feeds){
   const {item,image}=feed;
   if(item.type==='snow'&&item.normalAssetId&&time>=feed.nextRestoreAt){
    feed.restoreUntil=time+500;feed.nextRestoreAt=feed.restoreUntil+randomBetween(7000,17000);
   }
   feed.mode=item.type==='snow'&&time<feed.restoreUntil?'recovering':item.type;
   const id=feed.mode==='recovering'?item.normalAssetId:item.assetId;
   const tick=Math.floor((time+feed.phase)/feed.period),phase=(time+feed.phase)/1000;
   feed.frame=sample(image,id,feed.mode==='recovering'?0:tick);
   const alpha=feed.mode==='snow'?.66+.27*((Math.sin(tick*2.399+feed.index)+1)/2):.95+.035*Math.sin(phase*1.6);
   image.setAlpha(clamp(alpha));
   if(feed.scan){
    const [min,max]=feed.scan.range,cycle=((time+feed.phase)%feed.scanPeriod)/feed.scanPeriod;
    feed.scan.image.setPosition(item.x,item.y+min+(max-min)*cycle).setAlpha(.14+.05*Math.sin(phase)).setVisible(feed.mode!=='snow');
   }
   if(feed.light)feed.light.image.setAlpha(feed.light.baseAlpha*(feed.mode==='snow'?.22+.49*(alpha-.66)/.27:.94+.06*Math.sin(phase*.7)));
  }
  for(const light of lights.filter(light=>light.role==='central'||light.role==='ambient'))
   light.image.setAlpha(light.baseAlpha*(.96+.04*Math.sin(time/3700)));
  for(const light of lights.filter(light=>light.role==='lift-floor')){
   const lift=liftAtLanding(light.item);
   light.doorAlpha=lift&&Number.isFinite(lift.door)?clamp(lift.door):0;
   light.image.setAlpha(light.baseAlpha*light.doorAlpha);
  }
  landingIndicators.forEach((indicator,i)=>{
   indicator.arrived=!!liftAtLanding(indicator.item);
   indicator.mode=indicator.arrived?'lit':'off';
   indicator.frame=sample(indicator.image,indicator.arrived?indicator.item.assetId:indicator.item.offAssetId);
   indicator.image.setAlpha(indicator.arrived ? .96+.04*Math.sin(time/2300+i*.317) : 1);
  });
 };
 const drawFlashes=()=>{
  for(const source of sources){
   const age=time-source.startedAt;
   source.phase=age<flashDuration?'flash':particles.some(p=>p.sourceId===source.id)?'falling':'idle';
   if(source.phase!=='flash'){source.flash.setVisible(false);source.glow?.setVisible(false).setAlpha(0);source.frame=null;continue;}
   source.glow?.setVisible(true).setAlpha(clamp(sparkConfig.glowAlpha??.6)*Math.pow(clamp(1-age/flashDuration),1.5));
   let remaining=age,index=0;
   while(index<sparkConfig.flashDurationsMs.length-1&&remaining>=sparkConfig.flashDurationsMs[index])
    remaining-=sparkConfig.flashDurationsMs[index++];
   source.frame=sample(source.flash,sparkConfig.flashAssetId,index);source.flash.setVisible(true).setAlpha(1);
  }
 };
 drawSignals();drawFlashes();
 const replacedIds=new Set([room.floor?.id,...(room.ceiling?.segments||[]).map(o=>o.id),
  ...(room.sideWalls||[]).map(o=>o.id),...art.d.art.filter(o=>o.region==='underEast'&&o.controlRoomBackdrop).map(o=>o.id)]);
 replacedIds.delete(undefined);
 const previousObject=art.object;
 function objectWithMonitorWall(c,o,view){
  // Exact outside-hull seal corners are greybox presentation only. The frozen
  // ship lower walls and keel already close their entire collision area.
  if(o.kind==='underEastSealCorner'&&o.region==='underEast'){
   if(o.x>view.x+view.w||o.x+o.w<view.x||o.y>view.y+view.h||o.y+o.h<view.y)return;
   c.save();c.fillStyle=o.fill;c.beginPath();
   o.poly.forEach(([x,y],index)=>c[index?'lineTo':'moveTo'](x,y));
   c.closePath();c.fill();c.restore();return;
  }
  if(!this.overviewRendering&&replacedIds.has(o.id))return;
  return previousObject.call(this,c,o,view);
 }
 art.object=objectWithMonitorWall;
 const update=()=>{
  if(destroyed)return;
  const inputNow=worldNow(s);
  if(frozen(s)){lastWorldNow=inputNow;return;}
  const dt=Math.max(0,inputNow-lastWorldNow);lastWorldNow=inputNow;now=inputNow;
  if(!dt)return;time+=dt;
  // Integrate existing particles first; this frame's new burst is born at its
  // current world instant and must not inherit the preceding frame's delta.
  if(sparkConfig)updateParticles(dt);
  for(const source of sources)if(time>=source.nextAt)burst(source);
  drawSignals();drawFlashes();
 };
 const wall={panels:room.screens.panels,mainScreen:room.screens.mainScreen,damage:false,
  snapshot(){return {
   greybox:false,animated:true,clock:'world',collision:false,damage:false,destroyed,
   worldNow:now,inputWorldNow:worldNow(s),startWorldNow,time,worldMs:time,
   clockSource:Number.isFinite(s.clocks?.worldNow)?'clocks.worldNow':'encounter.clock',frozen:!!frozen(s),
   panels:room.screens.panels.map(p=>({id:p.id,state:p.state,role:p.role||null,collision:p.collision})),
   mainScreen:room.screens.mainScreen,
   feeds:feeds.map(f=>({panelId:f.item.panelId,type:f.item.type,mode:f.mode,frame:f.frame,alpha:f.image.alpha,
    x:f.image.x,y:f.image.y,scanY:f.scan?.image.y??null,scanAlpha:f.scan?.image.alpha??null,
    nextRestoreAt:startWorldNow+f.nextRestoreAt,restoreUntil:startWorldNow+f.restoreUntil})),
   lights:lights.map(l=>({assetId:l.item.assetId,role:l.role,x:l.image.x,y:l.image.y,alpha:l.image.alpha,
    liftId:l.item.liftId??null,floorY:l.item.floorY??null,doorAlpha:l.doorAlpha??null})),
   landingIndicators:landingIndicators.map(i=>({assetId:i.item.assetId,offAssetId:i.item.offAssetId,
    liftId:i.item.liftId,floorY:i.item.floorY,x:i.image.x,y:i.image.y,
    arrived:i.arrived,mode:i.mode,textureKey:i.image.texture.key,frame:i.frame,alpha:i.image.alpha})),
   sparkSources:sources.map(p=>({id:p.id,x:p.x,y:p.y,nextAt:startWorldNow+p.nextAt,phase:p.phase,
    startedAt:Number.isFinite(p.startedAt)?startWorldNow+p.startedAt:null,frame:p.frame,
    alpha:p.flash.visible?p.flash.alpha:0,glowAlpha:p.glow?.visible?p.glow.alpha:0,bursts:p.bursts})),
   sparks:particles.map(p=>({sourceId:p.sourceId,x:p.x,y:p.y,vx:p.vx,vy:p.vy,
    bounceCount:p.bounceCount,age:time-p.bornAt,frame:p.frame,alpha:p.image.alpha})),
   objects:{static:statics.length,feeds:feeds.length,scans:feeds.filter(f=>f.scan).length,
    lights:lights.length,landingIndicators:landingIndicators.length,flashes:sources.length,sparkGlows:sources.filter(p=>p.glow).length,particles:particles.length,total:objects.size},
   listenerCount:destroyed?0:s.events.listeners('postupdate').filter(listener=>listener===update).length,
   textureKeys:m.assets.map(a=>textureKey(a.id)),replacedVisualIds:[...replacedIds],
  };},
  destroy(){
   if(destroyed)return;destroyed=true;s.events.off('postupdate',update);s.events.off('shutdown',shutdown);
   if(art.object===objectWithMonitorWall)art.object=previousObject;
   for(const image of objects)image.destroy();objects.clear();particles.length=0;
   for(const a of m.assets)if(s.textures.exists(textureKey(a.id)))s.textures.remove(textureKey(a.id));
   s.cache.json.remove(MANIFEST_KEY);
   if(art.underEastMonitoring===wall)art.underEastMonitoring=null;
   if(art.underEastComposition===wall)art.underEastComposition=null;
  },
 };
 const shutdown=()=>wall.destroy();
 s.events.on('postupdate',update);s.events.once('shutdown',shutdown);
 return wall;
}

export default {
 id:'underEast',parts:{...WALL_PARTS,...RAMP_PARTS,
 pressureTank:{atlas:'interior',rect:[1177,25,339,521]},
 fanHousing:{atlas:'fan',rect:[60,24,795,670],pivot:[363,337]},
 fanRotor:{atlas:'fan',rect:[939,91,537,530],pivot:[269,270]},
 fanGrille:{atlas:'fan',rect:[1557,74,562,561],pivot:[281,280]},
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {order:13,type:'image',key:'production-fan',url:'assets/images/rework/full-port/fan-parts-v1.png'},
  {order:18,load:preloadMonitorWall}],
 initialize(art,s,data){
  const room=data.underEastControlRoom,manifest=s.cache.json.get(MANIFEST_KEY);
  if(!room?.screens?.monitoringEquipment||!manifest)return;
  const wall=makeMonitorWall(art,s,room,manifest);
  art.underEastMonitoring=wall;art.underEastComposition=wall;
 },
};
