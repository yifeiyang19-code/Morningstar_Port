// TEMPORARY, 2026-10-03 user-authorized old eight bridge roots; not approved new scope.
// map-bridge replaces this module with `export default [{id,rect,order,seconds,native}]`.
import {REPAIR_TUNING} from '../FullPortRepairSquad.js';
export const temporary=true;
export default function bridgeRepairSegments(data){
 return data.platforms.filter(r=>r.breakable&&!r.fractureRoot).map((r,order)=>
  ({id:r.id,rect:[r.x,r.y-REPAIR_TUNING.worksiteHeight,r.w,r.h+REPAIR_TUNING.worksiteHeight],order,seconds:REPAIR_TUNING.bridgeMs/1000,native:false}));
}
