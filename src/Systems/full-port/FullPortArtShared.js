import LiftPresentation from './LiftPresentation.js';

// Shared raster bindings; region files select their actual material dependencies.
export const WALL_PARTS={
 wallBay:{"atlas":"interior","rect":[47,52,530,474]},
 pipe:{"atlas":"interior","rect":[61,602,504,118]},
 elbow:{"atlas":"interior","rect":[58,727,499,224]},
 safetyRail:{"atlas":"interior","rect":[610,765,553,161]},
 lamp:{"atlas":"interior","rect":[1286,565,104,103]},
 serviceDoor:{"atlas":"interior","rect":[1244,670,190,309]},
};
export const RAMP_PARTS={
 rampDeck:{"atlas":"ramp","rect":[44,118,1448,132]},
 rampRail:{"atlas":"ramp","rect":[43,459,1290,44]},
 rampPost:{"atlas":"ramp","rect":[1379,288,97,317]},
 rampJoint:{"atlas":"ramp","rect":[848,683,186,236]},
};
export const hit=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h;

const image=(order,key,url)=>({order,type:'image',key,url});
export const SHARED_ASSETS={
 lift:{order:0,load:s=>LiftPresentation.preload(s)},
 parts:{order:2,type:'json',key:'port-production-parts',url:'assets/images/rework/production-study-v1/parts.json'},
 steel:image(3,'production-steel','assets/images/rework/production-study-v1/steel-atlas.png'),
 elevator:image(6,'production-elevator','assets/images/rework/production-study-v1/elevator-atlas.png'),
 interior:image(12,'production-interior','assets/images/rework/full-port/interior-kit-v1.png'),
 ramp:image(14,'production-ramp','assets/images/rework/full-port/ramp-kit-v2.png'),
 night:image(17,'full-port-night','assets/images/rework/cargo-sample/night.png'),
};
export function loadArtAssets(s,assets){
 for(const asset of [...new Set(assets)].sort((a,b)=>a.order-b.order)){
  if(asset.load)asset.load(s);else s.load[asset.type](asset.key,asset.url);
 }
}
