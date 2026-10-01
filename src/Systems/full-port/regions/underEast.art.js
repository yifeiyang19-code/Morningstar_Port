import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// The eastern corridor owns the pressure tanks and all existing fan components.
export default {
 id:'underEast',parts:{...WALL_PARTS,...RAMP_PARTS,
 pressureTank:{"atlas":"interior","rect":[1177,25,339,521]},
 fanHousing:{"atlas":"fan","rect":[60,24,795,670],"pivot":[363,337]},
 fanRotor:{"atlas":"fan","rect":[939,91,537,530],"pivot":[269,270]},
 fanGrille:{"atlas":"fan","rect":[1557,74,562,561],"pivot":[281,280]},
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":13,"type":"image","key":"production-fan","url":"assets/images/rework/full-port/fan-parts-v1.png"}],
 initialize(art,s,data){
  if(!data.underEastTunnel?.graybox)return;
  // Flat greybox voids stay behind actors and cover obsolete wall fixtures.
  // Reorder only these regional backgrounds; retain every shared object/asset.
  const voids=data.art.filter(o=>o.graybox&&o.layer<=8&&o.name.startsWith('UnderEast greybox'));
  const anchors=data.art.filter(o=>o.graybox&&o.anchorId&&o.layer<=8);
  data.art=data.art.filter(o=>!voids.includes(o)&&!anchors.includes(o)).concat(voids,anchors);
 },
};
