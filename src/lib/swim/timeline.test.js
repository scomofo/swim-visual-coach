import { describe, expect, it } from 'vitest';
import { DRILLS } from '../../data/drills';
import { evaluatePose, LANE_LENGTH } from './pose';
import { PROFILES, getProfile } from './profiles';
import { movementLabel, nextPhaseTime, phaseTargets, strokesThisLength } from './timeline';

describe('stroke navigation', () => {
  it.each(Object.keys(PROFILES))(
    'lands on each available event in %s, even after repeated jumps',
    (id) => {
      for (const profile of Object.values(PROFILES[id])) {
        const targets = phaseTargets(profile);
        for (const tag of DRILLS[id].tags) {
          expect(tag.tip.length).toBeGreaterThan(0);
          if (tag.phase) expect(targets).toContain(tag.phase);
        }
        if (!targets.length) {
          expect(strokesThisLength(profile, 40)).toBeNull();
          expect(nextPhaseTime(profile, 10, 'Entry')).toBe(10);
        }
        for (const target of targets) {
          let time = 0;
          for (let i = 0; i < 12; i++) {
            const next = nextPhaseTime(profile, time, target);
            const pose = evaluatePose(profile, next);
            expect(next).toBeGreaterThan(time + 0.01);
            const label = movementLabel(profile, pose);
            expect(label.toLowerCase()).toContain(target.toLowerCase());
            if (target === 'Entry') {
              expect(pose.leftEntry).toBe(i % 2 === 0);
              expect(pose.rightEntry).toBe(i % 2 !== 0);
            }
            if (target === 'Breath') expect(pose.breathing).toBe(true);
            time = next;
          }
        }
      }
    },
  );

  it.each([
    ['correct', 6],
    ['error', 39],
  ])('counts %s hand entries up to the reset and starts fresh', (mode, total) => {
    const profile = getProfile('spl', mode);
    const duration = LANE_LENGTH / profile.speed;
    let count = 0;
    let previous = evaluatePose(profile, 0);
    for (let tick = 1; tick < duration * 1000; tick++) {
      const time = tick / 1000;
      const pose = evaluatePose(profile, time);
      if ((pose.leftEntry && !previous.leftEntry) || (pose.rightEntry && !previous.rightEntry))
        count++;
      if (tick % 57 === 0) expect(strokesThisLength(profile, time)).toBe(count);
      previous = pose;
    }
    expect(count).toBe(total);
    expect(strokesThisLength(profile, duration - 0.001)).toBe(total);
    expect(strokesThisLength(profile, duration + 0.001)).toBe(0);
    const next = nextPhaseTime(profile, duration, 'Entry');
    expect(strokesThisLength(profile, next)).toBe(1);
    expect(strokesThisLength(profile, 0)).toBe(0);
  });
});
