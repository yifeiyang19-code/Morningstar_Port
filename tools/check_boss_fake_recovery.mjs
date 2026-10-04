// Pure contract checks only. No actual native presentation protocol or gameplay acceptance.
import assert from 'node:assert/strict';
import FakeRecoveryController from '../src/Systems/boss-ai/FakeRecovery.js';

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.stack); }
}
const body = (x, y = 1000, w = 34, h = 70) => ({left: x-w/2, right: x+w/2, top: y-h, feet: y, observed: true, source: 'physics', previewData: false});
const centre = b => ({x:(b.left+b.right)/2, y:b.feet});
function fixture() {
  const f = {time:1000, phase:'II', region:'west', inactive:false, paused:false, revision:7,
    capabilities:['fake-recovery-presentation','verified-pressure-release','guarded-melee-requests'],
    setupSkill:'shaftJet', meleeSkill:'slaughter', setupGate:true, springGate:true, fakeGate:true, cleared:false,
    accept:true, serial:0, casts:[], requests:[], finishes:[], events:[], activePresentation:null,
    player:body(0), boss:body(1000,1000,400,400),
    profile:{confirmed:true, observed:true, source:'observed-events', score:1, effectiveSamples:6},
    contextOverride:{}, protocolOverride:{}, setupOverride:{}, springOverride:{}, presentationOverride:{}, getterOverride:{},
    onCast:null, onPresentation:null, onFinish:null, onEvent:null,
    nativeTimers:Object.freeze({at:100, recoverAt:5500, nextAttack:8000, gravityMeleeGraceUntil:7500})};
  f.protocol = () => ({confirmed:true, source:'core-vfx-audio', protocolId:'actual-release-v1',
    trueRecoveryVisualId:'actual-pressure-release', trueRecoveryAudioId:'actual-pressure-audio',
    fakeRecoveryVisualId:'authorized-fake-presentation', fakeHasReleaseVisual:false, fakeHasReleaseAudio:false,
    worldClock:true, ...f.protocolOverride});
  f.adapter = {
    now:()=>f.time, phase:()=>f.phase, region:()=>f.region, inactive:()=>f.inactive, paused:()=>f.paused,
    capabilities:()=>f.capabilities,
    readPressureReleaseProtocol:()=>f.protocol(),
    readFakeRecoveryContext:()=>({confirmed:true, checkedAt:f.time, revision:f.revision, player:f.player, boss:f.boss,
      bossPlacement:{confirmed:true, revision:f.revision, checkedAt:f.time, supported:true, clear:true, visible:true},
      profile:f.profile, setupSkill:f.setupSkill, meleeSkill:f.meleeSkill,
      approach:f.controller?.current?.stage==='fake' ? {confirmed:true, physical:true, source:'physics-step', discontinuous:false,
        fromAt:f.controller.current.previousAt, toAt:f.time, from:{...f.controller.current.previousPlayer}, to:centre(f.player)} : null,
      ...f.contextOverride}),
    canStartSkill:skill=>skill===f.setupSkill ? f.setupGate : f.springGate,
    isCastCleared:()=>f.cleared,
    castSkill(request) {
      f.casts.push(structuredClone(request));
      if (!f.accept) return {accepted:false, reason:'native-gate'};
      const ack = {accepted:true, mode:'core-guarded-request', castId:request.skill+'-'+(++f.serial),
        warningMs:1800, normalWarningMs:1800, lockedTarget:{x:900,y:1000},
        ...(f.casts.length===1 ? f.setupOverride : f.springOverride)};
      f.onCast?.(request,ack); return ack;
    },
    canRequestFakeRecovery:()=>f.fakeGate,
    requestFakeRecovery(request) {
      f.requests.push(structuredClone(request));
      const ack={accepted:true, confirmed:true, source:'core-presentation', presentationId:'fake-'+f.requests.length,
        ...request, kind:'fake-recovery', hasReleaseVisual:false, hasReleaseAudio:false,
        at:f.time, expiresAt:f.time+5000, actorPoint:centre(f.boss), active:true, ...f.presentationOverride};
      f.activePresentation=ack; f.onPresentation?.(ack); return ack;
    },
    readFakeRecoveryPresentation:()=>f.activePresentation ? {...f.activePresentation, ...f.getterOverride} : null,
    finishFakeRecovery(request) {
      f.finishes.push({...request});
      if (f.activePresentation?.presentationId===request.presentationId) f.activePresentation.active=false;
      f.onFinish?.(request);
    }
  };
  f.controller=new FakeRecoveryController(f.adapter,{emit:(kind,data)=>{f.events.push({kind,...data}); f.onEvent?.(kind,data);}});
  f.start=(sequenceId='shared-main-1')=>f.controller.start({sequenceId,frequencyGranted:true});
  f.endSetup=()=>f.controller.observe(
    f.setupSkill==='shaftJet'?'shaft-jet-ended':f.setupSkill==='magnetic'?'magnetic-ended':f.setupSkill==='scare'?'rush-end':'arsenal-ended',
    {castId:f.controller.current.setupCastId,attack:f.setupSkill,reason:'complete'});
  f.fake=()=>{assert(f.start().started); assert(f.endSetup()); f.cleared=true; assert(f.controller.update());};
  f.move=(x=300,dt=16)=>{f.time+=dt; f.player=body(x); return f.controller.update();};
  f.spring=()=>{f.fake(); assert(f.move());};
  f.endSpring=(reason='complete')=>f.controller.observe(f.meleeSkill==='scare'?'rush-end':'arsenal-ended',
    {castId:f.controller.current.springCastId,attack:f.meleeSkill,reason});
  return f;
}

