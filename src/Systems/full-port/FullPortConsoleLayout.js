import {REGIONS} from './FullPortLayout.js';
import {CONSOLE_FRAMES} from './FullPortConsoleFrames.js';
export {CONSOLE_FRAMES} from './FullPortConsoleFrames.js';

const ORDER=[['west','WEST TOWER'],['underWest','UNDER WEST'],['cargo','CARGO'],['dock','CENTRAL DOCK'],['defense','DEFENSE'],['east','EAST TOWER'],['bridge','BRIDGE']];
export const CONSOLE_REGIONS=Object.freeze(ORDER.map(([id,name])=>{const r=REGIONS.find(r=>r.id===id),f=CONSOLE_FRAMES[id];return Object.freeze({id,name,bounds:[...r.bounds],entry:[...r.entry],frame:[...f.bounds],defaultFocus:{...f.focus},facilityFocus:{...f.facilityFocus},facilityViewBounds:[...f.facilityViewBounds],fitAxis:f.fitAxis});}));
export const CONSOLE_UI=Object.freeze({switchMs:150,zoomStep:1.12,maxZoomFactor:4,feedRefreshMs:50,dragCssPx:20,rejectUiMs:360});
export const CONSOLE_KEYS=Object.freeze([
 {key:1,name:'TURRET',cost:20,costLabel:'20 POWER'},
 {key:2,name:'EMP PULSE',cost:70,costLabel:'70 POWER'},
 {key:3,name:'PORT POWER',cost:5,costLabel:'5 / LINE'},
 {key:4,name:'PORT HEAT',cost:50,costLabel:'50 POWER'},
 {key:5,name:'GATE',cost:30,costLabel:'30 POWER'},
 {key:6,name:'DECOY',cost:30,costLabel:'30 POWER'},
].map(k=>Object.freeze({...k,state:'LINK PENDING'})));
export function consolePanelLayout(width,height){
 const rect=(x,y,w,h)=>({x:x*width,y:y*height,width:w*width,height:h*height});
 return {width,height,unit:Math.min(width/100,height/56.25),
  main:rect(.175,.095,.65,.445),thumbnail:rect(.175,.55,.65,.055),room:rect(.335,.66,.33,.265),
  left:rect(.03,.105,.13,.425),right:rect(.84,.105,.13,.425),
  guardian:rect(.175,.66,.15,.265),log:rect(.675,.66,.15,.265),
  keys:CONSOLE_KEYS.map((k,i)=>({...k,...rect(i<3?.025:.845,.59+(i%3)*.115,.13,.1)})),
  tabs:rect(.175,.025,.65,.035),power:rect(.025,.025,.13,.055),world:rect(.845,.025,.13,.055)};
}
export function nextConsoleRegion(index,direction){return Math.max(0,Math.min(CONSOLE_REGIONS.length-1,index+Math.sign(direction)));}
export function consoleRegionAtPoint(x,y){
 // The bridge overlaps tower silhouettes; physical areas win inside their own bounds.
 const contains=r=>{const [a,b,w,h]=r.bounds;return x>=a&&x<a+w&&y>=b&&y<=b+h;};
 const source=REGIONS.find(r=>r.id!=='bridge'&&contains(r))||REGIONS.find(r=>r.id==='bridge'&&contains(r));
 if(source)return CONSOLE_REGIONS.find(r=>r.id===(source.id==='underEast'?'east':source.id));
 if(!Number.isFinite(x)||!Number.isFinite(y))return CONSOLE_REGIONS[0];
 const distance=r=>{const [a,b,w,h]=r.bounds;return Math.max(a-x,0,x-a-w)**2+Math.max(b-y,0,y-b-h)**2;};
 const nearest=REGIONS.reduce((a,b)=>distance(a)<=distance(b)?a:b);
 return CONSOLE_REGIONS.find(r=>r.id===(nearest.id==='underEast'?'east':nearest.id));
}
export function consoleFrameFor(region){
 const r=typeof region==='string'?CONSOLE_REGIONS.find(r=>r.id===region):region;
 return {bounds:[...(r.frame||r.bounds)],focus:{...(r.defaultFocus||{x:r.entry[0],y:r.entry[1]})},facilityFocus:{...(r.facilityFocus||r.defaultFocus)},facilityViewBounds:[...(r.facilityViewBounds||r.frame||r.bounds)],fitAxis:r.fitAxis||'cover'};
}
export function consoleDefaultView(region,viewport,boss){
 const frame=consoleFrameFor(region),[x,y,w,h]=frame.bounds;
 const hasBoss=Number.isFinite(boss?.x)&&Number.isFinite(boss?.y)&&consoleRegionAtPoint(boss.x,boss.y).id===region.id&&boss.x>=x&&boss.x<=x+w&&boss.y>=y&&boss.y<=y+h;
 const focus=hasBoss?{x:boss.x,y:boss.y}:frame.facilityFocus,[,,fw,fh]=frame.facilityViewBounds;
 const zoom=hasBoss?undefined:Math.max(viewport.width/fw,viewport.height/fh);
 return {...clampConsoleView(region,viewport,{centerX:focus.x,centerY:focus.y,zoom}),focusSource:hasBoss?'boss':'facility',defaultFocus:{...focus},facilityViewBounds:[...frame.facilityViewBounds]};
}
export function consoleThumbnailStripRect(viewport){
 return {x:viewport.x,y:viewport.y+viewport.height+viewport.height*.0225,width:viewport.width,height:viewport.height*.1236};
}
export function consoleThumbnailRect(region,viewport){
 const [,,w,h]=consoleFrameFor(region).bounds,strip=consoleThumbnailStripRect(viewport),scale=Math.min(strip.width/w,strip.height/h);
 return {x:strip.x+(strip.width-w*scale)/2,y:strip.y+(strip.height-h*scale)/2,width:w*scale,height:h*scale};
}
export function consoleNavigator(region,strip,view,player,boss){
 const [x,y,w,h]=consoleFrameFor(region).bounds,axis=['underWest','bridge'].includes(region.id)?'x':'y',range=axis==='x'?[x,x+w]:[y,y+h];
 const map=value=>strip.x+(value-range[0])/(range[1]-range[0])*strip.width;
 const point=p=>{const value=p?.[axis];return {x:map(value),value,visible:Number.isFinite(value)&&Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h};};
 const start=Math.max(range[0],view[axis]),end=Math.min(range[1],view[axis]+view[axis==='x'?'width':'height']);
 return {axis,range,rect:{...strip},viewport:{x:map(start),width:map(end)-map(start),start,end},player:point(player),boss:point(boss),endpoints:axis==='x'?['WEST','EAST']:['TOP','BOTTOM']};
}
export function consoleWorldToThumbnail(region,rect,point){
 const [x,y,w,h]=consoleFrameFor(region).bounds;
 return {x:rect.x+(point.x-x)/w*rect.width,y:rect.y+(point.y-y)/h*rect.height,visible:Number.isFinite(point.x)&&Number.isFinite(point.y)&&point.x>=x&&point.x<=x+w&&point.y>=y&&point.y<=y+h};
}
export function consoleViewToThumbnail(region,rect,view){
 const [x,y,w,h]=consoleFrameFor(region).bounds,left=Math.max(x,Math.min(x+w,view.x)),top=Math.max(y,Math.min(y+h,view.y));
 const right=Math.max(left,Math.min(x+w,view.x+view.width)),bottom=Math.max(top,Math.min(y+h,view.y+view.height));
 const p=consoleWorldToThumbnail(region,rect,{x:left,y:top});
 return {x:p.x,y:p.y,width:(right-left)/w*rect.width,height:(bottom-top)/h*rect.height};
}
export function clampConsoleView(region,viewport,view={}){
 const frame=consoleFrameFor(region),[x,y,w,h]=frame.bounds;
 const widthZoom=viewport.width/w,heightZoom=viewport.height/h,minZoom=Math.max(widthZoom,heightZoom);
 const fitZoom=frame.fitAxis==='width'?widthZoom:frame.fitAxis==='height'?heightZoom:minZoom;
 const zoom=Math.max(minZoom,Math.min(minZoom*CONSOLE_UI.maxZoomFactor,Number(view.zoom)||fitZoom));
 const worldWidth=viewport.width/zoom,worldHeight=viewport.height/zoom;
 const cx=Number.isFinite(view.centerX)?view.centerX:x+w/2,cy=Number.isFinite(view.centerY)?view.centerY:y+h/2;
 const centerX=Math.max(x+worldWidth/2,Math.min(x+w-worldWidth/2,cx));
 const centerY=Math.max(y+worldHeight/2,Math.min(y+h-worldHeight/2,cy));
 return {x:centerX-worldWidth/2,y:centerY-worldHeight/2,width:worldWidth,height:worldHeight,zoom,minZoom,maxZoom:minZoom*CONSOLE_UI.maxZoomFactor,centerX,centerY,worldBounds:{x,y,width:w,height:h},fitAxis:frame.fitAxis,...(view.focusSource?{focusSource:view.focusSource,defaultFocus:{...view.defaultFocus},...(view.facilityViewBounds?{facilityViewBounds:[...view.facilityViewBounds]}:{})}:{})};
}
export function zoomConsoleView(region,viewport,view,direction,anchor={x:viewport.x+viewport.width/2,y:viewport.y+viewport.height/2}){
 const before=clampConsoleView(region,viewport,view),zoom=before.zoom*(direction<0?CONSOLE_UI.zoomStep:1/CONSOLE_UI.zoomStep);
 const px=(anchor.x-viewport.x)/viewport.width-.5,py=(anchor.y-viewport.y)/viewport.height-.5;
 const after=clampConsoleView(region,viewport,{...before,zoom});
 return clampConsoleView(region,viewport,{...before,zoom:after.zoom,centerX:before.centerX+px*(before.width-after.width),centerY:before.centerY+py*(before.height-after.height)});
}
export function panConsoleView(region,viewport,view,dx,dy){return clampConsoleView(region,viewport,{...view,centerX:view.centerX-dx/view.zoom,centerY:view.centerY-dy/view.zoom});}
