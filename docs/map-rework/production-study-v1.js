import {initEngineStudy} from './engine-heat-study.js';
import {initTurretStudy} from './turret-rig-v2.js';
const $=id=>document.getElementById(id),root='../../assets/images/rework/production-study-v1/';
const packsMeta={
 basement:['Basement','砖墙、旧墙、零散杂物；不是精密钢结构母版','局部背墙参考'],
 sewerage:['Sewerage','排水管、格栅和潮湿墙体；动画主要为道具','地下小件候选'],
 doors:['Doors and Portals','8 张门动画条、4 张传送门条；确有电梯、门、导轨分件','门动作与拆件参考'],
 energy:['Energy Sources','抽油机、油罐、风机等设施；并非指定的船用巨型主机','背景设备候选'],
 dump:['Dump','土石地形与废料小件；不能作为炮楼或船体主体','少量废料候选'],
 city:['City Backgrounds','4 套城市、明暗版本及分层文件','远景候选'],
 station:['Space Station','实际为太空外景、星球和空间站，非船舱内墙','本地图排除']
};
let manifest,inventory,scene='dock',kit='steel',page=0,tab='closeups',atlasMode=false;
let doorOpen=false,damaged=false,exploded=false,doorAmount=0,lastTime=0;
const textures={};
const sceneMeta={dock:['Dock-closeup-study-v2.png','巨轮三层剖面、上方门吊、船内主机与坞底回路。重点检查船体尺度、连续落点、前沿与后方管路的区别。'],defense:['Defense-cluster-study-v5.png','三座联排炮楼高于 Cargo/Dock 设施，炮管与顶层 Broken Bridge 之间留出大片高空。每座地面开放，塔间两层桥相连，中塔较高。图稿仍有梯段与平台接缝需要校准；准确层高与通路以旁边的结构图为准。此图旧炮型未通过，低支架待替换；外伸俯射与火控劫持请看炮塔分件页。'],structure:['Full-port-layout-v2.svg','精确结构约束：三座炮楼均有地面入口、连续折返梯；2F 与 4F 跨塔桥相连。此图规定空间连接，不替代真实碰撞与跳跃验收。']};
function fail(e){$('error').textContent=e.message||String(e);}
function image(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('图片未载入：'+url));im.src=url;});}
function chooseTab(id){tab=id;for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===id));for(const id2 of ['closeups','parts','assembly','turret','engine','library'])$(id2).hidden=id2!==id;}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>chooseTab(b.dataset.tab);
function showScene(id){scene=id;$('scene-img').src=sceneMeta[id][0];$('scene-img').alt=sceneMeta[id][1];$('scene-note').textContent=sceneMeta[id][1];$('zoom').value=100;zoomScene();for(const b of document.querySelectorAll('[data-scene]'))b.setAttribute('aria-pressed',String(b.dataset.scene===id));}
function zoomScene(){const z=Number($('zoom').value)/100,v=$('scene-view'),im=$('scene-img');v.className='viewer'+(scene==='defense'?' portrait':'')+(z>1?' zoomed':'');im.style.width=z>1?`${im.naturalWidth*z}px`:'';im.style.height=z>1?'auto':'';}
for(const b of document.querySelectorAll('[data-scene]'))b.onclick=()=>showScene(b.dataset.scene);
$('zoom').oninput=zoomScene;$('fit').onclick=()=>{$('zoom').value=100;zoomScene();};$('scene-img').onerror=()=>fail(new Error('近景图片未载入'));$('scene-img').onload=zoomScene;

