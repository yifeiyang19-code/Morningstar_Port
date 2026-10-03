import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Right tower shares the accepted lift kit. This delivery is a greybox assembly;
// dedicated tower material, antenna and moving-platform assets come after review.
export default {
 id:'east',parts:{...WALL_PARTS,...RAMP_PARTS},
 initialize(art,s,data){
  const tower=data.eastTowerGreybox;if(!tower)return;
  // Chunk textures begin at world y=0. The antenna extends above the map edge,
  // so only its negative-y portion is also drawn by native scene rectangles.
  // The same data stays in art for region thumbnails and other static captures.
  const above=[];
  for(const o of tower.decorations)if(o.y<0){
   const height=Math.min(o.h,-o.y);if(height<=0)continue;
   const image=s.add.rectangle(o.x,o.y,o.w,height,Number.parseInt(o.fill.slice(1),16))
    .setOrigin(0).setDepth(-76).setName(o.name).setData('region','east')
    .setData('eastTowerGreybox',true);
   above.push(image);s.uiCamera?.ignore(image);
  }
  s.events.once('shutdown',()=>{for(const image of above)image.destroy();});
 },
 assets:[SHARED_ASSETS.lift,SHARED_ASSETS.elevator,SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp],
};
