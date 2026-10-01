import west from './regions/west.art.js';
import underWest from './regions/underWest.art.js';
import cargo from './regions/cargo.art.js';
import dock from './regions/dock.art.js';
import defense from './regions/defense.art.js';
import east from './regions/east.art.js';
import underEast from './regions/underEast.art.js';
import bridge from './regions/bridge.art.js';
import {SHARED_ASSETS,loadArtAssets} from './FullPortArtShared.js';

export const REGION_ART=[west,underWest,cargo,dock,defense,east,underEast,bridge];
// Object insertion order is part of the existing atlas/sprite behavior.
const partOrder=["bow","stern","wheelhouse","keel","keelSupport","wallBay","pressureTank","pipe","elbow","safetyRail","lamp","serviceDoor","fanHousing","fanRotor","fanGrille","clawClosed","clawOpen","rampDeck","rampRail","rampPost","rampJoint","sampleWall","samplePortal","sampleBeam","sampleColumn","sampleEquipment","sampleShaft","sampleFoot","sampleCap"];
const bindings=Object.assign({},...REGION_ART.map(region=>region.parts));
// New regional parts follow the preserved legacy keys in first-registration order.
const orderedKeys=[...partOrder,...Object.keys(bindings).filter(key=>!partOrder.includes(key))];
export const EXTRA_PARTS=Object.fromEntries(orderedKeys.map(key=>[key,bindings[key]]));
export function preloadFullPortArt(s){
 loadArtAssets(s,[SHARED_ASSETS.parts,SHARED_ASSETS.night,...REGION_ART.flatMap(region=>region.assets)]);
}
export function initializeRegionArt(art,s,data){
 for(const region of REGION_ART)region.initialize?.(art,s,data);
}
