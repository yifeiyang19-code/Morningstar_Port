// Shared by the Phaser rework and the standalone tower. Units are world pixels;
// the inset is screen pixels, so resize/zoom cannot grant offscreen attacks.
export const COMBAT_ZOOM = 0.48;
export const BOSS_VIEW_INSET = 24;

export function centeredCombatView(centerX,centerY,width,height,zoom=COMBAT_ZOOM){
  return {x:centerX-width/zoom/2,y:centerY-height/zoom/2,width:width/zoom,height:height/zoom,zoom};
}

export function bossInsideCombatView(bounds,view){
  if(!bounds||!view||![bounds.x,bounds.y,bounds.width,bounds.height,view.x,view.y,view.width,view.height,view.zoom].every(Number.isFinite)||view.zoom<=0)return false;
  const inset=BOSS_VIEW_INSET/view.zoom;
  return bounds.x>=view.x+inset&&bounds.y>=view.y+inset&&bounds.x+bounds.width<=view.x+view.width-inset&&bounds.y+bounds.height<=view.y+view.height-inset;
}
