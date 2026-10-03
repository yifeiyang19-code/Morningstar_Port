import directionalAim from '../../../assets/vfx/mech/blue/anchor-overhead-strike/source/directional-aim.json' with {type:'json'};

/** Confirmed 2026-09-29: 1200 world units of chain plus 228 of anchor envelope. */
export const REACH=1428;
const SCALE=25/6;
const directions=directionalAim.releaseFrames;

/**
 * Pure geometry shared by gameplay and presentation.
 * bossX/bossY are the WORLD registration point corresponding to source
 * pivot(96,128), i.e. the foot registration used by this animation package.
 * They are NOT boss.body.center and are only sprite.x/y when that sprite uses
 * this package's pivot as its origin. The caller must resolve that registration.
 * facing is +1/right or -1/left. aimAngle is LOCAL RADIANS: 0=forward,
 * -PI/2=up, +PI/2=down; it is not a global angle when facing left.
 * Clamp to the front semicircle, select the nearest five-degree hand pose;
 * exact half-step ties select the greater angle. Do not quantize chain aim.
 * Uses the selected frame's actual grip, then mirrors local X about the pivot.
 */
export function grip(bossX,bossY,facing,aimAngle){
 if(![bossX,bossY,aimAngle].every(Number.isFinite)||(facing!==1&&facing!==-1))throw new TypeError('AnchorGeometry.grip expects finite world coordinates, facing +/-1 and local radians');
 const degrees=Math.max(-90,Math.min(90,aimAngle*180/Math.PI));
 const index=Math.max(0,Math.min(directions.length-1,Math.floor((degrees+90)/directionalAim.poseStepDegrees+.5+1e-12)));
 const [x,y]=directions[index].grip;
 return {x:bossX+facing*(x-96)*SCALE,y:bossY+(y-128)*SCALE};
}
