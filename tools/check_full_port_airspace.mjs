import { pressureFixture } from './pressure-fixture.mjs';
import assert from 'node:assert/strict';
import FullPortAirspace,{AIRSPACE_TUNING as T,airspacePlacement} from '../src/Systems/full-port/FullPortAirspace.js';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import {buildFullPort} from '../src/Systems/full-port/FullPortLayout.js';
import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';
import FullPortEncounter from '../src/Systems/full-port/FullPortEncounter.js';
let passed=0;
const check=(name,fn)=>{try{fn();passed++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name);throw e;}};
function display(){let p;return p=new Proxy({destroyed:false,destroy(){this.destroyed=true;}},{get(o,k){return k in o?o[k]:(...args)=>{o[k+'Args']=args;return p;};}});}
const body=(x=31000,y=6272)=>({x:x-17,y:y-70,width:34,height:70,bottom:y,center:{x,y:y-35}});
function setup(){const logs=[],shutdown={},floor=[29000,6272,3300,64];
 const s={player:{body:body()},boss:display(),bossTraversal:{fx:display()},playerController:{config:{runSpeed:380},blinkAbility:{isBlinking:false}},arena:{allRects:[floor]},layout:{stairs:[],lifts:[]},add:{graphics:display,text:display,sprite:display},events:{once(k,fn){shutdown[k]=fn;}}};
 const e={clock:20000,nextAttack:0,visible:true,damage:new FullPortDamage(),canBossAttack(){return this.visible;},log(kind,data){logs.push({kind,...data});},sound(){},say(){},hurt(source,args){return this.damage.take(args,this.clock);}};
 const owner={e,scene:s,skills:{action:null,fields:[]},barrier:{action:null,barrier:null}},skill=new FullPortAirspace(owner);return {s,e,owner,skill,logs,shutdown,floor};}
