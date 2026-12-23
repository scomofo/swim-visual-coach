import { useMemo, useRef } from 'react';
import { extend, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { feet, hands } from './extremities';
import { ElbowGeometry, JOINT_SPAN, JOINT_RADIUS, SIDES } from './armGeometry';
import { ENTRY_START, evaluatePose } from '../../lib/swim/pose';
import { makeCap, makeSkin, makeSuit } from './materials';

extend({ ElbowGeometry });

// Each cross-section is [distance along the bone, radius]. Rounded ends
// overlap the next segment so a bent joint keeps a continuous silhouette.
function contour(...rings) {
  return rings.map(([x, radius]) => new THREE.Vector2(radius, x));
}
const upperArm = contour(
  [-0.078, 0],
  [-0.071, 0.032],
  [-0.053, 0.055],
  [-0.028, 0.07],
  [0, 0.076],
  [0.035, 0.073],
  [0.072, 0.064],
  [0.11, 0.055],
  [0.15, 0.053],
  [0.182, 0.05],
  [0.21, 0.044],
  [0.32 - JOINT_SPAN, JOINT_RADIUS],
);
const forearm = contour(
  [JOINT_SPAN, JOINT_RADIUS],
  [0.105, 0.0415],
  [0.13, 0.0395],
  [0.16, 0.035],
  [0.2, 0.0295],
  [0.24, 0.024],
  [0.267, 0.022],
  [0.277, 0.02],
  [0.288, 0.017],
  [0.297, 0.012],
  [0.3, 0],
);
const thigh = contour(
  [-0.06, 0],
  [0, 0.075],
  [0.1, 0.081],
  [0.21, 0.073],
  [0.31, 0.052],
  [0.38, 0.045],
  [0.41, 0],
);
const shorts = contour(
  [-0.099, 0],
  [-0.065, 0.068],
  [0, 0.082],
  [0.115, 0.084],
  [0.197, 0.078],
  [0.202, 0.077],
  [0.204, 0.072],
  [0.204, 0],
);
const calf = contour(
  [-0.04, 0],
  [0, 0.044],
  [0.06, 0.048],
  [0.12, 0.053],
  [0.19, 0.044],
  [0.31, 0.025],
  [0.36, 0.026],
  [0.38, 0],
);
const torso = contour(
  [-0.39, 0],
  [-0.34, 0.117],
  [-0.26, 0.109],
  [-0.18, 0.112],
  [-0.055, 0.14],
  [0.058, 0.159],
  [0.103, 0.165],
  [0.135, 0.16],
  [0.159, 0.147],
  [0.19, 0.104],
  [0.23, 0.059],
  [0.25, 0],
);
// The chest broadens and lifts around both shoulder sockets before tapering
// into the neck. Build this shared surface once, in the chest's local frame.
function makeTorso() {
  const shape = new THREE.LatheGeometry(torso, 32).rotateZ(-Math.PI / 2).scale(0.82, 1, 1.45);
  const { position, normal } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const distance = position.getX(i) - 0.1;
    const weight = Math.exp(-((distance / 0.095) ** 2));
    const width = 1 + 0.18 * weight;
    const z = position.getZ(i);
    position.setY(i, position.getY(i) + 0.025 * weight);
    position.setZ(i, z * width);
    // Transform the lathe normals too, keeping the seam smooth across the back.
    const slope = (-2 * distance * weight) / 0.095 ** 2;
    normal.setZ(i, normal.getZ(i) / width);
    normal.setX(i, normal.getX(i) - slope * (0.025 * normal.getY(i) + 0.18 * z * normal.getZ(i)));
  }
  shape.normalizeNormals();
  return shape;
}
const chest = makeTorso();
const hips = contour(
  [-0.135, 0],
  [-0.1, 0.097],
  [-0.046, 0.137],
  [0.035, 0.142],
  [0.11, 0.125],
  [0.19, 0.111],
  [0.22, 0],
);

function Segment({ rings, material, scale }) {
  return (
    <mesh material={material} scale={scale} rotation={[0, 0, -Math.PI / 2]} renderOrder={2}>
      <latheGeometry args={[rings, SIDES]} />
    </mesh>
  );
}

