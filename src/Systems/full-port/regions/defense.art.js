import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// The batteries own both aiming gun and outrigger material bindings.
export default {
 id:'defense',parts:{...WALL_PARTS,...RAMP_PARTS},
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":7,"type":"image","key":"production-turret","url":"assets/images/rework/production-study-v1/turret-atlas.png"},
  {"order":8,"type":"image","key":"production-turret-mount","url":"assets/images/rework/production-study-v1/turret-outrigger-v2.png"}],
};
