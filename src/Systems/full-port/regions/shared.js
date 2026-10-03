// 只读，修改须用户确认；由 map-art 统一维护。
// 2026-10-02 用户确认：左塔六层均为1024，Cargo/其他区域固定接口不随层线移动。
export const FLOORS={T:128,'5F':1152,'4F':2176,'3F':3200,'2F':4224,'1F':5248,G:6272,B1:7040,B2:7808};
export const WORLD={width:32768,height:8192};
export const REGIONS=[
 {id:'west',name:'左塔',bounds:[160,224,3072,6048],entry:[2210,6272]},
 {id:'cargo',name:'货物区',bounds:[3232,1792,8032,4480],entry:[3330,6272]},
 {id:'dock',name:'中央码头',bounds:[11264,3000,10752,3920],entry:[14500,6432]},
 {id:'defense',name:'防御区',bounds:[22016,2400,7360,3872],entry:[22680,6272]},
 {id:'east',name:'右塔',bounds:[29376,224,3072,6048],entry:[30400,6272]},
 {id:'bridge',name:'断桥',bounds:[160,0,32288,1500],entry:[22800,128]},
 {id:'underWest',name:'西地下',bounds:[160,6376,11104,1700],entry:[1950,7808]},
 {id:'underEast',name:'东地下',bounds:[29376,6376,3072,1816],entry:[30480,7808]},
];
