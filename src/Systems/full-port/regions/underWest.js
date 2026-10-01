import {FLOORS} from './shared.js';
import {buildWestReturnInterface,buildCargoChuteInterface} from './interfaces.js';

export function buildUnderWest(ctx){
 const {d,bay,deck,stair,crate,pipe}=ctx;
 // WEST UNDERGROUND. The single Cargo entry ends to the left at B2.
 bay(160,6376,10784,1432);
 // Run the existing wall artwork behind the G slab. Its top trim/transparent
 // atlas margin is hidden by the floor, instead of leaving a sky-colored seam.
 // This is only background coverage; fixtures, hatch and collisions stay put.
 const westBasement=d.walls.at(-1);westBasement.name='West basement wall backing';
 westBasement.y=FLOORS.G;westBasement.h=FLOORS.B2-FLOORS.G;
 deck('West B1',960,7040,9984,50,false,{rail:false});deck('West B2',160,7808,11104,80,true,{rail:false});
 stair('B2 to B1',2320,7808,1040,7040,{rail:false});
 buildWestReturnInterface(ctx);
 d.controls.push({id:'A',kind:'dial',x:1950,y:7808},{id:'B',kind:'dial',x:10624,y:7040});
 buildCargoChuteInterface(ctx);
 for(const [x,y,n] of [[2970,7808,2],[3420,7808,1],[4850,7040,2],[6470,7040,1],[8420,7808,2]])for(let i=0;i<n;i++)crate(x,y-i*176,176,i%3,{explosive:i===0,loose:true});
 pipe(1000,7398,9460);
}
