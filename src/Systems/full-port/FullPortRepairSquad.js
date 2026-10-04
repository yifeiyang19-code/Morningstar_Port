import {worldNow} from './FullPortTime.js';

export const REPAIR_TUNING=Object.freeze({dockMs:15000,bridgeMs:20000,worksiteHeight:120});
const EPS=1e-7;
const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
const polygon=p=>Array.isArray(p)&&p.length>=3&&p.every(point);
const rect=r=>Array.isArray(r)&&r.length>=4&&r.slice(0,4).every(Number.isFinite)&&r[2]>0&&r[3]>0;
const rectPoly=([x,y,w,h])=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const distanceSquared=(p,a,b)=>{
 const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
 const t=length?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length)):0;
 return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
};
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function segmentIntersects(a,b,c,d){
 const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
 if((x>EPS&&y<-EPS||x<-EPS&&y>EPS)&&(z>EPS&&w<-EPS||z<-EPS&&w>EPS))return true;
 return Math.abs(x)<=EPS&&distanceSquared(c,a,b)<=EPS**2||Math.abs(y)<=EPS&&distanceSquared(d,a,b)<=EPS**2||Math.abs(z)<=EPS&&distanceSquared(a,c,d)<=EPS**2||Math.abs(w)<=EPS&&distanceSquared(b,c,d)<=EPS**2;
}
function inside(p,poly){
 if(edges(poly).some(([a,b])=>distanceSquared(p,a,b)<=EPS**2))return true;
 let result=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
 }return result;
}
function polygonsIntersect(a,b){
 return a.some(p=>inside(p,b))||b.some(p=>inside(p,a))||edges(a).some(([p,q])=>edges(b).some(([r,s])=>segmentIntersects(p,q,r,s)));
}
function jobPolygons(job){
 const value=job?.polygons;
 if(polygon(value))return [value];
 if(Array.isArray(value)&&value.length&&value.every(polygon))return value;
 return rect(job?.bounds)?[rectPoly(job.bounds)]:[];
}
function boundsOf(polys){
 const points=polys.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 return [Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
}
function clipHalfPlane(poly,plane){
 if(!plane)return poly;
 if(![plane.x,plane.y,plane.nx,plane.ny].every(Number.isFinite)||Math.hypot(plane.nx,plane.ny)<EPS)return [];
 const signed=p=>(p[0]-plane.x)*plane.nx+(p[1]-plane.y)*plane.ny,out=[];
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],da=signed(a),db=signed(b),ain=da>=0,bin=db>=0;
  if(ain!==bin){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  if(bin)out.push(b);
 }return out;
}
function effectivePolygons(job,g){return jobPolygons(job).map(p=>g?.type==='circle'?clipHalfPlane(p,g.halfPlane):p).filter(p=>p.length>=3);}
function nearestPoint(p,poly){
 if(inside(p,poly))return p;
 let result=null,best=Infinity;
 for(const [a,b] of edges(poly)){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length)):0;
  const candidate=[a[0]+t*dx,a[1]+t*dy],distance=(p[0]-candidate[0])**2+(p[1]-candidate[1])**2;
  if(distance<best){best=distance;result=candidate;}
 }return result;
}
function segmentRectEntry(a,b,row){
 if(!rect(row))return null;let enter=0,leave=1;
 for(const [origin,delta,low,high] of [[a[0],b[0]-a[0],row[0],row[0]+row[2]],[a[1],b[1]-a[1],row[1],row[1]+row[3]]]){
  if(Math.abs(delta)<EPS){if(origin<low||origin>high)return null;continue;}
  let x=(low-origin)/delta,y=(high-origin)/delta;if(x>y)[x,y]=[y,x];
  enter=Math.max(enter,x);leave=Math.min(leave,y);if(enter>leave)return null;
 }return enter;
}
/** For blast observers, the nearest actual footprint hit retains existing LOS. */
export function repairGeometryVisible(job,geometry,scene){
 const g=geometry?.geometry??geometry,occlusion=g?.occlusion;if(!occlusion)return true;
 if(!point(occlusion.origin)||!['all','solid'].includes(occlusion.rows))return false;
 const origin=occlusion.origin,polys=effectivePolygons(job,g),rows=scene?.arena?.[occlusion.rows==='all'?'allRects':'solidRects']??[];
 const center=g.type==='circle'?[g.x,g.y]:origin;
 return polys.some(poly=>{
  const hit=nearestPoint(center,poly);if(!hit)return false;
  // A blocked nearest point cannot be replaced by a convenient distant center.
  if(!repairIntersectsGeometry({bounds:[hit[0]-EPS,hit[1]-EPS,EPS*2,EPS*2]},g))return false;
  return !rows.some(row=>{const t=segmentRectEntry(origin,hit,row);return t!==null&&t<1-EPS;});
 });
}
/** Real footprints, including thin beams, polygon edges and circles off-center. */
export function repairIntersectsGeometry(job,geometry){
 const g=geometry?.geometry??geometry,polys=effectivePolygons(job,g);
 if(!polys.length||!g)return false;
 if(g.type==='rect')return rect(g.rect)&&polys.some(p=>polygonsIntersect(p,rectPoly(g.rect)));
 if(g.type==='polygon')return polygon(g.points)&&polys.some(p=>polygonsIntersect(p,g.points));
 if(g.type==='circle'){
  if(![g.x,g.y,g.radius].every(Number.isFinite)||g.radius<0)return false;
  const center=[g.x,g.y];return polys.some(p=>inside(center,p)||edges(p).some(([a,b])=>distanceSquared(center,a,b)<=g.radius**2+EPS));
 }
 if(g.type==='line'){
  const radius=g.radius??0;if(![g.x1,g.y1,g.x2,g.y2,radius].every(Number.isFinite)||radius<0)return false;
  const a=[g.x1,g.y1],b=[g.x2,g.y2];
  return polys.some(p=>inside(a,p)||inside(b,p)||edges(p).some(([c,d])=>segmentIntersects(a,b,c,d)||Math.min(distanceSquared(a,c,d),distanceSquared(b,c,d),distanceSquared(c,a,b),distanceSquared(d,a,b))<=radius**2+EPS));
 }return false;
}
export const repairGeometryIntersects=repairIntersectsGeometry;

