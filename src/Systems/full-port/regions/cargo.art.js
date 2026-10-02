import CargoRightEdgeArt from '../CargoRightEdgeArt.js';
import installCargoCleanup from './cargo.cleanup.js';
import captureFullPort from '../FullPortCapture.js';
import {COMBAT_ZOOM} from '../../CombatView.js';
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
 assets:[{order:18,load:s=>CargoRightEdgeArt.preload(s)},custom,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":4,"type":"image","key":"production-cargo","url":"assets/images/rework/production-study-v1/cargo-short-atlas.png"},
  {"order":5,"type":"image","key":"production-cargo-long","url":"assets/images/rework/production-study-v1/cargo-long-atlas.png"},
  {"order":16,"type":"image","key":"production-claw","url":"assets/images/rework/cargo-sample/crane-claw-v5.png"}],
 initialize(art,s,data){
   art.cargoSlice=!art.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data):null;
   art.cargoUpper=!art.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data,CARGO_UPPER_ART_SCOPE):null;
   art.cargoC3=!art.reviewGrey&&data.cargoMass?new CargoCraneC3Art(s):null;
   art.cargoEast=!art.reviewGrey&&data.cargoMass?new CargoEastArt(s,data,art.cargoSlice):null;
   art.cargoEastGap=!art.reviewGrey&&data.cargoMass?new CargoEastGapArt(s):null;
   art.cargoWallSample=null; // User removed all Cargo background artwork.
   art.cargoWallNeighbor=null;
   art.cargoRightEdge=!art.reviewGrey&&data.cargoMass?new CargoRightEdgeArt(s,data,art.cargoEast):null;
   installCargoCleanup(art,s,data);
   s.events.once('postupdate',()=>{
    const controls=s.walkReview?.box;if(!controls)return;
    const capture=document.createElement('button');capture.textContent='导出 Cargo 右端收尾一屏';
    capture.onclick=()=>captureFullPort(s,{bounds:[10000,4096,4000,2250],zoom:COMBAT_ZOOM,filename:'Cargo-right-edge-live.png'});controls.append(capture);
    for(const [name,x,y] of [['原西侧登船入口',12100,6272],['E坡下端',11030,4992]]){
     const start=document.createElement('button');start.textContent='巡览：'+name+'（仅局部起点）';
     start.onclick=()=>{if(!s.inspection)return;s.clearHeldKeys();s.playerController.directionalDash.interrupt();s.playerController.blinkAbility.interrupt();s.player.body.allowGravity=true;s.place(s.player,x,y);s.art.nextChunks=0;};controls.append(start);
    }
   });
 },
};