function Leg({ side, bind, suit, skin }) {
  const left = side === 'left';
  const prefix = left ? 'l' : 'r';
  return (
    <group ref={bind(prefix + 'Hip')} position={[0.03, -0.012, left ? -0.11 : 0.11]}>
      <Segment rings={thigh} material={skin} />
      <Segment rings={shorts} material={suit} />
      <group ref={bind(prefix + 'Knee')} position={[0.38, 0, 0]}>
        <Segment rings={calf} material={skin} />
        <mesh
          name={side + '-foot'}
          geometry={feet[side]}
          ref={bind(prefix + 'Foot')}
          position={[0.4, -0.015, 0]}
          rotation={[left ? 0.12 : -0.12, 0, 0.18]}
          material={skin}
          renderOrder={2}
        />
      </group>
    </group>
  );
}

function Arm({ side, bind, skin, elbow, hand }) {
  const left = side === 'left';
  const prefix = left ? 'l' : 'r';
  return (
    <group ref={bind(prefix + 'Shoulder')} position={[0.1, 0.05, left ? -0.24 : 0.24]}>
      <Segment rings={upperArm} material={skin} />
      <group ref={bind(prefix + 'Elbow')} position={[0.32, 0, 0]}>
        <mesh name={side + '-elbow'} material={elbow} renderOrder={2}>
          <elbowGeometry ref={bind(prefix + 'ElbowSkin')} />
        </mesh>
        <Segment rings={forearm} material={skin} />
        <group name={side + '-wrist'} ref={bind(prefix + 'Wrist')} position={[0.28, 0, 0]}>
          <mesh
            name={side + '-hand'}
            geometry={hands[side]}
            position={[0.064, 0, 0]}
            rotation={[left ? 0.25 : -0.25, 0, -0.12]}
            material={hand}
            renderOrder={2}
          />
        </group>
      </group>
    </group>
  );
}

