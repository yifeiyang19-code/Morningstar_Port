import {FLOORS,REGIONS} from './shared.js';

export function buildWest(ctx){
 const {d,wall,column,deck,label,light,stair,nextId}=ctx;
 // WEST: six reachable positive floors, a separate ordinary and roof lift.
 // West tower: recessed rooms, readable lift shaft and substantial outside frame.
 // Recessed room artwork owns the storey walls. Keep the old plated backing
 // only above 5F and in the lift shaft; stacking both patterns creates ghosts.
 wall(160,128,3072,4720,.24,[[160,128],[3232,128],[3232,2560],[960,2560],[960,4848],[160,4848]]);
 for(const x of [160,920])column(x,128,6144,x===920?112:180);
 // One exterior pier, wholly inside the region edge. Rear structure does not
 // block the G / 1F exits or hide a jumping actor. No duplicate portal legs.
 const westEdge=REGIONS.find(r=>r.id==='west').bounds;
 d.art.push({kind:'sampleColumn',name:'West exterior pier',x:westEdge[0]+westEdge[2]-180,y:128,w:160,h:6144,layer:8,id:nextId()});
 for(const [y,h] of [[2560,768],[3328,768],[4096,768],[4864,704],[5568,704]])d.art.push({kind:'roomBay',name:'West enclosed interior',x:960,y,w:2112,h,tone:.42,layer:6,id:nextId()});
 for(const [x,w] of [[900,860],[2210,1022]])d.art.push({kind:'sampleDeck',x,y:6272,w,h:112,layer:11,id:nextId()});
 const fs=['G','1F','2F','3F','4F','5F'];
 for(const f of fs){const y=FLOORS[f];
   if(f!=='G'){
     // The stairwell is a real opening. The diagonal ends flush at the right landing,
     // A full single-jump envelope (680^2 / (2*900)), actor height and fascia
     // fit beneath the cut-back west lip; the opening is crossed with two jumps.
     for(const [x,w,suffix] of [[880,800,'west'],[2500,732,'arrival']]){
       const r=deck('West '+f+' '+suffix,x,y,w,64,false,{rail:false});d.art.find(o=>o.id===r.id).kind='sampleDeck';
     }
   }
   label(f,995,y-145,120);for(const x of [1030,2070,2820])light(x,y-230);
 }
 for(let i=0;i<fs.length-1;i++){const low=FLOORS[fs[i]],high=FLOORS[fs[i+1]];
   stair('West corridor '+fs[i]+'-'+fs[i+1],1100,low,2500,high,{rail:false});
 }
 d.lifts.push({id:'west',x:400,w:480,stops:fs,ys:fs.map(f=>FLOORS[f]),initial:'5F',rule:'west'});
 d.lifts.push({id:'crown',x:2770,w:300,stops:['5F','T'],ys:[2560,128],initial:'5F',rule:'crown',requiresG:true});
 d.controls.push({id:'G',kind:'power',x:2280,y:6272,seconds:90});
 deck('west lift landing',400,2560,480,30,false,{rail:false});deck('roof lift lower landing',2730,2560,410,30,false,{rail:false});
}
