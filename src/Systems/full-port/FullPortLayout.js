import {createLayoutContext} from './regions/layout-context.js';
import {buildWorldInterfaces,appendSharedFixtures} from './regions/interfaces.js';
import {buildWest} from './regions/west.js';
import {buildCargo} from './regions/cargo.js';
import {buildDock} from './regions/dock.js';
import {buildDefense} from './regions/defense.js';
import {buildEast} from './regions/east.js';
import {buildBridge} from './regions/bridge.js';
import {buildUnderWest} from './regions/underWest.js';
import {buildUnderEast} from './regions/underEast.js';

// Preserve the original public import path for gameplay, capture and tools.
export {FLOORS,WORLD,REGIONS} from './regions/shared.js';
export {CABIN,pointInPolygon,bodyInCabin} from './regions/dock.js';

export function buildFullPort(){
 const ctx=createLayoutContext();
 // The historical construction order also defines object IDs and array ordering.
 buildWorldInterfaces(ctx);
 buildWest(ctx);
 buildCargo(ctx);
 buildDock(ctx);
 buildDefense(ctx);
 buildEast(ctx);
 buildBridge(ctx);
 buildUnderWest(ctx);
 buildUnderEast(ctx);
 appendSharedFixtures(ctx);
 return ctx.d;
}
