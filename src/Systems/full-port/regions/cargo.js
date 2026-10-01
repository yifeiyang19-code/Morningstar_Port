import {buildCargoMass} from '../CargoMassBlockout.js';

export function buildCargo(ctx){
 const {d,deck,stair,rect}=ctx;
 // Whole Cargo replaces the rejected small bay; all massing is untextured.
 buildCargoMass(d,{deck,stair,rect});
}
