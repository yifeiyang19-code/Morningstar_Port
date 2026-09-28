import movement from '../PlayerAbilities/PlayerAbilityConfig.js';
import {COMBAT_ZOOM,centeredCombatView,bossInsideCombatView} from './CombatView.js';
import {GAME_WIDTH,GAME_HEIGHT} from './ScreenLayout.js';

export const FLOORS = { T:128, '5F':2560, '4F':3328, '3F':4096, '2F':4864, '1F':5568, G:6272, B1:7040, B2:7808 };
export const WORLD = { width:8704, height:8128, towerLeft:160, towerRight:3232 };
export const BOX_SECONDS = 16;
export const QTE_ROUNDS = 6;
export const TURRET_SECONDS = 14;
export const overlap = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
export const body = p => ({x:p.x-p.w/2,y:p.y-p.h,w:p.w,h:p.h});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const approach=(n,t,d)=>n<t?Math.min(t,n+d):Math.max(t,n-d);
const rect=(id,x,y,w,h,extra={})=>({id,x,y,w,h,...extra});

// G/B1 opens after the first B calibration. Cargo access is reversible after E0.
export function buildWestLayout(){
  const decks=[],walls=[],ramps=[],cargo=[];
  const deck=(id,x,y,w,h=48)=>decks.push(rect(id,x,y,w,h,{oneWay:true}));
  const stair=(id,x1,y1,x2,y2)=>ramps.push({id,x1,y1,x2,y2});
  deck('B2-main',160,FLOORS.B2,8384,80);
  deck('B1-main',960,FLOORS.B1,5680);
  deck('U3-mezzanine',2520,7552,610);
  stair('U3-short-stair',2320,7808,2520,7552);
  stair('B2-B1',2320,7808,1040,7040);
  const levels=['G','1F','2F','3F','4F','5F'];
  for(const f of levels) if(f!=='G')deck('floor-'+f,880,FLOORS[f],2352,64);
  deck('floor-G',880,FLOORS.G,880,64);deck('floor-G-east',2210,FLOORS.G,1022,64);
  for(let i=0;i<levels.length-1;i++){
    const low=FLOORS[levels[i]],high=FLOORS[levels[i+1]],mid=(low+high)/2;
    stair(levels[i]+'-turn',1100,low,1820,mid);
    deck('landing-'+i,1780,mid,200,30);
    stair(levels[i]+'-'+levels[i+1],1900,mid,1180,high);
  }
  // A solid service ceiling, including the B1 east end, prevents a shortcut from G.
  walls.push(rect('sealed-G-B1-west',900,FLOORS.G,860,104));
  walls.push(rect('sealed-G-B1-east',2210,FLOORS.G,4430,104));
  stair('B1-G-lower',1880,FLOORS.B1,2600,6656);
  stair('B1-G-upper',2600,6656,1880,FLOORS.G);
  for(const r of ramps.filter(r=>r.id.startsWith('B1-G')))r.requiresB=true;
  deck('B1-G-landing',2550,6656,150,30);decks.at(-1).requiresB=true;
  walls.push(rect('B1-east-bulkhead',6640,FLOORS.G,80,FLOORS.B1-FLOORS.G+48));
  walls.push(rect('west-boundary',100,0,60,8088));
  deck('cargo-ground',3232,FLOORS.G,3488,72);
  deck('shaft-east-lip',7040,FLOORS.G,1504,72);
  deck('shaft-climb-landing',6904,FLOORS.G,136,24);decks.at(-1).requiresG=true;
  // Cargo maintenance ladder: G/B2 in both directions, no B1 shortcut.
  walls.push(rect('shaft-west-wall',6680,FLOORS.G,40,1316));
  walls.push(rect('shaft-east-wall',7040,FLOORS.G,40,1536));
  deck('bridge-T',160,FLOORS.T,4360,96);
  deck('cargo-station',4460,FLOORS['2F'],640,64);
  for(const [i,x,y,w] of [[0,3600,5920,850],[1,4380,5568,740],[2,3820,5216,650],[3,4670,4864,550]])deck('cargo-step-'+i,x,y,w);
  for(const [x,bottom,h,color] of [[3510,6272,256,'blue'],[4100,5920,224,'red'],[4690,5568,256,'blue'],[3850,5216,240,'red'],[5180,6272,256,'blue'],[5700,6272,256,'red'],[6220,6272,256,'blue']]){
    const w=h*(color==='red'?438/233:450/234);cargo.push(rect('cargo-'+cargo.length,x,bottom-h,w,h,{color}));
  }
  for(const [x,bottom,h,color] of [[4700,6272,240,'red'],[5180,6016,256,'red'],[5180,5760,256,'blue'],[5700,6016,256,'blue'],[6220,6016,256,'red'],[6220,5760,224,'blue']]){
    cargo.push(rect('cargo-'+cargo.length,x,bottom-h,h*(color==='red'?438/233:450/234),h,{color}));
  }
  // Low machine housings make two crate passages meaningful obstructions.
  walls.push(rect('low-duct',4070,FLOORS.B1-250,690,158));
  return {decks,walls,ramps,cargo,connections:[['G','1F'],['1F','2F'],['2F','3F'],['3F','4F'],['4F','5F'],['B2','B1'],['G','B2','E0-ladder'],['B1','G','first-B-calibration']]};
}

