import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  GROUND_SKIRT_COLOR,
  GROUND_SKIRT_OUTER_COLOR,
  GROUND_SKIRT_RADIUS_M,
  GROUND_SKIRT_Y,
  PLAYABLE_FLOOR_EDGE_M,
  RIDGE_MAX_HEIGHT_M,
  RIDGE_RING_INNER_M,
  RIDGE_RING_OUTER_M,
  RIDGE_SINK_Y,
  SKY_DOME_RADIUS,
  SKY_HORIZON_Y,
  STONECREST_SKY_URL,
  TEK_DOME_RADIUS,
  configureSkyTexture,
  createTekBarrierMaterial,
  disposeSkyResources,
  updateTekBarrierUniforms,
} from './stonecrestContainment';

const IGNORE_RAYCAST = () => undefined;

export function StonecrestSkyDome() {
  const textureRef = useRef<THREE.Texture | null>(null);
  const geometry = useMemo(() => new THREE.SphereGeometry(SKY_DOME_RADIUS, 48, 32), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#6d7c8c',
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.load(STONECREST_SKY_URL, (loaded) => {
      if (cancelled) {
        loaded.dispose();
        return;
      }
      configureSkyTexture(loaded);
      material.map = loaded;
      material.color.set('#ffffff');
      material.needsUpdate = true;
      textureRef.current = loaded;
    });
    return () => {
      cancelled = true;
    };
  }, [material]);

  useLayoutEffect(() => () => {
    disposeSkyResources({ geometry, material, texture: textureRef.current });
    textureRef.current = null;
  }, [geometry, material]);

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[0, SKY_HORIZON_Y, 0]}
      frustumCulled={false}
      renderOrder={-20}
      raycast={IGNORE_RAYCAST}
    />
  );
}

export function StonecrestGroundSkirt() {
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, GROUND_SKIRT_Y, 0]}
        frustumCulled={false}
        raycast={IGNORE_RAYCAST}
      >
        <circleGeometry args={[GROUND_SKIRT_RADIUS_M, 72]} />
        <meshStandardMaterial
          color={GROUND_SKIRT_COLOR}
          roughness={0.98}
          metalness={0}
          fog
        />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, GROUND_SKIRT_Y - 0.012, 0]}
        frustumCulled={false}
        raycast={IGNORE_RAYCAST}
      >
        <ringGeometry args={[PLAYABLE_FLOOR_EDGE_M + 8, GROUND_SKIRT_RADIUS_M, 72]} />
        <meshStandardMaterial
          color={GROUND_SKIRT_OUTER_COLOR}
          roughness={1}
          metalness={0}
          fog
          transparent
          opacity={0.42}
        />
      </mesh>
    </group>
  );
}

export function BasaltRidgeRing() {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const count = 28;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + 0.07;
      const radius = RIDGE_RING_INNER_M + (i % 5) * ((RIDGE_RING_OUTER_M - RIDGE_RING_INNER_M) / 5);
      const width = 10 + (i % 4) * 1.8;
      const height = Math.min(RIDGE_MAX_HEIGHT_M, 2.15 + (i % 6) * 0.24);
      const depth = 5.4 + (i % 3) * 1.2;
      const ridge = new THREE.BoxGeometry(width, height, depth);
      ridge.rotateY(angle + (i % 2 === 0 ? 0.22 : -0.16));
      ridge.translate(
        Math.sin(angle) * radius,
        RIDGE_SINK_Y + height * 0.42,
        Math.cos(angle) * radius,
      );
      parts.push(ridge);
      if (i % 2 === 0) {
        const cap = new THREE.BoxGeometry(width * 0.48, height * 0.28, depth * 0.55);
        cap.rotateY(angle - 0.08);
        cap.translate(
          Math.sin(angle) * (radius + 2.1),
          RIDGE_SINK_Y + height * 0.62,
          Math.cos(angle) * (radius + 2.1),
        );
        parts.push(cap);
      }
      if (i % 3 === 0) {
        const spurHeight = 1.35 + (i % 4) * 0.18;
        const spur = new THREE.ConeGeometry(1.6 + (i % 3) * 0.25, spurHeight, 5);
        spur.translate(
          Math.sin(angle + 0.08) * (radius - 4.5),
          RIDGE_SINK_Y + spurHeight * 0.42,
          Math.cos(angle + 0.08) * (radius - 4.5),
        );
        parts.push(spur);
      }
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((part) => part.dispose());
    return merged ?? new THREE.BoxGeometry(1, 1, 1);
  }, []);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} frustumCulled={false} raycast={IGNORE_RAYCAST}>
      <meshStandardMaterial color="#3E3934" roughness={0.97} metalness={0.04} fog />
    </mesh>
  );
}

export function TekContainmentDome({ playerX, playerZ }: { playerX: number; playerZ: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const geometry = useMemo(
    () => new THREE.SphereGeometry(TEK_DOME_RADIUS, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.52),
    [],
  );
  const material = useMemo(() => createTekBarrierMaterial(TEK_DOME_RADIUS), []);

  useLayoutEffect(() => () => {
    disposeSkyResources({ geometry, material });
  }, [geometry, material]);

  useFrame(({ clock }) => {
    const uniforms = material.uniforms as ReturnType<typeof createTekBarrierMaterial>['uniforms'] & {
      uTime: { value: number };
    };
    updateTekBarrierUniforms(
      uniforms as Parameters<typeof updateTekBarrierUniforms>[0],
      playerX,
      playerZ,
      clock.elapsedTime,
      camera.position.y,
    );
  });

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={4}
      raycast={IGNORE_RAYCAST}
    />
  );
}
