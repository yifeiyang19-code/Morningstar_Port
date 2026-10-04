// Trial defaults from the 2026-10-04 brief; skill timings and damage stay native.
export const CUNNING_TUNING = Object.freeze({
  phaseII: .70, phaseIII: .35, intervals: Object.freeze({ II:45000, III:30000, berserk:20000 }),
  halfLife:60000, minimumSamples:2.5, minimumDirectionRatio:.65, minimumScore:.60,
  reliabilityWeight:.65, sampleWeight:.35, sampleScale:6, failurePenalty:.20,
  sequenceTimeout:18000, behindMargin:40, maxHistory:128
});
export function cunningPhase(energy, tuning=CUNNING_TUNING) {
  if (!energy?.canAttack) return null;
  if (energy.phase==='berserk') return 'berserk';
  if (energy.phase!=='primary') return null;
  const fraction=energy.remaining/energy.max;
  return fraction<=tuning.phaseIII?'III':fraction<=tuning.phaseII?'II':'I';
}
export function directionScore(profile, penalty=0, tuning=CUNNING_TUNING) {
  const left=Math.max(0,profile?.left??0), right=Math.max(0,profile?.right??0), total=left+right;
  if (total<tuning.minimumSamples) return null;
  const direction=left>right?-1:1, reliability=Math.max(left,right)/total;
  if (reliability<tuning.minimumDirectionRatio) return null;
  const strength=Math.min(1,total/tuning.sampleScale);
  const score=reliability*tuning.reliabilityWeight+strength*tuning.sampleWeight-penalty;
  return {direction,reliability,effectiveSamples:total,score};
}
