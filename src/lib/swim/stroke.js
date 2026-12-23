// Shared by the renderer, narration and frame controls. Keep this independent
// of Three so the lesson text and controls can load before the 3D scene.
const LANE_START = 3.2;
const LANE_LENGTH = 18.6;
const ENTRY_START = 0.9;
const ENTRY_END = 0.97;
function wrap01(t) {
  return t - Math.floor(t);
}
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smooth(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
function remap(u, segs) {
  let acc = 0;
  for (const seg of segs) {
    if (u <= acc + seg.span + 1e-6) {
      const t = seg.span <= 1e-6 ? 1 : (u - acc) / seg.span;
      return lerp(seg.a, seg.b, smooth(t));
    }
    acc += seg.span;
  }
  return segs[segs.length - 1].b;
}
function strokePhase(u, profile) {
  switch (profile.style) {
    case "hold":
    case "glide":
    case "kickGlide":
      return 0;
    case "skate":
      return remap(u, [
        { span: 0.72, a: 0, b: 0 },
        { span: 0.16, a: 0, b: 0.5 },
        { span: 0.12, a: 0.5, b: 0.5 }
      ]);
    case "breatheSkate":
      return remap(u, [
        { span: 0.58, a: 0, b: 0 },
        { span: 0.18, a: 0, b: 0.5 },
        { span: 0.24, a: 0.5, b: 0.5 }
      ]);
    case "single":
      return remap(u, [
        { span: 0.58, a: 0, b: 0 },
        { span: 0.2, a: 0, b: 0.5 },
        { span: 0.22, a: 0.5, b: 0.5 }
      ]);
    case "triple":
      return remap(u, [
        { span: 0.12, a: 0, b: 0.5 },
        { span: 0.08, a: 0.5, b: 0.5 },
        { span: 0.12, a: 0.5, b: 1 },
        { span: 0.08, a: 1, b: 1 },
        { span: 0.12, a: 1, b: 1.5 },
        { span: 0.48, a: 1.5, b: 1.5 }
      ]);
    case "longGlide":
      return remap(u, [
        { span: 0.38, a: 0, b: 1 },
        { span: 0.62, a: 1, b: 1 }
      ]);
    case "full":
    default:
      return u;
  }
}

function strokeTiming(profile, time) {
  const cycleTime = time / Math.max(profile.cycle, 1e-3);
  const cycleIndex = Math.floor(cycleTime);
  const u = wrap01(cycleTime);
  // An odd number of switches finishes on the opposite side. Start the next
  // repetition there instead of teleporting the arms and torso back to zero.
  const phaseAdvance = strokePhase(1, profile);
  const rawPhase = cycleIndex * phaseAdvance + strokePhase(u, profile);
  const armPhase = wrap01(rawPhase);
  const leftP = wrap01(armPhase + 0.5);
  const rightEntry = !profile.bothForward && armPhase > ENTRY_START && armPhase < ENTRY_END;
  const leftEntry = !profile.bothForward && leftP > ENTRY_START && leftP < ENTRY_END;
  return { cycleIndex, u, phaseAdvance, rawPhase, armPhase, leftP, rightEntry, leftEntry };
}

export {
  ENTRY_START, ENTRY_END, LANE_START, LANE_LENGTH, wrap01, smooth, strokePhase, strokeTiming
};
