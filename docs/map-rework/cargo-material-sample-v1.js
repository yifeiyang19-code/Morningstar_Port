import movement from '../../src/PlayerAbilities/PlayerAbilityConfig.js';

// This is an isolated material/traversal study. It does not replace a game map.
const W=3840,H=2304,FLOOR=2176,BOX_H=192;
const canvas=document.querySelector('#cargo'),ctx=canvas.getContext('2d');
const root='../../assets/images/rework/cargo-sample/';
const images={},frames={},keys=new Set();
const frameSize=key=>key==='boss'?96:128;
const ui={mode:'overview',edges:false,scale:1,x:0,y:0,width:0,height:0,drag:null};
const state={time:0,accumulator:0,drop:'suspended',dropY:1056,dropVy:0,dropAt:0,impactAt:-10,bossHit:false,hitAt:-10};
const player={x:136,y:FLOOR,w:24,h:60,vx:0,vy:0,jumps:0,grounded:true,facing:1,surface:'ground',checkpoint:false};
const deck=(id,x,y,w)=>({id,x,y,w,h:48,type:'platform'});
const decks=[deck('ground',0,FLOOR,W),deck('deck-low',96,1664,1952),deck('deck-mid',416,1152,1376),deck('deck-high',96,640,1440),deck('east-low',2976,1664,800),deck('east-mid',3168,1152,608),deck('east-high',3264,640,512)];
const containers=[];
function box(id,x,bottom,sprite,{stack=1,front=true}={}){
  const w=images[`cargo-${String(sprite).padStart(2,'0')}`].width*4;
  for(let n=0;n<stack;n++)containers.push({id:`${id}-${n}`,x,y:bottom-BOX_H*(n+1),w,h:BOX_H,sprite,type:'cargo',front});
}
const crane={x:1792,y:384,w:1904,right:3576,loadX:2512,loadW:352};
const beam={id:'gantry',x:1792,y:384,w:1904,h:96,type:'platform'};
const suspended=()=>({id:'load',x:crane.loadX,y:state.dropY,w:crane.loadW,h:BOX_H,type:'cargo'});
const status=document.querySelector('#status');
let jumpQueued=false,wasBlurred=false,ready=false;

function say(text){status.textContent=text;}
function image(name,path){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images[name]=im;resolve();};im.onerror=()=>reject(new Error(`素材未载入：${path}`));im.src=path;});}
function tinted(im,saturation=.54,brightness=.78){const out=document.createElement('canvas');out.width=im.width;out.height=im.height;const c=out.getContext('2d');c.imageSmoothingEnabled=false;c.filter=`saturate(${saturation}) brightness(${brightness})`;c.drawImage(im,0,0);return out;}
function sprite(im,x,y,w=im.width,h=im.height){ctx.drawImage(im,Math.round(x),Math.round(y),w,h);}
function tile(col,row,x,y,w=64,h=64,dark=false){ctx.drawImage(dark?images.bridgeDark:images.bridge,col*32,row*32,32,32,Math.round(x),Math.round(y),w,h);}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function label(text,x,y,size=16,color='#99aebb'){ctx.font=`${size}px monospace`;ctx.fillStyle=color;ctx.fillText(text,x,y);}

function buildLayout(){
  box('entry',256,FLOOR,14);box('lower-blue',656,FLOOR,16,{stack:2});box('lower-rust',1100,FLOOR,11);box('lower-mid',1584,FLOOR,14);
  box('turn-up',2048,FLOOR,16,{stack:2});box('east-base',2992,FLOOR,16);box('east-stack',3424,FLOOR,14,{stack:2});
  box('low-left',128,1664,16,{stack:2});box('low-open',576,1664,15);box('low-red',1072,1664,8,{stack:2});box('low-end',1616,1664,16,{stack:2});
  box('mid-left',432,1152,16,{stack:2});box('mid-short',872,1152,14);box('mid-end',1272,1152,15,{stack:2});
  box('high-left',128,640,16);box('high-mid',576,640,16);box('high-crown',640,448,13);box('high-end',1056,640,14);
  box('east-low',3008,1664,14);box('east-upper',3424,1664,14,{stack:2});box('east-mid',3200,1152,14);box('east-crown',3584,1152,13,{stack:2});
  box('east-high',3296,640,14);
}

