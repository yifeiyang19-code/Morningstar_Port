import {buildDockBasementInterface} from './interfaces.js';

export function buildUnderEast(ctx){
 const {d,rect,deck,solid,stair}=ctx;
 const trackY=7808,ceilingY=7344,ceilingBottom=7408,walkwayY=7496;
 const left=11384,right=32448,liftX=31650,liftWidth=440;
 const block=(name,x,y,w,h,fill,layer=11,extra={})=>{
  const r=rect(name,x,y,w,h,{kind:'underEastBlock',graybox:true,fill,layer,...extra});
  d.art.push(r);return r;
 };
 const surface=(name,x,y,w,h,hard,extra={})=>{
  const r=deck(name,x,y,w,h,hard,{graybox:true,rail:false,region:'underEast',...extra});
  Object.assign(d.art.find(o=>o.id===r.id),{fill:hard?'#8a9da6':'#afbdc3'});
  return r;
 };
 const ramp=(name,x1,y1,x2,y2)=>{
  stair(name,x1,y1,x2,y2,{graybox:true,rail:false,region:'underEast',playerOnly:true});
  return d.stairs.at(-1);
 };
 // Greybox only: the existing elevator and shared sealed Dock interfaces stay put.
 // Back-chunk flat voids cover obsolete shared wall fixtures inside this bore.
 // Leave the lift opening unobscured so its frame and both call sites stay visible.
 for(const [x,w] of [[left,liftX-left],[liftX+liftWidth,right-liftX-liftWidth]])
  block('UnderEast greybox tunnel void',x,ceilingBottom,w,trackY-ceilingBottom,'#243743',6);
 buildDockBasementInterface(ctx);
 const track=surface('East freight tunnel track',left,trackY,right-left,80,true);
 const ceilings=[],roofBacking=[];
 for(const [x,w] of [[left,liftX-left],[liftX+liftWidth,right-liftX-liftWidth]]){
  ceilings.push(surface('East freight tunnel hard ceiling',x,ceilingY,w,64,true));
 }
 // Fill to each existing upper seal: Dock's roof bottom, then the G slab bottom.
 // No new room can be reached by jumping or Blink; the lift shaft stays open.
 for(const [x,y,w] of [[left,7040,22016-left],[22016,6376,liftX-22016],[liftX+liftWidth,6376,right-liftX-liftWidth]]){
  roofBacking.push(solid('East freight tunnel sealed roof backing',x,y,w,ceilingY-y,{graybox:true,region:'underEast'}));
  block('East freight tunnel sealed roof backing',x,y,w,ceilingY-y,'#344854');
 }
 // Retain the non-playable foundation beneath the continuous new track.
 solid('East basement foundation',11384,8070,21064,122);
 const walkways=[
  surface('East tunnel west inspection walk',11768,walkwayY,4712,32,false,{playerOnly:true}),
  surface('East tunnel east inspection walk',19280,walkwayY,10520,32,false,{playerOnly:true}),
 ];
 const maintenancePlatform=surface('East tunnel maintenance station',17200,walkwayY,1360,32,false,{playerOnly:true});
 const towerPlatform=surface('East tunnel right tower station',29800,walkwayY,920,32,false,{playerOnly:true});
 const ramps=[
  ramp('East tunnel maintenance station west ramp',16480,trackY,17200,walkwayY),
  ramp('East tunnel maintenance station east ramp',18560,walkwayY,19280,trackY),
  ramp('East tunnel right tower station access ramp',30720,walkwayY,31620,trackY),
 ];
 const stations=[
  {id:'underEast-maintenance',name:'中段检修站',platformId:maintenancePlatform.id,x:17200,y:walkwayY,w:1360,h:32,dispatch:{id:'underEast-dispatch-maintenance',x:17600,y:walkwayY}},
  {id:'underEast-right-tower',name:'右塔站',platformId:towerPlatform.id,x:29800,y:walkwayY,w:920,h:32,dispatch:{id:'underEast-dispatch-right-tower',x:30120,y:walkwayY}},
 ];
 for(const s of stations){
  const p=s.dispatch;
  block('East tunnel dispatch anchor',p.x-8,p.y-56,16,56,'#c7b78d',7,{anchorId:p.id,stationId:s.id});
  block('East tunnel dispatch anchor base',p.x-25,p.y-10,50,10,'#a18e65',7,{anchorId:p.id,stationId:s.id});
 }
 const steamNozzles=[];
 for(const [group,xs] of [['west',[14960,15200,15440]],['east',[22600,22840,23080]]])
  xs.forEach((x,index)=>{
   const nozzle={id:'underEast-steam-'+group+'-'+(index+1),group,x,y:7760,direction:1};
   steamNozzles.push(nozzle);
   block('East tunnel steam nozzle anchor',x-12,nozzle.y-12,24,24,'#9ba9ae',11,{anchorId:nozzle.id});
  });
 // Four flat greybox steps mark each freight mouth, behind actors and equipment.
 const shade=['#080d11','#0e1820','#14222d','#1b2d39'];
 for(const [portal,x] of [['west',left],['east',32064]])
  for(let step=0;step<4;step++)
   block('UnderEast greybox freight mouth',x+step*96,ceilingBottom,96,trackY-ceilingBottom,shade[portal==='west'?step:3-step],6,{portalId:portal});
 block('UnderEast greybox background continuation',11264,ceilingBottom,left-11264,trackY-ceilingBottom,shade[0],6,{portalId:'west',backgroundOnly:true});
 block('UnderEast greybox background continuation',right,ceilingBottom,32768-right,trackY-ceilingBottom,shade[0],6,{portalId:'east',backgroundOnly:true});
 // These are anchors only. No controls, moving train, steam or interaction logic.
 d.underEastTunnel={
  graybox:true,track,clearHeight:trackY-ceilingBottom,ceilingY,ceilingBottom,ceilingThickness:64,ceilings,roofBacking,
  walkwayY,walkwayThickness:32,playerHeadClearance:walkwayY-70-ceilingBottom,
  vehicleClearance:trackY-(walkwayY+32),walkways,stations,ramps,steamNozzles,
  b2Exit:{x:31480,y:trackY,w:right-31480},
  liftOpening:{x:liftX,w:liftWidth,owner:'map-art',targetX:32008,targetW:440,pendingRelocation:true},
  portals:[
   {id:'west',x:left,fadeStart:left,fadeEnd:11768,backgroundEnd:11264,playerBoundary:left},
   {id:'east',x:right,fadeStart:32064,fadeEnd:right,backgroundEnd:32768,playerBoundary:right},
  ],
 };
}
