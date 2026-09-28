import {FLOORS} from './FullPortLayout.js';

// Same ordinary inputs as the approved two-storey slice, extended through 5F.
// Checkpoints are destinations; no positions or facility states are assigned.
export function westTowerRoute(){
 const floors=['G','1F','2F','3F','4F','5F'];
 const route=[{name:'出生点沿地面到西塔坡底',x:1070,y:FLOORS.G}];
 for(let i=0;i<5;i++){
  const y=FLOORS[floors[i+1]];
  route.push({name:`A/D 上行 ${floors[i]}→${floors[i+1]}`,x:2820,y});
  if(i<4)route.push({name:`${floors[i+1]} 靠近通道口`,x:2540,y},{name:`${floors[i+1]} 二段跳横跨楼层开口`,x:1070,y,jump:true,doubleAfter:800});
 }
 for(let i=4;i>=0;i--){
  const y=FLOORS[floors[i]],above=FLOORS[floors[i+1]];
  route.push({name:`A/D 下行 ${floors[i+1]}→${floors[i]}`,x:1070,y});
  route.push({name:`${floors[i]} 进入坡脚`,x:1180,y:y+(above-y)*80/1400});
  route.push(i?{name:`${floors[i]} S离坡并横跨回到右侧平台`,x:2820,y,drop:true,jump:true,takeoff:1640,doubleAfter:800}:{name:'S离坡沿地面回到出生点',x:2210,y,drop:true});
 }
 return route;
}
