import { DOCK_REPAIR_SEGMENTS } from "./dock.repair.js";
// Rear support art shared by the static repaired view and completed live repair rows.
// Templates have no IDs or physics; each consumer owns its display-object identity.
export const DOCK_REPAIR_SUPPORTS=Object.freeze([
 {kind:'roomBay',graybox:true,region:'dock',rail:false,dockSupportId:'dock-long',x:15740,y:5880,w:24,h:48,fill:'#516d60',layer:7},
 {kind:'roomBay',graybox:true,region:'dock',rail:false,dockSupportId:'dock-long',x:16356,y:5880,w:24,h:48,fill:'#516d60',layer:7},
 {kind:'roomBay',graybox:true,region:'dock',rail:false,dockSupportId:'dock-r3',x:16168,y:5168,w:16,h:32,fill:'#516d60',layer:7},
 {kind:'roomBay',graybox:true,region:'dock',rail:false,dockSupportId:'dock-r4',x:15544,y:4788,w:16,h:230,fill:'#516d60',layer:7},
 {kind:'roomBay',graybox:true,region:'dock',rail:false,dockSupportId:'dock-r5',x:15640,y:4668,w:16,h:72,fill:'#516d60',layer:7},
 {kind:'stairs',graybox:true,region:'dock',rail:false,dockSupportId:'dock-r1',x1:16840,y1:5256,x2:16920,y2:5354.6666666667,fill:'#516d60',layer:7},
 {kind:'stairs',graybox:true,region:'dock',rail:false,dockSupportId:'dock-r2',x1:16620,y1:5152,x2:16680,y2:5256,fill:'#516d60',layer:7}
].map(template=>Object.freeze(template)));
// Approved functional heat envelopes; independent of collision and presentation.
export const DOCK_HEAT_ZONES=Object.freeze([
 {id:'P',boxes:[[17780,6336,2940,1472]]},
 {id:'S1',boxes:[[17240,4144,3480,2128],[12180,6320,5540,1488]]},
 {id:'S2',boxes:[[14680,4144,2560,2128]]},
 {id:'S3',boxes:[[12180,4144,2500,2176]]},
 {id:'S4',boxes:[[12180,3856,8540,240],[19400,2560,1000,1536]]}
].map(zone=>Object.freeze({id:zone.id,boxes:Object.freeze(zone.boxes.map(rect=>Object.freeze(rect)))})));
const dockReviewQuery=typeof location!=='undefined'?new URLSearchParams(location.search):new URLSearchParams();
const DOCK_REVIEW_STATE=['intact','repaired'].includes(dockReviewQuery.get('dockState'))?dockReviewQuery.get('dockState'):'damaged';
// The hull mask remains independent of the approved enclosed engine heat zone.
const LEGACY_SHIP_HULL=[[13460,5408],[16420,5408],[16420,5512],[17040,5512],[17040,5408],[20670,5408],[20670,5840],[20575,6170],[20320,6380],[19920,6464],[14200,6464],[13860,6350],[13640,6140],[13530,5840]];
const LEGACY_CABIN=[[17080,5448],[19560,5448],[19560,6432],[17080,6432]];
export const SHIP_HULL=[[12100,4096],[20800,4096],[20800,7808],[20400,7900],[12500,7900],[12100,7808]];
// The approved engine rectangle also applies to the default large-ship greybox.
export const CABIN=[[17780,6336],[20720,6336],[20720,7808],[17780,7808]];
export function pointInPolygon(x,y,points){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
export function bodyInCabin(b){
 // Clip the cabin polygon against the body; positive area excludes mere edge contact.
 let poly=CABIN;
 for(const [axis,limit,sign] of [[0,b.x,1],[0,b.x+b.width,-1],[1,b.y,1],[1,b.y+b.height,-1]]){
  const next=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[j],z=poly[i],ai=(a[axis]-limit)*sign>=0,zi=(z[axis]-limit)*sign>=0;
   if(ai!==zi){const f=(limit-a[axis])/(z[axis]-a[axis]);next.push([a[0]+f*(z[0]-a[0]),a[1]+f*(z[1]-a[1])]);}if(zi)next.push(z);
  }poly=next;if(poly.length<3)return false;
 }
 return Math.abs(poly.reduce((sum,a,i)=>{const z=poly[(i+1)%poly.length];return sum+a[0]*z[1]-z[0]*a[1];},0))>1;
}


