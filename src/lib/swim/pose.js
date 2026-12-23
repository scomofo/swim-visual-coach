import { CubicInterpolant, Euler, Quaternion } from "three";
import {
  ENTRY_START, ENTRY_END, LANE_START, LANE_LENGTH, wrap01, smooth, strokePhase, strokeTiming
} from "./stroke.js";

function dtor(d) {
  return d * Math.PI / 180;
}
function kf(t, rz, ry, rx, elbow, wrist = 0) {
  const shoulder = new Quaternion().setFromEuler(new Euler(dtor(rx), dtor(ry), dtor(rz)));
  return { t, shoulder, elbow: dtor(elbow), wrist: dtor(wrist) };
}

// Pad each end with neighbours from the adjacent stroke. This carries
// angular velocity through the cycle boundary and through every keyframe.
// The long pauses in switch drills still come from strokePhase.
function armTrack(frames) {
  const times = [];
  const values = [];
  let previous;
  for (let i = -1; i < frames.length + 2; i++) {
    const { t, shoulder, elbow, wrist } = frames.at(i % frames.length);
    const q = shoulder.clone();
    // q and -q represent the same orientation. Stay on the short arc,
    // including when the windmill arm passes 180 degrees at the hip.
    if (previous && previous.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    times.push(t + Math.floor(i / frames.length));
    values.push(q.x, q.y, q.z, q.w, elbow, wrist);
    previous = q;
  }
  return new CubicInterpolant(new Float64Array(times), new Float64Array(values), 6);
}

const TI_RIGHT = armTrack([
  // Rotate at the shoulder to anchor on the same side of the centreline.
  kf(0, -4, 4, -45, 11, 10),
  kf(0.08, -15, -4, -20, 58, 8),
  kf(0.18, -44, -14, -14, 99, 6),
  kf(0.30, -93, -2, 8, 71, 2),
  kf(0.42, -142, -14, -19, 33, 4),
  kf(0.50, -156, -14, -46, 31, 6),
  // Elbow leads out of the water, wrist follows, then the hand spears in.
  kf(0.54, -158, -12, -86, 45, 10),
  kf(0.59, -136, -16, -117, 76, 10),
  kf(0.64, -110, -24, -127, 108, 10),
  kf(0.675, -94, -55, -143, 123, 10),
  kf(0.708, -36, -78, -99, 126, 10),
  kf(0.742, 56, -52, -15, 114, 10),
  kf(0.778, 57, -16, -2, 89, 10),
  kf(0.823, 46, 5, 4, 68, 10),
  kf(0.86, 40, 10, 6, 57, 10),
  kf(0.90, 32, 8, -9, 41, 6),
  kf(0.935, 29, 6, -13, 37, 6),
  kf(0.97, 8, 3, -12, 23, 6)
]);
const WINDMILL_RIGHT = armTrack([
  // Deliberately straight, rushed recovery. Keep the arm clear of the head
  // and distribute the turn over the whole arc from the hip to entry.
  kf(0, -18, 14, 0, 8, 0),
  kf(0.12, -58, 16, 4, 18, 0),
  kf(0.28, -110, 16, 2, 14, -6),
  kf(0.42, -158, 12, 0, 10, -8),
  kf(0.52, 163, 13, 4, 12, -3),
  kf(0.62, 119, 14, 10, 16, 1),
  kf(0.72, 75, 14, 12, 14, 4),
  kf(0.82, 34, 12, 10, 10, 6),
  kf(0.935, -3, 12, 3, 8, 3)
]);

function sampleArm(track, phase, side) {
  const [x, y, z, w, elbow, wrist] = track.evaluate(wrap01(phase));
  // Reflect the shoulder across the swimmer's midline. Both elbows still
  // flex around their own local Z axes without changing bone lengths.
  const shoulder = new Quaternion(x * side, y * side, z, w).normalize();
  return { shoulder, elbow, wrist };
}

function streamlineArm(profile, sign) {
  const error = profile.armSet !== "ti";
  const rx = dtor(error ? 28 : 9) * sign;
  const ry = dtor(error ? 12 : 3) * sign;
  return {
    shoulder: new Quaternion().setFromEuler(new Euler(rx, ry, dtor(error ? -24 : -6))),
    elbow: dtor(error ? 34 : 10),
    wrist: dtor(error ? 4 : 10)
  };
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
  const { cycleIndex, u, phaseAdvance, armPhase, rightEntry, leftEntry, leftP } =
    strokeTiming(profile, time);
  const track = profile.armSet === "ti" ? TI_RIGHT : WINDMILL_RIGHT;
  let rightArm;
  let leftArm;
  if (profile.bothForward) {
    rightArm = streamlineArm(profile, 1);
    leftArm = streamlineArm(profile, -1);
  } else {
    rightArm = sampleArm(track, armPhase, 1);
    leftArm = sampleArm(track, armPhase + 0.5, -1);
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
