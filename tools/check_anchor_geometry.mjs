import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {grip,REACH} from '../src/Systems/vfx/AnchorGeometry.js';
// Independent visual fixtures from 09f29c8's approved directional-release and
// anchor-physical-directions PNG used in the combat-scale screenshots.
// Each row: degrees, actual source grip X/Y, visible anchor-tip contour X/Y
// relative to eye (72,72). Distance is to the nearest visible pixel boundary,
// not to a transparent bounding-box corner or to a rounded screenshot pixel.
// Captured offline at anchor scale25/6; no PNG/browser dependencies at test time.
const fixtures=[[-90,106.0,75.0,0,-54],[-85,106.0,75.0,4.769162243151853,-54],[-80,106.0,75.0,9.502028281934432,-53],[-75,106.0,75.0,14.162578148009935,-52],[-70,106.0,75.0,18.715342242780597,-51],[-65,106.0,75.0,23,-49],[-60,106.0,75.0,27,-47],[-55,106.0,75.0,31,-44.82399986349363],[-50,106.0,75.0,35,-41.917951927470476],[-45,106.0,75.0,38,-38.692883066527884],[-40,106.0,75.0,41,-35.17333800204743],[-35,106.0,75.0,44,-31.386102597129238],[-30,106.0,75.0,47,-27],[-25,106.0,75.0,49,-23.125671282451073],[-20,106.0,75.0,51,-18.71534224278059],[-15,106.0,75.0,52,-14.162578148009935],[-10,106.0,75.0,53,-9.502028281934427],[-5,106.0,75.0,54,-4.769162243151855],[0,106.0,75.0,54,0.0],[5,105.77777777777777,75.83333333333334,54,4.769162243151855],[10,105.55555555555556,76.66666666666666,53,9.502028281934427],[15,105.33333333333334,77.5,52,14.162578148009935],[20,105.11111111111111,78.33333333333334,51,18.71534224278059],[25,104.88888888888889,79.16666666666666,49,23],[30,104.66666666666666,80.0,47,27],[35,104.44444444444444,80.83333333333334,44,31],[40,104.22222222222223,81.66666666666666,41,35],[45,104.0,82.5,38.692883066527884,38],[50,103.77777777777777,83.33333333333334,35,41],[55,103.55555555555556,84.16666666666667,31.386102597129238,44],[60,103.33333333333334,85.0,27,47],[65,103.11111111111111,85.83333333333334,23.125671282451073,49],[70,102.88888888888889,86.66666666666666,18.715342242780597,51],[75,102.66666666666666,87.5,14.162578148009935,52],[80,102.44444444444444,88.33333333333333,9.502028281934432,53],[85,102.22222222222223,89.16666666666666,4.769162243151853,54],[90,102.0,90.0,0,54]];
const dataPath=new URL('../assets/vfx/mech/blue/anchor-overhead-strike/source/directional-aim.json',import.meta.url);
const bytes=fs.readFileSync(dataPath);
assert.equal(crypto.createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g,'\n')).digest('hex'),'546bdcbffd1ff80ea819ccac37d14a863d16ddecdcd74cab74275ee87222b5e5','approved source content must match (Git checkout line endings normalized)');
const source=JSON.parse(bytes);assert.equal(source.releaseFrames.length,37);assert.equal(REACH,1428);
const before=fs.readFileSync(dataPath,'utf8'),scale=25/6,zoom=.48;
let maxPixels=0,cases=0;
for(const [degrees,gx,gy,tipX,tipY] of fixtures){
 const angle=degrees*Math.PI/180;
 for(const facing of [-1,1]){
  const B={x:4077.25,y:5733.5},G=grip(B.x,B.y,facing,angle);
  const expectedGrip={x:B.x+facing*(gx-96)*scale,y:B.y+(gy-128)*scale};
  assert(Math.hypot(G.x-expectedGrip.x,G.y-expectedGrip.y)<1e-9,`actual grip ${degrees}/${facing}`);
  const predicted={x:G.x+facing*Math.cos(angle)*REACH,y:G.y+Math.sin(angle)*REACH};
  const visibleTip={x:expectedGrip.x+facing*(1200*Math.cos(angle)+tipX*scale),y:expectedGrip.y+1200*Math.sin(angle)+tipY*scale};
  const pixels=Math.hypot(predicted.x-visibleTip.x,predicted.y-visibleTip.y)*zoom;
  assert(pixels<=2,`tip contour ${degrees}/${facing}: ${pixels} canvas px`);maxPixels=Math.max(maxPixels,pixels);cases++;
  const mirrored=grip(B.x,B.y,-facing,angle);assert(Math.abs(G.x+mirrored.x-2*B.x)<1e-9);assert.equal(G.y,mirrored.y);
  const shifted=grip(B.x+100,B.y-50,facing,angle);assert(Math.abs(shifted.x-G.x-100)<1e-9);assert(Math.abs(shifted.y-G.y+50)<1e-9);
 }
}
// Nearest-frame selection is independent of facing; aim is continuous/radians.
for(let deg=-90;deg<=90;deg+=.25){const row=fixtures[Math.max(0,Math.min(36,Math.floor((deg+90)/5+.5)))];const G=grip(0,0,1,deg*Math.PI/180);assert(Math.hypot(G.x-(row[1]-96)*scale,G.y-(row[2]-128)*scale)<1e-8);}
assert.deepEqual(grip(0,0,1,-Math.PI),grip(0,0,1,-Math.PI/2));assert.deepEqual(grip(0,0,1,Math.PI),grip(0,0,1,Math.PI/2));
for(const args of [[NaN,0,1,0],[0,Infinity,1,0],[0,0,0,0],[0,0,1,NaN]])assert.throws(()=>grip(...args),TypeError);
const first=grip(0,0,1,0);first.x=12345;assert.notEqual(grip(0,0,1,0).x,12345,'fresh result, no shared mutable state');
assert.equal(fs.readFileSync(dataPath,'utf8'),before,'pure module never writes source data');
console.log(`PASS AnchorGeometry: ${cases} directional/facing cases; nearest frame, mirror, pivot, translation, radians, clamp; max tip contour error ${maxPixels.toFixed(6)} canvas px <= 2; REACH=${REACH}`);
