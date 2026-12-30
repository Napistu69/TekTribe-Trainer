/** Stonecrest Edge ARK-style containment helpers — unit-testable, no scene graph required. */

import * as THREE from 'three';
import { ZONE_LIMIT } from './controls';

export const STONECREST_SKY_CUBE_PATH = '/assets/skybox/stonecrest-v2/';
export const STONECREST_SKY_CUBE_FACES = ['px.webp', 'nx.webp', 'py.webp', 'ny.webp', 'pz.webp', 'nz.webp'] as const;
export const STONECREST_SKY_CUBE_URLS = STONECREST_SKY_CUBE_FACES.map(
  (face) => `${STONECREST_SKY_CUBE_PATH}${face}`,
);

export const SKY_DOME_RADIUS = 200;
export const WORLD_CAMERA_FAR = 450;
/** Match first-person eye height so the painted horizon sits at eye level. */
export const SKY_HORIZON_Y = 1.65;

export const PLAYABLE_HALF_EXTENT = ZONE_LIMIT;
export const TEK_DOME_RADIUS = Number((ZONE_LIMIT * Math.SQRT2 + 0.55).toFixed(3));
export const TEK_PROXIMITY_RANGE_M = 12;
export const TEK_PROXIMITY_FULL_M = 8;
export const TEK_CYAN = '#29E0C8';
export const TEK_GOLD = '#E8C46A';

export const PLAYABLE_FLOOR_EDGE_M = 20;
export const WORLD_GROUND_TILE_M = 4;
/** Textured Stonecrest floor reaches the Tek hex-dome so no inner ground seam shows first. */
export const WORLD_GROUND_RADIUS_M = TEK_DOME_RADIUS;
export const GROUND_SKIRT_Y = -0.018;
export const GROUND_SKIRT_RADIUS_M = 118;
export const GROUND_SKIRT_COLOR = '#8A6B45';
export const GROUND_SKIRT_OUTER_COLOR = '#6A6258';

export const RIDGE_RING_INNER_M = 74;
export const RIDGE_RING_OUTER_M = 108;
export const RIDGE_SINK_Y = -2.35;
export const RIDGE_MAX_HEIGHT_M = 3.35;
export const RIDGE_MAX_TOP_Y = Number((RIDGE_SINK_Y + RIDGE_MAX_HEIGHT_M * 0.92).toFixed(3));

export const WORLD_FOG_COLOR = '#6E7380';
export const WORLD_FOG_DENSITY = 0.0138;

export const TEK_BARRIER_VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TEK_BARRIER_FRAGMENT = `
uniform float uTime;
uniform vec3 uPlayerPos;
uniform float uRadius;
uniform vec3 uCyanColor;
uniform vec3 uGoldColor;
uniform float uHalfExtent;
uniform vec3 uBoundaryPoint;
uniform float uProximity;
varying vec3 vWorld;

float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
}

float hexLine(vec2 uv, float scale) {
  vec2 p = uv * scale;
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float d = hexDist(gv);
  return smoothstep(0.455, 0.492, d);
}

void main() {
  vec3 rel = vWorld - vec3(0.0, 0.0, 0.0);
  float radial = length(rel.xz);
  float wall = smoothstep(uRadius * 0.42, uRadius * 0.92, radial);
  vec2 wallUv = vec2(atan(rel.z, rel.x) * uRadius, rel.y);
  vec2 capUv = rel.xz;
  float hex = mix(hexLine(capUv, 1.15), hexLine(wallUv, 1.35), wall);

  float shimmer = 0.5 + 0.5 * sin(uTime * 0.72 + rel.y * 0.18 + rel.x * 0.04);
  vec3 tint = mix(uCyanColor, uGoldColor, 0.32 + 0.28 * shimmer);

  float distToBound = uHalfExtent - max(abs(uPlayerPos.x), abs(uPlayerPos.z));
  float local = 1.0 - smoothstep(0.0, 12.0, distToBound);
  float proximity = max(uProximity, local);

  float rippleDist = length(vWorld.xz - uBoundaryPoint.xz);
  float ripple = 0.5 + 0.5 * sin(rippleDist * 1.65 - uTime * 2.8);
  ripple *= proximity * smoothstep(16.0, 1.6, rippleDist);

  float horizonRim = exp(-abs(rel.y - 1.15) * 0.42) * 0.04;
  float ambient = 0.02 + 0.01 * shimmer;
  float intensity = hex * (ambient + proximity * 0.38 + ripple * 0.22) + horizonRim * (0.45 + proximity * 0.7);
  float alpha = clamp(intensity, 0.0, 0.46);

  gl_FragColor = vec4(tint * (0.42 + intensity), alpha);
}
`;

export interface PlayablePoint {
  x: number;
  z: number;
}

export function worldGroundUvRepeat(
  radiusM = WORLD_GROUND_RADIUS_M,
  tileM = WORLD_GROUND_TILE_M,
): number {
  return (radiusM * 2) / tileM;
}

export function tileIntersectsGroundDisk(
  centerX: number,
  centerZ: number,
  radiusM = WORLD_GROUND_RADIUS_M,
  tileM = WORLD_GROUND_TILE_M,
): boolean {
  const half = tileM * 0.5;
  const closestX = Math.max(centerX - half, Math.min(0, centerX + half));
  const closestZ = Math.max(centerZ - half, Math.min(0, centerZ + half));
  return Math.hypot(closestX, closestZ) <= radiusM + 1e-6;
}

