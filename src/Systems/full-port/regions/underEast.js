import {buildDockBasementInterface} from './interfaces.js';

// 2026-10-04: crop only after the approved large ship and its closed shell
// actually exist in this layout. An older map-east checkout must keep its seal.
const DOCK_TRIM_HULL=[[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]];
const DOCK_TRIM_SHELL=[
 ['Ship outer wall lower',12100,6272,80,1628],
 ['Ship outer wall lower',20720,6272,80,1628],
 ['Ship keel',12180,7808,8540,92],
];
function cropDockBasement(d,dockSeal,exteriorSeal){
 const original=[11384,7040,10632,1030];
 const coordinatesMatch=(a,b)=>Array.isArray(a)&&a.length===b.length&&
  a.every((value,index)=>Array.isArray(value)?coordinatesMatch(value,b[index]):value===b[index]);
 const hullReady=coordinatesMatch(d.ship.interior,DOCK_TRIM_HULL);
 const shell=DOCK_TRIM_SHELL.map(([name,...r])=>d.solids.find(o=>o.name===name&&
  coordinatesMatch([o.x,o.y,o.w,o.h],r)));
 const shellReady=shell.every(Boolean),ready=hullReady&&shellReady;
 const cornerPolygons=[
  [[12100,7808],[12500,7900],[12100,7900]],
  [[20800,7808],[20800,7900],[20400,7900]],
 ];
 const retainedPolygons=[
  [[11384,7040],[12100,7040],[12100,7808],[12500,7900],[11384,7900]],
  [[20800,7040],[22016,7040],[22016,7900],[20400,7900],[20800,7808]],
  [[11384,7900],[22016,7900],[22016,8070],[11384,8070]],
 ];
 const trim={status:ready?'applied':'pending',hullReady,shellReady,original,
  sourceShipCommit:'9ab6f203cedbc7956cafb4707151ae977ec1a3b5',
  hull:DOCK_TRIM_HULL.map(p=>[...p]),retainedPolygons,cornerPolygons,
  legacyId:dockSeal.id,extraSolidIds:[],cornerArtIds:[],
  collisionShellIds:ready?shell.map(o=>o.id):[],newEntrances:false,newPlatforms:false,
  sharedRoofOwner:'map-art',sharedRoofPending:d.solids.some(o=>o.name==='Dock sealed basement roof'&&
   coordinatesMatch([o.x,o.y,o.w,o.h],[11384,6976,10632,64])),
  upperDrydockAirBand:{range:[11384,6320,10632,656],owner:'map-art / map-dock',outsideThisCrop:true},
 };
 if(!ready)return trim;
 // Consume the same historical allocator ID. Only the first retained rectangle
 // uses it; the extra pieces never advance the shared sequential allocator.
 const left={x:11384,y:7040,w:716,h:860};
 Object.assign(dockSeal,left,{dockBasementTrim:true});
 Object.assign(d.art.find(o=>o.id===dockSeal.id),left,{dockBasementTrim:true});
 for(const [id,name,x,y,w,h] of [
  [-46001,'East control room closed Dock basement east',20800,7040,1216,860],
  [-46002,'East control room closed Dock basement bottom',11384,7900,10632,170],
 ]){
  const r={id,name,x,y,w,h,graybox:true,region:'underEast',dockBasementTrim:true};
  d.solids.push(r);d.art.push({...r,kind:'underEastBlock',fill:'#344854',layer:11});
  exteriorSeal.push(r);trim.extraSolidIds.push(id);
 }
 // The exact two triangular corners are presentation only. Their entire area
 // is already solid in the unchanged ship lower walls / keel above; creating
 // hundreds of tiny staircase bodies would add no collision coverage.
 cornerPolygons.forEach((poly,index)=>{
  const id=-46003-index,x=index?20400:12100;
  d.art.push({id,name:'East closed Dock basement cut corner '+(index+1),
   kind:'underEastSealCorner',graybox:true,region:'underEast',x,y:7808,w:400,h:92,
   poly,fill:'#344854',layer:11,collision:false,dockBasementTrim:true});
  trim.cornerArtIds.push(id);
 });
 return trim;
}

