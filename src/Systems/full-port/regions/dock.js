// One boundary defines the cutaway interior, its heat and its visual mask.
// The stepped ceiling and sloped bow/stern are intentional; this is not a radius.
export const CABIN=[[13460,5408],[16420,5408],[16420,5512],[17040,5512],[17040,5408],[20670,5408],[20670,5840],[20575,6170],[20320,6380],[19920,6464],[14200,6464],[13860,6350],[13640,6140],[13530,5840]];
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
 d.art.push({id:nextId(),kind:'keel',x:14370,y:6470,w:5600,h:185,layer:12});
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
 d.art.push({id:nextId(),kind:'suspension',x:16000,y:3480,w:880,h:900,layer:8});
 deck('Ship stern boarding lip',20600,5408,220,42);
 for(const a of [[12100,6272,13350,5408],[20770,5408,21700,6272]])stair('Boarding gangway',...a);
 for(const [x,y] of [[11440,6272],[14300,5408],[17900,5408],[14900,6432]])crate(x,y,224,x%3,{loose:true});
}
