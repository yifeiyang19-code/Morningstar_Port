import {REGIONS} from './FullPortLayout.js';

const ORDER=[['west','WEST TOWER'],['underWest','UNDER WEST'],['cargo','CARGO'],['dock','CENTRAL DOCK'],['defense','DEFENSE'],['east','EAST TOWER'],['bridge','BRIDGE']];
export const CONSOLE_REGIONS=Object.freeze(ORDER.map(([id,name])=>Object.freeze({id,name,bounds:[...REGIONS.find(r=>r.id===id).bounds],entry:[...REGIONS.find(r=>r.id===id).entry]})));
export const CONSOLE_UI=Object.freeze({switchMs:150,zoomStep:1.12,maxZoomFactor:4,interactionRange:220});
export const CONSOLE_KEYS=Object.freeze([
 {key:1,name:'TURRET',cost:20,costLabel:'20 POWER'},
 {key:2,name:'EMP PULSE',cost:70,costLabel:'70 POWER'},
 {key:3,name:'PORT POWER',cost:5,costLabel:'5 / LINE'},
 {key:4,name:'PORT HEAT',cost:50,costLabel:'50 POWER'},
 {key:5,name:'GATE',cost:30,costLabel:'30 POWER'},
 {key:6,name:'DECOY',cost:30,costLabel:'30 POWER'},
].map(k=>Object.freeze({...k,state:'STAGE A DISABLED'})));
export function consolePanelLayout(width,height){
 const rect=(x,y,w,h)=>({x:x*width,y:y*height,width:w*width,height:h*height});
 return {width,height,unit:Math.min(width/100,height/56.25),
  main:rect(.175,.095,.65,.445),room:rect(.335,.66,.33,.265),
  left:rect(.03,.105,.13,.425),right:rect(.84,.105,.13,.425),
  guardian:rect(.175,.66,.15,.265),log:rect(.675,.66,.15,.265),
  keys:CONSOLE_KEYS.map((k,i)=>({...k,...rect(i<3?.025:.845,.59+(i%3)*.115,.13,.1)})),
  tabs:rect(.175,.025,.65,.035),power:rect(.025,.025,.13,.055),world:rect(.845,.025,.13,.055)};
}
export function nextConsoleRegion(index,direction){return Math.max(0,Math.min(CONSOLE_REGIONS.length-1,index+Math.sign(direction)));}
export function consoleRegionAtPoint(x,y){
 const bridge=CONSOLE_REGIONS[6],underWest=CONSOLE_REGIONS[1],east=CONSOLE_REGIONS[5];
 if(y<=bridge.bounds[1]+bridge.bounds[3])return bridge;
 if(y>=underWest.bounds[1]&&x<=underWest.bounds[0]+underWest.bounds[2])return underWest;
 if(x>=east.bounds[0])return east;
 return CONSOLE_REGIONS.find(r=>r.id!=='bridge'&&r.id!=='underWest'&&x>=r.bounds[0]&&x<=r.bounds[0]+r.bounds[2]&&y>=r.bounds[1]&&y<=r.bounds[1]+r.bounds[3])||CONSOLE_REGIONS.reduce((a,b)=>Math.abs(x-(a.bounds[0]+a.bounds[2]/2))<Math.abs(x-(b.bounds[0]+b.bounds[2]/2))?a:b);
}
export function clampConsoleView(region,viewport,view={}){
 const [x,y,w,h]=region.bounds;
 const minZoom=Math.max(viewport.width/w,viewport.height/h);
 const zoom=Math.max(minZoom,Math.min(minZoom*CONSOLE_UI.maxZoomFactor,Number(view.zoom)||minZoom));
 const worldWidth=viewport.width/zoom,worldHeight=viewport.height/zoom;
 const cx=Number.isFinite(view.centerX)?view.centerX:x+w/2,cy=Number.isFinite(view.centerY)?view.centerY:y+h/2;
 const centerX=Math.max(x+worldWidth/2,Math.min(x+w-worldWidth/2,cx));
 const centerY=Math.max(y+worldHeight/2,Math.min(y+h-worldHeight/2,cy));
 return {x:centerX-worldWidth/2,y:centerY-worldHeight/2,width:worldWidth,height:worldHeight,zoom,minZoom,maxZoom:minZoom*CONSOLE_UI.maxZoomFactor,centerX,centerY,worldBounds:{x,y,width:w,height:h}};
}
export function zoomConsoleView(region,viewport,view,direction,anchor={x:viewport.x+viewport.width/2,y:viewport.y+viewport.height/2}){
 const before=clampConsoleView(region,viewport,view),zoom=before.zoom*(direction<0?CONSOLE_UI.zoomStep:1/CONSOLE_UI.zoomStep);
 const px=(anchor.x-viewport.x)/viewport.width-.5,py=(anchor.y-viewport.y)/viewport.height-.5;
 const after=clampConsoleView(region,viewport,{...before,zoom});
 return clampConsoleView(region,viewport,{zoom:after.zoom,centerX:before.centerX+px*(before.width-after.width),centerY:before.centerY+py*(before.height-after.height)});
}
export function panConsoleView(region,viewport,view,dx,dy){return clampConsoleView(region,viewport,{...view,centerX:view.centerX-dx/view.zoom,centerY:view.centerY-dy/view.zoom});}
