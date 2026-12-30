/** Pure camp roaming simulation — no Three.js, unit-testable. */

import { campActorPadding } from './campCreatureCatalog';

export type CampRoamState = 'roaming' | 'warming' | 'foraging' | 'social';

export interface CampVec2 {
  x: number;
  z: number;
}

export interface CampObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface CampWaypoint {
  id: string;
  x: number;
  z: number;
  kind: 'roam' | 'hearth' | 'trough' | 'shelter';
}

export interface CampCompanionSeed {
  uuid: string;
  species: string;
  name?: string | null;
}

export interface CampCarePulse {
  uuid: string;
  seq: number;
}

export interface CampActor {
  uuid: string;
  species: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  targetX: number;
  targetZ: number;
  state: CampRoamState;
  stateAge: number;
  stateDuration: number;
  walking: boolean;
  speed: number;
  greetAge: number;
  careAge: number;
}

export interface CampRoamWorld {
  clearingRadius: number;
  hearth: CampVec2;
  hearthKeepOut: number;
  trough: CampVec2;
  obstacles: CampObstacle[];
  waypoints: CampWaypoint[];
}

export const CAMP_CLEARING_RADIUS = 7.4;
export const CAMP_HEARTH: CampVec2 = { x: 0, z: 0 };
export const CAMP_HEARTH_KEEP_OUT = 1.28;
export const CAMP_TROUGH: CampVec2 = { x: 6.23, z: 2.85 };
export const CAMP_SHELTER: CampVec2 = { x: -5.76, z: -3.89 };
export const CAMP_BEACON: CampVec2 = { x: 0.12, z: -6.88 };
export const CAMP_FEATHERED_PERCH: CampVec2 = { x: -3.22, z: 6.04 };
export const CAMP_FURRY_PLINTH: CampVec2 = { x: 6.72, z: -1.76 };
export const CAMP_MAX_VISIBLE = 3;
export const CAMP_SOCIAL_RADIUS = 1.35;
export const CAMP_ARRIVE_RADIUS = 0.38;
export const CAMP_WALK_SPEED = 1.15;
export const CAMP_TURN_RATE = 4.6;

export const CAMP_STANDING_STONES: CampObstacle[] = [
  { id: 'stone-0', x: 5.72, z: 0.22, radius: 0.46 },
  { id: 'stone-1', x: 3.85, z: 4.15, radius: 0.44 },
  { id: 'stone-2', x: -0.45, z: 5.7, radius: 0.46 },
  { id: 'stone-3', x: -4.55, z: 3.55, radius: 0.44 },
  { id: 'stone-4', x: -6.15, z: -1.05, radius: 0.46 },
  { id: 'stone-5', x: -3.35, z: -5.35, radius: 0.44 },
  { id: 'stone-6', x: 2.05, z: -5.45, radius: 0.46 },
  { id: 'stone-7', x: 5.15, z: -3.15, radius: 0.44 },
];

export const CAMP_OBSTACLES: CampObstacle[] = [
  { id: 'hearth', x: CAMP_HEARTH.x, z: CAMP_HEARTH.z, radius: CAMP_HEARTH_KEEP_OUT },
  { id: 'trough', x: CAMP_TROUGH.x, z: CAMP_TROUGH.z, radius: 0.92 },
  { id: 'shelter', x: CAMP_SHELTER.x, z: CAMP_SHELTER.z, radius: 1.92 },
  { id: 'beacon', x: CAMP_BEACON.x, z: CAMP_BEACON.z, radius: 0.62 },
  { id: 'feathered-perch', x: CAMP_FEATHERED_PERCH.x, z: CAMP_FEATHERED_PERCH.z, radius: 0.7 },
  { id: 'furry-plinth', x: CAMP_FURRY_PLINTH.x, z: CAMP_FURRY_PLINTH.z, radius: 0.64 },
  ...CAMP_STANDING_STONES,
];

