import { cunningPhase } from './CunningTuning.js';
import { REGIONS } from '../full-port/FullPortLayout.js';
// Compatibility calls native entry points. Never rewrites actor positions,
// action targets, columns, warning durations, nextAttack or cooldown slots.
export default class NativeCunningAdapter {
  constructor(scene,{coreAdapter=null,phaseOverride=null,tuning}={}) {
    this.s=scene;this.e=scene.encounter;this.p=this.e.pressure;
    this.core=coreAdapter??scene.bossCore??this.e.bossAPI??null;this.phaseOverride=phaseOverride;this.tuning=tuning;this.legacySetupActor=null;
  }
  now(){return this.e.clock;}
  phase(){return this.core?.getBossCombatPhase?.()??this.phaseOverride?.()??cunningPhase(this.e.energy,this.tuning);}
  region(){const b=this.s.player.body;return (this.s.layout.regions??REGIONS).find(r=>{const [x,y,w,h]=r.bounds;return b.center.x>=x&&b.center.x<x+w&&b.bottom>=y&&b.bottom<=y+h+3;})?.id??(this.p.shaftJet.inRegion()?'west':null);}
  profile(){
    const profile=this.core?.getBossPlayerProfile?.();
    if(profile?.escapeDirection)return profile.escapeDirection;
    if(this.core?.playerProfile){
      const actual=this.core.playerProfile(),escape=actual?.escape;
      if(actual?.destroyed||escape?.status!=='known')return {left:0,right:0,source:'core-unknown'};
      return {left:escape.directions?.left?.effectiveSamples??0,right:escape.directions?.right?.effectiveSamples??0,source:'core-observed-threats'};
    }
    const m=this.e.learning?.memory;
    return {left:(m?.score?.('action:move-left')??0)+(m?.score?.('action:dash-left')??0),
      right:(m?.score?.('action:move-right')??0)+(m?.score?.('action:dash-right')??0),source:'observed-native-memory'};
  }
  geometry(){
    const b=this.s.boss.body,p=this.s.player.body;
    return {bossX:b.center.x,playerX:p.center.x,playerY:p.bottom,distance:Math.hypot(p.center.x-b.center.x,p.center.y-b.center.y),feetGap:Math.abs(p.bottom-b.bottom)};
  }
  inactive(){return !!(this.s.inspection||this.e.result||!this.e.energy.canAttack||this.s.encounter!==this.e);}
  paused(){return !!(this.s.overviewOpen||this.s.exporting||this.s.clocks?.worldPaused);}
  persistentBusy(){
    const p=this.p,f=this.s.facilities;
    return !!(p.skills.fields.length||p.barrier.barrier||p.airspace.occupied()||p.overpressure.occupied()||
      f?.beams?.length||f?.shots?.length||f?.turrets?.some(t=>t.model.owner==='boss'||t.model.state==='linking'));
  }
  canSelect(){return !this.inactive()&&!this.paused()&&this.e.clock>=this.e.stunUntil&&this.e.clock>=this.e.nextAttack&&
    this.e.clock>=(this.e.parryGraceUntil??0)&&this.e.canBossAttack()&&!this.p.busy()&&!this.persistentBusy();}
  canSetup(direction){
    const g=this.geometry();
    return this.canSelect()&&this.region()==='west'&&this.e.clock>=this.p.nextScare&&
      this.e.clock>=(this.p.meleeSafeUntil??0)&&g.distance>270&&g.distance<850&&g.feetGap<140&&
      Math.sign(g.playerX-g.bossX)===direction&&this.p.clearLine(this.s.boss.body.center,this.s.player.body.center)&&this.p.shaftJet.choose();
  }
  canSpring(){return this.canSelect()&&this.region()==='west'&&this.p.shaftJet.choose();}
  cast(skill,target,sequenceId,intent='shaft-herding'){
    if(this.core?.castBossSkill)return this.core.castBossSkill({skill,target,intent,sequenceId});
    if(this.core?.requestSkill){
      const request={skill,requestId:sequenceId+'-'+skill};
      if(['scare','shaftJet'].includes(skill))request.target=target;
      const response=this.core.requestSkill(request);if(!response?.accepted)return response;
      const action=skill==='scare'?(this.p.rush?.action??this.p.action):this.p[skill]?.action??this.p.arsenal?.action;
      const columns=skill==='shaftJet'&&Array.isArray(action?.columns)?action.columns.map(c=>({...c})):null;
      let lockedTarget=null;
      if(skill==='scare'&&Number.isFinite(action?.targetX)&&Number.isFinite(action?.targetY))lockedTarget={x:action.targetX,y:action.targetY};
      if(columns?.length&&columns.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.bottomY)))lockedTarget={x:(Math.min(...columns.map(c=>c.x))+Math.max(...columns.map(c=>c.x)))/2,y:columns[0].bottomY};
      return {...response,aimBase:response.target?{...response.target}:null,actionAt:action?.at??this.now(),lockedTarget,lockedColumns:columns,
        warningMs:action?.warningMs??null,mode:'core-guarded-request'};
    }
    const accepted=skill==='scare'?this.p.start('scare'):skill==='shaftJet'?this.p.shaftJet.start():false;
    if(!accepted)return {accepted:false,reason:'native-rejected'};
    const action=skill==='scare'?this.p.action:this.p.shaftJet.action;
    if(skill==='scare')this.legacySetupActor=action;
    const columns=skill==='shaftJet'&&Array.isArray(action?.columns)?action.columns.map(c=>({...c})):null;
    let lockedTarget=skill==='scare'&&Number.isFinite(action?.x)&&Number.isFinite(action?.y)?{x:action.x,y:action.y}:null;
    if(columns?.length&&columns.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.bottomY)))lockedTarget={x:(Math.min(...columns.map(c=>c.x))+Math.max(...columns.map(c=>c.x)))/2,y:columns[0].bottomY};
    return {accepted:true,castId:action?.id??action?.castId??null,
      actionAt:action.at,warningMs:action.warningMs??900,
      lockedTarget,lockedColumns:columns,
      mode:'legacy-current-position'};
  }
  matchesSetupEvent(q,data){return q.mode==='legacy-current-position'&&q.setupCastId===null&&data.castId==null&&data.attack==='scare'&&this.p.action===this.legacySetupActor&&this.legacySetupActor?.kind==='scare'&&this.legacySetupActor.at===q.setupAt;}
  destroy(){this.legacySetupActor=null;}
  advance(skill,delta){return skill==='scare'?this.p.updateAction(delta):this.p.shaftJet.update(delta);}
}