import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

// Greybox only. The accepted solid basement stays under UnderEast ownership;
// redraw its Defense slice at its existing front-chunk position, without adding
// a scene overlay above the player, new collision, or a second solid foundation.
function drawFoundationSection(c,view,f){
 const x=Math.max(f.x,view.x),y=Math.max(f.y,view.y);
 const right=Math.min(f.x+f.w,view.x+view.w);
 const bottom=Math.min(f.y+f.h,view.y+view.h);
 if(right<=x||bottom<=y)return;
 c.save();c.beginPath();c.rect(x,y,right-x,bottom-y);c.clip();
 c.fillStyle='#46515a';c.fillRect(f.x,f.y,f.w,f.h);
 c.fillStyle='#667078';c.fillRect(f.x,f.y,f.w,160);
 // Broad keyed footing courses read as solid concrete, rather than new rooms.
 c.fillStyle='#55616a';c.fillRect(f.x,f.y+608,f.w,136);
 c.fillRect(f.x,f.y+1232,f.w,136);
 for(const [sx,w,drop] of [[22176,2120,400],[24536,2120,528],[27016,2120,336]]){
  c.fillStyle='#5d6971';c.fillRect(sx,f.y,w,drop);
  c.fillStyle='#768087';c.fillRect(sx,f.y,w,64);
 }
 c.restore();
}

export default {
 id:'defense',parts:{...WALL_PARTS,...RAMP_PARTS},
 initialize(art,s,data){
  const grey=data.defenseGreybox;if(!grey)return;
  const original=art.object;
  const replacement=function(c,o,view){
   if(o.region==='defense'&&o.kind==='defenseGreyShape'){
    if(o.x>view.x+view.w||o.x+o.w<view.x||o.y>view.y+view.h||o.y+o.h<view.y)return;
    c.save();c.fillStyle=o.fill;c.beginPath();
    o.polygon.forEach(([x,y],index)=>c[index?'lineTo':'moveTo'](x,y));
    c.closePath();c.fill();c.restore();return;
   }
   const result=original.call(this,c,o,view);
   if((o.name==='East control room closed Defense basement'||o.name==='East basement foundation')&&o.kind==='underEastBlock')
    drawFoundationSection(c,view,grey.foundation.bounds);
   return result;
  };
  art.object=replacement;
  art.defenseGreybox={foundation:{...grey.foundation.bounds},collision:false,
   presentation:'existing-front-chunk-section',addsSceneOverlay:false};
  s.events.once('shutdown',()=>{if(art.object===replacement)art.object=original;});
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {order:7,type:'image',key:'production-turret',url:'assets/images/rework/production-study-v1/turret-atlas.png'},
  {order:8,type:'image',key:'production-turret-mount',url:'assets/images/rework/production-study-v1/turret-outrigger-v2.png'}],
};
