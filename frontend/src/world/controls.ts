import arenaLayout from './arena_layout.json';
import type { Vec2 } from './types';

export const WALK_SPEED = 3.5;
export const AVATAR_RADIUS = 0.45;
export const NODE_INTERACT_RANGE = 1.6;
export const ZONE_LIMIT = 18.6;

export interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

type ArenaPlacement = [string, number, number, number, number];

const LAYOUT = arenaLayout as unknown as { placements: ArenaPlacement[] };

const NODE_CLEARANCE: Vec2[] = [
  { x: -16, z: -16 }, { x: -8, z: -16 }, { x: 0, z: -16 }, { x: 8, z: -16 }, { x: 16, z: -12 },
  { x: -16, z: -4 }, { x: -12, z: 4 }, { x: 12, z: 0 }, { x: 16, z: 8 }, { x: -4, z: 16 },
  { x: -4, z: -8 }, { x: 4, z: -8 }, { x: -8, z: 8 }, { x: 8, z: 8 }, { x: 0, z: 4 },
  { x: -16, z: 12 }, { x: 16, z: -4 }, { x: 4, z: 16 }, { x: -12, z: -8 }, { x: 12, z: 12 },
  { x: -6, z: 6 }, { x: 8, z: -4 }, { x: -10, z: 2 },
];

function insetForNodes(obstacle: Obstacle): Obstacle {
  let radius = obstacle.radius;
  for (const node of NODE_CLEARANCE) {
    const dist = Math.hypot(node.x - obstacle.x, node.z - obstacle.z);
    const maxRadius = dist - AVATAR_RADIUS - 0.18;
    if (maxRadius < radius) radius = Math.max(0.28, maxRadius);
  }
  return { ...obstacle, radius };
}

function terrainObstacles(): Obstacle[] {
  const obstacles: Obstacle[] = [];
  for (const [piece, bx, by, rotationDeg, scale] of LAYOUT.placements) {
    const x = bx;
    const z = -by;
    if (piece === 'boulder_ridge_large') {
      obstacles.push(insetForNodes({ x, z, radius: 1.02 * scale }));
    } else if (piece === 'boulder_cluster_med') {
      obstacles.push(insetForNodes({ x, z, radius: 0.66 * scale }));
    } else if (piece === 'stone_arch_ruin') {
      const yaw = (rotationDeg * Math.PI) / 180;
      const reach = 1.55 * scale;
      const dx = Math.cos(yaw) * reach;
      const dz = -Math.sin(yaw) * reach;
      obstacles.push(insetForNodes({ x: x + dx, z: z + dz, radius: 0.42 * scale }));
      obstacles.push(insetForNodes({ x: x - dx, z: z - dz, radius: 0.42 * scale }));
    }
  }
  return obstacles;
}

export const TERRAIN_OBSTACLES: Obstacle[] = terrainObstacles();

export function clampToZone(point: Vec2): Vec2 {
  return {
    x: Math.max(-ZONE_LIMIT, Math.min(ZONE_LIMIT, point.x)),
    z: Math.max(-ZONE_LIMIT, Math.min(ZONE_LIMIT, point.z)),
  };
}

export function distance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

export function slideMove(from: Vec2, to: Vec2, obstacles: Obstacle[]): Vec2 {
  let next = clampToZone(to);
  for (const obstacle of obstacles) {
    const dx = next.x - obstacle.x;
    const dz = next.z - obstacle.z;
    const minDist = obstacle.radius + AVATAR_RADIUS;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist && dist > 0.0001) {
      const push = (minDist - dist) / dist;
      next = clampToZone({
        x: next.x + dx * push,
        z: next.z + dz * push,
      });
    } else if (dist <= 0.0001) {
      next = clampToZone({ x: from.x + 0.05, z: from.z });
    }
  }
  return next;
}

export function stepToward(
  from: Vec2,
  target: Vec2,
  dt: number,
  obstacles: Obstacle[],
): Vec2 {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.04) return from;
  const travel = Math.min(dist, WALK_SPEED * dt);
  const proposed = {
    x: from.x + (dx / dist) * travel,
    z: from.z + (dz / dist) * travel,
  };
  return slideMove(from, proposed, obstacles);
}

export function applyAxes(
  from: Vec2,
  axisX: number,
  axisZ: number,
  dt: number,
  obstacles: Obstacle[],
  speed: number = WALK_SPEED,
): Vec2 {
  const mag = Math.hypot(axisX, axisZ);
  if (mag < 0.08) return from;
  const proposed = {
    x: from.x + (axisX / mag) * speed * dt,
    z: from.z + (axisZ / mag) * speed * dt,
  };
  return slideMove(from, proposed, obstacles);
}

export function nodeObstacles(
  nodes: Array<{ node_id: string; x: number; z: number; respawn_in?: number }>,
  depleted: Set<string>,
): Obstacle[] {
  return nodes.flatMap((node) => {
    if ((node.respawn_in ?? 0) > 0 || depleted.has(node.node_id)) return [];
    return [{ x: node.x, z: node.z, radius: 0.52 }];
  });
}

export function facingYaw(from: Vec2, to: Vec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}