function partDraw(c,id,x,y,scale=1){const p=manifest.parts[id],im=textures[p.atlas],r=p.rect;c.save();c.translate(x,y);c.scale(scale,scale);if(p.polygon){c.beginPath();for(let i=0;i<p.polygon.length;i++){const q=p.polygon[i];c[i?'lineTo':'moveTo'](q[0]-r[0],q[1]-r[1]);}c.closePath();c.clip();}c.drawImage(im,r[0],r[1],r[2],r[3],0,0,r[2],r[3]);c.restore();}
function showParts(){const group=manifest.kits[kit];$('kit-note').textContent=group.note;$('part-grid').replaceChildren();$('atlas-img').src=root+manifest.atlases[group.atlas];for(const id of group.parts){const p=manifest.parts[id],article=document.createElement('article');article.className='tile';const c=document.createElement('canvas');c.width=450;c.height=300;const cx=c.getContext('2d');cx.fillStyle='#102330';cx.fillRect(0,0,450,300);const s=Math.min(420/p.rect[2],265/p.rect[3]);partDraw(cx,id,(450-p.rect[2]*s)/2,(300-p.rect[3]*s)/2,s);const title=document.createElement('div');title.textContent=p.name;const note=document.createElement('small');note.textContent=p.note;article.append(c,title,note);$('part-grid').append(article);} $('part-grid').hidden=atlasMode;$('atlas-view').hidden=!atlasMode;$('atlas-toggle').setAttribute('aria-pressed',String(atlasMode));}
$('kit').onchange=()=>{kit=$('kit').value;showParts();};$('atlas-toggle').onclick=()=>{atlasMode=!atlasMode;showParts();};

function populatePacks(){for(const pack of inventory.packs){const [name,use,status]=packsMeta[pack.id],tr=document.createElement('tr');for(const v of [name,String(pack.png),use,status]){const td=document.createElement('td');td.textContent=v;tr.append(td);}$('pack-summary').append(tr);const o=document.createElement('option');o.value=pack.id;o.textContent=`${name} · ${pack.png} PNG`;$('pack').append(o);}showSource();}
function showSource(){const pack=inventory.packs.find(p=>p.id===$('pack').value);if(!pack)return;const list=pack.images.filter(i=>!$('only-large').checked||i.width>=180||i.height>=150),pages=Math.max(1,Math.ceil(list.length/24));page=Math.max(0,Math.min(page,pages-1));$('source-grid').replaceChildren();$('pack-note').textContent=packsMeta[pack.id][1];for(const im of list.slice(page*24,page*24+24)){const art=document.createElement('article');art.className='tile';const pic=document.createElement('img');pic.src='../../'+im.path;pic.loading='lazy';pic.alt=im.path.split('/original/')[1];const link=document.createElement('a');link.href=pic.src;link.target='_blank';link.rel='noopener';link.textContent=pic.alt;const size=document.createElement('small');size.textContent=`${im.width} × ${im.height}`;art.append(pic,link,size);$('source-grid').append(art);}$('page-label').textContent=`${page+1} / ${pages} 页 · ${list.length} 张`;$('prev').disabled=page===0;$('next').disabled=page===pages-1;}
$('pack').onchange=$('only-large').onchange=()=>{page=0;showSource();};$('prev').onclick=()=>{page--;showSource();};$('next').onclick=()=>{page++;showSource();};

