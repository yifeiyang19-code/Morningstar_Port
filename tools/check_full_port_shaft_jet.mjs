import { pressureFixture } from './pressure-fixture.mjs';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import FullPortShaftJet,{SHAFT_JET_TUNING as T,shaftJetHits} from '../src/Systems/full-port/FullPortShaftJet.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import FullPortStatusEffects from '../src/Systems/full-port/FullPortStatusEffects.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
import FullPortSkills from '../src/Systems/full-port/FullPortSkills.js';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import FullPortFacilities from '../src/Systems/full-port/FullPortFacilities.js';
import PlayerMovement from '../src/PlayerAbilities/PlayerMovement.js';
import { advanceLift, pushLiftToTop } from '../src/Systems/full-port/LiftMotion.js';
import { FLOORS,REGIONS } from '../src/Systems/full-port/regions/shared.js';

let passed=0;
const check=(name,fn)=>{try{fn();passed++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name);throw e;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
function display(){let p;return p=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(o,k){return k in o?o[k]:(...args)=>{o[k+'Args']=args;return p;};}});}
const body=(x=700,y=FLOORS['1F']-70)=>({x,y,left:x,top:y,right:x+34,bottom:y+70,width:34,height:70,center:{x:x+17,y:y+35},setVelocity(){}});
function setup(){
 const logs=[],events=[],hits=[],lifts=[],allocations=[],emitter=new EventEmitter();
 const s={player:{body:body()},boss:Object.assign(display(),{body:body(1300)}),bossTraversal:{fx:display(),cue:display(),tickPresentation(){}},
  playerController:{blinkAbility:{isBlinking:false,interrupt(){}},directionalDash:{isDashing:false,interrupt(){}}},
  arena:{allRects:[[0,FLOORS['4F'],3232,180],[0,FLOORS['3F'],3232,180]]},
  facilities:{lifts,beams:[],turrets:[],pushLiftByJet(l){if(l.ys&&!pushLiftToTop(l))return false;l.pushes=(l.pushes||0)+1;return true;}},
  add:{graphics(){throw Error('Code-drawn warning is forbidden');},sprite(){throw Error('Old pathbreaker arc artwork is forbidden');},text(){const o=display();allocations.push(o);return o;}},events:emitter};
 const e={scene:s,clock:20000,nextAttack:0,result:null,visible:true,damage:new FullPortDamage(),canBossAttack(){return this.visible;},log(kind,data){logs.push({kind,at:this.clock,...data});},sound(){},say(){},
  hurt(source,args){const amount=this.damage.take(args,this.clock);hits.push({at:this.clock,source,...args,amount});return amount;}};
 for(const name of ['warning','erupt','front','sustain','hit','burn','lift','end'])emitter.on('shaft-jet-'+name,data=>events.push({name,at:e.clock,data}));
 e.statuses=new FullPortStatusEffects(e);
 const owner={e,scene:s,skills:{action:null,beams:[]}},skill=new FullPortShaftJet(owner);
 return {s,e,owner,skill,logs,events,hits,allocations};
}
function advance(q,ms,{skill=true,step=25}={}){
 const end=q.e.clock+ms;
 while(q.e.clock<end){const dt=Math.min(step,end-q.e.clock);q.e.clock+=dt;q.e.statuses.update(dt,q.e.clock);if(skill&&q.skill.action&&!q.e.result)q.skill.update();}
}
function fire(q){advance(q,q.skill.action.warningMs);assert.equal(q.skill.action.stage,'active');}
function frontArrival(c,y){const progress=Math.max(0,Math.min(1,(c.bottomY-y)/(c.bottomY-c.topY)));return T.riseMs*(1-(1-progress)**(1/T.risePower));}
function reach(q,b=q.s.player.body){const a=q.skill.action,c=a.columns[0],arrival=a.releasedAt+frontArrival(c,b.bottom)+1;advance(q,Math.max(0,arrival-q.e.clock));}
const named=(q,name)=>q.events.filter(e=>e.name===name);
const keys=(data,expected)=>assert.deepEqual(Object.keys(data).sort(),[...expected].sort());
function emptyGap(q){const [a,b]=[...q.skill.action.columns].sort((a,b)=>a.x-b.x);return body((a.x+b.x)/2-17,q.s.player.body.top);}
function lift(id,x,y){
 const crown=id==='crown',stops=crown?['T','5F','4F','3F']:['5F','4F','3F','2F','1F','G'];
 y??=FLOORS[crown?'3F':'1F'];
 return {id,rule:crown?'crown':'west',x,w:480,y,scale:480/591,stops,ys:stops.map(k=>FLOORS[k]),target:null,at:stops.findIndex(k=>FLOORS[k]===y),phase:'idle',door:0,moving:false,passenger:false};
}

