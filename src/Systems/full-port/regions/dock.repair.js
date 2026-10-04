// TEMPORARY, 2026-10-03 user-authorized compatibility list; not a new approved scope.
// map-dock replaces this module with `export default [{id,rect,order,seconds,native}]`.
import {REPAIR_TUNING} from '../FullPortRepairSquad.js';
export const temporary=true;
export default function dockRepairSegments(data){
 return [...(data.ship?.dockGreybox?.repair?.targets||[])].sort((a,b)=>a.phase===b.phase?0:a.phase==='A'?-1:1).map((t,order)=>{
  const a=t.initial,b=t.repaired;
  const x=t.kind==='platform'?Math.min(a.x,b.x):Math.min(a.x1,a.x2,b.x1,b.x2);
  const y=t.kind==='platform'?Math.min(a.y,b.y):Math.min(a.y1,a.y2,b.y1,b.y2);
  const right=t.kind==='platform'?Math.max(a.x+a.w,b.x+b.w):Math.max(a.x1,a.x2,b.x1,b.x2);
  const bottom=t.kind==='platform'?Math.max(a.y+a.h,b.y+b.h):Math.max(a.y1,a.y2,b.y1,b.y2)+40;
  // Crew works above the original structure; this does not change its collision.
  return {id:t.id,rect:[x,y-REPAIR_TUNING.worksiteHeight,right-x,bottom-y+REPAIR_TUNING.worksiteHeight],order,seconds:REPAIR_TUNING.dockMs/1000,native:false};
 });
}
