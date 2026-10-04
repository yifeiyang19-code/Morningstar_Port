// 2026-10-04 Claude: preserve turret anchors/interfaces; differentiate the three
// batteries in greybox. The original allocation pass keeps later region IDs stable.
export function buildDefense(ctx){
 const {d,bay,column,deck,stair,light}=ctx;
 const starts={walls:d.walls.length,art:d.art.length,platforms:d.platforms.length,stairs:d.stairs.length};
 for(const [index,x,roof] of [[1,22256,2816],[2,24616,2560],[3,27096,2816]]){
  bay(x,roof,1960,6272-roof);for(const xx of [x+20,x+1810])column(xx,roof,6272-roof,100);
  deck('Battery roof '+index,x-80,roof,2120,84);const levels=[6272,5568,4864,4096,2816,...(index===2?[2560]:[])];
  for(let j=0;j<levels.length-1;j++){
   deck('Battery floor '+index,x+120,levels[j],1640,45);
   stair('Battery stair '+index+'-'+j,j%2?x+1740:(j?x+120:x+280),levels[j],j%2?x+280:x+1580,levels[j+1]);
   light(x+200,levels[j]-240);light(x+1660,levels[j]-240);
  }
  d.turrets.push({id:String.fromCharCode(64+index),x:x+980,roof,scale:1.35,armExtension:720,renderPad:500});
 }
 for(const y of [4864,2816])for(const [x,w] of [[24140,630],[26500,750]])deck('Cross battery bridge',x,y,w,44);
 // Consume the historical IDs first. Removing B/C routes or old wall art must
 // never renumber the following East/Bridge/Underground objects or controls.
 const sourceIds=new Set(Object.entries(starts).flatMap(([key,start])=>d[key].slice(start).map(r=>r.id)));
 const keepSurface=r=>r.name.startsWith('Battery roof ')||r.name==='Cross battery bridge'||
  (r.name==='Battery floor 1'&&[5568,4864,4096].includes(r.y))||
  (r.name==='Battery floor 2'&&[4864,2816].includes(r.y))||
  (r.name==='Battery floor 3'&&r.y===4864);
 d.platforms=d.platforms.filter(r=>!sourceIds.has(r.id)||keepSurface(r));
 d.stairs=d.stairs.filter(r=>!sourceIds.has(r.id)||r.name.startsWith('Battery stair 1-')||r.name==='Battery stair 2-4');
 const keptIds=new Set([...d.platforms,...d.stairs].filter(r=>sourceIds.has(r.id)).map(r=>r.id));
 d.walls=d.walls.filter(r=>!sourceIds.has(r.id));
 d.art=d.art.filter(r=>!sourceIds.has(r.id)||keptIds.has(r.id));
 for(const r of [...d.platforms,...d.stairs,...d.art])if(keptIds.has(r.id)){
  Object.assign(r,{region:'defense',defenseGreybox:true,graybox:true,rail:false,permanent:true});
  if(r.kind!=='stairs'&&!r.x1)r.fill='#a6afb3';
 }
 let localId=-44000;
 const decorations=[];
 const block=(name,x,y,w,h,fill,polygon=null)=>{
  const r={id:--localId,name,x,y,w,h,region:'defense',defenseGreybox:true,graybox:true,
   kind:polygon?'defenseGreyShape':'defenseBlock',fill,layer:7,collision:false,...(polygon?{polygon}:{})};
  decorations.push(r);d.art.push(r);return r;
 };
 const ledge=(name,x,y,w)=>{
  const r={id:--localId,name,x,y,w,h:45,region:'defense',defenseGreybox:true,graybox:true,
   rail:false,permanent:true,optional:true};
  d.platforms.push(r);d.art.push({...r,kind:'deck',fill:'#a6afb3',layer:11});return r;
 };
 // A: a heavy intact armor shell. Only its original four ramps form the
 // permanent full-height ascent; this rear mass provides no collision cover.
 block('Battery A armored rear shell',22256,2900,1960,3372,'#48535b');
 block('Battery A west armor shoulder',22176,5264,240,1008,'#626d73');
 block('Battery A east armor shoulder',24096,5568,200,704,'#626d73');
 block('Battery A roof collar',22256,2900,1960,128,'#657177');
 for(const y of [5568,4864,4096])block('Battery A armor course',22256,y+56,1960,76,'#5a656c');
 // B: an open service frame, two narrow load legs instead of another wall box.
 block('Battery B west service leg',24648,2644,128,3628,'#56636c');
 block('Battery B east service leg',26416,2644,128,3628,'#56636c');
 block('Battery B upper frame header',24616,2644,1960,112,'#68757b');
 for(const y of [4864,2816])block('Battery B service crossmember',24776,y+56,1640,80,'#46535d');
 block('Battery B frame diagonal',24776,4864,1640,1408,'#46535d',
  [[24776,6176],[24872,6272],[26416,4992],[26320,4864]]);
 // C: broken columns and two separated diagonal segments. It does not receive
 // a replacement complete stair stack; residual ledges can return to the main route.
 block('Battery C west broken upper leg',27116,2900,144,1180,'#5e6970');
 block('Battery C west broken lower leg',27116,4928,144,1344,'#5e6970');
 block('Battery C east broken upper leg',28906,2900,144,720,'#56626a');
 block('Battery C east broken lower leg',28906,4508,144,1764,'#56626a');
 block('Battery C lower diagonal remnant',27136,4952,1220,1264,'#4c5a63',
  [[27136,6216],[27316,6216],[28356,4952],[28176,4952]]);
 block('Battery C upper diagonal remnant',27764,2816,1252,1488,'#4c5a63',
  [[27764,4160],[27932,4304],[29016,2960],[28848,2816]]);
 block('Battery C damaged roof collar',27432,2900,1618,100,'#657177');
 const remnants=[
  ledge('Battery C residual lower ledge',27456,5200,640),
  ledge('Battery C residual east ledge',28316,4544,560),
  ledge('Battery C residual west ledge',27376,4224,560),
 ];
 d.defenseGreybox={
  implemented:true,stage:'greybox',collisionFoundationAdded:false,
  sourceIds:[...sourceIds].sort((a,b)=>a-b),retainedIds:[...keptIds].sort((a,b)=>a-b),
  batteries:[
   {id:'A',style:'intact-armored-main-ascent',x:23236,roof:2816,permanentMainRoute:true,
    stairIds:d.stairs.filter(r=>r.name.startsWith('Battery stair 1-')).map(r=>r.id)},
   {id:'B',style:'open-service-frame',x:25596,roof:2560,
    stairIds:d.stairs.filter(r=>r.name==='Battery stair 2-4').map(r=>r.id)},
   {id:'C',style:'broken-diagonal-support',x:28076,roof:2816,stairIds:[],
    residualLedgeIds:remnants.map(r=>r.id)},
  ],
  serviceLevels:[4864,2816],decorations,
  foundation:{bounds:{x:22016,y:6376,w:7360,h:1816},collision:false,
   existingCollisionOwners:['East control room closed Defense basement','East basement foundation'],
   presentation:'front-chunk-greybox-section'},
  route:{powerRequired:false,skillsRequired:false,permanent:true,
   primary:'G -> A ramps -> A roof -> B service ramp -> C roof',
   return:'reverse main route, or descend C residual ledges to 4864 and return through A',
   optionalResidualMaxRise:336,optionalResidualBridgeRise:320,
   bridgeGaps:[{x:24016,to:24140,y:4864,gap:124},{x:26376,to:26500,y:4864,gap:124},
    {x:26376,to:26500,y:2816,gap:124}],
   actualTraversalVerified:false},
  knownIssues:{neighborRoofBarrelOverlap:'boss-core; anchors unchanged',
   bOverheadFiveCrateShortfall:33.05253185739,overheadDisposition:'Claude accepts approximately five crates; bridge unchanged'},
 };
}
