// Dedicated console framing only; ownership/collision always use original REGIONS.
const frame=(bounds,focus,fitAxis)=>Object.freeze({bounds:Object.freeze(bounds),focus:Object.freeze({x:focus[0],y:focus[1]}),fitAxis});
export const CONSOLE_FRAMES=Object.freeze({
 west:frame([96,0,3200,6376],[2280,6222],'width'),
 underWest:frame([96,6272,11288,1648],[1950,7758],'height'),
 cargo:frame([3136,512,9216,5888],[8434,2255],'width'),
 dock:frame([11850,2300,9300,5700],[19250,7040],'cover'),
 defense:frame([22016,0,7360,6376],[25596,2560],'cover'),
 east:frame([29344,0,3136,6376],[30912,5469],'width'),
 bridge:frame([160,-640,32288,2304],[16304,480],'height')
});
