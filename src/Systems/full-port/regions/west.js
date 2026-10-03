import {FLOORS} from './shared.js';

// Greybox only. Region-local IDs leave every approved Cargo/East/Bridge ID intact.
export function buildWest(ctx){
 const {d}=ctx;for(let i=0;i<52;i++)ctx.nextId();let serial=-20000;
 const id=()=>--serial,art=(o)=>{const r={id:id(),graybox:true,westGrey:true,layer:11,...o};d.art.push(r);return r;};
 const block=(name,x,y,w,h,fill='#acb4b9',extra={})=>{const r={id:id(),name,x,y,w,h,rail:false,westGrey:true,...extra};d.solids.push(r);d.art.push({...r,kind:'westBlock',graybox:true,fill,layer:11});return r;};
 const note=(text,x,y,size=35)=>art({kind:'westNote',text,x,y,size,layer:13,w:800,h:60});
 const ramp=(name,x1,y1,x2,y2,extra={})=>{const r={id:id(),name,x1,y1,x2,y2,rail:false,westGrey:true,...extra};d.stairs.push(r);d.art.push({...r,kind:'stairs',graybox:true,fill:'#d4c8ad',layer:11});return r;};
 const floors=['G','1F','2F','3F','4F','5F','T'];
 const west=d.westGreybox={floors,platforms:[],mezzanines:[],pipes:[],grates:[],routes:{},plates:[],atrium:{x:1000,y:1152,w:1720,h:5120},drop:{x:2068,y:128,w:112,h:6144},vent:{x:2784,y:4224,w:360,h:2048,from:'G',to:'2F',corePending:true},interfaces:{A1:[3232,128],A2:[3232,4096],A3:[3232,6272]}};
 art({kind:'westBlock',name:'West grey interior',x:160,y:128,w:3072,h:6144,fill:'#27323c',layer:6});
 for(const x of [160,920,1432,1580,1768,2720,3176])art({kind:'westBlock',name:'West frame',x,y:128,w:x===160?160:56,h:6144,fill:'#485159',layer:8});
 const bays={L:[960,440],M:[1592,400],R:[2184,536]};
 const riseSets=[[200,312,200,312],[224,280,200,320],[200,320,224,280],[192,320,200,312],[224,288,200,312],[200,312,224,288]];
 let previous={x:2210,y:FLOORS.G,w:0,side:'G'},step=0;
 const route=[{name:'从出生点到中庭起跳位',x:1632,y:FLOORS.G}];
 for(let level=0;level<6;level++){
  let y=FLOORS[floors[level]];
  for(let j=0;j<4;j++){
   const rise=riseSets[level][j];y-=rise;const side=['L','M','R','M'][j],[x,w]=level===5&&j===0?[1432,144]:level===5&&j===1?[1768,296]:bays[side];
   const r=block(`West atrium ${++step}`,x,y,w,48,'#b4bdc3',{step,side,rise,floor:floors[level+1],tag:`W${step}`});west.platforms.push(r);
   const dir=side==='L'?-1:side==='R'?1:previous.side==='L'?1:-1;
   const takeoff=level===5&&j===0?1800:level===5&&j===2?1976:previous.side==='G'?1632:dir>0?previous.x+previous.w-40:previous.x+40;
   route.push({name:`${floors[level]}→${floors[level+1]} 第${j+1}台 ${rise<=224?'单跳':'二段跳'}`,x:dir>0?x+40:x+w-40,y,jump:rise<=224?'single':true,takeoff,doubleAfter:450,step,rise});
   // Structural rear braces tie each balcony into a permanent frame, not floating props.
   art({kind:'westBlock',name:'West balcony bracket',x:level===5&&j===0?1432:level===5&&j===1?1768:side==='L'?920:side==='R'?2720:1580,y:y+48,w:side==='R'?56:56,h:128,fill:'#5d666e',layer:8});
   previous=r;
  }
 }
 route.push({name:'天台低净高二段横跨至A1',x:2224,y:FLOORS.T,jump:true,takeoff:1952,doubleAfter:300});
 route.push({name:'天台到A1接口',x:3180,y:FLOORS.T});
 west.routes.atrium=route;
 // Each storey has usable side landings and distinct cut-away partitions.
 for(let i=1;i<floors.length;i++){
  const f=floors[i],y=FLOORS[f];
  block(`West ${f} left bay`,880,y,520,48);
  block(`West ${f} right bay`,2184,y,586,48);
  const x=i%2?1040:2510;
  block(`West ${f} partition upper`,x,y+180,48,510,'#727d85',{partition:true});
  const [mx,mw]=[[920,340],[2350,420],[920,376],[2350,370],[920,320],[2220,380]][i-1];
  const mezz=block(`West ${f} mezzanine bay`,mx,y+512,mw,48,'#909ba3',{mezzanine:true});west.mezzanines.push(mezz);
  note('夹层 '+floors[i-1]+'—'+f,mx,y+462,25);
  note(f,970,y-75,48);
 }
 // Two locally collapsed plates. Both ends join authored architectural landings.
 const pairs=[[1,2],[13,14]];
 for(const [a,b] of pairs){const low=west.platforms[a-1],high=west.platforms[b-1];
  const r=ramp(`West fallen plate ${a}`,1176,low.y,high.x,high.y,{fallenPlate:true,fromStep:a,toStep:b});west.plates.push(r);
  art({kind:'westFormer',name:'Original floor position',x:Math.min(r.x1,r.x2),y:high.y,w:Math.abs(r.x2-r.x1),h:12,fill:'#666d75',layer:8});
 }
 west.routes.plates=route.map(p=>({...p}));
 for(const r of west.plates){const i=west.routes.plates.findIndex(p=>p.step===r.toStep),p=west.routes.plates[i];west.routes.plates.splice(i,0,{name:'走到塌板低端',x:r.x1+2,y:r.y1});delete p.jump;delete p.takeoff;delete p.doubleAfter;p.name='沿局部塌落楼板上行';p.viaPlate=r.id;}
 // A2 is a local 128-height adapter; the approved Cargo bridge remains at4096.
 ramp('West A2 short adapter',2784,FLOORS['2F'],3104,4096,{interface:'A2'});
 block('West A2 threshold',3104,4096,128,72,'#c7bca2',{interface:'A2'});
 block('West 2F wind exit approach',2720,FLOORS['2F'],64,48);
 // Closed lift envelopes. Only formal stop door apertures are cut out.
 d.liftShafts=[{liftId:'west',x:400,y:832,w:480,h:5464,doorSide:'right'},{liftId:'crown',x:580,y:0,w:300,h:856,doorSide:'right'}];
 d.lifts.push({id:'west',x:400,w:480,stops:['G','5F'],ys:[FLOORS.G,FLOORS['5F']],initial:'5F',rule:'west',callX:960});
 // Approved 2026-10-02: the crown lower door is a local raised 5F landing,
 // not a new storey. The two cars stack above one another and share x880.
 d.lifts.push({id:'crown',x:580,w:300,stops:['5F','T'],ys:[832,FLOORS.T],initial:'5F',rule:'crown',requiresG:true,callX:960});
 block('West crown 5F raised landing',880,832,520,48);
 block('West crown T door landing',880,FLOORS.T,712,48);
 west.transfer={lower:1152,middle:952,upper:832,steps:[21],route:[{x:1360,y:1152},{x:1472,y:952,jump:'single',rise:200},{x:1360,y:832,jump:'single',rise:120},{x:960,y:832}]};
 note('5F换乘 · 单跳200 / 120',960,750,28);
 for(const sh of d.liftShafts){
  const lift=d.lifts.find(l=>l.id===sh.liftId),doorH=lift.w===480?229.1666666667:143.75;
  art({kind:'westBlock',name:'Closed lift interior',x:sh.x,y:sh.y,w:sh.w,h:sh.h,fill:'#171d23',layer:7});
  block(sh.liftId+' shaft back side',sh.doorSide==='right'?sh.x-40:sh.x+sh.w,sh.y,40,sh.h,'#76818a',{shaftWall:true});
  const doorX=sh.doorSide==='right'?sh.x+sh.w:sh.x-40,stops=[...lift.ys].sort((a,b)=>a-b);let cursor=sh.y;
  for(const y of stops){const top=Math.max(sh.y,y-doorH);if(top>cursor)block(sh.liftId+' shaft sealed wall',doorX,cursor,40,top-cursor,'#76818a',{shaftWall:true});cursor=y;note(lift.id+' '+lift.stops[lift.ys.indexOf(y)]+' 门',930,y-250,28);}
  if(cursor<sh.y+sh.h)block(sh.liftId+' shaft bottom seal',doorX,cursor,40,sh.y+sh.h-cursor,'#76818a',{shaftWall:true});
  block(sh.liftId+' shaft cap',sh.x-40,sh.y,sh.w+80,24,'#76818a',{shaftWall:true});
 }
 d.controls.push({id:'G',kind:'power',x:2280,y:FLOORS.G,seconds:90});
 // Lower vent is physically separate from both lift shafts; no test-only wind.
 const v=west.vent;art({kind:'westBlock',name:'West ventilation well',...v,fill:'#1b2930',layer:7});
 art({kind:'westBlock',name:'West fan grey placeholder',x:v.x,y:FLOORS.G-160,w:v.w,h:160,fill:'#687781',layer:8});
 for(const f of ['G','1F','2F']){const y=FLOORS[f];note('风口 '+f,v.x+8,y-110,28);}
 note('通风井 · 气流待核心接入',v.x-100,v.y+100,27);
 note('贯通中庭 / 固定错落平台',1200,6100,34);note('贯通下落口',1985,330,28);
 note('比例参照：玩家34×70 / Boss整帧400',2240,5880,25);note('A1 天台接口',2920,60,34);note('A2 保持 y4096',3090,4010,30);note('A3 地面接口',2860,6150,30);
 // Environmental plumbing only; no fixed attack origin or nozzle coordinates.
 for(const r of [...west.platforms,...d.solids.filter(r=>r.name.includes(' bay'))]){
  const pipe=art({kind:'westBlock',name:'West slab underside pipe',x:r.x+24,y:r.y+r.h+18,w:r.w-48,h:24,fill:'#67717a',layer:8,westFloorPipe:true});west.pipes.push(pipe);
  for(let x=r.x+24;x<r.x+r.w-32;x+=64){const grate=art({kind:'westBlock',name:'West floor grate',x,y:r.y,w:36,h:8,fill:'#777f84',layer:12,westFloorGrate:true});west.grates.push(grate);}
 }
}
