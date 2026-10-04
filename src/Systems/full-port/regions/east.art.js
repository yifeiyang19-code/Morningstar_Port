import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Right tower shares the lift parts without duplicating loader requests.
export default {
 id:'east',parts:{...WALL_PARTS,...RAMP_PARTS},
 assets:[SHARED_ASSETS.lift,SHARED_ASSETS.elevator,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp],
};
