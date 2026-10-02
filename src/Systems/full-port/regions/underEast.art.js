import {WALL_PARTS,RAMP_PARTS,SHARED_ASSETS} from '../FullPortArtShared.js';

const PIXEL_SCALE=25/12;
const COMPOSITION_KEY='underEast-monitor-composition-greybox';
const LABELS={working:'正常',snow:'雪花',off:'黑屏',cracked:'碎裂',empty:'空架',hanging:'单角吊挂',fallen:'落地靠墙'};

// Explicit review diagrams, not production artwork. The approved composition will
// later be replaced by native raster modules and world-clock animation.
function makeCompositionGreybox(s,room,data){
 const bounds={x:29520,y:6832,w:2464,h:976};
 const texture=s.textures.createCanvas(COMPOSITION_KEY,Math.ceil(bounds.w/PIXEL_SCALE),Math.ceil(bounds.h/PIXEL_SCALE));
 const c=texture.context;
 c.scale(1/PIXEL_SCALE,1/PIXEL_SCALE);c.translate(-bounds.x,-bounds.y);
 c.textBaseline='top';c.lineJoin='miter';
 const box=(r,fill,stroke=null)=>{if(fill){c.fillStyle=fill;c.fillRect(r.x,r.y,r.w,r.h);}if(stroke){c.strokeStyle=stroke;c.lineWidth=6;c.strokeRect(r.x,r.y,r.w,r.h);}};
 const line=(points,color='#829da8',width=4)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.stroke();};
 const text=(t,x,y,size=12,color='#b3c7cb')=>{c.font=`${size*PIXEL_SCALE}px "Microsoft YaHei", sans-serif`;c.fillStyle=color;c.fillText(t,x,y);};
 text('监控墙灰盒 · 15 屏位 · 共用钢架 / 顶部线槽',29540,6836,13);
 const frame=room.screens.frame;
 frame.uprights.concat(frame.rails).forEach(r=>box(r,'#607986'));
 box(frame.cableTray,'#829da8');
 // Broken leads originate at the same tray/frame, never at an isolated arm.
 room.screens.cutCableEnds.forEach((p,i)=>{
  line([[p.x-20,6900],[p.x-12,p.y-72],[p.x,p.y]],'#806b49',5);
  text('断线 '+p.id,p.x-72,p.y+12,10,'#ffd86b');
 });
 const drawBody=(p,local=false)=>{
  const r=local?{x:0,y:0,w:p.w,h:p.h}:p;
  const tint=p.state==='working'?'#263a47':p.state==='snow'?'#46565f':'#0d171f';
  box(r,p.state==='empty'?null:tint,p.state==='working'?'#829da8':'#607986');
  if(p.state==='empty')line([[r.x,r.y],[r.x+r.w,r.y+r.h]],'#607986',4),line([[r.x+r.w,r.y],[r.x,r.y+r.h]],'#607986',4);
  if(p.state==='cracked'||p.state==='fallen'){
   const x=r.x+r.w*.55,y=r.y+r.h*.52;
   line([[r.x+16,r.y+20],[x,y],[r.x+r.w-12,r.y+r.h-12]],'#829da8',3);
   line([[x,y],[r.x+r.w*.28,r.y+r.h-8]],'#829da8',3);
   line([[x,y],[r.x+r.w-15,r.y+16]],'#829da8',3);
  }
  if(p.state==='snow'){
   // Only the signal placeholder is shown here; no animated noise is fabricated.
   for(let n=0;n<4;n++)line([[r.x+18,r.y+64+n*18],[r.x+r.w-18,r.y+64+n*18]],'#829da8',3);
  }
 };
 for(const p of room.screens.panels){
  if(p.state==='hanging'||p.state==='fallen'){
   if(p.cable){line([[p.cable.anchor.x,p.cable.anchor.y],[p.cable.elbow.x,p.cable.elbow.y],[p.pivot.x,p.pivot.y]],'#b3c7cb',5);}
   c.save();c.translate(p.pivot.x,p.pivot.y);c.rotate(p.angle*Math.PI/180);
   if(p.pivotCorner==='bottom-left')c.translate(0,-p.h);
   drawBody(p,true);c.restore();
   const label=p.state==='hanging'?{x:31548,y:7650}:{x:31288,y:7448};
   text(`${String(p.number).padStart(2,'0')} ${LABELS[p.state]} ${p.angle}°`,label.x,label.y,11);
   continue;
  }
  drawBody(p);
  const number=String(p.number).padStart(2,'0');
  const role=p.role==='main'?'主屏':p.role==='record'?'记录':'';
  text(`${number} ${role}${LABELS[p.state]}`,p.x+14,p.y+12,p.role==='main'?16:12,p.state==='working'?'#b3c7cb':'#829da8');
 }
 const main=room.screens.mainScreen,m=main.contentBounds;
 box(m,'#1b2c38','#607986');
 const mapRect=r=>({x:m.x+r.x/data.width*m.w,y:m.y+r.y/data.height*m.h,w:r.w/data.width*m.w,h:Math.max(2,r.h/data.height*m.h)});
 c.save();c.beginPath();c.rect(m.x,m.y,m.w,m.h);c.clip();
 // Region silhouettes keep the tiny port feed legible at actual camera scale.
 for(const region of data.regions.filter(r=>r.id!=='bridge')){
  const r=mapRect({x:region.bounds[0],y:region.bounds[1],w:region.bounds[2],h:region.bounds[3]});
  box(r,'#263a47','#607986');
  const labels={west:'西塔',cargo:'货区',dock:'码头',defense:'防区',east:'右塔'};
  if(labels[region.id])text(labels[region.id],r.x+8,r.y+r.h*.42,8,'#b3c7cb');
 }
 const bridge=data.regions.find(r=>r.id==='bridge');
 if(bridge)line([[m.x+bridge.bounds[0]/data.width*m.w,m.y+128/data.height*m.h],
  [m.x+(bridge.bounds[0]+bridge.bounds[2])/data.width*m.w,m.y+128/data.height*m.h]],'#829da8',3);
 const here=mapRect(room.bounds);box(here,null,'#b3c7cb');c.restore();
 text('港口全图 · 地图展开源',main.bounds.x+28,main.bounds.y+52,12);
 text('4:1 显示区 / 核心接入待对齐',main.bounds.x+28,main.bounds.y+278,11);
 const record=room.screens.panels.find(p=>p.role==='record');
 text('当晚记录 / 闸门 4',record.x+16,record.y+52,11);
 text('LOCK CONFIRMED',record.x+16,record.y+90,11);
 box({x:record.x+30,y:record.y+134,w:10,h:10},'#ffd86b');
 box({x:record.x+60,y:record.y+134,w:10,h:10},'#ffd86b');
 text('2 个小热源',record.x+88,record.y+128,9);
 room.screens.fragments.forEach(r=>box(r,'#829da8'));
 const desk=room.console,b=desk.bounds;
 c.fillStyle='#607986';c.beginPath();c.moveTo(b.x+32,b.y);c.lineTo(b.x+b.w-32,b.y);c.lineTo(b.x+b.w,b.y+b.h);c.lineTo(b.x,b.y+b.h);c.closePath();c.fill();
 line([[b.x+32,b.y],[b.x+b.w-32,b.y]],'#b3c7cb',6);
 desk.miniScreens.forEach((r,i)=>box(r,i?'#0d171f':'#263a47','#829da8'));
 text('总控台 · 台面高 52 / 玩家高 70',30172,7668,12);
 text('互动点保持 (30480,7808)',30172,7702,10);
 text('灰盒阶段：照明 / 动画待构图确认',29576,7556,11);
 text('断线火花：随机 4–15 秒 / 落地弹一次',29576,7594,11);
 text('全部设备无碰撞 · 中央保留 Boss 攻击空间',29576,7632,11);
 texture.refresh();
 const image=s.add.image(bounds.x,bounds.y,COMPOSITION_KEY).setOrigin(0).setScale(PIXEL_SCALE).setDepth(-70)
  .setName('underEast-monitor-composition-greybox').setData('region','underEast');
 return {image,panels:room.screens.panels,mainScreen:main,damage:false,
  snapshot(){return {greybox:true,animated:false,damage:false,panels:room.screens.panels.map(p=>({id:p.id,state:p.state,role:p.role||null,collision:p.collision})),mainScreen:main};},
  destroy(){image.destroy();s.textures.remove(COMPOSITION_KEY);},
 };
}

