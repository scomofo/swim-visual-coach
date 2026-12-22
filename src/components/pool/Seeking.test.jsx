import * as THREE from 'three';
import Renderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { DRILLS } from '../../data/drills';
import { getProfile } from '../../lib/swim/profiles';
import { useCoach } from '../../store/coach';
import { FrontalArea } from './Effects';
import { PoolScene } from './PoolCanvas';

vi.unmock('./PoolCanvas');

describe('inspecting a paused swimmer', () => {
  it('steps through entries in both directions, retaining speed and lighting the opposite foot', async () => {
    const state = useCoach.getState;
    state().setDrill('twoBeatKick');
    state().setSpeed(0.25);
    const renderer = await Renderer.create(<PoolScene />);
    const body = renderer.scene.findByProps({ name: 'efficient-swimmer' }).instance;
    const lit = (name) => body.getObjectByName(name).material.emissiveIntensity > 0;
    const update = async (action) => {
      await Renderer.act(async () => {
        action();
      });
      await Renderer.act(async () => renderer.advanceFrames(1, 0.1));
    };
    try {
      await update(() => state().selectCue(DRILLS.twoBeatKick.tags[0]));
      expect(state().playing).toBe(false);
      expect(state().hudPhase).toBe('Left entry');
      expect(state().hudSpl).toBe(1);
      expect(lit('left-hand') && lit('right-foot')).toBe(true);
      expect(lit('right-hand') || lit('left-foot')).toBe(false);
      const start = state().hudTime;
      const point = body.position.clone();
      await update(() => state().stepFrame(1));
      expect(state().hudTime).toBeCloseTo(start + 1 / 30, 8);
      expect(body.position.x).toBeGreaterThan(point.x);
      await update(() => state().stepFrame(-1));
      expect(body.position.x).toBeCloseTo(point.x, 8);
      await update(() => state().jumpToPhase('Entry'));
      expect(state().hudPhase).toBe('Right entry');
      expect(state().hudSpl).toBe(2);
      expect(lit('right-hand') && lit('left-foot')).toBe(true);
      expect(lit('left-hand') || lit('right-foot')).toBe(false);
      await update(() => state().restartPlayback());
      await update(() => state().stepFrame(-1));
      expect(state().hudTime).toBe(0);
      expect(state().hudSpl).toBe(0);
      expect(state().speed).toBe(0.25);
      expect(state().playing).toBe(false);
    } finally {
      await renderer.unmount();
    }
  });
});

describe('camera sightlines', () => {
  it('widens the head-on guide as well as raising it for the common error', async () => {
    const size = async (mode) => {
      const profile = getProfile('superman', mode);
      const renderer = await Renderer.create(
        <FrontalArea clock={{ current: 0 }} profile={profile} visible />,
      );
      try {
        await renderer.advanceFrames(1, 0);
        const plate = renderer.scene.findByType('Mesh').instance;
        // Viewed along the lane (X), world Z is screen width and Y is height.
        return new THREE.Box3().setFromObject(plate, true).getSize(new THREE.Vector3());
      } finally {
        await renderer.unmount();
      }
    };
    const efficient = await size('correct');
    const error = await size('error');
    expect(error.z).toBeGreaterThan(efficient.z);
    expect(error.y).toBeGreaterThan(efficient.y);
  });

  it.each(['under', 'side', 'quarter', 'front'])(
    'keeps walls and deck out of the %s view',
    async (cameraView) => {
      const camera = new THREE.PerspectiveCamera(34, 0.65, 0.12, 90);
      useCoach.setState({ camera: cameraView, drill: 'rhythm', reducedMotion: true });
      const renderer = await Renderer.create(<PoolScene />, { camera, width: 390, height: 600 });
      try {
        const pool = renderer.scene.findByProps({ name: 'pool-environment' }).instance;
        const body = renderer.scene.findByProps({ name: 'efficient-swimmer' }).instance;
        const ray = new THREE.Raycaster();
        for (const time of [0, 4, 8, 13, 17, 18]) {
          await Renderer.act(async () =>
            useCoach.setState({ clock: { current: time }, playing: false }),
          );
          await renderer.advanceFrames(1, 0);
          pool.updateWorldMatrix(true, true);
          body.updateWorldMatrix(true, true);
          const walls = [];
          for (const name of ['start-wall', 'near-wall', 'end-wall']) {
            pool.getObjectByName(name).traverseVisible((mesh) => {
              if (mesh.isMesh) walls.push(mesh);
            });
          }
          for (const key of ['left-hand', 'right-hand', 'left-goggle', 'right-foot']) {
            const delta = body
              .getObjectByName(key)
              .getWorldPosition(new THREE.Vector3())
              .sub(camera.position);
            ray.far = delta.length();
            ray.set(camera.position, delta.normalize());
            expect(ray.intersectObjects(walls, false).length, key + ' at ' + time).toBe(0);
          }
        }
      } finally {
        await renderer.unmount();
      }
    },
  );
});
