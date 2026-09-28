import movement from '../../src/PlayerAbilities/PlayerAbilityConfig.js';

// This is an isolated material/traversal study. It does not replace a game map.
const W=4480,H=2816,FLOOR=2688,BOX_H=256;
const RELEASE_SECONDS=15;
const canvas=document.querySelector('#cargo'),ctx=canvas.getContext('2d');
const root='../../assets/images/rework/cargo-sample/';
const images={},frames={},keys=new Set();
const frameSize=key=>key==='boss'?96:128;
const ui={mode:'overview',edges:false,scale:1,x:0,y:0,width:0,height:0,pixelRatio:2,drag:null};
const state={time:0,accumulator:0,releaseProgress:0,operating:false,operationBlocked:false,drop:'suspended',dropY:1440,dropVy:0,dropVx:0,loadX:3264,dropAt:0,releasedAt:-10,impactAt:-10,bossHit:false,hitAt:-10,swingAngle:.18,swingVelocity:.12};
const player={x:240,y:FLOOR,w:24,h:60,vx:0,vy:0,airCarryVx:0,slipVx:0,jumps:0,grounded:true,facing:1,surface:'ground',checkpoint:false};
const deck=(id,x,y,w,h=80)=>({id,x,y,w,h,type:'platform'});
const decks=[deck('ground',0,FLOOR,W),
 deck('lower-west',256,2304,1440),deck('lower-east',1728,2368,512),
 deck('west-foot',64,1984,320),deck('middle-foot',432,1952,1232),deck('east-foot',1744,2112,512),
 deck('middle-turn',1280,1664,736),deck('west-turn',448,1408,416),deck('upper-turn',1064,1312,800),
 deck('west-canopy',64,928,1392),deck('west-crown',64,608,912),deck('middle-crown',1344,640,432),
 deck('east-shoulder',1872,1152,400),deck('east-crown',1888,864,384,64),
 deck('crane-left-low',2384,2304,640),deck('crane-left-mid',2304,1696,704),deck('crane-left-high',2384,1120,464),
 deck('quay-low',3888,2304,464),deck('quay-mid',3792,1952,608),deck('quay-upper',3952,1408,448),deck('quay-crown',3920,928,480)];
const containers=[];
function box(id,x,bottom,w,h=BOX_H,color='blue'){
  // Layout dimensions describe a stack envelope, never a freely stretched sprite.
  const [,,sourceW,sourceH]=atlas[color],aspect=sourceW/sourceH;
  const rows=Math.max(h>300?2:1,Math.min(2,Math.round(aspect*h/w)));
  const unitH=h/rows,unitW=unitH*aspect;
  // Preserve exposed landing edges on the ascent path while changing real solids.
  const rightAligned=['lower-blue','middle-blue','upper-right','tower-blue','right-step'].includes(id);
  const left=rightAligned?x+w-unitW:x;
  for(let row=0;row<rows;row++)containers.push({
    id:row===rows-1?id:`${id}-lower-${row}`,stackId:id,
    x:left,y:bottom-unitH*(row+1),w:unitW,h:unitH,color,type:'cargo'
  });
}
const crane={x:2400,y:512,w:2000,right:4224,loadX:3264,loadW:BOX_H*439/252};
const beam={id:'gantry',x:2400,y:512,w:2000,h:112,type:'platform'};
const hoist={pivotY:600,length:755,top:1324,width:508,height:54,scale:.46};
const loadAttached=()=>state.drop==='suspended'||state.drop==='warning';
function grabRect(){const dx=Math.sin(state.swingAngle)*hoist.length,dy=(Math.cos(state.swingAngle)-1)*hoist.length;return {id:'grab',x:crane.loadX+crane.loadW/2+dx-hoist.width/2,y:hoist.top+dy,w:hoist.width,h:hoist.height,type:'platform'};}
function suspended(){const g=grabRect();return {id:'load',x:loadAttached()?g.x+g.w/2-crane.loadW/2:state.loadX,y:loadAttached()?g.y+116:state.dropY,w:crane.loadW,h:BOX_H,type:'cargo'};}
const status=document.querySelector('#status');
let jumpQueued=false,wasBlurred=false,ready=false;

