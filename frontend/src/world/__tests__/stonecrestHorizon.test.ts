import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ZONE_LIMIT } from '../controls';
import { FP_EYE_HEIGHT } from '../cameraMode';
import {
  GROUND_SKIRT_RADIUS_M,
  PLAYABLE_FLOOR_EDGE_M,
  TEK_DOME_RADIUS,
  WORLD_GROUND_RADIUS_M,
  WORLD_GROUND_TILE_M,
  stonecrestGroundExtensionCenters,
  worldGroundUvRepeat,
  RIDGE_MAX_TOP_Y,
  RIDGE_RING_INNER_M,
  SKY_HORIZON_Y,
} from '../stonecrestContainment';

const srcRoot = resolve(__dirname, '../..');
const WALL_PIECES = [
  'cliff_rim_straight',
  'cliff_rim_corner_inner',
  'cliff_rim_corner_outer',
] as const;

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

interface ArenaLayout {
  placements: Array<[string, number, number, number, number]>;
  counts: Record<string, number>;
}

describe('Stonecrest unobstructed horizon', () => {
  const layout = JSON.parse(readSrc('world/arena_layout.json')) as ArenaLayout;

  it('removes the continuous perimeter cliff wall while keeping playable ground and interior props', () => {
    const terrain = readSrc('world/StonecrestTerrain.tsx');
    for (const piece of WALL_PIECES) {
      expect(layout.placements.some((entry) => entry[0] === piece)).toBe(false);
      expect(layout.counts[piece]).toBeUndefined();
      expect(terrain).toContain(`'${piece}'`);
    }
    expect(terrain).toContain('PERIMETER_BORDER_WALL_PIECES');
    const terrainPiecesBlock = terrain.slice(
      terrain.indexOf('export const TERRAIN_PIECES'),
      terrain.indexOf('export type TerrainPiece'),
    );
    for (const piece of WALL_PIECES) {
      expect(terrainPiecesBlock).not.toContain(piece);
    }

    expect(layout.counts.tile_earth_flat).toBe(76);
    expect(layout.counts.tile_path_straight).toBe(15);
    expect(layout.counts.tile_path_corner).toBe(4);
    expect(layout.counts.tile_terrace_step).toBe(5);
    expect(layout.counts.mycelial_seam_straight).toBe(4);
    expect(layout.counts.mycelial_seam_node).toBe(3);
    expect(layout.counts.stone_arch_ruin).toBe(1);
    expect(layout.counts.boulder_ridge_large).toBe(3);
    expect(layout.counts.boulder_cluster_med).toBe(5);
  });

  it('extends a fogged ground skirt past the playable floor and keeps distant ridges below the obelisk sightline', () => {
    expect(ZONE_LIMIT).toBe(18.6);
    expect(PLAYABLE_FLOOR_EDGE_M).toBeGreaterThan(ZONE_LIMIT);
    expect(WORLD_GROUND_RADIUS_M).toBe(TEK_DOME_RADIUS);
    expect(WORLD_GROUND_RADIUS_M).toBeGreaterThan(PLAYABLE_FLOOR_EDGE_M);
    expect(worldGroundUvRepeat()).toBeCloseTo((TEK_DOME_RADIUS * 2) / WORLD_GROUND_TILE_M, 6);
    expect(stonecrestGroundExtensionCenters().length).toBeGreaterThan(8);
    expect(GROUND_SKIRT_RADIUS_M).toBeGreaterThan(RIDGE_RING_INNER_M);
    expect(SKY_HORIZON_Y).toBe(FP_EYE_HEIGHT);
    expect(RIDGE_MAX_TOP_Y).toBeLessThan(1.1);
    expect(RIDGE_RING_INNER_M).toBeGreaterThanOrEqual(74);

    const scene = readSrc('world/StonecrestEdgeScene.tsx');
    const layers = readSrc('world/StonecrestContainment.tsx');
    expect(scene).toContain('<StonecrestGroundSkirt');
    expect(scene).toContain('<TekContainmentDome');
    expect(scene).toContain('fogExp2');
    expect(layers).toContain('circleGeometry');
    expect(layers).toContain('GROUND_SKIRT_RADIUS_M');
    expect(layers).toContain('WORLD_GROUND_RADIUS_M');
    expect(readSrc('world/StonecrestTerrain.tsx')).toContain('stonecrestGroundExtensionCenters');
    expect(readSrc('world/StonecrestTerrain.tsx')).toContain('GroundExtension');
    expect(readSrc('world/StonecrestTerrain.tsx')).toContain('kit.geometry.clone()');
    expect(readSrc('world/StonecrestTerrain.tsx')).toContain('groundExtensionYaw');
    expect(scene).toContain('WORLD_GROUND_RADIUS_M * 2');
    expect(layers).toContain('RIDGE_MAX_HEIGHT_M');
    expect(layers).toContain('CubeTextureLoader');
    expect(layers).toContain('applyCubeSkyBackground');
    expect(scene).not.toContain('cliff_rim_straight');
    expect(scene).not.toContain('UnrealBloom');
  });
});
