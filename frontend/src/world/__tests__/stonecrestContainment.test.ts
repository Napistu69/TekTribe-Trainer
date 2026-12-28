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
  RIDGE_MAX_TOP_Y,
  RIDGE_RING_INNER_M,
  SKY_DOME_RADIUS,
  SKY_HORIZON_Y,
  STONECREST_SKY_URL,
  TEK_BARRIER_FRAGMENT,
  TEK_CYAN,
  TEK_DOME_RADIUS,
  TEK_GOLD,
  TEK_PROXIMITY_RANGE_M,
  WORLD_CAMERA_FAR,
  boundaryProximity01,
  clampToPlayableSquare,
  closestPlayableBoundaryPoint,
  configureSkyTexture,
  createSkyDomeMaterial,
  createTekBarrierMaterial,
  disposeSkyResources,
  distanceToPlayableBoundary,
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
    expect(STONECREST_SKY_URL).toBe('/assets/skybox/stonecrest_edge_sky_4k.webp');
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
  });

  it('verifies the staged 4K Stonecrest WebP skybox by hash and byte size', () => {
    const worldPath = resolve(publicRoot, 'assets/skybox/stonecrest_edge_sky_4k.webp');
    const campPath = resolve(publicRoot, 'assets/skybox/camp_ember_valley_sky_4k.webp');
    const worldBytes = readFileSync(worldPath);
    expect(worldBytes.byteLength).toBe(360982);
    expect(sha256(worldPath)).toBe('d2f80db29257228be5aa93c8ffc9bba2c32c988e45b105c1911a6d524989ade3');
    expect(existsSync(campPath)).toBe(false);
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
    expect(scene).not.toContain('UnrealBloom');
    expect(scene).not.toContain('PetraSkyDome');
    expect(camera).toContain('WORLD_CAMERA_FAR');
    expect(canvas).toContain('FP_FAR');
    expect(layers).toContain('STONECREST_SKY_URL');
    expect(layers).toContain('disposeSkyResources');
    expect(layers).toContain('updateTekBarrierUniforms');
    expect(layers).toContain('GROUND_SKIRT_RADIUS_M');
    expect(camp).toContain('#16101c');
    expect(camp).not.toContain('createCampValleySkyDome');
    expect(camp).not.toContain('campValleySky');
    expect(camp).not.toContain('UnrealBloom');
    expect(existsSync(resolve(srcRoot, 'components/camp/campValleySky.ts'))).toBe(false);
  });
});