const advance=(q,ms)=>{q.e.clock+=ms;q.skill.update();q.skill.tick();};
check('actual right tower ground supports proven retreat',()=>{const q=setup(),d=buildFullPort();q.s.layout=d;q.s.arena.allRects=[...d.solids,...d.platforms.filter(r=>!r.requiresB)].map(r=>[r.x,r.y,r.w,r.h]);assert(airspacePlacement(q.s));});
check('narrow unsupported floor refuses deployment',()=>{const q=setup();q.floor[2]=2100;assert.equal(q.skill.start(),false);});
check('blocked walking route or lift shaft refuses deployment',()=>{for(const mode of ['wall','lift','stair']){const q=setup();if(mode==='wall')q.s.arena.allRects.push([31200,6100,20,200]);if(mode==='lift')q.s.layout.lifts.push({x:31200,w:440});if(mode==='stair')q.s.layout.stairs.push({x1:30900,x2:31500,y1:6272,y2:5600});assert.equal(q.skill.start(),false,mode);}});
check('slow movement refuses countdown without sufficient travel time',()=>{const q=setup();q.s.playerController.config.runSpeed=50;assert.equal(q.skill.start(),false);});
check('outside right tower or view cannot cast',()=>{const q=setup();q.s.player.body=body(20000);assert.equal(q.skill.start(),false);q.s.player.body=body();q.e.visible=false;assert.equal(q.skill.start(),false);});
check('view lost exactly at arm deadline cancels before hazard tick can arm',()=>{const q=setup();q.skill.start();q.e.clock+=T.reveal;q.e.visible=false;q.skill.tick();assert.equal(q.skill.action,null);assert.equal(q.skill.mines.length,0);assert(!q.logs.some(l=>l.kind==='airspace-armed'));});
check('other persistent hazards reject manual start',()=>{for(const kind of ['field','scavenger','barrier','barrierWarning','gravity']){const q=setup();if(kind==='field')q.owner.skills.fields.push({});if(kind==='scavenger')q.owner.skills.action={kind:'scavenger'};if(kind==='barrier')q.owner.barrier.barrier={};if(kind==='barrierWarning')q.owner.barrier.action={};if(kind==='gravity')q.owner.action={kind:'gravity'};assert.equal(q.skill.start(),false,kind);}});
check('reveal uses animated originals above overlays without physical geometry',()=>{const q=setup();assert(q.skill.start());assert(q.skill.occupied());assert.equal(q.skill.mines.length,3);assert.equal(q.s.arena.allRects.length,1);assert(q.skill.mines.every(m=>m.stage==='revealed'&&m.sprite.playArgs[0]==='purge_bomb_spin_anim'&&m.sprite.setDepthArgs[0]===451));advance(q,1199);assert(q.skill.mines.every(m=>m.stage==='revealed'));assert.equal(q.e.damage.hp,2000);});
check('arming is staged at 1200, 1700, 2200ms; contact has no damage',()=>{const q=setup();q.skill.start();advance(q,1200);assert.deepEqual(q.skill.mines.map(m=>m.stage),['armed','revealed','revealed']);advance(q,500);assert.deepEqual(q.skill.mines.map(m=>m.stage),['armed','triggered','revealed']);advance(q,500);assert.deepEqual(q.skill.mines.map(m=>m.stage),['armed','triggered','armed']);assert.equal(q.skill.action,null);assert.equal(q.e.damage.hp,2000);assert(q.skill.occupied());});
check('entering armed warning circle starts full 2500ms countdown',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,2200);assert(q.skill.mines.every(m=>m.stage==='armed'));q.s.player.body=body(31000);q.skill.tick();const m=q.skill.mines[1];assert.equal(m.explodeAt,q.e.clock+2500);advance(q,2499);assert.equal(q.e.damage.hp,2000);advance(q,1);assert.equal(q.e.damage.hp,1800);});
check('fixed explosions do not track ordinary horizontal escape',()=>{const q=setup();q.skill.start();advance(q,1700);const m=q.skill.mines[1],x=m.x;q.s.player.body=body(31550);advance(q,2500);assert.equal(x,31000);assert.equal(q.e.damage.hp,2000);});
check('successive mines deal 200 each with shared 600 cast cap',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,2200);const id=q.skill.cast.id;for(const m of [...q.skill.mines]){q.s.player.body=body(m.x);q.skill.tick();advance(q,2500);}assert.equal(q.e.damage.hp,1400);assert.equal(q.logs.filter(l=>l.kind==='airspace-exploded').length,3);assert.equal(q.e.damage.casts.has(id),false);});
check('Blink prevents burst damage',()=>{const q=setup();q.skill.start();advance(q,1700);q.s.playerController.blinkAbility.isBlinking=true;advance(q,2500);assert.equal(q.e.damage.hp,2000);});
check('floor cover blocks a nearby burst from hitting below it',()=>{const q=setup();q.skill.start();advance(q,1700);q.s.player.body=body(31000,6380);advance(q,2500);assert(q.logs.some(l=>l.kind==='airspace-exploded'));assert.equal(q.e.damage.hp,2000);});
check('trigger before lifetime expiry retains full countdown',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,13699);q.s.player.body=body(31000);q.skill.tick();assert.equal(q.skill.mines.find(m=>m.index===1).stage,'triggered');advance(q,2499);assert.equal(q.e.damage.hp,2000);advance(q,1);assert.equal(q.e.damage.hp,1800);});
check('entry after expiry cannot resurrect an expired mine',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,2200);q.s.player.body=body(31000);advance(q,12000);assert.equal(q.skill.mines.length,0);assert.equal(q.e.damage.hp,2000);});
check('moving the support even slightly revokes the fixed deployment',()=>{const q=setup();q.skill.start();advance(q,1700);q.floor[1]+=2;q.skill.tick();assert.equal(q.skill.mines.length,0);});
check('unsafe airborne entry disarms mine instead of trapping',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,2200);q.s.player.body=body(31000,6072);q.skill.tick();assert(!q.skill.mines.some(m=>m.index===1));assert(q.logs.some(l=>l.reason==='unsafe-entry'));});
check('destroyed floor and new wall revoke hazards even during countdown',()=>{for(const mode of ['floor','wall']){const q=setup();q.skill.start();advance(q,1700);if(mode==='floor')q.s.arena.allRects=[];else q.s.arena.allRects.push([31200,6170,20,102]);q.skill.tick();assert.equal(q.skill.mines.length,0);assert.equal(q.skill.action,null);assert.equal(q.e.damage.hp,2000);}});
check('region exit cancels future arming but released fixed explosion resolves',()=>{const q=setup();q.skill.start();advance(q,1700);const ready=q.skill.readyAt;q.s.player.body=body(28000);q.skill.tick();assert.equal(q.skill.mines.length,1);assert.equal(q.skill.mines[0].stage,'triggered');advance(q,2500);assert.equal(q.skill.mines.length,0);assert(q.logs.some(l=>l.kind==='airspace-exploded'));q.s.player.body=body();assert.equal(q.skill.start(),false);assert.equal(q.skill.readyAt,ready);});
check('ordinary stagger stops pending batches, keeps released mines',()=>{const q=setup();q.skill.start();advance(q,1700);q.skill.cancel('environment hit');assert.deepEqual(q.skill.mines.map(m=>m.stage),['armed','triggered']);assert.equal(q.skill.action,null);});
check('console EMP interrupt preserves already-placed revealed, armed and triggered mines',()=>{
 const q=setup();q.skill.start();advance(q,1700);const mines=[...q.skill.mines],readyAt=q.skill.readyAt,cast=q.skill.cast;
 Object.assign(q.e,{scene:q.s,energy:{canAttack:true},learning:{recordWeaponHit(){}},pressure:{cancel:reason=>q.skill.cancel(reason)}});q.s.bossTraversal.cancelApproach=()=>{};
 assert.equal(FullPortEncounter.prototype.interruptBoss.call(q.e,'console-emp',3000,{playerAttack:true}),true);
 assert.deepEqual(q.skill.mines,mines);assert.equal(q.skill.cast,cast);assert.equal(q.skill.readyAt,readyAt);assert.equal(q.skill.action,null);
 assert(mines.every(m=>!m.sprite.destroyed));assert.deepEqual(mines.map(m=>m.stage),['armed','triggered','revealed']);assert.equal(q.e.stunUntil,q.e.clock+3000);
 q.e.clock+=500;q.skill.tick();assert.equal(mines[2].stage,'armed','Retained revealed mine arms on its original deadline');
});
check('untriggered mines expire and release persistent slot',()=>{const q=setup();q.skill.start();q.s.player.body=body(31550);advance(q,2200);advance(q,12000);assert.equal(q.skill.occupied(),false);assert.equal(q.skill.cast,null);});
check('restart and encounter end destroy sprites and budgets immediately',()=>{for(const reason of ['restart','encounter ended','shutdown']){const q=setup();q.skill.start();const sprites=q.skill.mines.map(m=>m.sprite);q.skill.cancel(reason);assert.equal(q.skill.occupied(),false);assert.equal(q.e.damage.casts.size,0);assert(sprites.every(s=>s.destroyed));}});
check('persistent mines exclude another blockade but allow a direct attack',()=>{
 let direct=0;const p=pressureFixture({e:{clock:40000,nextAttack:0,stunUntil:0},action:null,arsenal:{action:null},support:{action:null,bombs:[],bullets:[],choose:()=> 'drones',start(){direct++;return true;},update:()=>true},prediction:{choose:()=>false},barrier:{barrier:null,choose(){throw Error('second blockade selected');}},skills:{fields:[],choose:()=> 'scavenger',start(){throw Error('second field started');}},airspace:{occupied:()=>true,choose:()=>false},nextGravity:0});
 assert.equal(FullPortPressure.prototype.update.call(p,16),true);assert.equal(direct,1);assert.equal(p.nextGravity,40500);assert.equal(FullPortPressure.prototype.start.call(p,'gravity'),false);
});
check('shutdown audit remains safe after actors and camera are destroyed',()=>{
 const e={clock:10,traceCombat:true,scene:{},logs:[],audit:[]};FullPortEncounter.prototype.log.call(e,'airspace-ended',{reason:'shutdown'});
 assert.equal(e.audit[0].view.inside,false);assert.equal(e.audit[0].view.zoom,null);
});
console.log(`PASS full-port airspace: ${passed} scenarios`);
