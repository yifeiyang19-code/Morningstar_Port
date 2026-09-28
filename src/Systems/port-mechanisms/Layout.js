// This adapter places the approved components in the existing P7 collision map.
// The much larger Full-port-plan-v2 remains a separate, unbuilt map plan.
export const mechanismLayout={
  engine:{x:6112,y:2374.5,scale:.75,heat:[6299.5,2483.25,825,588.75]},
  towers:[{id:'A',x:8320,roof:2304},{id:'B',x:9344,roof:2176},{id:'C',x:10336,roof:2304}],
  ground:3072,gunScale:.60,region:[7808,1456,2944,1616],
};
export const intersects=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
export const inBox=(p,r)=>p.x>=r[0]&&p.x<=r[0]+r[2]&&p.y>=r[1]&&p.y<=r[1]+r[3];
export function gunPivot(t,dir){const scale=t.scale??mechanismLayout.gunScale;return [t.x+dir*(325.35*scale+(t.armExtension||0)),t.roof-200*scale];}
export function gunPoint(t,angle,dir,x=501,y=-21.45){const p=gunPivot(t,dir),a=-angle*Math.PI/180,s=.72*(t.scale??mechanismLayout.gunScale);return [p[0]+dir*s*(x*Math.cos(a)-y*Math.sin(a)),p[1]+s*(x*Math.sin(a)+y*Math.cos(a))];}
export function aimAt(t,angle,dir,target,dt,turnSpeed=16){
  const wantedDir=target.x<t.x?-1:1;
  // Rotate to horizontal before changing sides, preventing instant locked shots.
  const p=gunPivot(t,dir),desired=wantedDir!==dir?0:Math.atan2(p[1]-target.y,dir*(target.x-p[0]))*180/Math.PI;
  const limit=Math.max(-85,Math.min(65,desired));
  angle+=Math.sign(limit-angle)*Math.min(Math.abs(limit-angle),turnSpeed*dt);
  if(wantedDir!==dir&&Math.abs(angle)<.1)return {angle,dir:wantedDir,aligned:false};
  return {angle,dir,aligned:wantedDir===dir&&Math.abs(angle-desired)<2};
}