function buildDockLegacy(ctx){
 const {d,deck,stair,wall,solid,part,column,light,crate,nextId}=ctx;
 const grey={graybox:true,region:'dock',rail:false};
 const repairTargets=[];
 const closedWall=(name,x,y,w,h)=>{const r=solid(name,x,y,w,h,grey);d.art.push({...r,kind:'roomBay',fill:'#69808b',layer:11});return r;};
 d.ship.interior=SHIP_HULL;
 d.ship.dockGreybox={approved:true,terminal:{x:14600,y:6432,activation:{x:14480,y:6312,w:240,h:120}},engineControls:{start:17200,safety:19200,feet:6432},room:{x:17040,y:5408,w:2560,h:1024},repair:{targets:repairTargets,state:'idle'}};
 const fragment=(name,range,repaired,y,phase)=>{
  const r=deck(name,range[0],y,range[1]-range[0],42,false,grey);
  r.dockRepairId=r.id;d.art.find(o=>o.id===r.id).dockRepairId=r.id;
  repairTargets.push({id:r.id,kind:'platform',phase,initial:{x:r.x,y:r.y,w:r.w,h:r.h},repaired:{x:repaired[0],y,w:repaired[1]-repaired[0],h:42}});
 };
 const brokenStair=(name,a,b,gaps,phase)=>{
  const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const spans=[[0,gaps[0][0]],[gaps[0][1],gaps[1][0]],[gaps[1][1],1]];
  const half=15/Math.abs(b[0]-a[0]);
  const centers=gaps.map(g=>(g[0]+g[1])/2);
  const grown=[[0,centers[0]-half],[centers[0]+half,centers[1]-half],[centers[1]+half,1]];
  spans.forEach((span,i)=>{
   const p=at(span[0]),q=at(span[1]);stair(name+' '+(i+1),...p,...q,grey);
   const r=d.stairs.at(-1),rp=at(grown[i][0]),rq=at(grown[i][1]);r.dockRepairId=r.id;d.art.find(o=>o.id===r.id).dockRepairId=r.id;
   repairTargets.push({id:r.id,kind:'stairs',phase,initial:{x1:p[0],y1:p[1],x2:q[0],y2:q[1]},repaired:{x1:rp[0],y1:rp[1],x2:rq[0],y2:rq[1]}});
  });
 };
 // CENTRAL DOCK: deep drydock, three cutaway decks, actual ship hull and wheelhouse.
 deck('dock west rim',11264,6272,1350,100,true);deck('dock east rim',21020,6272,996,100,true);
 deck('drydock floor',12500,6848,8450,128,true);
 for(const [x,y,w] of [[12920,6464,200],[13220,6656,220],[20300,6656,240]])deck('dock stair landing',x,y,w,55);
 for(const a of [[12614,6272,13000,6464],[13000,6464,13300,6656],[13300,6656,13600,6848],[20000,6848,20400,6656],[20400,6656,21020,6272]])stair('Drydock stair',...a);
 wall(13460,5408,7210,1056,0,SHIP_HULL);
 // Continuous visible inner walls have no stepping lips; the curved shell is background only.
 closedWall('Ship bow wall',13390,5408,70,1024);
 // The inaccessible aft void is sealed visibly, so a Blink cannot strand a unit in it.
 closedWall('Ship stern wall',19680,5408,1060,1066);
 deck('Ship inner keel',13460,6464,7280,56,true,grey);
 deck('Cold shore roof',13320,5408,260,42,false,grey);
 // Fallen plates remain at their damaged elevation after repair. Only their landing area grows.
 const middle=[[[13680,13780],[13680,13850],5888],[[13950,14050],[13910,14090],6000],[[14170,14250],[14130,14260],5968],[[14300,14500],[14290,14500],5888],[[14680,14940],[14680,15000],6048],[[15120,15220],[15060,15280],5984],[[15400,15520],[15340,15580],5888],[[15720,15820],[15660,15880],6032],[[16020,16180],[15940,16260],5968],[[16400,16490],[16320,16580],6048],[[16710,17000],[16640,17000],5888]];
 middle.forEach((p,i)=>fragment('Cold middle fragment '+(i+1),p[0],p[1],p[2],'A'));
 const roof=[[[14640,14960],[14600,15020],5408],[[15180,15400],[15080,15450],5536],[[15640,15820],[15510,15900],5440],[[16120,16260],[16120,16320],5408],[[16480,16640],[16360,16740],5568],[[16860,17000],[16780,17000],5408]];
 roof.forEach((p,i)=>fragment('Cold roof fragment '+(i+1),p[0],p[1],p[2],'B'));
 deck('Cold lower floor',13460,6432,3620,42,true,grey);
 deck('Engine lower floor',17080,6432,2520,42,true,grey);
 deck('Aft lower floor',19600,6432,1070,42,true,grey);
 deck('Engine sealed roof',17040,5408,2560,42,true,grey);
 deck('Aft roof',19600,5408,1070,42,false,grey);
 closedWall('Engine left upper wall',17000,5408,80,240);
 closedWall('Engine left middle wall',17000,5888,80,304);
 closedWall('Engine right sealed wall',19600,5408,80,1024);
 brokenStair('C1 lower broken stair',[15220,6432],[14500,5888],[[.25,.375],[.65,.775]],'A');
 brokenStair('C1 upper broken stair',[14300,5888],[13580,5408],[[.375,.5],[.69,.815]],'B');
 brokenStair('C3 upper broken stair',[15420,5888],[16120,5408],[[260/700,320/700],[500/700,560/700]],'B');
 deck('Engine middle west landing',17080,5888,260,42,false,grey);
 deck('Engine middle east landing',17520,5888,580,42,false,grey);
 stair('Engine internal stair',18040,6432,17340,5888,grey);
 d.art.push({id:nextId(),kind:'roomBay',...grey,x:17750,y:5520,w:1200,h:650,fill:'#314652',layer:7});
 d.art.push({id:nextId(),kind:'roomBay',...grey,x:14540,y:6312,w:120,h:120,fill:'#3f6d65',layer:7});
 part('wheelhouse',18920,3900,2.45,7);deck('Wheelhouse roof',19080,4290,1180,40);deck('Wheelhouse balcony',18880,5020,1640,40);
 stair('Wheelhouse access',18880,5408,19800,5020);stair('Wheelhouse upper',20000,5020,19200,4290);
 for(const x of [12800,20780])column(x,3200,3072,180);deck('Dock portal crane',12680,3200,8500,150);
 for(const [x,y,w] of [[12800,4512,980],[20020,4512,980],[14600,4048,1100]])deck('Portal service ledge',x,y,w,64);
 // An inspection stair at each gantry side gives access without relying on a free teleport.
 stair('Portal west 1',12850,5408,13670,4512);stair('Portal west 2',13670,4512,12880,3860);deck('Portal mid landing',12780,3860,500,42);stair('Portal west 3',12880,3860,13700,3200);
 d.ship.hoist={x:15770,y:4310,w:1760,h:620};
 part('hoist',15900,3270,1.25,8);
 d.art.push({id:nextId(),kind:'suspension',x:16000,y:3480,w:880,h:900,layer:8});
 deck('Ship stern boarding lip',20600,5408,220,42);
 for(const a of [[12100,6272,13350,5408],[20770,5408,21700,6272]])stair('Boarding gangway',...a);
 crate(11440,6272,224,1,{loose:true});crate(21120,6272,224,2,{loose:true});
}

