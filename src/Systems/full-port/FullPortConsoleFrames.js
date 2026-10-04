// Dedicated console framing only; ownership/collision always use original REGIONS.
const frame=(bounds,focus,fitAxis,facilityViewBounds)=>Object.freeze({bounds:Object.freeze(bounds),focus:Object.freeze({x:focus[0],y:focus[1]}),facilityFocus:Object.freeze({x:focus[0],y:focus[1]}),facilityViewBounds:Object.freeze(facilityViewBounds),fitAxis});
export const CONSOLE_FRAMES=Object.freeze({
 west:frame([96,0,3200,6376],[2280,6222],'width',[696,4920,2600,1456]),
 underWest:frame([96,6272,11288,1648],[1950,7758],'height',[96,6650,3900,1270]),
 cargo:frame([3136,512,9216,5888],[8434,2255],'width',[6434,1455,4000,1800]),
 dock:frame([11850,2300,9300,5700],[19250,7040],'cover',[16000,5550,5150,2450]),
 defense:frame([22016,0,7360,6376],[25596,2560],'cover',[23396,1710,4400,1700]),
 east:frame([29344,0,3136,6376],[30912,5469],'width',[29632,4569,2560,1800]),
 bridge:frame([160,-640,32288,2304],[16304,480],'height',[14304,-128,4000,1536])
});
