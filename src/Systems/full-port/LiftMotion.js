export const G_POWER_SECONDS=90;
export const LIFT_SPEED=1120;
export const LIFT_DOOR_SECONDS=.65;
export function liftDestination(l,direction){return direction==='W'?l.ys.indexOf(Math.min(...l.ys)):direction==='S'?l.ys.indexOf(Math.max(...l.ys)):-1;}
export function canSelectLift(l,body){return !l.jetDriven&&!l.passenger&&['open','unloading'].includes(l.phase)&&body.center.x>l.x+45&&body.center.x<l.x+l.w-45&&Math.abs(body.bottom-l.y)<32;}
export function selectLiftDirection(l,direction){
 if(l.passenger||l.jetDriven||!['open','unloading'].includes(l.phase))return false;
 const target=liftDestination(l,direction);if(target<0||l.y===l.ys[target])return false;
 l.target=target;l.ready=false;l.passenger=true;l.phase='closing';return true;
}
export function callLift(l,stop){
 if(l.jetDriven||l.passenger||l.awaitingChoice||['closing','riding','unloading'].includes(l.phase))return false;
 l.target=stop;l.ready=false;l.justReleased=false;
 if(l.y===l.ys[stop]&&l.door===1){l.phase='open';l.ready=true;l.moving=false;}
 else {l.phase=l.door>0?'call-closing':'calling';l.moving=l.door===0;}
 return true;
}
// Wait until the whole body clears the car, not just its boarding centre.
export function updateLiftExit(l,body){
 const occupied=body.right>l.x-4&&body.left<l.x+l.w+4&&body.bottom>l.y-369*l.scale&&body.top<l.y+28;
 if((l.phase==='unloading'||l.phase==='open'&&l.hasBoarded)&&!occupied){l.phase='sealing';l.ready=false;l.moving=false;l.awaitingChoice=false;}
 else if(l.phase==='sealing'&&occupied){l.phase='unloading';l.door=1;}
}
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
 l.justReleased=false;
 if(['closing','call-closing','sealing'].includes(l.phase)){
  l.door=Math.max(0,l.door-dt/LIFT_DOOR_SECONDS);
  if(l.door===0){
   if(l.phase==='sealing'){l.phase='idle';l.moving=false;l.target=null;l.hasBoarded=false;l.awaitingChoice=false;}
   else {l.phase=l.phase==='call-closing'?'calling':'riding';l.moving=true;}
  }
 }else if(l.phase==='calling'||l.phase==='riding'){
  const target=l.ys[l.target],dy=target-l.y;l.y+=Math.sign(dy)*Math.min(Math.abs(dy),LIFT_SPEED*dt);
  if(l.y===target){l.at=l.target;l.moving=false;l.phase='opening';}
 }else if(l.phase==='opening'){
  l.door=Math.min(1,l.door+dt/LIFT_DOOR_SECONDS);
  if(l.door===1){l.phase=l.passenger?'unloading':'open';l.ready=!l.passenger;l.justReleased=!!l.passenger;l.jetDriven=false;}
 }
}
