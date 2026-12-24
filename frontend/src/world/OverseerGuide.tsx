import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PALETTE } from './stonecrestPalette';
import { cloneGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';

export const AE_RELIC_GLB = '/assets/3d/guides/ae-relic_v02.glb';

const RELIC_HEIGHT_M = 0.3;
const HOVER_LOCAL = new THREE.Vector3(-0.36, -0.2, -1.15);
const FOLLOW_DAMP = 5;
const BOB_AMP_M = 0.025;
const THREE_QUARTER_YAW = THREE.MathUtils.degToRad(18);
const SCAN_PULSE_S = 0.7;
const SCAN_LIFT_M = 0.055;
const TEK_CYAN = PALETTE.scanPulse;
const PLUS_Z = new THREE.Vector3(0, 0, 1);

interface PreparedRelic {
  root: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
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
  root.scale.setScalar(RELIC_HEIGHT_M / nativeHeight);
  return { root, materials };
}

function scanPulseAmount(scanning: boolean, scanAge: number): number {
  if (!scanning || scanAge < 0 || scanAge > SCAN_PULSE_S) return 0;
  return Math.sin((scanAge / SCAN_PULSE_S) * Math.PI);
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
  avatar,
}: {
  scanning: boolean;
  scanAge: number;
  avatar: Vec2;
}) {
  const gltf = useGLB(AE_RELIC_GLB);
  const prepared = useMemo(() => (gltf ? prepareRelic(cloneGltfScene(gltf)) : null), [gltf]);
  const { camera } = useThree();
  const anchor = useRef<THREE.Group>(null);
  const idle = useRef<THREE.Group>(null);
  const snapped = useRef(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  const local = useMemo(() => new THREE.Vector3(), []);
  const toCamera = useMemo(() => new THREE.Vector3(), []);
  const faceQuat = useMemo(() => new THREE.Quaternion(), []);
  const yawQuat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(({ clock }, dt) => {
    const group = anchor.current;
    const body = idle.current;
    if (!group || !body || !prepared) return;

    local.copy(HOVER_LOCAL).applyQuaternion(camera.quaternion);
    target.copy(camera.position).add(local);

    if (!snapped.current) {
      group.position.copy(target);
      snapped.current = true;
    } else {
      const alpha = 1 - Math.exp(-FOLLOW_DAMP * dt);
      group.position.lerp(target, alpha);
    }

    const t = clock.elapsedTime;
    const pulse = scanPulseAmount(scanning, scanAge);
    body.position.set(
      Math.sin(t * 0.55) * 0.012,
      Math.sin(t * 1.35) * BOB_AMP_M + pulse * SCAN_LIFT_M,
      Math.cos(t * 0.42) * 0.008,
    );
    body.rotation.set(
      Math.sin(t * 0.62) * 0.035,
      Math.sin(t * 0.48) * 0.04,
      Math.sin(t * 0.7) * 0.03,
    );

    toCamera.copy(camera.position).sub(group.position);
    if (toCamera.lengthSq() > 1e-8) {
      toCamera.normalize();
      faceQuat.setFromUnitVectors(PLUS_Z, toCamera);
      yawQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, THREE_QUARTER_YAW);
      group.quaternion.copy(faceQuat).multiply(yawQuat);
    }

    prepared.materials.forEach((material) => {
      material.emissiveIntensity = pulse * 1.25;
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