function collisionRects(){return [...decks,beam,...containers,...(['suspended','warning','landed'].includes(state.drop)?[suspended()]:[])];}
function overlaps(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function body(){return{x:player.x-player.w/2,y:player.y-player.h,w:player.w,h:player.h};}
function reset(){Object.assign(player,{x:136,y:FLOOR,vx:0,vy:0,jumps:0,grounded:true,surface:'ground',facing:1,checkpoint:false});Object.assign(state,{drop:'suspended',dropY:1056,dropVy:0,impactAt:-10,bossHit:false,hitAt:-10});keys.clear();jumpQueued=false;say('入口已复位 · 箱顶与平台顶面均可站立');}
function drop(){if(state.drop!=='suspended'){say('吊箱已释放 · 按“复位”恢复装卸场');return;}state.drop='warning';state.dropAt=state.time;say('吊箱即将释放 · 注意下方装卸井');}
function tick(dt){
  state.time+=dt;
  if(state.drop==='warning'&&state.time-state.dropAt>1){state.drop='falling';state.dropVy=0;say('吊箱下落');}
  if(state.drop==='falling'){
    const oldBottom=state.dropY+BOX_H;state.dropVy+=900*dt;let nextY=state.dropY+state.dropVy*dt;
    const surfaces=[...decks,beam,...containers].filter(r=>crane.loadX<r.x+r.w&&crane.loadX+crane.loadW>r.x&&oldBottom<=r.y+.1&&nextY+BOX_H>=r.y).sort((a,b)=>a.y-b.y);
    const endY=surfaces.length?surfaces[0].y-BOX_H:nextY;
    const sweep={x:crane.loadX,y:state.dropY,w:crane.loadW,h:Math.max(BOX_H,endY+BOX_H-state.dropY)};
    if(overlaps(body(),sweep)){state.hitAt=state.time;Object.assign(player,{x:136,y:FLOOR,vx:0,vy:0,jumps:0,grounded:true,surface:'ground'});say('被落箱命中 · 已返回入口');}
    if(overlaps({x:2660,y:FLOOR-148,w:96,h:148},sweep))state.bossHit=true;
    state.dropY=endY;
    if(surfaces.length){state.drop='landed';state.dropVy=0;state.impactAt=state.time;say('吊箱已落地 · 新箱顶可以站立；右侧仍有通路');}
  }
  const dir=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
  player.vx=dir*movement.runSpeed;if(dir)player.facing=dir;
  if(jumpQueued&&player.jumps<movement.maxJumps){player.vy=player.jumps===0?movement.jumpPower:movement.doubleJumpPower;player.jumps++;player.grounded=false;}
  jumpQueued=false;
  const solids=collisionRects(),oldX=player.x;
  player.x=Math.max(player.w/2,Math.min(W-player.w/2,player.x+player.vx*dt));
  for(const r of solids)if(overlaps(body(),r)){
    if(player.vx>0&&oldX+player.w/2<=r.x+.1)player.x=r.x-player.w/2;
    if(player.vx<0&&oldX-player.w/2>=r.x+r.w-.1)player.x=r.x+r.w+player.w/2;
  }
  const oldY=player.y;player.vy=Math.min(movement.maxFallSpeed,player.vy+900*dt);player.y+=player.vy*dt;player.grounded=false;player.surface=null;
  const landing=solids.filter(r=>player.x+player.w/2>r.x&&player.x-player.w/2<r.x+r.w&&oldY<=r.y+.1&&player.y>=r.y).sort((a,b)=>a.y-b.y)[0];
  if(player.vy>=0&&landing){player.y=landing.y;player.vy=0;player.jumps=0;player.grounded=true;player.surface=landing.id;}
  if(player.vy<0){const ceilings=solids.filter(r=>player.x+player.w/2>r.x&&player.x-player.w/2<r.x+r.w&&oldY-player.h>=r.y+r.h-.1&&player.y-player.h<=r.y+r.h).sort((a,b)=>(b.y+b.h)-(a.y+a.h));if(ceilings[0]){player.y=ceilings[0].y+ceilings[0].h+player.h;player.vy=0;}}
  if(player.y>H+200)reset();
  if(player.surface==='gantry'&&!player.checkpoint){player.checkpoint=true;say('已到达吊机主梁 · 可以沿梁顶继续移动');}
}

function drawBackdrop(){
  rect(-W,-H,W*3,H*3,'#09141e');
  ctx.globalAlpha=.24;sprite(images.night,0,0,W,H);ctx.globalAlpha=1;
  // Each service recess belongs to a structural bay, with no loose foreground clutter.
  for(const [x,y,w,h] of [[112,1720,1880,456],[432,1200,1328,464],[112,688,1408,464],[3000,1720,720,456]]){
    rect(x,y,w,h,'#0a1720');rect(x,y,8,h,'#122331');
    for(let px=x+160;px<x+w-80;px+=352){rect(px,y+50,3,h-50,'#172c37');rect(px+5,y+50,2,h-50,'#0a1118');}
  }
}
function post(x,top,bottom){for(let y=top;y<bottom;y+=64)tile(13,7,x,y,48,Math.min(64,bottom-y),true);}
function brace(x,y,flip=false){ctx.save();ctx.translate(x,y);if(flip){ctx.translate(128,0);ctx.scale(-1,1);}tile(1,8,0,0,64,64,true);tile(2,8,64,0,64,64,true);tile(1,9,0,64,64,64,true);tile(2,9,64,64,64,64,true);ctx.restore();}
function drawSupports(){
  for(const [x,t,b] of [[128,1712,FLOOR],[1936,1712,FLOOR],[448,1200,1664],[1696,1200,1664],[448,688,1152],[1456,688,1152],[3008,1712,FLOOR],[3712,688,FLOOR],[3200,1200,1664]])post(x,t,b);
  for(const [x,y,f] of [[144,1728,false],[1832,1728,true],[464,1216,false],[1592,1216,true],[464,704,false],[1352,704,true],[3040,1728,false]])brace(x,y,f);
}
function cranePart(n,x,y,w=96,h=96){sprite(images[`crane-${n}`],x,y,w,h);}
function drawCrane(){
  for(const x of [crane.x,crane.right]){
    for(let y=480;y<FLOOR-128;y+=96)cranePart(2,x,y,96,Math.min(96,FLOOR-128-y));
    cranePart(1,x,960);cranePart(1,x,1632);
    ctx.drawImage(images['crane-base'],0,0,96,64,x-48,FLOOR-128,192,128);
    // Diagonal corner braces sit behind the beam and platforms.
    ctx.save();ctx.translate(x+(x===crane.x?48:-144),480);brace(0,0,x!==crane.x);ctx.restore();
  }
  const top=crane.y;
  cranePart(3,crane.x,top,288,96);
  for(let x=crane.x+288;x<crane.x+crane.w;x+=96){const width=Math.min(96,crane.x+crane.w-x);const n=x>crane.x+crane.w-180?9:4;ctx.drawImage(images[`crane-${n}`],0,0,32,32,x,top,width,96);}
  cranePart(5,3312,top);cranePart(8,3480,top);
  const cx=crane.loadX+crane.loadW/2;
  const f=Math.floor(state.time*6)%4;
  ctx.drawImage(images['crane-trolley'],f*96,0,96,64,cx-144,top-128,288,192);
  const gy=state.drop==='landed'||state.drop==='falling'?960:state.dropY-156;
  for(const dx of [-56,56]){rect(cx+dx-4,top+48,8,gy-top-30,'#050d17');rect(cx+dx,top+48,2,gy-top-30,'#697e83');}
  const gf=state.drop==='suspended'?2:0;
  ctx.drawImage(images['crane-grab'],gf*96,0,96,64,cx-192,gy,384,256);
  if(state.drop==='suspended'||state.drop==='warning'){
    ctx.strokeStyle='#667c83';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(cx-100,gy+112);ctx.lineTo(crane.loadX+28,state.dropY);ctx.moveTo(cx+100,gy+112);ctx.lineTo(crane.loadX+crane.loadW-28,state.dropY);ctx.stroke();
  }
}
function drawContainers(){
  for(const b of containers){const im=images[`cargo-${String(b.sprite).padStart(2,'0')}`];sprite(im,b.x,b.y,b.w,b.h);}
  const b=suspended();sprite(images['cargo-10'],b.x,b.y,b.w,b.h);
  if(state.drop==='warning'){
    ctx.save();ctx.strokeStyle=Math.floor(state.time*6)%2?'#c79a59':'#7e6543';ctx.setLineDash([12,14]);ctx.lineWidth=3;ctx.strokeRect(b.x,b.y+b.h,b.w,FLOOR-b.y-b.h);ctx.restore();
  }
}
function drawDeck(p){
  // The top cap and solid front fascia render after both cargo and support columns.
  // All collision surfaces share this exact top coordinate.
  for(let x=p.x;x<p.x+p.w;x+=128){const width=Math.min(128,p.x+p.w-x);ctx.drawImage(images.bridge,9*32,4*32,32*width/128,32,x,p.y,width,p.h);}
  tile(8,4,p.x,p.y,64,p.h);tile(14,4,p.x+p.w-64,p.y,64,p.h);
  rect(p.x,p.y,p.w,3,'#c2cbd0');rect(p.x+4,p.y+4,p.w-8,2,'#6f8c98');rect(p.x,p.y+p.h-5,p.w,5,'#050e18');
  if(p.id!=='ground'){
    rect(p.x+14,p.y+17,84,18,'#152c3b');label(p.id.includes('east')?'E / 07':'CY / 07',p.x+20,p.y+31,12,'#a0b1b8');
    for(let i=0;i<3;i++)rect(p.x+p.w-48+i*12,p.y+9,6,12,'#b89961');
  }else{
    rect(0,p.y+p.h,W,H-p.y-p.h,'#172b39');
    for(let x=0;x<W;x+=128){tile(15,0,x,p.y+p.h,128,80,true);rect(x,p.y+p.h,4,80,'#12222e');}
  }
}
function drawDetails(){
  for(const [x,y] of [[952,1450],[1480,958],[544,488],[2920,1990]]){
    rect(x,y,4,56,'#20303a');rect(x-26,y+52,56,9,'#0a1118');rect(x-20,y+59,44,3,'#c1b38b');
    const g=ctx.createRadialGradient(x+2,y+62,4,x+2,y+120,140);g.addColorStop(0,'#dfc88e14');g.addColorStop(1,'#dfc88e00');ctx.fillStyle=g;ctx.fillRect(x-140,y+62,280,160);
  }
  // One control box and two marked landing stops, both confined to the loading bay.
  sprite(images.console,2400,FLOOR-96,60,96);
  for(const x of [2472,2880]){rect(x,FLOOR-30,12,30,'#172b36');rect(x,FLOOR-29,12,6,state.drop==='warning'?'#e0b065':'#8a7d5e');}
  label('07',2380,1850,56,'#29414e');label('LOAD TRANSFER',2390,1880,16,'#4a606a');
}
function drawActor(key,x,feet,scale,frame,flip=false){
  const im=images[key],size=frameSize(key),n=Math.floor(im.width/size),idx=frame%n,b=frames[key][idx];
  ctx.save();ctx.translate(Math.round(x),Math.round(feet));if(flip)ctx.scale(-1,1);
  ctx.drawImage(im,idx*size,0,size,size,-(b.x+b.w/2)*scale,-(b.y+b.h)*scale,size*scale,size*scale);ctx.restore();
}
function drawActors(){
  if(!state.bossHit)drawActor('boss',2708,FLOOR,2.25,Math.floor(state.time*5));
  else if(state.time-state.impactAt<.18){ctx.globalAlpha=.35;drawActor('boss',2708,FLOOR,2.25,0);ctx.globalAlpha=1;}
  const name=!player.grounded?'jump':Math.abs(player.vx)>1?'run':'idle';
  drawActor(name,player.x,player.y,1,Math.floor(state.time*(name==='run'?11:6)),player.facing<0);
  if(state.time-state.hitAt<.22){ctx.strokeStyle='#d3a475';ctx.lineWidth=2;ctx.strokeRect(player.x-20,player.y-70,40,70);}
  if(state.time-state.impactAt<.6){const age=state.time-state.impactAt;ctx.globalAlpha=(.6-age)/.6;for(let i=0;i<18;i++){const dx=(i%2?-1:1)*(i*13+20)*age;rect(crane.loadX+crane.loadW/2+dx,FLOOR-8-Math.sin(age*5)*(i%4+1)*12,8,5,'#8b8880');}ctx.globalAlpha=1;}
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
  camera();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;rect(0,0,ui.width,ui.height,'#09141e');
  ctx.save();ctx.translate(ui.width/2,ui.height/2);ctx.scale(ui.scale,ui.scale);ctx.translate(-ui.x,-ui.y);
  drawBackdrop();drawSupports();drawCrane();drawContainers();drawDetails();decks.forEach(drawDeck);drawActors();if(ui.edges)drawEdges();ctx.restore();
}
function resize(){ui.width=Math.floor(canvas.clientWidth);ui.height=Math.floor(canvas.clientHeight);canvas.width=ui.width;canvas.height=ui.height;render();}
function view(mode){ui.mode=mode;if(mode==='detail'){ui.scale=.75;ui.x=1100;ui.y=1400;}document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));if(mode==='play'){say('A / D 移动，空格二段跳 · 玩家始终居中');canvas.focus({preventScroll:true});}render();}
function animate(now){
  if(!animate.last)animate.last=now;
  const delta=Math.min((now-animate.last)/1000,.08);animate.last=now;
  if(ready&&!document.hidden&&!wasBlurred){state.accumulator+=delta;while(state.accumulator>=1/120){tick(1/120);state.accumulator-=1/120;}}
  render();requestAnimationFrame(animate);
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>view(b.dataset.view)));
document.querySelector('#edges').addEventListener('click',e=>{ui.edges=!ui.edges;e.currentTarget.setAttribute('aria-pressed',String(ui.edges));render();});
document.querySelector('#drop').addEventListener('click',drop);
document.querySelector('#reset').addEventListener('click',reset);
document.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
  if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
  keys.add(e.code);if(e.repeat)return;
  if(e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW')jumpQueued=true;
  if(e.code==='KeyR')reset();
  if(e.code==='KeyE'&&Math.hypot(player.x-2430,player.y-FLOOR)<180)drop();
});
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();jumpQueued=false;wasBlurred=true;});window.addEventListener('focus',()=>{wasBlurred=false;});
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
  const names=[...Array.from({length:30},(_,i)=>`cargo-${String(i+1).padStart(2,'0')}`),...Array.from({length:9},(_,i)=>`crane-${i+1}`),'crane-base','crane-trolley','crane-grab','crane-rope','night','bridge'];
  await Promise.all([...names.map(n=>image(n,root+n+'.png')),image('idle','../../assets/images/player/player_idle.png'),image('run','../../assets/images/player/player_run.png'),image('jump','../../assets/images/player/player_jump.png'),image('boss','../../assets/images/boss/blue_idle.png'),image('console','../../assets/tiles/p6-input/cover_147.png')]);
  for(const n of names.filter(n=>n.startsWith('cargo')||n.startsWith('crane')))images[n]=tinted(images[n]);
  images.bridgeDark=tinted(images.bridge,.5,.4);
  images.bridge=tinted(images.bridge,.5,.7);
  for(const n of ['idle','run','jump','boss'])frames[n]=frameBounds(images[n],frameSize(n));
  buildLayout();ready=true;resize();say('真实素材样板 · 可切换近景、试走，或查看可站立边缘');
  // Readable review hooks also let the small regression check exercise real keyboard input.
  window.cargoSample={ready:true,player,state,ui,decks,containers,beam,collisionRects,reset,drop,view,tick,render,movement,world:{width:W,height:H,floor:FLOOR}};
}
init().catch(error=>{document.querySelector('#error').style.display='block';document.querySelector('#error').textContent=error.message;console.error(error);say('载入失败，请刷新页面重试');});
requestAnimationFrame(animate);
