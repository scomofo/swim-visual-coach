import Renderer from '@react-three/test-renderer';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { getProfile } from '../../lib/swim/profiles';
import { Swimmer } from './Swimmer';
import { SIDES } from './armGeometry';

function vertex(mesh, i) {
  return new Vector3()
    .fromBufferAttribute(mesh.geometry.attributes.position, i)
    .applyMatrix4(mesh.matrixWorld);
}

// Each lathe stores vertices along a meridian, the elbow stores them by ring.
function largestGap(bridge, bone, upper) {
  const stride = bone.geometry.parameters.points.length;
  const offset = upper ? 0 : bridge.geometry.attributes.position.count - SIDES;
  let max = 0;
  for (let i = 0; i < SIDES; i++) {
    const rim = vertex(bone, i * stride + (upper ? stride - 1 : 0));
    max = Math.max(max, rim.distanceTo(vertex(bridge, i + offset)));
  }
  return max;
}

it('keeps each elbow attached on both sides through recovery, entry and backward seeks', async () => {
  const profile = getProfile('rhythm', 'correct');
  const clock = { current: 0 };
  const renderer = await Renderer.create(<Swimmer profile={profile} clock={clock} />);
  try {
    const root = renderer.scene.findByProps({ name: 'efficient-swimmer' }).instance;
    for (const phase of [0, 0.17, 0.2, 0.54, 0.7, 0.74, 0.935, 1, 0.62]) {
      clock.current = phase * profile.cycle;
      await renderer.advanceFrames(1, 0);
      root.updateWorldMatrix(true, true);
      for (const side of ['left', 'right']) {
        const bridge = root.getObjectByName(side + '-elbow');
        const upper = bridge.parent.parent.children.find((child) => child.isMesh);
        const forearm = bridge.parent.children.find((child) => child.isMesh && child !== bridge);
        expect(largestGap(bridge, upper, true)).toBeLessThan(1e-6);
        expect(largestGap(bridge, forearm, false)).toBeLessThan(1e-6);
      }
    }
  } finally {
    await renderer.unmount();
  }
});