function say(text){status.textContent=text;}
function image(name,path){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images[name]=im;resolve();};im.onerror=()=>reject(new Error(`素材未载入：${path}`));im.src=path;});}
function tinted(im,saturation=.54,brightness=.78){const out=document.createElement('canvas');out.width=im.width;out.height=im.height;const c=out.getContext('2d');c.imageSmoothingEnabled=false;c.filter=`saturate(${saturation}) brightness(${brightness})`;c.drawImage(im,0,0);return out;}
function sprite(im,x,y,w=im.width,h=im.height){ctx.drawImage(im,Math.round(x),Math.round(y),w,h);}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function label(text,x,y,size=16,color='#99aebb'){ctx.font=`${size}px monospace`;ctx.fillStyle=color;ctx.fillText(text,x,y);}

function buildLayout(){
  // Positions follow the approved A / STACKED MAZE silhouette: short, overlapping
  // load decks, asymmetric towers and vertical openings, instead of long shelf rows.
  box('base-blue',416,FLOOR,576,384);box('base-red',1904,FLOOR,336,320,'red');
  box('lower-blue',432,2304,512,192);box('lower-right',1728,2368,384);box('right-step',1920,2112,320,224);
  box('west-red',80,1984,320,320,'red');box('west-blue',96,1664,320,384);
  box('middle-red',928,1952,512,288,'red');box('middle-blue',1648,1664,320,192);
  box('west-bridge',480,1408,384);box('upper-left',1072,1312,288,224);box('upper-right',1504,1312,288);
  box('canopy-red',80,928,256,256,'red');box('canopy-blue',760,928,256);box('canopy-long',1024,928,432,256,'red');
  box('crown-red',80,608,224,256,'red');box('crown-blue',336,608,624);
  box('crown-short',1320,640,192,224);box('crown-rust',1536,640,224,256,'red');
  box('tower-red',1888,1152,320,288,'red');box('tower-blue',1904,864,288);
  box('crane-foot',2400,FLOOR,320,256,'red');box('crane-low',2544,2304,384,288);
  box('crane-mid-red',2336,1696,256,256,'red');box('crane-mid',2592,1696,384,320);
  box('crane-high',2448,1120,352,320);
  box('quay-base',3904,FLOOR,416,384);box('quay-foot',4176,2304,224,320,'red');
  box('quay-blue',3840,1952,352,288);box('quay-red',4192,1952,192,288,'red');
  box('quay-upper',4000,1408,352,288);box('quay-top-red',4128,928,256,288,'red');box('quay-top-blue',3904,928,208,224);
}