export default {
 id:'underEast',parts:{...WALL_PARTS,...RAMP_PARTS,
 pressureTank:{atlas:'interior',rect:[1177,25,339,521]},
 fanHousing:{atlas:'fan',rect:[60,24,795,670],pivot:[363,337]},
 fanRotor:{atlas:'fan',rect:[939,91,537,530],pivot:[269,270]},
 fanGrille:{atlas:'fan',rect:[1557,74,562,561],pivot:[281,280]},
 },
 assets:[SHARED_ASSETS.steel,SHARED_ASSETS.interior,SHARED_ASSETS.ramp,
  {order:13,type:'image',key:'production-fan',url:'assets/images/rework/full-port/fan-parts-v1.png'}],
 initialize(art,s,data){
  const room=data.underEastControlRoom;
  if(!room?.graybox||!room.screens.compositionGreybox)return;
  // Preserve structural chunks, but render the labelled device diagram behind actors.
  const backgrounds=data.art.filter(o=>o.controlRoomBackdrop&&o.region==='underEast');
  data.art=data.art.filter(o=>!backgrounds.includes(o)).concat(backgrounds);
  const composition=art.underEastComposition=makeCompositionGreybox(s,room,data);
  s.events.once('shutdown',()=>{
   composition.destroy();if(art.underEastComposition===composition)art.underEastComposition=null;
  });
 },
};
