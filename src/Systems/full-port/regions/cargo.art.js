import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';
import CargoCraneC1Art from '../CargoCraneC1Art.js';
import CargoCraneC2Art from '../CargoCraneC2Art.js';
import CargoCraneC3Art from '../CargoCraneC3Art.js';
import CargoEastArt from '../CargoEastArt.js';
import CargoEastGapArt from '../CargoEastGapArt.js';
import CargoWallSampleArt from '../CargoWallSampleArt.js';
import CargoSliceArt,{CARGO_UPPER_ART_SCOPE} from '../CargoSliceArt.js';

// Keep approved Cargo preload and instance order, including the slice dependency.
const custom={order:1,load(s){
 CargoSliceArt.preload(s);CargoCraneC1Art.preload(s);CargoCraneC2Art.preload(s);CargoCraneC3Art.preload(s);CargoEastArt.preload(s);CargoEastGapArt.preload(s);CargoWallSampleArt.preload(s);
}};
export default {
 id:'cargo',parts:{...WALL_PARTS,...RAMP_PARTS,
 clawClosed:{"atlas":"claw","rect":[139,142,1267,315]},
 clawOpen:{"atlas":"claw","rect":[91,621,1360,331]},
 },
 assets:[custom,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":4,"type":"image","key":"production-cargo","url":"assets/images/rework/production-study-v1/cargo-short-atlas.png"},
  {"order":5,"type":"image","key":"production-cargo-long","url":"assets/images/rework/production-study-v1/cargo-long-atlas.png"},
  {"order":16,"type":"image","key":"production-claw","url":"assets/images/rework/cargo-sample/crane-claw-v5.png"}],
 initialize(art,s,data){
   art.cargoSlice=!art.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data):null;
   art.cargoUpper=!art.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data,CARGO_UPPER_ART_SCOPE):null;
   art.cargoC3=!art.reviewGrey&&data.cargoMass?new CargoCraneC3Art(s):null;
   art.cargoEast=!art.reviewGrey&&data.cargoMass?new CargoEastArt(s,data,art.cargoSlice):null;
   art.cargoEastGap=!art.reviewGrey&&data.cargoMass?new CargoEastGapArt(s):null;
   art.cargoWallSample=!art.reviewGrey&&data.cargoMass?new CargoWallSampleArt(s):null;
 },
};
