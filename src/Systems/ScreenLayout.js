export const GAME_WIDTH=1920;
export const GAME_HEIGHT=1080;

// UI measurements are canvas pixels. FIT alone maps them to CSS/device pixels.
export function portScreenLayout(width,height){
 const margin=18,miniWidth=Math.min(300,width*.25),aspect=4;
 const mapWidth=Math.min(width-56,(height-220)*aspect),mapHeight=mapWidth/aspect;
 return {width,height,center:{x:width/2,y:height/2},
  mini:{x:width-miniWidth-margin,y:margin,width:miniWidth,height:miniWidth/aspect},
  overview:{x:(width-mapWidth)/2,y:(height-mapHeight)/2,width:mapWidth,height:mapHeight}};
}
