import {WORLD,REGIONS} from './shared.js';
import {CABIN} from './dock.js';

export function createLayoutContext(){
 const d={...WORLD,regions:REGIONS,solids:[],platforms:[],stairs:[],walls:[],art:[],crates:[],cranes:[],lifts:[],controls:[],fans:[],turrets:[],ship:{interior:CABIN},gate:null};let id=0;
 const rect=(name,x,y,w,h,extra={})=>({id:++id,name,x,y,w,h,...extra});
 const solid=(name,x,y,w,h,extra={})=>{const r=rect(name,x,y,w,h,extra);d.solids.push(r);return r;};
 const deck=(name,x,y,w,h=40,hard=false,extra={})=>{const r=(hard?solid:((...args)=>{const q=rect(...args);d.platforms.push(q);return q;}))(name,x,y,w,h,extra);d.art.push({...r,kind:'deck',layer:11});return r;};
 const wall=(x,y,w,h,tone=.42,poly=null)=>d.walls.push(rect('plated wall',x,y,w,h,{tone,poly}));
 const part=(part,x,y,scale=1,layer=8,extra={})=>d.art.push({id:++id,kind:'part',part,x,y,scale,layer,...extra});
 const column=(x,y,h,w=96)=>d.art.push(rect('column',x,y,w,h,{kind:'column',layer:8}));
 const pipe=(x,y,w)=>d.art.push(rect('pipe',x,y,w,60,{kind:'pipe',layer:7}));
 const light=(x,y)=>part('lamp',x,y,.52,13);
 const stair=(name,x1,y1,x2,y2,extra={})=>{
   const r={id:++id,name,x1,y1,x2,y2,...extra};d.stairs.push(r);d.art.push({...r,kind:'stairs',layer:11});
   // A continuous ramp is the walking surface; no overlapping one-way stair treads.
 };
 const crate=(x,feet,h=256,color=0,extra={})=>{const w=585/275*h;d.crates.push(rect('cargo',x,feet-h,w,h,{color,...extra}));};
 const label=(text,x,y,size=62)=>d.art.push({kind:'label',text,x,y,size,layer:13,id:++id});
 const bay=(x,y,w,h)=>{wall(x,y,w,h);for(let xx=x+70;xx<x+w;xx+=720){light(xx,y+90);part('serviceDoor',xx+130,y+h-200,.65,7);}};
 return {d,rect,solid,deck,wall,part,column,pipe,light,stair,crate,label,bay,nextId:()=>++id};
}
