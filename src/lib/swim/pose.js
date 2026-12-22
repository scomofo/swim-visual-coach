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
function dtor(d) {
  return d * Math.PI / 180;
}
function kf(t, rz, ry, rx, elbow, wrist = 0) {
  return {
    t,
    rz: dtor(rz),
    ry: dtor(ry),
    rx: dtor(rx),
    elbow: dtor(elbow),
    wrist: dtor(wrist)
  };
}
const TI_RIGHT = [
  // Rotate at the shoulder to anchor on the same side of the centreline.
  kf(0, -4, 4, -45, 11, 10),
  kf(0.08, -15, -4, -20, 58, 8),
  kf(0.18, -44, -14, -14, 99, 6),
  kf(0.30, -93, -2, 8, 71, 2),
  kf(0.42, -145, -19, -11, 39, 4),
  kf(0.50, -163, -15, -49, 29, 6),
  // Elbow leads out of the water, wrist follows, then the hand spears in.
  kf(0.54, -158, -12, -86, 45, 10),
  kf(0.59, -136, -16, -117, 76, 10),
  kf(0.64, -110, -24, -127, 103, 10),
  kf(0.68, -97, -52, -138, 106, 10),
  kf(0.70, -48, -76, -101, 111, 10),
  kf(0.72, 48, -64, -9, 107, 10),
  kf(0.75, 57, -9, 10, 87, 10),
  kf(0.80, 54, 7, 19, 88, 10),
  kf(0.86, 40, 10, 6, 57, 10),
  kf(0.90, 32, 8, -9, 41, 6),
  kf(0.935, 29, 6, -13, 37, 6),
  kf(0.97, 8, 3, -12, 23, 6)
];
const WINDMILL_RIGHT = [
  kf(0, -18, 18, 0, 8, 0),
  kf(0.12, -58, 22, 4, 18, 0),
  kf(0.28, -110, 16, 2, 14, -6),
  kf(0.44, -158, 10, 0, 10, -8),
  kf(0.58, 86, 26, 8, 12, 0),
  kf(0.74, 58, 24, 4, 10, 4),
  kf(0.88, 16, 22, 2, 8, 6)
];
function sampleArm(frames, t) {
  const u = wrap01(t);
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1].t <= u) i += 1;
  const a = frames[i];
  const b = frames[(i + 1) % frames.length];
  const bT = i === frames.length - 1 ? b.t + 1 : b.t;
  const local = bT - a.t < 1e-6 ? 1 : (u - a.t) / (bT - a.t);
  const s = smooth(local);
  return {
    rx: lerp(a.rx, b.rx, s),
    ry: lerp(a.ry, b.ry, s),
    // Crossing ±180° at the hip must continue into recovery above water.
    rz: a.rz + Math.atan2(Math.sin(b.rz - a.rz), Math.cos(b.rz - a.rz)) * s,
    elbow: lerp(a.elbow, b.elbow, s),
    wrist: lerp(a.wrist, b.wrist, s)
  };
}
function mirrorArm(arm) {
  return {
    rx: -arm.rx,
    ry: -arm.ry,
    rz: arm.rz,
    elbow: arm.elbow,
    wrist: arm.wrist
  };
}
function streamlineArm(profile, sign) {
  const error = profile.armSet !== "ti";
  return {
    rx: dtor(error ? 28 : 9) * sign,
    ry: dtor(error ? 12 : 3) * sign,
    rz: dtor(error ? -24 : -6),
    elbow: dtor(error ? 34 : 10),
    wrist: dtor(error ? 4 : 10)
  };
}
function remap(u, segs) {
  let acc = 0;
  for (const seg of segs) {
    if (u <= acc + seg.span + 1e-6) {
      const t = seg.span <= 1e-6 ? 1 : (u - acc) / seg.span;
      return lerp(seg.a, seg.b, smooth(clamp(t, 0, 1)));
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
function phaseName(profile, armPhase, u) {
  if (profile.style === "hold") return profile.kickMode === "still" ? "Rest" : "Unsteady";
  if (profile.bothForward) {
    return profile.style === "kickGlide" ? "Flutter glide" : "Streamline";
  }
  if (profile.style === "skate" && (u <= 0.72 || u >= 0.88)) return "Skate";
  if (profile.style === "breatheSkate" && (u < 0.58 || u > 0.76)) return "Skate";
  if (profile.style === "single" && (u <= 0.58 || u >= 0.78)) return "Patient skate";
  if (profile.style === "triple") {
    if (u >= 0.52) return "Glide";
    if ((u >= 0.12 && u <= 0.2) || (u >= 0.32 && u <= 0.4)) return "Skate";
  }
  if (profile.style === "longGlide" && u >= 0.38) return "Long glide";
  const p = wrap01(armPhase);
  if (p < 0.1) return "Catch";
  if (p < 0.34) return "Pull";
  if (p < 0.54) return "Push";
  if (p < ENTRY_START) return "Recovery";
  return "Reach";
}
// The downbeat lands in the middle of the opposite hand's entry. Use the
// arm clock, including holds and side changes, so the feet cannot drift.
function downbeat(handPhase) {
  const peak = (ENTRY_START + ENTRY_END) / 2;
  return handPhase < peak
    ? smooth((handPhase - 0.78) / (peak - 0.78))
    : smooth((1 - handPhase) / (1 - peak));
}
function breathEnvelope(phase, every, cycleIndex, start = 0.58, end = 0.82) {
  if (every <= 0) return 0;
  if (cycleIndex % every !== 0) return 0;
  const p = wrap01(phase);
  if (p > start && p < end) {
    return Math.sin((p - start) / (end - start) * Math.PI) ** 2;
  }
  return 0;
}
function evaluatePose(profile, time, zLane = 0) {
  const cycleTime = time / Math.max(profile.cycle, 1e-3);
  const cycleIndex = Math.floor(cycleTime);
  const u = wrap01(cycleTime);
  // An odd number of switches finishes on the opposite side. Start the next
  // repetition there instead of teleporting the arms and torso back to zero.
  const phaseAdvance = strokePhase(1, profile);
  const rawPhase = cycleIndex * phaseAdvance + strokePhase(u, profile);
  const armPhase = wrap01(rawPhase);
  const frames = profile.armSet === "ti" ? TI_RIGHT : WINDMILL_RIGHT;
  let rightArm;
  let leftArm;
  if (profile.bothForward) {
    rightArm = streamlineArm(profile, 1);
    leftArm = streamlineArm(profile, -1);
  } else {
    rightArm = sampleArm(frames, armPhase);
    leftArm = mirrorArm(sampleArm(frames, armPhase + 0.5));
  }
  const rollPhase = profile.bothForward ? 0 : Math.cos(armPhase * Math.PI * 2);
  const bodyRoll = rollPhase * profile.roll;
  const skateBreath = profile.style === "breatheSkate";
  const resting = profile.style === "hold";
  // Breathe during the held skate, before the switch. This drill never reaches
  // the full-stroke recovery window used by the other breathing profiles.
  const breath = resting ? 1 : skateBreath
    ? breathEnvelope(u, profile.breathEvery, cycleIndex, 0.12, 0.48)
    : breathEnvelope(armPhase, profile.breathEvery, cycleIndex);
  const breathSide = resting || (skateBreath && cycleIndex % 2 === 0) ? 1 : -1;
  // The chest adds 18% to torso roll and the neck adds 30% to head roll
  // in Swimmer. Keep the eyes level between breaths, then turn to the side.
  const turn = breath * breathSide * profile.breathAmount;
  const headRoll = profile.armSet === "ti" ? (turn - 1.18 * bodyRoll) / 1.3 : turn;
  const headYaw = breath * breathSide * (skateBreath || resting ? 0.12 : 0.06);
  const errorLift = profile.headPitch > 0 ? breath * 0.15 : 0;
  const leftP = wrap01(armPhase + 0.5);
  const twoBeat = profile.kickMode === "twoBeat";
  const kickHz = twoBeat ? phaseAdvance / profile.cycle : profile.kickHz ?? 0;
  const flutter = profile.kickMode === "flutter" ? Math.sin(time * kickHz * Math.PI * 2) : 0;
  const downL = twoBeat ? downbeat(armPhase) : Math.max(0, flutter);
  const downR = twoBeat ? downbeat(leftP) : Math.max(0, -flutter);
  // Each hip is 0.11 from the spine; the foot is 0.78 behind it. Offset
  // the change in hip height as the body rolls to keep a narrow kick.
  const trim = profile.armSet === "ti" ? (0.11 / 0.78) * Math.tan(bodyRoll) : 0;
  const recovery = twoBeat ? 0.35 : 1;
  const kickL = trim + (downL - recovery * downR) * profile.kickAmp;
  const kickR = -trim + (downR - recovery * downL) * profile.kickAmp;
  // Paired demonstrations share travel, while retaining their own stroke and
  // kick timing and drag profiles so neither swimmer leaves the comparison.
  const dist = time * (profile.travelSpeed ?? profile.speed);
  const x = LANE_START + (dist % LANE_LENGTH + LANE_LENGTH) % LANE_LENGTH;
  const bob = flutter * profile.kickAmp * 0.12;
  const press = (profile.chestPress ?? 0) * Math.sin(Math.PI * u) ** 2;
  const yawWobble = profile.wobble ? Math.sin(time * 6.2) * profile.wobble : 0;
  const rollWobble = profile.wobble ? Math.sin(time * 7.1) * profile.wobble * 0.6 : 0;
  const rightEntry = !profile.bothForward && armPhase > ENTRY_START && armPhase < ENTRY_END;
  const leftEntry = !profile.bothForward && leftP > ENTRY_START && leftP < ENTRY_END;
  const breathing = !resting && breath > 0.35;
  return {
    x,
    // Hips sit below the water plane (y=0). A gentle chest press pivots
    // the torso around a point ahead of the hips and floats the feet up.
    y: -0.075 + bob + press * 0.3 - Math.max(0, profile.hipDrop) * 0.22,
    z: zLane,
    bodyRoll: bodyRoll + rollWobble,
    bodyPitch: profile.pitch - press,
    bodyYaw: yawWobble,
    hipDrop: profile.hipDrop,
    headPitch: profile.headPitch + errorLift,
    headRoll,
    headYaw,
    leftArm,
    rightArm,
    leftLeg: {
      hip: kickL,
      knee: downL * profile.kickKnee,
      ankle: 0.15 + downL * 0.2,
      splay: profile.kickSplay
    },
    rightLeg: {
      hip: kickR,
      knee: downR * profile.kickKnee,
      ankle: 0.15 + downR * 0.2,
      splay: -profile.kickSplay
    },
    kickHz,
    armPhase,
    phaseName: breathing ? "Breath" : rightEntry || leftEntry ? "Entry" : phaseName(profile, armPhase, u),
    rightEntry,
    leftEntry,
    breathing
  };
}
function wrapLaneX(x) {
  return LANE_START + (((x - LANE_START) % LANE_LENGTH + LANE_LENGTH) % LANE_LENGTH);
}
export {
  ENTRY_START,
  ENTRY_END,
  LANE_LENGTH,
  LANE_START,
  strokePhase,
  evaluatePose,
  wrapLaneX
};
