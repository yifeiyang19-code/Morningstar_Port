// Conservative empty-space flow. The same returned cells must be used for
// visible steam and damage; there is no separate through-wall damage volume.
export const STEAM_FLOW_TUNING=Object.freeze({cell:24,range:696,spread:240,maxCells:1000});
const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const finitePositive=(n,fallback)=>Number.isFinite(n)&&n>0?n:fallback;

/** Rectangles accept arena [x,y,w,h] rows or {x,y,w,h} objects.
 * origin is the nozzle mouth: flow starts immediately on its facing side.
 * distance is orthogonal path length, not distance through the obstacle.
 * Sub-cell gaps are deliberately refused; a corner contact cannot leak.
 */
export function buildSteamFlow(rects,origin,tuning={}){
 if(!Number.isFinite(origin?.x)||!Number.isFinite(origin?.y)||![1,-1].includes(origin.direction))return [];
 const t={...STEAM_FLOW_TUNING,...tuning},range=finitePositive(t.range,696),spread=Number.isFinite(t.spread)&&t.spread>=0?t.spread:240;
 const maxCells=Math.max(1,Math.min(1000,Math.floor(finitePositive(t.maxCells,1000))));
 let cell=finitePositive(t.cell,24),cols,halfRows;
 // Caller tuning cannot accidentally produce an unbounded flood fill.
 do{cols=Math.max(1,Math.floor(range/cell));halfRows=Math.floor(spread/cell);if(cols*(2*halfRows+1)<=maxCells)break;cell=Math.ceil(cell*1.1);}while(true);
 if(cell>range)return [];
 const rows=2*halfRows+1,total=cols*rows,dir=origin.direction;
 const domain={x:dir===1?origin.x:origin.x-cols*cell,y:origin.y-halfRows*cell-cell/2,w:cols*cell,h:rows*cell};
 const obstacles=(rects||[]).map(r=>Array.isArray(r)?{x:r[0],y:r[1],w:r[2],h:r[3]}:r)
  .filter(r=>r&&[r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.w>0&&r.h>0&&overlaps(domain,r));
 const cells=Array.from({length:total},(_,index)=>{const col=Math.floor(index/rows),row=index%rows-halfRows;
  return {x:origin.x+(dir===1?col*cell:-(col+1)*cell),y:origin.y+row*cell-cell/2,w:cell,h:cell,key:`${col}:${row}`,col,row};});
 const blocked=cells.map(c=>obstacles.some(r=>overlaps(c,r))),seen=new Uint8Array(total),source=halfRows;
 if(blocked[source])return [];
 const queue=[source],result=[],distances=new Float64Array(total),parents=new Int32Array(total).fill(-1),resultMain=new Uint8Array(total);
 distances[source]=cell/2;seen[source]=1;
 for(let head=0;head<queue.length;head++){
  const index=queue[head],c=cells[index],distance=distances[index],parent=parents[index],main=c.row===0&&(parent<0||resultMain[parent]===1);
  resultMain[index]=main?1:0;
  result.push({x:c.x,y:c.y,w:cell,h:cell,distance,main,leak:!main,key:c.key,parentKey:parent<0?null:cells[parent].key});
  // Forward first makes the straight jet deterministic; sideways/backwards
  // propagation is possible only along an actual connected empty passage.
  for(const [dc,dr] of [[1,0],[0,-1],[0,1],[-1,0]]){
   const col=c.col+dc,row=c.row+dr;if(col<0||col>=cols||Math.abs(row)>halfRows)continue;
   const next=col*rows+row+halfRows,nextDistance=distance+cell;
   if(seen[next]||blocked[next]||nextDistance>range)continue;
   seen[next]=1;parents[next]=index;distances[next]=nextDistance;queue.push(next);
  }
 }
 return result;
}
