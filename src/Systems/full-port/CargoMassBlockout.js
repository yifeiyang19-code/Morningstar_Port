// Approved scope: whole Cargo massing only; solid colours are deliberate greybox geometry.
export const CARGO_MASS_VIEW={bounds:[1100,0,11664,11664*1220/2162],zoom:2162/11664,filename:'Cargo-whole-greybox-live.png'};
export const CARGO_TIERS=[5760,5376,4992,4608,4096,3584,3072];
export function buildCargoMass(d,{deck,stair,rect}){
 const posts=[3450,4350,5700,7050,8500,9850,11000];
 const model=d.cargoMass={version:'whole-greybox',tiers:CARGO_TIERS,beams:[],posts:[],front:[],rear:[],features:[],view:CARGO_MASS_VIEW};
 const block=(name,x,y,w,h,fill,layer=6,extra={})=>{const o=rect(name,x,y,w,h,{kind:'cargoBlock',graybox:true,fill,layer,...extra});d.art.push(o);return o;};
 // Broad quiet masses only, no materials, lights, or detail.
 block('Cargo quiet backdrop',3232,1500,8032,4772,'#23333f',1);
 for(const [x,y,w]of [[3900,1550,320],[5100,1150,300],[6600,1500,240],[8200,1400,280],[9600,1750,330]])block('Cargo distant silhouette',x,y,w,6272-y,'#2a3d4b',2,{tag:'H'});
 const rack=(tag,a,b,y)=>{const r=deck('Cargo load deck',posts[a],y,posts[b]+64-posts[a],72,true,{graybox:true,tag,rail:false});Object.assign(d.art.find(o=>o.id===r.id),{kind:'cargoBlock',fill:'#a6bac4'});model.beams.push({...r,supports:[`P${a}`,`P${b}`]});return r;};
 // Seven principal tiers; lateral bays step down toward the quay.
 const specs=[['R1',0,2,5760],['R2',1,3,5376],['R3',0,2,4992],['R4',1,3,4608],['R5',1,3,4096],['R6',1,3,3584],['R7',1,3,3072],['R8',3,4,4096],['R9',4,5,4608],['R10',3,5,4992],['R11',4,6,5376],['R12',3,4,5760],['R13',5,6,5760],['R14',5,6,4992]];
 const by={};for(const [tag,a,b,y]of specs)by[tag]=rack(tag,a,b,y);
 const ground={tag:'G',x:3232,y:6272,w:9400};
 const crate=(x,base,w,h,bearing,plane='front')=>{const id=`${plane==='front'?'F':'B'}${String(model[plane].length+1).padStart(2,'0')}`;const c=rect('Cargo greybox crate',x,base-h,w,h,{graybox:true,cluster:'cargo',color:model[plane].length%3,loose:plane==='front',tag:id,bearing,plane});model[plane].push(c);if(plane==='front')d.crates.push(c);else block('Cargo rear stack',c.x,c.y,c.w,c.h,['#3d5362','#455c6a','#344b5b'][c.color],5,{crateTag:id,bearing});return c;};
 // Explicit climb sequence. All step boxes sit entirely on their named shelf.
 crate(3550,6272,384,256,'G');
 crate(5300,5760,256,176,'R1');crate(4600,5376,256,176,'R2');
 crate(5300,4992,256,176,'R3');crate(4600,4608,256,256,'R4');
 crate(6500,4096,256,256,'R5');crate(4650,3584,256,256,'R6');
 crate(5780,3072,256,256,'R7');crate(6200,3072,512,512,'R7');
 for(const [tag,x,w,h] of [['R8',7250,544,256],['R9',8700,512,256],['R10',7450,544,256],['R11',8700,384,176],['R12',7450,512,176],['R13',10050,512,176],['R14',10030,544,256]])crate(x,by[tag].y,w,h,tag);
 for(const [x,w,h]of [[6400,544,256],[7750,544,384],[8850,256,256],[10200,544,384]])crate(x,6272,w,h,'G');
 // Physical maze infill: each pile has an explicit bearing and stays clear of rack volumes.
 // All foreground storage loads are movable; rear scenery never acquires collision.
 const pile=(bearing,x,w,heights)=>{
  let support=typeof bearing==='string'?(bearing==='G'?ground:by[bearing]):bearing;
  for(const h of heights){const c=crate(x,support.y,w,h,support.tag);c.loose=true;c.maze=true;support=c;}
  return support;
 };
 const on=(x,bearing)=>model.front.find(c=>c.x===x&&c.bearing===bearing);
 pile('G',4470,512,[176]);pile(on(4470,'G'),4576,256,[176]);
 pile('G',5100,384,[256]);pile('G',5870,384,[384]);pile(on(5870,'G'),5934,256,[256]);
 pile(on(6400,'G'),6500,256,[256]);
 pile('G',7250,256,[176,176]);pile(on(8850,'G'),8850,256,[256,176]);
 pile('G',9300,384,[384]);pile(on(9300,'G'),9364,256,[256]);pile('G',10744,256,[256]);
 // Alternating solid obstacles make the seven-tier route a box maze, not an empty corridor.
 pile('R1',4500,512,[176]);
 pile('R2',6000,512,[256]);pile(on(6000,'R2'),6120,256,[176]);pile('R2',5050,384,[176]);
 pile('R3',3580,544,[256]);pile(on(3580,'R3'),3720,256,[256]);pile('R3',4900,256,[176]);
 pile('R4',4990,384,[176]);pile('R4',5920,512,[176]);pile(on(5920,'R4'),6040,256,[176]);
 pile('R5',5000,512,[176]);pile('R5',5830,384,[176]);
 pile('R6',5250,384,[176]);pile('R6',6750,256,[256]);
 pile('R7',4480,256,[256]);pile('R7',6760,256,[256,256]);
 // Eastern pockets: leave vertical shafts beside the piles, and space below both hanging loads.
 pile(on(7250,'R8'),7370,256,[256]);pile('R8',7900,512,[256]);pile(on(7900,'R8'),8040,256,[176]);
 pile(on(8700,'R9'),8810,256,[256]);pile('R9',9310,384,[256]);pile(on(9310,'R9'),9370,256,[176]);
 pile(on(7450,'R10'),7570,256,[176]);pile('R10',8100,256,[256,256]);
 pile('R10',8720,512,[176]);pile('R10',9340,384,[176]);
 pile('R11',9300,384,[176]);pile('R11',10000,512,[176]);pile('R11',10720,256,[176]);
 pile(on(7450,'R12'),7570,256,[256]);pile('R12',8100,256,[256,176]);
 pile('R13',10670,256,[176]);
 pile(on(10030,'R14'),10170,256,[256]);pile('R14',10680,256,[256,176]);
 // Rear stacks share their own bearing plane, never produce invisible collision.
 const tops=[4352,3200,2560,3840,4352,4864];
 for(let bay=0;bay<6;bay++)for(const [offset,w]of [[120,512],[760,384]]){
  if(posts[bay]+offset+w>posts[bay+1]-80)continue;
  let base=6272,bearing='G';for(let n=0;base>tops[bay];n++){
   const h=Math.min(n%3===1?256:384,base-tops[bay]);if(h<128)break;
   const c=crate(posts[bay]+offset,base,w,h,bearing,'rear');base=c.y;bearing=c.tag;
  }
 }
 // Columns occupy permanent gaps between the stacks; every one lands on G.
 for(let i=0;i<posts.length;i++){
  const supported=model.beams.filter(b=>b.supports.includes(`P${i}`));let top=Math.min(...supported.map(b=>b.y+72));
  if(i===3||i===5)top=1280;
  const p=block('Cargo main post',posts[i],top,64,6272-top,'#607783',7,{tag:`P${i}`,bearing:'G',supports:supported.map(b=>b.tag)});model.posts.push(p);
 }
 // Two portal cranes, each with one real suspended load. D is a separate small summit frame.
 for(const c of [{id:'C1',x:7050,top:1280,w:2864,loadX:8050,clawY:2220},{id:'C2',x:9850,top:2432,w:1464,loadX:10170,clawY:3200}]){
  const r=deck('Cargo gantry',c.x,c.top,c.w,112,true,{graybox:true,tag:c.id,rail:false});Object.assign(d.art.find(o=>o.id===r.id),{kind:'cargoBlock',fill:'#8b9b8d'});
  d.cranes.push({...c,graybox:true,loadY:c.clawY+74,loadW:768,loadH:448});model.features.push({tag:c.id,type:'portal',x:c.x,y:c.top,w:c.w,h:6272-c.top});
 }
 model.posts.push(block('Cargo C2 outer post',11250,2432,64,3840,'#607783',7,{tag:'P7',bearing:'G',supports:['C2']}));
 const summit=deck('Cargo summit portal',4850,2304,850,80,true,{graybox:true,tag:'D',rail:false});Object.assign(d.art.find(o=>o.id===summit.id),{kind:'cargoBlock',fill:'#8b9b8d'});
 for(const x of [4850,5636])block('Summit frame leg',x,2384,64,688,'#607783',7,{bearing:'R7',tag:x===4850?'DP1':'DP2'});
 model.features.push({tag:'D',x:4850,y:2304,w:850,h:768,bearing:'R7'});
 // Shore crane: one high cantilever, distinct from the two portal cranes.
 // Its east end meets the mast outer edge; no counterweight overhang.
 block('Shore crane mast',11900,640,128,5632,'#607783',7,{tag:'CP',bearing:'dock west rim'});
 block('Shore crane boom',7750,640,4278,240,'#8b9b8d',8,{tag:'C3',bearing:'CP'});
 model.features.push({tag:'C3',x:7750,y:640,w:4278,h:240,bearing:'CP'});
 const link=deck('Cargo A2 3F bridge',3232,4096,1118,72,true,{graybox:true,tag:'A2',rail:false});Object.assign(d.art.find(o=>o.id===link.id),{kind:'cargoBlock',fill:'#bfbaa1'});
 model.features.push({tag:'A2',x:3232,y:4096,w:1118,h:72,bearing:['West 3F arrival','P1']});
 model.features.push({tag:'A1',x:3232,y:128,w:1952,h:80,bearing:'Broken bridge main'});
 model.features.push({tag:'A3',x:3232,y:6272,w:8032,h:104,bearing:'west ground east / chute gate'});
 stair('Cargo E dock approach',11064,4992,11664,4608,{graybox:true,rail:false,tag:'E'});
 const quay=deck('Cargo E landing',11664,4608,550,72,true,{graybox:true,tag:'E landing',rail:false});Object.assign(d.art.find(o=>o.id===quay.id),{kind:'cargoBlock',fill:'#bfbaa1'});
 // The quay landing is open-ended over the existing dock ground; no arbitrary steep return ramp.
 model.features.push({tag:'E',x:11064,y:4608,w:1516,h:1664,bearing:'R14 / dock west rim'});
 // Keep the existing shuttle mechanic, parked flush beside the 3F bridge.
 d.shuttle={x:3240,y:4096,w:180,min:3240,max:3680,graybox:true};
 d.controls.push({id:'shuttle-west',kind:'shuttle',x:3190,y:4096},{id:'shuttle-cargo',kind:'shuttle',x:3530,y:4096});
 model.features.push({tag:'F',meaning:'square and long crates'},{tag:'G',meaning:'foreground colliding cargo and rear non-colliding stacks'},{tag:'H',meaning:'distant mass silhouettes'});
}
// Solid racks are climbed at their ends. Two same-width upper tiers require repositioning a step box.
export const CARGO_MASS_ROUTE=[
 {name:'G 连续进入 Cargo',x:3480,y:6272},
 {name:'入口箱顶',x:3790,y:6016,jump:true},
 {name:'绕 R1 左端上架',x:4120,y:5760,jump:'around',edge:3428},
 {name:'绕 R2 左端上架',x:4385,y:5376,jump:'around',edge:4324},
 {name:'R2 左箱顶',x:4720,y:5200,jump:'single'},
 {name:'R2 两箱间',x:4920,y:5376},
 {name:'R2 中箱顶',x:5200,y:5200,jump:'single'},
 {name:'R2 右侧通道',x:5680,y:5376},
 {name:'绕 R3 右端上架',x:5700,y:4992,jump:'around',edge:5790},
 {name:'R3 右箱顶',x:5420,y:4816,jump:'single'},
 {name:'R3 两箱间',x:5200,y:4992},
 {name:'R3 中箱顶',x:5020,y:4816,jump:'single'},
 {name:'R3 左侧通道',x:4770,y:4992},
 {name:'绕 R4 左端上架',x:4385,y:4608,jump:'around',edge:4324},
 {name:'R4 踏脚箱顶',x:4720,y:4352,jump:true},
 {name:'R4 箱间通道',x:4890,y:4608},
 {name:'R4 中箱顶',x:5200,y:4432,jump:'single'},
 {name:'R4 右箱前',x:5740,y:4608},
 {name:'R4 右堆左肩',x:5990,y:4432,jump:'single'},
 {name:'R4 右堆顶部',x:6200,y:4256,jump:'single'},
 {name:'R4 右端通道',x:7000,y:4608},
 {name:'落入东侧回折货架',x:7200,y:4992},
 {name:'东侧堆底箱左肩',x:7500,y:4736,jump:true},
 {name:'东侧堆上箱',x:7690,y:4560,jump:'single'},
 {name:'东侧高箱顶部',x:8190,y:4480,jump:'single'},
 {name:'沿箱顶进入东侧第四层',x:8580,y:4608},
 {name:'东四层底箱左肩',x:8750,y:4352,jump:true},
 {name:'东四层叠箱顶部',x:8900,y:4096,jump:true},
 {name:'从右端进入第五层',x:8450,y:4096,jump:'single'},
 {name:'第五层东侧长箱',x:8350,y:3840,jump:true},
 {name:'第五层东侧上箱',x:8180,y:3664,jump:'single'},
 {name:'第五层西侧上箱',x:7600,y:3584,jump:true},
 {name:'由箱顶进入第六层',x:7070,y:3584,jump:'single'},
 {name:'第六层右箱顶',x:6870,y:3328,jump:true},
 {name:'第六层中段通道',x:5780,y:3584},
 {name:'第六层中箱顶',x:5420,y:3408,jump:'single'},
 {name:'第六层左箱前',x:4990,y:3584},
 {name:'第六层左箱顶',x:4770,y:3328,jump:true},
 {name:'从第六层左端落回 A2',x:4320,y:4096},
 {name:'沿 A2 进入左塔接驳面',x:3168,y:4096},
 {name:'沿 A2 返回 Cargo',x:4385,y:4096},
 {name:'R5 第一箱前',x:4840,y:4096},
 {name:'R5 第一箱顶',x:5250,y:3920,jump:'single'},
 {name:'R5 箱右侧落地',x:5650,y:4096},
 {name:'推 R5 踏脚箱到左端',push:{x:5000,base:4096,to:4350},timeout:20000},
 {name:'登上重排的 R5 箱',x:4760,y:3920,jump:'single'},
 {name:'绕 R6 左端上架',x:4385,y:3584,jump:'around',edge:4324},
 {name:'R6 踏脚箱顶',x:4770,y:3328,jump:true},
 {name:'R6 箱右侧落地',x:4980,y:3584},
 {name:'推 R6 踏脚箱到左端',push:{x:4650,base:3584,to:4350},timeout:15000},
 {name:'登上重排的 R6 箱',x:4540,y:3328,jump:true},
 {name:'绕 R7 左端上架',x:4385,y:3072,jump:'around',edge:4324},
 {name:'R7 左箱顶',x:4600,y:2816,jump:true},
 {name:'R7 走道',x:5320,y:3072},
 {name:'山顶箱前',x:5680,y:3072},
 {name:'山顶第一箱',x:5900,y:2816,jump:true},
 {name:'山顶大方箱，Cargo 原顶高',x:6450,y:2560,jump:true}
];
