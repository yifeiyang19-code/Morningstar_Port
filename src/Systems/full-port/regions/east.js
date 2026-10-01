
export function buildEast(ctx){
 const {d,bay,column,deck,light,stair,solid}=ctx;
 // EAST: tower stairs to the bridge; a separate G/B2 elevator remains inside its shaft.
 bay(29376,128,3072,6144);for(const x of [29396,30746,32336])column(x,128,6144,100);
 const eastFloors=[6272,5568,4800,4064,3296,2560,1792,1024,128];
 eastFloors.forEach((y,i)=>{deck('East floor '+i,29496,y,i%2?1900:2850,64);for(const x of [29800,30900])light(x,y-220);if(i<eastFloors.length-1)stair('East stair '+i,i%2?31196:29596,y,i%2?30196:30596,eastFloors[i+1]);});
 d.lifts.push({id:'east',x:31650,w:440,stops:['G','B2'],ys:[6272,7808],initial:'B2',rule:'east'});
 solid('East elevator ground sill',31650,6272,440,104);
}
