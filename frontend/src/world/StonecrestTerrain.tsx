import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import arenaLayout from './arena_layout.json';
import { PALETTE } from './stonecrestPalette';
import { stonecrestGroundExtensionCenters, WORLD_GROUND_TILE_M } from './stonecrestContainment';
import { useGLB } from './useGLB';

export const TERRAIN_GLB = '/assets/3d/terrain/stonecrest_terrain_kit_v01.glb';

export const PERIMETER_BORDER_WALL_PIECES = [
  'cliff_rim_straight',
  'cliff_rim_corner_inner',
  'cliff_rim_corner_outer',
] as const;

export const TERRAIN_PIECES = [
  'tile_earth_flat',
  'tile_path_straight',
  'tile_path_corner',
  'tile_terrace_step',
  'boulder_ridge_large',
  'boulder_cluster_med',
  'stone_arch_ruin',
  'mycelial_seam_straight',
  'mycelial_seam_node',
] as const;

export type TerrainPiece = (typeof TERRAIN_PIECES)[number];

type ArenaPlacement = [string, number, number, number, number];

const LAYOUT = arenaLayout as unknown as {
  placements: ArenaPlacement[];
  counts: Record<string, number>;
};

const SEAM_PIECES = new Set<TerrainPiece>(['mycelial_seam_straight', 'mycelial_seam_node']);
const SEAM_REST = 0.25;
const SEAM_SCAN_PEAK = 0.72;
const TILE = WORLD_GROUND_TILE_M;
const GRID = 10;
const ORIGIN = -18;
const GROUND_EXTENSION = stonecrestGroundExtensionCenters();
const IGNORE_RAYCAST = () => undefined;

interface PieceKit {
  name: TerrainPiece;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  placements: ArenaPlacement[];
}

function findPieceMesh(root: THREE.Object3D, name: string): THREE.Mesh | null {
  const named = root.getObjectByName(name);
  if (named) {
    if ((named as THREE.Mesh).isMesh) return named as THREE.Mesh;
    let nested: THREE.Mesh | null = null;
    named.traverse((child) => {
      if (!nested && (child as THREE.Mesh).isMesh) nested = child as THREE.Mesh;
    });
    if (nested) return nested;
  }
  let found: THREE.Mesh | null = null;
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!found && mesh.isMesh && mesh.name === name) found = mesh;
  });
  return found;
}

