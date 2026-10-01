import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Left tower walls, landings and exterior pier use the approved west kit.
const parts={
 ...WALL_PARTS,...RAMP_PARTS,
 sampleWall:{"atlas":"west-cargo","rect":[25,62,774,552]},
 samplePortal:{"atlas":"west-cargo","rect":[817,37,699,560]},
 sampleBeam:{"atlas":"west-cargo","rect":[33,757,754,155]},
 sampleColumn:{"atlas":"west-cargo","rect":[789,623,230,356]},
 sampleEquipment:{"atlas":"west-cargo","rect":[1080,610,405,360]},
 sampleShaft:{"atlas":"west-cargo","rect":[846,668,111,275]},
 sampleFoot:{"atlas":"west-cargo","rect":[789,943,230,36]},
 sampleCap:{"atlas":"west-cargo","rect":[843,624,124,43]},
};
export default {
 id:'west',parts,
 assets:[SHARED_ASSETS.lift,SHARED_ASSETS.elevator,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":15,"type":"image","key":"production-west-cargo","url":"assets/images/rework/full-port/west-cargo-kit-v2.png"}],
};
