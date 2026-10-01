import assert from 'node:assert/strict';
import FullPortDamage from '../src/Systems/full-port/FullPortDamage.js';
import FullPortSkills, { beamHitsBody, surfaceBelow, surfaceSpan } from '../src/Systems/full-port/FullPortSkills.js';

let passed = 0;
function check(name, test) {
    try { test(); passed++; console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name}`); throw error; }
}
const body = (x,y,w=34,h=70) => ({x,y,left:x,top:y,right:x+w,bottom:y+h});
const scene = (rects=[],stairs=[],bDone=false) => ({arena:{allRects:rects},layout:{stairs},facilities:{bDone,returnUnlocked:bDone}});

check('locked horizontal ray hits initial position and misses after player leaves line', () => {
    const ray = Object.freeze({x:0,y:100,dx:1,dy:0,range:1000});
    assert.equal(beamHitsBody(ray,body(400,65)),true);
    assert.equal(beamHitsBody(ray,body(400,150)),false);
    assert.equal(beamHitsBody(ray,body(-100,65)),false);
    assert.equal(beamHitsBody(ray,body(1100,65)),false);
});
check('vertical and diagonal rays intersect bodies in both directions', () => {
    assert.equal(beamHitsBody({x:100,y:0,dx:0,dy:1,range:500},body(90,200)),true);
    assert.equal(beamHitsBody({x:100,y:0,dx:0,dy:1,range:100},body(90,200)),false);
    const d = Math.SQRT1_2;
    assert.equal(beamHitsBody({x:0,y:0,dx:d,dy:d,range:1000},body(400,400)),true);
    assert.equal(beamHitsBody({x:700,y:700,dx:-d,dy:-d,range:1000},body(400,400)),true);
    assert.equal(beamHitsBody({x:0,y:0,dx:d,dy:d,range:1000},body(400,100)),false);
});
check('beam width participates in collision at the boundary', () => {
    const ray={x:0,y:100,dx:1,dy:0,range:1000};
    assert.equal(beamHitsBody(ray,body(400,124),48),true);
    assert.equal(beamHitsBody(ray,body(400,124.1),48),false);
});
check('first falling surface blocks lower surfaces independent of list order', () => {
    const ground=[0,500,1000,40],crate=[100,200,300,100],roof=[100,50,300,20];
    const s=scene([ground,crate,roof]);
    assert.equal(surfaceBelow(s,200,100).rect,crate);
    assert.equal(surfaceBelow(s,450,100).rect,ground);
    assert.equal(surfaceBelow(s,200,550),null);
    assert.equal(surfaceBelow(s,200,0).rect,roof);
});
check('electrified crate field follows live movement and ends when geometry removed', () => {
    const crate=[100,200,300,100],s=scene([crate]);
    const field={rect:crate,offset:150};
    assert.deepEqual([surfaceSpan(s,field).left,surfaceSpan(s,field).right,surfaceSpan(s,field).y(200)],[100,400,200]);
    crate[0]+=500;crate[1]+=120;
    const moved=surfaceSpan(s,field);
    assert.deepEqual([moved.left,moved.right,moved.y(750)],[600,900,320]);
    s.arena.allRects=[];
    assert.equal(surfaceSpan(s,field),null);
});
check('surface identity does not attach a stale field to a replacement crate', () => {
    const old=[100,200,300,100],s=scene([[...old]]);
    assert.equal(surfaceSpan(s,{rect:old,offset:150}),null);
});
check('ramp height interpolates in either orientation, unlocked only by an opened B route', () => {
    const ramp={x1:100,y1:500,x2:500,y2:100,requiresB:true};
    const s=scene([], [ramp]);
    assert.equal(surfaceBelow(s,200,0),null);
    s.facilities.bDone=true;
    assert.equal(surfaceBelow(s,200,0),null,'B completed during berserk must not create a new route');
    assert.equal(surfaceSpan(s,{ramp,x:200}),null,'B-powered turret is independent from route availability');
    s.facilities.returnUnlocked=true;
    assert.equal(surfaceBelow(s,200,0).y,400);
    const field={ramp,x:200};
    assert.equal(surfaceSpan(s,field).y(300),300);
    const reverse={x1:500,y1:100,x2:100,y2:500};
    const sr=scene([], [reverse]);
    assert.equal(surfaceBelow(sr,200,0).y,400);
    s.facilities.bDone=false;
    s.facilities.returnUnlocked=false;
    assert.equal(surfaceSpan(s,field),null);
});
check('nearest ramp blocks floor below; removed ramp stops field', () => {
    const ramp={x1:0,y1:400,x2:400,y2:200},s=scene([[0,500,1000,30]],[ramp]);
    assert.equal(surfaceBelow(s,200,0).ramp,ramp);
    assert.equal(surfaceBelow(s,200,0).y,300);
    s.layout.stairs=[];
    assert.equal(surfaceSpan(s,{ramp,x:200}),null);
});
check('field spans stop at physical edges and max 900 world units', () => {
    const platform=[0,500,3000,30],s=scene([platform]);
    let span=surfaceSpan(s,{rect:platform,offset:1500});
    assert.deepEqual([span.left,span.right],[1050,1950]);
    span=surfaceSpan(s,{rect:platform,offset:50});
    assert.deepEqual([span.left,span.right],[0,500]);
    const ramp={x1:3000,y1:0,x2:0,y2:500};
    s.layout.stairs=[ramp];
    span=surfaceSpan(s,{ramp,x:2950});
    assert.deepEqual([span.left,span.right],[2500,3000]);
});


function harness() {
    const rect=[0,200,900,100];
    const damage=new FullPortDamage(), hits=[];
    const e={clock:0,stunUntil:0,nextAttack:0,result:null,damage,log(){},hurt(source,options){hits.push(options);return damage.take(options,this.clock);}};
    const s=scene([rect]);
    s.player={body:{...body(100,130),center:{x:117,y:165},velocity:{y:0}}};
    s.playerController={directionalDash:{isDashing:false},blinkAbility:{isBlinking:false}};
    const skills=Object.assign(Object.create(FullPortSkills.prototype),{s,e,fields:[],beams:[],action:null,traceMovement(){},warning:{clear(){}},label:{setVisible(){}}});
    return {skills,rect,damage,hits,e,s};
}
check('actual tick applies all 24 DOT ticks under jitter and clears finished cast', () => {
    const {skills,rect,damage,hits,e}=harness();
    damage.take({amount:150,castId:'electric',cap:450},0);
    skills.fields.push({rect,id:'electric',offset:100,startedAt:0,until:6000,nextTick:250,sprites:[]});
    let at=0,index=0;
    const jitter=[16,33,27,50,19];
    while(at<6020){at+=jitter[index++%jitter.length];e.clock=at;skills.tick();}
    assert.equal(hits.length,24);
    assert.equal(damage.hp,1550);
    assert.equal(skills.fields.length,0);
    assert.equal(damage.casts.size,0);
});
check('actual tick skips Dash and Blink immunity without deferred damage', () => {
    const {skills,rect,damage,hits,e,s}=harness();
    skills.fields.push({rect,id:'electric',offset:100,startedAt:0,until:1000,nextTick:250,sprites:[]});
    s.playerController.directionalDash.isDashing=true;e.clock=250;skills.tick();
    s.playerController.directionalDash.isDashing=false;s.playerController.blinkAbility.isBlinking=true;e.clock=500;skills.tick();
    s.playerController.blinkAbility.isBlinking=false;e.clock=750;skills.tick();
    e.clock=1000;skills.tick();
    assert.equal(hits.length,2);
    assert.equal(damage.hp,1975);
});
check('actual tick never damages after support removal', () => {
    const {skills,rect,hits,e,s}=harness();
    skills.fields.push({rect,id:'electric',offset:100,startedAt:0,until:6000,nextTick:250,sprites:[]});
    s.arena.allRects=[];e.clock=250;skills.tick();
    assert.equal(hits.length,0);
    assert.equal(skills.fields.length,0);
});
check('released fall survives environment interruption but inspection cleans it up', () => {
    const {skills}=harness();let destroyed=0;
    const action={kind:'scavenger',id:'released',stage:'falling',flare:{destroy(){destroyed++;}}};
    skills.action=action;skills.cancel('environment hit');
    assert.equal(skills.action,action);
    assert.equal(destroyed,0);
    skills.cancel('inspection');
    assert.equal(skills.action,null);
    assert.equal(destroyed,1);
});
check('released fall continues during stun through actual tick', () => {
    const {skills,e}=harness();let advanced=0;
    skills.action={stage:'falling'};skills.update=()=>{advanced++;};
    e.clock=100;e.stunUntil=1000;skills.tick();
    assert.equal(advanced,1);
});
console.log(`PASS FullPortSkills: ${passed} scenarios`);
