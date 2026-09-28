import fs from 'node:fs';
import {buildFullPort,FLOORS} from '../src/Systems/full-port/FullPortLayout.js';
const d=buildFullPort();let id=1,layer=1;
const props=o=>Object.entries(o).map(([name,value])=>({name,type:typeof value==='boolean'?'bool':typeof value==='number'?'float':'string',value}));
const rect=(r,type)=>({id:id++,name:r.name||r.id||type,type,x:r.x,y:r.y,width:r.w||90,height:r.h||90,rotation:0,visible:true,properties:props({runtimeId:String(r.id),...(r.requiresB?{requiresB:true}:{})})});
const group=(name,objects)=>({id:layer++,type:'objectgroup',name,visible:true,opacity:1,draworder:'topdown',objects});
const map={type:'map',version:'1.10',tiledversion:'1.11.0',orientation:'orthogonal',renderorder:'right-down',width:d.width/32,height:d.height/32,tilewidth:32,tileheight:32,infinite:false,tilesets:[],layers:[
 group('D01 solid walls and floors',d.solids.map(r=>rect(r,'solid'))),
 group('D02 one-way decks',d.platforms.map(r=>rect(r,'oneWay'))),
 group('D02 continuous ramps',d.stairs.map(r=>({id:id++,name:r.name,type:'ramp',x:r.x1,y:r.y1,width:0,height:0,rotation:0,visible:true,polyline:[{x:0,y:0},{x:r.x2-r.x1,y:r.y2-r.y1}],properties:props({runtimeId:String(r.id),requiresB:!!r.requiresB,dropThrough:true})}))),
 group('D03 independent crates',d.crates.map(r=>({...rect(r,'cargo'),properties:props({runtimeId:String(r.id),loose:!!r.loose,explosive:!!r.explosive})}))),
 group('D04 controls',d.controls.map(r=>({...rect({...r,y:r.y-100},r.kind),properties:props({id:r.id})}))),
 group('D05 lifts',d.lifts.map(r=>({...rect({...r,y:Math.min(...r.ys),h:Math.max(...r.ys)-Math.min(...r.ys)},'liftShaft'),properties:props({rule:r.rule,stops:r.stops.join(','),requiresG:!!r.requiresG})}))),
 group('D07 regions',d.regions.map(r=>rect({id:r.id,name:r.name,x:r.bounds[0],y:r.bounds[1],w:r.bounds[2],h:r.bounds[3]},'region')))
],nextobjectid:id,nextlayerid:layer,properties:props({source:'FullPortLayout.js',purpose:'Construction object diagram; runtime source remains JavaScript',playerHeight:70,containerHeight:256})};
fs.writeFileSync('docs/map-rework/Full-port-construction-v3.tmj',JSON.stringify(map,null,2));
fs.writeFileSync('docs/map-rework/Full-port-construction-v3.json',JSON.stringify({version:3,world:{width:d.width,height:d.height},floors:FLOORS,regions:d.regions,sample:[160,3456,8700,3100],ramps:d.stairs,crates:d.crates,lifts:d.lifts,controls:d.controls},null,2));
console.log(`Exported construction model and Tiled object diagram: ${d.stairs.length} ramps; ${d.crates.length} crates.`);
