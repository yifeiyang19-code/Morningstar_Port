// USER 2026-10-01: approved one-screen geometry; behaviour belongs to boss-core.
export const EAST_FLOATING_GREYBOX={
 width:600,thickness:50,
 platforms:[
  {key:'P1',centerX:31318,y:6080,minCenterX:29808,maxCenterX:31676},
  {key:'P2',centerX:32100,y:5824,minCenterX:30208,maxCenterX:32116},
  {key:'P3',centerX:31080,y:5504,minCenterX:29708,maxCenterX:32116},
  {key:'P4',centerX:31860,y:5232,minCenterX:30308,maxCenterX:32116},
  {key:'P5',centerX:31000,y:4920,minCenterX:29808,maxCenterX:32116},
 ],
 liftRelocation:{owner:'map-art',fromX:31650,toX:32008,width:440,callX:31918},
};


export function buildEast(ctx){
 const {d,bay,column,deck,light,stair,solid}=ctx;
 // EAST: tower stairs to the bridge; a separate G/B2 elevator remains inside its shaft.
 // Lower review slice has no tower background; retain the upper legacy artwork.
 bay(29376,128,3072,4072);for(const x of [29396,30746,32336])column(x,128,4072,100);
 const eastFloors=[6272,5568,4800,4064,3296,2560,1792,1024,128];
 // Replace only the three legacy levels in the approved lower slice.
 // Retain all upper floors, stairs and the bridge landing pending their own review.
 eastFloors.forEach((y,i)=>{if(y>=4800)return;deck('East floor '+i,29496,y,i%2?1900:2850,64);for(const x of [29800,30900])light(x,y-220);if(i<eastFloors.length-1)stair('East stair '+i,i%2?31196:29596,y,i%2?30196:30596,eastFloors[i+1]);});
 d.eastFloatingPlatforms=EAST_FLOATING_GREYBOX.platforms.map(p=>{
  const surface=deck('East floating '+p.key,p.centerX-300,p.y,600,50,false,
   {graybox:true,rail:false,region:'east',platformKey:p.key,fill:'#a6bac4'});
  return {...p,surfaceId:surface.id,width:600,thickness:50,phase:'static-greybox',
   motionReady:false,pending:['boss-core-motion','map-art-east-lift-relocation']};
 });
 // User-approved map-art interface: shaft meets the east boundary; calls stay on its left.
 d.lifts.push({id:'east',x:32008,w:440,callX:31918,callSide:'left',stops:['G','B2'],ys:[6272,7808],initial:'B2',rule:'east'});
 solid('East elevator ground sill',32008,6272,440,104);
}
