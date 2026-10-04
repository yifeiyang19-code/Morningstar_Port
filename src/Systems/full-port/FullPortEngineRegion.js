import {CABIN,bodyInCabin} from './FullPortLayout.js';

const validRect=r=>r&&[r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.w>0&&r.h>0;
/** Consume map-owned data; never move a room, solid, button or shared boundary. */
export function engineHeatGeometry(layout){
 const spec=layout?.ship?.dockGreybox,formal=spec?.version===3&&validRect(spec.room);
 const room=formal?spec.room:null;
 const polygon=room?[[room.x,room.y],[room.x+room.w,room.y],[room.x+room.w,room.y+room.h],[room.x,room.y+room.h]]:CABIN.map(p=>[...p]);
 const machine=layout?.solids?.find(row=>row.name==='Engine housing upper');
 const bounds=room?{x:room.x,y:room.y,w:room.w,h:room.h}:{x:13430,y:5390,w:7300,h:1080};
 return {formal,polygon,bounds,machine:validRect(machine)?{x:machine.x,y:machine.y,w:machine.w,h:machine.h}:null};
}
export function bodyInEngineRegion(body,geometry){
 if(!body||body.enable===false||![body.x,body.y,body.width,body.height].every(Number.isFinite)||body.width<=0||body.height<=0)return false;
 if(!geometry?.formal)return bodyInCabin(body);
 const r=geometry.bounds,w=Math.max(0,Math.min(body.x+body.width,r.x+r.w)-Math.max(body.x,r.x)),h=Math.max(0,Math.min(body.y+body.height,r.y+r.h)-Math.max(body.y,r.y));
 return w*h>.5; // Same positive-area threshold as the existing polygon clip.
}
