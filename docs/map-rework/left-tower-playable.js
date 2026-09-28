import {WestTowerWorld,FLOORS,WORLD,BOX_SECONDS,TURRET_SECONDS,body} from '../../src/Systems/WestTowerWorld.js?v=tower-polish-7';
import {COMBAT_ZOOM} from '../../src/Systems/CombatView.js';

const world=new WestTowerWorld(),canvas=document.querySelector('#tower'),ctx=canvas.getContext('2d');
const images={},bounds={},keys=new Set(),pressed=new Set();
const ui={mode:'follow',edges:false,w:1280,h:720,scale:COMBAT_ZOOM,x:2050,y:6242,ratio:1,paused:false};
let ready=false,last=0,accumulator=0,drag=null;
const root='../../assets/images/rework/cargo-sample/';
const atlas={blue:[37,171,450,234],red:[553,171,438,233],deck:[25,706,555,116],support:[653,512,237,433],girder:[1007,664,516,166]};
const $=id=>document.getElementById(id);
function load(name,url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images[name]=im;resolve();};im.onerror=()=>reject(Error('无法加载素材：'+url));im.src=url;});}
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
function text(s,x,y,size=20,c='#9fb7c2'){ctx.fillStyle=c;ctx.font=`${size}px "Segoe UI","Microsoft YaHei",sans-serif`;ctx.fillText(s,x,y);}
function line(x1,y1,x2,y2,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function visible(x,y,w,h){const hw=ui.w/ui.scale/2,hh=ui.h/ui.scale/2;return x+w>ui.x-hw-120&&x<ui.x+hw+120&&y+h>ui.y-hh-120&&y<ui.y+hh+120;}
function art(part,x,y,w,h,dim=1){if(!visible(x,y,w,h))return;ctx.save();if(dim!==1)ctx.filter=`brightness(${dim}) saturate(.7)`;ctx.drawImage(images.structure,...atlas[part],x,y,w,h);ctx.restore();}
function platedBeam(x,y,w,h=64){
  if(!visible(x,y,w,h))return;
  for(let dx=0;dx<w;dx+=420){const sw=Math.min(420,w-dx);ctx.drawImage(images.structure,25,706,555*sw/420,116,x+dx,y,sw,h);}
  rect(x,y,w,5,'#b4c5c4');rect(x,y+5,w,4,'#314e5c');
}
function lamp(x,y,on=true){
  rect(x-19,y,38,12,'#344852');rect(x-13,y+12,26,4,on?'#ecc88a':'#5a6670');
  if(!on)return;const g=ctx.createRadialGradient(x,y+20,4,x,y+50,115);g.addColorStop(0,'#f7c87623');g.addColorStop(1,'#f7c87600');ctx.fillStyle=g;ctx.fillRect(x-120,y,240,200);
}
function panelWall(x,y,w,h,dark=false){
  if(!visible(x,y,w,h))return;
  rect(x,y,w,h,dark?'#08151d':'#0e222d');
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  for(let dx=0;dx<w;dx+=384)for(let dy=0;dy<h;dy+=256){
    const px=x+dx,py=y+dy;if(!visible(px,py,384,256))continue;
    rect(px+7,py+6,370,244,dark?'#0c1c25':'#142c36');
    line(px+9,py+8,px+373,py+8,dark?'#20343c':'#2a424a',2);line(px+8,py+8,px+8,py+247,'#233b43',2);
    line(px+374,py+9,px+374,py+248,'#07151b',5);line(px+10,py+248,px+372,py+248,'#06141b',5);
    for(const bx of [20,361])for(const by of [21,231]){rect(px+bx,py+by,5,5,'#3b5156');rect(px+bx+1,py+by+1,2,2,'#0c1a22');}
    for(let i=0;i<7;i++){const sx=px+30+(i*53+dy*3)%300,sy=py+44+(i*39+dx)%158;line(sx,sy,sx+10+i%3*8,sy,'#243943',1);}
    rect(px+36,py+30,48,2,'#263f48');rect(px+36,py+37,25,2,'#263f48');
  }ctx.restore();
}
function pipe(x1,y1,x2,y2,width=18){
  line(x1,y1+5,x2,y2+5,'#051018',width+8);line(x1,y1,x2,y2,'#203944',width);line(x1,y1-width*.22,x2,y2-width*.22,'#526367',Math.max(2,width*.16));
}
function machineBay(x,y,w,h,index){
  if(!visible(x,y,w,h))return;
  rect(x,y,w,h,'#091c25');rect(x+8,y+9,w-16,h-18,'#182f38');
  line(x+8,y+9,x+w-8,y+9,'#4a5d60',3);line(x+8,y+h-9,x+w-8,y+h-9,'#07141d',8);
  const fanX=x+w*.68,fanY=y+h*.42,rad=Math.min(62,h*.25);
  ctx.save();ctx.translate(fanX,fanY);ctx.fillStyle='#071a23';ctx.beginPath();ctx.arc(0,0,rad+12,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#415961';ctx.lineWidth=4;ctx.stroke();
  for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);rect(10,-4,rad-16,8,'#263e48');}ctx.restore();
  for(let i=0;i<7;i++){rect(x+25,y+34+i*16,w*.31,6,'#091b25');line(x+25,y+33+i*16,x+25+w*.31,y+33+i*16,'#3b5058',2);}
  rect(x+22,y+h-63,w-44,34,'#0b2029');text('VENT / '+String(index).padStart(2,'0'),x+33,y+h-40,17,'#748a8d');
  for(const dx of [14,w-19])for(const dy of [16,h-21])rect(x+dx,y+dy,4,4,'#748486');
}
function serviceDetail(){
  for(const [i,f] of ['G','1F','2F','3F','4F','5F'].entries()){
    const y=FLOORS[f];if(!visible(950,y-700,2260,700))continue;
    // Deep recesses and equipment stay behind the brighter circulation structure.
    rect(1180,y-650,880,172,'#091a25');
    for(let k=0;k<5;k++){const wx=1192+k*172;rect(wx,y-638,156,144,'#1a3540');line(wx+76,y-638,wx+76,y-494,'#071824',8);line(wx,y-563,wx+156,y-563,'#10252e',5);line(wx+8,y-629,wx+52,y-629,'#486067',3);}
    pipe(960,y-408,3180,y-408,16);pipe(2458,y-660,2458,y-78,14);
    for(let xx=1040;xx<3180;xx+=240){rect(xx,y-426,13,34,'#0b1c24');line(xx+3,y-425,xx+3,y-391,'#506167',3);}
    machineBay(2510,y-340,390,222,i+1);
    rect(2310,y-200,58,158,'#10232c');for(let yy=y-190;yy<y-46;yy+=18)line(2318,yy,2358,yy,'#3d5159',3);
    text(String(i).padStart(2,'0'),2970,y-380,82,'#2b434b');text('WEST SERVICE',2680,y-76,16,'#6d858c');
  }
  for(const [y,id] of [[FLOORS.B1,1],[FLOORS.B2,2]]){
    for(let x=3000;x<6450;x+=1200){machineBay(x,y-560,460,250,id);pipe(x+500,y-360,x+740,y-360,28);pipe(x+740,y-360,x+740,y-96,28);}
    for(let x=1110;x<6500;x+=380){rect(x,y-590,70,32,'#07141c');text('W-'+id,x+9,y-568,17,'#4d707b');}
  }
}
function backdrop(){
  rect(ui.x-ui.w/ui.scale,ui.y-ui.h/ui.scale,ui.w/ui.scale*2,ui.h/ui.scale*2,'#051521');
  if(ui.y-ui.h/ui.scale/2<FLOORS.G){
    ctx.globalAlpha=.13;ctx.drawImage(images.night,3200,1000,5500,5400);ctx.globalAlpha=1;
    for(const x of [3450,4120,5700,6420,7600]){rect(x,2800,94,3490,'#0b2633');line(x,3000,x+650,3000,'#173846',22);line(x+20,3100,x+520,3590,'#102f3d',16);}
    for(let x=3450;x<8540;x+=620){rect(x,5410,540,815,'#081c29');rect(x+8,5422,524,58,'#183641');for(let yy=5500;yy<6200;yy+=45)line(x+10,yy,x+526,yy,'#142d39',4);text('PORT / '+Math.floor(x/620),x+30,5460,21,'#365260');}
  }
  panelWall(160,128,3072,2420);
  for(const [f,y] of Object.entries(FLOORS)){
    if(['T','G','B2'].includes(f))continue;
    const h=f==='5F'?760:f==='1F'?704:768;
    panelWall(160,y,3072,h);
  }
  panelWall(160,FLOORS.G+104,6480,664,true);panelWall(160,FLOORS.B1+48,8384,720,true);
  panelWall(160,FLOORS.B2+80,8384,1100,true);
  for(const x of [240,910,2340,3150]){
    if(!visible(x,128,76,7680))continue;
    const top=Math.max(128,Math.floor((ui.y-ui.h/ui.scale/2)/384)*384);
    for(let y=top;y<7808;y+=384)art('support',x,y,76,384,.52);
    line(x+5,128,x+5,7808,'#3d5661',6);
  }
  for(const y of [FLOORS.B1-510,FLOORS.B2-400]){
    line(970,y,6620,y,'#071017',30);line(970,y-5,6620,y-5,'#2d4652',18);line(970,y-10,6620,y-10,'#5b7378',3);
    for(let x=1150;x<6620;x+=320){rect(x,y-22,12,40,'#425965');rect(x+3,y-27,6,50,'#1b303d');}
  }
  serviceDetail();
}
function stairs(){
  for(const r of world.activeRamps()){
    const x=Math.min(r.x1,r.x2),y=Math.min(r.y1,r.y2),w=Math.abs(r.x1-r.x2),h=Math.abs(r.y1-r.y2);
    if(!visible(x,y,w,h))continue;
    line(r.x1+8,r.y1+27,r.x2+8,r.y2+27,'#020d15',32);
    line(r.x1,r.y1+18,r.x2,r.y2+18,'#314b57',22);line(r.x1,r.y1+10,r.x2,r.y2+10,'#829698',4);
    line(r.x1,r.y1-69,r.x2,r.y2-69,'#324e59',7);line(r.x1,r.y1-71,r.x2,r.y2-71,'#839495',2);
    line(r.x1,r.y1-36,r.x2,r.y2-36,'#314e5a',3);
    const steps=Math.ceil(w/28),stepW=w/steps+3;
    for(let i=0;i<=steps;i++){const t=i/steps,tx=r.x1+(r.x2-r.x1)*t,ty=r.y1+(r.y2-r.y1)*t;
      rect(tx-stepW/2,ty,stepW,9,'#2b4350');rect(tx-stepW/2,ty,stepW,3,'#c1ccca');rect(tx-stepW/2+3,ty+4,stepW-6,2,'#566c73');
      if(i%5===0){line(tx,ty+19,tx,ty-70,'#56717a',5);rect(tx-5,ty+14,10,10,'#7a9095');rect(tx-2,ty+17,4,4,'#142934');}
    }
    for(const [tx,ty] of [[r.x1,r.y1],[r.x2,r.y2]]){rect(tx-29,ty+8,58,16,'#3b5663');rect(tx-28,ty,56,4,'#ddc493');}
  }
}
function environment(){
  for(const d of world.activeDecks())platedBeam(d.x,d.y,d.w,d.h);
  for(const w of world.staticSolids()){
    if(!visible(w.x,w.y,w.w,w.h))continue;
    if(w.id.startsWith('sealed-G-B1')||w.id==='B1-G-hatch'||w.id==='shaft-safety-cover')platedBeam(w.x,w.y,w.w,w.h);
    else{panelWall(w.x,w.y,w.w,w.h,true);line(w.x,w.y,w.x,w.y+w.h,'#59727c',5);}
  }
  for(const [floor,y] of Object.entries(FLOORS)){
    if(!visible(190,y-260,3020,260))continue;
    rect(1010,y-228,110,68,'#09202c');text(floor,1027,y-177,44,'#b6d9da');text(floor==='T'?'BROKEN BRIDGE':floor==='B1'?'WEST SERVICE / DARK SECTOR':floor==='B2'?'MAIN POWER / WEST UNDERPORT':'WEST TOWER',1160,y-185,22,'#7794a3');
    lamp(2020,y-255,floor!=='B1'||world.lightsB1);lamp(2650,y-255,floor!=='B1'||world.lightsB1);
    if(!['T','B1','B2'].includes(floor)){rect(2180,y-140,80,140,'#192f3a');for(let z=0;z<7;z++)line(2190,y-117+z*13,2248,y-117+z*13,'#071821',5);}
  }
  text(world.b1StairOpen?'B1 ↔ G / 应急楼梯开放':'B1 ↔ G / 在 B1 完成能源 B 后开放',1780,FLOORS.G+80,22,world.b1StairOpen?'#9bdac7':'#a29c82');
  text('检修通道 ↕ B2',6740,FLOORS.G-150,30,'#dac18d');text('W / ↑ 上行 · S / ↓ 下行',6740,FLOORS.G-106,21,'#a8c3cb');
  if(!world.stationPowered('G')){platedBeam(6720,FLOORS.G,320,32);text('先修 G 层 E0 · 安全盖锁定',6500,FLOORS.G-45,21,'#d5b575');}
  else text('通道开启 · 原路可爬回地面',6740,FLOORS.G-62,21,'#9bddc3');
  for(const x of [6690,7050]){rect(x,FLOORS.G-65,14,65,'#314753');rect(x,FLOORS.G-60,14,18,'#d3b575');}
  text('B2 出口 ←',6780,FLOORS.B2-120,24,'#afcdd0');
  for(const x of [6870,7000])line(x,FLOORS.G-74,x,FLOORS.B2,'#6b8288',9);
  for(let y=FLOORS.G-56;y<FLOORS.B2;y+=32){line(6870,y,7000,y,'#173340',13);line(6870,y-3,7000,y-3,'#8c9b94',4);}
  for(let y=FLOORS.G+90;y<FLOORS.B2-70;y+=192){line(6852,y,7017,y,'#304b58',5);line(6852,y,6852,y+115,'#304b58',5);}
  text('B2 → B1',2080,7560,26,'#a6c5ca');text('B1 / 能源 B →',4200,6840,29,'#99bdc6');
  for(let x=3350;x<6660;x+=640)lamp(x,6590,world.lightsB1);
  for(let x=1800;x<8500;x+=720)lamp(x,7420,true);
  if(visible(6140,6660,480,350)){
    const powered=world.turrets.find(t=>t.powered);
    rect(6150,6660,460,150,'#0a1f2b');rect(6154,6664,452,142,'#1b3542');
    text('EAST PURGE / POWER BUS',6180,6697,22,'#acbec5');
    text(powered?`TURRET ${powered.id} / ONLINE`:'BATTERY / OFFLINE',6180,6740,26,powered?'#97e2bd':'#967e5b');
    text('01    02    03   /   RANDOM LINK',6180,6779,19,'#8ba0ac');
    line(6430,6810,6430,6858,powered?'#8dcebd':'#324e5b',7);line(6430,6670,6640,6670,powered?'#8dcebd':'#324e5b',4);
  }
}
function cabinet(n,isEnergy=false){
  if(!visible(n.x,n.y-50,n.w,n.h+50))return;
  const on=isEnergy?n.on:n.done;
  rect(n.x-8,n.y-6,n.w+16,n.h+12,'#06141d');
  rect(n.x,n.y,n.w,n.h,'#405460');rect(n.x+5,n.y+6,n.w-10,n.h-10,'#283e4a');
  ctx.save();ctx.filter='saturate(.08) brightness(.7)';ctx.drawImage(images.console,n.x+8,n.y+5,n.w-16,n.h-9);ctx.restore();
  line(n.x+4,n.y+7,n.x+4,n.y+n.h-6,'#82969b',2);
  for(const dx of [4,n.w-7])for(const dy of [8,n.h-8])rect(n.x+dx,n.y+dy,3,3,'#a3b3b0');
  rect(n.x,n.y,n.w,5,on?'#91d8b5':'#d3a760');
  rect(n.x+n.w*.17,n.y+16,n.w*.64,n.h*.23,'#0a2330');
  rect(n.x+n.w*.23,n.y+23,n.w*.48,6,on?'#a0eac7':'#648492');
  if(isEnergy){rect(n.x+20,n.y+65,n.w-40,43,'#162731');line(n.x+25,n.y+87,n.x+n.w-25,n.y+(on?75:97),on?'#c8e4cb':'#c7ad76',8);}
  text(isEnergy?'ENERGY '+n.id:n.id,n.x-2,n.y-18,isEnergy?26:23,on?'#a5e1ca':'#e6c58d');
  if(!isEnergy&&n.progress>0){rect(n.x,n.y+n.h+9,n.w,5,'#172e39');rect(n.x,n.y+n.h+9,n.w*n.progress/BOX_SECONDS,5,'#d7b770');}
  if(isEnergy)text(n.id==='A'?'B1 照明总闸':'炮塔供电 · 随机一座',n.x-15,n.y+n.h+33,18,'#8faab7');
}
function lifts(){
  for(const l of [world.freight,world.crown]){
    const low=Math.max(...l.stops.map(f=>FLOORS[f])),high=Math.min(...l.stops.map(f=>FLOORS[f]));
    if(visible(l.x,high-240,l.w,low-high+260)){
      rect(l.x,high-240,l.w,low-high+240,'#081924');
      for(const dx of [12,l.w-18]){line(l.x+dx,high-240,l.x+dx,low,'#587581',10);line(l.x+dx+3,high-240,l.x+dx+3,low,'#9aadad',2);}
      for(let y=Math.max(high-220,Math.floor((ui.y-ui.h/ui.scale/2)/150)*150);y<low;y+=150)line(l.x+12,y,l.x+l.w-18,y,'#1b3541',4);
      line(l.x+l.w*.4,high-220,l.x+l.w*.4,l.y-230,'#88978d',3);line(l.x+l.w*.6,high-220,l.x+l.w*.6,l.y-230,'#88978d',3);
    }
    if(visible(l.x,l.y-240,l.w,280)){
      panelWall(l.x+18,l.y-238,l.w-36,238);platedBeam(l.x,l.y,l.w,32);platedBeam(l.x,l.y-252,l.w,24);
      const open=l.state==='open',opening=l.state==='opening',closing=l.state==='closing';
      const door= open?0:opening?Math.min(1,l.timer/.65):closing?1-Math.min(1,l.timer/.7):1;
      if(door>0){rect(l.x+24,l.y-218,(l.w-48)/2*door,218,'#3e515a');rect(l.x+l.w-24-(l.w-48)/2*door,l.y-218,(l.w-48)/2*door,218,'#3e515a');}
      lamp(l.x+l.w/2,l.y-238,true);text(l.id==='freight'?'LIFT / '+l.floor:'ROOF LIFT',l.x+50,l.y-140,27,'#d7bf82');
      if(l.state==='open')text(l.exitRequired?'EXIT →':'TRANSFER → '+world.liftDestination(l),l.x+45,l.y-86,22,'#a8e0db');
      if(l.state==='moving')text(l.target+'  '+(FLOORS[l.target]>l.y?'↓':'↑'),l.x+70,l.y-92,34,'#a8e0db');
    }
    for(const f of l.stops){
      const y=FLOORS[f];if(!visible(l.x,y-230,l.w+200,270))continue;
      if(l.floor!==f||!['open','opening','closing','boarded'].includes(l.state)){rect(l.x+l.w-14,y-220,28,220,'#4a5c63');for(let z=0;z<9;z++)rect(l.x+l.w-12,y-216+z*24,24,10,'#a48a54');}
      rect(l.x+l.w+24,y-88,60,88,'#294451');rect(l.x+l.w+31,y-78,46,24,'#0b2330');text(f,l.x+l.w+35,y-60,16,'#c0d7d4');rect(l.x+l.w+43,y-36,16,16,world.liftPowered(l,f)?'#83caaf':'#876746');
    }
  }
}
function shuttle(){
  const s=world.shuttle;
  line(3232,s.y-160,4750,s.y-160,'#4a6775',7);
  for(const x of [3160,4610]){rect(x-22,s.y-95,44,95,'#2b4553');rect(x-15,s.y-77,30,19,s.active?'#73b89f':'#715b46');text(x<4000?'S-T':'S-C',x-23,s.y-112,20,'#c5b282');}
  if(s.active){line(s.x+40,s.y-160,s.x+40,s.y-6,'#6c8188',5);line(s.x+s.w-40,s.y-160,s.x+s.w-40,s.y-6,'#6c8188',5);platedBeam(s.x,s.y,s.w,32);for(let x=s.x+10;x<s.x+s.w;x+=38)rect(x,s.y+14,19,10,'#c1a260');}
}
function crates(){
  for(const c of world.crates){if(c.destroyed||!visible(c.x,c.y,c.w,c.h))continue;
    if(c.cargo){art(c.color,c.x,c.y,c.w,c.h,.66);line(c.x,c.y,c.x+c.w,c.y,'#7c9195',3);text(c.id.replace('cargo-','MSP 0'),c.x+28,c.y+c.h-32,19,'#92a7a8');}
    else{const im=images[c.explosive?'crateRed':'crate'];ctx.save();ctx.filter='saturate(.5) brightness(.72)';ctx.drawImage(im,c.x,c.y,c.w,c.h);ctx.restore();}
    if(c.explosive){rect(c.x+10,c.y+10,c.w-20,6,'#c69c55');ctx.fillStyle='#e2ac5e';ctx.beginPath();ctx.moveTo(c.x+c.w/2,c.y+28);ctx.lineTo(c.x+c.w/2-18,c.y+63);ctx.lineTo(c.x+c.w/2+18,c.y+63);ctx.fill();text('!',c.x+c.w/2-4,c.y+57,22,'#35281f');}
    if(ui.edges)line(c.x,c.y,c.x+c.w,c.y,'#83dfc8',3);
  }
}
function turrets(){
  for(const t of world.turrets){if(!visible(t.x-120,t.y-140,340,310))continue;
    const cx=t.x+50,cy=t.y+40,on=t.powered;
    rect(t.x-42,t.y+t.h-12,184,12,'#acb8b4');rect(t.x-27,t.y+75,154,41,'#273e4a');
    for(const x of [t.x-14,t.x+105]){line(x,t.y+110,cx,t.y+28,'#6a7f84',14);rect(x-7,t.y+103,22,9,'#a8b4b1');}
    rect(cx-30,cy-12,60,62,'#132c38');rect(cx-22,cy-5,44,47,'#50646c');
    ctx.save();ctx.translate(cx,cy);ctx.rotate(t.angle);rect(-44,-27,112,54,'#102631');rect(-35,-22,93,41,'#5b6e74');rect(20,-14,100,27,'#1b303b');rect(25,-16,88,7,'#a4b0ac');rect(104,-20,29,40,'#405865');rect(122,-13,14,25,'#071923');for(let k=0;k<5;k++)rect(-29+k*15,-17,5,29,'#283f4b');ctx.restore();
    rect(t.x-60,t.y+50,33,67,'#34505b');rect(t.x-56,t.y+56,25,16,on?'#91e6bb':'#746e5e');
    text('D'+t.id,t.x+13,t.y-56,29,on?'#b8e6cc':'#7d9199');
    rect(t.x-35,t.y-39,170,7,'#18303b');rect(t.x-35,t.y-39,170*t.remaining/TURRET_SECONDS,7,'#a4d6bd');
    if(on){text('E / '+t.remaining.toFixed(1)+'s',t.x-30,t.y-9,20,'#bbe4c9');if(t.charge)line(cx,cy,cx+Math.cos(t.angle)*330,cy+Math.sin(t.angle)*330,'#c4b07588',2);}
  }
  text('DEFENSE / PURGE BATTERY',7190,FLOORS.G-245,29,'#839ba4');
  for(const s of world.shots)line(s.x-s.dx*32,s.y-s.dy*32,s.x,s.y,'#f9e5b1',7);
}
function actor(key,x,feet,scale=1,flip=false,rate=8){
  const im=images[key],size=key.startsWith('boss')?96:128,n=Math.floor(im.width/size),f=Math.floor(world.time*rate)%n,b=bounds[key][f];
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(Math.round(x),Math.round(feet));if(flip)ctx.scale(-1,1);ctx.drawImage(im,f*size,0,size,size,-(b.x+b.w/2)*scale,-(b.y+b.h)*scale,size*scale,size*scale);ctx.restore();
}
function actors(){
  const b=world.boss,p=world.player;
  if(b.active&&b.hp>0&&visible(b.x-130,b.y-200,260,220)){
    ctx.globalAlpha=b.quantum?(Math.floor(world.time*18)%2?.2:.65):1;
    actor(b.mode==='stunned'?'bossHurt':['charge','slam','warning'].includes(b.mode)?'bossAttack':Math.abs(b.vx)>5?'bossWalk':'boss',b.x,b.y,2.25,b.dir<0);ctx.globalAlpha=1;
    rect(b.x-85,b.y-177,170,6,'#182f3b');rect(b.x-85,b.y-177,170*b.hp/420,6,'#d2aa75');
    if(b.mode==='stunned'){text('STUN '+Math.max(0,b.stunUntil-world.time).toFixed(1),b.x-65,b.y-205,22,'#abe6e2');for(let i=0;i<3;i++)rect(b.x+Math.cos(world.time*5+i*2)*48,b.y-165+Math.sin(world.time*5+i*2)*9,6,6,'#bcebe6');}
  }
  const defend=world.time<p.parryUntil,key=defend?'defend':!p.grounded?'jump':Math.abs(p.vx)>4?'run':'idle';
  ctx.globalAlpha=world.time<p.invulnerable&&Math.floor(world.time*13)%2?.5:1;actor(key,p.x,p.y,1,p.facing<0,11);ctx.globalAlpha=1;
  if(defend){ctx.strokeStyle='#b7f6f1';ctx.lineWidth=5;ctx.beginPath();ctx.arc(p.x,p.y-32,45,-1.2,1.2);ctx.stroke();}
}
function effects(){for(const e of world.effects){const age=world.time-e.at,k=1-age/1.3;if(k<=0)continue;ctx.save();ctx.globalAlpha=k;
  if(e.kind==='explosion'){const radius=Math.min(350,age*1100);const g=ctx.createRadialGradient(e.x,e.y,0,e.x,e.y,Math.max(1,radius));g.addColorStop(0,'#fff5bb');g.addColorStop(.22,'#ecb869bd');g.addColorStop(.65,'#b56b3945');g.addColorStop(1,'#c6762200');ctx.fillStyle=g;ctx.fillRect(e.x-radius,e.y-radius,2*radius,2*radius);}
  if(['parry','shock'].includes(e.kind)){ctx.strokeStyle=e.kind==='parry'?'#c9ffff':'#e1bb81';ctx.lineWidth=6*k;ctx.beginPath();ctx.ellipse(e.x,e.y,20+age*260,12+age*60,0,0,Math.PI*2);ctx.stroke();}
  for(let i=0;i<16;i++){const a=i*2.399,r=age*(90+i*16);rect(e.x+Math.cos(a)*r,e.y+Math.sin(a)*r+age*age*220,4+i%3*3,3+i%4,'#c9b18b');}ctx.restore();}}
