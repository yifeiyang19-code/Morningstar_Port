import {WORLD,REGIONS} from './FullPortLayout.js';
import {COMBAT_ZOOM} from '../CombatView.js';

export function fixedPortViews(width,height,zoom=COMBAT_ZOOM){
 return REGIONS.map(r=>({id:r.id,name:r.name,width,height,zoom,center:[r.entry[0],r.entry[1]-35],bounds:[r.entry[0]-width/zoom/2,r.entry[1]-35-height/zoom/2,width/zoom,height/zoom]}));
}
export function captureFacilityState(s){
 const f=s.facilities,clock=s.encounter.clock;
 return {gPower:{on:f.gDone,remaining:f.gRemaining},westValves:s.westValves?.snapshot(),
  turrets:f.turrets.map(t=>({id:t.id,powerRemaining:Math.max(0,(t.powerUntil-clock)/1000),owner:t.model.owner,nativePower:t.model.nativePower,state:t.model.state})),
  lifts:f.lifts.map(l=>({id:l.id,y:l.y,phase:l.phase,door:l.door})),
  crates:s.crateSprites.map(b=>({id:b.id,x:b.x,y:b.y,hp:b.hp})),
  cranes:f.cranes.map(c=>({id:c.id,phase:c.phase,progress:c.progress,x:c.x,y:c.y,motion:c.motion?.snapshot()})),
  shuttle:{active:f.shuttle.active,x:f.shuttle.x},
  disabledSurfaces:[...s.arena.bindings].filter(([,o])=>!o.body?.enable).map(([id])=>id),
  removedSurfaces:[...s.layout.solids,...s.layout.platforms].filter(r=>!r.requiresB&&!s.arena.bindings.has(r.id)).map(r=>r.id)};
}
function snapshot(s,w,h){
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('游戏截帧超时')),10000);
  s.game.renderer.snapshotArea(0,0,w,h,frame=>{clearTimeout(timeout);frame instanceof HTMLImageElement?resolve(frame):reject(new Error('截帧未返回图片'));},'image/png');
 });
}
async function downloadLink(s,group,blob,filename,label,metadata){
 const url=URL.createObjectURL(blob);s.captureURLs.push(url);
 const link=document.createElement('a');link.href=url;link.download=filename;link.textContent=label;
 link.dataset.captureFile=filename;link.style.cssText='display:block;color:#b9eee4;padding:4px 0';
 if(metadata)link.dataset.capture=JSON.stringify(metadata);
 group.append(link);
 // Download provenance lets local review tools save the original PNG bytes.
 link.dataset.localArtifact=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
}
// All views come from the live renderer, with one frozen scene state for the batch.
export default async function captureFullPort(s,options={}){
 if(s.exporting)return;
 const camera=s.cameras.main,canvas={width:s.game.canvas.width,height:s.game.canvas.height};
 const bounds=options.bounds||[0,0,WORLD.width,WORLD.height],zoom=options.zoom||.5;
 const views=options.fixedViews?fixedPortViews(camera.width,camera.height):[{id:'full',name:options.bounds?'样段':'完整地图',bounds,zoom,width:Math.round(bounds[2]*zoom),height:Math.round(bounds[3]*zoom),center:[bounds[0]+bounds[2]/2,bounds[1]+bounds[3]/2]}];
 const old={zoom:camera.zoom,scrollX:camera.scrollX,scrollY:camera.scrollY,ui:s.uiCamera.visible,overview:s.overview.visible,physics:s.physics.world.isPaused,clock:s.time.paused,anims:s.anims.paused};
 const reviewHidden=s.children.list.filter(o=>o.visible&&(o.type==='Text'||o===s.facilities?.progress||s.art.reviewGrey&&(o.texture?.key?.startsWith('port-part-')||o.texture?.key?.startsWith('lift-'))));reviewHidden.forEach(o=>o.setVisible(false));
 const runningTweens=s.tweens.getTweens().filter(t=>!t.paused);
 const frozenTime=s.time.now,facilities=captureFacilityState(s),records=[];
 const slot=options.fixedViews?'fixed':'full';s.panel.querySelector(`[data-capture-group="${slot}"]`)?.remove();
 s.captureURLsBySlot??={};for(const url of s.captureURLsBySlot[slot]||[])URL.revokeObjectURL(url);
 s.captureURLs=[];s.captureURLsBySlot[slot]=s.captureURLs;
 if(!s.captureCleanup){s.captureCleanup=true;s.events.once('shutdown',()=>{for(const urls of Object.values(s.captureURLsBySlot))for(const url of urls)URL.revokeObjectURL(url);});}
 const group=document.createElement('div');group.dataset.captureGroup=slot;s.panel.append(group);
 if(!s.panel.querySelector('[data-clear-captures]')){
  const clear=document.createElement('button');clear.dataset.clearCaptures='';clear.textContent='清除导出下载列表';
  clear.onclick=()=>{s.panel.querySelectorAll('[data-capture-group]').forEach(g=>g.remove());for(const urls of Object.values(s.captureURLsBySlot))for(const url of urls)URL.revokeObjectURL(url);s.captureURLsBySlot={};clear.remove();};
  s.panel.querySelector('[data-map]').after(clear);
 }
 const status=document.createElement('output');status.setAttribute('aria-label','实机导出状态');group.append(status);
 const buttons=[...s.panel.querySelectorAll('button')].map(b=>[b,b.disabled]);buttons.forEach(([b])=>b.disabled=true);
 s.exporting=true;s.art.invalidate();s.physics.world.pause();s.time.paused=true;runningTweens.forEach(t=>t.pause());s.anims.pauseAll();s.uiCamera.setVisible(false);s.overview.setVisible(false);camera.stopFollow();
 try{
  for(const view of views){
   const {width,height,zoom,bounds:[ox,oy,ww,wh]}=view,output=document.createElement('canvas');output.width=width;output.height=height;
   const context=output.getContext('2d');context.imageSmoothingEnabled=false;
   const tiles=[],tw=camera.width,th=camera.height,cols=Math.ceil(width/tw),rows=Math.ceil(height/th);camera.setZoom(zoom);
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const px=col*tw,py=row*th,w=Math.min(tw,width-px),h=Math.min(th,height-py);
    status.textContent=`正在截取 ${view.name}（${records.length+1}/${views.length}）· ${tiles.length+1}/${cols*rows}`;
    camera.centerOn(ox+(px+tw/2)/zoom,oy+(py+th/2)/zoom);camera.preRender();
    s.art.nextChunks=0;s.art.update(frozenTime);s.children.depthSort();s.routeCameras();
    await new Promise(resolve=>s.game.events.once('postrender',resolve));
    context.drawImage(await snapshot(s,w,h),px,py);tiles.push({pixel:[px,py,w,h],world:[ox+px/zoom,oy+py/zoom,w/zoom,h/zoom]});
   }
   const blob=await new Promise(resolve=>output.toBlob(resolve,'image/png'));if(!blob)throw new Error('PNG 编码失败');
   const filename=options.fixedViews?`MorningstarPort-${view.id}-${width}x${height}.png`:options.filename||`MorningstarPort-full-live-${width}x${height}.png`;
   const record={source:'Phaser renderer.snapshotArea',scene:s.scene.key,id:view.id,canvas,width,height,world:WORLD,bounds:[ox,oy,ww,wh],zoom,center:view.center,frozenTime,encounterTime:s.encounter.clock,facilities,tiles,uiHidden:true,physicsFrozen:true,animationsFrozen:true,generated:false,filename};
   records.push(record);await downloadLink(s,group,blob,filename,`下载 ${view.name}（${width} × ${height} PNG）`,record);
  }
  await downloadLink(s,group,new Blob([JSON.stringify(records,null,2)],{type:'application/json'}),`MorningstarPort-${slot}-capture.json`,'下载机位与设施状态记录');
  status.textContent=`实机导出完成：${records.length} 张，画布 ${canvas.width} × ${canvas.height}。`;
 }catch(error){status.textContent=`导出失败：${error.message}`;console.error('Full-port capture',error);}
 finally{
  s.exporting=false;s.art.invalidate();camera.setZoom(old.zoom).setScroll(old.scrollX,old.scrollY).startFollow(s.player.body.center,false,1,1);camera.preRender();
  s.uiCamera.setVisible(old.ui);s.overview.setVisible(old.overview);s.art.nextChunks=0;s.art.update(frozenTime);
  s.time.paused=old.clock;if(!old.physics)s.physics.world.resume();runningTweens.forEach(t=>t.resume());if(!old.anims)s.anims.resumeAll();reviewHidden.forEach(o=>o.setVisible(true));s.exporting=false;buttons.forEach(([b,disabled])=>b.disabled=disabled);
 }
}
