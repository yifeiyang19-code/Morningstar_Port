import {buildFullPort} from './FullPortLayout.js';
// Checkpoints drive ordinary movement inputs. No actor position assignments.
export function westTowerRoute(mode='atrium'){
 const w=buildFullPort().westGreybox;
 return [...w.routes[mode].map(p=>({...p})),
 {name:'从天台走到贯通中庭下落口',x:2120,y:6272,fall:true},
 {name:'沿G返回出生点',x:2210,y:6272}];
}
