export const FLOORS={T:128,'5F':2560,'4F':3328,'3F':4096,'2F':4864,'1F':5568,G:6272,B1:7040,B2:7808};
export const WORLD={width:32768,height:8192};
// One boundary defines the cutaway interior, its heat and its visual mask.
// The stepped ceiling and sloped bow/stern are intentional; this is not a radius.
export const CABIN=[[13460,5408],[16420,5408],[16420,5512],[17040,5512],[17040,5408],[20670,5408],[20670,5840],[20575,6170],[20320,6380],[19920,6464],[14200,6464],[13860,6350],[13640,6140],[13530,5840]];
export const REGIONS=[
 {id:'west',name:'左塔',bounds:[160,224,3072,6048],entry:[2210,6272]},
 {id:'cargo',name:'货物区',bounds:[3232,2700,8032,3572],entry:[3330,6272]},
 {id:'dock',name:'中央码头',bounds:[11264,3000,10752,3920],entry:[14500,6432]},
 {id:'defense',name:'防御区',bounds:[22016,2400,7360,3872],entry:[22680,6272]},
 {id:'east',name:'右塔',bounds:[29376,224,3072,6048],entry:[30400,6272]},
 {id:'bridge',name:'断桥',bounds:[160,0,32288,1500],entry:[22800,128]},
 {id:'underWest',name:'西地下',bounds:[160,6376,11104,1700],entry:[1950,7808]},
 {id:'underEast',name:'东地下',bounds:[11384,6976,21064,1180],entry:[29900,7808]},
];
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
export function buildFullPort(){
 const d={...WORLD,regions:REGIONS,solids:[],platforms:[],stairs:[],walls:[],art:[],crates:[],cranes:[],lifts:[],controls:[],fans:[],turrets:[],ship:{interior:CABIN},gate:null};let id=0;
 const rect=(name,x,y,w,h,extra={})=>({id:++id,name,x,y,w,h,...extra});
 const solid=(name,x,y,w,h,extra={})=>{const r=rect(name,x,y,w,h,extra);d.solids.push(r);return r;};
 const deck=(name,x,y,w,h=40,hard=false,extra={})=>{const r=(hard?solid:((...args)=>{const q=rect(...args);d.platforms.push(q);return q;}))(name,x,y,w,h,extra);d.art.push({...r,kind:'deck',layer:11});return r;};
 const wall=(x,y,w,h,tone=.42,poly=null)=>d.walls.push(rect('plated wall',x,y,w,h,{tone,poly}));
 const part=(part,x,y,scale=1,layer=8,extra={})=>d.art.push({id:++id,kind:'part',part,x,y,scale,layer,...extra});
 const column=(x,y,h,w=96)=>d.art.push(rect('column',x,y,w,h,{kind:'column',layer:8}));
 const pipe=(x,y,w)=>d.art.push(rect('pipe',x,y,w,60,{kind:'pipe',layer:7}));
 const light=(x,y)=>part('lamp',x,y,.52,13);
 const stair=(name,x1,y1,x2,y2,extra={})=>{
   const r={id:++id,name,x1,y1,x2,y2,...extra};d.stairs.push(r);d.art.push({...r,kind:'stairs',layer:11});
   // A continuous ramp is the walking surface; no overlapping one-way stair treads.
 };
 const crate=(x,feet,h=256,color=0,extra={})=>{const w=585/275*h;d.crates.push(rect('cargo',x,feet-h,w,h,{color,...extra}));};
 const label=(text,x,y,size=62)=>d.art.push({kind:'label',text,x,y,size,layer:13,id:++id});
 const bay=(x,y,w,h)=>{wall(x,y,w,h);for(let xx=x+70;xx<x+w;xx+=720){light(xx,y+90);part('serviceDoor',xx+130,y+h-200,.65,7);}};
 // G and the two underground systems. No hidden open seam below the ship.
 deck('west ground',160,6272,1600,104,true);d.gate=deck('B1 return hatch',1760,6272,450,104,true);
 deck('west ground east',2210,6272,8734,104,true);
 deck('east ground west',22016,6272,9634,104,true);deck('east ground end',32090,6272,358,104,true);
 solid('west boundary',96,128,64,8000);solid('east boundary',32448,128,64,8000);
 // WEST: six reachable positive floors, a separate ordinary and roof lift.
 // West tower: recessed rooms, readable lift shaft and substantial outside frame.
 wall(160,128,3072,4720,.24);
 for(const x of [160,920])column(x,128,6144,x===920?112:180);
 // One exterior pier, wholly inside the region edge. Rear structure does not
 // block the G / 1F exits or hide a jumping actor. No duplicate portal legs.
 const westEdge=REGIONS.find(r=>r.id==='west').bounds;
 d.art.push({kind:'sampleColumn',name:'West exterior pier',x:westEdge[0]+westEdge[2]-180,y:128,w:160,h:6144,layer:8,id:++id});
 for(const [y,h] of [[4864,704],[5568,704]])d.art.push({kind:'roomBay',name:'West enclosed interior',x:960,y,w:2112,h,tone:.42,layer:6,id:++id});
 for(const [x,w] of [[900,860],[2210,1022]])d.art.push({kind:'sampleDeck',x,y:6272,w,h:112,layer:11,id:++id});
 const fs=['G','1F','2F','3F','4F','5F'];
 for(const f of fs){const y=FLOORS[f];
   if(f==='1F'||f==='2F'){
     // The stairwell is a real opening. The diagonal ends flush at the right landing,
     // A full single-jump envelope (680^2 / (2*900)), actor height and fascia
     // fit beneath the cut-back west lip; the opening is crossed with two jumps.
     for(const [x,w,suffix] of [[880,800,'west'],[2500,732,'arrival']]){
       const r=deck('West '+f+' '+suffix,x,y,w,64,false,{rail:false});d.art.find(o=>o.id===r.id).kind='sampleDeck';
     }
   }else if(f!=='G')deck('West '+f,880,y,2352,64,false,{rail:false});
   label(f,995,y-145,120);for(const x of [1030,2070,2820])light(x,y-230);
 }
 for(let i=0;i<fs.length-1;i++){const low=FLOORS[fs[i]],high=FLOORS[fs[i+1]],mid=(low+high)/2;
   if(i<2)stair('West corridor '+fs[i]+'-'+fs[i+1],1100,low,2500,high,{rail:false});
   else{stair('West stair '+i+'a',1100,low,1820,mid,{rail:false});deck('West landing '+i,1760,mid,220,30,false,{rail:false});stair('West stair '+i+'b',1900,mid,1180,high,{rail:false});}
 }
 d.lifts.push({id:'west',x:400,w:480,stops:fs,ys:fs.map(f=>FLOORS[f]),initial:'5F',rule:'west'});
 d.lifts.push({id:'crown',x:2770,w:300,stops:['5F','T'],ys:[2560,128],initial:'5F',rule:'crown',requiresG:true});
 d.controls.push({id:'G',kind:'power',x:2280,y:6272,seconds:90});
 deck('west lift landing',400,2560,480,30,false,{rail:false});deck('roof lift lower landing',2730,2560,410,30,false,{rail:false});
 d.shuttle={x:3260,y:4864,w:270,min:3260,max:4560};deck('Cargo shuttle stop',4420,4864,360,40);
 d.controls.push({id:'shuttle-west',kind:'shuttle',x:3190,y:4864},{id:'shuttle-cargo',kind:'shuttle',x:4570,y:4864});
 // CARGO: load-bearing shelves with vertical wells, alternating box heights and roof paths.
 // Crates retain their source aspect; each load rests on a real crate or structural shelf.
 const cargoShelf=(x,y,w)=>{const r=deck('Cargo load deck',x,y,w,96);const a=d.art.find(o=>o.id===r.id);a.kind='sampleDeck';
   for(const xx of [x+28,x+w-136]){
     // In the review slice, terminate each upright on the first real supporting
     // deck; the lower bay has its own legs. Other Cargo bays stay unchanged.
     const support=xx<4960?d.platforms.filter(p=>p.name==='Cargo load deck'&&p.y>y&&xx>=p.x&&xx+136<=p.x+p.w).sort((a,b)=>a.y-b.y)[0]:null;
     d.art.push({kind:'sampleColumn',name:'Cargo shelf upright',supports:r.id,bearing:support?.id??'ground',x:xx,y:y+96,w:136,h:(support?.y??6272)-y-96,layer:8,id:++id});
   }};
 const stack=(x,feet,n,color=0)=>{for(let j=0;j<n;j++)crate(x,feet-j*256,256,(j+color)%3,{loose:j===0,cluster:'cargo'});};
 for(const [x,y,w] of [[3490,5504,1780],[5700,5504,1920],[8090,5504,2450],[4110,4736,1780],[6280,4736,1780],[8500,4736,1930],[4780,3968,1320],[7010,3968,1650],[9220,3968,1550]])cargoShelf(x,y,w);
 for(const [x,n,c] of [[3490,1,0],[4070,2,1],[4700,1,0],[5770,2,0],[6350,1,2],[7020,2,1],[8170,1,0],[8750,2,1],[9400,1,0],[9980,2,2]])stack(x,6272,n,c);
 for(const [x,n,c] of [[3530,2,1],[4130,1,0],[5750,1,0],[6340,2,1],[7010,1,0],[8150,1,2],[8740,2,0],[9380,1,1],[9980,2,0]])stack(x,5504,n,c);
 for(const [x,n,c] of [[4500,1,0],[5090,2,1],[6330,1,2],[6920,2,0],[7510,1,1],[8560,1,0],[9220,2,1],[9820,1,2]])stack(x,4736,n,c);
 for(const [x,n,c] of [[4830,1,1],[7060,1,0],[7650,2,1],[8260,1,0],[9270,1,2],[9860,2,0]])stack(x,3968,n,c);
 // Low-contrast warehouse bays sit behind cargo; foreground shelf edges remain dominant.
 for(const [x,y,w,h] of [[3510,5632,1720,590],[5710,5632,1860,590],[4130,4864,1710,590],[6300,4864,1710,590]])d.art.push({kind:'roomBay',x,y,w,h,tone:x<4960?.13:.36,layer:6,id:++id});
 for(const [x,y] of [[3570,5480],[5190,5480],[5780,5480],[7490,5480],[4180,4710],[5800,4710],[6370,4710],[7950,4710]]){light(x,y+125);if(x>=5000)part('sampleEquipment',x+100,y+210,.48,7);}
 for(const [x,top,w,loadX,loadBottom] of [[4880,3456,1920,6150,4480],[7560,3104,2270,8250,4190],[9710,3760,1320,9950,5130]]){
   column(x,top,6272-top,104);column(x+w-104,top,6272-top,104);deck('Cargo gantry',x,top,w,94);
   d.cranes.push({id:'C'+(d.cranes.length+1),x,top,w,loadX,loadY:loadBottom-304,loadW:545,loadH:256,clawY:loadBottom-370});light(x+80,top+100);light(x+w-130,top+100);
 }
 for(const [x,y,w] of [[4520,4864,360],[5950,4480,320],[7850,3500,320],[10500,4320,300]])deck('Cargo transfer ledge',x,y,w,64,false,{rail:x>=5000});
 // CENTRAL DOCK: deep drydock, three cutaway decks, actual ship hull and wheelhouse.
 deck('dock west rim',11264,6272,1350,100,true);deck('dock east rim',21020,6272,996,100,true);
 deck('drydock floor',12500,6848,8450,128,true);
 for(const [x,y,w] of [[12920,6464,200],[13220,6656,220],[20300,6656,240]])deck('dock stair landing',x,y,w,55);
 for(const a of [[12614,6272,13000,6464],[13000,6464,13300,6656],[13300,6656,13600,6848],[20000,6848,20400,6656],[20400,6656,21020,6272]])stair('Drydock stair',...a);
 wall(13460,5408,7210,1056,.65,CABIN);
 // Thin collision strips follow the actual irregular cabin walls, not its AABB.
 for(let y=5408;y<6464;y+=32){const scan=y+16,xs=[];for(let i=0,j=CABIN.length-1;i<CABIN.length;j=i++){const a=CABIN[i],b=CABIN[j];if((a[1]>scan)!==(b[1]>scan))xs.push(a[0]+(b[0]-a[0])*(scan-a[1])/(b[1]-a[1]));}if(xs.length){const l=Math.min(...xs),r=Math.max(...xs);solid('Ship bow wall',l-70,y,70,32);solid('Ship stern wall',r,y,70,32);}}
 deck('Ship inner keel',14200,6464,5720,56,true);
 // Hull rim parts keep their source aspect, and extend using a repeated keel middle.
 part('bow',12900,5408,2.40,12);part('stern',19920,5440,2.40,12);
 d.art.push({id:++id,kind:'keel',x:14370,y:6470,w:5600,h:185,layer:12});
 for(const x of [14100,15700,17700,19500])part('keelSupport',x,6615,.70,8);
 for(let x=13800;x<20200;x+=700){column(x,5430,990,50);light(x+100,5480);}
 for(const [x,y,w] of [[13320,5408,3100],[17040,5408,3630],[13680,5888,1940],[16200,5888,1320],[19100,5888,1250],[13960,6432,2570],[17600,6432,2500]])deck('Ship deck',x,y,w,42);
 // The aft lower floor continues beneath the engine; side gaps retain stair access.
 deck('engine foundation floor',16530,6432,1070,42);
 for(const a of [[14350,6432,15100,5888],[17050,5888,17800,5408],[19500,5408,20200,5888],[20100,5888,19250,6432]])stair('Ship internal stair',...a);
 part('wheelhouse',18920,3900,2.45,7);deck('Wheelhouse roof',19080,4290,1180,40);deck('Wheelhouse balcony',18880,5020,1640,40);
 stair('Wheelhouse access',18880,5408,19800,5020);stair('Wheelhouse upper',20000,5020,19200,4290);
 for(const x of [12800,20780])column(x,3200,3072,180);deck('Dock portal crane',12680,3200,8500,150);
 for(const [x,y,w] of [[12800,4512,980],[20020,4512,980],[14600,4048,1100]])deck('Portal service ledge',x,y,w,64);
 // An inspection stair at each gantry side gives access without relying on a free teleport.
 stair('Portal west 1',12850,5408,13670,4512);stair('Portal west 2',13670,4512,12880,3860);deck('Portal mid landing',12780,3860,500,42);stair('Portal west 3',12880,3860,13700,3200);
 d.ship.hoist={x:15770,y:4310,w:1760,h:620};
 part('hoist',15900,3270,1.25,8);
 d.art.push({id:++id,kind:'suspension',x:16000,y:3480,w:880,h:900,layer:8});
 deck('Ship stern boarding lip',20600,5408,220,42);
 for(const a of [[12100,6272,13350,5408],[20770,5408,21700,6272]])stair('Boarding gangway',...a);
 for(const [x,y] of [[11440,6272],[14300,5408],[17900,5408],[14900,6432]])crate(x,y,224,x%3,{loose:true});
 // DEFENSE: highest middle district structures, with two linked service floors.
 for(const [index,x,roof] of [[1,22256,2816],[2,24616,2560],[3,27096,2816]]){
   bay(x,roof,1960,6272-roof);for(const xx of [x+20,x+1810])column(xx,roof,6272-roof,100);
   deck('Battery roof '+index,x-80,roof,2120,84);const levels=[6272,5568,4864,4096,2816,...(index===2?[2560]:[])];
   for(let j=0;j<levels.length-1;j++){deck('Battery floor '+index,x+120,levels[j],1640,45);stair('Battery stair '+index+'-'+j,j%2?x+1740:(j?x+120:x+280),levels[j],j%2?x+280:x+1580,levels[j+1]);light(x+200,levels[j]-240);light(x+1660,levels[j]-240);}
   d.turrets.push({id:String.fromCharCode(64+index),x:x+980,roof,scale:1.35,armExtension:720,renderPad:500});
 }
 for(const y of [4864,2816])for(const [x,w] of [[24140,630],[26500,750]])deck('Cross battery bridge',x,y,w,44);
 // EAST: tower stairs to the bridge; a separate G/B2 elevator remains inside its shaft.
 bay(29376,128,3072,6144);for(const x of [29396,30746,32336])column(x,128,6144,100);
 const eastFloors=[6272,5568,4800,4064,3296,2560,1792,1024,128];
 eastFloors.forEach((y,i)=>{deck('East floor '+i,29496,y,i%2?1900:2850,64);for(const x of [29800,30900])light(x,y-220);if(i<eastFloors.length-1)stair('East stair '+i,i%2?31196:29596,y,i%2?30196:30596,eastFloors[i+1]);});
 d.lifts.push({id:'east',x:31650,w:440,stops:['G','B2'],ys:[6272,7808],initial:'B2',rule:'east'});
 solid('East elevator ground sill',31650,6272,440,104);
 // BROKEN BRIDGE: entire upper world, with lower maintenance alternatives.
 for(const [x,end,y] of [[160,3232,128],[3232,5184,128],[5510,8470,320],[8830,12590,192],[12960,17140,480],[17500,21140,288],[21500,25596,128],[25956,29376,128],[29376,32448,128]]){
   const r=deck('Broken bridge main',x,y,end-x,80);r.breakable=true;
   d.art.push({id:++id,kind:'trussRun',x,y:y+86,w:end-x,h:210,layer:8});
 }
 for(const [x,y,w] of [[4640,880,1580],[7820,1056,1700],[12040,1080,1560],[13500,1392,1260],[14590,1136,1280],[16400,1040,1900],[20700,512,1900],[24900,512,1900]])deck('Bridge recovery catwalk',x,y,w,40);
 // WEST UNDERGROUND. The single Cargo entry ends to the left at B2.
 bay(160,6376,10784,1432);
 // Run the existing wall artwork behind the G slab. Its top trim/transparent
 // atlas margin is hidden by the floor, instead of leaving a sky-colored seam.
 // This is only background coverage; fixtures, hatch and collisions stay put.
 const westBasement=d.walls.at(-1);westBasement.name='West basement wall backing';
 westBasement.y=FLOORS.G;westBasement.h=FLOORS.B2-FLOORS.G;
 deck('West B1',960,7040,9984,50,false,{rail:false});deck('West B2',160,7808,11104,80,true,{rail:false});
 stair('B2 to B1',2320,7808,1040,7040,{rail:false});
 stair('B1 return lower',1880,7040,2600,6656,{requiresB:true,rail:false});deck('B1 return landing',2100,6656,660,30,false,{requiresB:true,rail:false});
 stair('B1 return upper',2160,6656,1788,6272,{requiresB:true,rail:false});
 d.controls.push({id:'A',kind:'dial',x:1950,y:7808},{id:'B',kind:'dial',x:10624,y:7040});
 // The closed mouth is removed by G, smooth shaft has no ladder zones.
 d.chuteGate=solid('Cargo chute gate',10944,6272,320,64);
 solid('Cargo chute left wall',10844,6376,100,1244);solid('Cargo chute right wall',11264,6272,120,1920);
 wall(10944,6336,320,1472,.35);deck('Chute foot',10800,7808,464,80,true);
 for(const [x,y,n] of [[2970,7808,2],[3420,7808,1],[4850,7040,2],[6470,7040,1],[8420,7808,2]])for(let i=0;i<n;i++)crate(x,y-i*176,176,i%3,{explosive:i===0,loose:true});
 pipe(1000,7398,9460);
 // EAST UNDERGROUND: a continuous, sealed and useful corridor, no dead rooms.
 wall(11384,7040,10632,1152,.52);wall(22016,6376,10432,1432,.52);
 deck('Dock sealed basement roof',11384,6976,10632,64,true);solid('Dock/Defense sealed riser',21880,6272,136,768);
 for(const [x,y,w] of [[11384,7616,1780],[13640,7936,1900],[16080,7648,2320],[19000,7904,1760],[21120,7808,11328]])deck('East basement passage',x,y,w,64,true);
 for(const a of [[13164,7616,13640,7936],[15540,7936,16080,7648],[18400,7648,19000,7904],[20760,7904,21120,7808]])stair('East basement connector',...a);
 // Fill below the stair floors only, leaving no pits through the world bottom.
 solid('East basement foundation',11384,8070,21064,122);
 for(const [x,y] of [[14350,7410],[17300,7140],[20000,7370]]){pipe(x-400,y-200,840);d.fans.push({x,y:y+160,scale:.65});}
 pipe(22250,6560,2900);for(const x of [22360,23520])part('pressureTank',x,6640,1.65,7);
 deck('East bypass deck',25800,7104,1700,45);stair('East bypass west',24980,7808,25950,7104);stair('East bypass east',27320,7104,28300,7808);
 for(const x of [24200,25800,26310,26900])crate(x,7808,224,x%3,{loose:true});
 for(const x of [29300,30250])d.fans.push({x,y:7000,scale:1.1});
 for(const x of [29240,29870,30480])light(x,7240);
 pipe(28600,6550,2700);deck('Fan inspection balcony',29180,7424,1330,42);
 stair('Fan balcony west',28400,7808,29450,7424);stair('Fan balcony east',30380,7424,31450,7808);
 for(const [x,y] of [[11950,7616],[16090,7648],[19800,7904]])crate(x,y,224,1,{loose:true});
 // Repeatable small-scale fixtures give spaces coherent service functions.
 for(const [x,y,w] of [[11384,7180,9500],[2300,7300,8000]])for(let xx=x;xx<x+w;xx+=980){light(xx,y);part('serviceDoor',xx+250,y+200,.65,7);}
 for(const r of REGIONS)label(r.name,r.bounds[0]+140,r.bounds[1]+100,80);
 return d;
}
