import fs from 'node:fs';
const out='docs/map-rework/';
const F={T:128,'5F':2560,'4F':3328,'3F':4096,'2F':4864,'1F':5568,G:6272,B1:7040,B2:7808};
const D={...F,'4F':2816,'5F':2560}; // Defense roof levels are above the tallest Cargo/Dock cranes.
const defenseHeight={status:'old-cannon-envelope-revalidate-outrigger',roofY:[2816,2560,2816],cargoHighestY:3104,dockHighestY:3200,gunSweptRise:740,bridgeLowestY:556,minimumClearAir:1264};
const regions=[
 {id:'west',name:'左塔',en:'WEST TOWER',bounds:[160,224,3072,6048],focus:[-160,-400,4400,7200],art:[.015,.13,.07,.55],state:'两套电梯与交通规则已确认',shape:'普通电梯、登桥电梯与折返楼梯分开画出；顶部落点属于 Broken Bridge。',items:['G 是唯一普通维修箱：16 秒，开启 Cargo 单向检修管道与登桥电梯。','宽井普通电梯：G–5F 各层呼叫；进舱瞬移至 1F，从 1F 进舱到 5F。初始停 5F，不通地下。','窄井独立电梯：5F↔Broken Bridge 顶层，仍需 G 供电；2F 移动平台连接 Cargo。','进入西地下后，从 B1 首次判定开启的应急楼梯返回 G；不能逆爬 Cargo 管道。'],pressure:'井道喷流穿过楼板；命中轿厢后将其推至各自最高停靠层。'},
 {id:'cargo',name:'Cargo 货场',en:'CARGO',bounds:[3232,2700,8032,3572],focus:[3100,2600,8400,4200],art:[.075,.23,.235,.46],state:'玩法已确认；全区展开为本次提案',shape:'三组箱堆街区与三座不同高度的吊机，箱顶构成主要上升路线。',items:['货箱维持原素材比例，浅色承载平台在前，箱体与吊机在后。','箱子可推、拉、被 Boss 牵引或摧毁；失去底部支撑后坠落。','吊爪可站立并剧烈摇摆；释放仍为长操作、可中断保留，脱离范围即停止。','落箱伤害双方；每组堆场有上层跳跃路线和下层绕行口，箱上不铺梯子。'],pressure:'磁轨牵引改变真实箱堆；躲开夹挤，同时寻找落箱反击。'},
 {id:'dock',name:'Central Dock 中央船坞',en:'CENTRAL DOCK',bounds:[11264,3000,10752,3920],focus:[10800,2450,11600,4600],art:[.30,.20,.40,.59],state:'扩大与主机热循环已确认；全图结构仍待实机验证',shape:'长 10752 的深型干船坞：半拆解巨轮、裸露主机、跨坞门式吊机。比上一稿宽约 62%。',items:['三条路线：上层横移检修梁／船内三层通道／低位龙骨支墩间的坞底，轮廓不再重复 Cargo。','提案：两端折叠登船桥改变横向连接；其中一座损坏仍能从船舱与坞底绕行。','提案：门式吊机移动沉重发动机模块，改变上层落点；释放模块可以反击 Boss，也会伤害玩家。','主机已确认：启动与保险双按钮，舱内升温、折射、阈值减速与持续伤害、冷却后重启；上方转环独立加减速。舱盖捷径仍为提案。'],pressure:'弧线斩击把甲板货物击飞；玩家在开阔甲板读预警，向船舱或坞底避让。'},
 {id:'defense',name:'Defense 高位防线',en:'DEFENSE',bounds:[22016,1800,7360,4472],focus:[21600,1500,8150,5150],art:[.695,.23,.235,.45],state:'三塔连通规则确认；炮型未通过，改为外伸俯射试制',shape:'三座四至五层的堡垒炮楼；三个炮台平台均高于 Cargo/Dock 吊机，炮管转动包络与 Broken Bridge 之间保留大片净空。',items:['B1 判定随机为三座炮塔之一供电，绝不是收集三份供电进度。','B1 仍提供常规己方供电；Boss 劫持可绕过供电。反劫持接管剩余临时能量的收尾为提案，不再限制只能劫持有电炮台。','每座炮楼可从连续地面通道直接进入；内部折返楼梯通至炮位，2F 与 4F 跨塔桥分别连接三座炮楼并接入真实落点。','提案：机械防爆隔板可切换遮挡；Boss 能毁掉局部板件，保留侧翼路线。'],pressure:'Boss 可强制启动断电炮台并缓慢追瞄玩家，有限射击中间隔发射穿墙激光；玩家可互动反劫持转为攻击 Boss。炮台不可损毁，外伸俯射炮架与炮身、炮管、后坐机构独立。'},
 {id:'east',name:'右塔',en:'EAST TOWER',bounds:[29376,224,3072,7904],focus:[28900,-260,4200,8700],art:[.927,.12,.065,.81],state:'地下电梯已确认；上部结构为提案',shape:'内外两条上升路与专用地下电梯；其地下向左延伸到 Cargo 管道的右侧。',items:['新增 G↔地下专用电梯，图稿暂落在 B2；支持进入和返回，不接入左塔电梯，也不增加电箱。','东地下向左穿过防线下方和船坞下方，抵达 Cargo 单向管道右侧的封闭端。','提案：机械配重平台与折叠检修桥；内侧楼梯和外侧跳跃路线互相接回。','屋顶落点属于整个 Broken Bridge 层；地下电梯只连接 G 与地下。'],pressure:'浮游雷进入预警圈后数秒才爆炸；低位落点和内侧凹室用于诱爆后换路。'},
 {id:'bridge',name:'Broken Bridge 整个顶层',en:'BROKEN BRIDGE',bounds:[160,0,32288,1536],focus:[-100,-720,32900,2450],art:[.02,.075,.96,.17],state:'整个顶层归属与切割规则已确认',shape:'从左塔顶到右塔顶，整层都是断桥；包含两塔顶部落点、残桥与下层维护桁架。',items:['两塔顶部均属于 Broken Bridge，没有独立于断桥之外的最高层。','主桥保留可读断口；下层维护段承接失误，具体跳距尚待跑测。','标红局部段可被向右推进的激光切断；主骨架和可达的下层绕行需保留。','从左塔内部登顶只能使用 5F↔断桥独立电梯；抵达顶层后使用断桥区域技能。'],pressure:'断层裁决先锁定桥段，再向右切割；不把两塔顶部误判成塔区技能。'},
 {id:'under',name:'Underport 东西地下',en:'UNDERPORT',bounds:[160,6272,32288,1920],focus:[0,6100,32768,2500],art:[.02,.675,.965,.25],state:'单向西入口与右塔地下电梯已确认',shape:'西地下与东地下在 Cargo 检修管道处隔开。西边 A/B 机房，东边深船坞泵廊、管廊和风机室。',items:['西地下：G 维修→Cargo 单向管道→B2；管道出口朝左，不能逆爬返回。','A 留在西 B2，恢复 B1 照明；B 留在西 B1，随机给一座炮塔供电，首次成功开启西 B1↔G 楼梯。','东地下：右塔 G↔地下电梯进出；向左走到 Cargo 管道右侧封闭端。图稿按两边不连通绘制。','普通维修电箱全部取消。只有西侧 A/B 判定；未供电的西 B1 仍只有近身可见范围。'],pressure:'箱子挡住高温蒸汽主流，真实缝隙仍可漏流；不得用管道右侧隐藏缺口连通两地下。'}
];
const plan={version:2,status:'visual-proposal-not-runtime-map',world:{width:32768,height:8192,referencePlayerHeight:60,referenceContainerHeight:256},floors:F,defenseFloors:D,defenseHeight,regions,layoutChanges:['扩大 Central Dock：6656→10752（约 +62%），向右顺移 Defense 和右塔；全图宽 32768。尺寸尚待灰盒验证。','Cargo 单向检修管道 x10944–11264，出口朝西 B2；右壁封闭。B 位于其左侧 B1 的 x10624，A 在西 B2 的 x1950。','东西地下分开；右塔新增地下电梯。东地下一直延伸至管道右侧，不能跨入西地下。','左塔明确两套地上电梯；Defense 炮台升至约 4F/5F/4F；整个顶层和两塔屋顶均归 Broken Bridge。'],regionPriority:'顶层桥面、两塔顶部落点及其维护桁架属于 Broken Bridge；其下塔内仍属于各自塔区。矩形 bounds 仅用于图稿定位，不直接作为游戏区域触发器。',renderContract:'美术图确认材质与轮廓，结构图确认连接；未证明跳跃可达性、碰撞或破坏后可通关。'};
fs.writeFileSync(out+'Full-port-plan-v2.json',JSON.stringify(plan,null,2)+'\n');
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const parts=[];
const el=s=>parts.push(s);
const rect=(x,y,w,h,fill,attrs='')=>el(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${attrs}/>`);
const line=(x,y,x2,y2,color,width=20,attrs='')=>el(`<path d="M${x} ${y}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`);
const path=(d,color,width=25,attrs='')=>el(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`);
const text=(s,x,y,size=160,color='#a5bac2',attrs='')=>el(`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${attrs}>${xml(s)}</text>`);
const group=(id,fn)=>{el(`<g data-region="${id}">`);fn();el('</g>');};
const deck=(x,y,w,h=64)=>{rect(x,y,w,h,'url(#steel)');line(x,y,x+w,y,'#ced8d0',16);for(let xx=x+44;xx<x+w;xx+=260)rect(xx,y+30,14,14,'#89a1a7');};
const column=(x,top,h,w=88)=>{rect(x,top,w,h,'#193745');for(let y=top;y<top+h-180;y+=240){line(x,y,x+w,y+180,'#35505a',16);line(x+w,y,x,y+180,'#35505a',16);}};
const stairs=(x1,y1,x2,y2,active=true)=>{const col=active?'#aebcb6':'#a3815c';line(x1,y1+22,x2,y2+22,'#284650',36);line(x1,y1-84,x2,y2-84,col,13);const n=Math.ceil(Math.abs(x2-x1)/46);for(let i=0;i<=n;i++){const x=x1+(x2-x1)*i/n,y=y1+(y2-y1)*i/n;line(x-25,y,x+25,y,col,12);if(i%5===0)line(x,y+22,x,y-84,col,10);}};
const cargo=(x,bottom,h=256,red=false)=>{const w=h*(red?438/233:450/234);rect(x,bottom-h,w,h,red?'url(#redbox)':'url(#bluebox)','stroke="#35515e" stroke-width="12"');line(x,bottom-h,x+w,bottom-h,'#94a6a8',12);rect(x+24,bottom-h+28,54,15,red?'#ad8677':'#8eafb9');for(const dx of [12,w-30]){rect(x+dx,bottom-h+12,20,20,'#7b9196');rect(x+dx,bottom-30,20,20,'#7b9196');}return w;};
const pipe=(x1,y,x2)=>{line(x1,y+10,x2,y+10,'#050e18',64);line(x1,y,x2,y,'#28454f',40);line(x1,y-12,x2,y-12,'#536a6e',9);for(let x=x1;x<x2;x+=480)line(x,y-40,x,y+40,'#667d80',18);};
const consoleBox=(id,x,y,color='#d0b27a')=>{rect(x-16,y-144,144,154,'#142f3d','stroke="#759099" stroke-width="8"');rect(x,y-127,110,52,color);text(id,x+32,y-80,60,'#10232e');line(x+54,y-48,x+78,y-78,'#b3c5be',13);};
const human=(x,feet)=>{el(`<circle cx="${x}" cy="${feet-54}" r="7" fill="#e2eadc"/>`);line(x,feet-46,x,feet-20,'#e2eadc',10);line(x,feet-20,x-12,feet,'#e2eadc',8);line(x,feet-20,x+12,feet,'#e2eadc',8);};
const crane=(x,top,w,loadX,loadBottom)=>{column(x,top,F.G-top,104);column(x+w-104,top,F.G-top,104);deck(x,top,w,130);text('MSP / HEAVY LIFT',x+200,top+87,72,'#8ca5ac');for(const cx of [loadX+44,loadX+440])line(cx,top+130,cx,loadBottom-370,'#77928e',13);deck(loadX-35,loadBottom-370,570,44);rect(loadX,loadBottom-304,493,256,'url(#yellowbox)','stroke="#94723e" stroke-width="15"');line(loadX,loadBottom-304,loadX+493,loadBottom-304,'#d9bf7d',15);path(`M${loadX-10} ${loadBottom-325}v55h40 M${loadX+503} ${loadBottom-325}v55h-40`,'#ad8b47',20);};
el(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-520 -1000 33808 9860" role="img" aria-labelledby="title desc"><title id="title">Morningstar Port 全图结构提案 v2</title><desc id="desc">整个顶层为断桥。左塔两套电梯，Cargo 单向通西地下，右塔电梯通东地下，两地下隔开；扩大的干船坞与高位三炮楼。此图尚未做运行时通行验证。</desc><defs>
 <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#516975"/><stop offset=".2" stop-color="#2d4957"/><stop offset="1" stop-color="#142d3c"/></linearGradient>
 <pattern id="wall" width="384" height="256" patternUnits="userSpaceOnUse"><rect width="384" height="256" fill="#0b202d"/><rect x="8" y="8" width="368" height="240" rx="3" fill="#102a36" stroke="#203a44" stroke-width="5"/><circle cx="27" cy="29" r="4" fill="#3b535b"/></pattern>
 <pattern id="bluebox" width="42" height="256" patternUnits="userSpaceOnUse"><rect width="42" height="256" fill="#234656"/><rect x="8" width="23" height="256" fill="#30596b"/><rect x="9" width="4" height="256" fill="#466979"/></pattern>
 <pattern id="redbox" width="42" height="256" patternUnits="userSpaceOnUse"><rect width="42" height="256" fill="#623d3c"/><rect x="8" width="23" height="256" fill="#81514a"/><rect x="9" width="4" height="256" fill="#99665a"/></pattern>
 <pattern id="yellowbox" width="42" height="256" patternUnits="userSpaceOnUse"><rect width="42" height="256" fill="#765a30"/><rect x="8" width="23" height="256" fill="#b88d43"/><rect x="9" width="4" height="256" fill="#cfa853"/></pattern>
 <pattern id="cut" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="120" height="120" fill="#be705522"/><rect width="32" height="120" fill="#d7886588"/></pattern>
 <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0 0L6 3L0 6" fill="none" stroke="#76cfc0" stroke-width="1.3"/></marker>
 </defs><g font-family="Segoe UI,Microsoft YaHei,sans-serif">`);
rect(-600,-1050,34100,10000,'#061621');
for(let x=3100;x<29900;x+=1500){rect(x,2500+(x%3)*220,130,3772,'#0b2635');line(x,2800,x+1050,2800,'#123342',70);line(x,2870,x+950,3700,'#102e3c',36);}
for(const y of [F.G,F.B1,F.B2])line(0,y,32768,y,'#2c4953',8,'stroke-dasharray="80 100"');
group('west',()=>{
 rect(160,128,3072,6144,'url(#wall)');for(const x of [160,920,2360,3136])column(x,128,6144,96);
 rect(400,2340,480,F.G-2340,'#061925');for(const x of [414,864])line(x,2340,x,F.G,'#5b7883',22);
 for(const [f,y] of Object.entries(F).filter(([f])=>!['T','B1','B2'].includes(f))){deck(880,y,2352);text(f,965,y-115,180,'#b4c9ce');rect(960,y-85,64,64,'#c2ac72');pipe(1230,y-440,2970);if(f!=='G')rect(2450,y-360,440,205,'#1a3543','stroke="#3b5660" stroke-width="12"');}
 const ordinary=['G','1F','2F','3F','4F','5F'];for(let i=0;i<5;i++){const y=F[ordinary[i]],next=F[ordinary[i+1]],mid=(y+next)/2;stairs(1100,y,1820,mid);deck(1780,mid,200,30);stairs(1900,mid,1180,next);}
 deck(400,F['5F'],480,32);rect(430,F['5F']-350,400,350,'#435969','stroke="#e0bd78" stroke-width="20"');line(630,2210,630,2560,'#dfc999',12);rect(476,2260,90,155,'#163344');rect(692,2260,90,155,'#163344');
 for(const f of ['G','1F','2F','3F','4F','5F']){line(880,F[f],1040,F[f],'#e0bd78',22);text(f,440,F[f]-75,95,'#dfc999');}
 text('① 普通电梯 G–5F',380,1950,150,'#e4c98b');path('M720 2000V2150','#e4c98b',16);text('地下无停靠',360,6510,95,'#bb9a71');
 rect(2770,128,300,F['5F']-128,'#061b28','stroke="#b59960" stroke-width="22"');line(2810,128,2810,F['5F'],'#d2b47f',14);line(3030,128,3030,F['5F'],'#d2b47f',14);rect(2790,1040,260,340,'#435969','stroke="#e0bd78" stroke-width="20"');line(2920,1040,2920,1380,'#e0bd78',12);deck(2760,1380,320,28);
 text('② 5F↔顶层断桥',420,650,155,'#e4c98b');path('M1860 680H2580L2780 1080','#e4c98b',14);text('需 G · 轿厢 / 导轨',430,890,105,'#a9b8b7');
 consoleBox('G',2280,F.G);human(2130,F.G);
 path('M3270 4830H4450','#76cfc0',18,'stroke-dasharray="65 50" marker-end="url(#arrow)"');deck(3570,F['2F'],270,32);line(3232,F['2F']-160,4750,F['2F']-160,'#416472',20);
});
group('cargo',()=>{
 for(let x=3350;x<11000;x+=900){rect(x,3700,800,2572,'#0a2331');for(let y=3880;y<6200;y+=100)line(x+40,y,x+750,y,'#173746',12);}
 for(const [x,counts] of [[3440,[1,2,3,4,5]],[6030,[4,3,2,3,4]],[8620,[1,2,3,4]]])counts.forEach((n,i)=>{for(let j=0;j<n;j++)cargo(x+i*512,F.G-j*256,256,(i+j)%3===1);});
 for(const [x,y,w] of [[3420,5536,900],[4320,4768,1050],[5250,4224,750],[6170,5056,1050],[7350,4576,900],[8570,5536,900],[9560,4800,900],[10180,4128,720]]){column(x+40,y,F.G-y,74);deck(x,y,w);cargo(x+60,y,224,(x+y)%3===0);}
 crane(4880,3560,1760,5520,4570);crane(7560,3104,2270,8250,4190);crane(9710,3760,1320,9950,5130);
 for(const [x,y] of [[4580,4864],[6620,4384],[7220,4000],[10150,3456]])deck(x,y,540,48);
 deck(3232,F.G,7712,88);human(4460,4768);human(8090,3104);human(8840,4190-370);
});
group('dock',()=>{
 // Deep dry dock and a cutaway vessel, with underground gallery below a sealed slab.
 rect(12300,5900,8820,1012,'#091e2a');deck(11264,F.G,1350,100);deck(21020,F.G,996,100);deck(12500,6848,8450,128);
 for(const [x,y,w] of [[11880,6464,780],[12400,6656,580],[20280,6624,720],[20900,6400,590]])deck(x,y,w,64);
 stairs(11550,F.G,12200,6464);stairs(12200,6464,12800,6656);stairs(12800,6656,13300,6848);stairs(20100,6848,20800,6624);stairs(20800,6624,21600,F.G);
 el('<path d="M12900 5360L13680 5710H19600L20450 5260L20900 5320L20520 6430L19900 6670H14080L13320 6250Z" fill="#193443" stroke="#66838c" stroke-width="32"/>');
 for(const x of [14100,15700,17700,19500]){rect(x,6690,430,158,'#51616a');line(x+40,6670,x+390,6670,'#acb7ad',24);}
 // Three ship levels, staggered openings, exposed transverse ribs.
 rect(13720,5460,6380,1040,'#0b2430');for(let x=13800;x<20100;x+=700){line(x,5480,x,6470,'#385867',35);path(`M${x-190} 5490H${x}V6400l180 90`,'#536d78',15);}
 for(const [x,y,w] of [[13320,5408,3100],[17040,5408,3630],[13680,5888,1940],[16200,5888,4150],[13960,6432,2570],[17600,6432,2500]])deck(x,y,w,55);
 stairs(14350,6432,15100,5888);stairs(17050,5888,17800,5408);stairs(19500,5408,20200,5888);stairs(20100,5888,19250,6432);
 rect(18960,4290,1500,1118,'url(#wall)','stroke="#647c85" stroke-width="28"');for(const y of [4660,5020])deck(18840,y,1720,48);for(let x=19050;x<20350;x+=290)rect(x,4380,200,160,'#729da4');
 line(19600,4290,19600,3790,'#7f9599',26);line(19300,3970,19950,3970,'#7f9599',24);
 // Landmark engine in the open hull, rather than more stacks of boxes.
 rect(16600,5950,1540,482,'#53646b','stroke="#8d9b99" stroke-width="20"');for(let x=16700;x<18000;x+=220)rect(x,5740,150,400,'#45626e','stroke="#718790" stroke-width="15"');el('<circle cx="16600" cy="6190" r="340" fill="#263f4b" stroke="#a6b4b1" stroke-width="35"/><circle cx="16600" cy="6190" r="130" fill="#102b3a" stroke="#758c94" stroke-width="25"/>');
 // Portal crane spanning almost the entire ship, with a suspended engine module.
 column(12800,3200,3072,180);column(20780,3200,3072,180);deck(12680,3200,8500,150);deck(12800,4512,980,64);deck(20020,4512,980,64);deck(14600,4048,1100,64);
 for(const x of [15900,17400])line(x,3350,x,4310,'#c0a77a',20);deck(15770,4310,1760,56);rect(15860,4390,1580,620,'#6f704f','stroke="#c1ab75" stroke-width="24"');for(let x=15980;x<17400;x+=230)rect(x,4450,120,370,'#495653');
 // Folding access bridges, and a ship hatch. These mechanisms are proposals.
 stairs(12100,F.G,13400,5408);stairs(20400,5408,21700,F.G);line(16450,5408,16850,5050,'#d7b977',40);el('<circle cx="16450" cy="5408" r="45" fill="#d7b977"/>');
 for(const [x,y] of [[11440,F.G],[14300,5408],[17900,5408]])cargo(x,y,224,x%3===0);
 text('跨坞门吊 / 发动机模块',14420,2880,180,'#bed0cd');text('船内三层 · 主机舱',14500,5230,140,'#b3c9cd');text('干式船坞 · 龙骨支墩',15180,6810,120,'#a1bdc6');
 human(14750,3200);human(18400,5408);human(15500,6432);human(18000,6848);
});
group('defense',()=>{
 const towers=[[1,22256,D['4F']],[2,24616,D['5F']],[3,27096,D['4F']]];
 for(const [i,x,y] of towers){
  rect(x,y,1960,F.G-y,'url(#wall)');
  // Ground floor is an open passage with an immediately visible first stair.
  rect(x+120,F.G-560,1720,560,'#061925');
  for(const xx of [x+20,x+1810])column(xx,y,F.G-y,100);
  deck(x-80,y,2120,100);
  const levels=[D.G,D['1F'],D['2F'],D['3F'],D['4F'],...(i===2?[D['5F']]:[])];
  for(let j=0;j<levels.length-1;j++){
   const low=levels[j],high=levels[j+1];
   deck(x+120,low,1640,48);
   stairs(j%2?x+1580:x+280,low,j%2?x+280:x+1580,high);
  }
  // Separate painted shapes preview the stationary base and articulated cannon.
  rect(x+720,y-130,300,130,'#455c65');
  el(`<g data-turret="D${i}" data-pivot="${x+870},${y-300}">`);
  el(`<path d="M${x+485} ${y-220}l150-245h570l130 245z" fill="#637780" stroke="#96a8a8" stroke-width="18"/>`);
  line(x+770,y-380,x+110,y-650,'#213e4b',110);line(x+770,y-406,x+110,y-676,'#7e9397',16);
  el('</g>');rect(x+1000,y-280,90,70,i===2?'#a4d4b9':'#4a5c60');
  text('D'+i,x+1420,y-135,175,i===2?'#a4d4b9':'#738f9a');
  human(x+190,F.G);text('地面开放入口',x+560,F.G-130,100,'#a5c6c3');
 }
 deck(22016,F.G,7360,88);
 for(const yy of [D['2F'],D['4F']]){
  // Bridges continue onto the landing floors, rather than ending at a solid facade.
  deck(24140,yy,630,48);deck(26500,yy,750,48);
  for(const [xx,ww] of [[24140,630],[26500,750]]){line(xx,yy-90,xx+ww,yy-90,'#aa976d',12);}
 }
 human(24750,D['5F']);text('4F',22360,D['4F']-180,130);text('5F',24730,D['5F']-180,130);text('4F',27240,D['4F']-180,130);
 path('M28800 556h160M28880 556V1820M28800 1820h160','#c1b086',15);text('净空 ≥1264',27300,1188,135,'#c1b086');text('约 5 个箱高',27300,1385,105,'#91a5aa');
});

group('east',()=>{
 el('<g transform="translate(4096 0)">');
 rect(25280,128,3072,6144,'url(#wall)');for(const x of [25300,26650,28240])column(x,128,6144,100);
 const floors=[F.G,5568,4800,4064,3296,2560,1792,1024];
 for(let i=0;i<floors.length;i++){const y=floors[i];deck(25400,y,i%2?1900:2850,70);if(i<floors.length-1){const x=i%2?27100:25500;stairs(x,y,x+(i%2?-1000:1000),floors[i+1]);}if(i<7){deck(i%2?28000:25040,y-352,500,54);rect(27050,y-400,710,285,'#0a1e2a','stroke="#34505d" stroke-width="18"');}}
 rect(27760,2650,230,2600,'#0a1b28','stroke="#607c83" stroke-width="18"');deck(27640,3740,480,45);line(27870,2670,27870,5200,'#809892',15);rect(27780,4800,170,340,'#705f42');
 for(const [x,y] of [[25920,5280],[27100,3400],[25820,1570]]){line(x,y,x+380,y,'#ab9360',38);line(x,y,x+270,y-250,'#657c7f',16);}
 for(const [x,h] of [[26000,390],[27000,800],[27900,530]]){line(x,128,x,128-h,'#8ca3a6',25);line(x-180,100-h/2,x+180,100-h/2,'#617e86',20);}
 stairs(25500,1024,26600,128);human(28070,4800-352);el('</g>');
});
group('bridge',()=>{
 const sections=[[160,3232,128],[3232,5184,128],[5510,8470,320],[8830,12590,192],[12960,17140,480],[17500,21140,288],[21500,25596,128],[25956,29376,128],[29376,32448,128]];
 for(const [x,end,y] of sections){for(let xx=x;xx<end-200;xx+=480){line(xx,y+64,xx+460,y+310,'#496570',45);line(xx+460,y+64,xx,y+310,'#496570',45);}deck(x,y,end-x,95);line(x,y+330,end,y+330,'#75909a',40);}
 for(const [x,y,w] of [[4640,880,1580],[7820,1056,1700],[12040,1080,1560],[13500,1392,1260],[14590,1136,1280],[16400,1040,1900],[20700,512,1900],[24900,512,1900]]){deck(x,y,w,44);for(const cx of [x+80,x+w-80])line(cx,Math.max(330,y-670),cx,y,'#314e5c',16);}
 rect(13600,450,1500,420,'url(#cut)','stroke="#d68b6c" stroke-width="14" stroke-dasharray="60 40"');human(10600,192);human(22800,128);
 path('M160 -550v-180H32448v180','#86b9c9',18);text('BROKEN BRIDGE / 整个顶层，包含两塔顶部落点',9900,-460,230,'#b9d3d8');
});
group('under',()=>{
 rect(160,F.G+104,10784,1768,'url(#wall)');rect(11384,6976,10632,1216,'url(#wall)');rect(22016,F.G+104,10432,1768,'url(#wall)');
 // Ground above the west system; the central dry dock has its own lower sealed floor.
 deck(160,F.G,10784,104);deck(22016,F.G,9634,104);deck(32090,F.G,358,104);
 rect(1760,F.G,450,104,'#9c7850','stroke="#d7b27b" stroke-width="15"');
 deck(960,F.B1,9984,56);deck(160,F.B2,10784,80);
 stairs(2320,F.B2,1040,F.B1);stairs(1880,F.B1,2600,6656,false);stairs(2600,6656,1880,F.G,false);
 consoleBox('A',1950,F.B2);consoleBox('B',10624,F.B1,'#81c2ba');
 for(const [x,y,n] of [[2970,F.B2,2],[3420,F.B2,1],[4850,F.B1,2],[6470,F.B1,1],[8420,F.B2,2]])for(let i=0;i<n;i++)cargo(x,y-i*176,176,i%2===1);
 for(const y of [F.B1-490,F.B2-410])pipe(1000,y,10460);
 for(const x of [4200,7060,8960]){rect(x,F.B1-650,490,210,'#183744','stroke="#45616a" stroke-width="12"');rect(x+70,F.B2-430,640,190,'#142f3d');}
 // One-way service chute: a physical flap, smooth walls, west-facing B2 outlet.
 rect(10944,F.G,320,F.B2-F.G,'#071a25','stroke="#9c8253" stroke-width="22"');line(10944,F.G+80,11175,F.G+220,'#d6b274',36);for(let y=6640;y<7580;y+=310)path(`M11000 ${y}l105 85 105-85`,'#d3a767',20);rect(10844,7620,420,188,'#071a25');deck(10800,F.B2,464,80);
 rect(11264,F.G,120,1920,'#53616a','stroke="#b5a279" stroke-width="18"');for(let y=F.G+150;y<8060;y+=230)line(11276,y,11370,y+100,'#9f8b66',22);
 text('单向下行',9950,6610,130,'#d4b579');text('封闭隔墙',11450,7250,130,'#d4b579');text('西 B2 ←',10280,8010,135,'#d4b579');
 // East underground stops at the RIGHT face of the chute, never links to the west.
 deck(11384,6976,10632,64); // sealed roof beneath the deep dock
 // The height-changing joint is a full solid wall, not a surface entrance.
 rect(21880,F.G,136,768,'url(#steel)','stroke="#a8bab8" stroke-width="12"');for(let y=F.G+60;y<7010;y+=180)rect(21910,y,70,100,'#5f777e','stroke="#93a8a7" stroke-width="8"');
 for(const [x,y,w] of [[11384,7616,1780],[13640,7936,1900],[16080,7648,2320],[19000,7904,1760],[21120,7808,9720]])deck(x,y,w,64);
 for(const r of [[12900,7616,13900,7936],[15280,7936,16320,7648],[18100,7648,19300,7904],[20500,7904,21360,7808]])stairs(...r);
 for(const [x,y] of [[14350,7410],[17300,7140],[20000,7370]]){pipe(x-400,y-200,x+440);rect(x-240,y,510,450,'#1d3b47','stroke="#54737b" stroke-width="20"');el(`<circle cx="${x}" cy="${y+215}" r="145" fill="#08202d" stroke="#70888b" stroke-width="22"/>`);}
 // Three connected functional rooms. All reach the continuous lower corridor.
 pipe(22250,6560,25150);for(const x of [22600,23700]){rect(x-260,6780,610,700,'#25434e','stroke="#5d7980" stroke-width="24"');el(`<ellipse cx="${x+45}" cy="6780" rx="305" ry="130" fill="#2e4c57" stroke="#5d7980" stroke-width="20"/>`);deck(x-340,7510,770,120);pipe(x+350,7150,x+640);}
 path('M23280 7180v390h620','#6f9294',60);path('M23910 7570h210','#b8c9bd',28,'stroke-dasharray="45 35"');cargo(24200,F.B2,256,true);text('蒸汽机房 · 推箱挡主流',22280,6480,110,'#c3b785');
 deck(25800,7104,1700,52);stairs(24980,F.B2,25950,7104);stairs(27320,7104,28300,F.B2);for(const [x,h] of [[25800,224],[26310,256],[26900,224]])cargo(x,F.B2,h,x===26310);text('推箱通道 / 上层绕行',25500,6610,110,'#c3b785');
 for(const x of [29300,30250]){el(`<circle cx="${x}" cy="7000" r="330" fill="#091f2c" stroke="#536f79" stroke-width="36"/>`);for(let k=0;k<4;k++){const a=k*Math.PI/2;line(x+Math.cos(a)*80,7000+Math.sin(a)*80,x+Math.cos(a+.5)*260,7000+Math.sin(a+.5)*260,'#45636b',90);}}
 pipe(28600,6550,31300);deck(29180,7424,1330,48);stairs(28400,F.B2,29450,7424);stairs(30380,7424,31450,F.B2);deck(30840,F.B2,1610,64);text('风机回廊 / 电梯到达',28900,6480,110,'#c3b785');
 for(const [x,y] of [[11950,7616],[16090,7648],[19800,7904]])cargo(x,y,224,x%3===0);human(24800,F.B2);human(26900,7104);human(29800,7424);
 // Right tower basement elevator: independent of the left ordinary and roof lifts.
 rect(31650,F.G-410,440,F.B2-F.G+410,'#071b27','stroke="#75b4c3" stroke-width="24"');for(const x of [31685,32055])line(x,F.G-350,x,F.B2,'#8db0b6',18);rect(31700,F.B2-340,340,340,'#3a5765','stroke="#d6c18d" stroke-width="18"');line(31870,F.B2-340,31870,F.B2,'#d6c18d',12);deck(31640,F.G,460,30);deck(31640,F.B2,460,48);
 text('③ 右塔地下电梯',29100,6590,145,'#a6d0d6');text('G ↔ B2',30600,6800,130,'#a6d0d6');path('M31300 6760H31520L31670 7040','#a6d0d6',16);
 text('B1',310,F.B1-150,180,'#a5b9be');text('B2',310,F.B2-150,180,'#a5b9be');human(9770,F.B1);human(31600,F.B2);
});
// Global labels and optional path overlay are separate from the artwork layers.
const labels=[['左塔 / WEST',450,1680],['CARGO / 箱堆与吊机',4200,2450],['CENTRAL DOCK / 巨轮检修坞',14000,2480],['DEFENSE / 高位炮楼',23900,1700],['右塔 / EAST',29500,1680],['西地下 / 单向进入 → A / B → 楼梯返回 G',1600,8500],['东地下 / 右塔电梯进出；向左至管道右侧封闭端',15400,8500]];
el('<g class="map-labels">');for(const [s,x,y] of labels)text(s,x,y,205,'#adc8cf');el('</g>');
el('<g id="route-overlay" stroke-linejoin="round" stroke-linecap="round" opacity=".88">');
const route=(d)=>path(d,'#76cfc0',28,'stroke-dasharray="75 60" marker-end="url(#arrow)"');
route('M2700 6190H3300L4020 5340L4750 4610L5590 4010L6540 4950L7360 4320L8330 2990L9460 5260L10500 5710');
route('M11700 6130L13500 5290H16000L17700 5780L19300 5290L21600 6130');
route('M13050 6730H20000L21600 6130');route('M22500 6170L23500 5520L22500 4870L23500 4170L22500 3210');route('M24400 3970H26500L27900 2960');
route('M11110 6280V7710H2500L1200 6960H10470');path('M10470 6810H2500L2620 6610L1940 6250','#d8b67a',28,'stroke-dasharray="70 65"');
route('M31870 6170V7670H28300L27350 6990H25950L25000 7670H21700L20200 7780L17400 7520L14500 7810L12000 7500');
route('M12460 920L13800 1230L15160 990L16630 900');
el('</g><g id="region-focus" pointer-events="none"></g></g></svg>');
fs.writeFileSync(out+'Full-port-layout-v2.svg',parts.join('\n'));
console.log('Full port study v2: 7 regions, 32768 × 8192, separate west/east basements, enlarged dock, explicit elevators.');

