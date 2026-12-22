import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneGltfScene, useGLB } from './useGLB';
import { TIER_FEEL, type ToolTier } from './types';

export function FirstPersonViewmodel({
  tier,
  swing,
  hitstop,
  moving,
}: {
  tier: ToolTier;
  swing: number;
  hitstop: boolean;
  moving: boolean;
}) {
  const { camera } = useThree();
  const root = useRef<THREE.Group>(null);
  const hold = useRef<THREE.Group>(null);
  const swingAge = useRef(0);
  const gltf = useGLB(`/assets/3d/tools/pickaxe_${tier}_v02.glb`);
  const scene = useMemo(() => (gltf ? cloneGltfScene(gltf) : null), [gltf]);
  const feel = TIER_FEEL[tier];

  useFrame(({ clock }, dt) => {
    const anchor = root.current;
    const hand = hold.current;
    if (!anchor || !hand) return;
    anchor.position.copy(camera.position);
    anchor.quaternion.copy(camera.quaternion);

    if (swing > 0) swingAge.current += dt * 1000;
    else swingAge.current = 0;

    const t = clock.elapsedTime;
    const breath = Math.sin(t * 1.55) * 0.012;
    const stride = moving ? Math.sin(t * 9.4) : 0;
    const swingMs = feel.swingMs;
    const phase = swing > 0 ? Math.min(1, swingAge.current / Math.max(120, swingMs * 0.55)) : 0;
    const arc = hitstop ? 1 : Math.sin(phase * Math.PI);
    const tekPulse = tier === 'tek' && swing > 0 ? 1.04 : 1;

    hand.position.set(
      0.36 + stride * 0.02,
      -0.34 + breath + Math.abs(stride) * 0.018,
      -0.62,
    );
    hand.rotation.set(
      0.55 + arc * 0.85,
      0.18,
      -0.55 + stride * 0.05,
    );
    hand.scale.setScalar(0.78 * tekPulse);
  });

  const glow = tier === 'tek' && swing > 0;

  return (
    <group ref={root} frustumCulled={false}>
      <group ref={hold} frustumCulled={false}>
        {scene ? (
          <primitive object={scene} />
        ) : (
          <group>
            <mesh position={[0, 0.28, 0]}>
              <cylinderGeometry args={[0.035, 0.04, 0.7, 6]} />
              <meshStandardMaterial color="#6B4A2A" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}>
              <boxGeometry args={[0.08, 0.38, 0.12]} />
              <meshStandardMaterial
                color={tier === 'tek' ? '#7FE7F2' : tier === 'metal' ? '#C47A3A' : '#8A8178'}
                roughness={0.55}
                metalness={0.2}
                emissive={glow ? '#5FD3DC' : '#000000'}
                emissiveIntensity={glow ? 0.8 : 0}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
