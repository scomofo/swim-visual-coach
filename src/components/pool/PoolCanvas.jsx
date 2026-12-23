import { Suspense, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useCoach } from '../../store/coach';
import { evaluateDrag } from '../../lib/swim/drag';
import { evaluatePose } from '../../lib/swim/pose';
import { movementLabel, strokesThisLength } from '../../lib/swim/timeline';
import { getProfile } from '../../lib/swim/profiles';
import { usePlaybackFrame } from '../../hooks/usePlaybackFrame';
import { Swimmer } from './Swimmer';
import { KickScene } from './KickScene';
import { Water } from './Water';
import { Lights, PoolEnv } from './PoolEnv';
import { CameraRig } from './CameraRig';
import { Bubbles, FrontalArea, GuideLine, Splash, Wake } from './Effects';

export function PoolScene() {
  const drill = useCoach((s) => s.drill);
  const mode = useCoach((s) => s.mode);
  const camera = useCoach((s) => s.camera);
  const ghost = useCoach((s) => s.ghost);
  const guides = useCoach((s) => s.guides);
  const highlight = useCoach((s) => s.highlight);
  const setHud = useCoach((s) => s.setHud);
  const clockRef = useCoach((s) => s.clock);
  const playing = useCoach((s) => s.playing);
  const hudTick = useRef(0);
  const lastClock = useRef(null);
  const target = useRef(new THREE.Vector3(6.2, 0.12, 0));
  const compare = drill === 'comparison';
  const closeUp = camera === 'front' && highlight === 'head' && !compare && !ghost;

  const mainProfile = useMemo(
    () => getProfile(drill, compare ? 'correct' : mode),
    [drill, mode, compare],
  );
  const ghostProfile = useMemo(
    () => ({
      ...getProfile(drill, mode === 'correct' ? 'error' : 'correct'),
      travelSpeed: mainProfile.speed,
    }),
    [drill, mode, mainProfile],
  );
  const errorProfile = useMemo(
    () => ({ ...getProfile(drill, 'error'), travelSpeed: mainProfile.speed }),
    [drill, mainProfile],
  );

  usePlaybackFrame(
    (_, dt) => {
      clockRef.current += dt;
    },
    { priority: -2 },
  );

  const publishHud = (pose) => {
    const phase = movementLabel(mainProfile, pose);
    const spl = strokesThisLength(mainProfile, clockRef.current);
    const hud = useCoach.getState();
    // Publish entries and seeks immediately, throttle time and drag between them.
    if (lastClock.current === clockRef && hud.hudPhase === phase && hud.hudSpl === spl) {
      if (hud.hudTime === clockRef.current) return;
      if (playing && ++hudTick.current % 8 !== 0) return;
    }
    lastClock.current = clockRef;
    const other = compare
      ? evaluateDrag(errorProfile, evaluatePose(errorProfile, clockRef.current, 0.72)).total
      : null;
    const drag = evaluateDrag(mainProfile, pose, other);
    setHud(phase, spl, drag, clockRef.current);
  };

  return (
    <>
      <Lights />
      <Water clock={clockRef} />
      <CameraRig
        view={camera}
        closeUp={closeUp}
        target={target}
        paired={compare || ghost}
        laneCenter={compare ? 0 : -0.31}
      />

      <PoolEnv view={camera} />
      {compare ? (
        <>
          <Swimmer
            profile={mainProfile}
            clock={clockRef}
            zLane={-0.72}
            highlight={highlight}
            target={target}
            onHud={publishHud}
          />
          <Swimmer profile={errorProfile} clock={clockRef} zLane={0.72} errorTint />
          <Splash clock={clockRef} profile={errorProfile} zLane={0.72} />
          <Splash clock={clockRef} profile={mainProfile} zLane={-0.72} />
          <Wake clock={clockRef} profile={mainProfile} zLane={-0.72} />
          <Wake clock={clockRef} profile={errorProfile} zLane={0.72} />
          <FrontalArea
            clock={clockRef}
            profile={mainProfile}
            zLane={-0.72}
            visible={guides && camera === 'front'}
          />
          <FrontalArea
            clock={clockRef}
            profile={errorProfile}
            zLane={0.72}
            visible={guides && camera === 'front'}
          />
        </>
      ) : (
        <>
          {ghost ? <Swimmer profile={ghostProfile} clock={clockRef} ghost zLane={-0.62} /> : null}
          <Swimmer
            profile={mainProfile}
            clock={clockRef}
            highlight={highlight}
            errorTint={mode === 'error'}
            target={target}
            onHud={publishHud}
          />
          <Splash clock={clockRef} profile={mainProfile} />
          <Wake clock={clockRef} profile={mainProfile} />
          <FrontalArea
            clock={clockRef}
            profile={mainProfile}
            visible={guides && camera === 'front' && !closeUp}
          />
        </>
      )}

      <Bubbles clock={clockRef} profile={mainProfile} target={target} />
      <GuideLine target={target} visible={guides && !closeUp} />
    </>
  );
}

export function PoolCanvas({ canvasRef }) {
  const guide = useCoach((s) => s.guide);
  return (
    <Canvas
      ref={canvasRef}
      className="h-full w-full touch-pan-y"
      dpr={[1, 1.75]}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      }}
      camera={{ fov: 34, near: 0.12, far: 90, position: [5.2, 0.7, 3.2] }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#061018');
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.1;
        scene.fog = new THREE.Fog('#123440', 18, 40);
      }}
    >
      <Suspense fallback={null}>
        {guide ? <KickScene guide={guide} /> : <PoolScene />}
      </Suspense>
    </Canvas>
  );
}
