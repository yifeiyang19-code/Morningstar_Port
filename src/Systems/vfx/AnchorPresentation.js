import { grip, REACH } from './AnchorGeometry.js';
import mech from '../../../assets/vfx/mech/blue/anchor-overhead-strike/manifest.json' with { type: 'json' };
import metal from '../../../assets/vfx/mech/blue/anchor-materialization/manifest.json' with { type: 'json' };

export const CHAIN_SOURCE_LENGTH = 288;
export const CHAIN_LENGTH = CHAIN_SOURCE_LENGTH * 25 / 6;
export const ANCHOR_TIMING = Object.freeze({ formation: 500, release: 180, dissolve: 420, recover: 850 });
const SCALE = 25 / 6, TEXTURE_SCALE = 25 / 12;
const clamp = (n, lo=0, hi=1) => Math.max(lo, Math.min(hi, n));
const directionFrame = angle => ((Math.round(angle * 180 / Math.PI / 5) % 72) + 72) % 72;
const poseFrame = angle => Math.floor((clamp(angle,-Math.PI/2,Math.PI/2)*180/Math.PI+90)/5+.5+1e-12);
const M = 'assets/vfx/mech/blue/anchor-overhead-strike/';
const A = 'assets/vfx/mech/blue/anchor-materialization/';
const sheets = new Map([
 ...mech.sheets.filter(s=>['blue-anchor-full-motion','directional-release','long-chain-segment'].includes(s.id)).map(s=>[s.id,{...s,base:M}]),
 ...metal.sheets.filter(s=>['anchor-physical-directions','anchor-outline-directions','purple-point-fragments'].includes(s.id)).map(s=>[s.id,{...s,base:A}])
]);
const key = id => 'anchor-presentation:'+id;
/** Fixed source-length chain, mirrored as geometry and texture together. */
export function chainNodes(origin, angle, facing) {
 return Array.from({length:13},(_,i)=>({x:origin.x+facing*Math.cos(angle)*i*CHAIN_LENGTH/12,y:origin.y+Math.sin(angle)*i*CHAIN_LENGTH/12}));
}

