import {FLOORS} from './shared.js';
import {buildWestReturnInterface,buildCargoChuteInterface} from './interfaces.js';

export function buildUnderWest(ctx){
 const {d,bay,deck,stair,crate,pipe}=ctx;
 // WEST UNDERGROUND. The single Cargo entry ends to the left at B2.
 bay(160,6376,10784,1432);
 // Run the existing wall artwork behind the G slab. Its top trim/transparent
 // atlas margin is hidden by the floor, instead of leaving a sky-colored seam.
 // This is only background coverage; fixtures, hatch and collisions stay put.
 const westBasement=d.walls.at(-1);westBasement.name='West basement wall backing';
 westBasement.y=FLOORS.G;westBasement.h=FLOORS.B2-FLOORS.G;
 deck('West B1',960,7040,9984,50,false,{rail:false});deck('West B2',160,7808,11104,80,true,{rail:false});
 stair('B2 to B1',2320,7808,1040,7040,{rail:false});
 buildWestReturnInterface(ctx);
 d.controls.push({id:'A',kind:'dial',x:1950,y:7808},{id:'B',kind:'dial',x:10624,y:7040});
 buildCargoChuteInterface(ctx);
 for(const [x,y,n] of [[2970,7808,2],[3420,7808,1],[4850,7040,2],[6470,7040,1],[8420,7808,2]])for(let i=0;i<n;i++)crate(x,y-i*176,176,i%3,{explosive:i===0,loose:true});
 pipe(1000,7398,9460);
 // 2026-10-03 revised station: only internal geometry changes. Preserve all
 // historical IDs and cross-region fixtures; new structure uses negative IDs.
 const b1=d.platforms.find(r=>r.name==='West B1'),b1Art=d.art.find(r=>r.id===b1.id);
 b1.w=5280;b1Art.w=5280; // x960..6240; real apertures allow descending the ramps.
 let localId=-33000;
 const level=(name,x,y,w,h=50,hard=false)=>{const r={id:localId--,name,x,y,w,h,rail:false,underWestGrey:true};(hard?d.solids:d.platforms).push(r);d.art.push({...r,kind:'underWestBlock',layer:11,graybox:true,fill:hard?'#61717b':'#9fafb7'});return r;};
 const ramp=(name,x1,y1,x2,y2)=>{const r={id:localId--,name,x1,y1,x2,y2,rail:false,underWestGrey:true};d.stairs.push(r);d.art.push({...r,kind:'stairs',layer:11,graybox:true,fill:'#9fafb7'});return r;};
 level('West B1 middle deck',6600,7040,3240);level('West B1 east deck',10200,7040,744);
 ramp('Valve station middle B2-B1',5800,7808,6600,7040);
 ramp('Valve station east B2-B1',9600,7808,10200,7040);
 // Retain all movable/explosive boxes and their IDs, but clear the fast approach
 // and the new middle opening. The two former east B2 boxes move to the B1 west bay.
 for(const b of d.crates){
  if(b.x===8420&&b.y>=7456){b.x=3400;b.y-=768;}
  if(b.x===6470&&b.y===6864)b.x=5850;
 }
 const covers=[
  level('V2 pump footing cover',6480,7632,120,176,true),
  level('V1 valve pier cover',7660,7632,120,176,true),
  level('V3 pipe plinth cover',7730,6864,120,176,true),
  level('V4 main pier cover',10570,6864,120,176,true),
 ];
 // Top-hung ribs distinguish the service passages; clear height remains >=472.
 level('B1 west narrow header',3160,6376,256,192,true);
 level('B1 middle narrow header',6100,6376,256,192,true);
 level('B2 pump narrow header',4150,7090,256,192,true);
 level('B2 intake narrow header',8050,7090,256,160,true);
 level('B2 low maintenance sill',3900,7760,240,48,true);
 const vents=(id,xs,y)=>xs.map((x,i)=>({id:id+'-'+(i+1),x:x-56,y:y-32,w:112,h:32,feet:y}));
 const branch=(id,valveId,color,xs,feet,valveX)=>({id,valveId,color,collision:false,vents:vents(id,xs,feet),pipe:[
  {x:Math.min(...xs,valveX)-80,y:feet-288,w:Math.max(...xs,valveX)-Math.min(...xs,valveX)+160,h:48},
  ...[...xs,valveX].map(x=>({x:x-20,y:feet-240,w:40,h:x===valveX?205:208})),
 ]});
 const valve=(id,kind,x,feet,color,groupId)=>({id,kind,x,feet,w:140,h:140,wheelDiameter:140,wheelCenterY:feet-70,color,groupId,collision:false});
 d.underWestValveStation={
  version:2,status:'greybox-awaiting-user',bounds:[160,6376,11104,1700],
  valves:[valve('V1','branch',7350,7808,'#6eada0','N1'),valve('V2','branch',6800,7808,'#719ab7','N2'),valve('V3','branch',8050,7040,'#9a88b1','N3'),valve('V4','main',10320,7040,'#b7a768')],
  ventGroups:[branch('N1','V1','#6eada0',[8200,8500,8800],7808,7350),branch('N2','V2','#719ab7',[4600,4900,5200],7808,6800),branch('N3','V3','#9a88b1',[8500,8800,9100],7040,8050)],
  trunk:[{x:10300,y:6496,w:544,h:112},{x:10300,y:6608,w:40,h:397}],
  trunkEndsAt:[10844,6552],interfaceWalls:d.solids.filter(r=>/^Cargo chute (left|right) wall$/.test(r.name)),
  grates:[],covers,connections:d.stairs.filter(r=>r.underWestGrey),
  rooms:[
   {name:'B1 返梯大厅',floor:'B1',x:960,y:6376,w:2540,h:664},
   {name:'B1 收窄管廊',floor:'B1',x:3500,y:6376,w:2740,h:664},
   {name:'B1 支线阀室',floor:'B1',x:6600,y:6376,w:3240,h:664},
   {name:'B1 主干阀室',floor:'B1',x:10200,y:6376,w:644,h:664},
   {name:'B2 西侧检修段',floor:'B2',x:160,y:7090,w:2540,h:718},
   {name:'B2 泵组段',floor:'B2',x:2700,y:7090,w:2900,h:718},
   {name:'B2 中段阀室',floor:'B2',x:5600,y:7090,w:2400,h:718},
   {name:'B2 东侧进水段',floor:'B2',x:8000,y:7090,w:2844,h:718},
  ],
  entry:{x:10912,feet:6272,description:'Cargo ground maintenance shaft mouth; time includes falling to B2'},
  returnPath:{ramps:d.stairs.filter(r=>r.name.startsWith('B1 return ')),landing:d.platforms.find(r=>r.name==='B1 return landing')},
  routes:{V1:[{x:10912,y:6272},{x:10780,y:7808},{x:7350,y:7808}],V2:[{x:10912,y:6272},{x:10780,y:7808},{x:6800,y:7808}],V3:[{x:10912,y:6272},{x:10780,y:7808},{x:9600,y:7808},{x:10240,y:7040},{x:9730,y:7040,jump:true},{x:8050,y:7040}],V4:[{x:10912,y:6272},{x:10780,y:7808},{x:9600,y:7808},{x:10320,y:7040}]},
  behaviour:'Draft only; valve hits, ownership, boost and return opening stay with boss-core after greybox confirmation.',
 };

}

