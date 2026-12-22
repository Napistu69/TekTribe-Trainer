import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const NODE_PARTS = ['Node_Base', 'Chunk_01', 'Chunk_02', 'Chunk_03', 'Chunk_04'] as const;
export const CHUNK_HIDE_ORDER = ['Chunk_04', 'Chunk_03', 'Chunk_02', 'Chunk_01'] as const;

export const NODE_EMISSIVE_REST = {
  stone_outcrop: 0.0,
  copper_vein: 0.12,
  stonecrest_crystal: 0.35,
  mycelial_geode: 0.0,
} as const;

export const NODE_EMISSIVE_PEAK = {
  stone_outcrop: 0.35,
  copper_vein: 0.9,
  stonecrest_crystal: 1.2,
  mycelial_geode: 1.3,
} as const;

export const GEODE_REVEALED_REST = 0.25;
export const SCAN_PULSE_SECONDS = 8;

export interface PartRange {
  start: number;
  count: number;
}

export interface MergedNode {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  fullIndex: Uint16Array | Uint32Array;
  ranges: Record<(typeof NODE_PARTS)[number], PartRange>;
}

export function chunksHiddenForStrikes(
  strikesDone: number,
  strikesRequired: number,
  depleted: boolean,
): number {
  if (depleted || strikesDone >= strikesRequired) return 4;
  if (strikesDone <= 0) return 0;
  return Math.min(4, Math.ceil((strikesDone / Math.max(1, strikesRequired)) * 4));
}

export function cloneNodeInstance(gltf: GLTF): THREE.Group {
  const cloned = gltf.scene.clone(true);
  cloned.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone();
  });
  return cloned;
}

function firstStandardMaterial(root: THREE.Object3D): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  root.traverse((child) => {
    if (found) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (material && (material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      found = material as THREE.MeshStandardMaterial;
    }
  });
  return found;
}

function geometryFromPart(root: THREE.Object3D, name: string): THREE.BufferGeometry | null {
  const part = root.getObjectByName(name) as THREE.Mesh | undefined;
  if (!part?.isMesh || !part.geometry) return null;
  const geometry = part.geometry.clone();
  part.updateWorldMatrix(true, false);
  geometry.applyMatrix4(part.matrixWorld);
  if (!geometry.index) {
    const count = geometry.getAttribute('position').count;
    const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
    const indices = new IndexArray(count);
    for (let i = 0; i < count; i += 1) indices[i] = i;
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  return geometry;
}

export function prepareNodeMaterial(material: THREE.MeshStandardMaterial, rest: number): void {
  material.emissive.setRGB(1, 1, 1);
  material.emissiveIntensity = rest;
  material.needsUpdate = true;
}

export function mergeBreakawayNode(cloned: THREE.Group, rest: number): MergedNode | null {
  cloned.updateMatrixWorld(true);
  const geometries: THREE.BufferGeometry[] = [];
  const ranges = {} as MergedNode['ranges'];
  let cursor = 0;

  for (const name of NODE_PARTS) {
    const geometry = geometryFromPart(cloned, name);
    if (!geometry?.index) return null;
    ranges[name] = { start: cursor, count: geometry.index.count };
    cursor += geometry.index.count;
    geometries.push(geometry);
  }

  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged?.index) return null;

  const source = firstStandardMaterial(cloned);
  if (!source) return null;
  const material = source.clone();
  prepareNodeMaterial(material, rest);

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = cloned.name || 'MergedNode';
  const fullIndex = merged.index.array instanceof Uint32Array
    ? new Uint32Array(merged.index.array)
    : new Uint16Array(merged.index.array as ArrayLike<number>);

  return { mesh, material, fullIndex, ranges };
}

export function applyChunkVisibility(merged: MergedNode, hiddenCount: number): void {
  const hidden = new Set<string>(CHUNK_HIDE_ORDER.slice(0, Math.max(0, Math.min(4, hiddenCount))));
  const visible: number[] = [];
  for (const name of NODE_PARTS) {
    if (hidden.has(name)) continue;
    const range = merged.ranges[name];
    for (let i = 0; i < range.count; i += 1) {
      visible.push(merged.fullIndex[range.start + i]);
    }
  }
  const next = merged.fullIndex instanceof Uint32Array
    ? new Uint32Array(visible)
    : new Uint16Array(visible);
  merged.mesh.geometry.setIndex(new THREE.BufferAttribute(next, 1));
  merged.mesh.geometry.computeBoundingSphere();
  merged.mesh.userData.hiddenChunks = hiddenCount;
  merged.mesh.userData.visibleChunks = NODE_PARTS.filter((name) => !hidden.has(name));
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function scanPulseIntensity(
  rest: number,
  peak: number,
  scanning: boolean,
  scanAge: number,
): number {
  if (!scanning) return rest;
  const ramp = 0.4;
  const holdUntil = 1.6;
  if (scanAge <= ramp) {
    return rest + (peak - rest) * smoothstep(scanAge / ramp);
  }
  if (scanAge <= holdUntil) return peak;
  const t = (scanAge - holdUntil) / Math.max(0.001, SCAN_PULSE_SECONDS - holdUntil);
  return peak + (rest - peak) * smoothstep(t);
}

export function restingEmissive(
  type: keyof typeof NODE_EMISSIVE_REST,
  revealed: boolean,
  depleted: boolean,
): number {
  if (depleted) return NODE_EMISSIVE_REST[type] * 0.3;
  if (type === 'mycelial_geode' && revealed) return GEODE_REVEALED_REST;
  return NODE_EMISSIVE_REST[type];
}
