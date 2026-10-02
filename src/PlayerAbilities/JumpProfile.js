// Arcade integrates velocity before position. Preserve its actual stepped apex,
// rather than raising the jump when increasing its launch speed.
export function jumpProfile(power, gravity, multiplier = 1, stepSeconds = 1 / 60) {
  const speed = -power, dt = stepSeconds;
  if (!(speed > 0 && gravity > 0 && dt > 0)) return null;
  const steps = Math.floor(speed / (gravity * dt));
  const height = steps * speed * dt - gravity * dt * dt * steps * (steps + 1) / 2;
  const ascentGravity = gravity * multiplier * multiplier;
  const fastSteps = Math.max(1, Math.floor(.5 + Math.sqrt(.25 + 2 * height / (ascentGravity * dt * dt))));
  const velocity = multiplier === 1 ? power : -(height / (fastSteps * dt) + ascentGravity * dt * (fastSteps + 1) / 2);
  const ascentSeconds = fastSteps * dt;
  const apexVelocity = velocity + ascentGravity * fastSteps * dt;
  const fallInitial = apexVelocity + (apexVelocity < -1e-7 ? ascentGravity : gravity) * dt - .5 * gravity * dt;
  return {velocity, height, baseGravity: gravity, ascentGravity, stepSeconds: dt, ascentSeconds, fallInitial,
    duration: ascentSeconds + (Math.sqrt(fallInitial * fallInitial + 2 * gravity * height) - fallInitial) / gravity};
}

// Conservative continuous envelope for route proofs, with the same ascent and
// unchanged descent. Temporary body gravity must never become the base gravity.
export function jumpRiseAt(profile, seconds) {
  if (seconds <= profile.ascentSeconds) {
    return Math.min(profile.height, (-profile.velocity - .5 * profile.ascentGravity * profile.stepSeconds) * seconds - .5 * profile.ascentGravity * seconds * seconds);
  }
  const fallingSeconds = seconds - profile.ascentSeconds;
  return Math.min(profile.height, profile.height - profile.fallInitial * fallingSeconds - .5 * profile.baseGravity * fallingSeconds ** 2);
}