export function buildUnderEast(ctx){
 const {d,rect,deck,solid}=ctx;
 const left=29376,right=32448,wallWidth=96,floorY=7808;
 const ceilingY=6744,ceilingBottom=6808;
 const lift=d.lifts.find(l=>l.id==='east');
 if(!lift)throw new Error('UnderEast control room requires the actual east lift specification.');
 const liftX=lift.x,liftWidth=lift.w;
 const outsideShaft=(x,w)=>[
  [x,Math.max(0,Math.min(x+w,liftX)-x)],
  [Math.max(x,liftX+liftWidth),Math.max(0,x+w-Math.max(x,liftX+liftWidth))],
 ].filter(([,width])=>width>0);
 const interior={x:left+wallWidth,y:ceilingBottom,w:right-left-2*wallWidth,h:floorY-ceilingBottom};
 const block=(name,x,y,w,h,fill,layer=11,extra={})=>{
  const r=rect(name,x,y,w,h,{kind:'underEastBlock',graybox:true,region:'underEast',fill,layer,...extra});
  d.art.push(r);return r;
 };
 const structure=(name,x,y,w,h,fill='#7d9099')=>{
  const r=solid(name,x,y,w,h,{graybox:true,region:'underEast'});
  d.art.push({...r,kind:'underEastBlock',fill,layer:11});return r;
 };
 const surface=(name,x,y,w,h,fill)=>{
  const r=deck(name,x,y,w,h,true,{graybox:true,rail:false,region:'underEast'});
  Object.assign(d.art.find(o=>o.id===r.id),{fill});return r;
 };
 // Shared Dock seals and the existing B2 lift belong to map-art and stay intact.
 buildDockBasementInterface(ctx);
 // Close the former tunnel, including its old roof voids and space under the floor.
 // Hard fill also prevents Blink from reaching an obsolete sealed air pocket.
 const exteriorSeal=[
  structure('East control room closed Dock basement',11384,7040,10632,1030,'#344854'),
  structure('East control room closed Defense basement',22016,6376,left-22016,1694,'#344854'),
 ];
 const dockBasementTrim=cropDockBasement(d,exteriorSeal[0],exteriorSeal);
 const roofBacking=[],ceilings=[];
 for(const [x,w] of outsideShaft(left,right-left)){
  roofBacking.push(structure('East control room sealed roof backing',x,6376,w,ceilingY-6376,'#344854'));
  ceilings.push(surface('East control room hard ceiling',x,ceilingY,w,64,'#81959e'));
 }
 const sideWalls=[structure('East control room west wall',left,ceilingBottom,wallWidth,interior.h)];
 // At the outermost lift position its shaft replaces the former east room wall.
 // The existing shared boundary at x=32448 still closes the world edge.
 for(const [x,w] of outsideShaft(right-wallWidth,wallWidth))
  sideWalls.push(structure('East control room east wall',x,ceilingBottom,w,interior.h));
 const floor=surface('East control room floor',left,floorY,right-left,80,'#a6bac4');
 const floorBacking=structure('East control room sealed floor backing',left,floorY+80,right-left,8070-floorY-80,'#344854');
 solid('East basement foundation',11384,8070,21064,122);
 // Flat room and equipment placeholders are drawn behind actors, never as cover.
 // The actual shaft is omitted from the backdrop to keep the car/call sites clear.
 for(const [x,w] of outsideShaft(interior.x,interior.w))
  block('UnderEast control room greybox backdrop',x,interior.y,w,interior.h,'#243743',6,{controlRoomBackdrop:true});
 // Device composition only: no platforms, solids or interaction rules are created.
 const console={id:'underEast-console',x:30480,y:floorY,owner:'boss-core',implemented:false,
  bounds:{x:30340,y:floorY-52,w:280,h:52},collision:false,tabletopY:floorY-52,
  mainScreenId:'underEast-screen-01',slopedFace:true,
  miniScreens:[{x:30372,y:floorY-82,w:72,h:30},{x:30468,y:floorY-82,w:72,h:30}]};
 const panel=(number,x,y,w,h,state,extra={})=>({id:'underEast-screen-'+String(number).padStart(2,'0'),
  number,x,y,w,h,state,collision:false,...extra});
 const panels=[
  panel(1,30192,6940,720,360,'working',{role:'main',content:'port-map'}),
  panel(2,30948,6940,280,168,'working',{role:'record',content:'gate-4-record'}),
  panel(3,29576,6940,280,168,'snow'),panel(4,29884,6940,280,168,'off'),
  panel(5,29576,7152,280,168,'snow'),panel(6,29884,7152,280,168,'off'),
  panel(7,31256,6940,280,168,'snow'),panel(8,30948,7152,280,168,'off'),
  panel(9,31256,7152,280,168,'cracked'),
  panel(10,30192,7360,240,140,'snow'),panel(11,30468,7360,240,140,'off'),
  panel(12,30744,7360,240,140,'off'),panel(13,31020,7360,240,140,'empty'),
  panel(14,31680,7300,280,168,'hanging',{angle:65,pivot:{x:31680,y:7300},pivotCorner:'top-left',
   cable:{anchor:{x:31700,y:6892},elbow:{x:31708,y:7216},attachedCorners:1}}),
  panel(15,31364,7808,280,168,'fallen',{angle:-55,pivot:{x:31364,y:7808},pivotCorner:'bottom-left'}),
 ];
 const frame={bounds:{x:29540,y:6876,w:2264,h:684},collision:false,
  cableTray:{x:29540,y:6876,w:2264,h:24},
  uprights:[29548,30164,30920,31564].map(x=>({x,y:6900,w:16,h:660})),
  rails:[{x:29548,y:6912,w:2016,h:16},{x:29548,y:7124,w:2016,h:16},
   {x:30164,y:7320,w:1400,h:16},{x:29548,y:7544,w:2256,h:16}]};
 const mainScreen={id:panels[0].id,consoleId:console.id,bounds:{x:30192,y:6940,w:720,h:360},
  contentBounds:{x:30220,y:7036,w:664,h:166},mapWorldBounds:{x:0,y:0,w:d.width,h:d.height},
  mapAspect:4,collision:false,presentationOwner:'boss-core',integrationPending:true};
 const screens={bounds:{x:29540,y:6876,w:2264,h:932},panels,frame,mainScreen,
  collision:false,compositionGreybox:false,monitoringEquipment:true,abandoned:true,
  record:{screenId:panels[1].id,gate:4,status:'LOCK CONFIRMED',heatSignals:2,frozen:true},
  cutCableEnds:[{id:'A',x:31288,y:7312},{id:'B',x:31748,y:7240},{id:'C',x:31160,y:7544}],
  fragments:[{x:31264,y:7804,w:34,h:4},{x:31520,y:7800,w:24,h:8},{x:31560,y:7804,w:18,h:4}],
  animationPlan:{implemented:true,clock:'world',working:'slow-scan-and-flicker',
   snow:{unsynchronized:true,verticalRoll:true,normalFeedMs:500},
   light:{method:'texture-overlay',working:'cyan',snow:'flickering-grey'},
   sparks:{source:'cut-cable-ends',randomIntervalMs:[4000,15000],gravity:true,groundBounces:1,damage:false}},
 };
 // Retain empty compatibility fields for consumers of the removed furniture.
 const sceneryDoor=null,equipment=[];
 const regionProposal={bounds:[29376,6376,3072,1816],entry:[30480,7808],owner:'map-art'};
 const actualRegion=d.regions.find(r=>r.id==='underEast');
 const sameCoordinates=(actual,expected)=>actual?.length===expected.length&&expected.every((value,index)=>actual[index]===value);
 regionProposal.pending=!sameCoordinates(actualRegion?.bounds,regionProposal.bounds)||!sameCoordinates(actualRegion?.entry,regionProposal.entry);
 // Positions only: boss-core owns console rules, batteries, pulses and learning.
 d.underEastControlRoom={
  graybox:false,bounds:{x:left,y:ceilingY,w:right-left,h:floorY+80-ceilingY},interior,
  floor,ceiling:{y:ceilingY,bottom:ceilingBottom,thickness:64,segments:ceilings},clearHeight:interior.h,
  sideWalls,roofBacking,floorBacking,exteriorSeal,dockBasementTrim,console,screens,sceneryDoor,equipment,
  bossSpace:{bounds:{...interior},frameHeight:400,minimumBodyClearance:400,cover:false},
  access:{only:'east-b2-lift',dockOpening:false,westUndergroundOpening:false},
  exit:{alternativeExit:null,blockedDuringBerserk:true},
  regionProposal,
  liftOpening:{x:liftX,w:liftWidth,owner:'map-art',targetX:32008,targetW:440,pendingRelocation:liftX!==32008||liftWidth!==440,
   actual:{x:liftX,w:liftWidth,stops:[...lift.stops],ys:[...lift.ys]},
   target:{x:32008,w:440,callX:31918,callSide:'left',stops:['G','B2'],ys:[6272,7808]},
   migrationRequires:['map-art-shared-ground','map-art-lift-car-and-sill','map-art-left-call-buttons'],physicalOpening:'actual-lift-spec'},
 };
}