function darkness(){
  if(world.lightsB1)return;
  ctx.save();ctx.beginPath();ctx.rect(960,FLOORS.G+104,5680,FLOORS.B1-FLOORS.G-104);ctx.clip();
  const p=world.player,g=ctx.createRadialGradient(p.x,p.y-30,18,p.x,p.y-30,120);g.addColorStop(0,'#01040800');g.addColorStop(.4,'#0104085e');g.addColorStop(.75,'#010408e8');g.addColorStop(1,'#010408ff');ctx.fillStyle=g;ctx.fillRect(960,FLOORS.G+104,5680,664);ctx.restore();
}
function combatCues(){
  const b=world.boss;if(b.mode!=='warning'||!world.canBossAttack())return;
  const charge=b.attackCount%2===1,x=charge?b.x+(b.dir<0?-650:0):b.x-240,w=charge?650:480;
  rect(x,b.y-190,w,220,'#e6a45825');line(x,b.y-8,x+w,b.y-8,'#efb463',Math.max(4,2/ui.scale));
  text(charge?'突进 → 闪避':'重击 · 离开两侧范围',b.x-120,b.y-208,Math.max(22,13/ui.scale),'#ffc287');
}
function miniMap(){
  const x=ui.w-166,y=16,w=150,h=146,scale=Math.min(w/WORLD.width,h/WORLD.height);
  rect(x-9,y-8,w+18,h+29,'#07131dec');rect(x,y,3072*scale,7808*scale,'#294654');
  for(const d of world.activeDecks())rect(x+d.x*scale,y+d.y*scale,Math.max(1,d.w*scale),1,'#789997');
  for(const r of world.activeRamps())line(x+r.x1*scale,y+r.y1*scale,x+r.x2*scale,y+r.y2*scale,'#a9936b',1);
  for(const n of world.boxes)rect(x+n.x*scale-1,y+n.y*scale-1,3,3,n.done?'#96ebbc':'#d5aa68');
  rect(x+world.player.x*scale-2,y+world.player.y*scale-2,5,5,'#c6ffff');text('WEST / M 展开',x,y+h+13,10,'#91b2bb');
}
function gauge(q){
  const dial=$('gauge'),g=dial.getContext('2d'),cx=220,cy=149,r=116,a=v=>(150+240*v)*Math.PI/180;
  g.clearRect(0,0,440,230);g.fillStyle='#07131b';g.fillRect(0,0,440,230);
  const arc=(from,to,color,width)=>{g.beginPath();g.arc(cx,cy,r,a(from),a(to));g.lineWidth=width;g.strokeStyle=color;g.stroke();};
  arc(0,1,'#304953',22);arc(0,1,'#0f2530',16);arc(q.target-q.width,q.target+q.width,'#84d5b8',17);
  for(let i=0;i<=40;i++){const angle=a(i/40),l=i%5===0?15:7;g.strokeStyle=i%5===0?'#c1d0ca':'#5f7880';g.lineWidth=2;g.beginPath();g.moveTo(cx+Math.cos(angle)*(r+13),cy+Math.sin(angle)*(r+13));g.lineTo(cx+Math.cos(angle)*(r+13-l),cy+Math.sin(angle)*(r+13-l));g.stroke();}
  const angle=a(q.cursor);g.strokeStyle='#f9d590';g.lineWidth=4;g.beginPath();g.moveTo(cx-Math.cos(angle)*17,cy-Math.sin(angle)*17);g.lineTo(cx+Math.cos(angle)*100,cy+Math.sin(angle)*100);g.stroke();g.fillStyle='#a0b3b7';g.beginPath();g.arc(cx,cy,10,0,Math.PI*2);g.fill();
  g.textAlign='center';g.font='12px monospace';g.fillStyle='#849fa8';g.fillText('POWER SYNCHRONIZATION',cx,99);g.font='24px monospace';g.fillStyle='#dbe7df';g.fillText(q.direction<0?'← A':'D →',cx,129);
  for(let i=0;i<6;i++){g.fillStyle=i<q.round?'#9be2bf':'#263e47';g.fillRect(152+i*24,192,17,8);}
  dial.setAttribute('aria-label',`仪表指针 ${Math.round(q.cursor*100)}，目标 ${Math.round((q.target-q.width)*100)} 至 ${Math.round((q.target+q.width)*100)}，按 ${q.direction<0?'左':'右'}`);
}
function updateUi(){
  const p=world.player,interaction=world.interaction();
  $('health').textContent=`生命 ${p.hp}/5 · ${world.floorAt(p.y)}`;
  $('boss-view').textContent=world.boss.hp<=0?'Boss 已停止':world.canBossAttack()?'Boss 已进入视野':'Boss 在视野外';
  $('power').textContent=`G 通道 ${world.crownPowered?'开启 · 天台通电':'关闭 · E0 待修复'}${world.b1StairOpen?' · B1 楼梯开放':''}`;
  const battery=world.turrets.find(t=>t.powered);
  $('network').textContent=`B1 照明 ${world.lightsB1?'ON':'OFF'} · ${battery?`炮塔 ${battery.id} / ${battery.remaining.toFixed(1)}s`:'炮塔 OFF'}`;
  $('status').textContent=world.gameOver?world.message:ui.mode==='map'?'全图查看中 · 已暂停；M 返回 · 浅色楼面 / 金色楼梯 / 青色玩家':world.time<world.messageUntil?world.message:'贴住货箱推动；E + 方向可拉动。坠落货箱和爆炸会伤害玩家与 Boss。';
  $('prompt').hidden=!interaction||!!world.qte||!!world.operation||ui.mode!=='follow';$('prompt').textContent=interaction?.label||'';
  const q=world.qteState();$('qte-panel').hidden=!q;
  if(q){$('qte-title').textContent=`能源 ${q.id} · ${q.round} / ${q.total} 轮校准`;$('qte-task').textContent=`指针进入绿色刻度时按 ${q.direction<0?'← / A':'D / →'}。${q.id==='A'?'恢复 B1 照明。':'随机为一座炮塔供电；首次完成打开 B1 楼梯。'}`;gauge(q);$('qte-feedback').textContent=world.qte.feedback;}
  $('repair-panel').hidden=!world.operation;
  if(world.operation){$('repair-text').textContent=`E0 修理 ${Math.round(world.operation.progress/BOX_SECONDS*100)}% · ${BOX_SECONDS} 秒`;$('repair-progress').max=BOX_SECONDS;$('repair-progress').value=world.operation.progress;}
}
function render(){
  if(!ready)return;
  if(ui.mode==='follow'){ui.x=world.player.x;ui.y=world.player.y-world.player.h/2;ui.scale=COMBAT_ZOOM;}
  if(ui.mode==='map'){ui.scale=Math.min((ui.w-80)/WORLD.width,(ui.h-70)/WORLD.height);ui.x=WORLD.width/2;ui.y=WORLD.height/2;}
  ctx.setTransform(ui.ratio,0,0,ui.ratio,0,0);rect(0,0,ui.w,ui.h,'#051521');ctx.save();ctx.translate(ui.w/2,ui.h/2);ctx.scale(ui.scale,ui.scale);ctx.translate(-ui.x,-ui.y);
  backdrop();stairs();crates();environment();lifts();shuttle();turrets();world.boxes.forEach(b=>cabinet(b));Object.values(world.energy).forEach(n=>cabinet(n,true));actors();if(ui.mode!=='map')darkness();combatCues();effects();
  if(ui.edges)for(const d of [...world.activeDecks(),...world.crates.filter(c=>!c.destroyed)])line(d.x,d.y,d.x+d.w,d.y,'#c4e6d9',3);
  ctx.restore();if(ui.mode!=='map')miniMap();updateUi();
}
function resize(){ui.w=canvas.clientWidth;ui.h=canvas.clientHeight;world.setCombatViewport(ui.w,ui.h,COMBAT_ZOOM);ui.ratio=Math.min(2,window.devicePixelRatio||1);canvas.width=ui.w*ui.ratio;canvas.height=ui.h*ui.ratio;render();}
function setView(mode){ui.mode=mode;keys.clear();pressed.clear();$('map').setAttribute('aria-pressed',String(mode==='map'));$('follow').setAttribute('aria-pressed',String(mode==='follow'));canvas.focus({preventScroll:true});canvas.scrollIntoView({block:'center',behavior:'instant'});}
function animate(now){
  const delta=Math.min(.05,(now-(last||now))/1000);last=now;
  if(ready&&ui.mode!=='map'&&!ui.paused&&!document.hidden){accumulator+=delta;while(accumulator>=1/120){
    world.tick(1/120,{dir:(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),climb:(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0),descend:keys.has('KeyS')||keys.has('ArrowDown')||pressed.has('KeyS')||pressed.has('ArrowDown'),jump:pressed.has('Space'),useHeld:keys.has('KeyE'),usePressed:pressed.has('KeyE'),cancel:pressed.has('Escape'),judge:pressed.has('KeyA')||pressed.has('ArrowLeft')?-1:pressed.has('KeyD')||pressed.has('ArrowRight')?1:0,dash:pressed.has('ShiftLeft')||pressed.has('ShiftRight'),parry:pressed.has('KeyF')});
    pressed.clear();accumulator-=1/120;
  }}else accumulator=0;
  render();requestAnimationFrame(animate);
}
document.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
  if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  keys.add(e.code);if(e.repeat)return;pressed.add(e.code);
  if(e.code==='KeyM')setView(ui.mode==='map'?'follow':'map');
  if(e.code==='KeyR')world.retry();
});
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();pressed.clear();world.cancelOperation();ui.paused=true;});window.addEventListener('focus',()=>ui.paused=false);
$('follow').onclick=()=>setView('follow');$('map').onclick=()=>setView(ui.mode==='map'?'follow':'map');
$('edges').onclick=()=>{ui.edges=!ui.edges;$('edges').setAttribute('aria-pressed',String(ui.edges));};
$('retry').onclick=()=>{world.retry();setView('follow');};$('reset').onclick=()=>{world.reset();setView('follow');};
$('cancel').onclick=()=>{world.cancelOperation();canvas.focus();};$('judge-left').onclick=()=>world.judge(-1);$('judge-right').onclick=()=>world.judge(1);
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>{world.reviewStart(b.dataset.start);setView('follow');});
canvas.addEventListener('pointerdown',e=>{canvas.focus();if(ui.mode==='detail')drag={x:e.clientX,y:e.clientY,wx:ui.x,wy:ui.y};});
canvas.addEventListener('pointermove',e=>{if(drag){ui.x=drag.wx-(e.clientX-drag.x)/ui.scale;ui.y=drag.wy-(e.clientY-drag.y)/ui.scale;}});window.addEventListener('pointerup',()=>drag=null);
function frameBounds(im,size){const c=document.createElement('canvas');c.width=im.width;c.height=size;const g=c.getContext('2d');g.drawImage(im,0,0);const pixels=g.getImageData(0,0,c.width,size).data,out=[];for(let f=0;f<im.width/size;f++){let x0=size,y0=size,x1=0,y1=0;for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*c.width+f*size+x)*4+3]>0){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}out.push({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1});}return out;}
async function init(){
  await Promise.all([load('structure',root+'structure-atlas-v2.png'),load('night',root+'night.png'),load('crate',root+'cargo-01.png'),load('crateRed',root+'cargo-05.png'),load('console','../../assets/tiles/p6-input/cover_147.png'),...['idle','run','jump','defend'].map(k=>load(k,`../../assets/images/player/player_${k}.png`)),...Object.entries({boss:'blue_idle',bossWalk:'blue_walk',bossAttack:'blue_attack',bossHurt:'blue_hurt'}).map(([k,n])=>load(k,`../../assets/images/boss/${n}.png`))]);
  for(const key of ['idle','run','jump','defend','boss','bossWalk','bossAttack','bossHurt'])bounds[key]=frameBounds(images[key],key.startsWith('boss')?96:128);
  ready=true;resize();window.westTower={ready:true,world,ui};
}
new ResizeObserver(resize).observe(canvas);init().catch(e=>{$('error').textContent=e.message;console.error(e);});requestAnimationFrame(animate);
