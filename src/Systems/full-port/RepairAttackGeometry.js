/** Actual Boss attack footprints shared by construction and impact-driven devices. */
export function notifyBossAttack(scene,payload){
 scene?.repairSquad?.bossHit?.(payload);
 scene?.westValves?.bossHit?.(payload);
}

/** Exact convex sweep of an axis-aligned attack box; never modifies collision. */
export function repairBoxSweep([x,y,w,h],dx,dy){
 if(!dx||!dy)return {type:'rect',rect:[x+Math.min(0,dx),y+Math.min(0,dy),w+Math.abs(dx),h+Math.abs(dy)]};
 const points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x+dx,y+dy],[x+w+dx,y+dy],[x+w+dx,y+h+dy],[x+dx,y+h+dy]].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const chain=list=>{const out=[];for(const p of list){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out.slice(0,-1);};
 return {type:'polygon',points:[...chain(points),...chain([...points].reverse())]};
}