function span(c,x,y,w,h){const p=manifest.parts.beam,r=p.rect,im=textures[p.atlas],scale=h/r[3],cap=65,cw=cap*scale,mid=r[2]-2*cap;c.drawImage(im,r[0],r[1],cap,r[3],x,y,cw,h);let dx=x+cw,remain=w-2*cw;while(remain>0){const tw=Math.min(remain,mid*scale);c.drawImage(im,r[0]+cap,r[1],tw/scale,r[3],dx,y,tw,h);remain-=tw;dx+=tw;}c.drawImage(im,r[0]+r[2]-cap,r[1],cap,r[3],x+w-cw,y,cw,h);}
function person(c,x,feet){const im=textures.person;if(!im)return;c.save();c.imageSmoothingEnabled=false;const fw=128,fh=128,s=.92;c.drawImage(im,0,0,fw,fh,x-fw*s/2,feet-fh*s+17,fw*s,fh*s);c.restore();}
function drawAssembly(t){requestAnimationFrame(drawAssembly);const dt=Math.min(.04,Math.max(0,(t-lastTime)/1000));lastTime=t;if(!manifest||tab!=='assembly')return;doorAmount+=(Number(doorOpen)-doorAmount)*Math.min(1,dt*5);const c=$('assembly-canvas').getContext('2d');c.clearRect(0,0,2200,1100);const grad=c.createLinearGradient(0,0,0,1100);grad.addColorStop(0,'#102d3d');grad.addColorStop(1,'#071621');c.fillStyle=grad;c.fillRect(0,0,2200,1100);
 c.strokeStyle='#244151';c.lineWidth=2;for(let x=0;x<2200;x+=190){c.beginPath();c.moveTo(x,80);c.lineTo(x,970);c.stroke();}c.fillStyle='#446272';c.font='18px sans-serif';c.fillText('材料与层次拼装 · 无地图跑动',55,58);
 const sep=exploded?65:0;
 if($('rear').checked){c.save();c.filter='brightness(.60)';partDraw(c,'column',100,710,.61);partDraw(c,'column',860,710,.61);partDraw(c,'truss',160,653-sep,1.05);c.restore();}
 if($('cargo-layer').checked){c.save();c.filter='brightness(.78)';const h=256;for(const [id,x,b] of [[damaged?'boxDamaged':'boxBlue',110,650-sep],['boxRed',640,650-sep],['boxYellow',480,960]]){const p=manifest.parts[id];partDraw(c,id,x,b-h,h/p.rect[3]);}c.restore();}
 if($('front').checked){span(c,45,958+sep,2050,88);span(c,75,648+sep,1080,72);}
 // Stair geometry is rendered at a uniform scale; the source cutout carries its actual treads.
 partDraw(c,'stairFlight',1065,639.9,.5074);
 if($('front').checked)span(c,1480,648+sep,560,72);
 const ex=1570,ey=375-sep,sc=.72;partDraw(c,'rail',1700,100,.72);partDraw(c,'cabin',ex,ey,sc);partDraw(c,'hoist',1530,ey-135,sc);
 if($('scale-person').checked){person(c,385,646-sep);person(c,1260,955);person(c,1770,ey+229);}
 // Four narrow leaves share a clipping aperture; no nonuniform stretching of the door art.
 c.save();c.beginPath();c.rect(ex+36,ey+35,338,207);c.clip();for(let side=0;side<2;side++){for(let i=0;i<2;i++){const sgn=side?1:-1;const x=ex+side*169+i*92+12+sgn*doorAmount*205;partDraw(c,side?'doorRight':'doorLeft',x,ey+29,.66);}}c.restore();if($('front').checked)partDraw(c,'liftLip',ex-8,ey+235,.66);
 $('assembly-state').textContent=`电梯门${doorOpen?'打开':'关闭'} · 箱体${damaged?'受损':'完好'} · 部件${exploded?'分开':'拼合'}`;
}
$('door').onclick=()=>{doorOpen=!doorOpen;$('door').textContent=doorOpen?'关闭电梯门':'打开电梯门';};$('damage').onclick=()=>damaged=!damaged;$('explode').onclick=()=>{exploded=!exploded;$('explode').textContent=exploded?'恢复拼合':'分开查看部件';};
try{[manifest,inventory]=await Promise.all(['Production-parts-v1.json','Owned-packs-inspection-v1.json'].map(async u=>{const r=await fetch(u);if(!r.ok)throw Error(u+' 未载入');return r.json();}));await Promise.all(Object.entries(manifest.atlases).map(async([id,url])=>textures[id]=await image(root+url)));textures.person=await image('../../assets/images/player/player_idle.png');showScene('dock');showParts();populatePacks();initTurretStudy({manifest,textures,partDraw,active:()=>tab==='turret'});initEngineStudy({manifest,textures,partDraw,active:()=>tab==='engine'});const initial=location.hash.slice(1);if(initial==='defense')showScene('defense');if(['parts','assembly','turret','engine','library'].includes(initial))chooseTab(initial);requestAnimationFrame(drawAssembly);}catch(e){fail(e);}
