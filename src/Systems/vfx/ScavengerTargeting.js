import ScavengerContourVfx from './ScavengerContourVfx.js';
import VfxAssetPackage,{sheetKey} from './VfxAssetPackage.js';
import {surfaceSpan} from '../full-port/FullPortSkills.js';
const ID='common.targeting',SCALE=25/12;
export const TARGET_DEPTH={shadow:410,dim:411,range:710,reticle:711,beam:712,label:713};
export const progress=(now,at,duration)=>Math.max(0,Math.min(1,(now-at)/Math.max(1,duration)));
export const spanY=(span,x)=>span.leftY+(span.rightY-span.leftY)*(x-span.left)/Math.max(.001,span.right-span.left);
export function shadowSlices(scene,x,width,view,limit=96){
 const left=x-width/2,right=x+width/2,slices=[];
 for(const r of scene.arena?.allRects||[]){const lo=Math.max(left,r[0]),hi=Math.min(right,r[0]+r[2]);if(hi>lo&&r[1]>=view.y&&r[1]<=view.bottom)slices.push({left:lo,right:hi,y:r[1]});if(slices.length>=limit)return slices;}
 for(const r of scene.layout?.stairs||[]){if(r.requiresB&&!scene.facilities?.returnUnlocked)continue;const lo=Math.max(left,Math.min(r.x1,r.x2)),hi=Math.min(right,Math.max(r.x1,r.x2));for(let a=lo;a<hi&&slices.length<limit;a+=25){const b=Math.min(hi,a+25),y=r.y1+(r.y2-r.y1)*((a+b)/2-r.x1)/(r.x2-r.x1);if(y>=view.y&&y<=view.bottom)slices.push({left:a,right:b,y});}}
 return slices;
}
/** Common warning library, driven only by core targeting events and the encounter clock. */
export default class ScavengerTargeting {
 static preload(s){VfxAssetPackage.preload(s,ID,'assets/vfx/common/targeting');}
 constructor(s,vfx){this.s=s;this.vfx=vfx;this.assets=new VfxAssetPackage(s,ID);this.contourFx=new ScavengerContourVfx(this.assets,TARGET_DEPTH.range,true);this.beams=[];this.ranges=[];this.shadows=[];this.audio=s.sound?.add?.(sheetKey(ID,'tick'));}
 make(id,depth){return this.assets.create(id,0,0,depth);}
 play(type,p){
  if(['impact','cancel','field-end'].includes(type)){if(p.castId===this.state?.id)this.clear();return;}
  if(type==='search-start'){
   this.clear();const view=this.s.cameras.main.worldView;this.state={id:p.castId,phase:'search',at:p.at,searchAt:p.at,x:p.x,y:p.y,span:p.span,contour:p.contour,width:p.width||900,entry:view.x-(p.width||690)};
   this.dim=this.make('space-dim',TARGET_DEPTH.dim);this.reticle=this.make('reticle',TARGET_DEPTH.reticle);this.countdown=this.make('countdown',TARGET_DEPTH.reticle+.1);
   this.label=this.s.add.text(0,0,'',{fontFamily:'sans-serif',fontSize:'30px',color:'#ff6b32',stroke:'#211014',strokeThickness:5,align:'center'}).setOrigin(.5,1).setDepth(TARGET_DEPTH.label);this.s.uiCamera?.ignore(this.label);
   this.beep(.12);
  }
  const q=this.state;if(!q||p.castId!==q.id)return;if('contour' in p)q.contour=p.contour;
  if(type==='search-update'&&q.phase==='search'){q.x=p.x;q.y=p.y;q.span=p.span;}
  if(type==='lock'&&q.phase==='search'){Object.assign(q,{phase:'lock',at:p.at,x:p.x,y:p.y,span:p.span,lockMs:p.lockMs||1300,nextBeep:p.at+300});this.beep(.24);}
  if(type==='fall'&&q.phase==='lock'){
   Object.assign(q,{phase:'fall',at:p.at,x:p.x,y:p.y,span:p.span});this.dim.setVisible(false);this.shadows.forEach(o=>o.setVisible(false));q.flash=true;
   this.unflash=()=>{if(this.state===q)q.flash=false;this.unflash=null;};this.s.game.events.once('postrender',this.unflash);
  }
 }
 beep(volume){this.audio?.stop();this.audio?.play({volume});}
 pool(list,id,depth,count){while(list.length<count)list.push(this.make(id,depth));list.forEach((o,i)=>o.setVisible(i<count));return list;}
 update(){
  const s=this.s,q=this.state,now=s.encounter.clock;if(!q)return;
  if(s.inspection||s.encounter.result||now<(this.lastClock??now)){this.clear();return;}this.lastClock=now;
  const skill=s.encounter.pressure.skills,action=skill.action;
  if(!action||action.id!==q.id){this.clear();return;}
  const view=s.cameras.main.worldView,locked=q.phase!=='search',fall=q.phase==='fall',t=locked?progress(now,q.at,q.lockMs||1300):0;
  // Follow the actual receiving surface at the fixed locked x, never retarget to the player.
  if(locked&&action.surface){const sf=action.surface,span=surfaceSpan(s,{...sf,x:q.x,width:q.width,offset:sf.rect?q.x-sf.rect[0]:0});if(span){q.span={left:span.left,right:span.right,leftY:span.y(span.left),rightY:span.y(span.right)};q.y=span.y(q.x);}}
  if(action.cue){action.cue.markers.forEach(o=>o.setVisible(false));action.cue.label.setVisible(false);}skill.label?.setVisible(false);
  const age=now-q.searchAt,frame=Math.floor(age/100)%4,shadowX=q.entry+(q.x-q.entry)*(1-(1-progress(now,q.searchAt,300))**3),width=q.width*(locked?1.8-.4*t:1.8);
  if(!fall){
   this.dim.setPosition(shadowX,view.bottom).setDisplaySize(width,view.height).setAlpha(.2).setVisible(true);
   const slices=shadowSlices(s,shadowX,width,view),sprites=this.pool(this.shadows,'shadow',TARGET_DEPTH.shadow,slices.length);
   slices.forEach((part,i)=>{const a=(part.left-(shadowX-width/2))/width*240,b=(part.right-(shadowX-width/2))/width*240;sprites[i].setPosition(shadowX,part.y+6).setScale(width/240,SCALE).setCrop(a,24,b-a,12).setAlpha(.4+.2*t);});
  }
  const height=Math.max(0,q.y-view.y+30),beamH=240*SCALE,n=Math.min(8,Math.ceil(height/beamH));
  this.pool(this.beams,'beam',TARGET_DEPTH.beam,n).slice(0,n).forEach((o,i)=>{const shown=Math.min(beamH,Math.max(0,height-i*beamH))/SCALE;o.setPosition(q.x,q.y-i*beamH).setFrame(frame).setCrop(0,240-shown,24,shown).setAlpha(q.flash||locked&&!fall&&now-q.at<80?1:locked?.7:.45);if(q.flash)o.setTintFill(0xffffff);else o.clearTint();});
  this.reticle.setPosition(q.x,q.y).setFrame(frame).setAlpha(locked?1:.6);
  this.countdown.setPosition(q.x,q.y).setFrame(Math.min(3,Math.floor(t*4))).setVisible(locked&&!fall).setAlpha(.65);
  const contour='contour' in action?action.contour:q.contour,hasContour='contour' in action||q.contour!==undefined;
  if(hasContour&&locked)this.contourFx.render(contour,1,age,.8+.2*Math.sin(age*.016),fall?450:450*progress(now,q.at,180));else this.contourFx.hide();
  const span=q.span,count=!hasContour&&locked&&span?Math.min(80,Math.ceil((span.right-span.left)/(6*SCALE))):0;
  this.pool(this.ranges,'range-strip',TARGET_DEPTH.range,count).slice(0,count).forEach((o,i)=>{const x=span.left+i*6*SCALE,part=Math.min(6,(span.right-x)/SCALE);o.setPosition(x,spanY(span,x)).setFrame(frame).setCrop(0,0,part,12).setAlpha((.8+.2*Math.sin(age*.016))*(fall||Math.abs(x-q.x)<=Math.max(q.x-span.left,span.right-q.x)*progress(now,q.at,180)?1:.22));});
  this.label.setPosition(q.x,q.y-120).setText(q.phase==='search'?'搜索中 · 尚未锁定':fall?'落雷 · 离开橙红区域':`落点已锁定 ${(Math.max(0,q.lockMs-now+q.at)/1000).toFixed(1)}s`);
  if(q.phase==='lock'&&now>=q.nextBeep){this.beep(.1);q.nextBeep=now+Math.max(90,300*(1-t));}
  const capture=this.vfx.scavengerCall;
  if(capture?.recording){const key=q.phase==='search'?'search':'lock';if(!fall&&!q[key+'Saved']&&now-q.at>=(locked?350:180)){q[key+'Saved']=true;capture.captureFrame('scavenger-'+key+'.png');}}
 }
 clear(){this.contourFx?.hide();this.audio?.stop();if(this.unflash){this.s.game.events.off('postrender',this.unflash);this.unflash=null;}for(const o of [...this.beams,...this.ranges,...this.shadows,this.reticle,this.countdown,this.dim,this.label])o?.destroy();this.beams=[];this.ranges=[];this.shadows=[];this.state=null;this.reticle=this.countdown=this.dim=this.label=null;}
 destroy(){this.clear();this.contourFx.destroy();this.audio?.destroy();}
}