function collisionRects(){return [...decks,beam,...containers,grabRect(),...(['suspended','warning','landed'].includes(state.drop)?[suspended()]:[])];}
function overlaps(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function body(){return{x:player.x-player.w/2,y:player.y-player.h,w:player.w,h:player.h};}
function reset(){Object.assign(player,{x:240,y:FLOOR,vx:0,vy:0,airCarryVx:0,slipVx:0,jumps:0,grounded:true,surface:'ground',facing:1,checkpoint:false});Object.assign(state,{time:0,releaseProgress:0,operating:false,operationBlocked:false,drop:'suspended',dropY:1440,dropVy:0,dropVx:0,loadX:crane.loadX,releasedAt:-10,impactAt:-10,bossHit:false,hitAt:-10,swingAngle:.18,swingVelocity:.12});keys.clear();jumpQueued=false;say('入口已复位 · 箱顶、平台与吊爪均可站立');}
function drop(){if(state.drop!=='suspended'){say('吊箱已释放 · 按“复位”恢复装卸场');return;}state.drop='warning';state.dropAt=state.time;say('吊箱即将释放 · 注意下方装卸井');}
function operationSite(){
  if(!player.grounded)return null;
  const g=grabRect();
  if(player.surface==='grab'&&Math.abs(player.y-g.y)<2&&player.x>=g.x+player.w/2&&player.x<=g.x+g.w-player.w/2)return 'grab';
  if(player.surface==='ground'&&Math.hypot(player.x-3134,player.y-FLOOR)<180)return 'console';
  return null;
}
function canOperate(){return operationSite()!==null;}
function interruptOperation(){state.operating=false;state.operationBlocked=true;say('离开操作范围 · 放箱已强制中断，进度保留；站稳后松开并重新按住 E');}
function tick(dt){
  const site=operationSite();
  if(!keys.has('KeyE'))state.operationBlocked=false;
  if(state.operating&&!site)interruptOperation();
  state.operating=state.drop==='suspended'&&keys.has('KeyE')&&!!site&&!state.operationBlocked;
  if(state.operating){player.airCarryVx=0;jumpQueued=false;}
  const oldGrab=grabRect(),oldLoad=suspended(),attachedBefore=loadAttached();
  const dir=state.operating?0:(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
  const ridingId=player.grounded&&(player.surface==='grab'||(player.surface==='load'&&attachedBefore))?player.surface:null;
  state.time+=dt;
  const weight=ridingId?Math.max(-1,Math.min(1,(player.x-oldGrab.x-oldGrab.w/2)/(oldGrab.w/2))):0;
  const previousCarryVx=hoist.length*Math.cos(state.swingAngle)*state.swingVelocity;
  const damping=.16+1.8*Math.pow(Math.abs(state.swingAngle)/.21,6);
  const acceleration=-(900/hoist.length)*Math.sin(state.swingAngle)-damping*state.swingVelocity+.07*Math.sin(state.time*1.05)+(ridingId ? .035*weight+.045*dir : 0);
  state.swingVelocity+=acceleration*dt;state.swingAngle+=state.swingVelocity*dt;
  if(Math.abs(state.swingAngle)>.24){state.swingAngle=Math.sign(state.swingAngle)*.24;state.swingVelocity*=-.35;}
  const currentGrab=grabRect(),currentLoad=suspended();
  const carryX=currentGrab.x-oldGrab.x,carryY=currentGrab.y-oldGrab.y;
  if(ridingId){player.x+=carryX;player.y+=carryY;}
  // Finite deck friction: the rider lags behind the accelerating steel instead of sticking to it.
  if(ridingId==='grab'){
    const platformAx=(hoist.length*Math.cos(state.swingAngle)*state.swingVelocity-previousCarryVx)/dt;
    const velocity=(player.slipVx||0)-Math.max(-400,Math.min(400,platformAx))*dt;
    player.slipVx=Math.sign(velocity)*Math.max(0,Math.abs(velocity)-45*dt)*Math.exp(-.3*dt);
  }else player.slipVx=0;
  if(state.drop==='warning'&&state.time-state.dropAt>1){
    state.loadX=currentLoad.x;state.dropY=currentLoad.y;state.dropVx=carryX/dt;state.dropVy=carryY/dt;state.releasedAt=state.time;state.drop='falling';
    if(ridingId==='load'){player.grounded=false;player.surface=null;player.airCarryVx=carryX/dt;player.vy=carryY/dt;}
    say('夹爪张开 · 货箱释放，吊爪仍可站立');
  }
  if(state.drop==='falling'){
    const oldBottom=state.dropY+BOX_H,oldLoadX=state.loadX;state.dropVy+=900*dt;let nextY=state.dropY+state.dropVy*dt;
    state.loadX+=state.dropVx*dt;state.dropVx*=Math.exp(-.1*dt);
    for(const r of [...decks,beam,...containers])if(nextY<r.y+r.h&&nextY+BOX_H>r.y){
      if(state.dropVx>0&&oldLoadX+crane.loadW<=r.x+.1&&state.loadX+crane.loadW>r.x){state.loadX=r.x-crane.loadW;state.dropVx=0;}
      if(state.dropVx<0&&oldLoadX>=r.x+r.w-.1&&state.loadX<r.x+r.w){state.loadX=r.x+r.w;state.dropVx=0;}
    }
    const surfaces=[...decks,beam,...containers].filter(r=>state.loadX<r.x+r.w&&state.loadX+crane.loadW>r.x&&oldBottom<=r.y+.1&&nextY+BOX_H>=r.y).sort((a,b)=>a.y-b.y);
    const endY=surfaces.length?surfaces[0].y-BOX_H:nextY;
    const sweep={x:Math.min(oldLoadX,state.loadX),y:state.dropY,w:crane.loadW+Math.abs(state.loadX-oldLoadX),h:Math.max(BOX_H,endY+BOX_H-state.dropY)};
    if(overlaps(body(),sweep)){state.hitAt=state.time;Object.assign(player,{x:240,y:FLOOR,vx:0,vy:0,airCarryVx:0,slipVx:0,jumps:0,grounded:true,surface:'ground'});say('被落箱命中 · 已返回入口');}
    if(overlaps({x:3440,y:FLOOR-148,w:96,h:148},sweep))state.bossHit=true;
    state.dropY=endY;
    if(surfaces.length){state.drop='landed';state.dropVy=0;state.impactAt=state.time;say('吊箱已落地 · 新箱顶可以站立；右侧仍有通路');}
  }
  player.vx=dir*movement.runSpeed+player.airCarryVx+player.slipVx;if(dir)player.facing=dir;
  if(jumpQueued&&player.jumps<movement.maxJumps){player.vy=(player.jumps===0?movement.jumpPower:movement.doubleJumpPower)+(ridingId?carryY/dt:0);if(ridingId){player.airCarryVx=carryX/dt+player.slipVx;player.slipVx=0;player.vx=dir*movement.runSpeed+player.airCarryVx;state.swingVelocity-=dir*.01;}player.jumps++;player.grounded=false;}
  jumpQueued=false;
  const solids=collisionRects(),oldX=player.x;
  player.x=Math.max(player.w/2,Math.min(W-player.w/2,player.x+player.vx*dt));
  for(const r of solids)if(overlaps(body(),r)){
    if(player.vx>0&&oldX+player.w/2<=r.x+.1)player.x=r.x-player.w/2;
    if(player.vx<0&&oldX-player.w/2>=r.x+r.w-.1)player.x=r.x+r.w+player.w/2;
  }
  const oldY=player.y;player.vy=Math.min(movement.maxFallSpeed,player.vy+900*dt);player.y+=player.vy*dt;player.grounded=false;player.surface=null;
  const landing=solids.filter(r=>{const before=r.id===ridingId?r.y:r.id==='grab'?oldGrab.y:r.id==='load'&&attachedBefore?oldLoad.y:r.y;return player.x+player.w/2>r.x&&player.x-player.w/2<r.x+r.w&&oldY<=before+.1&&player.y>=r.y;}).sort((a,b)=>a.y-b.y)[0];
  if(player.vy>=0&&landing){
    if(landing.id==='grab'&&ridingId!=='grab'){state.swingVelocity+=Math.sign(player.x-landing.x-landing.w/2||player.vx||1)*Math.min(.04,player.vy/18000);say('已站上吊爪 · A / D 移动压动吊具，空格跳离，按住 E 操作放箱（15 秒，松开保留）');}
    player.y=landing.y;player.vy=0;player.airCarryVx=0;player.jumps=0;player.grounded=true;player.surface=landing.id;
  }
  if(player.vy<0){const ceilings=solids.filter(r=>player.x+player.w/2>r.x&&player.x-player.w/2<r.x+r.w&&oldY-player.h>=r.y+r.h-.1&&player.y-player.h<=r.y+r.h).sort((a,b)=>(b.y+b.h)-(a.y+a.h));if(ceilings[0]){player.y=ceilings[0].y+ceilings[0].h+player.h;player.vy=0;}}
  if(ridingId==='grab'&&!player.grounded&&player.vy>=0){player.airCarryVx=carryX/dt+player.slipVx;player.slipVx=0;}
  // Commit work only after movement/contact resolution, so sliding out cannot finish the last tick.
  if(state.operating){
    if(operationSite()!==site)interruptOperation();
    else{
      state.releaseProgress=Math.min(RELEASE_SECONDS,state.releaseProgress+dt);
      if(state.releaseProgress>=RELEASE_SECONDS-1e-8){state.releaseProgress=RELEASE_SECONDS;state.operating=false;drop();}
    }
  }
  if(player.y>H+200)reset();
  if(!player.grounded)player.airCarryVx*=Math.exp(-1.3*dt);
  if(player.surface==='gantry'&&!player.checkpoint){player.checkpoint=true;say('已到达吊机主梁 · 可以沿梁顶继续移动');}
}

function drawBackdrop(){
  rect(-W,-H,W*3,H*3,'#03131f');
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#082738');g.addColorStop(.55,'#051c2c');g.addColorStop(1,'#030f19');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.globalAlpha=.1;sprite(images.night,0,0,W,H);ctx.globalAlpha=1;
  for(const [x,y,w,h] of [[150,640,64,2048],[800,400,56,2288],[1216,960,88,1728],[2160,448,96,2240],[3040,896,112,1792],[3776,800,96,1888]]){
    rect(x,y,w,h,'#0b2939');rect(x+8,y+12,w-16,h-12,'#092131');rect(x-12,y, w+24,20,'#102c3b');
  }
  // Distant warehouse wall remains subdued; warm lamps belong to actual bays.
  for(const x of [480,1136,1808,3952]){rect(x,1248,120,1440,'#081e2b');rect(x+8,1256,104,1428,'#071b27');}
}
const atlas={blue:[37,171,450,234],red:[553,171,438,233],yellow:[1063,152,439,252],deck:[25,706,555,116],support:[653,512,237,433],girder:[1007,664,516,166]};
function art(name,x,y,w,h,material=images.structure){ctx.drawImage(material,...atlas[name],Math.round(x),Math.round(y),w,h);}
function steelSupport(x,top,bottom,w=144){for(let y=top;y<bottom;y+=336){const h=Math.min(336,bottom-y);ctx.drawImage(images.structure,653,512,237,433*h/336,x,y,w,h);}}
function drawSupports(){
  ctx.save();ctx.filter='brightness(.57) saturate(.7)';
  for(const [x,t,b,w] of [[80,2064,FLOOR,144],[320,2384,FLOOR,128],[1168,2384,FLOOR,168],[1624,2448,FLOOR,144],[2032,2448,FLOOR,144],[480,2032,2304,128],[1504,2032,2304,144],[1840,1744,2112,144],[480,1488,1984,144],[1168,1392,1696,144],[1720,1392,1664,144],[416,1008,1408,144],[1296,1008,1312,144],[528,688,928,144],[1616,720,1312,144],[2056,928,1152,144],[2816,2384,FLOOR,144],[2832,1776,2304,144],[2688,1200,1696,128],[4240,1488,1952,128],[3860,2032,FLOOR,144]])steelSupport(x,t,b,w);
  ctx.restore();
}
function drawCrane(){
  for(const x of [crane.x,crane.right]){
    ctx.save();ctx.filter='brightness(.68)';
    for(let y=624;y<FLOOR;y+=384){ctx.save();ctx.translate(x+144,y);ctx.rotate(Math.PI/2);art('deck',0,0,Math.min(384,FLOOR-y),144);ctx.restore();}
    ctx.restore();art('deck',x-32,FLOOR-48,208,48);
    // Braced shoulder transfers the beam load into the two visible columns.
    ctx.strokeStyle='#050e15';ctx.lineWidth=64;ctx.beginPath();ctx.moveTo(x+72,944);ctx.lineTo(x===crane.x?x+384:x-224,624);ctx.stroke();ctx.strokeStyle='#25404f';ctx.lineWidth=40;ctx.stroke();
  }
  const top=crane.y,cx=crane.loadX+crane.loadW/2;
  art('deck',crane.x-32,top,crane.w+32,112);
  label('M O R N I N G S T A R   P O R T',crane.x+360,top+72,32,'#a8b9bf');label('SWL 40T',crane.x+1580,top+72,26,'#a8b9bf');
  ctx.drawImage(images.structure,1007,664,90,166,crane.x-16,top-32,116,144);
  ctx.drawImage(images.structure,1433,664,90,166,crane.right+28,top-32,116,144);
  const f=Math.floor(state.time*6)%4;
  ctx.save();ctx.filter='saturate(.6) brightness(.8)';ctx.drawImage(images['crane-trolley'],f*96,0,96,64,cx-112,top-120,224,150);ctx.restore();
  art('deck',cx-224,top+76,448,28);
}
function drawHoist(){
  const g=grabRect(),cx=g.x+g.w/2,pivotX=crane.loadX+crane.loadW/2;
  for(const offset of [-207,207]){
    ctx.beginPath();ctx.moveTo(pivotX+offset,hoist.pivotY);ctx.lineTo(cx+offset,g.y+31);
    ctx.strokeStyle='#040b12';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#8e938a';ctx.lineWidth=2;ctx.stroke();
  }
  const openness=loadAttached()?0:Math.min(1,(state.time-state.releasedAt)/.18);
  ctx.save();
  for(const [sy,alpha] of [[128,1-openness],[608,openness]])if(alpha>0){ctx.globalAlpha=alpha;ctx.drawImage(images.claw,0,sy,1536,352,cx-768*hoist.scale,g.y-16*hoist.scale,1536*hoist.scale,352*hoist.scale);}
  ctx.restore();
}
function drawContainers(){
  for(const b of containers){
    // Preserve the complete source face: stretched patches break rib spacing and wear.
    // Opaque color grading pushes the cargo behind the ungraded foreground steel.
    art(b.color,b.x,b.y,b.w,b.h,images.cargoMaterial);
  }
  const b=suspended();art('yellow',b.x,b.y,b.w,b.h,images.loadMaterial);
  if(state.drop==='warning'){
    ctx.save();ctx.strokeStyle=Math.floor(state.time*6)%2?'#c79a59':'#7e6543';ctx.setLineDash([12,14]);ctx.lineWidth=3;ctx.strokeRect(b.x,b.y+b.h,b.w,FLOOR-b.y-b.h);ctx.restore();
  }
}
function drawDeck(p){
  // The top cap and solid front fascia render after both cargo and support columns.
  // All collision surfaces share this exact top coordinate.
  // Stretch the long middle steel plates; preserve chunky end caps at every break.
  const [sx,sy,sw,sh]=atlas.deck,cap=28;
  ctx.drawImage(images.structure,sx,sy,44,sh,p.x,p.y,cap,p.h);
  ctx.drawImage(images.structure,sx+44,sy,sw-88,sh,p.x+cap,p.y,p.w-cap*2,p.h);
  ctx.drawImage(images.structure,sx+sw-44,sy,44,sh,p.x+p.w-cap,p.y,cap,p.h);
  rect(p.x+6,p.y,p.w-12,5,'#ccd5d2');rect(p.x+3,p.y+p.h-6,p.w-6,6,'#020b12');
  if(p.id!=='ground'){
    if(p.w>800)label('CY / 07',p.x+48,p.y+52,14,'#7b8d95');
  }else{
    rect(0,p.y+p.h,W,H-p.y-p.h,'#172b39');
    for(let x=0;x<W;x+=256){rect(x,p.y+p.h,4,80,'#0a1925');}
  }
}
function drawDetails(){
  for(const [x,y] of [[1040,2390],[1040,1510],[880,1020],[1712,762],[2128,1620],[3064,2040]]){
    rect(x,y,4,60,'#172f3c');rect(x-22,y+57,48,12,'#ae864d');rect(x-16,y+68,36,6,'#f1d393');
    const g=ctx.createRadialGradient(x+2,y+72,4,x+2,y+140,136);g.addColorStop(0,'#efb65b38');g.addColorStop(1,'#efb65b00');ctx.fillStyle=g;ctx.fillRect(x-140,y+52,280,248);
  }
  // One control box and two marked landing stops, both confined to the loading bay.
  ctx.save();ctx.filter='saturate(.15) brightness(.65)';sprite(images.console,3104,FLOOR-96,60,96);ctx.restore();
  for(const x of [3216,3760]){rect(x,FLOOR-40,16,40,'#263a44');rect(x,FLOOR-38,16,8,state.drop==='warning'?'#f5bf63':'#a9864b');}
}
function drawActor(key,x,feet,scale,frame,flip=false){
  const im=images[key],size=frameSize(key),n=Math.floor(im.width/size),idx=frame%n,b=frames[key][idx];
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(Math.round(x),Math.round(feet));if(flip)ctx.scale(-1,1);
  ctx.drawImage(im,idx*size,0,size,size,-(b.x+b.w/2)*scale,-(b.y+b.h)*scale,size*scale,size*scale);ctx.restore();
}
function drawActors(){
  if(!state.bossHit)drawActor('boss',3488,FLOOR,2.25,Math.floor(state.time*5));
  else if(state.time-state.impactAt<.18){ctx.globalAlpha=.35;drawActor('boss',3488,FLOOR,2.25,0);ctx.globalAlpha=1;}
  const name=!player.grounded?'jump':!state.operating&&Math.abs(player.vx-player.slipVx)>1?'run':'idle';
  drawActor(name,player.x,player.y,1,Math.floor(state.time*(name==='run'?11:6)),player.facing<0);
  if(state.time-state.hitAt<.22){ctx.strokeStyle='#d3a475';ctx.lineWidth=2;ctx.strokeRect(player.x-20,player.y-70,40,70);}
  if(state.time-state.impactAt<.6){const age=state.time-state.impactAt;ctx.globalAlpha=(.6-age)/.6;for(let i=0;i<18;i++){const dx=(i%2?-1:1)*(i*13+20)*age;rect(state.loadX+crane.loadW/2+dx,FLOOR-8-Math.sin(age*5)*(i%4+1)*12,8,5,'#8b8880');}ctx.globalAlpha=1;}
}
function drawEdges(){
  ctx.lineWidth=3;
  for(const p of collisionRects()){
    ctx.strokeStyle=p.type==='cargo'?'#62c9c4':'#e1e5df';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+p.w,p.y);ctx.stroke();
  }
}
function camera(){
  if(ui.mode==='overview'){ui.scale=Math.min((ui.width-48)/W,(ui.height-46)/H);ui.x=W/2;ui.y=H/2;}
  if(ui.mode==='play'){ui.scale=.75;ui.x=player.x;ui.y=player.y-player.h/2;}
}
function render(){
  if(!ready)return;
  const panel=document.querySelector('#release-panel'),bar=document.querySelector('#release-progress'),text=document.querySelector('#release-text');
  const progress=state.releaseProgress||0,percent=Math.round(progress/RELEASE_SECONDS*100);
  panel.hidden=progress===0&&!canOperate();bar.max=RELEASE_SECONDS;bar.value=progress;
  text.textContent=state.drop!=='suspended'?'放箱操作完成 · 100%':state.operating?`正在解锁吊箱 · ${percent}% · 无法移动 / 跳跃`:`${state.operationBlocked?'脱离范围 · 已中断':progress>0?'进度已保留':'吊箱待解锁'} · ${percent}% · ${!canOperate()?'返回操作位置':state.operationBlocked?'松开后重新按 E':'按住 E'}（剩余 ${(RELEASE_SECONDS-progress).toFixed(1)} 秒）`;
  camera();ctx.setTransform(ui.pixelRatio,0,0,ui.pixelRatio,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';rect(0,0,ui.width,ui.height,'#09141e');
  ctx.save();ctx.translate(ui.width/2,ui.height/2);ctx.scale(ui.scale,ui.scale);ctx.translate(-ui.x,-ui.y);
  drawBackdrop();drawSupports();drawCrane();drawContainers();drawHoist();drawDetails();decks.forEach(drawDeck);drawActors();if(ui.edges)drawEdges();ctx.restore();
}
function resize(){ui.width=Math.floor(canvas.clientWidth);ui.height=Math.floor(canvas.clientHeight);canvas.width=ui.width*ui.pixelRatio;canvas.height=ui.height*ui.pixelRatio;render();}
function view(mode){ui.mode=mode;if(mode==='detail'){ui.scale=.42;ui.x=1168;ui.y=1520;}if(mode==='right'){ui.scale=.42;ui.x=3376;ui.y=1600;}if(mode==='hoist'){ui.scale=.85;ui.x=crane.loadX+crane.loadW/2;ui.y=hoist.top+64;}document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));if(mode==='play'){say('A / D 移动，空格二段跳 · 玩家始终居中');canvas.focus({preventScroll:true});}render();}
function testRide(){reset();const g=grabRect();Object.assign(player,{x:g.x+g.w*.58,y:g.y,grounded:true,surface:'grab'});view('hoist');canvas.focus({preventScroll:true});say('吊爪试站入口 · A / D 压动吊具，空格跳离，按住 E 操作放箱（15 秒，松开保留）；R 返回地图入口');}
function animate(now){
  if(!animate.last)animate.last=now;
  const delta=Math.min((now-animate.last)/1000,.08);animate.last=now;
  if(ready&&!document.hidden&&!wasBlurred){state.accumulator+=delta;while(state.accumulator>=1/120){tick(1/120);state.accumulator-=1/120;}}
  render();requestAnimationFrame(animate);
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>view(b.dataset.view)));
document.querySelector('#edges').addEventListener('click',e=>{ui.edges=!ui.edges;e.currentTarget.setAttribute('aria-pressed',String(ui.edges));render();});
document.querySelector('#drop').addEventListener('click',()=>say('在吊爪上或控制台旁按住 E 操作 15 秒；松开保留进度，操作时不能移动或跳跃'));
document.querySelector('#reset').addEventListener('click',reset);
document.querySelector('#ride').addEventListener('click',testRide);
document.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
  if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  keys.add(e.code);if(e.repeat)return;
  if(e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW')jumpQueued=true;
  if(e.code==='KeyR')reset();
  if(e.code==='KeyE'&&!canOperate())say('请站在吊爪上或靠近地面控制台，按住 E 累积放箱进度');
});
document.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyE'){state.operating=false;state.operationBlocked=false;}});
window.addEventListener('blur',()=>{keys.clear();jumpQueued=false;state.operating=false;wasBlurred=true;});window.addEventListener('focus',()=>{wasBlurred=false;});
canvas.addEventListener('pointerdown',e=>{canvas.focus({preventScroll:true});if(ui.mode==='play')return;ui.drag={x:e.clientX,y:e.clientY,cx:ui.x,cy:ui.y};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!ui.drag)return;ui.mode='detail';ui.x=ui.drag.cx-(e.clientX-ui.drag.x)/ui.scale;ui.y=ui.drag.cy-(e.clientY-ui.drag.y)/ui.scale;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='detail')));});
canvas.addEventListener('pointerup',()=>ui.drag=null);canvas.addEventListener('pointercancel',()=>ui.drag=null);
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect(),px=e.clientX-r.left-ui.width/2,py=e.clientY-r.top-ui.height/2,wx=ui.x+px/ui.scale,wy=ui.y+py/ui.scale;ui.scale=Math.max(.2,Math.min(1.5,ui.scale*Math.exp(-e.deltaY*.001)));ui.mode='detail';ui.x=wx-px/ui.scale;ui.y=wy-py/ui.scale;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='detail')));},{passive:false});
new ResizeObserver(resize).observe(canvas);