/** Presentation only. Uses core events, never collision, damage or terrain queries. */
export default class AnchorPresentation {
 static preload(s) {
  for(const [id,d] of sheets) if(!s.textures.exists(key(id))) s.load.spritesheet(key(id),d.base+d.file,{frameWidth:d.frameWidth,frameHeight:d.frameHeight,endFrame:d.frameCount-1});
 }
 constructor(s, effects=null) {
  this.s=s; this.effects=effects; this.cast=null; this.dead=false;
  this.metrics={casts:0,endpointMismatch:0}; this.handlers=new Map();
  for(const event of ['windup','release','hit','guard-break','cargo-launch','endpoint','end']) {
   const handler=p=>this.play(event,p);this.handlers.set('anchor-'+event,handler);s.events.on('anchor-'+event,handler);
  }
  this.tick=()=>this.update();this.shutdown=()=>this.destroy();
  s.events.on('postupdate',this.tick);s.events.once('shutdown',this.shutdown);
 }
 create(id,depth) {
  const d=sheets.get(id),o=this.s.add.sprite(0,0,key(id),0).setScale(d.scale.numerator/d.scale.denominator).setOrigin(d.pivot.x/d.frameWidth,d.pivot.y/d.frameHeight).setDepth(depth);
  this.s.uiCamera?.ignore(o);this.cast.objects.push(o);return o;
 }
 play(type,p={}) {
  if(this.dead)return;
  if(type==='windup') {
   this.clear();
   if(![p.x,p.y,p.aimAngle,p.warningMs].every(Number.isFinite)||![-1,1].includes(p.facing))return;
   const offset=grip(0,0,p.facing,p.aimAngle);
   const c=this.cast={id:p.castId,at:this.s.encounter.clock,warningMs:p.warningMs,facing:p.facing,aim:p.aimAngle,
    foot:{x:p.x-offset.x,y:p.y-offset.y},origin:{x:p.x,y:p.y},objects:[],releaseAt:null,endpointAt:null,wasVisible:this.s.boss.visible};
   c.actor=this.create('blue-anchor-full-motion',this.s.boss.depth);
   // Two unchanged 50-world-unit texture pieces per 100-world-unit physical segment.
   c.links=Array.from({length:24},()=>this.create('long-chain-segment',441));
   c.anchor=this.create('anchor-physical-directions',442).setScale(SCALE);
   c.outline=this.create('anchor-outline-directions',443).setScale(SCALE);
   c.fragments=Array.from({length:13},()=>this.create('purple-point-fragments',444).setVisible(false));
   this.metrics.casts++;this.effects?.play(type,p,c);this.update();return;
  }
  const c=this.cast;if(!c||p.castId!==c.id)return;
  if(type==='end'){this.clear();return;}
  if(type==='release'&&c.releaseAt===null) {
   c.releaseAt=this.s.encounter.clock;
   c.end=chainNodes(grip(c.foot.x,c.foot.y,c.facing,c.aim),c.aim,c.facing).at(-1);
   // Core reports outer-edge impact coordinates; the eye remains 1200 from the grip.
   if(Number.isFinite(p.endX)&&Math.hypot(p.endX-(c.origin.x+c.facing*Math.cos(c.aim)*REACH),p.endY-(c.origin.y+Math.sin(c.aim)*REACH))>2/.48)this.metrics.endpointMismatch++;
  }
  if(type==='endpoint'&&c.endpointAt===null)c.endpointAt=this.s.encounter.clock;
  if(type==='hit')(this.s.vfx||this.s.scavengerPresentation)?.accent?.({hitstop:100});
  // Guard break retains AnchorGuardBreakVfx. Unapproved cargo/ground FX slots remain empty.
  this.effects?.play(type,p,c);
 }
 setActor(c,id,frame) {
  c.actor.setTexture(key(id),frame).setPosition(c.foot.x,c.foot.y).setOrigin(.5,128/192).setFlipX(c.facing<0).setScale(SCALE);
  this.s.boss.setVisible(false);
  if(id==='directional-release')return grip(c.foot.x,c.foot.y,c.facing,c.aim);
  const socket=mech.frameData[id][frame].sockets.grip;
  return {x:c.foot.x+c.facing*(socket.x-96)*SCALE,y:c.foot.y+(socket.y-128)*SCALE};
 }
 update() {
  const s=this.s,c=this.cast;if(!c||this.dead||s.overviewOpen||s.exporting)return;
  if(s.inspection||s.encounter.result){this.clear();return;}
  const age=s.encounter.clock-c.at, released=c.releaseAt!==null, since=released?s.encounter.clock-c.releaseAt:0;
  let hand,angle=163*Math.PI/180;
  if(!released) {
   const lift=clamp((age-500)/Math.max(1,c.warningMs-850));
   const frame=age<500?0:Math.min(13,Math.floor(lift*14));
   hand=this.setActor(c,'blue-anchor-full-motion',frame);
   // The confirmed chain is twice the old preview length: keep its rear eye above the foot plane.
   angle=Math.PI-Math.asin(clamp((c.foot.y-150-hand.y)/CHAIN_LENGTH,-1,1));
  } else if(since<180) {
   const q=clamp(since/180),frames=[13,14,15,16,17,20];
   hand=q<.8?this.setActor(c,'blue-anchor-full-motion',frames[Math.min(5,Math.floor(q/.8*6))]):this.setActor(c,'directional-release',poseFrame(c.aim));
   const rear=Math.PI-Math.asin((61*SCALE-150)/CHAIN_LENGTH);
   angle=rear+(Math.PI*2+c.aim-rear)*q*q;
  } else {
   const endAge=since-180;
   hand=this.setActor(c,'directional-release',poseFrame(c.aim));angle=c.aim;
   if(endAge>=420) {
    const q=clamp((endAge-420)/850),frame=Math.min(41,33+Math.floor(q*9));
    this.setActor(c,'blue-anchor-full-motion',frame);
    for(const o of [...c.links,c.anchor,c.outline,...c.fragments])o.setVisible(false);
    this.effects?.update(c);if(q>=1)this.clear();return;
   }
  }
  const nodes=chainNodes(hand,angle,c.facing),eye=nodes.at(-1),dir=directionFrame(angle);
  c.nodes=nodes;c.eye=eye;
  const fadeAge=released?since-180:-1;
  for(let j=0;j<24;j++) {
   const segment=Math.floor(j/2),start=nodes[segment],end=nodes[segment+1],t=j%2?.75:.25;
   const formed=clamp((age-segment*28)/80),fade=fadeAge<0?1:1-clamp((fadeAge-(12-segment)*25)/90);
   c.links[j].setPosition(start.x+(end.x-start.x)*t,start.y+(end.y-start.y)*t).setFrame(dir).setFlipX(c.facing<0).setAlpha(formed*fade).setVisible(formed*fade>0);
  }
  const alpha=clamp((age-400)/100)*(fadeAge<0?1:1-clamp(fadeAge/120));
  c.anchor.setPosition(eye.x,eye.y).setFrame(dir).setFlipX(c.facing<0).setAlpha(alpha).setVisible(alpha>0);
  const outlineAlpha=age<500?clamp((age-350)/60)*(1-clamp((age-450)/50)):0;
  c.outline.setPosition(eye.x,eye.y).setFrame(dir).setFlipX(c.facing<0).setAlpha(outlineAlpha).setVisible(outlineAlpha>0);
  for(let i=0;i<13;i++) {
   const t=fadeAge<0?age-i*28:fadeAge-(12-i)*25,show=fadeAge<0?t>=0&&t<100:t>=0&&t<120;
   c.fragments[i].setPosition(nodes[i].x,nodes[i].y).setFrame(Math.min(7,Math.max(0,Math.floor(t/15)))).setVisible(show);
  }
  this.effects?.update(c);
 }
 clear() {
  const c=this.cast;if(!c)return;this.effects?.clear(c);
  for(const o of c.objects)o.destroy();this.s.boss?.setVisible(c.wasVisible);this.cast=null;
 }
 destroy() {
  if(this.dead)return;this.clear();this.dead=true;
  for(const [event,handler]of this.handlers)this.s.events.off(event,handler);
  this.s.events.off('postupdate',this.tick);this.s.events.off('shutdown',this.shutdown);
 }
}
