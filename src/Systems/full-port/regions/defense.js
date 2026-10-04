
export function buildDefense(ctx){
 const {d,bay,column,deck,stair,light}=ctx;
 // DEFENSE: highest middle district structures, with two linked service floors.
 for(const [index,x,roof] of [[1,22256,2816],[2,24616,2560],[3,27096,2816]]){
   bay(x,roof,1960,6272-roof);for(const xx of [x+20,x+1810])column(xx,roof,6272-roof,100);
   deck('Battery roof '+index,x-80,roof,2120,84);const levels=[6272,5568,4864,4096,2816,...(index===2?[2560]:[])];
   for(let j=0;j<levels.length-1;j++){deck('Battery floor '+index,x+120,levels[j],1640,45);stair('Battery stair '+index+'-'+j,j%2?x+1740:(j?x+120:x+280),levels[j],j%2?x+280:x+1580,levels[j+1]);light(x+200,levels[j]-240);light(x+1660,levels[j]-240);}
   d.turrets.push({id:String.fromCharCode(64+index),x:x+980,roof,scale:1.35,armExtension:720,renderPad:500});
 }
 for(const y of [4864,2816])for(const [x,w] of [[24140,630],[26500,750]])deck('Cross battery bridge',x,y,w,44);
}
