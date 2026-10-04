import UnderWestValveGreyboxArt from '../UnderWestValveGreyboxArt.js';
import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

export default {
 id:'underWest',parts:{...WALL_PARTS,...RAMP_PARTS},
 initialize(art,s,data){
  if(!data.underWestValveStation||!new URLSearchParams(location.search).has('underWestGreybox'))return;
  art.underWestValveGreybox=new UnderWestValveGreyboxArt(art,s,data);
  // Preview presentation only: do not set aDone/bDone or implement valve rules.
  const hideLegacy=()=>{
   const f=s.facilities;if(!f)return;
   f.dark?.setVisible?.(false);
   for(const n of f.interactables)if(n.kind==='dial'&&['A','B'].includes(n.id))
    for(const o of [n.up,n.down,n.lamp,n.label])o?.setVisible(false);
   for(const b of s.crateSprites||[])if(b.x>=160&&b.x<10844&&b.y>=6376){
    b.sprite.setTexture('cargo-greybox').setOrigin(0).setDisplaySize(b.w,b.h).setTint(0x68727a);
   }
  };
  s.events.on('postupdate',hideLegacy);s.events.once('shutdown',()=>s.events.off('postupdate',hideLegacy));
  s.events.once('postupdate',()=>{
   const box=s.walkReview?.box;if(!box||!s.inspection)return;
   const note=document.createElement('span');note.textContent=' 阀门站灰盒：阀门功能尚未接入。';box.append(note);
   const button=document.createElement('button');button.textContent='预览返梯开放（结构状态）';
   button.onclick=()=>{s.arena.unlockReturn();button.disabled=true;};box.append(button);
  });
  const overview=art.makeOverview;art.makeOverview=function(...args){hideLegacy();return overview.apply(this,args);};
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp],
};
