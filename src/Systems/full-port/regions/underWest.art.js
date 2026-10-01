import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// B1/B2 retain their plated rooms, service fixtures, pipe run and return ramps.
export default {
 id:'underWest',parts:{...WALL_PARTS,...RAMP_PARTS},
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp],
};
