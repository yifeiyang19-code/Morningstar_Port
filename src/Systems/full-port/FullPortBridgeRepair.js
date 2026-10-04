import * as bridgeRepairList from './regions/bridge.repair.js';
import {refreshRepairTerrain} from './FullPortRepairTerrain.js';
import {REPAIR_TUNING} from './FullPortRepairSquad.js';

const EPS=.001;
export function missingBridgeIntervals(start,end,rows){
 const spans=rows.map(r=>[Math.max(start,r.x),Math.min(end,r.x+r.w)]).filter(([a,b])=>b-a>EPS).sort((a,b)=>a[0]-b[0]);
 const missing=[];let x=start;
 for(const [lo,hi] of spans){if(lo>x+EPS)missing.push([x,lo]);x=Math.max(x,hi);}
 if(x<end-EPS)missing.push([x,end]);return missing;
}
export default class FullPortBridgeRepair {
 constructor(scene){
  this.s=scene;this.roots=new Map();this.cutRoots=new Set();this.cycles=new Map();
  const d=scene.arena.data;
  // Capture only real, map-owned bridge geometry before any Boss cuts occur.
  for(const r of d.platforms.filter(r=>r.breakable)){
   this.roots.set(r.fractureRoot??r.id,{row:{...r},deck:{...d.art.find(o=>o.id===r.id)},
    truss:d.art.find(o=>o.kind==='trussRun'&&o.x===r.x&&o.y===r.y+86)?{...d.art.find(o=>o.kind==='trussRun'&&o.x===r.x&&o.y===r.y+86)}:null});
  }
  this.segments=typeof bridgeRepairList.default==='function'?bridgeRepairList.default(d):bridgeRepairList.default;
  this.provider={jobs:()=>this.jobs(),apply:job=>this.restore(job),occupied:job=>this.occupied(job)};
  scene.repairSquad.registerProvider('bridge',this.provider);
 }
 recordCut(rootId){this.cutRoots.add(rootId);}
 live(rootId){const a=this.s.arena;return a.data.platforms.filter(r=>r.breakable&&(r.fractureRoot??r.id)===rootId&&a.bindings.has(r.id)&&a.bindings.get(r.id)?.body?.enable!==false);}
 segment(id){return (this.segments||[]).find(s=>s.id===id&&s.native===false&&Array.isArray(s.rect)&&s.rect.length===4&&s.rect.every(Number.isFinite)&&s.rect[2]>0&&s.rect[3]>0);}
 gaps(segment){
  const [x,y,w,h]=segment.rect,gaps=[];
  for(const [rootId,original] of this.roots){
   const r=original.row;
   if(!this.cutRoots.has(rootId)||r.y<y-EPS||r.y+r.h>y+h+EPS||x>=r.x+r.w||x+w<=r.x)continue;
   for(const [left,right] of missingBridgeIntervals(Math.max(x,r.x),Math.min(x+w,r.x+r.w),this.live(rootId)))gaps.push({rootId,left,right});
  }
  return gaps.sort((a,b)=>a.left-b.left||a.right-b.right);
 }
 jobs(){
  const jobs=[];
  for(const segment of this.segments||[]){
   if(!this.segment(segment.id))continue;
   const gaps=this.gaps(segment);if(!gaps.length)continue;
   const cycleKey=String(segment.id),left=Math.min(...gaps.map(g=>g.left)),right=Math.max(...gaps.map(g=>g.right));
   // A map-authored segment is one job, even across root seams or separate cuts.
   // Worksite footprints are distinct from the original collision to restore.
   const polygons=gaps.map(g=>{const r=this.roots.get(g.rootId).row,y=r.y-REPAIR_TUNING.worksiteHeight,bottom=r.y+r.h;return [[g.left,y],[g.right,y],[g.right,bottom],[g.left,bottom]];});
   const top=Math.min(...polygons.flat().map(p=>p[1])),bottom=Math.max(...polygons.flat().map(p=>p[1]));
   jobs.push({id:`${cycleKey}:${this.cycles.get(cycleKey)||0}`,segmentId:segment.id,cycleKey,region:'bridge',rootId:gaps[0].rootId,left,right,gaps,polygons,
    bounds:[left,top,right-left,bottom-top],durationMs:Number.isFinite(segment.seconds)&&segment.seconds>0?segment.seconds*1000:REPAIR_TUNING.bridgeMs,
    order:segment.order,necessary:true,destroyed:true,nativeGap:false,temporary:!!bridgeRepairList.temporary});
  }
  return jobs;
 }
 occupied(job){
  const segment=this.segment(job.segmentId);if(!segment)return true;
  return this.gaps(segment).some(g=>{const r=this.roots.get(g.rootId).row;
   return [this.s.player,this.s.boss].some(o=>{const b=o?.body;return o?.active&&b?.enable!==false&&b&&b.right>g.left&&b.left<g.right&&b.bottom>r.y+EPS&&b.top<r.y+r.h-EPS;});});
 }
 restore(job){
  const segment=this.segment(job.segmentId),cycleKey=String(job.segmentId);
  if(!segment||job.nativeGap||job.cycleKey!==cycleKey||job.id!==`${cycleKey}:${this.cycles.get(cycleKey)||0}`)return false;
  const a=this.s.arena,gaps=this.gaps(segment);if(!gaps.length)return false;
  const left=Math.min(...gaps.map(g=>g.left)),right=Math.max(...gaps.map(g=>g.right));
  let top=Infinity,bottom=-Infinity;
  for(const {rootId,left:x,right:end} of gaps){
   const original=this.roots.get(rootId),r=original.row;top=Math.min(top,r.y);bottom=Math.max(bottom,r.y+r.h);
   a.fractureSerial=(a.fractureSerial||0)+1;
   const id=`fracture-deck-${a.fractureSerial}`,part={...r,id,x,w:end-x,fractureRoot:rootId};
   a.data.platforms.push(part);const rect=[x,part.y,part.w,part.h];a.platformRects.push(rect);a.rectBindings?.set(id,rect);
   a.bindings.set(id,a.createStaticRect(part.name,x,part.y,part.w,part.h,this.s.platformBodies,{kind:'platform',oneWay:true}));
   if(original.deck?.id!==undefined)a.data.art.push({...original.deck,id,x,w:part.w});
   if(original.truss)a.data.art.push({...original.truss,id:`${id}-truss`,x,w:part.w});
  }
  a.sync();
  this.cycles.set(cycleKey,(this.cycles.get(cycleKey)||0)+1);
  this.s.art?.bridgeCargo?.restored?.();
  if(this.s.art?.chunks){const dirt={x:left,y:top,w:right-left,h:bottom-top+300};refreshRepairTerrain(this.s,this.s.art,{id:job.id,initial:dirt,repaired:dirt},{kind:'deck',...dirt},{layers:['back','front']});}
  else this.s.art?.invalidate?.();
  return true;
 }
}
