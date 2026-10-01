import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Retain the original regional atlas bindings; the control room is a static greybox.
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
  if(!data.underEastControlRoom?.graybox)return;
  // Reorder only this room's greybox background and equipment behind actors.
  // Keep every shared object and all original asset bindings for compatibility.
  const owned=data.art.filter(o=>o.graybox&&o.region==='underEast'&&o.layer<=8);
  const backgrounds=owned.filter(o=>o.controlRoomBackdrop);
  const equipment=owned.filter(o=>o.controlRoomEquipment);
  data.art=data.art.filter(o=>!backgrounds.includes(o)&&!equipment.includes(o)).concat(backgrounds,equipment);
 },
};
