// Analytic walk surfaces. Rendering and collision consume the same authored endpoints.
import {worldNow} from './FullPortTime.js';
export const rampY = (r, x) => r.y1 + (r.y2-r.y1) * Math.max(0, Math.min(1, (x-r.x1)/(r.x2-r.x1)));
export function chooseRamp(ramps, b, previous, contact, excluded, enabled = () => true) {
  if (b.velocity.y < -20) return null; // Jump, upward dash and knockback own vertical motion.
  const options=[];
  for(const r of ramps) {
    if(!enabled(r)||excluded.has(r.id)) continue;
    const lo=Math.min(r.x1,r.x2)-12, hi=Math.max(r.x1,r.x2)+12;
    if(b.center.x<lo||b.center.x>hi) continue;
    const y=rampY(r,b.center.x), py=rampY(r,previous.x);
    const attached=contact===r.id && Math.abs(previous.bottom-py)<18;
    const entered=previous.x>=lo-24&&previous.x<=hi+24&&previous.bottom<=py+10&&b.bottom>=y-4;
    if(attached||entered) options.push({r,y,score:(attached?-10000:0)+Math.abs(b.bottom-y)});
  }
  return options.sort((a,b)=>a.score-b.score)[0]||null;
}

export default class RampTraversal {
  constructor(s) {
    this.s=s;this.contact=null;this.previous=null;this.excluded=new Map();this.sHeld=false;
    // Retain the subscribed emitter: Arcade can clear s.physics.world before shutdown.
    const world=s.physics.world;this.onStep=()=>this.step();world.on('worldstep',this.onStep);
    s.events.once('shutdown',()=>world.off('worldstep',this.onStep));
  }
  reset(){this.contact=null;this.previous=null;this.excluded.clear();this.s.rampContact=null;}
  step(){
    const s=this.s,p=s.player,b=p?.body;if(!b||!b.enable||s.exporting||s.overviewOpen)return;
    const record=()=>{this.previous={x:b.center.x,bottom:b.bottom};s.rampContact=this.contact;};
    const now=worldNow(s);
    for(const [id,until] of this.excluded)if(now>=until)this.excluded.delete(id);
    const held=!!s.keyS?.isDown,drop=held&&!this.sHeld;this.sHeld=held;
    if(drop&&!s.liftInputActive&&this.contact!==null){this.excluded.set(this.contact,now+900);this.contact=null;b.setVelocityY(150);}
    if(s.playerController?.directionalDash?.isDashing||s.playerController?.blinkAbility?.isBlinking){this.contact=null;record();return;}
    const prev=this.previous||{x:b.prev.x+b.halfWidth,bottom:b.prev.y+b.height};
    // A teleport must never be mistaken for a sweep through a ramp.
    if(Math.abs(prev.x-b.center.x)>180||Math.abs(prev.bottom-b.bottom)>220){this.contact=null;record();return;}
    // Console surfaces are player-only: never add them to Boss/attack terrain.
    const surfaces=[...s.layout.stairs,...(s.consoleEffects?.platformSurfaces()??[])];
    const candidate=chooseRamp(surfaces,b,prev,this.contact,new Set(this.excluded.keys()),r=>!r.requiresB||s.facilities?.returnUnlocked);
    this.contact=null;
    if(candidate){
      const {r}=candidate;let y=candidate.y;
      // Meet a hard landing before the body's leading edge hits its vertical lip.
      for(const [x,sy,w] of s.arena.solidRects)if(sy<=y+1&&y-sy<=32&&b.right+8>x&&b.left-8<x+w)y=Math.min(y,sy);
      const top=y-b.height;
      const blocked=s.arena.solidRects.some(([x,sy,w,h])=>b.right-2>x&&b.left+2<x+w&&y-2>sy&&top+2<sy+h);
      if(!blocked){
        b.position.y=top;b.updateCenter();b.setVelocityY(0);b.blocked.down=true;b.touching.down=true;b.blocked.none=false;b.touching.none=false;
        this.contact=r.id;s.jumpCount=0;
      }
    }
    record();
  }
}
