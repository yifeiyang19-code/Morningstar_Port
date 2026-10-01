import {buildDockBasementInterface} from './interfaces.js';

export function buildUnderEast(ctx){
 const {d,wall,deck,solid,stair,pipe,part,crate,light}=ctx;
 // EAST UNDERGROUND: a continuous, sealed and useful corridor, no dead rooms.
 wall(11384,7040,10632,1152,.52);wall(22016,6376,10432,1432,.52);
 buildDockBasementInterface(ctx);
 for(const [x,y,w] of [[11384,7616,1780],[13640,7936,1900],[16080,7648,2320],[19000,7904,1760],[21120,7808,11328]])deck('East basement passage',x,y,w,64,true);
 for(const a of [[13164,7616,13640,7936],[15540,7936,16080,7648],[18400,7648,19000,7904],[20760,7904,21120,7808]])stair('East basement connector',...a);
 // Fill below the stair floors only, leaving no pits through the world bottom.
 solid('East basement foundation',11384,8070,21064,122);
 for(const [x,y] of [[14350,7410],[17300,7140],[20000,7370]]){pipe(x-400,y-200,840);d.fans.push({x,y:y+160,scale:.65});}
 pipe(22250,6560,2900);for(const x of [22360,23520])part('pressureTank',x,6640,1.65,7);
 deck('East bypass deck',25800,7104,1700,45);stair('East bypass west',24980,7808,25950,7104);stair('East bypass east',27320,7104,28300,7808);
 for(const x of [24200,25800,26310,26900])crate(x,7808,224,x%3,{loose:true});
 for(const x of [29300,30250])d.fans.push({x,y:7000,scale:1.1});
 for(const x of [29240,29870,30480])light(x,7240);
 pipe(28600,6550,2700);deck('Fan inspection balcony',29180,7424,1330,42);
 stair('Fan balcony west',28400,7808,29450,7424);stair('Fan balcony east',30380,7424,31450,7808);
 for(const [x,y] of [[11950,7616],[16090,7648],[19800,7904]])crate(x,y,224,1,{loose:true});
}
