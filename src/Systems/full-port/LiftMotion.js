export const G_POWER_SECONDS=90;
export function liftDestination(l){return l.rule==='west'?(l.stops[l.at]==='1F'?l.stops.indexOf('5F'):l.stops.indexOf('1F')):1-l.at;}
export function advanceLift(l,dt){
 const doorTime=.65,speed=560;l.justReleased=false;
 if(l.phase==='closing'){
  l.door=Math.max(0,l.door-dt/doorTime);
  if(l.door===0){l.phase='riding';l.moving=true;}
 }else if(l.phase==='calling'||l.phase==='riding'){
  const target=l.ys[l.target],dy=target-l.y;l.y+=Math.sign(dy)*Math.min(Math.abs(dy),speed*dt);
  if(l.y===target){l.at=l.target;l.moving=false;l.phase='opening';}
 }else if(l.phase==='opening'){
  l.door=Math.min(1,l.door+dt/doorTime);
  if(l.door===1){l.phase=l.passenger?'unloading':'open';l.ready=!l.passenger;l.justReleased=!!l.passenger;}
 }
}
