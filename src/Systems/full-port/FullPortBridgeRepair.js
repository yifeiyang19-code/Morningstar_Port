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
 jobs(){
  const jobs=[];
  for(const segment of this.segments||[]){
   if(segment.native!==false||!Array.isArray(segment.rect)||segment.rect.length!==4||segment.rect.some(n=>!Number.isFinite(n))||segment.rect[2]<=0||segment.rect[3]<=0)continue;
   const [x,y,w,h]=segment.rect;
   for(const [rootId,original] of this.roots){
    const r=original.row;if(!this.cutRoots.has(rootId)||r.y<y||r.y>y+h||x>=r.x+r.w||x+w<=r.x)continue;
    const start=Math.max(x,r.x),end=Math.min(x+w,r.x+r.w);
    const p=this.s.player?.body?.center??{x:0,y:0},cycleKey=`${segment.id}:${rootId}`;
    const active=this.s.repairSquad.current?.job;
    const continuing=g=>active?.cycleKey===cycleKey&&g[0]<=active.right+EPS&&g[1]>=active.left-EPS;
    const missing=missingBridgeIntervals(start,end,this.live(rootId)).sort((a,b)=>Number(continuing(b))-Number(continuing(a))||Math.max(a[0]-p.x,0,p.x-a[1])-Math.max(b[0]-p.x,0,p.x-b[1]));
    // A continuing cut does not change the identity or preempt an active bridge job.
    if(missing.length){const [left,right]=missing[0];
     jobs.push({id:`${cycleKey}:${this.cycles.get(cycleKey)||0}`,segmentId:segment.id,cycleKey,region:'bridge',rootId,left,right,
      bounds:[left,y,right-left,h],durationMs:Number.isFinite(segment.seconds)&&segment.seconds>0?segment.seconds*1000:REPAIR_TUNING.bridgeMs,
      order:segment.order,necessary:true,destroyed:true,nativeGap:false,temporary:!!bridgeRepairList.temporary});
    }
   }
  }
  return jobs;
 }
 occupied(job){
  const r=this.roots.get(job.rootId)?.row;if(!r)return true;
  return [this.s.player,this.s.boss].some(o=>{const b=o?.body;return o?.active&&b?.enable!==false&&b&&b.right>job.left&&b.left<job.right&&b.bottom>r.y+EPS&&b.top<r.y+r.h-EPS;});
 }
 restore(job){
  const original=this.roots.get(job.rootId);if(!original||!this.cutRoots.has(job.rootId)||job.nativeGap)return false;
  const a=this.s.arena,r=original.row,segment=(this.segments||[]).find(s=>s.id===job.segmentId&&s.native===false);
  if(!segment)return false;
  const allowedLeft=Math.max(r.x,segment.rect[0]),allowedRight=Math.min(r.x+r.w,segment.rect[0]+segment.rect[2]);
  const completeGap=missingBridgeIntervals(allowedLeft,allowedRight,this.live(job.rootId)).find(g=>g[0]<=job.right+EPS&&g[1]>=job.left-EPS);
  if(!completeGap)return false;
  const [left,right]=completeGap;
  if(!Number.isFinite(left)||!Number.isFinite(right)||right<=left)return false;
  const gaps=missingBridgeIntervals(left,right,this.live(job.rootId));if(!gaps.length)return false;
  for(const [x,end] of gaps){
   a.fractureSerial=(a.fractureSerial||0)+1;
   const id=`fracture-deck-${a.fractureSerial}`,part={...r,id,x,w:end-x,fractureRoot:job.rootId};
   a.data.platforms.push(part);const rect=[x,part.y,part.w,part.h];a.platformRects.push(rect);a.rectBindings?.set(id,rect);
   a.bindings.set(id,a.createStaticRect(part.name,x,part.y,part.w,part.h,this.s.platformBodies,{kind:'platform',oneWay:true}));
   if(original.deck?.id!==undefined)a.data.art.push({...original.deck,id,x,w:part.w});
   if(original.truss)a.data.art.push({...original.truss,id:`${id}-truss`,x,w:part.w});
  }
  a.sync();
  this.cycles.set(job.cycleKey,(this.cycles.get(job.cycleKey)||0)+1);
  this.s.art?.bridgeCargo?.restored?.();
  if(this.s.art?.chunks){const dirt={x:left,y:r.y,w:right-left,h:r.h+300};refreshRepairTerrain(this.s,this.s.art,{id:job.id,initial:dirt,repaired:dirt},{kind:'deck',...dirt},{layers:['back','front']});}
  else this.s.art?.invalidate?.();
  return true;
 }
}