export class WestTowerWorld {
  constructor({random=Math.random}={}){this.random=random;this.layout=buildWestLayout();this.combatViewport={width:GAME_WIDTH,height:GAME_HEIGHT,zoom:COMBAT_ZOOM};this.reset();}
  setCombatViewport(width,height,zoom=COMBAT_ZOOM){this.combatViewport={width,height,zoom};}
  canBossAttack(){
    const p=this.player,b=this.boss,v=this.combatViewport;
    return bossInsideCombatView({x:b.x-b.w/2,y:b.y-b.h,width:b.w,height:b.h},centeredCombatView(p.x,p.y-p.h/2,v.width,v.height,v.zoom));
  }
  reset(){
    this.time=0;this.events=[];this.effects=[];this.shots=[];this.message='G 层只保留 E0：修复后打开 Cargo 检修通道与天台电梯；普通电梯随时可用';this.messageUntil=8;
    this.player={x:2050,y:FLOORS.G,w:24,h:60,vx:0,vy:0,grounded:true,surface:'floor-G',jumps:0,facing:1,hp:5,invulnerable:0,dashReady:0,dashUntil:0,dashDir:1,parryUntil:0,parryReady:0,descendHeld:false,dropThrough:null};
    this.boxes=[{id:'E0',floor:'G',x:2280,y:FLOORS.G-96,w:64,h:96,progress:0,done:false}];
    this.energy={A:{id:'A',x:1950,y:7808-152,w:112,h:152,round:0,on:false},B:{id:'B',x:6380,y:7040-152,w:112,h:152,round:0,on:false}};
    this.lightsB1=false;this.b1StairOpen=false;this.turretOperating=null;
    this.turrets=[7300,7800,8300].map((x,i)=>({id:i+1,x,y:FLOORS.G-128,w:100,h:128,powered:false,remaining:0,charge:0,angle:Math.PI}));
    this.operation=null;this.qte=null;this.gameOver=false;this.completed=false;
    this.freight={id:'freight',x:400,w:480,y:FLOORS['5F'],h:32,stops:['G','1F','2F','3F','4F','5F'],floor:'5F',target:null,state:'parked',timer:0,rider:false,exitRequired:false,speed:420};
    this.crown={id:'crown',x:2770,w:300,y:FLOORS['5F'],h:30,stops:['5F','T'],floor:'5F',target:null,state:'parked',timer:0,rider:false,speed:540};
    this.shuttle={id:'shuttle',x:3260,y:FLOORS['2F'],w:270,h:32,active:false,dir:1,wait:0,hp:2};
    this.crates=[
      rect('crate-stack-low',2980,7808-144,144,144,{hp:2}),rect('crate-stack-top',2980,7808-288,144,144,{hp:2}),
      rect('fuel-B2',3430,7808-112,112,112,{hp:2,explosive:true}),rect('crate-B2-east',4530,7808-144,144,144,{hp:2}),
      rect('crate-B1-approach',2830,7040-144,144,144,{hp:2}),rect('fuel-B1',3350,7040-112,112,112,{hp:2,explosive:true}),
      rect('duct-blocker',4150,7040-88,88,88,{hp:2}),rect('crate-B1-east',5300,7040-144,144,144,{hp:2}),
      rect('fuel-B1-end',5620,7040-112,112,112,{hp:2,explosive:true})
      ,...this.layout.cargo.map(c=>({...c,cargo:true,hp:4}))
    ].map(c=>({...c,vy:0,destroyed:false,fallHits:new Set()}));
    this.boss={x:3800,y:FLOORS.B2,w:84,h:144,vx:0,vy:0,grounded:true,surface:'B2-main',hp:420,stunUntil:0,mode:'idle',phaseAt:0,nextAttack:3,dir:-1,active:true,attackCount:0,hitIds:new Set(),route:[]};
    this.log('reset');
  }
  log(type,data={}){this.events.push({time:+this.time.toFixed(3),type,...data});if(this.events.length>300)this.events.shift();}
  say(message,seconds=4){this.message=message;this.messageUntil=this.time+seconds;}
  get crownPowered(){return this.stationPowered('G');}
  stationPowered(floor){return floor==='G'&&this.boxes[0].done;}
  liftPowered(lift,floor){return lift.stops.includes(floor)&&(lift===this.crown?this.crownPowered:true);}
  liftDestination(lift){return lift===this.crown?(lift.floor==='T'?'5F':'T'):(lift.floor==='1F'?'5F':'1F');}
  floorAt(y){return Object.entries(FLOORS).sort((a,b)=>Math.abs(y-a[1])-Math.abs(y-b[1]))[0][0];}
  near(n,r=105){return Math.abs(this.player.x-(n.x+n.w/2))<r && Math.abs(this.player.y-(n.y+n.h))<38 && this.player.grounded;}
  interaction(){
    const p=this.player;
    for(const l of [this.freight,this.crown]){
      if(l.exitRequired&&Math.abs(p.y-l.y)<10&&p.x<l.x+l.w&&p.x>l.x)return {kind:'lift-exit',label:`${l.floor} · 向右出舱，再进舱前往 ${this.liftDestination(l)}`};
      for(const floor of l.stops){
        const x=l.x+l.w+58;
        if(Math.abs(p.x-x)<95&&Math.abs(p.y-FLOORS[floor])<35&&p.grounded)return {kind:'lift-call',lift:l,floor,label:`${l===this.freight?'电梯':'天台电梯'} ${floor} · ${this.liftPowered(l,floor)?l.state==='open'&&l.floor===floor?'向左进舱 · 自动传送':l.state==='moving'?'轿厢正在前来':'E 呼叫':'需修复 G 层 E0'}`};
      }
    }
    for(const b of this.boxes)if(this.near(b))return {kind:'box',node:b,label:b.done?`${b.id} 已修复`:`${b.id} · 按住 E 修理 ${Math.round(b.progress/BOX_SECONDS*100)}%`};
    for(const n of Object.values(this.energy))if(this.near(n,130))return {kind:'energy',node:n,label:n.on&&n.id==='A'?'A · B1 照明已恢复':`能源 ${n.id} · E ${n.on?'重新校准炮塔供电':'启动仪表校准'} (${n.round}/${QTE_ROUNDS})`};
    for(const [id,x] of [['S-T',3160],['S-C',4610]])if(Math.abs(p.x-x)<110&&Math.abs(p.y-FLOORS['2F'])<35&&p.grounded)return {kind:'shuttle',label:this.shuttle.active?'移动平台运行中':`${id} · E ${this.shuttle.hp<=0?'重新部署':'激活'}移动平台`};
    for(const n of this.turrets)if(this.near(n,120))return {kind:'turret',node:n,label:n.powered?`肃清炮塔 ${n.id} · 按住 E 开火 · 可用 ${n.remaining.toFixed(1)} 秒`:`炮塔 ${n.id} 断电 · 在 B1 校准能源 B`};
    if(this.stationPowered('G')&&p.x>6736&&p.x<7030&&p.y>=FLOORS.G-20)return {kind:'ladder',label:'检修通道 · W / ↑ 向上，S / ↓ 向下；空格离梯'};
    const c=this.crates.find(c=>!c.destroyed&&p.grounded&&Math.abs(p.y-(c.y+c.h))<8&&Math.min(Math.abs(p.x-c.x),Math.abs(p.x-c.x-c.w))<48);
    if(c)return {kind:'crate',node:c,label:`${c.explosive?'易爆箱 · 爆炸也会伤到你':'货箱 · 坠落可砸伤双方'} · 贴住推动 / E + 方向拉动`};
    return null;
  }
  startQte(id){
    const n=this.energy[id];if(!n||(n.on&&id==='A')||!this.near(n,130)||this.gameOver)return false;
    if(n.round===QTE_ROUNDS)n.round=0;
    this.qte={id,start:this.time,feedback:'等待光标进入目标区',feedbackUntil:0};this.operation=null;this.player.vx=0;
    this.log('energy-start',{id});return true;
  }
  qteState(){
    if(!this.qte)return null;
    const n=this.energy[this.qte.id],phase=((this.time-this.qte.start)/1.8)%2;
    return {id:n.id,round:n.round,total:QTE_ROUNDS,direction:n.round%2===0?-1:1,cursor:phase<=1?phase:2-phase,target:n.round%2===0?.28:.72,width:.13};
  }
  judge(direction){
    const q=this.qteState();if(!q)return false;
    const n=this.energy[q.id],success=direction===q.direction&&Math.abs(q.cursor-q.target)<=q.width;
    this.qte.feedback=success?'判定成功':'判定失败 · 已完成轮次保留';this.qte.feedbackUntil=this.time+.7;
    if(success){n.round++;this.log('energy-round',{id:n.id,round:n.round});}
    else this.log('energy-miss',{id:n.id});
    // Each attempt requires a new timing cycle and a fresh key-down.
    this.qte.start=this.time;
    if(n.round===QTE_ROUNDS){
      n.on=true;if(n.id==='A')this.lightsB1=true;
      if(n.id==='B'){
        this.b1StairOpen=true;
        const chosen=this.turrets[Math.min(2,Math.floor(this.random()*3))];
        for(const t of this.turrets)Object.assign(t,{powered:t===chosen,remaining:t===chosen?TURRET_SECONDS:0,charge:0});
        this.log('turret-powered',{id:chosen.id,seconds:TURRET_SECONDS});this.log('B1-G-open');
      }
      this.qte=null;this.log('energy-on',{id:n.id});
      this.say(n.id==='A'?'总闸 A 已合上 · B1 照明恢复':`肃清炮塔 ${this.turrets.find(t=>t.powered).id} 已供电 · B1 ↔ G 应急楼梯开启`,7);
    }
    return success;
  }
  cancelOperation(){if(this.qte)this.log('energy-interrupted',{id:this.qte.id});this.qte=null;this.operation=null;}
  callLift(lift,floor){
    if(!lift.stops.includes(floor)||!this.liftPowered(lift,floor)){this.say('天台电梯需要 G 层 E0；普通电梯不通地下');return false;}
    if(!['parked','open'].includes(lift.state)||lift.rider){this.say('电梯正在执行请求，请等待');return false;}
    if(lift.floor===floor&&lift.state==='open')return true;
    lift.target=floor;lift.timer=.7;lift.state='closing';lift.exitRequired=false;
    this.log('lift-call',{lift:lift.id,floor});this.say('呼叫已受理 · 轿厢正在前来');return true;
  }
  selectFloor(){return false;} // Destinations are automatic; no underground stop exists.
  activateShuttle(){if(this.shuttle.active)return;Object.assign(this.shuttle,{active:true,hp:2,wait:.8,x:this.player.x>4000?4460:3260,dir:this.player.x>4000?-1:1});this.log('shuttle-activated');this.say('移动平台开始往返 · Boss 可以摧毁它');}
  damageShuttle(amount=2){if(!this.shuttle.active)return;this.shuttle.hp-=amount;if(this.shuttle.hp<=0){this.shuttle.active=false;this.effects.push({kind:'sparks',x:this.shuttle.x+135,y:this.shuttle.y,at:this.time});this.log('shuttle-destroyed');this.say('移动平台被毁 · 回任一终端重新激活');}}
  staticSolids(){return [...this.layout.walls,...(this.b1StairOpen?[]:[rect('B1-G-hatch',1760,FLOORS.G,450,104)]),...(this.stationPowered('G')?[]:[rect('shaft-safety-cover',6720,FLOORS.G,320,32)])];}
  activeDecks(){return this.layout.decks.filter(d=>(!d.requiresB||this.b1StairOpen)&&(!d.requiresG||this.stationPowered('G')));}
  activeRamps(){return this.layout.ramps.filter(r=>!r.requiresB||this.b1StairOpen);}
  dynamicSolids(){
    const out=[];
    for(const l of [this.freight,this.crown])for(const f of l.stops){
      if(l.floor!==f||l.state!=='open')out.push(rect(l.id+'-door-'+f,l.x+l.w-8,FLOORS[f]-220,16,220));
    }
    return out;
  }
  platforms(){return [...this.activeDecks(),...[this.freight,this.crown].map(l=>({...l,oneWay:true})),...(this.shuttle.active?[{...this.shuttle,oneWay:true}]:[])];}
  rampY(r,x){return r.y1+(r.y2-r.y1)*clamp((x-r.x1)/(r.x2-r.x1),0,1);}
  rampSupports(a,oldY){return this.activeRamps().filter(r=>!a.dropThrough?.ids.includes(r.id)&&a.x>=Math.min(r.x1,r.x2)-3&&a.x<=Math.max(r.x1,r.x2)+3).map(r=>({id:r.id,y:this.rampY(r,a.x)})).filter(r=>oldY<=r.y+20&&a.y>=r.y-12);}
  beginDropThrough(){
    const p=this.player;if(!p.grounded)return false;
    // Only release the surface currently carrying the player. Foundations,
    // sealed floors and vehicle decks are never made intangible by S.
    const protectedDecks=new Set(['floor-G','floor-G-east','cargo-ground','shaft-east-lip','shaft-climb-landing','B2-main','bridge-T']);
    const decks=this.activeDecks().filter(r=>!protectedDecks.has(r.id)&&p.x+p.w/2>r.x&&p.x-p.w/2<r.x+r.w&&Math.abs(p.y-r.y)<=20);
    // Include the adjoining flight inside the stair snap tolerance; otherwise
    // a turning landing releases but the nearby flight catches the same drop.
    const ramps=this.activeRamps().filter(r=>p.x>=Math.min(r.x1,r.x2)-3&&p.x<=Math.max(r.x1,r.x2)+3&&Math.abs(p.y-this.rampY(r,p.x))<=20);
    if(!decks.length&&!ramps.length)return false;
    p.dropThrough={ids:[...decks,...ramps].map(r=>r.id),startY:p.y};
    p.grounded=false;p.surface=null;p.vy=Math.max(120,p.vy);p.jumps=Math.max(1,p.jumps);
    this.log('player-drop-through',{surfaces:p.dropThrough.ids,x:p.x,y:p.y});
    this.say('向下穿过当前楼梯 / 平台 · 下方落脚面仍然有效',2);return true;
  }
  clearDropThrough(a){
    if(!a.dropThrough)return;
    if(a.grounded||a.y<a.dropThrough.startY-32){a.dropThrough=null;return;}
    a.dropThrough.ids=a.dropThrough.ids.filter(id=>{
      const ramp=this.layout.ramps.find(r=>r.id===id);
      if(ramp)return a.x>=Math.min(ramp.x1,ramp.x2)-a.w&&a.x<=Math.max(ramp.x1,ramp.x2)+a.w&&a.y-a.h<=this.rampY(ramp,a.x)+8;
      const deck=this.layout.decks.find(r=>r.id===id);
      return deck&&a.x+a.w/2>deck.x&&a.x-a.w/2<deck.x+deck.w&&a.y-a.h<=deck.y+deck.h+8;
    });
    if(!a.dropThrough.ids.length)a.dropThrough=null;
  }
  pushCrate(c,dx){
    if(c.destroyed)return false;
    // Collect the entire stack / contact chain, validate, then commit together.
    const moving=new Set([c]),pending=[c],alive=this.crates.filter(k=>!k.destroyed);
    while(pending.length){
      const item=pending.pop(),dest={...item,x:item.x+dx};
      if(dest.x<170||dest.x+dest.w>WORLD.width-160||this.staticSolids().some(r=>overlap(dest,r)))return false;
      for(const other of alive)if(!moving.has(other)&&(overlap(dest,other)||(Math.abs(other.y+other.h-item.y)<1&&other.x<item.x+item.w&&other.x+other.w>item.x))){moving.add(other);pending.push(other);}
    }
    for(const item of moving){item.x+=dx;if(this.player.surface===item.id)this.player.x+=dx;}
    return true;
  }
  moveActor(a,dt,{push=false,stepStairs=true}={}){
    const oldX=a.x,oldY=a.y,grounded=a.grounded;
    const solids=[...this.staticSolids(),...this.dynamicSolids(),...this.crates.filter(c=>!c.destroyed)];
    a.x=clamp(a.x+a.vx*dt,170+a.w/2,WORLD.width-170-a.w/2);
    for(const r of solids)if(overlap(body(a),r)){
      if(push&&this.crates.includes(r)&&grounded&&a.vx){const speed=r.cargo?26:44,amount=Math.sign(a.vx)*speed*dt;if(this.pushCrate(r,amount))a.vx=Math.sign(a.vx)*speed;}
      if(a.vx>0&&oldX+a.w/2<=r.x+Math.abs(a.vx*dt)+2)a.x=Math.min(a.x,r.x-a.w/2);
      if(a.vx<0&&oldX-a.w/2>=r.x+r.w-Math.abs(a.vx*dt)-2)a.x=Math.max(a.x,r.x+r.w+a.w/2);
    }
    a.vy=Math.min(movement.maxFallSpeed,a.vy+900*dt);a.y+=a.vy*dt;a.grounded=false;a.surface=null;
    const supports=[...this.platforms().filter(r=>!a.dropThrough?.ids.includes(r.id)&&(a.dropFloorY===undefined||Math.abs(r.y-a.dropFloorY)>5)),...solids].filter(r=>a.x+a.w/2>r.x&&a.x-a.w/2<r.x+r.w&&oldY<=r.y+.5&&a.y>=r.y).map(r=>({id:r.id,y:r.y}));
    if(stepStairs&&(a.vy>=0||grounded))supports.push(...this.rampSupports(a,oldY));
    const landing=supports.sort((a,b)=>a.y-b.y)[0];
    if(a.vy>=0&&landing){a.y=landing.y;a.vy=0;a.grounded=true;a.jumps=0;a.surface=landing.id;}
    if(a.dropFloorY!==undefined&&a.y>a.dropFloorY+130)delete a.dropFloorY;
    if(a.vy<0)for(const r of solids)if(a.x+a.w/2>r.x&&a.x-a.w/2<r.x+r.w&&oldY-a.h>=r.y+r.h-.1&&a.y-a.h<r.y+r.h){a.y=r.y+r.h+a.h;a.vy=0;}
    this.clearDropThrough(a);
    // Floors are real support planes; walking off a destroyed object starts falling.
    if(a.y>WORLD.height+200&&a===this.player)this.hurt(5,'坠落');
  }
  updateCrates(dt){
    for(const c of this.crates.filter(c=>!c.destroyed).sort((a,b)=>b.y-a.y)){
      const oldY=c.y,bottom=c.y+c.h;c.vy=Math.min(820,c.vy+900*dt);c.y+=c.vy*dt;
      const landing=[...this.activeDecks(),...this.staticSolids(),...this.crates.filter(k=>k!==c&&!k.destroyed)].filter(r=>c.x<r.x+r.w&&c.x+c.w>r.x&&bottom<=r.y+.1&&c.y+c.h>=r.y).sort((a,b)=>a.y-b.y)[0];
      if(landing)c.y=landing.y-c.h;
      if(c.vy>180){
        const sweep=rect('fall',c.x,oldY,c.w,c.y-oldY+c.h);
        for(const [id,a] of [['player',this.player],['boss',this.boss]]){
          if(a.surface===c.id||c.fallHits.has(id)||!overlap(sweep,body(a)))continue;
          c.fallHits.add(id);this.log('falling-crate-hit',{crate:c.id,target:id});
          if(id==='boss'){a.hp=Math.max(0,a.hp-(c.cargo?65:35));a.stunUntil=Math.max(a.stunUntil,this.time+1.5);a.mode='stunned';}
          else this.hurt(2,'坠落货箱');
          // The landed box remains solid. Push the victim into a clear side pocket.
          const candidates=[c.x-a.w/2-3,c.x+c.w+a.w/2+3].sort((x,y)=>Math.abs(x-a.x)-Math.abs(y-a.x));
          const safe=candidates.find(x=>x>170&&x<WORLD.width-170&&!([...this.staticSolids(),...this.crates.filter(k=>k!==c&&!k.destroyed)]).some(r=>overlap(body({...a,x}),r)));
          if(safe!==undefined)a.x=safe;else{a.y=c.y;a.vy=0;a.grounded=true;a.surface=c.id;}
        }
      }
      if(this.player.surface===c.id)this.player.y+=c.y-oldY;
      if(landing){if(c.vy>180)this.effects.push({kind:'impact',x:c.x+c.w/2,y:c.y+c.h,at:this.time});c.vy=0;c.fallHits.clear();}
    }
  }
  damageCrate(c,amount=2){
    if(c.destroyed)return;c.hp-=amount;if(c.hp>0)return;
    c.destroyed=true;this.log('crate-destroyed',{id:c.id,explosive:!!c.explosive});
    const x=c.x+c.w/2,y=c.y+c.h/2;this.effects.push({kind:c.explosive?'explosion':'debris',x,y,at:this.time});
    if(c.explosive){
      const radius=350,b=this.boss;
      if(b.hp>0&&Math.hypot(b.x-x,b.y-b.h/2-y)<radius){b.hp=Math.max(0,b.hp-70);b.stunUntil=this.time+3;b.mode='stunned';b.vx=0;b.route=[];this.log('boss-explosion-hit',{hp:b.hp,stun:3});this.say('爆炸命中 Boss · 击晕 3 秒');}
      if(Math.hypot(this.player.x-x,this.player.y-30-y)<radius)this.hurt(1,'易爆箱');
      for(const n of this.crates)if(!n.destroyed&&Math.hypot(n.x+n.w/2-x,n.y+n.h/2-y)<230)this.damageCrate(n,2);
    }
  }
  hurt(amount,source){
    const p=this.player;if(this.gameOver||this.time<p.invulnerable)return false;
    p.hp=Math.max(0,p.hp-amount);p.invulnerable=this.time+1;this.cancelOperation();this.log('player-hit',{source,hp:p.hp});
    this.say(`${source}命中 · 剩余生命 ${p.hp}`);if(!p.hp){this.gameOver=true;this.say('遭遇失败 · R 重新开始，或点击重试（保留供电进度）',999);}return true;
  }
  retry(){this.cancelOperation();Object.assign(this.player,{x:2050,y:FLOORS.G,vx:0,vy:0,hp:5,invulnerable:this.time+2,grounded:true,surface:'floor-G',jumps:0,descendHeld:false,dropThrough:null});for(const l of [this.freight,this.crown])l.rider=false;this.gameOver=false;this.say('已回到地面 · 电箱与能源进度保留');}
  strike(zone,source){
    for(const c of this.crates)if(!c.destroyed&&overlap(zone,c))this.damageCrate(c,2);
    if(this.shuttle.active&&overlap(zone,this.shuttle))this.damageShuttle();
    if(overlap(zone,body(this.player))){
      if(this.time<this.player.parryUntil){this.boss.stunUntil=Math.max(this.boss.stunUntil,this.time+1.5);this.boss.mode='stunned';this.effects.push({kind:'parry',x:this.player.x,y:this.player.y-40,at:this.time});this.log('parry');}
      else this.hurt(1,source);
    }
  }
  updateBoss(dt){
    const b=this.boss,p=this.player;if(!b.active||b.hp<=0){b.mode='dead';return;}
    if(this.time<b.stunUntil){b.mode='stunned';b.vx=0;this.moveActor(b,dt);return;}
    if(b.mode==='stunned'){b.mode='idle';b.nextAttack=this.time+1.2;}
    if(p.y>FLOORS.G+130&&Math.abs(p.x-b.x)<2500)b.engaged=true;
    // Keep the encounter connected when the player uses the new return routes.
    // This is traversal only: no attack can start during flight through structure.
    if(b.engaged&&(b.mode==='flight'||(b.mode==='idle'&&Math.abs(p.y-b.y)>210))){
      const tx=p.x+(b.x<p.x?-110:110),ty=p.y,dx=tx-b.x,dy=ty-b.y,d=Math.hypot(dx,dy),step=Math.min(d,520*dt);
      b.mode='flight';b.x+=d?dx/d*step:0;b.y+=d?dy/d*step:0;b.dir=Math.sign(dx)||b.dir;b.vx=d?dx/d*520:0;b.vy=0;b.grounded=false;
      b.quantum=[...this.staticSolids(),...this.activeDecks(),...this.crates.filter(c=>!c.destroyed)].some(r=>overlap(body(b),r));
      if(b.quantum)b.phaseUntil=this.time+.4;
      if(d<12&&!b.quantum){b.mode='idle';b.vx=0;b.nextAttack=this.time+1;b.grounded=true;}
      return;
    }
    b.quantum=false;
    const inView=this.canBossAttack();
    if(!inView&&['warning','charge','slam'].includes(b.mode)){
      this.log('boss-view-cancelled',{skill:b.mode});b.mode='idle';b.vx=0;b.nextAttack=this.time+1;
    }
    const age=this.time-b.phaseAt;
    if(b.mode==='warning'){
      b.vx=0;
      if(age>=1){b.mode=b.attackCount%2?'charge':'slam';b.phaseAt=this.time;b.hitIds.clear();this.log('boss-attack',{skill:b.mode});}
    }else if(b.mode==='charge'){
      b.vx=b.dir*690;
      const zone=rect('charge',Math.min(b.x,b.x+b.vx*dt)-b.w/2,b.y-b.h,b.w+Math.abs(b.vx*dt)+32,b.h);
      this.strike(zone,'威吓突进');
      if(age>.72||this.time<b.stunUntil){b.mode=this.time<b.stunUntil?'stunned':'recover';b.phaseAt=this.time;b.vx=0;}
    }else if(b.mode==='slam'){
      b.vx=0;if(!b.hitIds.has('slam')){b.hitIds.add('slam');this.strike(rect('slam',b.x-240,b.y-190,480,220),'重击');this.effects.push({kind:'shock',x:b.x,y:b.y,at:this.time});}
      if(age>.25){b.mode='recover';b.phaseAt=this.time;}
    }else if(b.mode==='recover'){
      b.vx=0;if(age>.8){b.mode='idle';b.nextAttack=this.time+1.8;}
    }else{
      const near=Math.abs(p.y-b.y)<170&&Math.abs(p.x-b.x)<560;
      if(inView&&near&&this.time>=b.nextAttack&&this.time>=(b.phaseUntil||0)){b.mode='warning';b.phaseAt=this.time;b.dir=Math.sign(p.x-b.x)||1;b.attackCount++;b.vx=0;this.log('boss-warning');}
      else{
        let target=p.x;
        if(!b.engaged&&p.y<FLOORS.G+130||Math.abs(p.x-b.x)>4300){b.vx=0;this.moveActor(b,dt);return;}
        if(p.y<b.y-240){const ramp=this.layout.ramps.find(r=>r.id==='B2-B1');target=b.y>ramp.y1-30?ramp.x1:1040;}
        else if(p.y>b.y+240){if(b.y<=7042&&Math.abs(b.x-1040)>16)target=1040;else{b.dropFloorY=7040;target=2320;}}
        b.vx=Math.abs(target-b.x)>24?Math.sign(target-b.x)*125:0;if(b.vx)b.dir=Math.sign(b.vx);
      }
    }
    this.moveActor(b,dt,{push:false});
  }
  updateLift(lift,dt){
    const p=this.player,previous=lift.y;
    const inside=p.x-p.w/2>lift.x+12&&p.x+p.w/2<lift.x+lift.w-24&&Math.abs(p.y-lift.y)<4;
    if(lift.exitRequired&&(p.x-p.w/2>=lift.x+lift.w+8||p.x+p.w/2<=lift.x||Math.abs(p.y-lift.y)>250))lift.exitRequired=false;
    if(lift.state==='closing'){
      // Obstruction reopens the landing; no clipping a partial passenger.
      const doorway=rect('door',lift.x+lift.w-18,lift.y-220,36,220);
      if(overlap(body(p),doorway)){lift.state='open';lift.target=null;lift.timer=1;lift.rider=false;this.say('门口有阻挡 · 电梯重新开门');}
      else{lift.timer-=dt;if(lift.timer<=0){lift.state='moving';this.log('lift-closed',{lift:lift.id});}}
    }
    if(lift.state==='moving'){
      lift.y=approach(lift.y,FLOORS[lift.target],lift.speed*dt);
      if(lift.y===FLOORS[lift.target]){lift.floor=lift.target;lift.target=null;lift.state='opening';lift.timer=.65;this.log('lift-arrived',{lift:lift.id,floor:lift.floor});}
    }else if(lift.state==='opening'){
      lift.timer-=dt;if(lift.timer<=0){lift.state='open';lift.timer=1;lift.rider=false;this.say(`已到 ${lift.floor} · 舱门打开`);}
    }else if(lift.state==='open'){
      if(inside&&!lift.exitRequired&&this.liftPowered(lift,lift.floor)){
        const from=lift.floor,destination=this.liftDestination(lift);
        lift.y=FLOORS[destination];lift.floor=destination;lift.target=null;lift.exitRequired=true;lift.rider=false;
        Object.assign(p,{y:lift.y,vx:0,vy:0,grounded:true,surface:lift.id,jumps:0,dropThrough:null,climbing:false});
        this.effects.push({kind:'transfer',x:p.x,y:p.y-70,at:this.time});
        this.log('lift-transfer',{lift:lift.id,from,to:destination});this.say(`已传送至 ${destination} · 舱门开启，向右离开`);return;
      }
    }
    if(lift.rider||p.surface===lift.id){p.y+=lift.y-previous;if(lift.rider){p.x=clamp(p.x,lift.x+30,lift.x+lift.w-40);p.vy=0;p.grounded=true;p.surface=lift.id;}}
  }
  updateLadder(dt,input,locked){
    const p=this.player,inShaft=p.x>6736&&p.x<7030&&p.y>=FLOORS.G-4&&p.y<=FLOORS.B2+4;
    if(locked||!this.stationPowered('G')||!inShaft){p.climbing=false;return false;}
    if(input.jump&&p.climbing){p.climbing=false;p.vy=-580;p.jumps=1;p.grounded=false;p.x+=p.facing*26;p.ladderReady=this.time+.4;p.ladderJumpedFrame=true;return false;}
    if(input.climb&&this.time>=(p.ladderReady||0))p.climbing=true;
    if(!p.climbing)return false;
    p.x=6936;p.y=clamp(p.y+(input.climb||0)*270*dt,FLOORS.G,FLOORS.B2);p.vy=0;p.vx=0;p.grounded=false;p.surface=null;p.jumps=0;
    if(p.y===FLOORS.G||p.y===FLOORS.B2){p.climbing=false;p.grounded=true;p.surface=p.y===FLOORS.G?'shaft-climb-landing':'B2-main';}
    return true;
  }
  updateTurrets(dt,input,interaction){
    this.turretOperating=null;
    const t=interaction?.kind==='turret'?interaction.node:null;
    if(t?.powered&&input.useHeld&&!this.qte&&!this.operation){
      this.turretOperating=t;this.player.vx=0;
      const b=this.boss,dx=b.x-(t.x+50),dy=b.y-b.h/2-(t.y+40),canAim=b.active&&b.hp>0&&Math.hypot(dx,dy)<2400&&this.canBossAttack();
      t.angle=canAim?Math.atan2(dy,dx):this.player.facing>0?0:Math.PI;
      t.remaining=Math.max(0,t.remaining-dt);t.charge+=dt;
      if(t.charge>=.7){
        t.charge-=.7;const x=t.x+50+Math.cos(t.angle)*100,y=t.y+40+Math.sin(t.angle)*100;
        this.shots.push({x,y,dx:Math.cos(t.angle),dy:Math.sin(t.angle),distance:0,id:t.id});this.effects.push({kind:'muzzle',x,y,at:this.time});this.log('turret-fired',{id:t.id});
      }
      if(!t.remaining){t.powered=false;t.charge=0;this.log('turret-offline',{id:t.id});this.say(`炮塔 ${t.id} 电量耗尽 · 可返回 B1 重新校准`);}
    }else for(const n of this.turrets)n.charge=0;
    for(const s of this.shots){
      const d=1800*dt,ox=s.x,oy=s.y;s.x+=s.dx*d;s.y+=s.dy*d;s.distance+=d;
      const zone=rect('shot',Math.min(ox,s.x)-4,Math.min(oy,s.y)-4,Math.abs(s.x-ox)+8,Math.abs(s.y-oy)+8);
      const obstacle=[...this.staticSolids(),...this.activeDecks(),...this.crates.filter(c=>!c.destroyed)].find(r=>overlap(zone,r));
      if(obstacle){s.done=true;if(this.crates.includes(obstacle))this.damageCrate(obstacle,2);this.effects.push({kind:'sparks',x:s.x,y:s.y,at:this.time});}
      else if(this.boss.hp>0&&overlap(zone,body(this.boss))){this.boss.hp=Math.max(0,this.boss.hp-24);s.done=true;this.log('turret-hit',{id:s.id,hp:this.boss.hp});this.effects.push({kind:'sparks',x:s.x,y:s.y,at:this.time});}
    }
    this.shots=this.shots.filter(s=>!s.done&&s.distance<2500);
  }
  tick(dt,input={}){
    if(this.gameOver)return;
    this.time+=dt;const p=this.player;
    this.effects=this.effects.filter(e=>this.time-e.at<1.3);
    if(input.cancel)this.cancelOperation();
    if(this.qte&&!this.near(this.energy[this.qte.id],130))this.cancelOperation();
    if(this.qte&&input.judge)this.judge(input.judge);
    const interact=this.interaction();
    if(input.usePressed&&!this.qte){
      if(interact?.kind==='energy')this.startQte(interact.node.id);
      if(interact?.kind==='lift-call')this.callLift(interact.lift,interact.floor);
      if(interact?.kind==='shuttle')this.activateShuttle();
    }
    if(input.floor)this.selectFloor(input.floor);
    this.operation=input.useHeld&&interact?.kind==='box'&&!interact.node.done?interact.node:null;
    const rider=[this.freight,this.crown].some(l=>l.rider);
    const usingTurret=input.useHeld&&interact?.kind==='turret'&&interact.node.powered;
    const locked=!!this.qte||!!this.operation||rider||usingTurret;
    const direction=locked?0:(input.dir||0);p.vx=direction*movement.runSpeed;if(direction)p.facing=direction;
    const descendPressed=!!input.descend&&!p.descendHeld;p.descendHeld=!!input.descend;
    p.ladderJumpedFrame=false;const onLadder=this.updateLadder(dt,input,locked);
    const dropping=!locked&&!onLadder&&descendPressed&&this.beginDropThrough();
    if(!locked&&input.parry&&this.time>=p.parryReady){p.parryUntil=this.time+.28;p.parryReady=this.time+.75;}
    if(!locked&&input.dash&&this.time>=p.dashReady){p.dashUntil=this.time+.11;p.dashReady=this.time+.85;p.dashDir=direction||p.facing;}
    if(!locked&&this.time<p.dashUntil)p.vx=p.dashDir*1750;
    if(!locked&&!dropping&&!onLadder&&!p.ladderJumpedFrame&&input.jump&&p.jumps<2){p.vy=p.jumps===0?movement.jumpPower:movement.doubleJumpPower;p.jumps++;p.grounded=false;}
    if(!locked&&input.useHeld&&interact?.kind==='crate'&&direction){
      const c=interact.node,away=Math.sign(p.x-(c.x+c.w/2));
      if(direction===away){const dx=direction*(c.cargo?26:44)*dt;if(this.pushCrate(c,dx)){p.x+=dx;p.vx=0;}}
    }
    for(const l of [this.freight,this.crown])this.updateLift(l,dt);
    if(this.shuttle.active){
      const s=this.shuttle,old=s.x;s.wait=Math.max(0,s.wait-dt);
      if(!s.wait){s.x=approach(s.x,s.dir>0?4460:3260,180*dt);if(s.x===(s.dir>0?4460:3260)){s.dir*=-1;s.wait=1.2;}}
      if(p.surface===s.id)p.x+=s.x-old;
    }
    if(!rider&&!onLadder)this.moveActor(p,dt,{push:true});
    this.updateCrates(dt);this.updateBoss(dt);this.updateTurrets(dt,input,interact);
    if(this.operation){
      if(!this.near(this.operation)){this.operation=null;}
      else{const b=this.operation;b.progress=Math.min(BOX_SECONDS,b.progress+dt);if(b.progress>=BOX_SECONDS-1e-7){b.progress=BOX_SECONDS;b.done=true;this.operation=null;this.log('box-repaired',{id:b.id});this.say('E0 修复完成 · Cargo 检修通道双向开放，天台电梯通电');}}
    }
    if(!this.completed&&p.y<FLOORS.T+12){this.completed=true;this.log('summit-reached');this.say('已到达断桥层 T · 左塔登顶完成',8);}
  }
  // Explicit review starts, separate from the normal uninterrupted route.
  reviewStart(where){
    this.cancelOperation();for(const l of [this.freight,this.crown])l.rider=false;
    const spots={ground:[2312,FLOORS.G],A:[2010,FLOORS.B2],B:[6380,FLOORS.B1],crates:[3280,FLOORS.B2],upper:[1780,FLOORS['5F']],cargo:[6780,FLOORS.G],stacks:[5010,FLOORS.G-240],defense:[7350,FLOORS.G],stairs:[1460,this.rampY(this.layout.ramps.find(r=>r.id==='2F-turn'),1460)]};
    const [x,y]=spots[where]||spots.ground;Object.assign(this.player,{x,y,vx:0,vy:0,grounded:true,jumps:0,hp:5,invulnerable:this.time+2,surface:null,descendHeld:false,dropThrough:null});this.gameOver=false;
    this.say('分项测试入口 · 供电状态未改动；“从地面开始”可走完整路线');
  }
}
