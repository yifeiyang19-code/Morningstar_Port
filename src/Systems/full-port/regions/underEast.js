import {buildDockBasementInterface} from './interfaces.js';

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
 const console={id:'underEast-console',x:30480,y:floorY,owner:'boss-core',implemented:false,
  bounds:{x:30340,y:floorY-128,w:280,h:128},collision:false};
 block('UnderEast control room console pedestal',console.bounds.x+32,console.bounds.y+40,216,88,'#8d967d',7,{controlRoomEquipment:true,anchorId:console.id});
 block('UnderEast control room console top',console.bounds.x,console.bounds.y,280,40,'#bbc6a7',7,{controlRoomEquipment:true,anchorId:console.id});
 const screens={bounds:{x:29600,y:6940,w:1600,h:500},panels:[],collision:false};
 block('UnderEast control room monitor wall',screens.bounds.x,screens.bounds.y,screens.bounds.w,screens.bounds.h,'#46565f',7,{controlRoomEquipment:true});
 for(let row=0;row<2;row++)for(let column=0;column<4;column++){
  const panel={id:'underEast-screen-'+(row*4+column+1),x:29616+column*396,y:6956+row*242,w:380,h:226};
  screens.panels.push(panel);
  block('UnderEast control room monitor placeholder',panel.x,panel.y,panel.w,panel.h,'#607986',7,{controlRoomEquipment:true,anchorId:panel.id});
 }
 const sceneryDoor={id:'underEast-scenery-door',x:31360,y:floorY-360,w:180,h:360,collision:false,opensRoute:false};
 block('UnderEast control room reinforced door placeholder',sceneryDoor.x,sceneryDoor.y,sceneryDoor.w,sceneryDoor.h,'#757f85',7,{controlRoomEquipment:true,anchorId:sceneryDoor.id});
 // Three practical equipment groups, all backdrop placeholders with no cover.
 // New equipment stays west of both shaft/call layouts and leaves the console exposed.
 const equipment=[
  {id:'underEast-communications',name:'通信柜',group:'communication',bounds:{x:29552,y:7448,w:152,h:360},function:'port-telemetry-routing',fill:'#526e81'},
  {id:'underEast-record-server',name:'监控记录服务器',group:'communication',bounds:{x:29728,y:7448,w:216,h:360},function:'port-camera-record-storage',fill:'#526e81'},
  {id:'underEast-spare-battery',name:'备用电池柜',group:'energy',bounds:{x:30080,y:7552,w:200,h:256},function:'control-room-spare-power',fill:'#928763'},
  {id:'underEast-monitor-rack',name:'监控信号机架',group:'communication',bounds:{x:30880,y:7504,w:80,h:304},function:'monitor-signal-distribution',fill:'#526e81'},
  {id:'underEast-service-panel',name:'电气检修面板',group:'maintenance',bounds:{x:31080,y:7448,w:200,h:322},function:'control-room-electrical-service',fill:'#6d826b'},
 ].map(e=>({...e,collision:false,interaction:false}));
 for(const e of equipment){
  const b=e.bounds;
  block('UnderEast control room '+e.name,b.x,b.y,b.w,b.h,e.fill,7,{controlRoomEquipment:true,anchorId:e.id,equipmentGroup:e.group});
 }
 const regionProposal={bounds:[29376,6376,3072,1816],entry:[30480,7808],owner:'map-art'};
 const actualRegion=d.regions.find(r=>r.id==='underEast');
 const sameCoordinates=(actual,expected)=>actual?.length===expected.length&&expected.every((value,index)=>actual[index]===value);
 regionProposal.pending=!sameCoordinates(actualRegion?.bounds,regionProposal.bounds)||!sameCoordinates(actualRegion?.entry,regionProposal.entry);
 // Positions only: boss-core owns console rules, batteries, pulses and learning.
 d.underEastControlRoom={
  graybox:true,bounds:{x:left,y:ceilingY,w:right-left,h:floorY+80-ceilingY},interior,
  floor,ceiling:{y:ceilingY,bottom:ceilingBottom,thickness:64,segments:ceilings},clearHeight:interior.h,
  sideWalls,roofBacking,floorBacking,exteriorSeal,console,screens,sceneryDoor,equipment,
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
