import { notifyBossAttack } from './RepairAttackGeometry.js';
import {surfaceContour,contourContact} from './ScavengerContour.js';
import ScavengerCue from './ScavengerCue.js';
// Formal-scene skills. Timings other than confirmed damage/duration are tuning defaults.
export const SKILL_TUNING = Object.freeze({scavenger:{call:400,signal:500,search:0,lock:1300,warning:2200,fall:450,recover:1000,cooldown:22000,duration:6000},piercing:{warning:900,gap:300,recover:1000,cooldown:35000,range:4400,width:48}});
// Learning is not implemented by the VFX bridge. A future learning profile is sampled once.
export function scavengerPlan(profile){const valid=profile&&Number.isFinite(profile.strength)&&Number.isFinite(profile.lockMs),learningStrength=valid?Math.max(0,Math.min(1,profile.strength)):.3;return {learningStrength,width:900,lockMs:valid?Math.max(1000,Math.min(1300,profile.lockMs)):1300,learningSource:valid?'profile':'default'};}
export function beamHitsBody(ray,body,width=48) {
  // Slab intersection with the player AABB expanded by beam half-width.
  let lo=0,hi=ray.range;
  for(const [origin,unit,min,max] of [[ray.x,ray.dx,body.x-width/2,body.right+width/2],[ray.y,ray.dy,body.y-width/2,body.bottom+width/2]]) {
    if(Math.abs(unit)<1e-9){if(origin<min||origin>max)return false;continue;}
    const a=(min-origin)/unit,b=(max-origin)/unit;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return false;
  }return true;
}
export function surfaceBelow(scene,x,y) {
  const surfaces=scene.arena.allRects.filter(r=>x>=r[0]&&x<=r[0]+r[2]&&r[1]>=y-8).map(rect=>({rect,y:rect[1]}));
  for(const ramp of scene.layout.stairs){if(ramp.requiresB&&!scene.facilities?.returnUnlocked)continue;const lo=Math.min(ramp.x1,ramp.x2),hi=Math.max(ramp.x1,ramp.x2);if(x<lo||x>hi)continue;const ry=ramp.y1+(ramp.y2-ramp.y1)*(x-ramp.x1)/(ramp.x2-ramp.x1);if(ry>=y-8)surfaces.push({ramp,y:ry});}
  return surfaces.sort((a,b)=>a.y-b.y)[0]||null;
}
export function surfaceSpan(scene,field) {
  const half=(field.width??900)/2;
  if(field.rect){const r=field.rect;if(!scene.arena.allRects.includes(r))return null;const cx=r[0]+field.offset;return {left:Math.max(r[0],cx-half),right:Math.min(r[0]+r[2],cx+half),y:()=>r[1]};}
  const r=field.ramp;if(!scene.layout.stairs.includes(r)||(r.requiresB&&!scene.facilities?.returnUnlocked))return null;
  return {left:Math.max(Math.min(r.x1,r.x2),field.x-half),right:Math.min(Math.max(r.x1,r.x2),field.x+half),y:x=>r.y1+(r.y2-r.y1)*(x-r.x1)/(r.x2-r.x1)};
}

