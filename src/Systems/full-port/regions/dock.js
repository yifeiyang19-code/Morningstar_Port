// The hull mask remains independent of the approved enclosed engine heat zone.
export const SHIP_HULL=[[13460,5408],[16420,5408],[16420,5512],[17040,5512],[17040,5408],[20670,5408],[20670,5840],[20575,6170],[20320,6380],[19920,6464],[14200,6464],[13860,6350],[13640,6140],[13530,5840]];
export const CABIN=[[17080,5448],[19560,5448],[19560,6432],[17080,6432]];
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


export function buildDock(ctx){
 const {d,deck,stair,wall,solid,part,column,light,crate,nextId}=ctx;
 const grey={graybox:true,region:'dock',rail:false};
 const repairTargets=[];
 const closedWall=(name,x,y,w,h)=>{const r=solid(name,x,y,w,h,grey);d.art.push({...r,kind:'roomBay',fill:'#69808b',layer:11});return r;};
 d.ship.interior=SHIP_HULL;
 d.ship.dockGreybox={approved:true,terminal:{x:14600,y:6432,activation:{x:14480,y:6312,w:240,h:120}},engineControls:{start:17200,safety:19200,feet:6432},room:{x:17040,y:5408,w:2560,h:1024},repair:{targets:repairTargets,state:'idle'}};
 // Intact left-cabin study. Damage and repair wait for approval of this base.
 const leftCabin={stage:'intact-pending',bounds:[13460,5408,3620,1024],
  floors:{deck:5408,middle:5888,lower:6432},ribSpacing:400,
  ribCenters:Array.from({length:9},(_,i)=>13640+i*400)};
 d.ship.dockGreybox.leftCabin=leftCabin;
 d.ship.dockGreybox.repair.state='intact-pending';
 const floorGrey={...grey,fill:'#bdbdbd',leftCabinBase:true};
 const stairGrey={...grey,fill:'#eeeeee',leftCabinBase:true};
 const intactStair=(name,a,b)=>{
  stair(name,...a,...b,stairGrey);
  // Reserve the two former middle/end IDs; outside regional bindings stay stable.
  nextId();nextId();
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
 // One continuous plate per original level, not a collection of remnants.
 deck('Cold intact deck',13460,5408,3580,42,false,floorGrey);
 deck('Cold intact middle floor',13460,5888,3620,42,false,floorGrey);
 d.art.push({id:nextId(),kind:'roomBay',...grey,leftCabinBase:true,
  x:13460,y:5408,w:3580,h:1024,fill:'#292929',layer:6});
 for(const x of leftCabin.ribCenters)d.art.push({id:nextId(),kind:'column',
  name:'Cold intact rib',...grey,leftCabinBase:true,x:x-16,y:5408,w:32,h:1024,
  fill:'#585858',layer:8});
 // The replaced floor block used 17 IDs. Reserve unused slots rather than
 // renumbering engine controls, the gantry, eastern regions or bridge bindings.
 for(let i=0;i<5;i++)nextId();
 deck('Cold lower floor',13460,6432,3620,42,true,floorGrey);
 deck('Engine lower floor',17080,6432,2520,42,true,grey);
 deck('Aft lower floor',19600,6432,1070,42,true,grey);
 deck('Engine sealed roof',17040,5408,2560,42,true,grey);
 deck('Aft roof',19600,5408,1070,42,false,grey);
 closedWall('Engine left upper wall',17000,5408,80,240);
 closedWall('Engine left middle wall',17000,5888,80,304);
 closedWall('Engine right sealed wall',19600,5408,80,1024);
 intactStair('C1 lower intact stair',[15220,6432],[14500,5888]);
 intactStair('C1 upper intact stair',[14300,5888],[13580,5408]);
 intactStair('C3 upper intact stair',[15420,5888],[16120,5408]);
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
