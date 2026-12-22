import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NODE_LOOK } from './stonecrestPalette';
import { NODE_GLB, type NodeType, type WorldNode } from './types';
import { cloneGltfScene, useGLB } from './useGLB';

const CHUNK_NAMES = ['Chunk_01', 'Chunk_02', 'Chunk_03', 'Chunk_04'];

interface NodeMeshProps {
  node: WorldNode;
  strikesDone: number;
  depleted: boolean;
  scanning: boolean;
  revealed: boolean;
  onSelect: (node: WorldNode) => void;
}

function geometryFor(type: NodeType) {
  if (type === 'stonecrest_crystal') return <octahedronGeometry args={[0.48, 0]} />;
  if (type === 'mycelial_geode') return <sphereGeometry args={[0.42, 8, 6]} />;
  return <dodecahedronGeometry args={[0.55, 0]} />;
}

function ProceduralNode({
  type,
  emissiveIntensity,
  depleted,
}: {
  type: NodeType;
  emissiveIntensity: number;
  depleted: boolean;
}) {
  const look = NODE_LOOK[type];
  const scale = depleted ? 0.55 : 1;
  const y = type === 'stonecrest_crystal' ? 0.55 : type === 'mycelial_geode' ? 0.12 : 0.38;
  const color = type === 'copper_vein' ? NODE_LOOK.copper_vein.accent : look.color;

  return (
    <mesh position={[0, y * scale, 0]} scale={scale}>
      {geometryFor(type)}
      <meshStandardMaterial
        color={color}
        emissive={look.emissive}
        emissiveIntensity={emissiveIntensity}
        roughness={type === 'stonecrest_crystal' ? 0.28 : 0.82}
        metalness={type === 'copper_vein' ? 0.28 : 0.06}
      />
    </mesh>
  );
}

function BreakawayNode({
  gltfScene,
  strikesDone,
  depleted,
}: {
  gltfScene: THREE.Group;
  strikesDone: number;
  depleted: boolean;
}) {
  const cloned = useMemo(() => gltfScene.clone(true), [gltfScene]);

  cloned.traverse((child) => {
    if (CHUNK_NAMES.includes(child.name)) {
      const index = CHUNK_NAMES.indexOf(child.name);
      child.visible = !depleted && index >= strikesDone;
    }
    if (child.name === 'Node_Base') {
      child.visible = true;
    }
  });

  return <primitive object={cloned} />;
}

export function NodeMesh({
  node,
  strikesDone,
  depleted,
  scanning,
  revealed,
  onSelect,
}: NodeMeshProps) {
  const gltf = useGLB(NODE_GLB[node.type]);
  const look = NODE_LOOK[node.type];
  const pulse = useRef(0);
  const group = useRef<THREE.Group>(null);
  const hiddenGeode = node.type === 'mycelial_geode' && !revealed && !scanning;
  const buried = node.type === 'mycelial_geode' && !revealed;

  useFrame((_, dt) => {
    pulse.current += dt;
    if (!group.current) return;
    const bob = node.type === 'stonecrest_crystal' ? Math.sin(pulse.current * 2) * 0.04 : 0;
    group.current.position.y = (buried ? -0.18 : 0) + bob;
  });

  const active = scanning || strikesDone > 0;
  const emissiveIntensity = depleted
    ? look.emissiveIdle * 0.3
    : active
      ? look.emissiveActive
      : look.emissiveIdle;

  if (node.respawn_in > 0 || depleted) {
    return (
      <group position={[node.x, 0, node.z]}>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.55, 10]} />
          <meshStandardMaterial color="#5A4634" roughness={1} />
        </mesh>
      </group>
    );
  }

  return (
    <group
      ref={group}
      position={[node.x, 0, node.z]}
      visible={!hiddenGeode}
      onPointerDown={(event) => {
        event.stopPropagation();
        onSelect(node);
      }}
    >
      {gltf ? (
        <BreakawayNode
          gltfScene={cloneGltfScene(gltf)}
          strikesDone={strikesDone}
          depleted={depleted}
        />
      ) : (
        <ProceduralNode type={node.type} emissiveIntensity={emissiveIntensity} depleted={depleted} />
      )}
    </group>
  );
}
