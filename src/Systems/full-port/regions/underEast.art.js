import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

const PIXEL_SCALE=25/12;
const STATIC_KEY='underEast-monitor-static',SHELL_KEY='underEast-monitor-shells',LEAK_KEY='underEast-monitor-contact-sparks';
const LEAK_FRAME_MS=[25,25,35,40,40,35];
const LEAK_BURST_MS=LEAK_FRAME_MS.reduce((sum,ms)=>sum+ms,0);
const LEAK_PERIOD_MS=11300;
const LEAK_EVENTS=[{at:1800,index:1},{at:4380,index:6},{at:6710,index:1},{at:10110,index:6}];
const SHELL_FRAMES={powered:0,broken:1,'tilted-cw':2,'tilted-ccw':3};

function leakFrame(phase){
 let end=0;
 for(let frame=0;frame<LEAK_FRAME_MS.length;frame++){
  end+=LEAK_FRAME_MS[frame];if(phase<end)return frame;
 }
 return LEAK_FRAME_MS.length-1;
}

function makeMonitoringArt(s,room){
 const panels=room.screens.panels.map((panel,index)=>{
  // Pre-drawn damaged/tilted shells preserve native pixels and the greybox anchors.
  const x=panel.x+(panel.w-180*PIXEL_SCALE)/2,y=panel.y+(panel.h-108*PIXEL_SCALE)/2;
  const powered=panel.state==='powered';
  const shell=s.add.image(x,y,SHELL_KEY,SHELL_FRAMES[panel.state]).setOrigin(0).setScale(PIXEL_SCALE).setDepth(-71)
   .setName(panel.id+'-shell').setData('region','underEast');
  const screen=s.add.image(x,y,STATIC_KEY,index%4).setOrigin(0).setScale(PIXEL_SCALE)
   .setCrop(54,36,96,36).setAlpha(.84).setDepth(-70).setVisible(powered)
   .setName(panel.id+'-static').setData('region','underEast');
  const corner=index===1?[158,22]:[34,83];
  const leak=s.add.image(x+corner[0]*PIXEL_SCALE,y+corner[1]*PIXEL_SCALE,LEAK_KEY,0)
   .setOrigin(17/32,19/32).setScale(PIXEL_SCALE).setDepth(-69).setVisible(false)
   .setName(panel.id+'-leak').setData('region','underEast');
  return {id:panel.id,index,state:panel.state,powered,shell,screen,leak};
 });
 const monitoring={panels,worldMs:0,damage:false,
  update(){
   if(!s.ready||s.exporting||s.overviewOpen||s.time.paused||s.anims.paused||s.physics.world.isPaused)return;
   // The encounter clock freezes with the world and will follow the core's slow-world clock.
   const now=s.encounter.clock;monitoring.worldMs=now;
   const phase=now%LEAK_PERIOD_MS;
   const burst=LEAK_EVENTS.find(event=>phase>=event.at&&phase<event.at+LEAK_BURST_MS);
   for(const p of panels){
    if(p.powered)p.screen.setFrame((Math.floor(now/90)+p.index)%4);
    const active=!!burst&&p.index===burst.index;
    p.leak.setVisible(active);
    if(active)p.leak.setFrame(leakFrame(phase-burst.at));
   }
  },
  snapshot(){return {worldMs:monitoring.worldMs,damage:false,panels:panels.map(p=>({id:p.id,state:p.state,powered:p.powered,staticVisible:p.screen.visible,staticFrame:p.screen.frame.name,leakFrame:p.leak.frame.name,leakVisible:p.leak.visible}))};},
  destroy(){for(const p of panels){p.shell.destroy();p.screen.destroy();p.leak.destroy();}},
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
   s.load.spritesheet(SHELL_KEY,'assets/images/regions/underEast/monitoring/monitor-shells.png',{frameWidth:180,frameHeight:108});
   s.load.spritesheet(LEAK_KEY,'assets/images/regions/underEast/monitoring/contact-sparks.png',{frameWidth:32,frameHeight:32});
  }}],
 initialize(art,s,data){
  if(!data.underEastControlRoom?.graybox)return;
  const owned=data.art.filter(o=>o.graybox&&o.region==='underEast'&&o.layer<=8);
  const backgrounds=owned.filter(o=>o.controlRoomBackdrop);
  const equipment=owned.filter(o=>o.controlRoomEquipment);
  const panelIds=new Set(data.underEastControlRoom.screens.panels.map(p=>p.id));
  data.art=data.art.filter(o=>!backgrounds.includes(o)&&!equipment.includes(o)).concat(backgrounds,equipment.filter(o=>!panelIds.has(o.anchorId)));
  if(art.reviewGrey)return;
  const monitoring=art.underEastMonitoring=makeMonitoringArt(s,data.underEastControlRoom);
  s.events.on('postupdate',monitoring.update);
  s.events.once('shutdown',()=>{
   s.events.off('postupdate',monitoring.update);monitoring.destroy();
   if(art.underEastMonitoring===monitoring)art.underEastMonitoring=null;
  });
 },
};
