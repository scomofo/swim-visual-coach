import ThreeTestRenderer from '@react-three/test-renderer';
import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { nextPhaseTime } from '../../lib/swim/timeline';
import { getProfile, PROFILES } from '../../lib/swim/profiles';
import { Swimmer } from './Swimmer';
import { MAX_WAVE_HEIGHT } from './Water';

// The foot centre should come close to the surface during flutter,
// and an entering wrist should be within the same band at the downbeat.
const SURFACE_BAND = 0.034;
const breathingDrills = Object.keys(PROFILES).filter(
  (id) => PROFILES[id].correct.breathEvery || id === 'sweetSpot',
);

async function withSwimmer(drill, check) {
  const profile = getProfile(drill, 'correct');
  const clock = { current: 0 };
  const renderer = await ThreeTestRenderer.create(<Swimmer profile={profile} clock={clock} />);
  try {
    const root = renderer.scene.findByProps({ name: 'efficient-swimmer' }).instance;
    const part = (name) => root.getObjectByName(name);
    const position = (name) => part(name).getWorldPosition(new Vector3());
    const sample = async (cycle) => {
      clock.current = profile.cycle * cycle;
      await renderer.advanceFrames(1, 0);
      root.updateWorldMatrix(true, true);
    };
    await check({ sample, part, position });
  } finally {
    await renderer.unmount();
  }
}

describe('waterline and stroke geometry', () => {
  it.each(['superman', 'flutter', 'chestPress'])(
    'keeps both feet in contact with the water throughout %s',
    async (drill) => {
      await withSwimmer(drill, async ({ sample, part, position }) => {
        const bounds = new Box3();
        const heights = { 'left-foot': [], 'right-foot': [] };
        for (let i = 0; i < 96; i++) {
          await sample(i / 96);
          for (const foot of Object.keys(heights)) {
            bounds.setFromObject(part(foot), true);
            expect(bounds.min.y).toBeLessThan(-MAX_WAVE_HEIGHT);
            heights[foot].push(position(foot).y);
          }
        }
        for (const values of Object.values(heights)) {
          if (drill === 'flutter') {
            expect(Math.min(...values)).toBeLessThan(-MAX_WAVE_HEIGHT);
            expect(Math.max(...values)).toBeGreaterThan(-SURFACE_BAND);
          }
          if (drill === 'chestPress') expect(values[48]).toBeGreaterThan(values[0]);
        }
      });
    },
  );

  it('rolls one goggle clear on each side and returns both eyes underwater', async () => {
    await withSwimmer('breathing', async ({ sample, position }) => {
      for (const side of [0, 1]) {
        for (const phase of [0, 0.5]) {
          await sample(side + phase);
          expect(position('left-goggle').y).toBeLessThan(-MAX_WAVE_HEIGHT);
          expect(position('right-goggle').y).toBeLessThan(-MAX_WAVE_HEIGHT);
        }
        await sample(side + 0.3);
        expect(position('mouth').y).toBeGreaterThan(MAX_WAVE_HEIGHT);
        expect(position(side ? 'right-goggle' : 'left-goggle').y).toBeGreaterThan(MAX_WAVE_HEIGHT);
        expect(position(side ? 'left-goggle' : 'right-goggle').y).toBeLessThan(-MAX_WAVE_HEIGHT);
      }
    });
  });

  it.each(breathingDrills)('keeps the mouth clear at peak breath or hold in %s', async (id) => {
    const profile = getProfile(id, 'correct');
    await withSwimmer(id, async ({ sample, position }) => {
      let time = 0;
      for (let i = 0; i < 4; i++) {
        time = profile.breathEvery
          ? nextPhaseTime(profile, time, 'Breath')
          : (i * profile.cycle) / 4;
        await sample(time / profile.cycle);
        expect(position('mouth').y).toBeGreaterThan(MAX_WAVE_HEIGHT);
        const lenses = [position('left-goggle').y, position('right-goggle').y];
        expect(Math.min(...lenses)).toBeLessThan(-MAX_WAVE_HEIGHT);
        expect(Math.max(...lenses)).toBeGreaterThan(MAX_WAVE_HEIGHT);
      }
    });
  });

  it('shows the downward foot movement on the opposite side at each entry', async () => {
    await withSwimmer('twoBeatKick', async ({ sample, position }) => {
      for (const side of [0, 1]) {
        const kicking = side ? 'left-foot' : 'right-foot';
        const other = side ? 'right-foot' : 'left-foot';
        const hand = side ? 'right-wrist' : 'left-wrist';
        await sample(side);
        const rest = position(kicking).y;
        const depths = [];
        for (let i = 0; i <= 200; i++) {
          await sample(side + i / 200);
          depths.push(position(kicking).y);
        }
        const deepest = depths.indexOf(Math.min(...depths));
        await sample(side + deepest / 200);
        expect(position(kicking).y).toBeLessThan(rest);
        expect(position(other).y).toBeGreaterThan(rest);
        expect(Math.abs(position(hand).y)).toBeLessThan(SURFACE_BAND);
      }
    });
  });

  it('clears the hips and brings both elbows and wrists forward without a snap', async () => {
    await withSwimmer('rhythm', async ({ sample, part, position }) => {
      // Check the arm relative to the moving swimmer, not the lane.
      const step = 1 / (60 * getProfile('rhythm', 'correct').cycle);
      for (const [side, offset, sign] of [
        ['right', 0, 1],
        ['left', 0.5, -1],
      ]) {
        for (let i = 40; i <= 52; i++) {
          await sample(offset + i / 100);
          const wrist = part('hips').worldToLocal(position(side + '-wrist'));
          // The widest part of the suit extends 0.142 × 1.32 from the midline.
          expect(wrist.z * sign).toBeGreaterThan(0.142 * 1.32);
        }
        for (const joint of ['elbow', 'wrist']) {
          let previous;
          for (let phase = 0.56; phase <= 0.89; phase += step) {
            await sample(offset + phase);
            const point = position(side + '-' + joint).sub(position('hips'));
            if (previous) {
              expect(point.x).toBeGreaterThan(previous.x);
              // No jump larger than one wrist width per frame at 60 fps.
              expect(point.distanceTo(previous)).toBeLessThan(0.045);
            }
            previous = point;
          }
        }
      }
    });
  });

  it('keeps each wrist on its side and recovers above water with the elbow leading', async () => {
    await withSwimmer('rhythm', async ({ sample, position }) => {
      for (const [side, offset, sign] of [
        ['right', 0, 1],
        ['left', 0.5, -1],
      ]) {
        for (let i = 0; i < 100; i++) {
          await sample(offset + i / 100);
          const wrist = position(side + '-wrist');
          const elbow = position(side + '-elbow');
          expect(wrist.z * sign).toBeGreaterThan(0);
          if (i >= 56 && i <= 88) {
            expect(wrist.y).toBeGreaterThan(0);
            expect(elbow.y).toBeGreaterThan(wrist.y);
          }
          if (i === 60) expect(elbow.x).toBeGreaterThan(wrist.x);
        }
      }
    });
  });
});
