import { DRILLS } from '../data/drills';
import { strokeTiming } from './swim/stroke';
import { getProfile } from './swim/profiles';

export function drillText(drill, mode) {
  return mode === 'error' && drill.errorNarration ? drill.errorNarration : drill.narration;
}

export function focalPointText(tag, mode) {
  return mode === 'error' && tag.errorTip ? tag.errorTip : tag.tip;
}

// Describe an explicit inspection, never an incidental phase during playback.
// Use the pose at the seek time so a fast second jump doesn't read a stale HUD.
export function coachingLine({ drill, mode, activeCue, inspection, clock }) {
  const lesson = DRILLS[drill];
  const paired = drill === 'comparison';
  const form = paired ? 'correct' : mode;
  const tip = activeCue && focalPointText(activeCue, form);
  if (!inspection) return tip || drillText(lesson, form);
  const timing = strokeTiming(getProfile(drill, form), clock.current);
  const selected = activeCue?.phase === inspection ? tip : null;
  const error = form === 'error';
  if (inspection === 'Breath') {
    if (selected) return selected;
    if (paired) return 'Follow the efficient swimmer. Look for one goggle below the surface.';
    return error
      ? 'Watch the head lift as the swimmer turns for air. Check what happens to the hips.'
      : 'One goggle stays in the water as the mouth clears the surface.';
  }
  const entry = inspection === 'Entry';
  const left = entry ? timing.leftEntry : timing.armPhase >= 0.5;
  const side = left ? 'left' : 'right';
  if (entry && drill === 'twoBeatKick' && !error && (!selected || activeCue.cue === 'timing')) {
    return left ? 'Left hand in. Right foot down.' : 'Right hand in. Left foot down.';
  }
  const swimmer = paired ? 'The efficient swimmer’s' : 'The';
  const moment = entry
    ? swimmer + ' ' + side + ' hand approaches the water.'
    : swimmer + ' ' + side + ' hand starts the catch.';
  if (selected) return moment + ' ' + selected;
  if (error) return moment + ' ' + lesson.errorNarration;
  if (paired) return moment + ' Compare the arm positions in the two lanes.';
  return (
    moment +
    (entry
      ? 'Look at the opposite arm as the fingers meet the water.'
      : 'Notice how the elbow stays above the hand.')
  );
}
