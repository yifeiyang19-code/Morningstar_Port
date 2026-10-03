// Split only live breakable bridge decks. Physics, navigation and both art
// layers use the same surviving intervals; no cumulative destruction limit.
export function bridgeTarget(scene,x,feet){
 const a=scene.arena;
 const r=a.data.platforms.filter(r=>r.breakable&&a.bindings.get(r.id)?.body?.enable!==false&&a.bindings.has(r.id)&&x>=r.x&&x<r.x+r.w&&r.y>=feet-8&&r.y<=feet+180).sort((a,b)=>a.y-b.y)[0];
 return r?{rect:[r.x,r.y,r.w,r.h],rootId:r.fractureRoot??r.id,row:r}:null;
}
export function cutBridge(scene,target,left,right){
 if(!target||!Number.isFinite(left)||!Number.isFinite(right)||right<=left)return 0;
 const a=scene.arena;let removed=0;
 for(const r of [...a.data.platforms]){
  if(!r.breakable||(r.fractureRoot??r.id)!==target.rootId||!a.bindings.has(r.id))continue;
  const lo=Math.max(r.x,left),hi=Math.min(r.x+r.w,right);if(hi<=lo)continue;
  scene.bridgeRepair?.recordCut(target.rootId);
  const deck=a.data.art.find(o=>o.id===r.id);
  const truss=a.data.art.find(o=>o.kind==='trussRun'&&o.x===r.x&&o.y===r.y+86);
  const row=a.rectBindings?.get(r.id)??a.platformRects.find(v=>v[0]===r.x&&v[1]===r.y&&v[2]===r.w&&v[3]===r.h);
  a.open(r);
  // Also supports the baseline Arena.open, which removed only solid rows.
  a.platformRects=a.platformRects.filter(v=>v!==row);
  a.data.art=a.data.art.filter(o=>o!==truss);
  a.data.platforms=a.data.platforms.filter(o=>o!==r);removed+=hi-lo;
  for(const [x,end] of [[r.x,lo],[hi,r.x+r.w]]){
   if(end-x<.001)continue;
   a.fractureSerial=(a.fractureSerial||0)+1;
   const id=`fracture-deck-${a.fractureSerial}`,part={...r,id,x,w:end-x,fractureRoot:target.rootId};
   a.data.platforms.push(part);
   const rect=[x,part.y,part.w,part.h];a.platformRects.push(rect);a.rectBindings?.set(id,rect);
   a.bindings.set(id,a.createStaticRect(part.name,x,part.y,part.w,part.h,scene.platformBodies,{kind:'platform',oneWay:true}));
   if(deck)a.data.art.push({...deck,id,x,w:part.w});
   if(truss)a.data.art.push({...truss,id:`${id}-truss`,x,w:part.w});
  }
 }
 if(removed){a.sync();scene.art?.invalidate();
  scene.terrainRevision=(scene.terrainRevision||0)+1;
  scene.events?.emit?.('terrain-changed',{source:'core',worldMs:scene.encounter?.clock??0,version:scene.terrainRevision,region:'bridge',reason:'cut',rootId:target.rootId,bounds:[left,target.rect[1],right-left,target.rect[3]+300]});
 }
 return removed;
}
