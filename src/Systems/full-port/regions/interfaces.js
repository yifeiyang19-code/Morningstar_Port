import {REGIONS} from './shared.js';

// Cross-region connections stay under map-art ownership. Calls keep their original ID order.
export function buildWorldInterfaces(ctx){
 const {d,deck,solid}=ctx;
 // G and the two underground systems. No hidden open seam below the ship.
 deck('west ground',160,6272,1600,104,true);d.gate=deck('B1 return hatch',1760,6272,450,104,true);
 deck('west ground east',2210,6272,8734,104,true);
 deck('east ground west',22016,6272,9992,104,true);
 solid('west boundary',96,128,64,8000);
 // Seal the exterior void too: Blink must not bypass the unchanged inner boundary.
 solid('east boundary',32448,128,320,8064);
}

export function buildWestReturnInterface(ctx){
 const {deck,stair}=ctx;
 stair('B1 return lower',1880,7040,2600,6656,{requiresB:true,rail:false});deck('B1 return landing',2100,6656,660,30,false,{requiresB:true,rail:false});
 stair('B1 return upper',2160,6656,1788,6272,{requiresB:true,rail:false});
}

export function buildCargoChuteInterface(ctx){
 const {d,solid,wall,deck}=ctx;
 // The closed mouth is removed by G, smooth shaft has no ladder zones.
 d.chuteGate=solid('Cargo chute gate',10944,6272,320,64);
 solid('Cargo chute left wall',10844,6376,100,1244);solid('Cargo chute right wall',11264,6272,120,1920);
 wall(10944,6336,320,1472,.35);deck('Chute foot',10800,7808,464,80,true);
}

export function buildDockBasementInterface(ctx){
 const {deck,solid}=ctx;
 deck('Dock sealed basement roof',11384,6976,10632,64,true);solid('Dock/Defense sealed riser',21880,6272,136,768);
}

export function appendSharedFixtures(ctx){
 const {light,part,label}=ctx;
 // Repeatable small-scale fixtures give spaces coherent service functions.
 for(const [x,y,w] of [[11384,7180,9500],[2300,7300,8000]])for(let xx=x;xx<x+w;xx+=980){light(xx,y);part('serviceDoor',xx+250,y+200,.65,7);}
 for(const r of REGIONS)label(r.name,r.bounds[0]+140,r.bounds[1]+100,80);
}