function standardMaterial(mesh: THREE.Mesh): THREE.MeshStandardMaterial | null {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (material && (material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    return material as THREE.MeshStandardMaterial;
  }
  return null;
}

function placementsFor(piece: TerrainPiece): ArenaPlacement[] {
  return LAYOUT.placements.filter((entry) => entry[0] === piece);
}

function applyBlenderPlacement(
  dummy: THREE.Object3D,
  x: number,
  y: number,
  rotationDeg: number,
  scale: number,
) {
  dummy.position.set(x, 0, -y);
  dummy.rotation.set(0, THREE.MathUtils.degToRad(rotationDeg), 0);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
}

function TerrainFallback() {
  const ground = useRef<THREE.InstancedMesh>(null);
  const path = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const groundSlots = GRID * GRID + GROUND_EXTENSION.length;

  useLayoutEffect(() => {
    if (!ground.current || !path.current) return;
    let g = 0;
    let p = 0;
    for (let ix = 0; ix < GRID; ix += 1) {
      for (let iz = 0; iz < GRID; iz += 1) {
        const x = ORIGIN + ix * TILE;
        const z = ORIGIN + iz * TILE;
        dummy.position.set(x, 0, z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        const onPath = Math.abs(x) <= 2 || Math.abs(z + 2) <= 2;
        if (onPath) {
          path.current.setMatrixAt(p, dummy.matrix);
          p += 1;
        } else {
          ground.current.setMatrixAt(g, dummy.matrix);
          g += 1;
        }
      }
    }
    GROUND_EXTENSION.forEach((tile) => {
      dummy.position.set(tile.x, 0, tile.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ground.current?.setMatrixAt(g, dummy.matrix);
      g += 1;
    });
    ground.current.count = g;
    path.current.count = p;
    ground.current.instanceMatrix.needsUpdate = true;
    path.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  return (
    <group>
      <instancedMesh
        ref={ground}
        args={[undefined, undefined, groundSlots]}
        frustumCulled={false}
        raycast={IGNORE_RAYCAST}
      >
        <planeGeometry args={[TILE, TILE]} />
        <meshStandardMaterial
          color={PALETTE.ground}
          roughness={PALETTE.groundRoughness}
          metalness={PALETTE.groundMetalness}
        />
      </instancedMesh>
      <instancedMesh
        ref={path}
        args={[undefined, undefined, GRID * GRID]}
        frustumCulled={false}
        raycast={IGNORE_RAYCAST}
      >
        <planeGeometry args={[TILE, TILE]} />
        <meshStandardMaterial color={PALETTE.path} roughness={0.9} metalness={0} />
      </instancedMesh>
    </group>
  );
}

function groundExtensionYaw(tile: { x: number; z: number }): number {
  const ix = Math.round((tile.x + 18) / WORLD_GROUND_TILE_M);
  const iz = Math.round((tile.z + 18) / WORLD_GROUND_TILE_M);
  return ((ix + iz) % 4) * (Math.PI / 2);
}

function applyGroundExtensionMatrices(mesh: THREE.InstancedMesh, dummy: THREE.Object3D): void {
  GROUND_EXTENSION.forEach((tile, index) => {
    dummy.position.set(tile.x, 0, tile.z);
    dummy.rotation.set(0, groundExtensionYaw(tile), 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.count = GROUND_EXTENSION.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function GroundExtension({ kit }: { kit: PieceKit }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  // Keep a private geometry so the outer 4 m earth ring can instance beside the inner floor.
  const geometry = useMemo(() => kit.geometry.clone(), [kit.geometry]);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    applyGroundExtensionMatrices(mesh.current, dummy);
  }, [dummy, geometry]);

  if (GROUND_EXTENSION.length === 0) return null;

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, kit.material, GROUND_EXTENSION.length]}
      frustumCulled={false}
      dispose={null}
      raycast={IGNORE_RAYCAST}
    />
  );
}

function PieceInstances({ kit }: { kit: PieceKit }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    kit.placements.forEach((entry, index) => {
      applyBlenderPlacement(dummy, entry[1], entry[2], entry[3], entry[4]);
      mesh.current?.setMatrixAt(index, dummy.matrix);
    });
    mesh.current.count = kit.placements.length;
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [dummy, kit]);

  return (
    <instancedMesh
      ref={mesh}
      args={[kit.geometry, kit.material, kit.placements.length]}
      frustumCulled={false}
      dispose={null}
      raycast={IGNORE_RAYCAST}
    />
  );
}

export function StonecrestTerrain({
  scanning,
  scanAge,
}: {
  scanning: boolean;
  scanAge: number;
}) {
  const gltf = useGLB(TERRAIN_GLB);
  const kits = useMemo(() => {
    if (!gltf) return null;
    const source = TERRAIN_PIECES.map((name) => findPieceMesh(gltf.scene, name)).find(Boolean);
    const sourceMaterial = source ? standardMaterial(source) : null;
    if (!sourceMaterial) return null;

    const shared = sourceMaterial.clone();
    shared.name = 'M_StonecrestTerrain';
    shared.emissive.set('#ffffff');
    shared.emissiveIntensity = SEAM_REST;

    const seam = shared.clone();
    seam.name = 'M_StonecrestTerrainSeam';
    seam.polygonOffset = true;
    seam.polygonOffsetFactor = -1;
    seam.polygonOffsetUnits = -1;

    const next: PieceKit[] = [];
    for (const name of TERRAIN_PIECES) {
      const mesh = findPieceMesh(gltf.scene, name);
      if (!mesh) return null;
      next.push({
        name,
        geometry: mesh.geometry,
        material: SEAM_PIECES.has(name) ? seam : shared,
        placements: placementsFor(name),
      });
    }
    return { pieces: next, shared, seam };
  }, [gltf]);

  useFrame(() => {
    if (!kits) return;
    const pulse = scanning
      ? SEAM_REST + (SEAM_SCAN_PEAK - SEAM_REST) * (0.5 + 0.5 * Math.sin(scanAge * 5.4))
      : SEAM_REST;
    kits.shared.emissive.set('#ffffff');
    kits.shared.emissiveIntensity = pulse;
    kits.seam.emissive.set('#ffffff');
    kits.seam.emissiveIntensity = pulse;
    const debug = (window as typeof window & {
      __tektribeTerrain?: {
        loaded: boolean;
        pieces: number;
        instances: number;
        emissiveIntensity: number;
      };
    }).__tektribeTerrain ?? {
      loaded: false,
      pieces: 0,
      instances: 0,
      emissiveIntensity: SEAM_REST,
    };
    debug.loaded = true;
    debug.pieces = kits.pieces.length;
    debug.instances = kits.pieces.reduce((sum, piece) => sum + piece.placements.length, 0) + GROUND_EXTENSION.length;
    debug.emissiveIntensity = pulse;
    (window as typeof window & { __tektribeTerrain?: typeof debug }).__tektribeTerrain = debug;
  });

  if (!kits) return <TerrainFallback />;

  const earth = kits.pieces.find((kit) => kit.name === 'tile_earth_flat');

  return (
    <group>
      {kits.pieces.map((kit) => (
        <PieceInstances key={kit.name} kit={kit} />
      ))}
      {earth && <GroundExtension kit={earth} />}
    </group>
  );
}
