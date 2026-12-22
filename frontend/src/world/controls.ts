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

export const BOULDER_OBSTACLES: Obstacle[] = [
  { x: -10, z: -2, radius: 0.9 },
  { x: 10, z: -10, radius: 1.0 },
  { x: -2, z: 10, radius: 0.85 },
  { x: 6, z: 2, radius: 0.8 },
  { x: -14, z: 8, radius: 0.95 },
  { x: 14, z: 4, radius: 0.9 },
];

export const CONIFER_OBSTACLES: Obstacle[] = [
  { x: -18, z: 0, radius: 0.7 },
  { x: 18, z: -8, radius: 0.7 },
  { x: 0, z: 18, radius: 0.7 },
  { x: -6, z: -18, radius: 0.7 },
  { x: 8, z: -18, radius: 0.7 },
  { x: -18, z: 14, radius: 0.7 },
];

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
): Vec2 {
  const mag = Math.hypot(axisX, axisZ);
  if (mag < 0.08) return from;
  const proposed = {
    x: from.x + (axisX / mag) * WALK_SPEED * dt,
    z: from.z + (axisZ / mag) * WALK_SPEED * dt,
  };
  return slideMove(from, proposed, obstacles);
}

export function facingYaw(from: Vec2, to: Vec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}
