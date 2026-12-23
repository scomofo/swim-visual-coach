import Renderer from '@react-three/test-renderer';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { useCoach } from '../../store/coach';
import { KickScene } from './KickScene';

const point = (mesh) => mesh.getWorldPosition(new THREE.Vector3());

function screenBounds(camera, swimmer) {
  const box = new THREE.Box3();
  const clip = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  swimmer.updateWorldMatrix(true, true);
  swimmer.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geom = mesh.geometry;
    if (!geom.boundingBox) geom.computeBoundingBox();
    box.union(geom.boundingBox.clone().applyMatrix4(clip.clone().multiply(mesh.matrixWorld)));
  });
  return box;
}

async function withScene(guide, check, aspect = 1.65) {
  const clock = { current: 0 };
  const camera = new THREE.PerspectiveCamera(34, aspect, 0.12, 90);
  const scene = (settings) => <KickScene guide={{ clock, ...guide, ...settings }} />;
  const renderer = await Renderer.create(scene(), { camera, width: aspect * 600, height: 600 });
  async function seek(time) {
    clock.current = time;
    await renderer.advanceFrames(1, 1 / 60);
    camera.updateMatrixWorld();
    expect(clock.current).toBe(time);
  }
  const byName = (name) => renderer.scene.findByProps({ name }).instance;
  try {
    await check({ byName, seek, camera, renderer, scene });
  } finally {
    await renderer.unmount();
  }
}

describe('Two-Beat Kick coaching camera', () => {
  it.each(['quarter', 'side', 'under', 'overhead', 'paired', 'hand', 'foot'])(
    'keeps the subject in frame in %s',
    async (view) => {
      const paired = view === 'paired';
      for (const aspect of [1.3, 1.65, 2]) {
        await withScene(
          { view, paired, highlight: 'rightTiming' },
          async ({ byName, seek, camera }) => {
            const efficient = byName('efficient-swimmer');
            const subject =
              view === 'hand'
                ? efficient.getObjectByName('right-hand')
                : view === 'foot'
                  ? efficient.getObjectByName('left-foot')
                  : efficient;
            const subjects = paired ? [efficient, byName('error-swimmer')] : [subject];
            if (!paired && view !== 'foot') subjects.push(byName('mark-right-hand'));
            if (!paired && view !== 'hand') subjects.push(byName('mark-left-foot'));
            const bounds = new THREE.Box3();
            // Sweep both 2.4s switches, including each recovery, not only entry.
            for (let i = 0; i < 96; i++) {
              const time = (i < 48 ? 4 : 11.6) + (i % 48) * 0.05;
              await seek(time);
              for (const obj of subjects) bounds.union(screenBounds(camera, obj));
            }
            expect(bounds.min.x).toBeGreaterThan(-1);
            expect(bounds.max.x).toBeLessThan(1);
            expect(bounds.min.y).toBeGreaterThan(-1);
            expect(bounds.max.y).toBeLessThan(1);
          },
          aspect,
        );
      }
    },
  );

  it('aligns the comparison through holds, entries, pauses and seeks', async () => {
    await withScene({ paired: true }, async ({ byName, seek, camera }) => {
      const top = byName('efficient-swimmer');
      const bottom = byName('error-swimmer');
      for (const time of [4.35, 5.58, 5.58, 6.95, 13.18, 5.58]) {
        await seek(time);
        expect(top.position.x).toBeCloseTo(bottom.position.x);
        expect(point(top).project(camera).y).toBeGreaterThan(0);
        expect(point(bottom).project(camera).y).toBeLessThan(0);
        for (const name of ['left-hand', 'right-hand', 'hips']) {
          const a = point(top.getObjectByName(name));
          const b = point(bottom.getObjectByName(name));
          expect(a.x).toBeCloseTo(b.x);
          expect(a.y).toBeCloseTo(b.y);
          expect(b.z - a.z).toBeCloseTo(bottom.position.z - top.position.z);
        }
        if (time === 5.58 || time === 13.18) {
          const entering = time === 5.58 ? 'left-hand' : 'right-hand';
          for (const body of [top, bottom]) {
            expect(point(body.getObjectByName(entering)).x - body.position.x).toBeGreaterThan(1);
          }
        }
      }
      // In the hold following entry, only the common-error leg keeps kicking.
      const ankle = (body) => body.getObjectByName('left-foot').rotation.z;
      await seek(6.55);
      const quiet = ankle(top);
      const extra = ankle(bottom);
      await seek(6.65);
      expect(ankle(top)).toBeCloseTo(quiet);
      expect(ankle(bottom)).not.toBeCloseTo(extra);
    });
  });

  it('follows the entering hand and opposite foot without leaking either during a quiz', async () => {
    await withScene(
      { view: 'overhead', highlight: 'leftTiming', trails: true },
      async ({ byName, seek, renderer, scene }) => {
        for (const time of [5.45, 5.58]) {
          await seek(time);
          for (const name of ['left-hand', 'right-foot']) {
            expect(point(byName('mark-' + name))).toEqual(point(byName(name)));
          }
        }
        const trace = byName('trace-left-hand').geometry.attributes.position.array;
        const frozen = Array.from(trace);
        expect(frozen.slice(0, 3)).not.toEqual(frozen.slice(-3));
        await seek(5.58);
        expect(Array.from(trace)).toEqual(frozen);
        await seek(4.95);
        expect(Array.from(trace.slice(0, 3))).toEqual(Array.from(trace.slice(-3)));
        await Renderer.act(async () => useCoach.getState().setReducedMotion(true));
        expect(renderer.scene.findAllByType('Points')).toHaveLength(0);
        await Renderer.act(async () => useCoach.getState().setReducedMotion(false));
        await renderer.update(scene({ reduced: true }));
        expect(renderer.scene.findAllByType('Points')).toHaveLength(0);
        await renderer.update(scene({ highlight: null }));
        await seek(5.58);
        expect(
          renderer.scene.findAll((obj) => obj.instance.name?.startsWith('mark-')),
        ).toHaveLength(0);
        expect(renderer.scene.findAllByType('Points')).toHaveLength(0);
      },
    );
  });
});