// The 2026-10-02 v2 brief replaces the old single full-height yellow frame,
// instantaneous300 damage and borrowed pathbreaker-energy assertions.
check('normal pressure selector starts eligible regional jet',()=>{
 let starts=0;const p=pressureFixture({support:{action:null,bombs:[],bullets:[]},prediction:{action:null,projectile:null},magnetic:{action:null,choose:()=>false},shaftJet:{action:null,choose:()=>true,start(){starts++;return true;},update:()=>true},barrier:{action:null,barrier:null},skills:{action:null,fields:[]},action:null,arsenal:{action:null},e:{clock:10,nextAttack:0,stunUntil:0,action:null}});
 assert.equal(FullPortPressure.prototype.update.call(p,16),true);assert.equal(starts,1);
});
check('piercing also refuses selection and direct start while jet exists',()=>{
 const skill={e:{clock:100,canBossAttack:()=>true},s:{facilities:{turrets:[],beams:[]}},owner:{shaftJet:{action:{stage:'warning'}}},ready:{piercing:0,scavenger:Infinity},action:null,fields:[]};
 assert.equal(FullPortSkills.prototype.choose.call(skill),null);assert.equal(FullPortSkills.prototype.start.call(skill,'piercing'),false);
});
check('recommended v2 values retain1800 base warning,700 recovery and30s cooldown',()=>{
 assert(Object.isFrozen(T));assert.deepEqual({...T},{warning:1800,minWarning:1000,recover:700,cooldown:30000,initialDelay:14000,rest:1200,width:180,count:3,minCount:2,maxCount:4,spacing:375,minLayers:1.5,maxLayers:4,riseMs:90,risePower:3,sustain:1200,fade:400,firstDamage:100,cap:300,burnDps:50,burnDuration:4000,burnInterval:250,slowAmount:.5,slowDuration:2000,learningSamples:8,responseSamples:6});
});
check('warning exposes three independent differently tall columns without code lines or borrowed arc art',()=>{
 const q=setup();assert(q.skill.start());const a=q.skill.action;
 assert.equal(a.columns.length,3);assert.equal(a.warningMs,1800);assert.equal(q.skill.fx,undefined);assert.equal(q.allocations.length,1);
 assert.equal(q.skill.label.setDepthArgs[0],452);assert.match(q.skill.label.setTextArgs[0],/1.8 秒/);
 assert.equal(new Set(a.columns.map(c=>c.topY)).size,3);assert.equal(new Set(a.columns.map(c=>c.id)).size,3);
 assert(a.columns.every(c=>c.width===180&&c.frontY===c.bottomY&&c.stage==='warning'));
 advance(q,a.warningMs-1);assert.equal(q.e.damage.hp,2000);assert.equal(q.skill.action.stage,'warning');assert.equal(named(q,'hit').length,0);assert.equal(named(q,'erupt').length,0);
});
check('positions lock at warning start and lateral gaps stay large enough for the real34-wide player',()=>{
 const q=setup();q.skill.start();const a=q.skill.action,before=a.columns.map(c=>({...c}));
 const sorted=[...a.columns].sort((a,b)=>a.x-b.x);for(let i=1;i<sorted.length;i++){const distance=sorted[i].x-sorted[i-1].x;assert(distance>=300&&distance<=450);assert(distance-T.width>q.s.player.body.width);}
 q.s.player.body=emptyGap(q);fire(q);reach(q);assert.equal(q.e.damage.hp,2000);
 assert.deepEqual(a.columns.map(({x,width,topY,bottomY,id})=>({x,width,topY,bottomY,id})),before.map(({x,width,topY,bottomY,id})=>({x,width,topY,bottomY,id})));
});
check('edge layouts preserve column count, safe gaps and the whole footprint inside the west boundary',()=>{
 const [left,,width]=REGIONS.find(r=>r.id==='west').bounds;
 for(const x of [left,left+width-34]){const q=setup();q.s.player.body=body(x);q.skill.start();const columns=q.skill.action.columns;
  assert.equal(columns.length,3);assert(columns.every(c=>c.x-c.width/2>=left&&c.x+c.width/2<=left+width));
  const sorted=[...columns].sort((a,b)=>a.x-b.x);for(let i=1;i<sorted.length;i++)assert(sorted[i].x-sorted[i-1].x-T.width>=120);
 }
});
check('learning selects2–4 columns and shortens warnings to1000ms without leaving recommended bounds',()=>{
 const count=[];for(const samples of [0,1,2,4,6,8,50]){const q=setup();q.e.learning={advance(){},predict(){return {effectiveSamples:samples};},memory:{score(){return 0;}}};q.skill.start();const a=q.skill.action;
  assert(a.columns.length>=2&&a.columns.length<=4);assert(a.warningMs>=1000&&a.warningMs<=1800);count.push(a.columns.length);
  if(samples===0)assert.equal(a.columns.length,3);if(samples>=8){assert.equal(a.columns.length,4);assert.equal(a.warningMs,1000);}
 }
 assert(count.includes(2)&&count.includes(3)&&count.includes(4));
 const q=setup();q.e.learning={advance(){},predict(){return {effectiveSamples:0};},memory:{score(k){return k==='action:dash-left'?6:0;}}};q.skill.start();assert.equal(q.skill.action.columns.length,4);assert.equal(q.skill.action.warningMs,1000);
});
check('height and exact floor-top origins follow shifted sharedFLOORS without embedded coordinates',()=>{
 const saved={...FLOORS};try{
  const ground=saved.G+96;
  for(const [i,key]of ['G','1F','2F','3F','4F','5F'].entries())FLOORS[key]=ground-i*1024;
  FLOORS.T=ground-6*1024;FLOORS.B1=ground+1024;FLOORS.B2=ground+2048;
  const q=setup();q.skill.start();const c=q.skill.action.columns;
  assert(c.every(c=>c.bottomY===FLOORS.G));assert.equal(c[0].bottomY-c[0].topY,4*1024);
  assert(c.every(c=>c.bottomY-c.topY>=1.5*1024&&c.bottomY-c.topY<=4*1024));assert.equal(new Set(c.map(c=>c.topY)).size,3);
  q.s.player.body=emptyGap(q);fire(q);advance(q,33);
  for(const column of c){const height=column.bottomY-column.topY;close((column.bottomY-column.frontY)/height,1-(1-33/90)**3);assert.equal(column.topAt,q.skill.action.releasedAt+90);}
  advance(q,57);assert(c.every(c=>c.frontY===c.topY&&c.stage==='sustain'));
  for(const event of named(q,'erupt')){const column=c.find(c=>c.id===event.data.columnId);close(event.data.riseSpeed,(column.bottomY-column.topY)*1000/90);}
 }finally{Object.assign(FLOORS,saved);}
});
check('warning and presentation snapshots copy geometry and cannot mutate authoritative columns',()=>{
 const q=setup();q.skill.start();const a=q.skill.action,snapshot=q.skill.presentationState(),warning=named(q,'warning')[0].data;
 keys(warning,['castId','columns','warningMs']);assert.equal(warning.castId,a.id);assert.equal(warning.warningMs,a.warningMs);
 for(const c of warning.columns)keys(c,['id','x','width','bottomY','topY']);
 const original={...a.columns[0]};snapshot.columns[0].x=-999;snapshot.columns[0].frontY=-999;snapshot.columns.push({});warning.columns[0].x=-555;warning.columns.pop();
 assert.deepEqual(a.columns[0],original);assert.equal(a.columns.length,3);assert.notEqual(snapshot.columns,a.columns);assert.notEqual(warning.columns,a.columns);
});
check('standing and airborne locks expose the exact nextFLOORS top in every warning column without a slab-depth offset',()=>{
 for(const [floor,next]of [['G','B1'],['1F','G'],['2F','1F'],['3F','2F'],['4F','3F'],['5F','4F']])for(const airborne of [0,200]){
  const q=setup();q.s.player.body=body(700,FLOORS[floor]-airborne-70);assert(q.skill.start());
  const columns=q.skill.action.columns,warning=named(q,'warning')[0].data;
  assert(columns.every(c=>c.bottomY===FLOORS[next]&&c.frontY===FLOORS[next]),'Origin is exactly the next floor top, without the former40-unit offset');
  assert(warning.columns.every(c=>c.bottomY===FLOORS[next]),'VFX nozzle receives the same origin for every locked column');
  assert.deepEqual(warning.columns.map(c=>c.bottomY),columns.map(c=>c.bottomY));
 }
});
check('optional target locks only the requested column center and floor without moving the real player',()=>{
 const q=setup(),player=q.s.player.body,before=JSON.stringify(player),target={x:1600,y:FLOORS['3F']};
 assert(q.skill.start({target}));const columns=q.skill.action.columns,locked=columns.map(c=>({...c}));
 assert.equal(columns[0].x,target.x);assert(columns.every(c=>c.bottomY===FLOORS['2F']));assert.equal(q.s.player.body,player);assert.equal(JSON.stringify(player),before);
 target.x=2500;target.y=FLOORS.G;assert.deepEqual(columns,locked,'A caller cannot move locked columns after start');
 assert.deepEqual(named(q,'warning')[0].data.columns,locked.map(({id,x,width,bottomY,topY})=>({id,x,width,bottomY,topY})));
});
check('invalid and out-of-region targets reject without events, movement or consuming cooldown',()=>{
 const [x,y,w,h]=REGIONS.find(r=>r.id==='west').bounds;
 for(const target of [null,{},false,{x:NaN,y:FLOORS.G},{x:700,y:Infinity},{x:x-1,y:FLOORS.G},{x:x+w,y:FLOORS.G},{x:700,y:y-1},{x:700,y:y+h+4}]){
  const q=setup(),before=JSON.stringify(q.s.player.body),ready=q.skill.readyAt;assert.equal(q.skill.start({target}),false);
  assert.equal(q.skill.action,null);assert.equal(q.skill.serial,0);assert.equal(q.skill.readyAt,ready);assert.equal(q.events.length,0);assert.equal(JSON.stringify(q.s.player.body),before);
 }
});
check('optional target cannot bypass actual player region, visibility, penetrating exclusivity or cooldown',()=>{
 const target={x:1600,y:FLOORS['3F']};
 for(const mode of ['player-outside','offscreen','penetrating','cooldown','active']){
  const q=setup();if(mode==='player-outside')q.s.player.body=body(3500);if(mode==='offscreen')q.e.visible=false;if(mode==='penetrating')q.owner.skills.action={kind:'piercing'};if(mode==='cooldown')q.skill.readyAt=q.e.clock+1;if(mode==='active')assert(q.skill.start());
  const action=q.skill.action,ready=q.skill.readyAt;assert.equal(q.skill.start({target}),false,mode);assert.equal(q.skill.action,action);assert.equal(q.skill.readyAt,ready);
 }
});
check('the fast eased front advances continuously and a higher player is not hit before arrival',()=>{
 const q=setup();q.skill.start();fire(q);const a=q.skill.action,c=a.columns[0];q.s.player.body=body(c.x-17,FLOORS['3F']-70);
 const travel=frontArrival(c,q.s.player.body.bottom),height=c.bottomY-c.topY;
 advance(q,travel-1);close(c.frontY,c.bottomY-height*(1-(1-(q.e.clock-a.releasedAt)/90)**3));assert.equal(q.e.damage.hp,2000);assert.equal(named(q,'hit').length,0);
 advance(q,2);assert.equal(q.e.damage.hp,1900);assert.equal(named(q,'hit').length,1);assert(c.frontY<q.s.player.body.bottom);
});
check('short and long columns start at their bottoms, reach about75percent at33ms and both reach the top at90ms',()=>{
 const q=setup();q.skill.start();q.s.player.body=emptyGap(q);fire(q);const a=q.skill.action,columns=[...a.columns].sort((a,b)=>(a.bottomY-a.topY)-(b.bottomY-b.topY)),short=columns[0],long=columns.at(-1);
 assert(long.bottomY-long.topY>short.bottomY-short.topY);assert(a.columns.every(c=>c.frontY===c.bottomY&&c.stage==='rise'&&c.topAt===a.releasedAt+90));
 advance(q,16,{step:16});
 for(const c of [short,long]){const progress=(c.bottomY-c.frontY)/(c.bottomY-c.topY);close(progress,1-(1-16/90)**3);assert(progress>0&&progress<1,'First rendered frame must rise without teleporting to the top');assert.equal(c.stage,'rise');}
 advance(q,17,{step:17});
 for(const c of [short,long]){const progress=(c.bottomY-c.frontY)/(c.bottomY-c.topY);close(progress,1-(1-33/90)**3);assert(progress>.74&&progress<.76);assert.equal(c.stage,'rise');}
 advance(q,56);assert(a.columns.every(c=>c.frontY>c.topY&&c.stage==='rise'));advance(q,1);assert(a.columns.every(c=>c.frontY===c.topY&&c.stage==='sustain'));
 assert.equal(named(q,'sustain').length,3);const snapshot=q.skill.presentationState();assert.deepEqual(snapshot.columns,a.columns);assert(snapshot.columns.every(c=>c.riseMs===90&&c.risePower===3));snapshot.columns[0].frontY=Infinity;snapshot.columns[0].riseMs=999;assert.equal(a.columns[0].frontY,a.columns[0].topY);assert.equal(a.columns[0].riseMs,90);
 for(const event of named(q,'erupt')){const c=a.columns.find(c=>c.id===event.data.columnId);close(event.data.riseSpeed,(c.bottomY-c.topY)*1000/90);}
});
check('solid floors never block an arrived column or mutate player, floor and other-object collision data',()=>{
 const q=setup();q.skill.start();const rects=[...q.s.arena.allRects],before=JSON.stringify(rects);q.s.player.body=body(700,FLOORS['3F']-70);const player={...q.s.player.body};
 fire(q);reach(q);assert.equal(q.e.damage.hp,1900);assert.equal(JSON.stringify(q.s.arena.allRects),before);assert(q.s.arena.allRects.every((r,i)=>r===rects[i]));assert.deepEqual(q.s.player.body,player);
});
check('every differently tall column reaches its top at90ms and sustains for1200ms before a400ms non-damaging fade',()=>{
 const q=setup();q.skill.start();fire(q);q.s.player.body=emptyGap(q);const a=q.skill.action;
 const sorted=[...a.columns].sort((a,b)=>(a.bottomY-a.topY)-(b.bottomY-b.topY)),short=sorted[0],long=sorted.at(-1);
 assert.equal(short.topAt,long.topAt);advance(q,short.topAt-q.e.clock);assert.equal(short.stage,'sustain');assert.equal(short.frontY,short.topY);assert.equal(long.stage,'sustain');assert.equal(long.frontY,long.topY);
 assert.equal(named(q,'sustain').filter(e=>e.data.columnId===short.id).length,1);
 advance(q,T.sustain-1);assert.equal(short.stage,'sustain');q.s.player.body=body(short.x-17,FLOORS['1F']-70);advance(q,1);
 assert.equal(short.stage,'fade');assert.equal(q.e.damage.hp,2000);assert.equal(named(q,'hit').length,0);
 advance(q,T.fade-1);assert.equal(short.stage,'fade');advance(q,1);assert.equal(short.stage,'done');
});
check('a frame that crosses the90ms top still enters sustain and retains contact through the final active millisecond',()=>{
 const q=setup();q.skill.start();q.s.player.body=emptyGap(q);fire(q);const a=q.skill.action,c=a.columns[0];
 advance(q,120,{step:120});assert(a.columns.every(c=>c.stage==='sustain'&&c.frontY===c.topY));assert.equal(named(q,'sustain').length,3);assert.equal(q.e.damage.hp,2000);
 assert.equal(c.topAt,a.releasedAt+90);advance(q,c.topAt+T.sustain-1-q.e.clock);assert(a.columns.every(c=>c.stage==='sustain'));
 q.s.player.body=body(c.x-17,c.topY+5);q.skill.update();assert.equal(q.e.damage.hp,1900);assert.equal(named(q,'hit').length,1);assert(q.e.statuses.regenBlocked);
 advance(q,1);assert(a.columns.every(c=>c.stage==='fade'));const damage=q.hits.length;q.e.statuses.destroy('test-isolate-contact');q.skill.update();assert.equal(q.hits.length,damage,'Fade must never add contact damage');
});
check('coarse frame updates cannot shorten the1200ms sustain or turn its last frame into harmless fade',()=>{
 const q=setup();q.skill.start();q.s.player.body=emptyGap(q);fire(q);const a=q.skill.action,c=a.columns[0];
 advance(q,T.riseMs+T.sustain-1,{step:T.riseMs+T.sustain-1});assert.equal(c.stage,'sustain');assert.equal(c.frontY,c.topY);assert.equal(named(q,'sustain').length,3);
 q.s.player.body=body(c.x-17,c.topY+5);q.skill.update();assert.equal(q.e.damage.hp,1900);assert.equal(named(q,'hit').length,1);
 advance(q,1);assert.equal(c.stage,'fade');assert.equal(named(q,'sustain').length,3);
});
check('late entry during sustain applies first100 damage once and refreshes burn and slow on reentry',()=>{
 const q=setup();q.skill.start();fire(q);const a=q.skill.action,c=a.columns[0];q.s.player.body=emptyGap(q);advance(q,c.topAt-q.e.clock+10);
 q.s.player.body=body(c.x-17,FLOORS['1F']-70);q.skill.update();assert.equal(q.e.damage.hp,1900);assert(a.hit);
 const burn=q.e.statuses.burns.get(a.id),initial=burn.until,slow=q.e.statuses.slows.get(a.id).until;assert.equal(burn.until-q.e.clock,4000);
 q.s.player.body=emptyGap(q);advance(q,100);q.s.player.body=body(c.x-17,FLOORS['1F']-70);q.skill.update();
 assert(burn.until>initial);assert(q.e.statuses.slows.get(a.id).until>slow);assert.equal(named(q,'hit').length,1);assert.equal(q.hits.filter(h=>!h.dot&&h.amount>0).length,1);assert.equal(named(q,'burn').filter(e=>e.data.state==='start').length,1);
});
check('first100 plus sixteen250ms burn ticks equals300 and all pillars share one cap',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);const a=q.skill.action,hitAt=q.e.clock;q.s.player.body=emptyGap(q);
 advance(q,249);assert.equal(q.e.damage.hp,1900);advance(q,1);assert.equal(q.e.damage.hp,1887.5);
 advance(q,3750);assert.equal(q.e.damage.hp,1700);const burns=q.hits.filter(h=>h.dot&&h.amount>0);
 assert.equal(burns.length,16);assert(burns.every((h,i)=>h.at>=hitAt+(i+1)*250&&h.amount===12.5&&h.castId===a.id&&h.cap===300));
 assert.equal(named(q,'hit').length,1);assert.equal(q.e.statuses.regenBlocked,false);
});
check('staying in or crossing multiple columns refreshes durations without repeating first damage or exceeding300',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);const a=q.skill.action;
 advance(q,300);q.s.player.body=body(a.columns[1].x-17,FLOORS['1F']-70);advance(q,300);q.s.player.body=body(a.columns[2].x-17,FLOORS['1F']-70);advance(q,300);
 q.s.player.body=emptyGap(q);advance(q,6000);assert.equal(q.e.damage.hp,1700);assert.equal(q.hits.filter(h=>!h.dot&&h.amount>0).length,1);assert.equal(named(q,'hit').length,1);assert.equal(q.e.damage.casts.size,0);
});
check('natural regeneration is disabled for the actual burn and resumes on the next production frame after expiry',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);q.s.player.body=emptyGap(q);q.skill.cancel('environment hit');q.e.energy={update(){return [];}};q.e.handleEnergyEvents=()=>{};q.e.energyView={update(){q.e.result='test-stop-after-health';}};
 const frame=()=>{q.e.result=null;FullPortEncounter.prototype.update.call(q.e,50);q.e.result=null;};
 for(let i=0;i<80;i++)frame();assert.equal(q.e.damage.hp,1700);assert.equal(q.e.statuses.regenBlocked,false);frame();close(q.e.damage.hp,1700.05);
});
check('movement returns from50percent slow over2s without changing jump, Dash or Blink state',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);q.s.player.body=emptyGap(q);
 const movement=Object.create(PlayerMovement.prototype);movement.scene={encounter:q.e};movement.config={runSpeed:600,jumpPower:-540,doubleJumpPower:-480};const config={...movement.config};
 const before=structuredClone({body:q.s.player.body.center,dash:q.s.playerController.directionalDash.isDashing,blink:q.s.playerController.blinkAbility.isBlinking});
 close(q.e.statuses.movementMultiplier,.5);assert.equal(movement.walkSpeed,300);advance(q,1000);close(q.e.statuses.movementMultiplier,.75);assert.equal(movement.walkSpeed,450);advance(q,1000);close(q.e.statuses.movementMultiplier,1);assert.equal(movement.walkSpeed,600);assert.deepEqual(movement.config,config);
 assert.deepEqual({body:q.s.player.body.center,dash:q.s.playerController.directionalDash.isDashing,blink:q.s.playerController.blinkAbility.isBlinking},before);
});
check('Dash traverses a reached column without damage or statuses and contact starts only after Dash ends',()=>{
 const q=setup();q.skill.start();q.s.playerController.directionalDash.isDashing=true;fire(q);reach(q);advance(q,100);
 assert.equal(q.e.damage.hp,2000);assert.equal(q.e.statuses.burns.size,0);assert.equal(q.e.statuses.slows.size,0);assert.equal(named(q,'hit').length,0);
 q.s.playerController.directionalDash.isDashing=false;q.skill.update();assert.equal(q.e.damage.hp,1900);assert.equal(named(q,'hit').length,1);
});
check('Blink avoids active contact and ending Blink does not create duplicate first hits',()=>{
 const q=setup();q.skill.start();q.s.playerController.blinkAbility.isBlinking=true;fire(q);reach(q);assert.equal(q.e.damage.hp,2000);assert(!q.e.statuses.regenBlocked);
 q.s.playerController.blinkAbility.isBlinking=false;q.skill.update();assert.equal(q.e.damage.hp,1900);advance(q,50);assert.equal(named(q,'hit').length,1);
});
check('zero actual damage emits no hit or burn and an immune player can first contact later',()=>{
 const q=setup();q.skill.start();fire(q);q.e.damage.invulnerableUntil=q.e.clock+500;reach(q);assert.equal(q.e.damage.hp,2000);assert.equal(named(q,'hit').length,0);assert.equal(named(q,'burn').length,0);assert.equal(q.skill.action.hit,false);
 advance(q,501-(q.e.clock-q.skill.action.releasedAt));assert.equal(q.e.damage.hp,1900);assert.equal(named(q,'hit').length,1);assert(q.e.statuses.regenBlocked);
});
check('region exit cancels warning and active and never refreshes the30s cooldown',()=>{
 for(const active of [false,true]){const q=setup();q.skill.start();if(active)fire(q);const ready=q.skill.readyAt;q.s.player.body=body(3500);q.skill.update();assert.equal(q.skill.action,null);q.s.player.body=body();assert.equal(q.skill.start(),false);assert.equal(q.skill.readyAt,ready);assert.equal(named(q,'end').length,1);assert.equal(named(q,'end')[0].data.reason,'cancel');}
});
check('outside view rejects start and cancels warning before any release',()=>{
 const q=setup();q.e.visible=false;assert.equal(q.skill.start(),false);q.e.visible=true;q.skill.start();q.e.visible=false;advance(q,T.warning);assert.equal(q.skill.action,null);assert.equal(q.e.damage.hp,2000);assert.equal(named(q,'erupt').length,0);
});
check('piercing action, residual beam and turret ownership/link all exclude cast',()=>{
 for(const mode of ['piercing','beam','turretbeam','boss','linking']){const q=setup();if(mode==='piercing')q.owner.skills.action={kind:'piercing'};else if(mode==='beam')q.owner.skills.beams.push({});else if(mode==='turretbeam')q.s.facilities.beams.push({});else q.s.facilities.turrets.push({model:{owner:mode,state:mode}});assert.equal(q.skill.start(),false,mode);}
});
check('late competing penetrating attack cancels warning without release',()=>{
 const q=setup();q.skill.start();q.owner.skills.beams.push({});advance(q,T.warning);assert.equal(q.e.damage.hp,2000);assert.equal(q.skill.action,null);assert.equal(named(q,'erupt').length,0);
});
check('only reached intersecting lifts are pushed once and highest destinations use live sharedFLOORS',()=>{
 const q=setup(),west=lift('west',400),crown=lift('crown',2770);q.s.facilities.lifts.push(west,crown);q.skill.start();fire(q);assert.equal(west.pushes,undefined);
 reach(q);advance(q,100);assert.equal(west.pushes,1);assert.equal(crown.pushes,undefined);assert.equal(west.stops[west.target],'5F');assert.equal(west.ys[west.target],FLOORS['5F']);assert.equal(west.y,FLOORS['1F']);
 for(let i=0;i<180;i++)advanceLift(west,.05);assert.equal(west.y,FLOORS['5F']);assert.equal(west.moving,false);
 const r=setup();r.s.player.body=body(2790,FLOORS['3F']-70);const l=lift('crown',2770);r.s.facilities.lifts.push(l);r.skill.start();fire(r);reach(r);assert.equal(l.stops[l.target],'T');assert.equal(l.ys[l.target],FLOORS.T);
 assert.equal(named(q,'lift').length,1);assert.equal(named(r,'lift').length,1);
});
check('shifted sharedFLOORS and reordered lift stops preserve90ms fronts and the actual highest destination',()=>{
 const saved={...FLOORS};try{
  const ground=saved.G+96;
  for(const [i,key]of ['G','1F','2F','3F','4F','5F'].entries())FLOORS[key]=ground-i*1024;
  FLOORS.T=ground-6*1024;FLOORS.B1=ground+1024;FLOORS.B2=ground+2048;
  for(const id of ['west','crown']){const q=setup(),l=lift(id,400);l.stops.reverse();l.ys.reverse();l.at=l.stops.findIndex(k=>FLOORS[k]===l.y);q.s.player.body=body(700,FLOORS[id==='crown'?'3F':'1F']-70);q.s.facilities.lifts.push(l);q.skill.start();fire(q);const initial=l.y;
   assert.equal(l.pushes,undefined);advance(q,90);const highest=Math.min(...l.ys),stop=l.stops[l.ys.indexOf(highest)];assert.equal(l.ys[l.target],highest);assert.equal(l.stops[l.target],stop);assert.equal(named(q,'lift')[0].data.targetStop,stop);assert.equal(l.y,initial,'The jet must not teleport a lift');assert.equal(l.pushes,1);
   for(let i=0;i<180;i++)advanceLift(l,.05);assert.equal(l.y,highest);assert.equal(l.moving,false);assert.equal(stop,id==='crown'?'T':'5F');
  }
 }finally{Object.assign(FLOORS,saved);}
});
check('one lift intersecting multiple columns is pushed once per cast',()=>{
 const q=setup(),l=lift('west',160);l.w=1100;l.scale=l.w/591;q.s.facilities.lifts.push(l);q.skill.start();fire(q);reach(q);advance(q,600);
 assert.equal(l.pushes,1);assert.equal(named(q,'lift').length,1);
});
check('actual lift boarding/protection resolves before same-frame player contact and cancels damage',()=>{
 const q=setup(),l=lift('west',400);q.s.facilities.lifts.push(l);q.s.facilities.s=q.s;q.s.facilities.e=q.e;
 q.s.facilities.pushLiftByJet=function(l){return FullPortFacilities.prototype.pushLiftByJet.call(this,l);};q.skill.start();fire(q);reach(q);
 assert.equal(q.s.facilities.playerLift,l);assert(q.s.playerLiftInvulnerable);assert.equal(q.e.damage.hp,2000);assert.equal(named(q,'hit').length,0);assert.equal(q.e.statuses.burns.size,0);
});
check('recovery700ms and complete end release geometry while a burn tail retains its shared budget',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);const a=q.skill.action;q.s.player.body=emptyGap(q);
 const end=Math.max(...a.columns.map(c=>c.topAt))+T.sustain+T.fade;advance(q,end-q.e.clock);assert.equal(a.stage,'recover');assert.equal(q.skill.action,a);advance(q,T.recover-1);assert.equal(q.skill.action,a);advance(q,1);assert.equal(q.skill.action,null);
 assert.equal(named(q,'end')[0].data.reason,'complete');assert.equal(q.skill.label.setVisibleArgs[0],false);assert(q.e.statuses.hasCast(a.id));assert(q.e.damage.casts.has(a.id));advance(q,5000);
 assert.equal(q.e.damage.hp,1700);assert.equal(q.e.damage.casts.size,0);assert.equal(q.e.statuses.burns.size,0);
});
check('environment cancellation retains any live burn budget and cannot deal more than300 afterward',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);const a=q.skill.action,ready=q.skill.readyAt;
 q.skill.cancel('environment hit');assert.equal(q.skill.action,null);assert.equal(q.skill.readyAt,ready);assert(q.e.statuses.hasCast(a.id));assert.equal(q.e.damage.casts.get(a.id).total,100);
 advance(q,6000);assert.equal(q.e.damage.hp,1700);assert.equal(q.e.damage.casts.size,0);assert.equal(named(q,'end').length,1);
});
check('cancel without burn clears budget and warning never releases old energy art',()=>{
 const q=setup();q.skill.start();const ready=q.skill.readyAt;q.skill.cancel('environment hit');q.skill.cancel('environment hit');assert.equal(q.skill.action,null);assert.equal(q.skill.readyAt,ready);assert.equal(q.e.damage.casts.size,0);assert.equal(named(q,'erupt').length,0);assert.equal(named(q,'end').length,1);assert(!q.logs.some(l=>l.kind==='shaft-jet-fired'));
});
check('paused world clock freezes columns, DOT, slow decay and event lifetimes',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);q.s.player.body=emptyGap(q);const before=q.skill.presentationState(),hp=q.e.damage.hp,slow=q.e.statuses.movementMultiplier,burn={...q.e.statuses.burns.values().next().value};
 for(let i=0;i<100;i++){q.e.statuses.update(50,q.e.clock);q.skill.update();}
 assert.deepEqual(q.skill.presentationState(),before);assert.equal(q.e.damage.hp,hp);assert.equal(q.e.statuses.movementMultiplier,slow);assert.deepEqual(q.e.statuses.burns.values().next().value,burn);
});
check('all eight scene events preserve exactv2 fields, cast IDs and actual first damage',()=>{
 const q=setup();q.s.facilities.lifts.push(lift('west',400));q.skill.start();fire(q);reach(q);const a=q.skill.action;q.s.player.body=emptyGap(q);advance(q,8000);
 const expected={warning:['castId','columns','warningMs'],erupt:['castId','columnId','riseSpeed'],front:['castId','columnId','frontY'],sustain:['castId','columnId','durationMs'],hit:['castId','columnId','x','y','amount'],burn:['castId','state','durationMs'],lift:['castId','liftId','targetStop'],end:['castId','reason']};
 for(const [name,fields]of Object.entries(expected)){assert(named(q,name).length,'Missing '+name);for(const event of named(q,name)){keys(event.data,fields);assert.equal(event.data.castId,a.id);}}
 assert.equal(named(q,'erupt').length,3);assert.equal(named(q,'sustain').length,3);assert.equal(named(q,'hit').length,1);assert.equal(named(q,'hit')[0].data.amount,100);
 assert.deepEqual(named(q,'burn').map(e=>e.data.state),['start','end']);assert.equal(named(q,'burn')[0].data.durationMs,4000);assert.equal(named(q,'burn')[1].data.durationMs,0);
 const names=q.events.map(e=>e.name);assert(names.indexOf('warning')<names.indexOf('erupt'));assert(names.indexOf('erupt')<names.indexOf('hit'));assert(names.indexOf('lift')<names.indexOf('hit'));
});
check('fatal first hit reentrant cancellation emits hit before one end without rebuilding burn or leaking budget',()=>{
 const q=setup();q.e.damage.hp=50;q.e.hurt=function(source,args){const amount=this.damage.take(args,this.clock);q.hits.push({source,...args,amount});this.result='defeat';q.skill.cancel('encounter ended');this.statuses.destroy('death');q.skill.cancel('encounter ended');return amount;};
 q.skill.start();fire(q);reach(q);assert.equal(q.e.damage.hp,0);assert.equal(q.skill.action,null);assert.equal(named(q,'hit').length,1);assert.equal(named(q,'hit')[0].data.amount,50);assert.equal(named(q,'end').length,1);assert.equal(named(q,'burn').length,0);
 const names=q.events.map(e=>e.name);assert(names.indexOf('hit')<names.indexOf('end'));assert.equal(q.e.damage.casts.size,0);assert.equal(q.e.statuses.burns.size,0);q.s.events.emit('shutdown');assert.equal(named(q,'end').length,1);
});
check('fatal burn and retry/shutdown stop delayed damage, clear statuses and emit one terminal per cast',()=>{
 for(const fatal of [false,true]){const q=setup();q.skill.start();fire(q);reach(q);const a=q.skill.action;
  if(fatal){q.e.damage.hp=5;const hurt=q.e.hurt;q.e.hurt=function(source,args){const amount=hurt.call(this,source,args);if(this.damage.hp<=0){this.result='defeat';q.skill.cancel('encounter ended');this.statuses.destroy('death');}return amount;};advance(q,250);assert.equal(q.e.damage.hp,0);}
  else q.s.events.emit('shutdown');
  q.s.events.emit('shutdown');q.skill.cancel('shutdown');assert.equal(q.skill.action,null);assert.equal(q.e.damage.casts.size,0);assert.equal(q.e.statuses.burns.size,0);assert.equal(q.e.statuses.slows.size,0);assert.equal(named(q,'end').filter(e=>e.data.castId===a.id).length,1);assert.equal(q.s.events.listenerCount('player-status-burn'),0);
  const damage=q.hits.length;advance(q,10000);assert.equal(q.hits.length,damage);
 }
});
check('consecutive casts use unique IDs and completed burns cannot delete a later active budget',()=>{
 const q=setup();q.skill.start();fire(q);reach(q);const first=q.skill.action.id;q.skill.cancel('environment hit');advance(q,5000);assert.equal(q.e.damage.casts.size,0);
 q.e.clock=q.skill.readyAt;q.skill.start();const second=q.skill.action.id;assert.notEqual(first,second);fire(q);reach(q);assert(q.e.damage.casts.has(second));assert(!q.e.damage.casts.has(first));
});
check('collision uses the reached front with open-edge contact and ignores warning-only future height',()=>{
 const c={x:700,width:180,bottomY:FLOORS.G,topY:FLOORS['4F'],frontY:FLOORS['1F']};
 assert(!shaftJetHits(c,body(700,FLOORS['2F']-70)));assert(shaftJetHits(c,body(700,FLOORS['1F']-30)));assert(!shaftJetHits(c,body(700-90-34,FLOORS['1F'])));
});

console.log('PASS full-port shaft jet v2: '+passed+' scenarios; browser traversal and visual approval remain separate');
