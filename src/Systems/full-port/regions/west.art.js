import WestTowerMaterialArt,{WEST_TOWER_MATERIAL_ASSETS} from '../WestTowerMaterialArt.js';
import WestLiftLandingDoors from '../WestLiftLandingDoors.js';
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
 initialize(art,s,data){
  if(!data.westGreybox)return;
  art.westLandingDoors=new WestLiftLandingDoors(s,data);
  art.westMaterial=art.reviewGrey?null:new WestTowerMaterialArt(s,data);
  const render=art.render;art.render=function(c,view,layer){render.call(this,c,view,layer);if(layer==='back')this.westMaterial?.drawSupportsBack(c,view);};
  const draw=art.object;art.object=function(c,o,view){
   if(this.westMaterial?.drawObject(c,o,view))return;
   if(o.kind==='westNote'){
    if(this.s.exporting)return;
    if(o.x>view.x+view.w||o.x+900<view.x||o.y>view.y+view.h||o.y+60<view.y)return;
    c.fillStyle='#e2e6e8';c.font=`${o.size}px Microsoft YaHei,sans-serif`;c.fillText(o.text,o.x,o.y);return;
   }
   if(o.kind==='westFormer')return; // former-floor dots were greybox notation only
   return draw.call(this,c,o,view);
  };
  const boss=s.boss,frame=boss.frame,reference=s.add.sprite(2530,6272,boss.texture.key,frame.name).setOrigin(.5,1).setScale(400/frame.realHeight).setDepth(20);
  reference.setData('westScaleReference',true);
  const player=s.player,body=player.body;
  s.add.sprite(2430-(body.center.x-player.x),6272-(body.bottom-player.y),player.texture.key,player.frame.name).setOrigin(player.originX,player.originY).setScale(player.scaleX,player.scaleY).setDepth(20).setData('westScaleReference',true);
  s.events.once('postupdate',()=>{
   // Only west guide rails are rear machinery, never a bright apparent wall.
   for(const o of s.children.list)if(o.texture?.key==='port-part-rail'&&o.x>=400&&o.x<880&&o.y<6296)o.setTint(0x718996).setAlpha(.22).setDepth(-78);
   const box=s.walkReview?.box;if(!box)return;
   const b=document.createElement('button');b.textContent='导出左塔全塔灰盒';
   b.onclick=async()=>{const {default:capture}=await import('../FullPortCapture.js');await capture(s,{bounds:[96,0,4384,6400],zoom:.48,filename:'West-tower-greybox-live.png'});};box.append(b);
  });
 },
 assets:[...WEST_TOWER_MATERIAL_ASSETS,SHARED_ASSETS.lift,SHARED_ASSETS.elevator,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":15,"type":"image","key":"production-west-cargo","url":"assets/images/rework/full-port/west-cargo-kit-v2.png"}],
};
