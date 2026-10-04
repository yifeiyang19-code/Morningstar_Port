// Approved dock shortcut infill, in world coordinates. Construction itself is non-colliding.
// Only a completed row may register its platform; the worker owns timing and occupancy handling.
// Tread names R1-R5 follow the approved diagram; order follows height, so R3 precedes R2.
export const DOCK_REPAIR_SEGMENTS = [
 { id: 'dock-long', rect: [15740, 5880, 640, 48], order: 1, seconds: 8 },
 { id: 'dock-r1', rect: [16680, 5208, 200, 48], order: 2, seconds: 4 },
 { id: 'dock-r3', rect: [16024, 5120, 160, 48], order: 3, seconds: 4 },
 { id: 'dock-r2', rect: [16480, 5104, 200, 48], order: 4, seconds: 4 },
 { id: 'dock-r4', rect: [15320, 4740, 320, 48], order: 5, seconds: 6 },
 { id: 'dock-r5', rect: [15640, 4620, 160, 48], order: 6, seconds: 4 }
];
export default DOCK_REPAIR_SEGMENTS;
