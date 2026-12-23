import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NODE_LOOK } from './stonecrestPalette';
import {
  applyChunkVisibility,
  chunksHiddenForStrikes,
  cloneNodeInstance,
  mergeBreakawayNode,
  NODE_EMISSIVE_PEAK,
  restingEmissive,
  scanPulseIntensity,
  type MergedNode,
} from './nodeBreakaway';
import { NODE_GLB, type NodeType, type WorldNode } from './types';
import { useGLB } from './useGLB';

interface NodeMeshProps {
  node: WorldNode;
  strikesDone: number;
  depleted: boolean;
  scanning: boolean;
  scanAge: number;
  revealed: boolean;
  shatter?: boolean;
  tekFlash?: boolean;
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
  merged,
  hiddenCount,
}: {
  merged: MergedNode;
  hiddenCount: number;
}) {
  useLayoutEffect(() => {
    applyChunkVisibility(merged, hiddenCount);
  }, [hiddenCount, merged]);

  return <primitive object={merged.mesh} />;
}

export function NodeMesh({
  node,
  strikesDone,
  depleted,
  scanning,
  scanAge,
  revealed,
  shatter = false,
  tekFlash = false,
  onSelect,
}: NodeMeshProps) {
  const gltf = useGLB(NODE_GLB[node.type]);
  const look = NODE_LOOK[node.type];
  const pulse = useRef(0);
  const shatterElapsed = useRef(0);
  const shatterActive = useRef(false);
  const recoilLeft = useRef(0);
  const lastStrikes = useRef(strikesDone);
  const group = useRef<THREE.Group>(null);
  const concealedBuried = Boolean(node.buried) && !revealed;
  const hiddenGeode = concealedBuried || (node.type === 'mycelial_geode' && !node.buried && !revealed && !scanning);
  const buried = (node.type === 'mycelial_geode' && !revealed) || concealedBuried;
  const rest = restingEmissive(node.type, revealed, depleted);
  const peak = NODE_EMISSIVE_PEAK[node.type];
  const hiddenCount = chunksHiddenForStrikes(strikesDone, node.strikes_required, depleted);

  const merged = useMemo(() => {
    if (!gltf) return null;
    return mergeBreakawayNode(cloneNodeInstance(gltf), rest);
  }, [gltf, rest]);

  useFrame((_, dt) => {
    pulse.current += dt;
    if (strikesDone > lastStrikes.current && !shatter) {
      recoilLeft.current = 0.16;
    }
    lastStrikes.current = strikesDone;
    if (recoilLeft.current > 0) recoilLeft.current = Math.max(0, recoilLeft.current - dt);

    if (shatter) {
      if (!shatterActive.current) {
        shatterElapsed.current = 0;
        shatterActive.current = true;
      } else {
        shatterElapsed.current += dt;
      }
    } else {
      shatterActive.current = false;
      shatterElapsed.current = 0;
    }

    if (group.current) {
      const bob = node.type === 'stonecrest_crystal' ? Math.sin(pulse.current * 2) * 0.04 : 0;
      const recoilT = recoilLeft.current > 0 ? 1 - recoilLeft.current / 0.16 : 1;
      const jolt = recoilLeft.current > 0 ? Math.sin(recoilT * Math.PI) : 0;
      group.current.position.y = (buried ? -0.18 : 0) + bob - jolt * 0.045;
      group.current.rotation.z = jolt * 0.07;
      group.current.rotation.x = jolt * -0.04;
    }
    const intensity = scanPulseIntensity(rest, peak, scanning && !depleted, scanAge);
    const payoff = shatter ? intensity + peak * 0.4 : intensity;
    if (merged) {
      merged.material.emissiveIntensity = payoff;
      if (tekFlash) merged.material.emissive.set('#7FE7F2');
    }
    if (group.current && shatter) {
      const pop = 1 + 0.18 * Math.sin(Math.min(1, shatterElapsed.current * 8) * Math.PI);
      group.current.scale.setScalar(pop);
    } else if (group.current) {
      const recoilT = recoilLeft.current > 0 ? 1 - recoilLeft.current / 0.16 : 1;
      const jolt = recoilLeft.current > 0 ? Math.sin(recoilT * Math.PI) : 0;
      group.current.scale.setScalar(1 - jolt * 0.045);
    }
    const debug = (window as typeof window & {
      __tektribeNodeDebug?: Record<string, {
        hiddenChunks: number;
        visibleChunks: string[];
        emissiveIntensity: number;
        loaded: boolean;
      }>;
    }).__tektribeNodeDebug ?? {};
    debug[node.node_id] = {
      hiddenChunks: hiddenCount,
      visibleChunks: (merged?.mesh.userData.visibleChunks as string[] | undefined) ?? [],
      emissiveIntensity: intensity,
      loaded: Boolean(merged),
    };
    (window as typeof window & { __tektribeNodeDebug?: typeof debug }).__tektribeNodeDebug = debug;
  });

  const emissiveIntensity = scanPulseIntensity(rest, peak, scanning && !depleted, scanAge);

  return (
    <group
      ref={group}
      position={[node.x, 0, node.z]}
      visible={!hiddenGeode}
      userData={{ harvestNodeId: concealedBuried ? undefined : node.node_id }}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (!depleted && !concealedBuried) onSelect(node);
      }}
    >
      {merged ? (
        <BreakawayNode merged={merged} hiddenCount={hiddenCount} />
      ) : (
        <ProceduralNode
          type={node.type}
          emissiveIntensity={depleted ? look.emissiveIdle * 0.3 : emissiveIntensity}
          depleted={depleted}
        />
      )}
    </group>
  );
}