export function stonecrestGroundExtensionCenters(
  radiusM = WORLD_GROUND_RADIUS_M,
  tileM = WORLD_GROUND_TILE_M,
  innerHalf = PLAYABLE_FLOOR_EDGE_M,
): Array<{ x: number; z: number }> {
  const centers: Array<{ x: number; z: number }> = [];
  const extent = Math.ceil(radiusM / tileM) * tileM;
  for (let x = -extent + tileM * 0.5; x <= extent - tileM * 0.5 + 1e-6; x += tileM) {
    for (let z = -extent + tileM * 0.5; z <= extent - tileM * 0.5 + 1e-6; z += tileM) {
      const fullyInsideInner =
        x + tileM * 0.5 <= innerHalf + 1e-6
        && x - tileM * 0.5 >= -innerHalf - 1e-6
        && z + tileM * 0.5 <= innerHalf + 1e-6
        && z - tileM * 0.5 >= -innerHalf - 1e-6;
      if (fullyInsideInner) continue;
      if (!tileIntersectsGroundDisk(x, z, radiusM, tileM)) continue;
      centers.push({ x, z });
    }
  }
  return centers;
}

export function clampToPlayableSquare(
  x: number,
  z: number,
  halfExtent = PLAYABLE_HALF_EXTENT,
): PlayablePoint {
  return {
    x: Math.max(-halfExtent, Math.min(halfExtent, x)),
    z: Math.max(-halfExtent, Math.min(halfExtent, z)),
  };
}

export function distanceToPlayableBoundary(
  x: number,
  z: number,
  halfExtent = PLAYABLE_HALF_EXTENT,
): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const inside = ax <= halfExtent && az <= halfExtent;
  if (inside) {
    return halfExtent - Math.max(ax, az);
  }
  const dx = Math.max(ax - halfExtent, 0);
  const dz = Math.max(az - halfExtent, 0);
  return -Math.hypot(dx, dz);
}

export function closestPlayableBoundaryPoint(
  x: number,
  z: number,
  halfExtent = PLAYABLE_HALF_EXTENT,
): PlayablePoint {
  const clamped = clampToPlayableSquare(x, z, halfExtent);
  const inside = Math.abs(x) <= halfExtent && Math.abs(z) <= halfExtent;
  if (!inside) return clamped;
  const distX = halfExtent - Math.abs(x);
  const distZ = halfExtent - Math.abs(z);
  if (distX <= distZ) {
    return { x: (x === 0 ? 1 : Math.sign(x)) * halfExtent, z };
  }
  return { x, z: (z === 0 ? 1 : Math.sign(z)) * halfExtent };
}

export function boundaryProximity01(
  distanceToBoundary: number,
  rangeM = TEK_PROXIMITY_RANGE_M,
): number {
  if (distanceToBoundary <= 0) return 1;
  if (distanceToBoundary >= rangeM) return 0;
  const t = 1 - distanceToBoundary / rangeM;
  return t * t * (3 - 2 * t);
}

export function tekBarrierUniforms(radius = TEK_DOME_RADIUS): {
  uTime: { value: number };
  uPlayerPos: { value: THREE.Vector3 };
  uRadius: { value: number };
  uCyanColor: { value: THREE.Color };
  uGoldColor: { value: THREE.Color };
  uHalfExtent: { value: number };
  uBoundaryPoint: { value: THREE.Vector3 };
  uProximity: { value: number };
} {
  return {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uRadius: { value: radius },
    uCyanColor: { value: new THREE.Color(TEK_CYAN) },
    uGoldColor: { value: new THREE.Color(TEK_GOLD) },
    uHalfExtent: { value: PLAYABLE_HALF_EXTENT },
    uBoundaryPoint: { value: new THREE.Vector3() },
    uProximity: { value: 0 },
  };
}

export function updateTekBarrierUniforms(
  uniforms: ReturnType<typeof tekBarrierUniforms>,
  playerX: number,
  playerZ: number,
  time: number,
  playerY = SKY_HORIZON_Y,
): void {
  uniforms.uTime.value = time;
  uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
  const closest = closestPlayableBoundaryPoint(playerX, playerZ);
  uniforms.uBoundaryPoint.value.set(closest.x, 0, closest.z);
  uniforms.uProximity.value = boundaryProximity01(distanceToPlayableBoundary(playerX, playerZ));
}

export function configureSkyTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function configureCubeSkyTexture(texture: THREE.CubeTexture): THREE.CubeTexture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function applyCubeSkyBackground(
  scene: THREE.Scene,
  cubeTexture: THREE.CubeTexture,
): THREE.Scene['background'] {
  const previous = scene.background;
  scene.background = cubeTexture;
  return previous;
}

export function restoreCubeSkyBackground(
  scene: THREE.Scene,
  previous: THREE.Scene['background'],
  cubeTexture: THREE.CubeTexture | null,
): void {
  if (cubeTexture && scene.background === cubeTexture) {
    scene.background = previous;
  }
  cubeTexture?.dispose();
}

export function createSkyDomeMaterial(texture: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: configureSkyTexture(texture),
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
}

export function disposeSkyResources(resources: {
  geometry?: THREE.BufferGeometry | null;
  material?: THREE.Material | THREE.Material[] | null;
  texture?: THREE.Texture | null;
}): void {
  resources.geometry?.dispose();
  const materials = resources.material
    ? (Array.isArray(resources.material) ? resources.material : [resources.material])
    : [];
  materials.forEach((material) => {
    const mapped = material as THREE.MeshBasicMaterial;
    if (mapped.map && mapped.map !== resources.texture) mapped.map.dispose();
    material.dispose();
  });
  resources.texture?.dispose();
}

export function createTekBarrierMaterial(radius = TEK_DOME_RADIUS): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: tekBarrierUniforms(radius),
    vertexShader: TEK_BARRIER_VERTEX,
    fragmentShader: TEK_BARRIER_FRAGMENT,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}
