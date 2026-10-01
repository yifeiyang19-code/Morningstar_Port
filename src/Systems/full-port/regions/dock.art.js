import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Hull/wheelhouse and engine atlases belong to the central dock cutaway.
export default {
 id:'dock',parts:{
 bow:{"atlas":"hull","rect":[12,119,620,524]},
 stern:{"atlas":"hull","rect":[662,130,415,515]},
 wheelhouse:{"atlas":"hull","rect":[1100,18,417,590]},
 keel:{"atlas":"hull","rect":[38,778,944,159]},
 keelSupport:{"atlas":"hull","rect":[1053,668,351,338]},
 ...WALL_PARTS,...RAMP_PARTS,
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.elevator,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":9,"type":"image","key":"production-engine","url":"assets/images/rework/production-study-v1/engine-atlas-v1.png"},
  {"order":10,"type":"image","key":"production-engine-buttons","url":"assets/images/rework/production-study-v1/engine-buttons-v1.png"},
  {"order":11,"type":"image","key":"production-hull","url":"assets/images/rework/full-port/hull-kit-v1.png"}],
};
