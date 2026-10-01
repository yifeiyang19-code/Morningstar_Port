import CargoCraneC1Art from './CargoCraneC1Art.js';
import CargoCraneC2Art from './CargoCraneC2Art.js';
import CargoCraneC3Art from './CargoCraneC3Art.js';
import CargoEastArt from './CargoEastArt.js';
import CargoEastGapArt from './CargoEastGapArt.js';
import CargoWallSampleArt from './CargoWallSampleArt.js';
import CargoSliceArt,{CARGO_UPPER_ART_SCOPE} from './CargoSliceArt.js';
import PartsRenderer from '../port-mechanisms/PartsRenderer.js';
import LiftPresentation from './LiftPresentation.js';
import {CABIN,WORLD} from './FullPortLayout.js';

export const EXTRA_PARTS={
 bow:{atlas:'hull',rect:[12,119,620,524]},stern:{atlas:'hull',rect:[662,130,415,515]},wheelhouse:{atlas:'hull',rect:[1100,18,417,590]},keel:{atlas:'hull',rect:[38,778,944,159]},keelSupport:{atlas:'hull',rect:[1053,668,351,338]},
 wallBay:{atlas:'interior',rect:[47,52,530,474]},pressureTank:{atlas:'interior',rect:[1177,25,339,521]},pipe:{atlas:'interior',rect:[61,602,504,118]},elbow:{atlas:'interior',rect:[58,727,499,224]},safetyRail:{atlas:'interior',rect:[610,765,553,161]},lamp:{atlas:'interior',rect:[1286,565,104,103]},serviceDoor:{atlas:'interior',rect:[1244,670,190,309]},
 fanHousing:{atlas:'fan',rect:[60,24,795,670],pivot:[363,337]},fanRotor:{atlas:'fan',rect:[939,91,537,530],pivot:[269,270]},fanGrille:{atlas:'fan',rect:[1557,74,562,561],pivot:[281,280]},
 clawClosed:{atlas:'claw',rect:[139,142,1267,315]},clawOpen:{atlas:'claw',rect:[91,621,1360,331]},
 rampDeck:{atlas:'ramp',rect:[44,118,1448,132]},rampRail:{atlas:'ramp',rect:[43,459,1290,44]},rampPost:{atlas:'ramp',rect:[1379,288,97,317]},rampJoint:{atlas:'ramp',rect:[848,683,186,236]},
 sampleWall:{atlas:'west-cargo',rect:[25,62,774,552]},samplePortal:{atlas:'west-cargo',rect:[817,37,699,560]},sampleBeam:{atlas:'west-cargo',rect:[33,757,754,155]},sampleColumn:{atlas:'west-cargo',rect:[789,623,230,356]},sampleEquipment:{atlas:'west-cargo',rect:[1080,610,405,360]},
 sampleShaft:{atlas:'west-cargo',rect:[846,668,111,275]},sampleFoot:{atlas:'west-cargo',rect:[789,943,230,36]},sampleCap:{atlas:'west-cargo',rect:[843,624,124,43]},
};
const hit=(a,b)=>a.x+a.w>b.x&&a.x<b.x+b.w&&a.y+a.h>b.y&&a.y<b.y+b.h;
export default class FullPortArt {
 static preload(s){
   LiftPresentation.preload(s);CargoSliceArt.preload(s);CargoCraneC1Art.preload(s);CargoCraneC2Art.preload(s);CargoCraneC3Art.preload(s);CargoEastArt.preload(s);CargoEastGapArt.preload(s);CargoWallSampleArt.preload(s);
   s.load.json('port-production-parts','assets/images/rework/production-study-v1/parts.json');
   for(const [key,file] of Object.entries({steel:'steel-atlas',cargo:'cargo-short-atlas','cargo-long':'cargo-long-atlas',elevator:'elevator-atlas',turret:'turret-atlas','turret-mount':'turret-outrigger-v2',engine:'engine-atlas-v1','engine-buttons':'engine-buttons-v1'}))s.load.image(`production-${key}`,`assets/images/rework/production-study-v1/${file}.png`);
   for(const [key,file] of Object.entries({hull:'hull-kit-v1',interior:'interior-kit-v1',fan:'fan-parts-v1'}))s.load.image(`production-${key}`,`assets/images/rework/full-port/${file}.png`);
   s.load.image('production-ramp','assets/images/rework/full-port/ramp-kit-v2.png');
   s.load.image('production-west-cargo','assets/images/rework/full-port/west-cargo-kit-v2.png');
   s.load.image('production-claw','assets/images/rework/cargo-sample/crane-claw-v5.png');
   s.load.image('full-port-night','assets/images/rework/cargo-sample/night.png');
 }
 constructor(s,data){
   this.s=s;this.d=data;this.reviewGrey=new URLSearchParams(location.search).has('cargoGreybox');this.parts=new PartsRenderer(s);Object.assign(this.parts.parts,EXTRA_PARTS);
   this.chunks=new Map();this.chunkSize=2048;this.nextChunks=0;
   this.sky=s.add.graphics().setDepth(-300);this.sky.fillGradientStyle(0x05334d,0x05334d,0x061926,0x061926).fillRect(-5000,-5000,WORLD.width+10000,WORLD.height+10000);
   const night=s.textures.get('full-port-night').getSourceImage();
   for(let x=0;!this.reviewGrey&&x<WORLD.width;x+=night.width*4)s.add.image(x,1650,'full-port-night').setOrigin(0).setScale(4).setTint(0x547e96).setAlpha(.24).setDepth(-280);
   this.fans=data.fans.map(f=>this.makeFan(f));
   this.cargoSlice=!this.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data):null;
   this.cargoUpper=!this.reviewGrey&&data.cargoMass?new CargoSliceArt(s,data,CARGO_UPPER_ART_SCOPE):null;
   this.cargoC3=!this.reviewGrey&&data.cargoMass?new CargoCraneC3Art(s):null;
   this.cargoEast=!this.reviewGrey&&data.cargoMass?new CargoEastArt(s,data,this.cargoSlice):null;
   this.cargoEastGap=!this.reviewGrey&&data.cargoMass?new CargoEastGapArt(s):null;
   this.cargoWallSample=!this.reviewGrey&&data.cargoMass?new CargoWallSampleArt(s):null;
   this.overviewTexture=this.makeOverview();
   s.events.once('shutdown',()=>{for(const c of this.chunks.values()){c.sprite.destroy();s.textures.remove(c.key);}this.chunks.clear();});
 }
 part(c,id,x,y,scale=1){this.parts.draw(c,id,x,y,scale);}
 makeFan(f){
   const at=(id,depth)=>{const p=this.parts.parts[id];return this.parts.sprite(id,f.x-p.pivot[0]*f.scale,f.y-p.pivot[1]*f.scale,f.scale,depth);};
   const housing=at('fanHousing',-55),rotor=at('fanRotor',-54),grille=at('fanGrille',-53);
   const p=this.parts.parts.fanRotor;rotor.setOrigin(p.pivot[0]/p.rect[2],p.pivot[1]/p.rect[3]).setPosition(f.x,f.y);
   return {...f,housing,rotor,grille};
 }
 wall(c,o,view){
   if(!hit(o,view))return;if(this.reviewGrey){c.fillStyle='#273844';c.fillRect(o.x,o.y,o.w,o.h);return;}c.save();c.beginPath();if(o.poly){o.poly.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x,y));c.closePath();}else c.rect(o.x,o.y,o.w,o.h);c.clip();
   c.fillStyle='#0a2231';c.fillRect(o.x,o.y,o.w,o.h);c.globalAlpha=o.tone;
   const tw=530*.85,th=474*.85;
   const startX=Math.max(0,Math.floor((view.x-o.x)/tw)),startY=Math.max(0,Math.floor((view.y-o.y)/th));
   for(let dx=startX*tw;dx<o.w&&o.x+dx<view.x+view.w;dx+=tw)for(let dy=startY*th;dy<o.h&&o.y+dy<view.y+view.h;dy+=th)this.part(c,'wallBay',o.x+dx,o.y+dy,.85);
   c.restore();
 }
 repeat(c,id,x,y,w,scale,sourceStart=0){
   const width=this.parts.parts[id].rect[2]*scale;
   c.save();c.beginPath();c.rect(x,y,w,this.parts.parts[id].rect[3]*scale);c.clip();
   for(let dx=sourceStart;dx<w;dx+=width)this.part(c,id,x+dx,y,scale);c.restore();
 }
 bounds(o){
   if(o.kind==='part'){const p=this.parts.parts[o.part];return {x:o.x,y:o.y,w:p.rect[2]*o.scale,h:p.rect[3]*o.scale};}
   if(o.kind==='stairs')return {x:Math.min(o.x1,o.x2)-100,y:Math.min(o.y1,o.y2)-150,w:Math.abs(o.x2-o.x1)+200,h:Math.abs(o.y2-o.y1)+280};
   if(o.kind==='label')return {x:o.x,y:o.y-100,w:1600,h:150};
   return {x:o.x-100,y:o.y-100,w:o.w+200,h:o.h+200};
 }
 object(c,o,view){
   if(!this.reviewGrey&&this.d.cargoMass&&['C1','C2','C3'].includes(o.tag))return;
   if(this.s.exporting&&o.kind==='label')return;
   if(!hit(this.bounds(o),view))return;
   if(o.graybox||this.reviewGrey){
     if(o.kind==='label'||o.kind==='part'||o.kind==='pipe')return;
     c.fillStyle=o.fill||(o.kind==='stairs'?'#a6bac4':o.kind==='roomBay'?'#304552':o.kind==='column'||o.kind==='sampleColumn'?'#607783':o.layer>8?'#a6bac4':'#384f5d');
     if(o.kind==='stairs'){c.beginPath();c.moveTo(o.x1,o.y1);c.lineTo(o.x2,o.y2);c.lineTo(o.x2,o.y2+40);c.lineTo(o.x1,o.y1+40);c.closePath();c.fill();}
     else if(o.w&&o.h)c.fillRect(o.x,o.y,o.w,o.h);
     return;
   }

   if(o.kind==='part'){
     if(o.part==='lamp'){const g=c.createRadialGradient(o.x+25,o.y+50,3,o.x+25,o.y+75,160);g.addColorStop(0,'#ffc37427');g.addColorStop(1,'#ffbc5800');c.fillStyle=g;c.fillRect(o.x-140,o.y-50,330,300);}
     this.part(c,o.part,o.x,o.y,o.scale);
   }else if(o.kind==='roomBay'){
     c.save();c.globalAlpha=o.tone??.36;const sc=o.h/552;this.repeat(c,'sampleWall',o.x,o.y,o.w,sc);c.restore();
   }else if(o.kind==='sampleDeck'){
     this.repeat(c,'sampleBeam',o.x,o.y,o.w,o.h/155);
   }else if(o.kind==='sampleColumn'){
     const sc=o.w/160;c.save();c.beginPath();c.rect(o.x-40,o.y,o.w+80,o.h);c.clip();for(let y=o.y;y<o.y+o.h;y+=275*sc)this.part(c,'sampleShaft',o.x+20,y,sc);this.part(c,'sampleFoot',o.x-25,o.y+o.h-36*sc,sc);this.part(c,'sampleCap',o.x+14,o.y,sc);c.restore();
   }else if(o.kind==='samplePortal'){
     this.part(c,'samplePortal',o.x,o.y,o.h/560);
   }else if(o.kind==='deck'){
     this.repeat(c,'beam',o.x,o.y,o.w,o.h/147);
     // Rails sit behind the walking lip and stay slim relative to the player.
     if(o.rail!==false&&!o.name.includes('ground')&&!o.name.includes('floor')&&!o.name.includes('step')&&!o.name.includes('hatch'))this.repeat(c,'safetyRail',o.x,o.y-66,o.w,.36);
   }else if(o.kind==='suspension'){
     c.strokeStyle='#91a5ab';c.lineWidth=7;for(const x of [o.x,o.x+o.w]){c.beginPath();c.moveTo(x,o.y);c.lineTo(x,o.y+o.h);c.stroke();}
     this.repeat(c,'beam',o.x-75,o.y+o.h,o.w+150,.32);
   }else if(o.kind==='column'){
     const sc=o.w/160;c.save();c.beginPath();c.rect(o.x-40,o.y,o.w+80,o.h);c.clip();for(let y=o.y;y<o.y+o.h;y+=275*sc)this.part(c,'sampleShaft',o.x+20,y,sc);this.part(c,'sampleFoot',o.x-25,o.y+o.h-36*sc,sc);this.part(c,'sampleCap',o.x+14,o.y,sc);c.restore();
   }else if(o.kind==='pipe')this.repeat(c,'pipe',o.x,o.y,o.w,.55);
   else if(o.kind==='trussRun')this.repeat(c,'truss',o.x,o.y,o.w,o.h/152);
   else if(o.kind==='keel')this.repeat(c,'keel',o.x,o.y,o.w,o.h/159);
   else if(o.kind==='stairs'){
     // Image-only assembly: the strip rotates rigidly; posts remain vertical. No drawn lines.
     const a=o.x1<o.x2?[o.x1,o.y1]:[o.x2,o.y2],b=o.x1<o.x2?[o.x2,o.y2]:[o.x1,o.y1];
     const length=Math.hypot(b[0]-a[0],b[1]-a[1]),angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
     if(o.rail!==false){const n=Math.ceil((b[0]-a[0])/160);
       for(let i=0;i<=n;i++){const f=i/n;this.part(c,'rampPost',a[0]+(b[0]-a[0])*f-14,a[1]+(b[1]-a[1])*f-96,.30);}
       c.save();c.translate(a[0],a[1]-96);c.rotate(angle);this.repeat(c,'rampRail',0,0,length,.23);c.restore();
     }
     c.save();c.translate(a[0],a[1]);c.rotate(angle);this.repeat(c,'rampDeck',0,0,length,.34);c.restore();
     for(const p of [a,b])this.part(c,'rampJoint',p[0]-12,p[1]+5,.13);
   }else if(o.kind==='label'){c.fillStyle='#94b8c1';c.font=`${o.size}px 'Microsoft YaHei',sans-serif`;c.fillText(o.text,o.x,o.y);}
 }
 render(c,view,layer){
   c.save();if(!this.overviewRendering){this.cargoSlice?.exclude(c,view);this.cargoUpper?.exclude(c,view);this.cargoEast?.exclude(c,view);this.cargoEastGap?.exclude(c,view);}
   if(layer==='back')for(const w of this.d.walls)this.wall(c,w,view);
   for(const o of this.d.art)if((!o.requiresB||this.s.facilities?.returnUnlocked)&&(layer==='back'?o.layer<=8:o.layer>8)){
     c.save();if(this.cargoC3?.replaces(o))this.cargoC3.exclude(c,view);this.object(c,o,view);c.restore();
   }
   c.restore();
   if(layer==='front'&&!this.overviewRendering)this.cargoEast?.drawRamps(c,view);
 }
 makeOverview(includeLive=false){
   const key='full-port-overview';if(this.s.textures.exists(key))this.s.textures.remove(key);
   const t=this.s.textures.createCanvas(key,2560,640),c=t.context,k=2560/WORLD.width;c.fillStyle='#092a40';c.fillRect(0,0,2560,640);c.save();c.scale(k,k);
   this.overviewRendering=true;const v={x:0,y:0,w:WORLD.width,h:WORLD.height};this.render(c,v,'back');
   for(const b of this.d.crates){if(b.graybox){c.fillStyle='#a28d67';c.fillRect(b.x,b.y,b.w,b.h);}else this.part(c,['boxBlue','boxRed','boxYellow'][b.color%3],b.x,b.y,b.h/275);}
   if(includeLive)for(const o of this.s.children.list){const key=o.texture?.key;if(!o.active||!o.visible||!key||!(key.startsWith('port-part-')||key.startsWith('full-turret-')||key.startsWith('cargo-c3-')))continue;c.save();c.translate(o.x,o.y);c.rotate(o.rotation);c.scale(o.scaleX,o.scaleY);c.globalAlpha=o.alpha;c.drawImage(o.texture.getSourceImage(),-o.displayOriginX,-o.displayOriginY);c.restore();}
   this.render(c,v,'front');this.overviewRendering=false;c.restore();t.refresh();return key;
 }
 invalidate(){this.cargoSlice?.rebuild();this.cargoUpper?.rebuild();this.cargoEast?.rebuild();this.cargoEastGap?.rebuild();for(const o of this.chunks.values()){o.sprite.destroy();this.s.textures.remove(o.key);}this.chunks.clear();this.nextChunks=0;}
 update(time){
   for(const f of this.fans){f.rotor.rotation=time*.0008;const visible=this.s.cameras.main.worldView.contains(f.x,f.y);f.housing.visible=f.rotor.visible=f.grille.visible=visible;}
   if(time<this.nextChunks)return;this.nextChunks=time+180;
   const view=this.s.cameras.main.worldView,n=this.chunkSize,needed=new Set();
   for(let ix=Math.max(0,Math.floor(view.x/n));ix<=Math.min(15,Math.floor(view.right/n));ix++)for(let iy=Math.max(0,Math.floor(view.y/n));iy<=Math.min(3,Math.floor(view.bottom/n));iy++)for(const layer of ['back','front']){
     const key=`full-art-${ix}-${iy}-${layer}`;needed.add(key);
     if(this.chunks.has(key))continue;
     if(this.s.textures.exists(key))this.s.textures.remove(key);
     const t=this.s.textures.createCanvas(key,n,n),c=t.context;c.translate(-ix*n,-iy*n);this.render(c,{x:ix*n,y:iy*n,w:n,h:n},layer);t.refresh();
     const sprite=this.s.add.image(ix*n,iy*n,key).setOrigin(0).setDepth(layer==='back'?-80:24);this.chunks.set(key,{key,sprite});
   }
   for(const [key,o] of this.chunks)if(!needed.has(key)){o.sprite.destroy();this.s.textures.remove(key);this.chunks.delete(key);}
 }
}
