import assert from 'node:assert/strict';
import FullPortPlayerProfile,{PLAYER_PROFILE_TUNING as T} from '../src/Systems/full-port/FullPortPlayerProfile.js';
let passed=0;
const check=(name,run)=>{try{run();passed++;console.log('PASS '+name);}catch(error){console.error('FAIL '+name);throw error;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-9,`${a} != ${b}`);
function fixture(){
 const e={clock:0,result:null,parryUntil:170,scene:{inspection:false},pressure:{action:null},learning:{visible:()=>true,memory:{seed:613}}};
 Object.defineProperty(e.scene,'input',{get(){throw new Error('Profile read input');}});
 e.scene.playerController={blinkAbility:{get target(){throw new Error('Profile read future Blink target');}}};
 for(const method of ['advance','predict','snapshot','railTetherProfile'])e.learning[method]=()=>{throw new Error('Profile mutated/read a computed selection');};
 e.learning.memory.choose=()=>{throw new Error('Profile advanced RNG');};
 const profile=new FullPortPlayerProfile(e),log=(kind,data={})=>profile.observe({at:e.clock,kind,...data});
 const threat=(stage='warning')=>e.pressure.action={kind:'scare',stage,at:0,warningAt:0,rushAt:800,recoverAt:1600};
 const action=value=>log('learning-evidence',{key:'action:'+value,action:value});
 const attempt=(id,until=e.clock+170)=>log('parry-attempt',{attemptId:id,until});
 return {e,profile,log,threat,action,attempt};
}

check('empty profile is unknown without invented facility, blink or parry history',()=>{
 const f=fixture(),s=f.profile.snapshot();assert.equal(s.escape.status,'unknown');assert.equal(s.escape.preferred,null);
 assert.equal(s.blink.status,'unknown');assert.deepEqual(s.blink.stages,[]);assert.equal(s.facilities.status,'unknown');assert.equal(s.parry.successRate,null);assert.equal(s.parry.resolved,0);
});
check('unrelated logs do not perform visibility scans or clear a pending attempt',()=>{
 const f=fixture();f.attempt(1);let scans=0;f.e.learning.visible=()=>{scans++;return true;};
 for(let i=0;i<500;i++)for(const [kind,data] of [['shaft-jet-front',{}],['platform-charge',{}],['learning-evidence',{key:'route:1:1'}],['learning-evidence',{action:'hurt'}],['player-hit',{amount:25,dot:true}],['valve-turn',{source:'boss-skill',valveId:'V1'}]])f.log(kind,data);
 assert.equal(scans,0);assert.equal(f.profile.snapshot().parry.pending.attemptId,'1');f.e.clock=50;assert(f.log('parry-success'));assert.equal(scans,1);
});
check('real console transitions and encounter exit cancel uncertainty without counting failure',()=>{
 for(const [kind,data] of [['console-open',{source:'core',previewData:false,consoleId:'C'}],['console-close',{source:'core',previewData:false}],['defeat',{}],['victory',{}]]){
  const f=fixture();f.attempt(1);f.log(kind,data);assert.equal(f.profile.snapshot().parry.pending,null);assert.equal(f.profile.snapshot().parry.resolved,0);
 }
});
check('only observed move and Dash direction during actual threats become escape samples',()=>{
 const f=fixture();assert(!f.action('move-left'));f.threat();for(const value of ['move-left','dash-left','move-right','dash-up','dash-down'])assert(f.action(value));
 assert(!f.action('jump1'));assert(!f.log('learning-decision',{selected:'dash-left'}));assert(!f.log('learning-evidence',{key:'route:1:1'}));
 const s=f.profile.snapshot();assert.equal(s.escape.preferred,'left');assert.equal(s.escape.directions.left.count,2);assert.equal(s.escape.effectiveSamples,5);close(s.escape.directions.left.share,.4);
});
check('Blink timing uses actual completed evidence and observed stage timestamps',()=>{
 const f=fixture();f.threat();f.e.clock=300;assert(f.action('blink'));f.e.pressure.action.stage='rush';f.e.clock=900;f.action('blink');
 const s=f.profile.snapshot();assert.equal(s.blink.count,2);assert.deepEqual(s.blink.stages.map(r=>r.stage),['warning','rush']);
 close(s.blink.stages[0].meanStageDelayMs,300);close(s.blink.stages[1].meanStageDelayMs,100);close(s.blink.stages[1].meanSinceCastMs,900);
});
check('idle or missing stage timestamps are reported honestly instead of guessed timings',()=>{
 const f=fixture();f.action('blink');f.e.pressure.action={kind:'magnetic',stage:'volley'};f.e.clock=300;f.action('blink');
 const s=f.profile.snapshot();assert.equal(s.blink.stages[0].stage,'idle');assert.equal(s.blink.stages[0].skill,'none');assert.equal(s.blink.stages[1].meanStageDelayMs,null);assert.equal(s.blink.stages[1].meanSinceCastMs,null);
});
check('released dangerous projectiles still supply observable threat context',()=>{
 const f=fixture();f.e.pressure.support={bullets:[{}]};assert(f.action('dash-right'));f.action('blink');assert.equal(f.profile.snapshot().blink.stages[0].stage,'projectiles');
 delete f.e.pressure.support;f.e.pressure.anchorSweep={flights:[{harmless:true},{visualOnly:true},{hit:true}]};assert(!f.action('move-left'));
 f.e.pressure.anchorSweep.flights.push({harmless:false});assert(f.action('move-left'));
});
check('facilities only record actual board, player operation, core open and successful player valve hits',()=>{
 const f=fixture();assert(f.log('lift-board',{lift:'east-lift'}));assert(f.log('turret-player-start',{id:'turret-1'}));
 assert(f.log('console-open',{consoleId:'underEast-console',source:'core',previewData:false}));assert(f.log('valve-turn',{valveId:'V1',source:'dash',steps:1}));
 assert(!f.log('turret-auto-start',{id:'turret-2'}));assert(!f.log('valve-turn',{valveId:'V2',source:'boss-skill'}));assert(!f.log('valve-open',{valveId:'V2'}));
 assert(!f.log('console-open',{consoleId:'fake',source:'preview',previewData:false}));assert(!f.log('lift-board',{}));
 const s=f.profile.snapshot();assert.equal(s.facilities.items.length,4);assert.equal(s.facilities.effectiveSamples,4);assert.equal(s.facilities.items.find(row=>row.type==='valve').id,'V1');
});
check('inspection, exit, hidden, paused, invulnerable and preview rows never become profile evidence',()=>{
 const variants=[f=>f.e.scene.inspection=true,f=>f.e.result='defeat',f=>f.e.scene.gameOver=true,f=>f.e.learning.visible=()=>false,
  f=>f.e.scene.overviewOpen=true,f=>f.e.scene.exporting=true,f=>f.e.scene.playerLiftInvulnerable=true,f=>f.e.scene.clocks={worldPaused:true}];
 for(const exclude of variants){const f=fixture();f.threat();exclude(f);assert(!f.action('move-left'));assert(!f.attempt(1));assert.equal(f.profile.snapshot().escape.status,'unknown');}
 for(const row of [{previewData:true},{observable:false},{view:{inside:false}}]){const f=fixture();f.threat();assert(!f.log('learning-evidence',{key:'action:blink',...row}));assert.equal(f.profile.snapshot().blink.status,'unknown');}
 const f=fixture();delete f.e.learning.visible;assert(!f.action('blink'));
});
check('actual lift boarding remains observable after its existing travel protection is granted',()=>{
 const f=fixture();f.e.scene.playerLiftInvulnerable=true;assert(f.log('lift-board',{lift:'west-lift'}));assert.equal(f.profile.snapshot().facilities.items[0].id,'west-lift');
 f.e.learning.visible=()=>false;assert(!f.log('lift-board',{lift:'hidden-lift'}));assert.equal(f.profile.snapshot().facilities.items.length,1);
});
check('successful Parry needs a real pending attempt and duplicate success does not inflate denominator',()=>{
 const f=fixture();assert(!f.log('parry-success'));f.attempt(1);f.e.clock=50;assert(f.log('parry-success'));assert(!f.log('parry-success'));assert(!f.log('parry-expired',{attemptId:1}));assert(!f.attempt(1));
 const s=f.profile.snapshot();assert.equal(s.parry.resolved,1);assert.equal(s.parry.successes,1);assert.equal(s.parry.failures,0);assert.equal(s.parry.successRate,1);
});
check('expiry resolves failure while pending attempts do not enter the success denominator',()=>{
 const f=fixture();f.attempt(1);assert.equal(f.profile.snapshot().parry.status,'unknown');assert.equal(f.profile.snapshot().parry.resolved,0);
 f.e.clock=180;assert(f.log('parry-expired',{attemptId:1}));const s=f.profile.snapshot();assert.equal(s.parry.failures,1);assert.equal(s.parry.successRate,0);assert.equal(s.parry.pending,null);
});
check('real non-DOT damage or guard break resolves only one failure per observed attempt',()=>{
 const f=fixture();f.attempt(1);assert(!f.log('player-hit',{amount:25,dot:true}));assert(!f.log('player-hit',{amount:0,dot:false}));
 assert(f.log('player-hit',{amount:200,dot:false}));assert(!f.log('anchor-guard-break',{amount:200}));assert(!f.log('learning-parry-failure',{reason:'guard-break'}));
 f.e.clock=100;f.attempt(2);assert(f.log('anchor-guard-break',{amount:200}));assert.equal(f.profile.snapshot().parry.failures,2);
});
check('foreign or expired attempts cannot absorb a later success, hit or break',()=>{
 const f=fixture();f.attempt(1);assert(!f.log('parry-success',{attemptId:2}));assert.equal(f.profile.snapshot().parry.pending.attemptId,'1');
 f.e.clock=180;assert(!f.log('parry-success'));assert.equal(f.profile.snapshot().parry.resolved,0);assert(!f.log('player-hit',{amount:25}));
});
check('unseen terminal evidence clears pending guard without guessing its outcome',()=>{
 const f=fixture();f.attempt(1);f.e.learning.visible=()=>false;assert(!f.log('parry-success'));f.e.learning.visible=()=>true;assert(!f.log('parry-success'));
 assert.equal(f.profile.snapshot().parry.status,'unknown');assert.equal(f.profile.snapshot().parry.pending,null);
});
check('new F attempts preserve unresolved uncertainty instead of fabricating failure',()=>{
 const f=fixture();f.attempt(1);f.e.clock=200;f.attempt(2);f.e.clock=230;f.log('parry-success');assert.equal(f.profile.snapshot().parry.resolved,1);assert.equal(f.profile.snapshot().parry.failures,0);
});
check('evidence half-life uses world milliseconds and repeated paused reads change no state or RNG',()=>{
 const f=fixture();f.threat();f.action('move-left');f.e.clock=T.halfLife;const before=f.profile.buckets.get('escape:left');const state=JSON.stringify([...f.profile.buckets]);
 close(f.profile.snapshot().escape.directions.left.effectiveSamples,.5);for(let i=0;i<100;i++)f.profile.snapshot();assert.equal(JSON.stringify([...f.profile.buckets]),state);assert.equal(f.e.learning.memory.seed,613);assert.equal(f.profile.buckets.get('escape:left'),before);
 f.action('move-left');close(f.profile.snapshot().escape.directions.left.effectiveSamples,1.5);f.e.clock+=T.halfLife;close(f.profile.snapshot().escape.directions.left.effectiveSamples,.75);
});
check('future log or stage timestamps never advance world sampling or invent positive latency',()=>{
 const f=fixture();f.e.clock=100;f.threat();f.e.pressure.action.warningAt=900;f.log('learning-evidence',{at:100000,action:'blink'});
 const s=f.profile.snapshot();assert.equal(s.worldMs,100);assert.equal(s.blink.stages[0].meanStageDelayMs,null);assert.equal(f.profile.buckets.values().next().value.at,100);
});
check('success rate uses decayed resolved evidence with clear historical counts',()=>{
 const f=fixture();f.attempt(1);f.e.clock=50;f.log('parry-success');f.e.clock=60050;f.attempt(2);f.log('player-hit',{amount:25,dot:false});
 const s=f.profile.snapshot();assert.equal(s.parry.resolved,2);assert.equal(s.parry.successes,1);assert.equal(s.parry.failures,1);close(s.parry.effectiveResolved,1.5);close(s.parry.successRate,1/3);
});
check('snapshot deeply detaches nested outputs and cannot mutate a subsequent query',()=>{
 const f=fixture();f.threat();f.action('move-left');f.action('blink');f.attempt(1);f.log('lift-board',{lift:'east-lift'});const original=f.profile.snapshot(),changed=f.profile.snapshot();
 changed.escape.directions.left.count=900;changed.blink.stages[0].stage='fake';changed.facilities.items[0].id='fake';changed.parry.pending.until=Infinity;
 assert.deepEqual(f.profile.snapshot(),original);
});
check('storage is bounded even with many real device identities or completed attempts',()=>{
 const f=fixture();for(let i=0;i<T.maxBuckets+50;i++)f.log('lift-board',{lift:'lift-'+i});assert.equal(f.profile.buckets.size,T.maxBuckets);assert.equal(f.profile.snapshot().facilities.items.length,T.maxBuckets);
 for(let i=0;i<T.maxResolvedIds+50;i++){f.e.clock+=200;f.attempt(i);f.log('parry-success');}assert.equal(f.profile.resolvedIds.size,T.maxResolvedIds);assert(f.profile.buckets.size<=T.maxBuckets);
});
check('long expired evidence becomes unknown without snapshot pruning or mutating memory',()=>{
 const f=fixture();f.threat();f.action('move-left');f.e.clock=T.halfLife*10;const size=f.profile.buckets.size;assert.equal(f.profile.snapshot().escape.status,'unknown');assert.equal(f.profile.buckets.size,size);
});
check('destroy clears only profile state, remains idempotent and does not observe new events',()=>{
 const f=fixture();f.threat();f.action('blink');f.attempt(1);f.profile.destroy();f.profile.destroy();assert(!f.action('blink'));const s=f.profile.snapshot();assert(s.destroyed);assert.equal(s.blink.status,'unknown');assert.equal(s.parry.pending,null);assert.equal(f.e.learning.memory.seed,613);
});

console.log(`PASS FullPortPlayerProfile ${passed} checks`);