export const CAMP_WAYPOINTS: CampWaypoint[] = [
  { id: 'roam-n', x: 0.2, z: 3.55, kind: 'roam' },
  { id: 'roam-ne', x: 2.85, z: 3.35, kind: 'roam' },
  { id: 'roam-e', x: 4.35, z: -0.25, kind: 'roam' },
  { id: 'roam-se', x: 2.65, z: -3.45, kind: 'roam' },
  { id: 'roam-s', x: -1.25, z: -3.65, kind: 'roam' },
  { id: 'roam-sw', x: -3.15, z: -2.35, kind: 'roam' },
  { id: 'roam-w', x: -4.35, z: 1.25, kind: 'roam' },
  { id: 'roam-nw', x: -2.35, z: 3.65, kind: 'roam' },
  { id: 'hearth-n', x: 0.15, z: 2.25, kind: 'hearth' },
  { id: 'hearth-e', x: 2.15, z: 0.35, kind: 'hearth' },
  { id: 'hearth-s', x: -0.25, z: -2.25, kind: 'hearth' },
  { id: 'hearth-w', x: -2.25, z: 0.15, kind: 'hearth' },
  { id: 'trough-a', x: 4.55, z: 2.15, kind: 'trough' },
  { id: 'trough-b', x: 4.85, z: 1.35, kind: 'trough' },
  { id: 'shelter-a', x: -4.15, z: -2.75, kind: 'shelter' },
  { id: 'hearth-outer-n', x: 0.18, z: 3.35, kind: 'hearth' },
  { id: 'hearth-outer-e', x: 3.35, z: 0.22, kind: 'hearth' },
  { id: 'hearth-outer-s', x: -0.22, z: -3.35, kind: 'hearth' },
  { id: 'hearth-outer-w', x: -3.35, z: 0.18, kind: 'hearth' },
  { id: 'trough-outer-a', x: 3.85, z: 2.55, kind: 'trough' },
  { id: 'trough-outer-b', x: 4.15, z: 1.55, kind: 'trough' },
  { id: 'shelter-outer-a', x: -3.55, z: -2.15, kind: 'shelter' },
  { id: 'roam-outer-n', x: 0.15, z: 4.85, kind: 'roam' },
  { id: 'roam-outer-e', x: 4.95, z: -1.65, kind: 'roam' },
  { id: 'roam-outer-s', x: -0.35, z: -4.75, kind: 'roam' },
  { id: 'roam-outer-w', x: -4.95, z: 1.95, kind: 'roam' },
];

export const CAMP_WORLD: CampRoamWorld = {
  clearingRadius: CAMP_CLEARING_RADIUS,
  hearth: CAMP_HEARTH,
  hearthKeepOut: CAMP_HEARTH_KEEP_OUT,
  trough: CAMP_TROUGH,
  obstacles: CAMP_OBSTACLES,
  waypoints: CAMP_WAYPOINTS,
};

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapAngle(angle: number): number {
  let next = angle;
  while (next > Math.PI) next -= Math.PI * 2;
  while (next < -Math.PI) next += Math.PI * 2;
  return next;
}

export function lerpAngle(from: number, to: number, t: number): number {
  return wrapAngle(from + wrapAngle(to - from) * Math.min(1, Math.max(0, t)));
}

