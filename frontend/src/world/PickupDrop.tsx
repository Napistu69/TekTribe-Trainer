import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { NodeType, Vec2, WorldNode } from './types';

const FALLBACK_NODE_TYPE: NodeType = 'stone_outcrop';

export function nodeTypeForPickup(nodes: WorldNode[], from: Vec2): NodeType {
  let best: WorldNode | null = null;
  let bestDist = 0.35;
  for (const node of nodes) {
    const dist = Math.hypot(node.x - from.x, node.z - from.z);
    if (dist <= bestDist) {
      best = node;
      bestDist = dist;
    }
  }
  return best?.type ?? FALLBACK_NODE_TYPE;
}

function StoneNugget({ scale }: { scale: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[0.35, 0.55, 0.2]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial color="#B7A48A" roughness={0.94} metalness={0.02} />
      </mesh>
      <mesh position={[0.07, -0.02, 0.03]} rotation={[0.8, 0.2, 0.5]} scale={0.62} frustumCulled={false}>
        <icosahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color="#A89880" roughness={0.96} metalness={0.01} />
      </mesh>
    </group>
  );
}

function CopperNugget({ scale }: { scale: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[0.4, 0.3, 0.15]} scale={0.82} frustumCulled={false}>
        <dodecahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#4A3A30" roughness={0.88} metalness={0.12} />
      </mesh>
      <mesh position={[0.055, 0.03, 0.02]} rotation={[0.2, 0.7, 0.4]} scale={[1.15, 0.86, 1.0]} frustumCulled={false}>
        <octahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial color="#C66D3B" roughness={0.34} metalness={0.74} />
      </mesh>
      <mesh position={[-0.045, 0.02, -0.03]} rotation={[0.6, 0.1, 0.8]} scale={0.82} frustumCulled={false}>
        <tetrahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#D9854B" roughness={0.28} metalness={0.8} />
      </mesh>
    </group>
  );
}

function CrystalShard({ scale }: { scale: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[0.15, 0.4, 0.08]} frustumCulled={false}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial
          color="#36D4D0"
          emissive="#5BE7E2"
          emissiveIntensity={0.38}
          roughness={0.22}
          metalness={0.08}
        />
      </mesh>
      <mesh position={[0.055, 0.045, -0.02]} rotation={[0.5, 0.2, 0.7]} scale={[0.55, 1.15, 0.55]} frustumCulled={false}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial
          color="#5BE7E2"
          emissive="#36D4D0"
          emissiveIntensity={0.28}
          roughness={0.18}
          metalness={0.1}
        />
      </mesh>
    </group>
  );
}

function GeodeFragment({ scale }: { scale: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[0.5, 0.25, 0.3]} frustumCulled={false}>
        <sphereGeometry args={[0.15, 7, 5, 0, Math.PI * 1.35]} />
        <meshStandardMaterial color="#5A4A3C" roughness={0.86} metalness={0.06} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.02, 0.035, 0.01]} rotation={[0.2, 0.6, 0.1]} scale={[0.7, 1.05, 0.7]} frustumCulled={false}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color="#E8C46A"
          emissive="#E8C46A"
          emissiveIntensity={0.52}
          roughness={0.3}
          metalness={0.18}
        />
      </mesh>
      <mesh position={[-0.035, 0.012, 0.03]} rotation={[0.7, 0.15, 0.45]} scale={0.62} frustumCulled={false}>
        <tetrahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color="#F0D48A"
          emissive="#E8C46A"
          emissiveIntensity={0.4}
          roughness={0.34}
          metalness={0.16}
        />
      </mesh>
    </group>
  );
}

function isCrystalDrop(nodeType: string): boolean {
  return nodeType === 'stonecrest_crystal' || nodeType === 'crystal_spire';
}

export function PickupDropMesh({ nodeType, scale = 1 }: { nodeType: NodeType | string; scale?: number }) {
  if (nodeType === 'copper_vein') return <CopperNugget scale={scale} />;
  if (isCrystalDrop(nodeType)) return <CrystalShard scale={scale} />;
  if (nodeType === 'mycelial_geode') return <GeodeFragment scale={scale} />;
  return <StoneNugget scale={scale} />;
}

export function MagnetPull({
  from,
  to,
  radiusM,
  satchelPull,
  tekMagnet,
  nodeType,
}: {
  from: Vec2;
  to: Vec2;
  radiusM: number;
  satchelPull: boolean;
  tekMagnet: boolean;
  nodeType: NodeType;
}) {
  const group = useRef<THREE.Group>(null);
  const age = useRef(0);
  const lastFrom = useRef(`${from.x}:${from.z}:${nodeType}`);
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const inRange = dist <= radiusM;
  const pullSeconds = tekMagnet || satchelPull ? 0.48 : 0.62;
  const dropScale = tekMagnet ? 1.48 : 1.34;
  const dirX = dist > 0.001 ? (to.x - from.x) / dist : 0;
  const dirZ = dist > 0.001 ? (to.z - from.z) / dist : 1;
  const startX = from.x + dirX * 0.34;
  const startZ = from.z + dirZ * 0.34;
  const baseY = 1.08;

  useFrame((_, dt) => {
    const key = `${from.x}:${from.z}:${nodeType}`;
    if (lastFrom.current !== key) {
      lastFrom.current = key;
      age.current = 0;
    }
    age.current += Math.min(0.05, dt);
    if (!group.current || !inRange) return;
    const t = Math.min(1, age.current / pullSeconds);
    group.current.children.forEach((child, index) => {
      const wobble = (index - 1.5) * 0.18;
      child.position.set(
        startX + (to.x - startX) * t + wobble * (1 - t),
        baseY + Math.sin(t * Math.PI) * (tekMagnet ? 0.36 : 0.28),
        startZ + (to.z - startZ) * t,
      );
      child.rotation.y += dt * (1.6 + index * 0.25);
      child.rotation.x += dt * 0.7;
    });
  });

  if (!inRange) return null;
  return (
    <group>
      <group ref={group}>
        {[0, 1, 2, 3].map((index) => (
          <group key={`${nodeType}-${index}`} position={[startX, 1.08, startZ]} frustumCulled={false}>
            <PickupDropMesh nodeType={nodeType} scale={dropScale * (index === 0 ? 1.12 : 0.94)} />
          </group>
        ))}
      </group>
      {(tekMagnet || satchelPull) && (
        <mesh position={[to.x, 0.12, to.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[Math.max(0.2, radiusM - 0.12), radiusM, 36]} />
          <meshBasicMaterial
            color={tekMagnet ? '#7FE7F2' : '#E8C46A'}
            transparent
            opacity={0.38}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}