check('missing native interfaces remain blocked before any ordinary skill is consumed',()=>{
  for (const method of ['requestFakeRecovery','readFakeRecoveryPresentation','finishFakeRecovery','canRequestFakeRecovery','isCastCleared','canStartSkill','castSkill']) {
    const f=fixture(); delete f.adapter[method];
    assert.equal(f.start().reason,'fake-recovery-interface-unavailable',method); assert.equal(f.casts.length,0);
  }
  const f=fixture(); f.capabilities=[]; assert.equal(f.start().started,false); assert.equal(f.casts.length,0);
  assert.equal(new FakeRecoveryController({}).candidate().eligible,false);
});
check('true release art and sound plus a distinct fake visual require actual confirmed world-clock protocol',()=>{
  for (const field of [{confirmed:false},{source:'timing-guess'},{trueRecoveryVisualId:undefined},{trueRecoveryAudioId:undefined},
    {fakeRecoveryVisualId:'actual-pressure-release'},{fakeHasReleaseVisual:true},{fakeHasReleaseAudio:true},{worldClock:false}]) {
    const f=fixture(); f.protocolOverride=field;
    assert.equal(f.start().reason,'true-release-visual-audio-unverified',JSON.stringify(field));
    assert.equal(f.casts.length,0); assert.equal(f.requests.length,0);
  }
});
check('shared scheduler grant alone owns frequency and no private nextAt timer exists',()=>{
  const f=fixture(); assert(f.controller.candidate().eligible);
  assert.equal(f.controller.start({sequenceId:'s'}).reason,'shared-frequency-not-granted');
  assert.equal(f.controller.start({frequencyGranted:true}).consumed,false); assert.equal(f.casts.length,0);
  assert(f.start().started); assert.equal(f.casts[0].sequenceId,'shared-main-1');
  assert.equal(f.controller.snapshot().nextAt,undefined);
});
check('phase I, unknown phase, pause, inspection and unknown region block selection',()=>{
  for (const mode of ['I','unknown','paused','inactive','region']) {
    const f=fixture(); if (mode==='I'||mode==='unknown') f.phase=mode;
    if (mode==='paused') f.paused=true; if (mode==='inactive') f.inactive=true; if (mode==='region') f.region=null;
    assert.equal(f.start().started,false,mode); assert.equal(f.casts.length,0);
  }
});
check('observed profile score and minimum samples cannot come from guesses or preview',()=>{
  for (const field of [{confirmed:false},{observed:false},{source:'guessed-input'},{score:undefined},{score:.59},{score:1.1},{effectiveSamples:2.49}]) {
    const f=fixture(); Object.assign(f.profile,field);
    assert.equal(f.start().started,false,JSON.stringify(field)); assert.equal(f.casts.length,0);
  }
});
check('same-revision fresh physics bodies and full visible supported Boss space are required',()=>{
  for (const mode of ['stale','future','revision','unsupported','hidden','blocked','preview','source','body']) {
    const f=fixture();
    if (mode==='stale') f.contextOverride.checkedAt=f.time-251;
    if (mode==='future') f.contextOverride.checkedAt=f.time+1;
    if (mode==='revision') f.contextOverride.bossPlacement={confirmed:true,revision:8,checkedAt:f.time,supported:true,clear:true,visible:true};
    if (['unsupported','hidden','blocked'].includes(mode)) f.contextOverride.bossPlacement={confirmed:true,revision:7,checkedAt:f.time,
      supported:mode!=='unsupported',visible:mode!=='hidden',clear:mode!=='blocked'};
    if (mode==='preview') f.player.previewData=true; if (mode==='source') f.boss.source='inspection';
    if (mode==='body') f.boss.top=f.boss.feet;
    assert.equal(f.start().started,false,mode); assert.equal(f.casts.length,0);
  }
});
check('only original legal setup and melee names are selected through native guards',()=>{
  for (const fields of [{setupSkill:'invented-release'},{meleeSkill:'gravity'},{setupGate:false}]) {
    const f=fixture(); Object.assign(f,fields); assert.equal(f.start().started,false); assert.equal(f.casts.length,0);
  }
  const f=fixture(); assert(f.start().started);
  assert.deepEqual(f.casts[0],{skill:'shaftJet',intent:'fake-recovery',sequenceId:'shared-main-1'});
});
check('native refusal leaves singles available and accepted bad setup acknowledgements are never edited',()=>{
  const refused=fixture(); refused.accept=false;
  assert.deepEqual(refused.start(),{started:false,consumed:false,reason:'native-gate'});
  for (const ack of [{mode:'legacy'},{castId:undefined},{warningMs:1799},{normalWarningMs:0}]) {
    const f=fixture(); f.setupOverride=ack; const result=f.start();
    assert.equal(result.started,false); assert.equal(result.consumed,true); assert.equal(f.casts.length,1);
    assert.equal(f.controller.current,null); assert.equal(f.events.length,0);
  }
});
check('synchronous geometry changes leave an accepted setup as a single',()=>{
  const f=fixture(); f.onCast=()=>f.revision++;
  assert.equal(f.start().reason,'setup-context-changed'); assert.equal(f.casts.length,1); assert.equal(f.events.length,0);
});
check('warning, setup damage, elapsed time and another cast end do not prove full setup completion',()=>{
  const f=fixture(); f.start(); f.cleared=true; f.time+=1500;
  for (const [kind,data] of [['shaft-jet-warning',{castId:'shaftJet-1'}],['player-hit',{castId:'shaftJet-1',amount:300}],
    ['shaft-jet-ended',{castId:'other',reason:'complete'}]]) assert.equal(f.controller.observe(kind,data),false);
  assert.equal(f.controller.update(),false); assert.equal(f.requests.length,0); assert.equal(f.controller.current.hit,false);
});
check('actual setup completion, danger clearance and original presentation gate are independently mandatory',()=>{
  const f=fixture(); f.start(); assert(f.endSetup());
  assert.equal(f.controller.update(),false); assert.equal(f.requests.length,0);
  f.cleared=true; f.fakeGate=false; assert.equal(f.controller.update(),false);
  f.fakeGate=true; assert(f.controller.update()); assert.equal(f.requests.length,1); assert.equal(f.casts.length,1);
  assert.deepEqual(f.nativeTimers,{at:100,recoverAt:5500,nextAttack:8000,gravityMeleeGraceUntil:7500});
});
check('all four legal setup skills depend on their own complete actual end event',()=>{
  for (const skill of ['scare','shaftJet','magnetic','slaughter']) {
    const f=fixture(); f.setupSkill=skill; f.start(); assert(f.endSetup(),skill); f.cleared=true;
    assert(f.controller.update(),skill); assert.equal(f.requests[0].setupCastId,skill+'-1');
  }
});
check('actual fake acknowledgement alone emits delivered A-S-6 and carries no invented line text',()=>{
  const f=fixture(); f.start(); assert.equal(f.events.some(e=>e.lineId==='A-S-6'),false);
  f.endSetup(); f.cleared=true; assert(f.controller.update());
  assert.deepEqual(f.requests[0],{setupCastId:'shaftJet-1',sequenceId:'shared-main-1',protocolId:'actual-release-v1'});
  const line=f.events.find(e=>e.kind==='assist-line'); assert.equal(line.id,'A-S-6'); assert.equal(line.lineId,'A-S-6');
  assert.equal(line.text,undefined); assert.equal(line.zh,undefined);
});
check('unconfirmed, true-release, future, expired or wrong actor acknowledgements abort without a false crack',()=>{
  for (const change of [{confirmed:false},{source:'local-effect'},{hasReleaseVisual:true},{hasReleaseAudio:true},{kind:'recovery'},
    {at:1001},{at:999},{expiresAt:1000},{actorPoint:{x:999,y:1000}},{active:false}]) {
    const f=fixture(); f.presentationOverride=change; f.start(); f.endSetup(); f.cleared=true;
    assert.equal(f.controller.update(),false,JSON.stringify(change)); assert.equal(f.controller.current,null);
    assert.equal(f.events.at(-1).result,'aborted'); assert.equal(f.controller.failures,0);
    assert.equal(f.events.some(e=>e.lineId==='A-S-6'),false); assert.equal(f.casts.length,1);
  }
});
check('a malformed own acknowledgement is cleaned but another sequence presentation is never destroyed',()=>{
  const own=fixture(); own.presentationOverride={hasReleaseAudio:true}; own.start(); own.endSetup(); own.cleared=true; own.controller.update();
  assert.equal(own.finishes.length,1); assert.equal(own.finishes[0].presentationId,'fake-1');
  for (const change of [{setupCastId:'other'},{sequenceId:'other'},{protocolId:'other'}]) {
    const f=fixture(); f.presentationOverride=change; f.start(); f.endSetup(); f.cleared=true; f.controller.update();
    assert.equal(f.finishes.length,0,JSON.stringify(change)); assert.equal(f.controller.failures,0);
  }
});
check('fake getter identity, active state, fixed actor and visual protocol remain live requirements',()=>{
  for (const change of [{presentationId:'foreign'}, {active:false}, {actorPoint:{x:1001,y:1000}}, {hasReleaseVisual:true}]) {
    const f=fixture(); f.fake(); f.getterOverride=change; assert.equal(f.move(),false);
    assert.equal(f.controller.current,null); assert.equal(f.controller.failures,0); assert.equal(f.casts.length,1);
  }
  const moved=fixture(); moved.fake(); moved.boss=body(1001,1000,400,400); assert.equal(moved.move(),false); assert.equal(moved.casts.length,1);
});
check('stationary, away or same-world-tick players never trigger melee from a mere location',()=>{
  for (const [x,dt] of [[0,16],[-50,16],[300,0]]) {
    const f=fixture(); f.fake(); assert.equal(f.move(x,dt),false); assert.equal(f.casts.length,1);
  }
});
check('Blink, preview and inferred movement cannot replace a matching real physics step',()=>{
  for (const change of [{confirmed:false},{physical:false},{source:'blink'},{discontinuous:true},
    {fromAt:999},{toAt:1015},{from:{x:-1,y:1000}},{to:{x:301,y:1000}}]) {
    const f=fixture(); f.fake(); const q=f.controller.current;
    f.contextOverride.approach={confirmed:true,physical:true,source:'physics-step',discontinuous:false,
      fromAt:q.previousAt,toAt:1016,from:q.previousPlayer,to:{x:300,y:1000},...change};
    assert.equal(f.move(),false,JSON.stringify(change)); assert.equal(f.casts.length,1);
  }
  const f=fixture(); f.fake(); f.player.previewData=true; f.time+=16; assert.equal(f.controller.update(),false); assert.equal(f.casts.length,1);
});
check('real movement toward fixed Boss plus original close-range guard releases one normal melee cast',()=>{
  const f=fixture(); f.fake(); f.springGate=false; assert.equal(f.move(),false); assert.equal(f.casts.length,1);
  f.springGate=true; assert(f.move(400)); assert.equal(f.casts.length,2);
  assert.deepEqual(f.casts[1],{skill:'slaughter',intent:'fake-recovery',sequenceId:'shared-main-1'});
  assert.equal(f.finishes.at(-1).reason,'spring'); assert.equal(f.activePresentation.active,false);
  const spring=f.events.find(e=>e.kind==='ploy-spring'); assert.equal(spring.warningMs,1800);
  assert.deepEqual(spring.target,{x:900,y:1000}); f.controller.update(); assert.equal(f.casts.length,2);
  assert.deepEqual(f.nativeTimers,{at:100,recoverAt:5500,nextAttack:8000,gravityMeleeGraceUntil:7500});
});
check('reappearing setup danger or gravity-after-melee cooldown cannot be bypassed by an earlier approach',()=>{
  const f=fixture(); f.fake(); f.cleared=false; assert.equal(f.move(),false); assert.equal(f.casts.length,1);
  f.cleared=true; f.springGate=false; assert.equal(f.move(400),false); assert.equal(f.casts.length,1);
  f.springGate=true; assert.equal(f.controller.update(),false);
  assert(f.move(500)); assert.equal(f.casts.length,2);
});
check('melee refusal or shortened normal warning leaves native casts untouched and never retries',()=>{
  for (const mode of ['rejected','shortened','legacy','no-cast']) {
    const f=fixture(); f.fake();
    if (mode==='rejected') f.accept=false;
    if (mode==='shortened') f.springOverride={warningMs:1799};
    if (mode==='legacy') f.springOverride={mode:'legacy'};
    if (mode==='no-cast') f.springOverride={castId:undefined};
    assert.equal(f.move(),false,mode); assert.equal(f.casts.length,2); assert.equal(f.controller.current,null);
    assert.equal(f.controller.failures,0); assert.equal(f.events.at(-1).result,'aborted');
    f.controller.update(); assert.equal(f.casts.length,2); assert.equal(f.finishes.length,1);
  }
});
check('only positive real spring cast damage can produce a hit and duplicate completion is ignored',()=>{
  const f=fixture(); f.spring(); const castId=f.controller.current.springCastId;
  for (const data of [{castId:'other',amount:125},{castId:'shaftJet-1',amount:125},{castId,amount:0},{castId,amount:-1},{castId,amount:125,previewData:true}])
    assert.equal(f.controller.observe('player-hit',data),false);
  assert.equal(f.controller.current.hit,false);
  assert(f.controller.observe('player-hit',{castId,amount:125})); assert(f.endSpring());
  assert.equal(f.events.at(-1).result,'hit'); assert.equal(f.controller.failures,0);
  assert.equal(f.controller.observe('arsenal-ended',{castId,attack:'slaughter'}),false);
  assert.equal(f.events.filter(e=>e.kind==='ploy-result').length,1);
});
check('preview setup ends, spring ends and environment counters never change real progress',()=>{
  const f=fixture(); f.start(); f.cleared=true;
  assert.equal(f.controller.observe('shaft-jet-ended',{castId:'shaftJet-1',reason:'complete',previewData:true}),false);
  assert.equal(f.controller.update(),false); f.endSetup(); f.controller.update(); f.move();
  const castId=f.controller.current.springCastId;
  for (const [kind,data] of [['arsenal-ended',{castId,attack:'slaughter'}],['environment-energy-hit',{}],['turret-energy-hit',{removed:150}]])
    assert.equal(f.controller.observe(kind,{...data,previewData:true}),false);
  assert.equal(f.controller.current.stage,'spring'); assert.equal(f.controller.failures,0);
});
check('one actual phantom parry preserves the original six-slash skill until its own complete end',()=>{
  const f=fixture(); f.spring(); const castId=f.controller.current.springCastId;
  f.controller.observe('arsenal-projectile-parried',{castId,attack:'slaughter'});
  assert.equal(f.controller.current.stage,'spring'); assert.equal(f.controller.failures,0);
  assert(f.endSpring()); assert.equal(f.events.at(-1).result,'evaded');
});
check('native rush parry is a confirmed counter while an unrelated cast parry is ignored',()=>{
  const f=fixture(); f.meleeSkill='scare'; f.spring(); const castId=f.controller.current.springCastId;
  assert.equal(f.controller.observe('rush-end',{castId:'other',reason:'parry'}),false);
  assert(f.controller.observe('rush-end',{castId,reason:'parry'}));
  assert.equal(f.events.at(-1).result,'countered'); assert.equal(f.controller.failures,1);
});
check('actual matching positive damage survives a later native Parry terminal without a false failure',()=>{
  for (const kind of ['rush-end','pressure-cancelled','pressure-ended']) {
    const f=fixture(); f.meleeSkill='scare'; f.spring(); const castId=f.controller.current.springCastId;
    assert(f.controller.observe('player-hit',{castId,amount:125}));
    assert(f.controller.observe(kind,{castId,attack:'scare',reason:'parry'}),kind);
    assert.equal(f.events.at(-1).result,'hit',kind); assert.equal(f.controller.failures,0);
    assert.equal(f.controller.consecutiveBreaks,0); assert.equal(f.events.at(-1).castId,castId);
    assert.equal(f.controller.observe('rush-end',{castId,reason:'parry'}),false);
    assert.equal(f.events.filter(e=>e.kind==='ploy-result').length,1);
  }
  for (const data of [{castId:'foreign',amount:125},{amount:0},{amount:-1},{amount:125,previewData:true}]) {
    const f=fixture(); f.meleeSkill='scare'; f.spring(); const castId=f.controller.current.springCastId;
    assert.equal(f.controller.observe('player-hit',{castId,...data}),false);
    f.controller.observe('rush-end',{castId,reason:'parry'});
    assert.equal(f.events.at(-1).result,'countered'); assert.equal(f.controller.failures,1);
  }
});
check('environment energy counters require finite actual positive amount or removed and reject zero or preview',()=>{
  const idle=fixture(); idle.fake();
  for (const data of [{},{amount:0},{removed:0},{amount:0,removed:0},{amount:-1},{removed:-1},{amount:NaN},{removed:Infinity},
    {amount:125,previewData:true},{removed:125,previewData:true}]) {
    assert.equal(idle.controller.observe('environment-energy-hit',data),false,JSON.stringify(data));
    assert.equal(idle.controller.current.stage,'fake'); assert.equal(idle.controller.failures,0);
  }
  assert.equal(idle.events.filter(e=>e.kind==='ploy-result').length,0);
  for (const data of [{amount:125},{removed:125}]) {
    const f=fixture(); f.fake(); assert(f.controller.observe('environment-energy-hit',data));
    assert.equal(f.events.at(-1).result,'countered'); assert.equal(f.controller.failures,1);
    assert.equal(f.controller.observe('environment-energy-hit',data),false);
    assert.equal(f.events.filter(e=>e.kind==='ploy-result').length,1);
  }
});
check('full native miss lowers score, memory halves after sixty world seconds and two cracks require retreat',()=>{
  const f=fixture(); f.spring(); f.endSpring(); assert.equal(f.controller.failures,1); assert.equal(f.controller.candidate().score,.8);
  f.time+=60000; f.controller.candidate(); assert.equal(f.controller.failures,.5);
  const two=fixture(); two.spring(); two.endSpring(); two.fake(); assert(two.move(600)); two.endSpring();
  assert.equal(two.controller.consecutiveBreaks,2); assert.equal(two.start().reason,'adaptation-required');
  assert.equal(two.casts.length,4); assert.equal(two.requests.length,2);
});
check('actual energy counters count once but zero removed energy does not fabricate a crack',()=>{
  const f=fixture(); f.fake(); assert.equal(f.controller.observe('turret-energy-hit',{removed:0}),false);
  assert(f.controller.observe('turret-energy-hit',{removed:150})); assert.equal(f.events.at(-1).result,'countered');
  assert.equal(f.controller.failures,1); assert.equal(f.controller.observe('environment-energy-hit',{}),false);
  assert.equal(f.events.filter(e=>e.kind==='ploy-result').length,1);
});
check('cancel, timeout, geometry, region, phase and protocol changes abort without a false learned failure',()=>{
  for (const mode of ['cancel','timeout','geometry','region','phase','protocol','expire']) {
    const f=fixture();
    if (mode==='cancel') {f.start(); f.controller.observe('shaft-jet-ended',{castId:'shaftJet-1',reason:'cancelled'});}
    else {f.fake();
      if (mode==='timeout') f.time+=18000; if (mode==='geometry') f.revision++;
      if (mode==='region') f.region='cargo'; if (mode==='phase') f.phase='III';
      if (mode==='protocol') f.protocolOverride.protocolId='changed'; if (mode==='expire') f.time+=5000;
      f.controller.update();
    }
    assert.equal(f.controller.current,null,mode); assert.equal(f.controller.failures,0,mode);
    assert.equal(f.events.at(-1).result,'aborted',mode); assert.equal(f.casts.length,1);
  }
});
check('pause freezes progression and actual final lethal spring damage keeps its cast result',()=>{
  const paused=fixture(); paused.fake(); paused.paused=true; assert.equal(paused.move(),false);
  assert.equal(paused.controller.current.stage,'fake'); assert.equal(paused.casts.length,1);
  const killed=fixture(); killed.spring(); const castId=killed.controller.current.springCastId; killed.inactive=true;
  killed.controller.observe('player-hit',{castId,amount:125});
  assert.equal(killed.events.at(-1).result,'hit'); assert.equal(killed.controller.failures,0);
});
check('reset and destroy clean only their own presentation and reject synchronous cleanup restarts',()=>{
  const reset=fixture(); reset.fake(); let resetResult;
  reset.onFinish=()=>{resetResult=reset.start('inside-reset');}; reset.controller.reset();
  assert.equal(resetResult.started,false); assert.equal(resetResult.reason,'resetting'); assert.equal(reset.casts.length,1);
  assert.equal(reset.controller.current,null); assert.equal(reset.controller.history.length,0); assert.equal(reset.activePresentation.active,false);
  const dead=fixture(); dead.fake(); let restart;
  dead.onFinish=()=>{restart=dead.start('inside-destroy');};
  dead.onEvent=(kind)=>{if(kind==='ploy-result') restart=dead.start('inside-result');};
  dead.controller.destroy(); dead.controller.destroy();
  assert.equal(restart.started,false); assert.equal(dead.casts.length,1); assert.equal(dead.finishes.length,1);
  assert.equal(dead.controller.current,null); assert.equal(dead.events.filter(e=>e.kind==='ploy-result').length,1);
});
check('synchronous setup reset, destroy and nested start cannot revive a sequence or duplicate a cast',()=>{
  for (const mode of ['reset','destroy','nested','reset-then-nested']) {
    const f=fixture(); let nested;
    f.onCast=()=>{if(mode==='reset') f.controller.reset(); if(mode==='destroy') f.controller.destroy(); if(mode==='nested') nested=f.start('nested'); if(mode==='reset-then-nested') {f.controller.reset(); nested=f.start('nested-after-reset');}};
    const result=f.start();
    assert.equal(f.casts.length,1,mode);
    if (mode==='nested') {assert.equal(nested.started,false); assert(result.started);}
    else {assert.equal(result.started,false); assert.equal(result.consumed,true); assert.equal(f.controller.current,null); if(mode==='reset-then-nested') assert.equal(nested.started,false);}
  }
});
check('synchronous fake request teardown or geometry mutation disposes accepted own visuals exactly once',()=>{
  for (const mode of ['destroy','reset','geometry']) {
    const f=fixture(); f.start(); f.endSetup(); f.cleared=true;
    f.onPresentation=()=>{if(mode==='destroy') f.controller.destroy(); if(mode==='reset') f.controller.reset(); if(mode==='geometry') f.revision++;};
    assert.equal(f.controller.update(),false,mode); assert.equal(f.controller.current,null);
    assert.equal(f.finishes.length,1,mode); assert.equal(f.activePresentation.active,false);
    assert.equal(f.events.some(e=>e.lineId==='A-S-6'),false);
  }
});
check('synchronous melee cast or visual cleanup destruction cannot leave a spring or repeat cleanup',()=>{
  for (const mode of ['cast','finish']) {
    const f=fixture(); f.fake();
    if(mode==='cast') f.onCast=()=>f.controller.destroy();
    if(mode==='finish') f.onFinish=()=>f.controller.destroy();
    assert(f.move(),mode); assert.equal(f.controller.current,null); assert.equal(f.casts.length,2);
    assert.equal(f.finishes.length,1); assert.equal(f.events.some(e=>e.kind==='ploy-spring'),false);
    assert.equal(f.events.filter(e=>e.kind==='ploy-result').length,1);
  }
});
check('zero is a valid real presentation ID and is cleaned on reset, abort and destroy',()=>{
  for (const mode of ['reset','abort','destroy']) {
    const f=fixture(); f.presentationOverride.presentationId=0; f.fake();
    if(mode==='reset') f.controller.reset();
    if(mode==='abort') {f.region='cargo'; f.controller.update();}
    if(mode==='destroy') f.controller.destroy();
    assert.equal(f.finishes.length,1,mode); assert.equal(f.finishes[0].presentationId,0); assert.equal(f.activePresentation.active,false);
  }
});
check('snapshots are detached and errors block safely without writing original cast timers',()=>{
  const f=fixture(); f.fake(); const snapshot=f.controller.snapshot(); snapshot.current.anchor.x=-1; snapshot.current.previousPlayer.x=-1;
  assert.equal(f.controller.current.anchor.x,1000); assert.equal(f.controller.current.previousPlayer.x,0);
  f.move(); f.endSpring(); const s=f.controller.snapshot(); s.history[0].params.foo=1; assert.equal(f.controller.history[0].params.foo,undefined);
  const errors=fixture(); errors.adapter.readPressureReleaseProtocol=()=>{throw new Error('missing release assets');};
  assert.equal(errors.start().started,false); assert.match(errors.controller.coreError,/missing release assets/); assert.equal(errors.casts.length,0);
  assert.deepEqual(f.nativeTimers,{at:100,recoverAt:5500,nextAttack:8000,gravityMeleeGraceUntil:7500});
});

console.log(passed+' passed / '+failed+' failed — PURE CONTRACT ONLY; native true/fake release protocol remains blocked.');
if(failed) process.exitCode=1;
