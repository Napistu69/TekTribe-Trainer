import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import * as THREE from 'three';
import { ZONE_LIMIT } from '../controls';
import { FP_EYE_HEIGHT } from '../cameraMode';
import {
  GROUND_SKIRT_RADIUS_M,
  GROUND_SKIRT_Y,
  PLAYABLE_FLOOR_EDGE_M,
  PLAYABLE_HALF_EXTENT,
  WORLD_GROUND_RADIUS_M,
  WORLD_GROUND_TILE_M,
  stonecrestGroundExtensionCenters,
  tileIntersectsGroundDisk,
  worldGroundUvRepeat,
  RIDGE_MAX_TOP_Y,
  RIDGE_RING_INNER_M,
  SKY_DOME_RADIUS,
  SKY_HORIZON_Y,
  STONECREST_SKY_CUBE_FACES,
  STONECREST_SKY_CUBE_PATH,
  STONECREST_SKY_CUBE_URLS,
  TEK_BARRIER_FRAGMENT,
  TEK_CYAN,
  TEK_DOME_RADIUS,
  TEK_GOLD,
  TEK_PROXIMITY_RANGE_M,
  WORLD_CAMERA_FAR,
  applyCubeSkyBackground,
  boundaryProximity01,
  clampToPlayableSquare,
  closestPlayableBoundaryPoint,
  configureCubeSkyTexture,
  configureSkyTexture,
  createSkyDomeMaterial,
  createTekBarrierMaterial,
  disposeSkyResources,
  distanceToPlayableBoundary,
  restoreCubeSkyBackground,
  tekBarrierUniforms,
  updateTekBarrierUniforms,
} from '../stonecrestContainment';

const srcRoot = resolve(__dirname, '../..');
const publicRoot = resolve(__dirname, '../../../public');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

