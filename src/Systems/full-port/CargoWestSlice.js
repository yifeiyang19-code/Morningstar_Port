import {COMBAT_ZOOM} from '../CombatView.js';
import {GAME_WIDTH,GAME_HEIGHT} from '../ScreenLayout.js';
// One combat-camera frame. Geometry remains authored in FullPortLayout.
export const CARGO_WEST_SLICE = {
 bounds:[960,4500,GAME_WIDTH/COMBAT_ZOOM,GAME_HEIGHT/COMBAT_ZOOM], zoom:COMBAT_ZOOM,
 filename:'Cargo-west-first-floor-live.png'
};

// Input-only acceptance route, starting at the normal west spawn.
// x/y are checkpoints, never positions assigned to the actor.
export const CARGO_WEST_ROUTE = [
 {name:'从出生点走到斜坡底',x:1070,y:6272},
 {name:'走到 G 通道楼板端头下方',x:1640,y:6000.457},
 {name:'G 通道端头下方原地单跳',x:1640,y:6000.457,jump:'single',minRise:240},
 {name:'走到原 G 红圈位置',x:2300,y:5668.571},
 {name:'原 G 红圈位置原地单跳',x:2300,y:5668.571,jump:'single',minRise:240},
 {name:'沿左下至右上的通道走到 1F',x:2820,y:5568},
 {name:'沿同一通道走回 G',x:1070,y:6272},
 {name:'走到 G 坡底选择地面路线',x:1180,y:6231.771},
 {name:'S 离坡后沿地面进入 Cargo',x:3380,y:6272,drop:true},
 {name:'二段跳登上第一只货箱',x:3750,y:6016,jump:true},
 {name:'走到货箱右端',x:3960,y:6016},
 {name:'二段跳登上双层箱堆',x:4350,y:5760,jump:true},
 {name:'返回第一只货箱',x:3750,y:6016},
 {name:'从货箱二段跳越过空隙直接接入 1F',x:3150,y:5568,jump:true,doubleAfter:650},
 {name:'从 1F 向右走出并落回 Cargo 单箱',x:3750,y:6016},
 {name:'再次二段跳回左塔 1F',x:3150,y:5568,jump:true,doubleAfter:650},
 {name:'从 Cargo 走入左塔 1F 到达平台',x:2820,y:5568},
 {name:'走近 1F 楼梯口右缘',x:2540,y:5568},
 {name:'二段跳跨过楼梯口回到 1F 通道起点',x:1070,y:5568,jump:true,doubleAfter:800},
 {name:'走到 1F 通道楼板端头下方',x:1640,y:5296.457},
 {name:'1F 通道端头下方原地单跳',x:1640,y:5296.457,jump:'single',minRise:240},
 {name:'走到原 1F 红圈位置',x:2300,y:4964.571},
 {name:'原 1F 红圈位置原地单跳',x:2300,y:4964.571,jump:'single',minRise:240},
 {name:'A/D 沿同向通道走到 2F',x:2820,y:4864},
 {name:'A/D 沿原通道走回 1F',x:1070,y:5568},
 {name:'走到 1F 坡底选择平层路线',x:1180,y:5527.771},
 {name:'S 离坡后跨回 1F 到达平台',x:2820,y:5568,drop:true,jump:true,takeoff:1640,doubleAfter:800},
 {name:'沿通道走回 G',x:1070,y:6272},
 {name:'走到通道中段测试 S',x:1900,y:5869.714},
 {name:'S 一次下穿至 G',x:1900,y:6272,drop:true},
 {name:'走回出生点',x:2210,y:6272}
];
