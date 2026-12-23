import { LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Build the palm, digits and sole once in bone-local metres. Join each side
// into one mesh so adding detailed fingertips does not add draws per frame.
function shape(outline, thickness) {
  const rings = outline.map(([x, radius]) => new Vector2(radius, x));
  return new LatheGeometry(rings, 14).rotateZ(-Math.PI / 2).scale(1, thickness, 1);
}

function digit(length, radius) {
  return shape(
    [
      [-0.008, 0],
      [0, radius],
      [length * 0.5, radius * 0.94],
      [length - radius, radius * 0.74],
      [length - 0.003, radius * 0.59],
      [length, 0],
    ],
    0.85,
  );
}

function hand(sign) {
  const palm = shape(
    [
      [-0.081, 0],
      [-0.068, 0.024],
      [-0.05, 0.028],
      [-0.013, 0.041],
      [0.02, 0.038],
      [0.033, 0],
    ],
    0.49,
  );
  const thumb = digit(0.057, 0.013)
    .rotateY(-sign * 0.29)
    .rotateZ(-0.15)
    .translate(-0.038, -0.005, sign * 0.027);
  const fingers = [0.078, 0.087, 0.081, 0.064].map((length, i) =>
    digit(length, i === 3 ? 0.009 : 0.01)
      .rotateZ(-0.06)
      .rotateY(sign * (i - 1.5) * 0.021)
      .translate(0.018, 0, sign * (1.5 - i) * 0.019),
  );
  return mergeGeometries([palm, thumb, ...fingers]);
}

function foot(sign) {
  const sole = shape(
    [
      [-0.072, 0],
      [-0.059, 0.021],
      [-0.04, 0.033],
      [-0.024, 0.034],
      [0.005, 0.032],
      [0.035, 0.039],
      [0.057, 0.043],
      [0.072, 0.041],
      [0.082, 0.034],
      [0.088, 0],
    ],
    0.66,
  );
  // Round the heel into the ankle and flatten the ball into the toes.
  const points = sole.attributes.position;
  // Keep the lathe's continuous seam normals as the section flattens.
  const normals = sole.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    const arch = Math.min(1, Math.max(0, 0.64 - points.getX(i) * 11));
    const scale = 0.55 + arch * 0.72;
    points.setY(i, points.getY(i) * scale + 0.012 * arch);
    normals.setY(i, normals.getY(i) / scale);
  }
  sole.normalizeNormals();
  const toes = [0.051, 0.048, 0.044, 0.037, 0.03].map((length, i) =>
    digit(length, i === 0 ? 0.012 : 0.0095).translate(0.071, 0.003, sign * (2 - i) * 0.017),
  );
  return mergeGeometries([sole, ...toes]);
}

export const hands = { left: hand(1), right: hand(-1) };
export const feet = { left: foot(1), right: foot(-1) };
