// Core-only compatibility for the explicitly authorized old 26-target fixture.
// The official four-field list is data-only and must not import core runtime.
import {REPAIR_TUNING} from '../FullPortRepairSquad.js';

export function temporaryDockRepairSegments(data){
 return [...(data.ship?.dockGreybox?.repair?.targets||[])].sort((a,b)=>a.phase===b.phase?0:a.phase==='A'?-1:1).map((t,order)=>{
  const a=t.initial,b=t.repaired;
  const x=t.kind==='platform'?Math.min(a.x,b.x):Math.min(a.x1,a.x2,b.x1,b.x2);
  const y=t.kind==='platform'?Math.min(a.y,b.y):Math.min(a.y1,a.y2,b.y1,b.y2);
  const right=t.kind==='platform'?Math.max(a.x+a.w,b.x+b.w):Math.max(a.x1,a.x2,b.x1,b.x2);
  const bottom=t.kind==='platform'?Math.max(a.y+a.h,b.y+b.h):Math.max(a.y1,a.y2,b.y1,b.y2)+40;
  return {id:t.id,rect:[x,y-REPAIR_TUNING.worksiteHeight,right-x,bottom-y+REPAIR_TUNING.worksiteHeight],order,seconds:REPAIR_TUNING.dockMs/1000,native:false};
 });
}

export function resolveDockRepairList(data){
 const spec=data.ship?.dockGreybox;
 const formal=Array.isArray(spec?.repairSegments);
 const temporary=!formal&&Array.isArray(spec?.repair?.targets)&&spec.repair.targets.length>0;
 // Use the region's explicit source; never apply the new list to old geometry.
 const source=formal?spec.repairSegments:temporary?temporaryDockRepairSegments(data):[];
 const entries=source.filter(r=>r&&(r.native===undefined||r.native===false)&&
  (typeof r.id==='string'||typeof r.id==='number')&&String(r.id).length>0&&
  Array.isArray(r.rect)&&r.rect.length===4&&r.rect.every(Number.isFinite)&&r.rect[2]>0&&r.rect[3]>0)
  .map(r=>({...r,rect:[...r.rect]})).sort((a,b)=>(a.order||0)-(b.order||0));
 return {entries,temporary};
}