export function headingToward(from: CampVec2, to: CampVec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function dist2(a: CampVec2, b: CampVec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

export function dist(a: CampVec2, b: CampVec2): number {
  return Math.sqrt(dist2(a, b));
}

export function pointInObstacle(point: CampVec2, obstacle: CampObstacle, padding = 0): boolean {
  const radius = obstacle.radius + padding;
  return dist2(point, obstacle) < radius * radius;
}

export function isBlocked(
  point: CampVec2,
  world: CampRoamWorld = CAMP_WORLD,
  padding = 0.18,
): boolean {
  if (dist(point, { x: 0, z: 0 }) > world.clearingRadius - 0.35) return true;
  return world.obstacles.some((obstacle) => pointInObstacle(point, obstacle, padding));
}

export function pushOutOfObstacles(
  point: CampVec2,
  world: CampRoamWorld = CAMP_WORLD,
  padding = 0.22,
): CampVec2 {
  let x = point.x;
  let z = point.z;
  for (let pass = 0; pass < 12; pass += 1) {
    for (const obstacle of world.obstacles) {
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      const minR = obstacle.radius + padding;
      const d = Math.hypot(dx, dz);
      if (d < 1e-5) {
        x = obstacle.x + minR;
        z = obstacle.z;
        continue;
      }
      if (d < minR) {
        const scale = minR / d;
        x = obstacle.x + dx * scale;
        z = obstacle.z + dz * scale;
      }
    }
    const radial = Math.hypot(x, z);
    const maxR = world.clearingRadius - 0.4;
    if (radial > maxR && radial > 1e-5) {
      x = (x / radial) * maxR;
      z = (z / radial) * maxR;
    }
  }
  return { x, z };
}

export function selectVisibleCampCompanions(
  roster: CampCompanionSeed[],
  activeSpecies: string | null,
  maxVisible = CAMP_MAX_VISIBLE,
): CampCompanionSeed[] {
  if (roster.length === 0) return [];
  const ranked = [...roster].sort((a, b) => {
    const aActive = activeSpecies && a.species === activeSpecies ? 0 : 1;
    const bActive = activeSpecies && b.species === activeSpecies ? 0 : 1;
    return aActive - bActive;
  });
  return ranked.slice(0, maxVisible);
}

function pickIndex(rng: () => number, length: number): number {
  return Math.min(length - 1, Math.floor(rng() * length));
}

export function pickWaypoint(
  actor: CampActor,
  world: CampRoamWorld,
  rng: () => number,
  kind?: CampWaypoint['kind'],
): CampWaypoint {
  const padding = campActorPadding(actor.species);
  const pool = world.waypoints.filter((waypoint) => {
    if (kind && waypoint.kind !== kind) return false;
    if (isBlocked(waypoint, world, padding)) return false;
    return dist(actor, waypoint) > 0.55;
  });
  const fallback = world.waypoints.filter((waypoint) => !isBlocked(waypoint, world, padding));
  const choices = pool.length > 0 ? pool : fallback;
  return choices[pickIndex(rng, choices.length)] ?? world.waypoints[0];
}

function nextStateDuration(state: CampRoamState, rng: () => number): number {
  if (state === 'warming') return 2.4 + rng() * 2.6;
  if (state === 'foraging') return 2.2 + rng() * 2.2;
  if (state === 'social') return 1.4 + rng() * 1.2;
  return 3.2 + rng() * 3.4;
}

function chooseNextState(actor: CampActor, others: CampActor[], rng: () => number): CampRoamState {
  const neighbor = others.find((other) => other.uuid !== actor.uuid && dist(actor, other) < CAMP_SOCIAL_RADIUS);
  if (neighbor && rng() < 0.42) return 'social';
  const roll = rng();
  if (roll < 0.28) return 'warming';
  if (roll < 0.5) return 'foraging';
  return 'roaming';
}

function assignTarget(actor: CampActor, world: CampRoamWorld, rng: () => number, others: CampActor[]): void {
  if (actor.state === 'warming') {
    const waypoint = pickWaypoint(actor, world, rng, 'hearth');
    actor.targetX = waypoint.x;
    actor.targetZ = waypoint.z;
    return;
  }
  if (actor.state === 'foraging') {
    const waypoint = pickWaypoint(actor, world, rng, 'trough');
    actor.targetX = waypoint.x;
    actor.targetZ = waypoint.z;
    return;
  }
  if (actor.state === 'social') {
    const neighbor = others
      .filter((other) => other.uuid !== actor.uuid)
      .sort((a, b) => dist(actor, a) - dist(actor, b))[0];
    if (neighbor) {
      const offset = pushOutOfObstacles({
        x: neighbor.x + (actor.x - neighbor.x) * 0.35,
        z: neighbor.z + (actor.z - neighbor.z) * 0.35,
      }, world, campActorPadding(actor.species));
      actor.targetX = offset.x;
      actor.targetZ = offset.z;
      return;
    }
  }
  const waypoint = pickWaypoint(actor, world, rng, 'roam');
  actor.targetX = waypoint.x;
  actor.targetZ = waypoint.z;
}

export function spawnCampActors(
  roster: CampCompanionSeed[],
  activeSpecies: string | null,
  rng: () => number = Math.random,
  world: CampRoamWorld = CAMP_WORLD,
): CampActor[] {
  const visible = selectVisibleCampCompanions(roster, activeSpecies);
  return visible.map((companion, index) => {
    const padding = campActorPadding(companion.species);
    const angle = (index / Math.max(1, visible.length)) * Math.PI * 2 + 0.35;
    const radius = 2.55 + padding * 0.42 + (index % 3) * 0.42;
    let spawn = pushOutOfObstacles({
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
    }, world, padding);
    for (let attempt = 0; attempt < 8 && isBlocked(spawn, world, padding); attempt += 1) {
      const grow = 1.08 + attempt * 0.04;
      spawn = pushOutOfObstacles({
        x: spawn.x * grow,
        z: spawn.z * grow,
      }, world, padding);
    }
    const actor: CampActor = {
      uuid: companion.uuid,
      species: companion.species,
      name: companion.name?.trim() || companion.species,
      x: spawn.x,
      z: spawn.z,
      heading: angle + Math.PI,
      targetX: spawn.x,
      targetZ: spawn.z,
      state: 'roaming',
      stateAge: 0,
      stateDuration: nextStateDuration('roaming', rng),
      walking: true,
      speed: CAMP_WALK_SPEED * (0.88 + rng() * 0.24),
      greetAge: -1,
      careAge: -1,
    };
    assignTarget(actor, world, rng, []);
    return actor;
  });
}

function steerToward(actor: CampActor, world: CampRoamWorld, dt: number): void {
  const padding = campActorPadding(actor.species);
  const target = { x: actor.targetX, z: actor.targetZ };
  const remaining = dist(actor, target);
  const desired = headingToward(actor, target);
  actor.heading = lerpAngle(actor.heading, desired, Math.min(1, CAMP_TURN_RATE * dt));

  if (remaining <= CAMP_ARRIVE_RADIUS) {
    actor.walking = actor.state === 'roaming';
    if (actor.state !== 'roaming') actor.walking = false;
    return;
  }

  actor.walking = true;
  const step = Math.min(remaining, actor.speed * dt);
  let next = {
    x: actor.x + Math.sin(actor.heading) * step,
    z: actor.z + Math.cos(actor.heading) * step,
  };

  if (isBlocked(next, world, padding)) {
    const left = actor.heading + 0.7;
    const right = actor.heading - 0.7;
    const leftPoint = {
      x: actor.x + Math.sin(left) * step,
      z: actor.z + Math.cos(left) * step,
    };
    const rightPoint = {
      x: actor.x + Math.sin(right) * step,
      z: actor.z + Math.cos(right) * step,
    };
    if (!isBlocked(leftPoint, world, padding)) {
      actor.heading = lerpAngle(actor.heading, left, 0.65);
      next = leftPoint;
    } else if (!isBlocked(rightPoint, world, padding)) {
      actor.heading = lerpAngle(actor.heading, right, 0.65);
      next = rightPoint;
    } else {
      next = pushOutOfObstacles(actor, world, padding);
    }
  }

  const cleared = pushOutOfObstacles(next, world, padding);
  actor.x = cleared.x;
  actor.z = cleared.z;
}

export function tickCampRoaming(
  actors: CampActor[],
  dt: number,
  rng: () => number = Math.random,
  world: CampRoamWorld = CAMP_WORLD,
): CampActor[] {
  const clamped = Math.min(0.05, Math.max(0, dt));
  for (const actor of actors) {
    actor.stateAge += clamped;
    if (actor.greetAge >= 0) {
      actor.greetAge += clamped;
      if (actor.greetAge > 1.55) actor.greetAge = -1;
    }
    if (actor.careAge >= 0) {
      actor.careAge += clamped;
      if (actor.careAge > 1.55) actor.careAge = -1;
    }

    const arrived = dist(actor, { x: actor.targetX, z: actor.targetZ }) <= CAMP_ARRIVE_RADIUS;
    if (arrived && actor.state !== 'roaming') {
      actor.walking = false;
    }

    if (actor.stateAge >= actor.stateDuration && (arrived || actor.state === 'roaming')) {
      actor.state = chooseNextState(actor, actors, rng);
      actor.stateAge = 0;
      actor.stateDuration = nextStateDuration(actor.state, rng);
      assignTarget(actor, world, rng, actors);
    } else if (actor.state === 'roaming' && arrived) {
      assignTarget(actor, world, rng, actors);
    }

    if (actor.greetAge >= 0 || actor.careAge >= 0) {
      actor.walking = actor.careAge >= 0;
    }

    steerToward(actor, world, clamped);
  }
  return actors;
}

export function triggerCampGreeting(actors: CampActor[], uuid: string): void {
  const actor = actors.find((item) => item.uuid === uuid);
  if (!actor) return;
  actor.greetAge = 0;
  actor.walking = false;
}

export function triggerCampCare(actors: CampActor[], uuid: string): void {
  const actor = actors.find((item) => item.uuid === uuid);
  if (!actor) return;
  actor.careAge = 0;
  actor.greetAge = 0;
  actor.walking = true;
}

export function actorInsideKeepOut(actor: CampActor, world: CampRoamWorld = CAMP_WORLD): boolean {
  const padding = Math.max(0.02, campActorPadding(actor.species) - 0.08);
  return dist(actor, world.hearth) < world.hearthKeepOut + padding - 0.02
    || world.obstacles.some((obstacle) => obstacle.id !== 'hearth' && pointInObstacle(actor, obstacle, padding));
}
