import FullPortPressure from '../src/Systems/full-port/FullPortPressure.js';

// A complete inactive scheduler around the particular module under test.
export function pressureFixture(overrides){
 const module=()=>({action:null,ready:Infinity,readyAt:Infinity,choose:()=>false,occupied:()=>false,hasDangerousFlights:()=>false});
 const p=Object.create(FullPortPressure.prototype);
 Object.assign(p,{action:null,rotation:0,meleeSafeUntil:0,nextScare:Infinity,nextGravity:Infinity,
  e:{clock:0,nextAttack:0,stunUntil:0,canBossAttack:()=>true,log:()=>{}},
  scene:{boss:{body:{center:{x:0,y:0},bottom:200}},player:{body:{center:{x:600,y:0},bottom:200}}},clearLine:()=>true,
  arsenal:{...module(),ready:{slaughter:Infinity,missiles:Infinity}},skills:{...module(),fields:[],ready:{scavenger:Infinity,piercing:Infinity}},
  support:{...module(),bombs:[],bullets:[],ready:{drones:Infinity,suppression:Infinity}},
  prediction:module(),barrier:{...module(),barrier:null},anchorSweep:{...module(),hasDangerousFlights:()=>false},
  ...Object.fromEntries(['magnetic','shaftJet','airspace','fracture','overpressure'].map(name=>[name,module()]))});
 for(const key of Object.keys(overrides)){
  const descriptor=Object.getOwnPropertyDescriptor(overrides,key);
  if(descriptor.get){Object.defineProperty(p,key,descriptor);continue;}
  const value=overrides[key];
  p[key]=value&&typeof value==='object'&&!Array.isArray(value)?{...p[key],...value}:value;
 }
 return p;
}
