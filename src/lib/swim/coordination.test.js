import { describe, expect, it } from 'vitest';
import { evaluatePose, strokePhase } from './pose';
import { getProfile } from './profiles';

describe('drill timing', () => {
  it.each(['twoBeatKick', 'rhythm', 'continuousFlow', 'spl', 'effortless25', 'comparison'])(
    'pairs each %s entry with exactly one opposite-leg beat through repeated cycles',
    (drill) => {
      const profile = getProfile(drill, 'correct');
      const duration = (2 * profile.cycle) / strokePhase(1, profile);
      const frames = Array.from({ length: 2001 }, (_, i) =>
        evaluatePose(profile, (duration * i) / 2000),
      );
      const entries = [];
      const kicks = [];
      for (let i = 1; i < frames.length - 1; i++) {
        for (const [entry, leg] of [
          ['leftEntry', 'rightLeg'],
          ['rightEntry', 'leftLeg'],
        ]) {
          if (frames[i][entry] && !frames[i - 1][entry]) entries.push(entry);
          const bend = frames[i][leg].knee;
          if (bend > frames[i - 1][leg].knee && bend >= frames[i + 1][leg].knee) {
            expect(frames[i][entry]).toBe(true);
            kicks.push(leg);
          }
        }
      }
      expect(entries).toEqual(['leftEntry', 'rightEntry', 'leftEntry', 'rightEntry']);
      expect(kicks).toEqual(['rightLeg', 'leftLeg', 'rightLeg', 'leftLeg']);
    },
  );

  it.each(['superman', 'chestPress'])('keeps both legs passive for %s', (drill) => {
    const profile = getProfile(drill, 'correct');
    const start = evaluatePose(profile, 0);
    for (let i = 1; i <= 60; i++) {
      const pose = evaluatePose(profile, (profile.cycle * i) / 60);
      expect(pose.leftLeg).toEqual(start.leftLeg);
      expect(pose.rightLeg).toEqual(start.rightLeg);
    }
  });

  it('holds Sweet Spot still while the unsteady example struggles in place', () => {
    const hold = getProfile('sweetSpot', 'correct');
    const error = getProfile('sweetSpot', 'error');
    const start = evaluatePose(hold, 0);
    expect(start.phaseName).toBe('Rest');
    expect(start.bodyRoll).toBeGreaterThan(0);
    for (const t of [0.25, 3, 7.5, 9, 20, 100]) {
      expect(evaluatePose(hold, t)).toEqual(start);
      expect(evaluatePose(error, t).x).toBe(start.x);
    }
    expect(evaluatePose(error, 0.25).leftLeg).not.toEqual(evaluatePose(error, 0).leftLeg);
  });
});
