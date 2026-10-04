import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..'), ARSENAL='src/Systems/full-port/FullPortArsenal.js';
const normalize=s=>s.replace(/\r\n/g,'\n'), gitSource=ref=>execFileSync('git',['show',ref+':'+ARSENAL],{cwd:ROOT,encoding:'utf8'});
let passedGroups=0;const pass=label=>{passedGroups++;console.log('PASS '+label);};
const production=normalize(readFileSync(resolve(ROOT,ARSENAL),'utf8'));
const origins=['main','98ae396909787d63171b01c8787c70dcda2e687e','f66fa9828d7538d865c8575a7b09d2be39efdc2c','a8c7af5ebd5bbecee6d5c6f93d4fd51bcb9b0063','da67b6fbbd977e628547ade96086bf912d581386'];
const origin=origins.find(ref=>production===normalize(gitSource(ref)));
assert(origin,'002: only main or a fixed core-owned canonical source is admitted, never VFX branch missile rules');
assert(!/\.vfx\?\.play\(['"]missile\./.test(production),'historical library is not part of canonical production');
console.log('Actual production source matches '+origin+'; core snapshot helper assertions below are not native integration approval');
pass('source ownership: main or pinned canonical core, no second VFX missile implementation');
// Integration target from the core-owned fixed commit. Execute its actual pure
// export prefix only: never import/copy the missing RepairAttackGeometry/class.
// 200ms unguided +120ms convergence is confirmed; 4x4 and angle values remain
// core technical parameters pending visual acceptance, not a new approval.
const CORE='98ae396909787d63171b01c8787c70dcda2e687e',coreSource=normalize(gitSource(CORE));
assert.equal(execFileSync('git',['rev-parse','98ae396'],{cwd:ROOT,encoding:'utf8'}).trim(),CORE);
const prefix=coreSource.slice(0,coreSource.indexOf('export default class FullPortArsenal')).replace(/^import .*;\n/gm,'');
assert(prefix.includes('export function missileFireAt')&&prefix.includes('export function missileMuzzle'));
assert(!prefix.includes('RepairAttackGeometry')&&!prefix.includes('class FullPortArsenal'));
const core=await import('data:text/javascript;base64,'+Buffer.from(prefix).toString('base64'));
const coreHash=createHash('sha256').update(coreSource).digest('hex');
console.log('Core target '+CORE+' Arsenal SHA256 '+coreHash+'; pure interface checks only, native integration pending');

// Mapping of retired branch assertions (002):
// 1400ms -> core1100ms; 8fixed directions ->16 native angles/4x4 cadence;
// 180degree/s ->90degree/s plus explicit360degree/s convergence;
// distance boost/alignment lock ->200+120ms flight-age stages;
// forced Boss-forward vertical fan -> upper side of the real aim with mirrored ports.
const tuning=core.MISSILE_TUNING;
assert.equal(tuning.count,16);assert.equal(tuning.groupSize,4);assert.equal(tuning.groupShot,50);assert.equal(tuning.groupGap,200);
const times=Array.from({length:tuning.count},(_,i)=>core.missileFireAt(i));
assert.deepEqual(times,[1100,1150,1200,1250,1450,1500,1550,1600,1800,1850,1900,1950,2150,2200,2250,2300]);
assert.equal(times.filter(t=>t<1100).length,0);assert.equal(times.filter(t=>t<=1100).length,1);
for(let group=0;group<4;group++){
 const shots=times.slice(group*4,group*4+4);assert.equal(shots.length,4);
 assert.deepEqual(shots.slice(1).map((t,i)=>t-shots[i]),[50,50,50]);if(group<3)assert.equal(times[(group+1)*4]-shots[3],200);
}
pass('core98 pure cadence target:1100ms gate, sixteen rounds/four bursts,50ms shots and200ms burst gaps (technical parameters)');

assert.equal(tuning.boost,200);assert.equal(tuning.converge,120);assert.equal(tuning.convergeRate,Math.PI*2);
assert.equal(tuning.turnRate,Math.PI/2);assert.equal(tuning.lockDistance,500);
assert.ok(Math.abs(core.steerMissile(0,Math.PI,.1)-Math.PI/20)<1e-9,'core default limited homing is90degrees/s');
assert.ok(Math.abs(core.steerMissile(0,Math.PI,.1,tuning.convergeRate)-Math.PI/5)<1e-9,'core ignition convergence is360degrees/s');
assert.ok(core.steerMissile(Math.PI-.01,-Math.PI+.01,.1)>Math.PI,'core keeps shortest wraparound steering');
assert.match(coreSource,/flight>=t\.boost&&flight<t\.boost\+t\.converge,guided=flight>=t\.boost\+t\.converge/);
assert.match(coreSource,/if\(igniting\)m\.angle=steerMissile\([^\n]+t\.convergeRate\)/);
assert.match(coreSource,/if\(guided&&!m\.locked&&Math\.hypot\([^\n]+<=t\.lockDistance\)/,'near-target lock is gated until the320ms guided phase');
assert.match(coreSource,/if\(guided&&!m\.locked\)m\.angle=steerMissile/);
assert(!/boostRemaining|boostDistance|alignment<=/.test(coreSource),'core confirmed age stages replace the retired branch distance/alignment rules');
assert.deepEqual([0,150,300,900].map(t=>core.missileSpeed(t)),[500,710,920,920]);
pass('core98 confirmed stage contract:200ms unguided,120ms360-degree/s nonlocking convergence,then90-degree/s near locking; acceleration is a technical target');

const degrees=[-12,-22,-32,-42,-14,-24,-34,-44,-16,-26,-36,-46,-18,-28,-38,-48];
for(let i=0;i<16;i++){
 const r=core.missileLaunchAngle(0,i,1500),l=core.missileLaunchAngle(Math.PI,i,1500);
 assert.ok(Math.abs(r*180/Math.PI-degrees[i])<1e-9,'all sixteen core native launch angles retain burst ordering');
 assert.ok(Math.abs(l-(Math.PI-r))<1e-9,'far-field upper fan is mirrored around its true aim');
 assert(Math.cos(r)>0&&Math.cos(l)<0,'horizontal target launches into the matching forward side');
 assert.ok(Math.abs(core.missileLaunchAngle(0,i,100)-(i%3-1)*.035)<1e-9,'point-blank spread remains narrow instead of a forced wide fan');
}
assert.equal(core.missileFanScale(354),0);assert.equal(core.missileFanScale(579),.5);assert.equal(core.missileFanScale(804),1);
for(const aim of [-Math.PI/2,Math.PI/2,Math.PI])for(let i=0;i<16;i++){
 const angle=core.missileLaunchAngle(aim,i,1500),up=Math.cos(aim)>=0?-1:1;
 assert(Number.isFinite(angle));assert.ok(Math.abs((angle-aim)*up-degrees[i]*-Math.PI/180)<1e-9,
   'up/down targets follow the upper side of the actual aim, not a second forced Boss-forward rule');
}
pass('core98 pure fan target:16 actual ordered angles,near-distance scaling and narrow spread,upper-side aim for vertical targets and mirrored horizontal aims');

const ports=core.MISSILE_MUZZLE;
assert.equal(ports.texture,'boss_attack');assert.equal(ports.frame,5);assert.equal(ports.ports.length,2);
for(const flipX of [false,true])for(let i=0;i<16;i++){
 const boss={x:400,y:500,frame:{name:5,realWidth:96,realHeight:96},texture:{key:'boss_attack'},displayOriginX:48,displayOriginY:90,
  scaleX:25/6,scaleY:25/6,flipX,flipY:false,rotation:0},point=core.missileMuzzle(boss,i),port=ports.ports[i%2];
 assert.equal(point.port,i%2);assert.equal(point.frame,5);assert.equal(point.texture,'boss_attack');
 assert.ok(Math.abs(point.x-(400+((flipX?96-port.x:port.x)-48)*25/6))<1e-9,'core actual cannon pivot mirrors exactly');
 assert.ok(Math.abs(point.y-(500+(port.y-90)*25/6))<1e-9,'aim angle cannot move the real cannon socket');
}
assert(!/\.vfx\?\.play\(['"]missile\./.test(coreSource),'core target owns its presentation without historical BossVfx calls');
pass('core98 pure muzzle target:two actual native arm ports,alternating sixteen emissions,source pivot/left-right registration and core-owned presentation');


console.log('Boss VFX missile scope: '+passedGroups+' groups PASS; core98 pure snapshot, real executor remains covered by core-owned check_full_port_arsenal.');
