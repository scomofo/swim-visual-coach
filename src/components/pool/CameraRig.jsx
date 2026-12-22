import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useCoach } from "../../store/coach";
function writeViewOffset(view, t, desired, look) {
  switch (view) {
    case "quarter":
      desired.set(t.x - 1.55, 0.92, 2.45);
      look.set(t.x + 0.7, 0.06, t.z);
      break;
    case "overhead":
      desired.set(t.x + 0.15, 4.8, 0.08);
      look.set(t.x + 0.2, 0, t.z);
      break;
    case "front":
      desired.set(t.x + 2.85, 0.48, 0.95);
      look.set(t.x + 0.1, 0.06, t.z);
      break;
    case "under":
      desired.set(t.x - 0.15, -0.95, 2.05);
      look.set(t.x + 0.95, 0.04, t.z);
      break;
    case "side":
    default:
      desired.set(t.x - 0.2, 0.68, 3.05);
      look.set(t.x + 0.5, 0.05, t.z);
      break;
  }
}
function CameraRig({
  view,
  target,
  paired = false,
  closeUp = false,
  laneCenter = 0
}) {
  const { camera } = useThree();
  const reducedMotion = useCoach((s) => s.reducedMotion);
  const inited = useRef(false);
  const lastView = useRef(view);
  const lastPaired = useRef(paired);
  const lastX = useRef(null);
  const desired = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const currentLook = useRef(new THREE.Vector3());
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    const t = target.current;
    if (closeUp) {
      // At water level the lenses are legible on either side of a breath.
      look.current.set(t.x + 0.54, 0, t.z);
      desired.current.set(t.x + 1.78, 0.075, t.z);
    } else {
      writeViewOffset(view, t, desired.current, look.current);
      // Frame the entire single or paired swimmer while preserving view direction.
      const halfFov = Math.atan(
        Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * Math.min(1, camera.aspect),
      );
      desired.current.sub(look.current).normalize();
      look.current.set(t.x - 0.25, 0, paired ? laneCenter : t.z);
      // The paired head-on view must also clear the extended fingertips.
      const radius = paired ? (view === "front" ? 2.18 : 1.9) : 1.55;
      desired.current.multiplyScalar(radius / Math.sin(halfFov)).add(look.current);
    }
    // Snap on lane resets and phase jumps so the paused swimmer stays in frame.
    const jumped = lastX.current !== null && Math.abs(t.x - lastX.current) > 0.4;
    lastX.current = t.x;
    const pairingChanged = lastPaired.current !== paired;
    lastPaired.current = paired;
    if (!inited.current || reducedMotion || jumped || pairingChanged) {
      camera.position.copy(desired.current);
      currentLook.current.copy(look.current);
      camera.lookAt(currentLook.current);
      inited.current = true;
      lastView.current = view;
      return;
    }
    const switched = lastView.current !== view;
    lastView.current = view;
    const k = switched ? 8.5 : view === "overhead" ? 3.2 : 4.8;
    const alpha = 1 - Math.exp(-k * d);
    camera.position.lerp(desired.current, alpha);
    currentLook.current.lerp(look.current, alpha);
    camera.lookAt(currentLook.current);
  });
  return null;
}
export {
  CameraRig
};