/** Scheduling/notifications only. Map providers own every geometry mutation. */
export default class FullPortRepairSquad {
 constructor(scene){
  this.s=scene;this.providers=new Map();this.activated=false;this.destroyed=false;
  this.state='inactive';this.reason=null;this.current=null;this.completedKeys=new Set();
  this.queued={dock:[],bridge:[]};this.completed=0;this.lastWorld=this.now();
  this.onShutdown=()=>this.destroy();scene.events?.once?.('shutdown',this.onShutdown);
 }
 now(){return this.s.clocks?worldNow(this.s):this.s.encounter?.clock??worldNow(this.s);}
 emit(name,data={}){
  const payload={...data,worldMs:this.now(),source:'core'};this.s.events?.emit?.(name,payload);this.s.encounter?.log?.(name,payload);return payload;
 }
 registerProvider(region,provider){
  if(this.destroyed||!['dock','bridge'].includes(region)||typeof provider?.jobs!=='function'||typeof provider?.apply!=='function')throw new TypeError('Repair provider requires dock/bridge, jobs() and apply(job)');
  this.providers.set(region,provider);
  return ()=>{if(this.providers.get(region)===provider)this.providers.delete(region);};
 }
 activate(source='dock-terminal'){
  if(this.destroyed||this.activated)return false;
  this.activated=true;this.lastWorld=this.now();this.state='active';this.reason=null;
  this.emit('repair-activate',{activationSource:source});return true;
 }
 segmentData(current=this.current){
  return current?{region:current.job.region,segmentId:current.job.segmentId??current.job.id,durationMs:current.durationMs,bounds:[...current.job.bounds]}:{};
 }
 idle(reason){
  const changed=this.state!=='idle'||this.reason!==reason;this.state='idle';this.reason=reason;
  if(changed)this.emit('repair-idle',{reason,...this.segmentData()});
 }
 readJobs(){
  const eligible=[],present=new Set();let unavailable=false;
  for(const [region,provider] of this.providers){
   let jobs;try{jobs=provider.jobs();}catch{unavailable=true;continue;}
   if(!Array.isArray(jobs)){unavailable=true;continue;}
   for(const job of jobs){
    if(!job||job.region!==region||job.id===undefined||job.id===null||String(job.id)===''||job.nativeGap===true)continue;
    if(region==='dock'?job.necessary!==true:job.destroyed!==true)continue;
    const polys=jobPolygons(job);if(!polys.length)continue;
    const key=`${region}:${job.id}`;if(present.has(key))continue;present.add(key);
    const owned={...job,region,bounds:boundsOf(polys),polygons:polys.map(p=>p.map(q=>[...q]))};
    if(!this.completedKeys.has(key))eligible.push({key,job:owned,provider});
   }
  }
  // A job which disappeared and is later cut again can reuse its authored id.
  if(!unavailable)for(const key of this.completedKeys)if(!present.has(key))this.completedKeys.delete(key);
  const b=this.s.player?.body,p=[b?.center?.x??this.s.player?.x??0,b?.center?.y??this.s.player?.y??0];
  const distance=entry=>Math.min(...jobPolygons(entry.job).flatMap(poly=>edges(poly).map(([a,c])=>distanceSquared(p,a,c))));
  const dock=eligible.filter(entry=>entry.job.region==='dock');
  const bridge=eligible.filter(entry=>entry.job.region==='bridge').sort((a,c)=>distance(a)-distance(c));
  this.queued={dock:dock.filter(q=>q.key!==this.current?.key).map(q=>q.job),bridge:bridge.filter(q=>q.key!==this.current?.key).map(q=>q.job)};
  return {entries:[...dock,...bridge],unavailable,present};
 }
 paused(){return !!(this.s.overviewOpen||this.s.exporting||this.s.clocks?.worldPaused||this.s.encounter?.result||this.s.gameOver);}
 update(){
  if(this.destroyed)return;
  const now=this.now(),dt=Math.max(0,now-this.lastWorld);this.lastWorld=now;
  if(!this.activated)return;
  const jobs=this.readJobs();
  // A continuing cut can expand the same job. Keep its start/duration and
  // elapsed work, while observing and restoring the latest actual footprint.
  if(this.current){
   const live=jobs.entries.find(entry=>entry.key===this.current.key&&entry.provider===this.current.provider);
   if(live)this.current.job=live.job;
  }
  if(this.paused()||dt<=0)return;
  if(this.s.encounter?.energy?.routeInteractionsLocked){this.state='paused';this.reason='rage';return;}
  if(this.current&&!jobs.present.has(this.current.key)&&!jobs.unavailable)this.current=null;
  if(!this.current){
   const entry=jobs.entries[0];if(!entry){this.idle(jobs.unavailable?'unavailable':'empty');return;}
   const durationMs=Number.isFinite(entry.job.durationMs)&&entry.job.durationMs>0?entry.job.durationMs:entry.job.region==='dock'?REPAIR_TUNING.dockMs:REPAIR_TUNING.bridgeMs;
   this.current={...entry,elapsedMs:0,durationMs};
   this.state='working';this.reason=null;this.emit('repair-segment-start',this.segmentData());return;
  }
  const current=this.current;
  if(this.providers.get(current.job.region)!==current.provider){this.idle('unavailable');return;}
  let occupied;try{occupied=!!current.provider.occupied?.(current.job);}catch{this.idle('unavailable');return;}
  if(occupied){this.state='waiting';this.reason='occupied';return;}
  if(current.elapsedMs<current.durationMs){this.state='working';this.reason=null;}
  current.elapsedMs=Math.min(current.durationMs,current.elapsedMs+dt);
  if(current.elapsedMs<current.durationMs)return;
  let applied=false;try{const result=current.provider.apply(current.job);applied=result===true||Number.isFinite(result)&&result>0||result?.applied===true;}catch{applied=false;}
  if(!applied){this.idle('unavailable');return;}
  this.completedKeys.add(current.key);this.completed++;
  this.emit('repair-segment-done',this.segmentData(current));
  this.s.terrainRevision=(Number.isFinite(this.s.terrainRevision)?this.s.terrainRevision:0)+1;
  this.emit('terrain-changed',{version:this.s.terrainRevision,region:current.job.region,segmentId:current.job.segmentId??current.job.id,reason:'repair',bounds:[...current.job.bounds]});
  this.current=null;
 }
 bossHit(shape){
  if(this.destroyed||!this.activated||!this.current||this.paused()||!repairIntersectsGeometry(this.current.job,shape?.geometry??shape)||!repairGeometryVisible(this.current.job,shape?.geometry??shape,this.s))return false;
  this.current.elapsedMs=0;this.lastWorld=this.now();
  this.emit('repair-interrupted',{...this.segmentData(),reason:'boss-hit',attackSource:shape?.source??'boss',castId:shape?.castId,attackId:shape?.attackId});return true;
 }
 snapshot(){
  const current=this.current;
  return {activated:this.activated,active:this.activated&&!this.destroyed,destroyed:this.destroyed,state:this.state,reason:this.reason,worldMs:this.now(),
   current:current?{...this.segmentData(),elapsedMs:current.elapsedMs,progress:current.elapsedMs/current.durationMs,job:{...current.job,bounds:[...current.job.bounds],polygons:current.job.polygons.map(p=>p.map(q=>[...q]))}}:null,
   queued:{dock:this.queued.dock.map(job=>({...job,bounds:[...job.bounds]})),bridge:this.queued.bridge.map(job=>({...job,bounds:[...job.bounds]}))},completed:this.completed,terrainRevision:this.s.terrainRevision??0};
 }
 destroy(){
  if(this.destroyed)return;this.destroyed=true;this.current=null;this.providers.clear();this.completedKeys.clear();this.queued={dock:[],bridge:[]};
  this.state='destroyed';this.reason=null;this.s.events?.off?.('shutdown',this.onShutdown);
 }
}