function frameBounds(im,size){
  const c=document.createElement('canvas');c.width=im.width;c.height=size;const g=c.getContext('2d');g.drawImage(im,0,0);
  const pixels=g.getImageData(0,0,c.width,size).data,out=[];
  for(let f=0;f<im.width/size;f++){let x0=size,y0=size,x1=0,y1=0;for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*c.width+f*size+x)*4+3]>0){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}out.push({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1});}return out;
}
async function init(){
  const names=['crane-trolley','night'];
  await Promise.all([...names.map(n=>image(n,root+n+'.png')),image('structure',root+'structure-atlas-v2.png'),image('claw',root+'crane-claw-v5.png'),image('idle','../../assets/images/player/player_idle.png'),image('run','../../assets/images/player/player_run.png'),image('jump','../../assets/images/player/player_jump.png'),image('boss','../../assets/images/boss/blue_idle.png'),image('console','../../assets/tiles/p6-input/cover_147.png')]);
  for(const n of names.filter(n=>n.startsWith('cargo')||n.startsWith('crane')))images[n]=tinted(images[n]);
  // Cache at the original atlas resolution, keeping alpha and fine surface detail.
  images.cargoMaterial=tinted(images.structure,.86,.72);
  images.loadMaterial=tinted(images.structure,.9,.82);
  for(const n of ['idle','run','jump','boss'])frames[n]=frameBounds(images[n],frameSize(n));
  buildLayout();ready=true;resize();say('真实素材样板 · 可切换近景、试走，或查看可站立边缘');
  // Readable review hooks also let the small regression check exercise real keyboard input.
  window.cargoSample={ready:true,player,state,ui,decks,containers,beam,collisionRects,grabRect,suspended,reset,drop,view,tick,render,movement,world:{width:W,height:H,floor:FLOOR}};
}
init().catch(error=>{document.querySelector('#error').style.display='block';document.querySelector('#error').textContent=error.message;console.error(error);say('载入失败，请刷新页面重试');});
requestAnimationFrame(animate);