function applyPose(j, pose, legs) {
  j.root.position.set(pose.x, pose.y - pose.hipDrop * 0.35, pose.z);
  j.hips.rotation.set(pose.bodyRoll, pose.bodyYaw, pose.bodyPitch);
  j.spine.rotation.z = pose.bodyPitch * 0.22;
  j.chest.rotation.x = pose.bodyRoll * 0.18;
  j.neck.rotation.set(pose.headRoll * 0.3, pose.headYaw * 0.35, pose.headPitch * 0.45);
  j.head.rotation.set(pose.headRoll, pose.headYaw, pose.headPitch);
  const la = pose.leftArm;
  const ra = pose.rightArm;
  j.lShoulder.quaternion.copy(la.shoulder);
  j.lElbow.rotation.set(0, 0, -la.elbow);
  j.lWrist.rotation.set(0, 0, la.wrist);
  j.rShoulder.quaternion.copy(ra.shoulder);
  j.rElbow.rotation.set(0, 0, -ra.elbow);
  j.rWrist.rotation.set(0, 0, ra.wrist);
  const ll = legs.leftLeg;
  const rl = legs.rightLeg;
  j.lHip.rotation.set(ll.splay, 0, Math.PI + ll.hip);
  j.lKnee.rotation.set(0, 0, -ll.knee);
  j.rHip.rotation.set(rl.splay, 0, Math.PI + rl.hip);
  j.rKnee.rotation.set(0, 0, -rl.knee);
  // The relaxed forefoot trails the downward beat at the ankle.
  j.lFoot.rotation.z = 0.33 - ll.ankle;
  j.rFoot.rotation.z = 0.33 - rl.ankle;
}
function setHighlight(mats, cue, parts) {
  for (const mat of mats) {
    mat.emissive.set('#000000');
    mat.emissiveIntensity = 0;
  }
  if (!cue) return;
  const list = parts[cue];
  if (!list) return;
  for (const mat of list) {
    mat.emissive.set('#8fd0c8');
    mat.emissiveIntensity = 0.7;
  }
}
function Swimmer({
  profile,
  kickProfile,
  clock,
  highlight = null,
  ghost = false,
  errorTint = false,
  zLane = 0,
  onHud,
  target,
}) {
  const joints = useRef({});
  const skin = useMemo(() => makeSkin({ ghost, error: errorTint && !ghost }), [ghost, errorTint]);
  const cap = useMemo(() => makeCap(ghost), [ghost]);
  const suit = useMemo(() => makeSuit(ghost), [ghost]);
  const headMat = useMemo(() => skin.clone(), [skin]);
  const chestMat = useMemo(() => {
    const m = suit.clone();
    if (!ghost) m.color.set('#1b4652');
    return m;
  }, [suit, ghost]);
  const hipMat = useMemo(() => {
    const m = suit.clone();
    if (!ghost) m.color.set('#153642');
    return m;
  }, [suit, ghost]);
  const armMat = useMemo(() => skin.clone(), [skin]);
  const elbowMat = useMemo(() => skin.clone(), [skin]);
  const handMat = useMemo(() => skin.clone(), [skin]);
  const kickMat = useMemo(() => skin.clone(), [skin]);
  const rightElbow = useMemo(() => skin.clone(), [skin]);
  const rightHand = useMemo(() => skin.clone(), [skin]);
  const rightLeg = useMemo(() => skin.clone(), [skin]);
  const rim = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: ghost ? '#9fd8d2' : '#10212a',
        roughness: 0.5,
        transparent: ghost,
        opacity: ghost ? 0.32 : 1,
      }),
    [ghost],
  );
  const goggleMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: ghost ? '#9fd8d2' : '#247e9b',
        roughness: 0.1,
        metalness: 0.35,
        transparent: true,
        opacity: ghost ? 0.28 : 0.78,
        emissive: ghost ? '#000000' : '#2f6f6a',
        emissiveIntensity: ghost ? 0 : 0.2,
      }),
    [ghost],
  );
  const bind = (name) => (node) => {
    if (node) joints.current[name] = node;
  };
  const lastCue = useRef({ cue: Symbol('init'), skin: null });
  useFrame(() => {
    const j = joints.current;
    if (!j.root || !j.hips) return;
    const pose = evaluatePose(profile, clock.current, zLane);
    // A flutter also bobs the torso in the full error model. In the guided
    // comparison, take only the leg angles so the upper bodies stay in sync.
    const legs = kickProfile ? evaluatePose(kickProfile, clock.current, zLane) : pose;
    applyPose(j, pose, legs);
    j.lElbowSkin.bend(pose.leftArm.elbow);
    j.rElbowSkin.bend(pose.rightArm.elbow);
    if (target && !ghost) {
      target.current.set(pose.x + 0.4, pose.y + 0.04, pose.z);
    }
    let cue = ghost ? null : highlight;
    const rightLeads = pose.armPhase < ENTRY_START - 0.5 || pose.armPhase >= ENTRY_START;
    if (cue === 'timing')
      cue = pose.leftEntry ? 'leftTiming' : pose.rightEntry ? 'rightTiming' : null;
    if (cue === 'hand') cue = rightLeads ? 'rightHand' : 'leftHand';
    if (cue === 'elbow') cue = rightLeads ? 'rightElbow' : 'leftElbow';
    if (cue !== lastCue.current.cue || skin !== lastCue.current.skin) {
      lastCue.current = { cue, skin };
      setHighlight(
        [
          headMat,
          chestMat,
          hipMat,
          armMat,
          elbowMat,
          handMat,
          kickMat,
          rightElbow,
          rightHand,
          rightLeg,
          cap,
        ],
        cue,
        {
          head: [headMat, cap],
          chest: [chestMat],
          hips: [hipMat],
          arm: [armMat, elbowMat, handMat, rightElbow, rightHand],
          leftElbow: [elbowMat],
          rightElbow: [rightElbow],
          leftHand: [handMat],
          rightHand: [rightHand],
          leftTiming: [handMat, rightLeg],
          rightTiming: [rightHand, kickMat],
          kick: [kickMat, rightLeg],
        },
      );
    }
    onHud?.(pose);
  }, -1);
  return (
    <group
      name={ghost ? 'ghost-swimmer' : errorTint ? 'error-swimmer' : 'efficient-swimmer'}
      ref={bind('root')}
      position={[6.2, 0.12, 0]}
      scale={1.14}
      renderOrder={2}
    >
      <group name="hips" ref={bind('hips')}>
        <Segment rings={hips} material={hipMat} scale={[0.92, 1, 1.32]} />
        <Leg side="left" bind={bind} suit={hipMat} skin={kickMat} />
        <Leg side="right" bind={bind} suit={hipMat} skin={rightLeg} />
        <group ref={bind('spine')} position={[0.14, 0.03, 0]}>
          <group ref={bind('chest')} position={[0.24, 0.02, 0]}>
            <mesh geometry={chest} material={chestMat} renderOrder={2} />
            <Arm side="left" bind={bind} skin={armMat} elbow={elbowMat} hand={handMat} />
            <Arm side="right" bind={bind} skin={armMat} elbow={rightElbow} hand={rightHand} />

            <group ref={bind('neck')} position={[0.26, 0.04, 0]}>
              <mesh
                position={[-0.045, 0, 0]}
                rotation={[0, 0, -Math.PI / 2]}
                material={headMat}
                renderOrder={2}
              >
                <capsuleGeometry args={[0.051, 0.23, 5, 14]} />
              </mesh>
              <group ref={bind('head')} position={[0.155, 0.015, 0]}>
                <mesh material={headMat} scale={[1.12, 0.94, 0.9]} renderOrder={2}>
                  <sphereGeometry args={[0.118, 18, 16]} />
                </mesh>
                <mesh
                  position={[0.01, 0.035, 0]}
                  material={cap}
                  scale={[1.12, 0.7, 0.98]}
                  renderOrder={2}
                >
                  <sphereGeometry args={[0.122, 18, 14]} />
                </mesh>
                <mesh
                  position={[0.006, -0.012, 0]}
                  rotation={[Math.PI / 2, 0, 0.64]}
                  scale={[1.16, 0.97, 1]}
                  renderOrder={2}
                >
                  <torusGeometry args={[0.112, 0.006, 8, 36, Math.PI * 2 - 1.28]} />
                  <meshStandardMaterial
                    color={ghost ? '#9fd8d2' : '#1a242c'}
                    roughness={0.28}
                    transparent={ghost}
                    opacity={ghost ? 0.3 : 1}
                  />
                </mesh>
                <mesh position={[0.133, -0.012, 0]} material={rim}>
                  <boxGeometry args={[0.01, 0.01, 0.027]} />
                </mesh>
                {[-0.04, 0.04].map((z) => (
                  <mesh
                    key={z}
                    material={rim}
                    position={[0.129, -0.012, z]}
                    rotation={[0, Math.PI / 2, 0]}
                    renderOrder={2}
                  >
                    <torusGeometry args={[0.032, 0.005, 8, 28]} />
                  </mesh>
                ))}
                <mesh position={[0.1, -0.059, 0]} material={headMat} scale={[1.3, 1, 0.75]}>
                  <sphereGeometry args={[0.023, 12, 10]} />
                </mesh>
                <mesh name="mouth" position={[0.028, -0.107, 0]} material={rim} scale={[1, 1, 2.9]}>
                  <sphereGeometry args={[0.006, 12, 8]} />
                </mesh>
                <mesh
                  name="left-goggle"
                  position={[0.1, -0.012, -0.04]}
                  scale={[1.33, 1, 1]}
                  material={goggleMat}
                  renderOrder={2}
                >
                  <sphereGeometry args={[0.032, 12, 10]} />
                </mesh>
                <mesh
                  name="right-goggle"
                  position={[0.1, -0.012, 0.04]}
                  scale={[1.33, 1, 1]}
                  material={goggleMat}
                  renderOrder={2}
                >
                  <sphereGeometry args={[0.032, 12, 10]} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
export { Swimmer };
