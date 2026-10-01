import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Bridge spans keep steel trusses and their recovery-catwalk rails.
export default {
 id:'bridge',parts:{safetyRail:WALL_PARTS.safetyRail,...RAMP_PARTS},
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.ramp],
};
