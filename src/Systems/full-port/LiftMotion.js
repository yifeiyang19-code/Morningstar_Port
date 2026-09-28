export const G_POWER_SECONDS=90;
export function liftDestination(l){return l.rule==='west'?(l.stops[l.at]==='1F'?l.stops.indexOf('5F'):l.stops.indexOf('1F')):1-l.at;}
// External impulse changes the destination, never the car position. It survives
// loss of electrical power and the end of the attack that delivered it.
export function pushLiftToTop(l){
 if(!['west','crown'].includes(l.rule))return false;
 const target=l.ys.indexOf(Math.min(...l.ys));
 if(l.y===l.ys[target]&&!l.moving&&l.phase!=='closing')return false;
 l.target=target;l.ready=false;l.justReleased=false;l.jetDriven=true;
 l.phase=l.door>0?'closing':l.passenger?'riding':'calling';l.moving=l.door<=0;return true;
}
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
  if(l.door===1){l.phase=l.passenger?'unloading':'open';l.ready=!l.passenger;l.justReleased=!!l.passenger;l.jetDriven=false;}
 }
}
