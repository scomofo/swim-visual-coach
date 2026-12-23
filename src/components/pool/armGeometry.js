import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Sphere, Vector3 } from 'three';

// Use the same cross-sections as the upper arm and forearm. The two cut
// ends are far enough from the hinge that the inner crease can still fold.
export const JOINT_SPAN = 0.088;
export const JOINT_RADIUS = 0.041;
export const SIDES = 18;
const RINGS = 10;
const section = Array.from({ length: SIDES }, (_, i) => {
  const a = (i * Math.PI * 2) / SIDES;
  return [-Math.sin(a), Math.cos(a)];
});

// Local origin and axes follow the elbow joint, with +X toward the wrist.
// Keep the topology fixed and update only the short span across the bend.
export class ElbowGeometry extends BufferGeometry {
  constructor() {
    super();
    const indices = [];
    for (let row = 0; row < RINGS; row++) {
      for (let col = 0; col < SIDES; col++) {
        const a = row * SIDES + col;
        const b = row * SIDES + ((col + 1) % SIDES);
        indices.push(a, b, a + SIDES, b + SIDES, a + SIDES, b);
      }
    }
    this.setIndex(indices);
    for (const key of ['position', 'normal']) {
      const data = new Float32Array((RINGS + 1) * SIDES * 3);
      this.setAttribute(key, new BufferAttribute(data, 3).setUsage(DynamicDrawUsage));
    }
    this.boundingSphere = new Sphere(new Vector3(), Math.hypot(JOINT_SPAN, JOINT_RADIUS));
    this.bend(0);
  }

  bend(angle) {
    if (angle === this.angle) return;
    this.angle = angle;
    const { position } = this.attributes;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const slope = Math.tan(angle / 2);
    for (let row = 0; row <= RINGS; row++) {
      const t = row / RINGS;
      const start = (1 - t) ** 3;
      const end = t ** 3;
      const radius = JOINT_RADIUS - 0.004 * Math.sin(Math.PI * t) ** 2;
      for (let col = 0; col < SIDES; col++) {
        const [y, z] = section[col];
        const r = y * radius;
        // Cubic arc between matching points on the two rims. Intersect
        // the bone tangents for each point so the outside lengthens while
        // the inside compresses and both ends remain flush.
        const x =
          start * (-JOINT_SPAN * c - r * s) - (1 - start - end) * r * slope + end * JOINT_SPAN;
        const h = start * (-JOINT_SPAN * s + r * c) + (1 - start) * r;
        position.setXYZ(row * SIDES + col, x, h, z * radius);
      }
    }
    position.needsUpdate = true;
    this.computeVertexNormals();
    if (this.boundingBox) this.computeBoundingBox();
  }
}