function sha256(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

describe('Stonecrest ARK containment helpers', () => {
  it('exposes approved skybox URLs, camera far plane, and Tek barrier colors', () => {
    expect(STONECREST_SKY_CUBE_PATH).toBe('/assets/skybox/stonecrest-v2/');
    expect([...STONECREST_SKY_CUBE_FACES]).toEqual(['px.webp', 'nx.webp', 'py.webp', 'ny.webp', 'pz.webp', 'nz.webp']);
    expect(STONECREST_SKY_CUBE_URLS).toEqual([
      '/assets/skybox/stonecrest-v2/px.webp',
      '/assets/skybox/stonecrest-v2/nx.webp',
      '/assets/skybox/stonecrest-v2/py.webp',
      '/assets/skybox/stonecrest-v2/ny.webp',
      '/assets/skybox/stonecrest-v2/pz.webp',
      '/assets/skybox/stonecrest-v2/nz.webp',
    ]);
    expect(SKY_DOME_RADIUS).toBe(200);
    expect(WORLD_CAMERA_FAR).toBeGreaterThanOrEqual(450);
    expect(TEK_CYAN).toBe('#29E0C8');
    expect(TEK_GOLD).toBe('#E8C46A');
    expect(PLAYABLE_HALF_EXTENT).toBe(ZONE_LIMIT);
    expect(TEK_DOME_RADIUS).toBeGreaterThan(ZONE_LIMIT * Math.SQRT2);
    expect(SKY_HORIZON_Y).toBe(FP_EYE_HEIGHT);
    expect(RIDGE_RING_INNER_M).toBeGreaterThan(ZONE_LIMIT * 3);
    expect(RIDGE_MAX_TOP_Y).toBeLessThan(FP_EYE_HEIGHT);
    expect(GROUND_SKIRT_RADIUS_M).toBeGreaterThan(PLAYABLE_FLOOR_EDGE_M + 40);
    expect(GROUND_SKIRT_Y).toBeLessThan(0);
    expect(WORLD_GROUND_RADIUS_M).toBe(TEK_DOME_RADIUS);
    expect(worldGroundUvRepeat()).toBeCloseTo((WORLD_GROUND_RADIUS_M * 2) / WORLD_GROUND_TILE_M, 6);
    expect(tileIntersectsGroundDisk(22, 0)).toBe(true);
    expect(tileIntersectsGroundDisk(30, 30)).toBe(false);
    const extension = stonecrestGroundExtensionCenters();
    expect(extension.length).toBeGreaterThan(8);
    expect(extension.every((tile) => Math.hypot(tile.x, tile.z) > PLAYABLE_FLOOR_EDGE_M - WORLD_GROUND_TILE_M)).toBe(true);
    const covers = (x: number, z: number) => extension.some((tile) => (
      Math.abs(x - tile.x) <= WORLD_GROUND_TILE_M * 0.5 + 1e-6
      && Math.abs(z - tile.z) <= WORLD_GROUND_TILE_M * 0.5 + 1e-6
    ));
    expect(covers(PLAYABLE_FLOOR_EDGE_M + 1.2, 0)).toBe(true);
    expect(covers(WORLD_GROUND_RADIUS_M - 0.05, 0)).toBe(true);
    expect(covers(0, -(WORLD_GROUND_RADIUS_M - 0.05))).toBe(true);
    expect(readSrc('world/StonecrestTerrain.tsx')).toContain('kit.geometry.clone()');
  });

  it('verifies staged cubemap faces by hash and byte size', () => {
    const expectedFaces: Record<string, { bytes: number; hash: string }> = {
      'px.webp': { bytes: 141804, hash: '6649dd8bcfe7b6848eb16a90d0a9356fc3a2cec700d3f2eb8d30338a824a26ba' },
      'nx.webp': { bytes: 141610, hash: '6f3e01cfc8f444d9fe0911dc1fa01676b5d1755313ad400ba19297699a6d5d9b' },
      'py.webp': { bytes: 34596, hash: '1538278548b3062a3e91f0752eca26b83cca182dddb44282ed0b583475909020' },
      'ny.webp': { bytes: 13544, hash: '14bdc9ece83f0e464a16df001b1496a71dfaf5923cfc915ecfb19b4c04e05e82' },
      'pz.webp': { bytes: 141494, hash: '031c7196660f8fbc6c6eddbd4ed333c79bf454e9963beecddb309440bfb96596' },
      'nz.webp': { bytes: 146714, hash: '0fc81cbe014fa98c682f0eaa424233ba2ba6f0e9fdc0aa94c3d86a65962e5ffd' },
    };
    STONECREST_SKY_CUBE_FACES.forEach((face) => {
      const facePath = resolve(publicRoot, `assets/skybox/stonecrest-v2/${face}`);
      const bytes = readFileSync(facePath);
      expect(bytes.byteLength).toBe(expectedFaces[face].bytes);
      expect(sha256(facePath)).toBe(expectedFaces[face].hash);
    });
    expect(existsSync(resolve(publicRoot, 'assets/skybox/stonecrest_edge_sky_4k.webp'))).toBe(false);
    expect(existsSync(resolve(publicRoot, 'assets/skybox/camp_ember_valley_sky_4k.webp'))).toBe(false);
  });

  it('builds hex-barrier uniforms and updates player proximity each sample', () => {
    const uniforms = tekBarrierUniforms();
    expect(uniforms.uTime.value).toBe(0);
    expect(uniforms.uRadius.value).toBe(TEK_DOME_RADIUS);
    expect(uniforms.uCyanColor.value.getHexString()).toBe('29e0c8');
    expect(uniforms.uGoldColor.value.getHexString()).toBe('e8c46a');
    expect(uniforms.uHalfExtent.value).toBe(ZONE_LIMIT);
    expect(TEK_BARRIER_FRAGMENT).toContain('uTime');
    expect(TEK_BARRIER_FRAGMENT).toContain('uPlayerPos');
    expect(TEK_BARRIER_FRAGMENT).toContain('uRadius');
    expect(TEK_BARRIER_FRAGMENT).toContain('uCyanColor');
    expect(TEK_BARRIER_FRAGMENT).toContain('uGoldColor');

    updateTekBarrierUniforms(uniforms, 0, 0, 1.25);
    expect(uniforms.uTime.value).toBe(1.25);
    expect(uniforms.uPlayerPos.value.x).toBe(0);
    expect(uniforms.uProximity.value).toBe(0);

    updateTekBarrierUniforms(uniforms, ZONE_LIMIT - 1.5, 0.2, 2.5);
    expect(uniforms.uProximity.value).toBeGreaterThan(0.7);
    expect(uniforms.uBoundaryPoint.value.x).toBeCloseTo(ZONE_LIMIT, 5);
  });

  it('clamps to the playable square and measures boundary proximity', () => {
    expect(clampToPlayableSquare(40, -40)).toEqual({ x: ZONE_LIMIT, z: -ZONE_LIMIT });
    expect(distanceToPlayableBoundary(0, 0)).toBeCloseTo(ZONE_LIMIT, 5);
    expect(distanceToPlayableBoundary(ZONE_LIMIT, 0)).toBeCloseTo(0, 5);
    expect(distanceToPlayableBoundary(ZONE_LIMIT + 2, 0)).toBeCloseTo(-2, 5);
    expect(closestPlayableBoundaryPoint(10, 1)).toEqual({ x: ZONE_LIMIT, z: 1 });
    expect(closestPlayableBoundaryPoint(2, -16)).toEqual({ x: 2, z: -ZONE_LIMIT });
    expect(boundaryProximity01(ZONE_LIMIT)).toBe(0);
    expect(boundaryProximity01(TEK_PROXIMITY_RANGE_M)).toBe(0);
    expect(boundaryProximity01(0)).toBe(1);
    expect(boundaryProximity01(6)).toBeGreaterThan(0.4);
    expect(boundaryProximity01(6)).toBeLessThan(1);
  });

  it('configures sky textures and disposes geometry, material, and texture', () => {
    const texture = new THREE.Texture();
    configureSkyTexture(texture);
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.minFilter).toBe(THREE.LinearFilter);
    expect(texture.magFilter).toBe(THREE.LinearFilter);

    const geometry = new THREE.SphereGeometry(2, 8, 6);
    const material = createSkyDomeMaterial(texture);
    expect(material.side).toBe(THREE.BackSide);
    expect(material.fog).toBe(false);
    expect(material.depthWrite).toBe(false);

    const barrier = createTekBarrierMaterial();
    expect(barrier.transparent).toBe(true);
    expect(barrier.depthWrite).toBe(false);
    expect(barrier.fog).toBe(false);
    expect(barrier.blending).toBe(THREE.AdditiveBlending);
    expect(barrier.uniforms.uCyanColor).toBeDefined();
    expect(barrier.uniforms.uGoldColor).toBeDefined();
    expect(barrier.uniforms.uPlayerPos).toBeDefined();

    let geometryDisposed = false;
    let materialDisposed = false;
    let textureDisposed = false;
    geometry.addEventListener('dispose', () => {
      geometryDisposed = true;
    });
    material.addEventListener('dispose', () => {
      materialDisposed = true;
    });
    texture.addEventListener('dispose', () => {
      textureDisposed = true;
    });
    disposeSkyResources({ geometry, material, texture });
    barrier.dispose();
    expect(geometryDisposed).toBe(true);
    expect(materialDisposed).toBe(true);
    expect(textureDisposed).toBe(true);
  });

  it('configures the cubemap sky, applies scene.background, and disposes cleanly', () => {
    const cubeTexture = new THREE.CubeTexture();
    configureCubeSkyTexture(cubeTexture);
    expect(cubeTexture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(cubeTexture.generateMipmaps).toBe(true);
    expect(cubeTexture.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(cubeTexture.magFilter).toBe(THREE.LinearFilter);

    const scene = new THREE.Scene();
    const previous = new THREE.Color('#3A4450');
    scene.background = previous;
    const restoredFrom = applyCubeSkyBackground(scene, cubeTexture);
    expect(scene.background).toBe(cubeTexture);
    expect(restoredFrom).toBe(previous);

    let cubeDisposed = false;
    cubeTexture.addEventListener('dispose', () => {
      cubeDisposed = true;
    });
    restoreCubeSkyBackground(scene, previous, cubeTexture);
    expect(scene.background).toBe(previous);
    expect(cubeDisposed).toBe(true);
  });

  it('wires the three containment layers into /world and restores the Camp dark backdrop', () => {
    const scene = readSrc('world/StonecrestEdgeScene.tsx');
    const camera = readSrc('world/cameraMode.ts');
    const canvas = readSrc('world/WorldCanvas.tsx');
    const layers = readSrc('world/StonecrestContainment.tsx');
    const camp = readSrc('components/camp/CampSanctuary3D.tsx');
    expect(scene).toContain('<StonecrestSkyDome');
    expect(scene).toContain('<StonecrestGroundSkirt');
    expect(scene).toContain('<BasaltRidgeRing');
    expect(scene).toContain('<TekContainmentDome');
    expect(scene).toContain('fogExp2');
    expect(scene).not.toContain('<color attach="background"');
    expect(scene).not.toContain('UnrealBloom');
    expect(scene).not.toContain('PetraSkyDome');
    expect(camera).toContain('WORLD_CAMERA_FAR');
    expect(canvas).toContain('FP_FAR');
    expect(layers).toContain('CubeTextureLoader');
    expect(layers).toContain('STONECREST_SKY_CUBE_PATH');
    expect(layers).toContain('STONECREST_SKY_CUBE_FACES');
    expect(layers).toContain('configureCubeSkyTexture');
    expect(layers).toContain('applyCubeSkyBackground');
    expect(layers).toContain('restoreCubeSkyBackground');
    expect(layers).toContain('disposeSkyResources');
    expect(layers).toContain('updateTekBarrierUniforms');
    expect(layers).toContain('GROUND_SKIRT_RADIUS_M');
    expect(readSrc('world/stonecrestContainment.ts')).toContain("'/assets/skybox/stonecrest-v2/'");
    STONECREST_SKY_CUBE_FACES.forEach((face) => {
      expect(readSrc('world/stonecrestContainment.ts')).toContain(`'${face}'`);
    });
    expect(readSrc('world/stonecrestContainment.ts')).toContain('THREE.SRGBColorSpace');
    expect(camp).toContain('#16101c');
    expect(camp).not.toContain('createCampValleySkyDome');
    expect(camp).not.toContain('campValleySky');
    expect(camp).not.toContain('UnrealBloom');
    expect(existsSync(resolve(srcRoot, 'components/camp/campValleySky.ts'))).toBe(false);
  });
});
