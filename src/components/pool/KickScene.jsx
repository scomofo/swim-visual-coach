import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProfile } from '../../lib/swim/profiles';
import { useCoach } from '../../store/coach';
import { Lights } from './PoolEnv';
import { Swimmer } from './Swimmer';
import { Water } from './Water';

const efficient = getProfile('twoBeatKick', 'correct');
// Hold the travel, body roll and hand timing constant in the comparison.
const { kickMode, kickAmp, kickHz, kickKnee, kickSplay } = getProfile('twoBeatKick', 'error');
const flutter = { ...efficient, kickMode, kickAmp, kickHz, kickKnee, kickSplay };

const parts = {
  leftHand: ['left-hand'],
  rightHand: ['right-hand'],
  leftFoot: ['left-foot'],
  rightFoot: ['right-foot'],
  leftTiming: ['left-hand', 'right-foot'],
  rightTiming: ['right-hand', 'left-foot'],
  hips: ['hips'],
};

// Stable camera offsets keep the direction of travel toward screen right.
// Each setting specifies the minimum visible half-width and half-height.
const shots = {
  quarter: { offset: [-0.55, 0.68, 1], width: 1.45, height: 0.87, center: 0.08 },
  overhead: { offset: [0, 1, 0.001], width: 1.48, height: 0.96 },
  paired: { offset: [0, 1, 0.14], width: 1.57, height: 1.395 },
  side: { offset: [0, 0.16, 1], width: 1.48, height: 0.9 },
  under: { offset: [-0.28, -1.1, 1], width: 1.48, height: 0.955, center: 0.18 },
  hand: { offset: [0.4, 0.65, 1], width: 0.69, height: 0.45 },
  foot: { offset: [-0.37, -0.48, 1], width: 0.64, height: 0.4 },
};

function KickCamera({ body, view, targets }) {
  const aim = useMemo(() => new THREE.Vector3(), []);
  const local = useMemo(() => new THREE.Vector3(), []);
  const shot = shots[view] ?? shots.side;
  useFrame(({ camera }) => {
    const root = body.current.getObjectByName('efficient-swimmer');
    aim.set(root.position.x + (shot.center ?? 0.195), -0.07, view === 'paired' ? 0.04 : 0);
    if (view === 'hand' || view === 'foot') {
      const part = targets.find((name) => name.endsWith(view));
      const focus = part ?? (view === 'hand' ? 'right-hand' : 'left-foot');
      root.getObjectByName(focus).getWorldPosition(local);
      // Hold the pool in frame while following the moving limb.
      if (view === 'hand') aim.set(local.x - 0.13, local.y * 0.82, local.z * 0.86);
      else aim.set(local.x + 0.18, local.y * 0.56, local.z * 0.65);
    }
    const distance =
      Math.max(shot.width / camera.aspect, shot.height) /
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.fromArray(shot.offset).setLength(distance).add(aim);
    camera.lookAt(aim);
  });
  return null;
}

const STEPS = 18;
const fade = new Float32Array(STEPS * 4);
for (let i = 0; i < STEPS; i++) fade.set([1, 1, 1, 1 - i / STEPS], i * 4);

// A short fading trace in actual pool coordinates. It freezes with the
// playhead, and clears on reverse seeks, cuts, loop boundaries and lane wraps.
function Landmark({ body, name, clock, trace }) {
  const ring = useRef();
  const trail = useRef();
  const last = useRef(null);
  const material = name.endsWith('foot') ? '#ffbf76' : '#87f5df';
  const size = name === 'hips' ? 0.21 : 0.15;
  const positions = useMemo(() => new Float32Array(STEPS * 3), []);
  useFrame(({ camera }) => {
    const marker = ring.current;
    body.current.getObjectByName(name).getWorldPosition(marker.position);
    marker.quaternion.copy(camera.quaternion);
    if (!trail.current || clock.current === last.current) return;
    const stamp = trail.current;
    const { x, y, z } = marker.position;
    const delta = clock.current - last.current;
    if (last.current === null || delta < 0 || delta > 0.2 || Math.abs(x - positions[0]) > 1.2) {
      for (let i = 0; i < STEPS; i++) positions.set([x, y, z], i * 3);
    } else if (delta < 0.018) return;
    positions.copyWithin(3, 0, -3);
    positions.set([x, y, z]);
    last.current = clock.current;
    stamp.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <>
      <group ref={ring} name={'mark-' + name} scale={size}>
        <mesh renderOrder={5}>
          <ringGeometry args={[0.93, 1, 64]} />
          <meshBasicMaterial
            transparent
            color={material}
            toneMapped={false}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>
        <mesh renderOrder={4}>
          <ringGeometry args={[0.81, 1.09, 64]} />
          <meshBasicMaterial
            transparent
            color={material}
            opacity={0.21}
            toneMapped={false}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>
      </group>
      {trace && (
        <points name={'trace-' + name} ref={trail} frustumCulled={false} renderOrder={3}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[fade, 4]} />
          </bufferGeometry>
          <pointsMaterial
            color={material}
            size={0.024}
            vertexColors
            transparent
            opacity={0.7}
            toneMapped={false}
            depthWrite={false}
          />
        </points>
      )}
    </>
  );
}

// Shallow tile lines give a depth and motion reference even in the side
// view. Fade them toward the waterline to keep the arm silhouette clear.
function Backdrop() {
  return (
    <mesh position={[12.5, 0, -2.6]}>
      <planeGeometry args={[40, 16]} />
      <shaderMaterial
        vertexShader={`varying vec2 wall;
          void main() {
            wall = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`}
        fragmentShader={`varying vec2 wall;
          void main() {
            float y = wall.y;
            float glow = exp(-1.5 * abs(y));
            vec2 edge = abs(fract(wall * 3.) - .5);
            float grout = smoothstep(.47, .5, max(edge.x, edge.y));
            vec3 deep = vec3(.034, .116, .16);
            vec3 pool = mix(deep, vec3(.03, .35, .41), glow * .76);
            pool *= 1. - grout * .12 * (1. - glow);
            vec3 air = mix(vec3(.024, .063, .094), vec3(.067, .18, .21), glow);
            vec3 color = mix(pool, air, smoothstep(-.01, .01, y));
            color += vec3(.27, .48, .52) * exp(-65. * abs(y));
            gl_FragColor = vec4(color, 1.);
          }`}
      />
    </mesh>
  );
}

export function KickScene({ guide }) {
  const body = useRef();
  const reduced = useCoach((s) => guide.reduced ?? s.reducedMotion);
  const { clock, paired, highlight, trails } = guide;
  const view = paired ? 'paired' : guide.view;
  const targets = parts[highlight] ?? [];
  const trace = trails && !reduced;
  return (
    <>
      <Lights />
      <Water clock={clock} />
      {/* A cutaway lane keeps the closest wall and lane ropes out of the shot. */}
      <Backdrop />
      {paired && (
        <mesh position={[12.5, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[28, 0.013]} />
          <meshBasicMaterial color="#93d7d3" transparent opacity={0.52} />
        </mesh>
      )}
      <group ref={body}>
        <Swimmer profile={efficient} clock={clock} zLane={paired ? -0.55 : 0} />
      </group>
      {paired && (
        <Swimmer profile={efficient} kickProfile={flutter} clock={clock} errorTint zLane={0.55} />
      )}
      <KickCamera body={body} view={view} targets={targets} />
      {targets.map((name) => (
        <Landmark
          key={[name, view, guide.run, trace].join('-')}
          body={body}
          name={name}
          clock={clock}
          trace={trace}
        />
      ))}
    </>
  );
}
