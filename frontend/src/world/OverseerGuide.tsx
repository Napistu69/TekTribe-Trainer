import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FP_FOV } from './cameraMode';
import { PALETTE } from './stonecrestPalette';
import { cloneGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';

export const AE_RELIC_GLB = '/assets/3d/guides/ae-relic_v02.glb';

const IDLE_HEIGHT_M = 0.15;
const ACTIVE_HEIGHT_M = 0.28;
const IDLE_DISTANCE = 1.25;
const IDLE_Z = -IDLE_DISTANCE;
const ACTIVE_LOCAL = new THREE.Vector3(-0.34, 0.02, -1.1);
const CORNER_LEFT_FRAC = 0.09;
const CORNER_TOP_FRAC = 0.11;
const PIN_DAMP = 28;
const GLIDE_DAMP = 5.4;
const BOB_IDLE_M = 0.012;
const BOB_ACTIVE_M = 0.028;
const THREE_QUARTER_YAW = THREE.MathUtils.degToRad(18);
const MICRO_SWAY_RAD = 0.028;
const SPEAK_NOD_RAD = 0.022;
const SCAN_PULSE_S = 0.7;
const TEK_CYAN = PALETTE.scanPulse;
const SPEAK_WARMTH = '#C9A36A';
const LOCAL_Y = new THREE.Vector3(0, 1, 0);
const HUD_CLEARANCE_PX = 64;

interface PreparedRelic {
  root: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  nativeHeight: number;
}

function cloneRelicMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const materials: THREE.MeshStandardMaterial[] = [];
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.raycast = () => undefined;
    mesh.frustumCulled = false;
    if (!mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone();
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    list.forEach((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      if (!standard.isMeshStandardMaterial) return;
      standard.emissive = new THREE.Color(TEK_CYAN);
      standard.emissiveIntensity = 0;
      materials.push(standard);
    });
  });
  return materials;
}

function prepareRelic(gltfScene: THREE.Group): PreparedRelic {
  const cloned = gltfScene;
  const materials = cloneRelicMaterials(cloned);
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  cloned.position.sub(center);

  const root = new THREE.Group();
  root.add(cloned);
  const nativeHeight = Math.max(size.y, 1e-6);
  root.scale.setScalar(IDLE_HEIGHT_M / nativeHeight);
  return { root, materials, nativeHeight };
}

function scanPulseAmount(scanning: boolean, scanAge: number): number {
  if (!scanning || scanAge < 0) return 0;
  const intro = scanAge <= SCAN_PULSE_S ? Math.sin((scanAge / SCAN_PULSE_S) * Math.PI) : 0;
  const sustain = 0.42 + 0.38 * (0.5 + 0.5 * Math.sin(scanAge * 7.4));
  return Math.max(intro, sustain);
}

function cameraHalfExtents(
  camera: THREE.Camera,
  width: number,
  height: number,
  distance: number,
): { halfW: number; halfH: number } {
  const perspective = camera as THREE.PerspectiveCamera;
  const fov = perspective.isPerspectiveCamera ? perspective.fov : FP_FOV;
  const halfH = Math.tan(THREE.MathUtils.degToRad(fov) * 0.5) * distance;
  const aspect = perspective.isPerspectiveCamera && perspective.aspect > 0
    ? perspective.aspect
    : width / Math.max(1, height);
  return { halfW: halfH * aspect, halfH };
}

function cornerLimits(
  camera: THREE.Camera,
  width: number,
  height: number,
  distance: number,
  relicHeight: number,
): { halfW: number; halfH: number; leftLimit: number; rightLimit: number; topLimit: number; bottomLimit: number } {
  const { halfW, halfH } = cameraHalfExtents(camera, width, height, distance);
  const relicHalf = relicHeight * 0.56;
  const pad = 0.028;
  const hudFrac = Math.min(0.32, HUD_CLEARANCE_PX / Math.max(1, height));
  return {
    halfW,
    halfH,
    leftLimit: -halfW + relicHalf + pad,
    rightLimit: halfW - relicHalf - pad,
    topLimit: halfH * (1 - 2 * hudFrac) - relicHalf - pad,
    bottomLimit: -halfH + relicHalf + pad,
  };
}

function pinIdleCorner(
  out: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
  relicHeight: number,
): THREE.Vector3 {
  const { halfW, halfH, leftLimit, rightLimit, topLimit, bottomLimit } = cornerLimits(
    camera,
    width,
    height,
    IDLE_DISTANCE,
    relicHeight,
  );
  const desiredX = -halfW * (1 - 2 * CORNER_LEFT_FRAC);
  const desiredY = halfH * (1 - 2 * CORNER_TOP_FRAC);
  const x = THREE.MathUtils.clamp(desiredX, leftLimit, Math.min(-0.12, rightLimit));
  const y = THREE.MathUtils.clamp(desiredY, bottomLimit, Math.max(bottomLimit, topLimit));
  return out.set(x, y, IDLE_Z);
}

function fitLocalOffset(
  out: THREE.Vector3,
  desired: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
  relicHeight: number,
  keepUpperLeft: boolean,
): THREE.Vector3 {
  const distance = Math.abs(desired.z);
  const { leftLimit, rightLimit, topLimit, bottomLimit } = cornerLimits(
    camera,
    width,
    height,
    distance,
    relicHeight,
  );
  const x = THREE.MathUtils.clamp(desired.x, leftLimit, keepUpperLeft ? Math.min(-0.16, rightLimit) : rightLimit);
  const y = THREE.MathUtils.clamp(desired.y, bottomLimit, Math.max(bottomLimit, topLimit));
  return out.set(x, y, desired.z);
}