export default class FullPortSkills {
 constructor(pressure){
  this.owner=pressure;this.e=pressure.e;this.s=pressure.scene;this.action=null;this.fields=[];this.beams=[];this.samples=[];this.nextSample=0;this.hiddenSince=null;this.serial=0;this.ready={scavenger:6000,piercing:18000};
  this.warning=this.s.add.graphics().setDepth(54);this.label=this.s.add.text(0,0,'',{fontSize:'25px',color:'#e5faff',stroke:'#102030',strokeThickness:5}).setOrigin(.5,1).setDepth(55).setVisible(false);
  this.s.events.once('shutdown',()=>this.clear('shutdown'));
 }
 spark(x,y,tint=0x99eaff){return this.s.add.sprite(x,y,'pathbreaker_energy',0).setDepth(53).setScale(.8).setTint(tint).play('pathbreaker_arc_loop');}
 contourFor(a){const surface=a.surface||a,source=a.rect||a.ramp?a:(a._contourSurface??={});if(source!==a){delete source.rect;delete source.ramp;Object.assign(source,{...surface,x:a.x,offset:surface.rect?(a.offset??a.x-surface.rect[0]):0});}return surfaceContour(this.s,source);}
 emitScavenger(type,a,extra={}){
  const surface=a.surface||a,span=surface.rect||surface.ramp?surfaceSpan(this.s,{...surface,x:a.x,width:a.width,offset:surface.rect?(a.offset??a.x-surface.rect[0]):0}):null;
  a.contour=this.contourFor(a);
  const data={contour:a.contour?{...a.contour,origin:{...a.contour.origin},segments:a.contour.segments.map(s=>({...s}))}:null,type,castId:a.id,at:this.e.clock,phase:a.phase??'field',boss:a.bossSnapshot?{...a.bossSnapshot}:null,origin:a.origin?{...a.origin}:null,x:a.rect?a.rect[0]+a.offset:a.x,y:span?span.y(a.rect?a.rect[0]+a.offset:a.x):a.y,span:span?{left:span.left,right:span.right,leftY:span.y(span.left),rightY:span.y(span.right)}:null,remainingMs:Math.max(0,a.until!==undefined?a.until-this.e.clock:a.stage==='falling'?(a.fallMs??0)-this.e.clock+(a.releasedAt??this.e.clock):(a.warningMs??0)+(a.fallMs??0)-this.e.clock+(a.at??this.e.clock)),width:a.width??900,learningStrength:a.learningStrength??0,surface:surface.rect?{kind:'rect',rect:[...surface.rect]}:surface.ramp?{kind:'ramp',x1:surface.ramp.x1,y1:surface.ramp.y1,x2:surface.ramp.x2,y2:surface.ramp.y2}:null,...extra};
  this.s.events?.emit?.('scavenger-vfx',data);
  this.s.scavengerVfx?.play?.(type,data);
 }
 targetScavenger(a,x,feet){a.x=x;a.surface=surfaceBelow(this.s,x,feet-8);a.y=a.surface?.y??feet;a.fallTop=a.y-650;a.surface=surfaceBelow(this.s,x,a.fallTop);a.y=a.surface?.y??a.y;}
 traceMovement(){
  const now=this.e.clock,p=this.s.player.body;
  if(now>=this.nextSample){this.samples.push({at:now,x:p.center.x,y:p.center.y});this.nextSample=now+200;while(this.samples.length>1&&this.samples[1].at<now-8000)this.samples.shift();}
  if(this.owner.clearLine(this.s.boss.body.center,p.center))this.hiddenSince=null;else this.hiddenSince??=now;
 }
 stationary(){const points=this.samples;if(points.length<2||this.e.clock-points[0].at<7800)return false;let distance=0;for(let i=1;i<points.length;i++)distance+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);return distance<400;}
 choose(){
  const e=this.e;if(!e.canBossAttack())return null;
  const penetrating=this.owner.shaftJet?.action||this.s.facilities.turrets.some(t=>t.model.owner==='boss'||t.model.state==='linking')||this.s.facilities.beams.length;
  if(e.clock>=this.ready.piercing&&!penetrating&&(this.stationary()||(this.hiddenSince!==null&&e.clock-this.hiddenSince>=6000)))return 'piercing';
  if(e.clock>=this.ready.scavenger&&!this.fields.length)return 'scavenger';
  return null;
 }
 start(kind){
  if(!Object.hasOwn(this.ready,kind)||this.action||!this.e.canBossAttack())return false;
  if(kind==='piercing'&&this.owner.shaftJet?.action)return false;
  if(kind==='scavenger'&&(this.fields.length||this.owner.airspace?.occupied()||this.owner.overpressure?.occupied()))return false;
  const e=this.e,b=this.s.boss.body,p=this.s.player.body;
  const a=this.action={kind,id:`${kind}-${++this.serial}`,at:e.clock,stage:'warning',shots:0,x:p.center.x,y:p.bottom};
  this.ready[kind]=e.clock+SKILL_TUNING[kind].cooldown;
  b.setVelocity(0,0);this.s.bossTraversal.fx.clear();this.s.boss.play('boss_attack_anim',true);
  if(kind==='piercing'){this.label.setDepth(55);this.lockRay(a);}
  else {
   Object.assign(a,scavengerPlan(e.learning?.scavengerProfile?.()));a.phase='call';a.warningMs=900+a.lockMs;a.fallMs=SKILL_TUNING.scavenger.fall;this.targetScavenger(a,p.center.x,p.bottom);
   const dir=p.center.x>=b.center.x?1:-1;this.s.boss.setFlipX(dir<0);a.bossSnapshot={x:b.center.x,y:b.center.y,facing:dir};a.origin={x:b.center.x+dir*b.width*.38,y:b.top+b.height*.32};
   a.externalVfx=typeof this.s.scavengerVfx?.play==='function';if(!a.externalVfx)a.cue=new ScavengerCue(this.s,a);this.label.setDepth(453);
   this.emitScavenger('call',a);e.log('scavenger-plan',{castId:a.id,learningStrength:a.learningStrength,width:a.width,lockMs:a.lockMs,source:a.learningSource});
   e.log('scavenger-call',{castId:a.id,origin:{...a.origin},fallTop:a.fallTop,warningMs:SKILL_TUNING.scavenger.warning});
  }
  e.log('skill-warning',{attack:kind,castId:a.id,x:a.x,y:a.y});e.sound('destruction_charge_clean');
  e.say(kind==='scavenger'?'清道夫：正在发出支援信号，出屏后锁定落点。':'穿刺强光：射线已锁定；离开预警线，不能格挡。');return true;
 }
 lockRay(a){
  const b=this.s.boss.body.center,p=this.s.player.body.center,angle=Math.atan2(p.y-b.y,p.x-b.x);
  a.ray={x:b.x,y:b.y,dx:Math.cos(angle),dy:Math.sin(angle),range:SKILL_TUNING.piercing.range};a.lockAt=this.e.clock;a.stage='warning';
  this.e.log('piercing-lock',{castId:a.id,index:a.shots,ray:{...a.ray}});
 }
 tick(){
  if(this.s.inspection||this.e.result)return;
  this.traceMovement();const now=this.e.clock,p=this.s.player.body;
  for(const field of [...this.fields]){
   const span=surfaceSpan(this.s,field);field.contour=surfaceContour(this.s,field);
   if(!span||!field.contour?.segments.length){this.emitScavenger('field-end',field,{reason:'removed'});field.sprites.forEach(s=>s.destroy());this.fields.splice(this.fields.indexOf(field),1);this.e.damage.clearCast(field.id);this.e.log('scavenger-surface-ended',{castId:field.id,reason:'removed'});continue;}
   this.emitScavenger('field-update',field,{spread:Math.min(1,Math.max(0,(now-(field.startedAt??now))/300))});
   if(now<=field.until&&this.s.clocks?.worldDelta!==0&&field.repairAt!==now){field.repairAt=now;const front=450*Math.min(1,Math.max(0,(now-(field.startedAt??now))/300));for(const segment of field.contour.segments){if(front<=segment.from)continue;const progress=Math.min(1,(front-segment.from)/segment.length);notifyBossAttack(this.s,{source:'boss',castId:field.id,attackId:`scavenger-field-${segment.side}-${segment.from}`,geometry:{type:'line',x1:segment.x1,y1:segment.y1,x2:segment.x1+(segment.x2-segment.x1)*progress,y2:segment.y1+(segment.y2-segment.y1)*progress,radius:12}});}}
   const onField=contourContact(field.contour,p,450*Math.min(1,Math.max(0,(now-(field.startedAt??now))/300))),dashing=onField&&this.s.playerController.directionalDash.isDashing;
   if(dashing&&!field.dashContact)this.emitScavenger('player-dash',field,{player:{x:p.center.x,y:p.center.y},direction:{x:Math.sign(p.velocity.x||0),y:Math.sign(p.velocity.y||0)}});field.dashContact=dashing;
   field.sprites.forEach((s,i)=>{const x=span.left+(span.right-span.left)*i/Math.max(1,field.sprites.length-1);s.setPosition(x,span.y(x)-20).setAlpha(.6+.3*Math.sin(now*.012+i));});
   while(now>=field.nextTick&&field.nextTick<=field.until){field.nextTick+=250;const on=contourContact(field.contour,p,450*Math.min(1,Math.max(0,(field.nextTick-250-(field.startedAt??now))/300)));
    if(on&&!this.s.playerController.directionalDash.isDashing&&!this.s.playerController.blinkAbility.isBlinking){const before=this.e.damage?.hp;this.e.hurt('清道夫电面',{amount:12.5,castId:field.id,cap:450,dot:true});if(this.e.result||!this.fields.includes(field))return;if(this.e.damage?.hp<before)this.emitScavenger('player-hurt',field,{player:{x:p.center.x,y:p.center.y},amount:before-this.e.damage.hp});}}
   if(now>=field.until){this.emitScavenger('field-end',field,{reason:'expired'});field.sprites.forEach(s=>s.destroy());this.fields.splice(this.fields.indexOf(field),1);this.e.damage.clearCast(field.id);this.e.log('scavenger-surface-ended',{castId:field.id,reason:'expired'});}
  }
  for(const beam of [...this.beams])if(now>=beam.until){beam.sprites.forEach(s=>s.destroy());this.beams.splice(this.beams.indexOf(beam),1);}
  if(this.action?.stage==='falling'&&now<this.e.stunUntil)this.update();
 }
 update(){
  const a=this.action;if(!a)return false;const e=this.e,s=this.s,now=e.clock,t=SKILL_TUNING[a.kind];
  // A falling discharge is already released and must reach the surface even offscreen.
  if(!e.canBossAttack()&&a.stage!=='falling'){this.cancel('outside-view');return false;}
  s.boss.setVelocity(0,0);s.bossTraversal.fx.clear();this.warning.clear();this.label.setVisible(true);
  const b=s.boss.body;this.label.setPosition(b.center.x,b.top-45).setText(a.kind==='scavenger'?'清道夫 · '+a.stage:'穿刺强光 · '+(a.shots+1)+'/3');
  if(a.kind==='scavenger'){
   if(a.stage==='warning'){
    const age=now-a.at,p=s.player.body;
    if(age>=400&&!a.launched){a.launched=true;a.launchedAt=now;a.phase='signal';this.emitScavenger('launch',a);}
    if(a.launched&&now-a.launchedAt>=t.signal&&a.lockedAt===undefined){
     this.targetScavenger(a,p.center.x,p.bottom);a.phase='search';this.emitScavenger('search-start',a);this.emitScavenger('search-update',a);
     a.lockedAt=now;a.phase='locked';a.warningMs=now-a.at+a.lockMs;this.emitScavenger('lock',a,{lockMs:a.lockMs});e.say('清道夫：落点已锁定，离开橙红范围。');e.log('scavenger-locked',{castId:a.id,x:a.x,y:a.y,lockMs:a.lockMs,width:a.width});
    }
   }
   if(a.stage==='warning'||a.stage==='falling'){
    const surface=surfaceBelow(s,a.x,a.fallTop);a.surface=surface;a.y=surface?.y??a.y;a.contour=this.contourFor(a);
    const preview=surface&&{...surface,x:a.x,width:a.width,offset:surface.rect?a.x-surface.rect[0]:0},span=preview&&surfaceSpan(s,preview);
    a.cue?.update(now,span,Math.max(0,a.stage==='warning'?(a.warningMs-now+a.at+t.fall)/1000:(t.fall-now+a.releasedAt)/1000));
    this.label.setText(a.stage==='warning'?'清道夫 · 呼叫电流支援':'清道夫 · 电流落下');
   }
   if(a.stage==='warning'){
    if(a.lockedAt!==undefined&&now-a.lockedAt>=a.lockMs){a.stage='falling';a.phase='falling';a.releasedAt=now;this.emitScavenger('fall',a);e.log('scavenger-released',{castId:a.id,x:a.x,y:a.y});e.sound('destruction_fire_clean');}
   }else if(a.stage==='falling'){
    if(now-a.releasedAt>=t.fall){
     // Resolve first live surface along the falling ray, not a stale crate position.
     const surface=surfaceBelow(s,a.x,a.fallTop);
     a.cue?.destroy();a.cue=null;a.flare?.destroy();a.flare=null;
     if(surface){
      const field={...surface,id:a.id,x:a.x,width:a.width,learningStrength:a.learningStrength,bossSnapshot:{...a.bossSnapshot},origin:{...a.origin},startedAt:now,offset:surface.rect?a.x-surface.rect[0]:0,until:now+t.duration,nextTick:now+250,sprites:[]};
      const span=surfaceSpan(s,field);if(!a.externalVfx&&!s.scavengerPresentation)for(let x=span.left;x<=span.right;x+=100)field.sprites.push(this.spark(x,span.y(x)-20).setScale(25/12).setDepth(451));this.fields.push(field);
      this.emitScavenger('impact',field);this.emitScavenger('field-start',field,{spreadMs:300});
      notifyBossAttack(s,{source:'boss',castId:a.id,attackId:'scavenger-impact',geometry:{type:'rect',rect:[a.x-150,surface.y-90,300,102]}});
      if(!a.externalVfx&&!s.scavengerPresentation){const burst=s.add.sprite(a.x,surface.y-28,'pathbreaker_energy',16).setScale(25/6).setDepth(452).play('scavenger_burst');this.beams.push({sprites:[burst],until:now+450});}e.sound('destruction_fire_clean');
      const p=s.player.body;if(p.right>=a.x-150&&p.left<=a.x+150&&p.bottom>=surface.y-90&&p.top<=surface.y+12&&!s.playerController.blinkAbility.isBlinking)e.hurt('清道夫冲击',{amount:150,castId:a.id,cap:450});
      if(e.result||this.action!==a)return true;
      e.log('scavenger-impact',{castId:a.id,x:a.x,y:surface.y,duration:t.duration});
     }else{this.emitScavenger('cancel',a,{reason:'no-surface'});e.damage.clearCast(a.id);e.log('scavenger-miss',{castId:a.id});}
     a.stage='recover';a.phase='recover';a.recoverAt=now;
    }
   }else if(now-a.recoverAt>=t.recover)this.finish();
  }else{
   if(a.stage==='warning'){
    const r=a.ray;this.warning.lineStyle(4,0xff557b,.8).lineBetween(r.x,r.y,r.x+r.dx*r.range,r.y+r.dy*r.range);
    if(now-a.lockAt>=t.warning){
     const sprites=[];for(let d=0;d<r.range;d+=56)sprites.push(this.spark(r.x+r.dx*d,r.y+r.dy*d,0xffa5e5).setRotation(Math.atan2(r.dy,r.dx)));
     this.beams.push({sprites,until:now+180});
     notifyBossAttack(s,{source:'boss',castId:a.id,attackId:`piercing-${a.shots}`,geometry:{type:'line',x1:r.x,y1:r.y,x2:r.x+r.dx*r.range,y2:r.y+r.dy*r.range,radius:t.width/2}});
     if(beamHitsBody(r,s.player.body,t.width)&&!s.playerController.blinkAbility.isBlinking)e.hurt('穿刺强光',{amount:180,castId:a.id,cap:540});
     e.log('piercing-fired',{castId:a.id,index:a.shots,ray:{...r}});e.sound('destruction_fire_clean');a.shots++;a.stage=a.shots<3?'gap':'recover';a.recoverAt=now;
    }
   }else if(a.stage==='gap'&&now-a.recoverAt>=t.gap)this.lockRay(a);
   else if(a.stage==='recover'&&now-a.recoverAt>=t.recover)this.finish();
  }
  return true;
 }
 finish(){const a=this.action;if(!a)return;a.cue?.destroy();this.e.log('skill-ended',{attack:a.kind,castId:a.id});if(a.kind==='piercing')this.e.damage.clearCast(a.id);this.action=null;this.warning.clear();this.label.setVisible(false);this.label.setDepth?.(55);this.s.boss.play('blue_idle_anim',true);this.e.nextAttack=this.e.clock+9000;}
 cancel(reason){
  const a=this.action;
  if(a?.stage==='falling'&&reason!=='inspection'&&reason!=='encounter ended'){this.e.log('skill-release-retained',{attack:a.kind,castId:a.id,reason});return;}
  if(a){if(a.kind==='scavenger')this.emitScavenger('cancel',a,{reason});a.cue?.destroy();a.flare?.destroy();if(!this.fields.some(f=>f.id===a.id))this.e.damage.clearCast(a.id);this.e.log('skill-cancelled',{attack:a.kind,castId:a.id,reason});}
  this.action=null;this.warning.clear();this.label.setVisible(false);this.e.nextAttack=Math.max(this.e.nextAttack,this.e.clock+1200);
  if(reason==='inspection'||reason==='encounter ended')this.clear(reason);
 }
 clear(reason='shutdown'){if(this.action?.kind==='scavenger')this.emitScavenger('cancel',this.action,{reason});this.action?.cue?.destroy();this.action?.flare?.destroy();this.action=null;for(const f of this.fields){this.emitScavenger('field-end',f,{reason});f.sprites.forEach(s=>s.destroy());this.e.damage?.clearCast(f.id);}for(const b of this.beams)b.sprites.forEach(s=>s.destroy());this.fields=[];this.beams=[];this.warning.clear();this.label.setVisible(false);}
}