// Default approved large-ship geometry. Explicit states remain static comparisons.
export function buildDock(ctx){
 const {d,deck,stair,solid,crate,nextId}=ctx;
 const state=DOCK_REVIEW_STATE, repaired=state==='repaired', intact=state==='intact';
 const grey={graybox:true,region:'dock',rail:false};
 const colors={floor:'#bac2c8',wall:'#414950',slab:'#858e96',stair:'#9ba2a8',rubble:'#697178',repair:'#81b39b'};
 const block=(name,x,y,w,h,fill=colors.wall)=>{const r=solid(name,x,y,w,h,grey);d.art.push({...r,kind:'roomBay',fill,layer:11});return r;};
 const floor=(name,a,b,y,hard=false,fill=colors.floor)=>b>a?deck(name,a,y,b-a,48,hard,{...grey,fill}):null;
 const ramp=(name,a,fill=colors.stair)=>stair(name,...a,{...grey,fill});
 d.ship.interior=SHIP_HULL;
 d.dockHeatZones=DOCK_HEAT_ZONES;
 d.ship.dockGreybox={approved:false,designApproved:true,version:3,state,routeEntry:[14500,6272],
  terminal:{x:16900,y:6272,activation:{x:16780,y:6152,w:240,h:120}},
  engineControls:{start:18000,safety:20600,feet:7808},room:{x:17780,y:6336,w:2940,h:1472},
  combatClear:{x0:15740,x1:17240,y0:5947,y1:6272},requestedClearance:{rect:[15740,5772,1500,500],passed:false},repairSegments:DOCK_REPAIR_SEGMENTS,hole:[15160,16880],
  repairPreview:repaired,shortcut:['rubble','fallen lower stair','lower stair upper end','upper broken stair','hanging slab','2F','overturned armor door','deck']};
 // A quiet cutaway wall: ribs have no collision and cannot become climbing lips.
 d.art.push({id:nextId(),kind:'roomBay',...grey,x:12100,y:4096,w:8700,h:3804,fill:'#202a32',layer:7});
 for(let x=12970;x<20500;x+=870)if(x<14600||x>17320)d.art.push({id:nextId(),kind:'roomBay',...grey,x:x-24,y:4096,w:48,h:x<17700?3712:2176,fill:'#313b43',layer:7});
 const wells={4096:[13128,13832],4864:[13040,13744],5568:[13032,13736],6272:[13040,13744],7040:[13128,13832]};
 for(const y of [4096,4864,5568,6272,7040,7808]){
  const gaps=wells[y]?[wells[y]]:[];
  if(y===4096){gaps.push([17440,18144]);if(!intact)gaps.push([15160,16880]);}
  if(y===4864)gaps.push(intact?[16184,16880]:[15160,16880]);
  if(y===5568)gaps.push(intact?[15040,16880]:[14960,16880]);
  if(y===7040)gaps.push([16838,17542]);
  let cursor=12180,end=y===7040?17780:20720;
  gaps.sort((a,b)=>a[0]-b[0]);
  for(const [a,b] of gaps){floor('Dock review floor '+y,cursor,Math.min(a,end),y,y===4096||y===6272||y===7808);cursor=Math.max(cursor,b);}
  floor('Dock review floor '+y,cursor,end,y,y===4096||y===6272||y===7808);
 }
 const bulkhead=(name,x,levels)=>{for(let i=0;i<levels.length-1;i++){const a=levels[i]+48,b=levels[i+1]-480;block(name+' lintel '+i,x,a,80,b-a);}};
 bulkhead('D1',14600,[4096,4864,5568,6272,7040,7808]);
 bulkhead('D2',17240,[4096,4864,5568,6272]);bulkhead('D3',19320,[4096,4864,5568,6272]);bulkhead('D4',16160,[6272,7040,7808]);
 for(const x of [12100,20720]){block('Ship outer wall upper',x,4096,80,1756);block('Ship outer wall lower',x,6272,80,1628);}
 block('Ship keel',12180,7808,8540,92);
 const bow=[[12680,7808,13832,7040],[14192,7040,13040,6272],[12680,6272,13736,5568],[14096,5568,13040,4864],[12680,4864,13832,4096]];
 bow.forEach((r,i)=>ramp('Bow intact stair '+i,r));
 for(const [x,y,w] of [[13832,7040,360],[13736,5568,360],[12680,4864,360],[13832,4096,360],[17542,7040,360]])floor('Dock review stair transfer',x,x+w,y);
 ramp('Lower return stair',[16390,7808,17542,7040]);ramp('Upper inspection stair',[18592,4864,17440,4096]);
 const cargo=[[15824,6272,16880,5568],[17240,5568,16184,4864]];
 if(intact)cargo.forEach((r,i)=>ramp('Cargo intact stair '+i,r));
 else{
  // The blast collapses only the lower fragment into the wall-supported debris.
  // Its high end remains on the old stair line, above the whole 325-high arena.
  ramp('Rubble approach',[14680,6272,15040,6020],colors.rubble);
  ramp('Rubble fallen plate',[15040,6020,15160,6120],colors.rubble);
  ramp('Fallen lower stair on rubble',[15160,6120,15740,5880]);
  for(let x=14680;x<15740;x+=40){const y=x<15040?6272-(x-14680)*252/360:x<15160?6020+(x-15040)*100/120:6120-(x-15160)*240/580;d.art.push({id:nextId(),kind:'roomBay',...grey,x,y:y+40,w:40,h:Math.max(0,6272-y-40),fill:colors.rubble,layer:7});}
  ramp('Original lower stair upper end',[16380,5901.3333333333,16880,5568]);
  ramp('Original upper stair low end',[16880,5328,17240,5568]);
  ramp('Original upper stair high end',[16184,5180,16480,5104]);
  ramp('Hanging 2F plate',[15160,4864,16184,5180],colors.slab);
  // An overturned armor hatch stays hinged to the original deck lip.
  ramp('Overturned armor hatch',[15640,4620,15160,4096],colors.slab);
  if(repaired){
   for(const segment of DOCK_REPAIR_SEGMENTS){
    const [x,y,w,h]=segment.rect;
    const row=floor('Repair '+segment.id,x,x+w,y,false,colors.repair);
    row.dockRepairId=segment.id;d.art.find(o=>o.id===row.id).dockRepairId=segment.id;
   }
   // Rear supports visibly join surviving structure, with no new collision.
   for(const template of DOCK_REPAIR_SUPPORTS)d.art.push({id:nextId(),...template});

  }
 }
 // Main engine is a solid 620-high block over a real 480-high passage.
 block('Engine housing upper',18400,6708,1700,620,colors.floor);
 block('Engine left upper seal',17700,6272,80,348);block('Engine left middle seal',17700,7040,80,348);block('Engine left bottom seal',17700,7808,80,92);
 floor('H2 west landing',17780,17902,7040);ramp('H2 engine-top access',[17902,7040,18400,6708]);
 floor('dock west rim',11264,12100,6272,true);floor('dock east rim',20800,22016,6272,true);
 // 2026-10-04: fill only the closed exterior air below the G shores (Claude003).
 // Fixed negative IDs preserve the shared positive allocator and every frozen route.
 for(const [id,name,x,w] of [
  [-38001,'Dock exterior bow foundation',11384,716],
  [-38002,'Dock exterior stern foundation',20800,1080]
 ]){
  const row={id,name,x,y:6320,w,h:656,...grey,dockExteriorSeal:true};
  d.solids.push(row);d.art.push({...row,kind:'roomBay',fill:'#202a32',layer:11});
 }
 crate(11440,6272,224,1,{loose:true});crate(21120,6272,224,2,{loose:true});
}
