// USER 2026-10-03: full-tower re-greybox, at most six platforms per screen.
// Width, horizontal motion and all gameplay remain under the existing core adapter.
export const EAST_FLOATING_GREYBOX={
 width:600,thickness:50,
 platforms:[
  {key:'P1',centerX:31318,y:6080,minCenterX:29808,maxCenterX:31676},
  {key:'P2',centerX:32100,y:5680,minCenterX:29708,maxCenterX:32116},
  {key:'P3',centerX:31080,y:5280,minCenterX:29708,maxCenterX:32116},
  {key:'P4',centerX:31860,y:4880,minCenterX:29708,maxCenterX:32116},
  {key:'P5',centerX:31000,y:4480,minCenterX:29708,maxCenterX:32116},
  {key:'P6',centerX:31320,y:4080,minCenterX:29708,maxCenterX:32116},
  {key:'P7',centerX:30920,y:3680,minCenterX:29708,maxCenterX:32116},
  {key:'P8',centerX:31240,y:3280,minCenterX:29708,maxCenterX:32116},
  {key:'P9',centerX:30880,y:2880,minCenterX:29708,maxCenterX:32116},
  {key:'P10',centerX:31200,y:2480,minCenterX:29708,maxCenterX:32116},
  {key:'P11',centerX:30900,y:2080,minCenterX:29708,maxCenterX:32116},
  {key:'P12',centerX:31240,y:1680,minCenterX:29708,maxCenterX:32116},
  {key:'P13',centerX:30912,y:1280,minCenterX:29708,maxCenterX:32116},
  {key:'P14',centerX:31160,y:880,minCenterX:29708,maxCenterX:32116},
  {key:'P15',centerX:30912,y:480,minCenterX:29708,maxCenterX:32116},
 ],
 liftRelocation:{owner:'map-art',fromX:31650,toX:32008,width:440,callX:31918},
};

export function buildEast(ctx){
 const {d,deck,solid}=ctx;
 addEastTowerGreybox(ctx);
 // Reserve the 37 historical wall/deck/stair IDs. Region-local negative IDs
 // isolate new parts so Bridge, UnderEast and shared fixtures keep their IDs.
 for(let i=0;i<37;i++)ctx.nextId();
 d.eastFloatingPlatforms=EAST_FLOATING_GREYBOX.platforms.map((p,index)=>{
  const extra={graybox:true,rail:false,region:'east',platformKey:p.key,fill:'#a6bac4'};
  let surface;
  if(index<5)surface=deck('East floating '+p.key,p.centerX-300,p.y,600,50,false,extra);
  else{
   surface={id:-41000-index,name:'East floating '+p.key,x:p.centerX-300,y:p.y,w:600,h:50,...extra};
   d.platforms.push(surface);d.art.push({...surface,kind:'deck',layer:11});
  }
  return {...p,surfaceId:surface.id,width:600,thickness:50,phase:'authored-greybox',
   motionReady:true,pending:[]};
 });
 Object.assign(d.eastTowerGreybox,{platforms:d.eastFloatingPlatforms,
  legacyUpperPending:false,route:{groundY:6272,roofY:128,rise:400,
   firstRise:192,lastRise:352,requiredJump:'ordinary-double',
   chargedSkipPending:true,reviewStatus:'implemented-pending-user-review'}});
 // map-art-owned interface: same accepted shaft, sill and left call points.
 d.lifts.push({id:'east',x:32008,w:440,callX:31918,callSide:'left',stops:['G','B2'],ys:[6272,7808],initial:'B2',rule:'east'});
 solid('East elevator ground sill',32008,6272,440,104);
}

// Whole-tower assembly under review. Greybox decorations have no physics bodies.
// The fixed anchor coordinates come from the existing core handoff; no EMP or
// portal rules are duplicated here. Negative IDs are reserved to this region.
function addEastTowerGreybox({d}){
 let serial=-40000;
 const art=(name,x,y,w,h,fill,layer=6)=>{
  const r={id:--serial,name,kind:'eastBlock',region:'east',eastGrey:true,
   graybox:true,x,y,w,h,fill,layer:Math.min(layer,8),decorativeOnly:true};d.art.push(r);return r;
 };
 const tower=d.eastTowerGreybox={status:'implemented-pending-user-review',
  bounds:[29376,-464,3072,6736],bodyBounds:[29376,128,3072,6144],
  decorativeOnly:true,platforms:[],legacyUpperPending:true,
  emp:{origin:{x:30912,y:128},antennaBounds:[30656,-464,512,592],
   source:'Right-tower-console-clock-plan / existing TOWER_TUNING.origin',
   coreIntegrationPending:false},
  pulse:{bounds:[31148,-24,312,152],capacity:6,decorativeOnly:true},
  portal:{id:'right-tower',anchor:{x:30400,y:6272},frameBounds:[30212,5860,376,412],
   opening:[30264,5912,272,360],decorativeOnly:true,coreIntegrationPending:true},
  bridgeInterface:{owner:'map-bridge / map-art',x:29376,y:128,w:3072,
   trussOwner:'map-bridge',sharedStructureReadonly:true},decorations:[]};
 const add=(...args)=>{const r=art(...args);tower.decorations.push(r);return r;};
 // A continuous rear plane makes the tower readable, while broken outer ribs
 // keep the cutaway open. These are placeholders, not repeated final art tiles.
 add('East rear shell',29488,256,2848,6016,'#24343f');
 add('East upper rear shell',29488,128,2848,128,'#35434c');
 for(const [x,y,w,h] of [[29376,128,112,1888],[29376,2600,112,1360],
  [29376,4584,112,1688],[32336,128,112,2472],[32336,3096,112,3176]])
  add('East broken outer pier',x,y,w,h,'#586872',8);
 for(const [x,y,w,h] of [[29488,1216,352,160],[31944,2992,392,128],
  [29488,4232,272,192],[31872,5920,136,352]])
  add('East damaged rear panel',x,y,w,h,'#3e4d56',7);
 // Antenna center and EMP source remain aligned to the existing tower origin.
 add('East EMP antenna footing',30752,80,320,48,'#7e8d94',11);
 add('East EMP antenna mast',30888,-416,48,496,'#84929a',8);
 add('East EMP antenna top array',30728,-464,368,48,'#a6bac4',8);
 add('East EMP antenna middle array',30656,-288,512,40,'#768992',8);
 add('East EMP antenna lower array',30704,-128,416,32,'#6a7b84',8);
 add('East pulse station footing',31148,80,312,48,'#8e9ca3',11);
 add('East pulse station body',31172,-24,264,104,'#778791',8);
 add('East pulse station sloped panel',31148,-24,312,28,'#b4c3c8',11);
 for(let i=0;i<6;i++)add('East pulse meter '+(i+1),31182+i*40,14,28,38,'#334e57',12);
 // G gate frame surrounds an empty aperture; no solid, platform or interaction.
 add('East portal left jamb',30212,5912,52,360,'#81929c',11);
 add('East portal right jamb',30536,5912,52,360,'#81929c',11);
 add('East portal lintel',30212,5860,376,52,'#a6bac4',11);
 add('East portal sill',30212,6272,376,24,'#8e9ca3',11);
}
