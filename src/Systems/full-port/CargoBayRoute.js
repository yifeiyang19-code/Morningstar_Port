// One camera-sized structural review, using the regular combat zoom.
export const CARGO_BAY_VIEW={bounds:[3300,4100,4000,2250],zoom:.48,filename:'Cargo-bay-structure-live.png'};
// Destinations for the existing real-input review driver; never actor positions.
export const CARGO_BAY_ROUTE=[
 {name:'出生点步行至 Cargo',x:3380,y:6272},
 {name:'二段跳上入口单箱',x:3750,y:6016,jump:true},
 {name:'沿箱顶接近下一个箱堆',x:3970,y:6016},
 {name:'跳上第一组承载箱',x:4380,y:5760,jump:true},
 {name:'走至第一组箱顶右缘',x:4680,y:5760},
 {name:'跳上双层承载箱',x:5100,y:5504,jump:true},
 {name:'走至双层箱右缘',x:5380,y:5504},
 {name:'跳上三层承载箱与中层装卸台',x:5820,y:5248,jump:true},
 {name:'走到中层箱前',x:6050,y:5248},
 {name:'跳上中层黄色箱',x:6350,y:4992,jump:true},
 {name:'向左二段跳到上层货架入口',x:5810,y:4736,jump:true},
 {name:'沿箱顶向左上攀登',x:5470,y:4480,jump:true},
 {name:'走到单箱左端',x:5250,y:4480},
 {name:'跳上上层双箱',x:4800,y:4224,jump:true},
 {name:'接近顶层装卸台',x:5000,y:4224},
 {name:'二段跳进入顶层装卸台',x:5300,y:3968,jump:true},
 {name:'跳上吊机下方货箱',x:5800,y:3712,jump:true},
 {name:'二段跳到首台吊机横梁',x:5500,y:3456,jump:true},
 {name:'从横梁西端落回上层双箱',x:4730,y:4224},
 {name:'从箱顶落回上层货架西入口',x:4210,y:4736},
 {name:'从外侧落口返回地面',x:4080,y:6272},
 {name:'沿承重底座下装卸通道向东走',x:6220,y:6272},
 {name:'沿装卸通道向西返回',x:4080,y:6272},
 {name:'二段跳返回入口单箱',x:3750,y:6016,jump:true},
 {name:'落回 Cargo 入口',x:3380,y:6272},
 {name:'步行返回正常出生点',x:2210,y:6272}
];
