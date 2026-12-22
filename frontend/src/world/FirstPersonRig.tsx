import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FP_EYE_HEIGHT, FP_FAR, FP_FOV, FP_HARVEST_RANGE, FP_NEAR } from './cameraMode';
import type { Vec2, WorldNode } from './types';

export function FirstPersonCamera({
  avatar,
  lookYaw,
  lookPitch,
}: {
  avatar: Vec2;
  lookYaw: number;
  lookPitch: number;
}) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3());

  useFrame(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.fov = FP_FOV;
    perspective.near = FP_NEAR;
    perspective.far = FP_FAR;
    perspective.aspect = size.width / Math.max(1, size.height);
    perspective.position.set(avatar.x, FP_EYE_HEIGHT, avatar.z);
    look.current.set(
      avatar.x - Math.sin(lookYaw) * Math.cos(lookPitch),
      FP_EYE_HEIGHT + Math.sin(lookPitch),
      avatar.z - Math.cos(lookYaw) * Math.cos(lookPitch),
    );
    perspective.lookAt(look.current);
    perspective.updateProjectionMatrix();
  });

  return null;
}

export function CrosshairProbe({
  avatar,
  nodes,
  revealed,
  depleted,
  onTarget,
}: {
  avatar: Vec2;
  nodes: WorldNode[];
  revealed: Set<string>;
  depleted: Set<string>;
  onTarget: (node: WorldNode | null) => void;
}) {
  const { camera, scene } = useThree();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const lastId = useRef<string | null>(null);
  const nodesById = useMemo(() => {
    const map = new Map<string, WorldNode>();
    nodes.forEach((node) => map.set(node.node_id, node));
    return map;
  }, [nodes]);

  useFrame(() => {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.near = 0.05;
    raycaster.far = FP_HARVEST_RANGE + 0.4;
    const hits = raycaster.intersectObjects(scene.children, true);
    let found: WorldNode | null = null;
    for (const hit of hits) {
      let current: THREE.Object3D | null = hit.object;
      while (current) {
        const nodeId = current.userData?.harvestNodeId as string | undefined;
        if (nodeId) {
          const node = nodesById.get(nodeId);
          if (node && isHarvestable(node, revealed, depleted, avatar)) {
            found = node;
          }
          break;
        }
        current = current.parent;
      }
      if (found) break;
    }
    if (!found) {
      found = nearestInReach(avatar, camera, nodes, revealed, depleted);
    }
    const nextId = found?.node_id ?? null;
    if (nextId !== lastId.current) {
      lastId.current = nextId;
      onTarget(found);
    }
  });

  return null;
}

function isHarvestable(
  node: WorldNode,
  revealed: Set<string>,
  depleted: Set<string>,
  avatar: Vec2,
): boolean {
  if (node.respawn_in > 0 || depleted.has(node.node_id)) return false;
  if (node.buried && !revealed.has(node.node_id) && !node.revealed) return false;
  const dist = Math.hypot(node.x - avatar.x, node.z - avatar.z);
  return dist <= FP_HARVEST_RANGE;
}

function nearestInReach(
  avatar: Vec2,
  camera: THREE.Camera,
  nodes: WorldNode[],
  revealed: Set<string>,
  depleted: Set<string>,
): WorldNode | null {
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 0.0001) return null;
  forward.normalize();
  let best: WorldNode | null = null;
  let bestScore = 0.72;
  for (const node of nodes) {
    if (!isHarvestable(node, revealed, depleted, avatar)) continue;
    const dx = node.x - avatar.x;
    const dz = node.z - avatar.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) continue;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const align = dirX * forward.x + dirZ * forward.z;
    if (align > bestScore) {
      bestScore = align;
      best = node;
    }
  }
  return best;
}