function FallbackOverseer({ avatar }: { avatar: Vec2 }) {
  const ring = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ring.current) return;
    const breath = 1 + Math.sin(clock.elapsedTime * 2.1) * 0.08;
    ring.current.scale.set(breath, breath, breath);
    const material = ring.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.45 + Math.sin(clock.elapsedTime * 2.1) * 0.18;
  });

  return (
    <group position={[avatar.x - 1.4, 0, avatar.z - 1.1]}>
      <mesh
        ref={ring}
        position={[0, 0.1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => undefined}
      >
        <ringGeometry args={[0.42, 0.58, 20]} />
        <meshBasicMaterial color={PALETTE.overseerRing} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.35, 0]} raycast={() => undefined}>
        <octahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial
          color="#9FE7C8"
          emissive="#6FA36A"
          emissiveIntensity={0.7}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

export function OverseerGuide({
  scanning,
  scanAge,
  speaking = false,
  avatar,
}: {
  scanning: boolean;
  scanAge: number;
  speaking?: boolean;
  avatar: Vec2;
}) {
  const gltf = useGLB(AE_RELIC_GLB);
  const prepared = useMemo(() => (gltf ? prepareRelic(cloneGltfScene(gltf)) : null), [gltf]);
  const { camera, size } = useThree();
  const anchor = useRef<THREE.Group>(null);
  const idle = useRef<THREE.Group>(null);
  const snapped = useRef(false);
  const present = useRef(0);
  const target = useMemo(() => new THREE.Vector3(), []);
  const local = useMemo(() => new THREE.Vector3(), []);
  const idleFit = useMemo(() => new THREE.Vector3(), []);
  const activeFit = useMemo(() => new THREE.Vector3(), []);
  const yawQuat = useMemo(() => new THREE.Quaternion(), []);
  const swayQuat = useMemo(() => new THREE.Quaternion(), []);
  const swayEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  const cyan = useMemo(() => new THREE.Color(TEK_CYAN), []);
  const warmth = useMemo(() => new THREE.Color(SPEAK_WARMTH), []);

  useFrame(({ clock }, dt) => {
    const group = anchor.current;
    const body = idle.current;
    if (!group || !body || !prepared) return;

    const active = scanning || speaking;
    const presentTarget = active ? 1 : 0;
    present.current += (presentTarget - present.current) * (1 - Math.exp(-GLIDE_DAMP * dt));
    if (Math.abs(present.current - presentTarget) < 0.001) present.current = presentTarget;
    const blend = present.current;
    const height = THREE.MathUtils.lerp(IDLE_HEIGHT_M, ACTIVE_HEIGHT_M, blend);
    prepared.root.scale.setScalar(height / prepared.nativeHeight);

    pinIdleCorner(idleFit, camera, size.width, size.height, IDLE_HEIGHT_M);
    fitLocalOffset(activeFit, ACTIVE_LOCAL, camera, size.width, size.height, ACTIVE_HEIGHT_M, false);
    local.lerpVectors(idleFit, activeFit, blend);
    local.applyQuaternion(camera.quaternion);
    target.copy(camera.position).add(local);

    if (!snapped.current) {
      group.position.copy(target);
      snapped.current = true;
    } else {
      const damp = blend < 0.08 && !active ? PIN_DAMP : Math.max(PIN_DAMP * 0.55, GLIDE_DAMP + 8);
      const alpha = 1 - Math.exp(-damp * dt);
      group.position.lerp(target, alpha);
    }

    const t = clock.elapsedTime;
    const pulse = scanPulseAmount(scanning, scanAge);
    const bobAmp = THREE.MathUtils.lerp(BOB_IDLE_M, BOB_ACTIVE_M, blend);
    body.position.set(
      Math.sin(t * 0.55) * 0.006,
      Math.sin(t * (scanning ? 2.1 : 1.35)) * bobAmp,
      Math.cos(t * 0.42) * 0.004,
    );

    const sway = Math.min(MICRO_SWAY_RAD, 0.03);
    const nod = speaking && !scanning ? Math.sin(t * 2.35) * SPEAK_NOD_RAD : 0;
    swayEuler.set(
      Math.sin(t * 0.62) * sway * 0.55 + nod,
      Math.sin(t * 0.48) * sway,
      0,
    );
    swayQuat.setFromEuler(swayEuler);

    yawQuat.setFromAxisAngle(LOCAL_Y, THREE_QUARTER_YAW);
    group.quaternion.copy(camera.quaternion).multiply(yawQuat).multiply(swayQuat);

    const speakGlow = speaking ? 0.22 + 0.08 * (0.5 + 0.5 * Math.sin(t * 2.4)) : 0;
    prepared.materials.forEach((material) => {
      if (scanning) {
        material.emissive.copy(cyan);
        material.emissiveIntensity = pulse * 1.25;
      } else if (speaking) {
        material.emissive.copy(warmth);
        material.emissiveIntensity = speakGlow;
      } else {
        material.emissive.copy(cyan);
        material.emissiveIntensity = 0;
      }
    });
  });

  if (!prepared) return <FallbackOverseer avatar={avatar} />;

  return (
    <group ref={anchor} frustumCulled={false}>
      <group ref={idle} frustumCulled={false}>
        <primitive object={prepared.root} />
      </group>
    </group>
  );
}
