import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

const PIXEL_SCALE=25/12;
const STATIC_KEY='underEast-monitor-static',LEAK_KEY='underEast-monitor-leak';
const LEAK_FRAME_MS=[100,80,60,60,100,80,60,100];
const LEAK_BURST_MS=LEAK_FRAME_MS.reduce((sum,ms)=>sum+ms,0);
const LEAK_PERIOD_MS=5600;

function leakFrame(phase){
 let end=0;
 for(let frame=0;frame<LEAK_FRAME_MS.length;frame++){
  end+=LEAK_FRAME_MS[frame];if(phase<end)return frame;
 }
 return LEAK_FRAME_MS.length-1;
}

function makeMonitoringArt(s,room){
 const panels=room.screens.panels.map((panel,index)=>{
  // Native pixel sprites sit inside the existing greybox panel. No geometry changes.
  const screen=s.add.image(panel.x+(panel.w-180*PIXEL_SCALE)/2,panel.y+(panel.h-108*PIXEL_SCALE)/2,STATIC_KEY,index%4)
   .setOrigin(0).setScale(PIXEL_SCALE).setCrop(4,4,172,100).setAlpha(.84).setDepth(-70)
   .setName(panel.id+'-static').setData('region','underEast');
  const leak=s.add.image(panel.x+(panel.w-168*PIXEL_SCALE)/2,panel.y+panel.h-12*PIXEL_SCALE,LEAK_KEY,0)
   .setOrigin(0).setScale(PIXEL_SCALE).setAlpha(.78).setDepth(-69).setVisible(false)
   .setName(panel.id+'-leak').setData('region','underEast');
  return {id:panel.id,index,screen,leak};
 });
 const monitoring={panels,worldMs:0,damage:false,
  update(){
   if(!s.ready||s.exporting||s.overviewOpen||s.time.paused||s.anims.paused||s.physics.world.isPaused)return;
   // The encounter clock freezes with the world and will follow the core's slow-world clock.
   const now=s.encounter.clock;monitoring.worldMs=now;
   for(const p of panels){
    p.screen.setFrame((Math.floor(now/90)+p.index)%4);
    const phase=(now+p.index*700)%LEAK_PERIOD_MS;
    p.leak.setVisible(phase<LEAK_BURST_MS);
    if(phase<LEAK_BURST_MS)p.leak.setFrame(leakFrame(phase));
   }
  },
  snapshot(){return {worldMs:monitoring.worldMs,damage:false,panels:panels.map(p=>({id:p.id,staticFrame:p.screen.frame.name,leakFrame:p.leak.frame.name,leakVisible:p.leak.visible}))};},
  destroy(){for(const p of panels){p.screen.destroy();p.leak.destroy();}},
 };
 return monitoring;
}

export default {
 id:'underEast',parts:{...WALL_PARTS,...RAMP_PARTS,
 pressureTank:{"atlas":"interior","rect":[1177,25,339,521]},
 fanHousing:{"atlas":"fan","rect":[60,24,795,670],"pivot":[363,337]},
 fanRotor:{"atlas":"fan","rect":[939,91,537,530],"pivot":[269,270]},
 fanGrille:{"atlas":"fan","rect":[1557,74,562,561],"pivot":[281,280]},
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {"order":13,"type":"image","key":"production-fan","url":"assets/images/rework/full-port/fan-parts-v1.png"},
  {order:18,load(s){
   s.load.spritesheet(STATIC_KEY,'assets/images/regions/underEast/monitoring/monitor-static.png',{frameWidth:180,frameHeight:108});
   s.load.spritesheet(LEAK_KEY,'assets/vfx/skills/scavenger/surface-bottom-loop.png',{frameWidth:168,frameHeight:72});
  }}],
 initialize(art,s,data){
  if(!data.underEastControlRoom?.graybox)return;
  const owned=data.art.filter(o=>o.graybox&&o.region==='underEast'&&o.layer<=8);
  const backgrounds=owned.filter(o=>o.controlRoomBackdrop);
  const equipment=owned.filter(o=>o.controlRoomEquipment);
  data.art=data.art.filter(o=>!backgrounds.includes(o)&&!equipment.includes(o)).concat(backgrounds,equipment);
  if(art.reviewGrey)return;
  const monitoring=art.underEastMonitoring=makeMonitoringArt(s,data.underEastControlRoom);
  s.events.on('postupdate',monitoring.update);
  s.events.once('shutdown',()=>{
   s.events.off('postupdate',monitoring.update);monitoring.destroy();
   if(art.underEastMonitoring===monitoring)art.underEastMonitoring=null;
  });
 },
};
