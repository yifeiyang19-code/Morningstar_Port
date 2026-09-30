// Optional presentation data. Never changes the endpoint's grounded flag or damage.
export function anchorGroundContact(a,s){
 const rows=s.arena.allRects,airborne=new Set((s.crateSprites??[]).filter(b=>b.anchorFlying||b.hp<=0).map(b=>b.values));
 const radius=Math.hypot(a.endX-a.x,a.endY-a.y);
 if(!(radius>0)||!(a.aimAngle>0))return undefined;
 let contact,angle=Infinity;
 for(const r of rows){
  if(airborne.has(r)||a.endX<r[0]||a.endX>r[0]+r[2]||a.endY<r[1]||a.endY>r[1]+r[3])continue;
  // The last descending outer-edge arc must enter through the exposed top,
  // rather than through the side of a thick platform or a stacked wall strip.
  const dy=r[1]-a.y;if(dy<0||dy>radius)continue;
  const phi=Math.asin(dy/radius),x=a.x+a.direction*Math.sqrt(Math.max(0,radius*radius-dy*dy));
  if(phi>a.aimAngle+1e-8||x<=r[0]+.01||x>=r[0]+r[2]-.01)continue;
  if(rows.some(o=>o!==r&&!airborne.has(o)&&x>o[0]&&x<o[0]+o[2]&&r[1]-.01>=o[1]&&r[1]-.01<o[1]+o[3]))continue;
  if(phi<angle){angle=phi;contact={x,y:r[1],surfaceRef:r};}
 }
 return contact;
}
