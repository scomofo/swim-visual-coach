import { ENTRY_END, ENTRY_START, LANE_LENGTH, strokePhase } from './pose';

export const FRAME_SECONDS = 1 / 30;
const ENTRY_MID = (ENTRY_START + ENTRY_END) / 2;
const EPSILON = 1e-8;

export function hasStroke(profile) {
  return strokePhase(1, profile) > 0;
}

// Each switch advances half a stroke cycle. Keep the phase unwrapped so
// counts survive long glides, skipped frames and jumps in either direction.
function phaseAt(profile, time) {
  const cycles = time / profile.cycle;
  const index = Math.floor(cycles);
  return index * strokePhase(1, profile) + strokePhase(cycles - index, profile);
}

function totalEntries(profile, time) {
  // The left hand enters half a cycle before the right. The pose uses an
  // open interval, so the count increments just after the window opens.
  const raw = phaseAt(profile, time);
  const complete = Math.floor(raw);
  const phase = raw - complete;
  // Compare in the same fractional coordinates as the pose. Subtracting
  // the threshold before unwrapping can round away an entry on the boundary.
  return complete * 2 + Number(phase + 0.5 > ENTRY_START) + Number(phase > ENTRY_START);
}

export function strokesThisLength(profile, time) {
  const speed = profile.travelSpeed ?? profile.speed;
  if (!speed || !hasStroke(profile)) return null;
  const length = Math.floor((time * speed) / LANE_LENGTH);
  return totalEntries(profile, time) - totalEntries(profile, (length * LANE_LENGTH) / speed);
}

export function phaseTargets(profile) {
  if (!hasStroke(profile)) return [];
  return profile.breathEvery ? ['Entry', 'Catch', 'Breath'] : ['Entry', 'Catch'];
}

// strokePhase is monotone but includes long flat sections. Inverting it
// here keeps navigation aligned with the same keyframes the swimmer uses.
function timeAtPhase(profile, target, from) {
  let lo = from;
  let hi = from + profile.cycle;
  for (let i = 0; i < 36; i += 1) {
    const mid = (lo + hi) / 2;
    if (phaseAt(profile, mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function nextPhaseTime(profile, time, target) {
  if (!phaseTargets(profile).includes(target)) return time;
  if (target === 'Breath') {
    const period = profile.breathEvery * profile.cycle;
    const offset =
      profile.style === 'breatheSkate' ? 0.3 * profile.cycle : timeAtPhase(profile, 0.7, 0);
    return offset + period * (1 + Math.floor((time - offset) / period + EPSILON));
  }
  const offset = target === 'Entry' ? ENTRY_MID - 0.5 : 0.065;
  const halfCycles = Math.floor(2 * (phaseAt(profile, time) - offset) + EPSILON);
  return timeAtPhase(profile, offset + (halfCycles + 1) / 2, time);
}

export function movementLabel(profile, pose) {
  if (!hasStroke(profile) || pose.breathing) return pose.phaseName;
  if (pose.leftEntry) return 'Left entry';
  if (pose.rightEntry) return 'Right entry';
  const p = pose.armPhase;
  if (p > 0 && p < 0.1) return 'Right catch';
  if (p > 0.5 && p < 0.6) return 'Left catch';
  return pose.phaseName;
}
