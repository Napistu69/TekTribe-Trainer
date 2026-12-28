import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as THREE from 'three';
import {
  CAMP_CARNO_BONES,
  CAMP_CARNO_FILE,
  CAMP_CARNO_HEADBUTT,
  CAMP_CARNO_IDLE,
  CAMP_CARNO_SHA256,
  CAMP_CARNO_WALK,
  CAMP_DILO_BONES,
  CAMP_DILO_FILE,
  CAMP_DILO_IDLE,
  CAMP_DILO_MORPH,
  CAMP_DILO_SHA256,
  CAMP_DILO_SPIT,
  CAMP_DILO_WALK,
  CAMP_PARASAUR_FILE,
  CAMP_PARASAUR_IDLE,
  CAMP_PARASAUR_SHA256,
  CAMP_PARASAUR_SONAR_PING,
  CAMP_PARASAUR_WALK,
  CAMP_REX_FILE,
  CAMP_REX_IDLE,
  CAMP_REX_ROAR_BITE,
  CAMP_REX_SHA256,
  CAMP_REX_WALK,
  CAMP_STEGO_FILE,
  CAMP_STEGO_IDLE,
  CAMP_STEGO_SHA256,
  CAMP_STEGO_TAIL_SWIPE,
  CAMP_STEGO_WALK,
  campCreatureLook,
} from '../campCreatureCatalog';
import { plantOnSurface, plantRelicHover } from '../campGltfPlant';
import {
  CAMP_BEACON_PLINTH_TOP_Y,
  CAMP_PROP_ASSETS,
  CAMP_RELIC_HOVER_MAX_Y,
  CAMP_RELIC_HOVER_MIN_Y,
  CAMP_RELIC_HOVER_Y,
  standingStoneYaw,
} from '../campPropAssets';
import {
  CAMP_PROP_SLOTS,
  campPropSlot,
  campSlotsAwaitingGlb,
  campTexturedPropSlots,
  inwardYaw,
} from '../campPropSlots';
import { CAMP_OBSTACLES, CAMP_SHELTER, CAMP_TROUGH } from '../campRoaming';
import { buildProceduralCreature, proceduralCreatureHasLimbs } from '../campProceduralCreature';
import {
  CAMP_SHEPHERD_GUIDES,
  SHEPHERD_SOURCE_HEIGHT_M,
  SHEPHERD_TARGET_HEIGHT,
  campShepherdById,
  dismissShepherdFocus,
  nextShepherdFocus,
  shepherdCallout,
  shepherdHeightInRange,
  shepherdWorldScale,
} from '../campShepherdGuides';
import {
  CAMP_TERRAIN_SKIRT,
  buildClearingAlbedoPixels,
  clearingElevation,
  clearingRadialFade,
} from '../campTerrain';
import { CAMP_CLEARING_RADIUS } from '../campRoaming';

describe('perched Shepherd guides', () => {
  it('wires Feathered and Furry Shepherd v02 metadata, scale, and staggered Idle phase', () => {
    expect(CAMP_SHEPHERD_GUIDES).toHaveLength(2);
    const feathered = campShepherdById('feathered-shepherd');
    const furry = campShepherdById('furry-shepherd');
    expect(feathered?.glb).toBe('/assets/3d/companions/feathered-shepherd_v02.glb');
    expect(furry?.glb).toBe('/assets/3d/companions/furry-shepherd_v02.glb');
    expect(feathered?.idleClip).toBe('Idle');
    expect(furry?.idleClip).toBe('Idle');
    expect(feathered?.sourceHeightM).toBe(SHEPHERD_SOURCE_HEIGHT_M);
    expect(furry?.targetHeight).toBe(SHEPHERD_TARGET_HEIGHT);
    expect(feathered?.idlePhase).not.toBe(furry?.idlePhase);
    expect(feathered?.perchSlotId).toBe('feathered-perch');
    expect(furry?.perchSlotId).toBe('furry-plinth');
  });

  it('scales the 65.5 mm source height into the 0.55–0.65 figurine range', () => {
    const scale = shepherdWorldScale(SHEPHERD_SOURCE_HEIGHT_M);
    const height = SHEPHERD_SOURCE_HEIGHT_M * scale;
    expect(height).toBeCloseTo(SHEPHERD_TARGET_HEIGHT, 5);
    expect(shepherdHeightInRange(height)).toBe(true);
    expect(shepherdHeightInRange(0.4)).toBe(false);
  });

  it('exposes Glass Doctrine callouts and dismisses them on reset or companion click', () => {
    expect(shepherdCallout('feathered-shepherd').title).toBe('Feathered Shepherd · Flock Keeper');
    expect(shepherdCallout('furry-shepherd').title).toBe('Furry Shepherd · Herd Guardian');
    expect(shepherdCallout('feathered-shepherd').flavor.length).toBeGreaterThan(12);
    expect(nextShepherdFocus(null, 'furry-shepherd')).toBe('furry-shepherd');
    expect(dismissShepherdFocus('reset', 'feathered-shepherd')).toBeNull();
    expect(dismissShepherdFocus('companion', 'furry-shepherd')).toBeNull();
  });
});

describe('modular camp prop slots', () => {
  it('wires the five Ember-Hearth Clearing GLBs and keeps perch fallbacks', () => {
    expect(campPropSlot('hearth')?.glb).toBe('/assets/3d/camp/camp-hearth_v03.glb');
    expect(campPropSlot('shelter')?.glb).toBe('/assets/3d/camp/camp-shelter_v02.glb');
    expect(campPropSlot('trough')?.glb).toBe('/assets/3d/camp/camp-trough_v03.glb');
    expect(campPropSlot('stone-0')?.glb).toBe('/assets/3d/camp/camp-standing-stone_v02.glb');
    expect(campPropSlot('beacon-plinth')?.glb).toBe('/assets/3d/camp/camp-beacon-plinth_v03.glb');
    expect(campPropSlot('beacon-plinth')?.surfaceY).toBe(CAMP_BEACON_PLINTH_TOP_Y);
    expect(campPropSlot('feathered-perch')?.fallback).toBe('sandstone-ledge-timber-beam');
    expect(campPropSlot('furry-plinth')?.fallback).toBe('basalt-sandstone-plinth');
    expect(campPropSlot('beacon-relic')?.glb).toBe('/assets/3d/guides/ae-relic_v02.glb');
    expect(campPropSlot('beacon-relic')?.surfaceY).toBe(CAMP_RELIC_HOVER_Y);
    expect(campSlotsAwaitingGlb().map((slot) => slot.id)).toEqual(['feathered-perch', 'furry-plinth']);
    expect(campTexturedPropSlots()).toHaveLength(12);
    expect(CAMP_PROP_SLOTS.every((slot) => slot.fallback.length > 0)).toBe(true);
    const perch = campPropSlot('feathered-perch')!;
    expect(inwardYaw(perch.x, perch.z)).toBeCloseTo(Math.atan2(-perch.x, -perch.z), 6);
    expect(standingStoneYaw(0, 0.4)).not.toBe(standingStoneYaw(1, 0.4));
  });

  it('ships the finalized camp GLBs with matching SHA-256 hashes', () => {
    CAMP_PROP_ASSETS.forEach((asset) => {
      const filePath = resolve(__dirname, '../../../../public/assets/3d/camp', asset.fileName);
      const bytes = readFileSync(filePath);
      const digest = createHash('sha256').update(bytes).digest('hex');
      expect(digest).toBe(asset.sha256);
      expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    });
  });

  it('hovers the relic above the plinth and keeps roaming radii on the new footprints', () => {
    expect(CAMP_RELIC_HOVER_Y).toBeGreaterThanOrEqual(CAMP_RELIC_HOVER_MIN_Y);
    expect(CAMP_RELIC_HOVER_Y).toBeLessThanOrEqual(CAMP_RELIC_HOVER_MAX_Y);
    expect(CAMP_RELIC_HOVER_Y).toBeGreaterThan(CAMP_BEACON_PLINTH_TOP_Y + 0.3);
    const shelter = CAMP_OBSTACLES.find((item) => item.id === 'shelter')!;
    const trough = CAMP_OBSTACLES.find((item) => item.id === 'trough')!;
    const hearth = CAMP_OBSTACLES.find((item) => item.id === 'hearth')!;
    expect(shelter.radius).toBeGreaterThanOrEqual(1.85);
    expect(trough.radius).toBeGreaterThanOrEqual(0.85);
    expect(hearth.radius).toBeGreaterThan(0.85);
    expect(shelter.x).toBe(CAMP_SHELTER.x);
    expect(trough.z).toBe(CAMP_TROUGH.z);
  });
});

describe('grounded clearing terrain helpers', () => {
  it('undulates the moss clearing and drops a radial skirt into dusk', () => {
    const center = clearingElevation(0.2, -0.1, CAMP_CLEARING_RADIUS);
    const mid = clearingElevation(3.2, 1.4, CAMP_CLEARING_RADIUS);
    const skirt = clearingElevation(CAMP_CLEARING_RADIUS + CAMP_TERRAIN_SKIRT * 0.9, 0, CAMP_CLEARING_RADIUS);
    expect(center).not.toBeCloseTo(mid, 3);
    expect(skirt).toBeLessThan(mid - 0.2);
    expect(clearingRadialFade(0, 0, CAMP_CLEARING_RADIUS)).toBe(1);
    expect(clearingRadialFade(CAMP_CLEARING_RADIUS + CAMP_TERRAIN_SKIRT, 0, CAMP_CLEARING_RADIUS)).toBe(0);
  });

  it('bakes moss, hearth flagstone, and dusk-fade albedo pixels', () => {
    const pixels = buildClearingAlbedoPixels(32, CAMP_CLEARING_RADIUS, CAMP_CLEARING_RADIUS + CAMP_TERRAIN_SKIRT);
    expect(pixels).toHaveLength(32 * 32 * 4);
    const center = (16 * 32 + 16) * 4;
    const corner = 0;
    expect(pixels[center + 3]).toBe(255);
    expect(pixels[corner]).toBeLessThan(pixels[center]);
  });
});

describe('GLB planting helpers', () => {
  it('scales a Shepherd-sized mesh onto a perch with feet flush to the surface', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, SHEPHERD_SOURCE_HEIGHT_M, 0.04));
    mesh.position.y = SHEPHERD_SOURCE_HEIGHT_M / 2;
    const root = new THREE.Group();
    root.add(mesh);
    const planted = plantOnSurface(root, 1.28, SHEPHERD_TARGET_HEIGHT);
    expect(shepherdHeightInRange(planted.height)).toBe(true);
    expect(planted.minY).toBeCloseTo(1.28, 3);
    expect(planted.maxY).toBeCloseTo(1.28 + SHEPHERD_TARGET_HEIGHT, 3);
  });

  it('locks a relic upright at the hover height', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.08));
    const root = new THREE.Group();
    root.add(mesh);
    root.rotation.set(0.4, 0.2, 0.3);
    const planted = plantRelicHover(root, 0, 0.46);
    expect(root.rotation.x).toBe(0);
    expect(root.rotation.y).toBe(0);
    expect(root.rotation.z).toBe(0);
    expect(planted.height).toBeCloseTo(0.46, 3);
    expect((planted.minY + planted.maxY) / 2).toBeCloseTo(0, 3);
  });
});

describe('Parasaur v08 camp asset', () => {
  it('ships parasaur_v08.glb with the Form Forger SHA-256 and clip names', () => {
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', CAMP_PARASAUR_FILE);
    const bytes = readFileSync(filePath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(digest).toBe(CAMP_PARASAUR_SHA256);
    expect(bytes.byteLength).toBe(1_413_332);
    expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      animations?: Array<{ name?: string }>;
      materials?: Array<{ name?: string; emissiveFactor?: number[] }>;
      skins?: Array<{ joints?: number[] }>;
    };
    expect((json.animations ?? []).map((clip) => clip.name)).toEqual([
      CAMP_PARASAUR_IDLE,
      CAMP_PARASAUR_WALK,
      CAMP_PARASAUR_SONAR_PING,
    ]);
    expect(json.materials?.[0]?.name).toBe('M_Parasaur');
    expect(json.materials?.[0]?.emissiveFactor).toBeUndefined();
    expect(json.skins?.[0]?.joints?.length).toBeGreaterThanOrEqual(29);
    expect(campCreatureLook('parasaur').glb).toContain(CAMP_PARASAUR_FILE);
  });
});

describe('Stegosaurus v03 camp asset', () => {
  it('ships stego_v03.glb with the Form Forger SHA-256 and clip names', () => {
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', CAMP_STEGO_FILE);
    const bytes = readFileSync(filePath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(digest).toBe(CAMP_STEGO_SHA256);
    expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      animations?: Array<{ name?: string }>;
      materials?: Array<{ name?: string; emissiveFactor?: number[] }>;
    };
    expect((json.animations ?? []).map((clip) => clip.name)).toEqual([
      CAMP_STEGO_IDLE,
      CAMP_STEGO_WALK,
      CAMP_STEGO_TAIL_SWIPE,
    ]);
    expect(json.materials?.[0]?.name).toBe('M_Stego');
    expect(json.materials?.[0]?.emissiveFactor).toBeUndefined();
    expect(campCreatureLook('stego').glb).toContain(CAMP_STEGO_FILE);
  });
});

describe('Tyrannosaurus Rex v04 camp asset', () => {
  it('ships rex_v04.glb with the Form Forger SHA-256 and clip names', () => {
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', CAMP_REX_FILE);
    const bytes = readFileSync(filePath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(digest).toBe(CAMP_REX_SHA256);
    expect(bytes.byteLength).toBe(1_489_800);
    expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      animations?: Array<{ name?: string }>;
      materials?: Array<{ name?: string; emissiveFactor?: number[] }>;
      skins?: Array<{ joints?: number[] }>;
    };
    expect((json.animations ?? []).map((clip) => clip.name)).toEqual([
      CAMP_REX_IDLE,
      CAMP_REX_WALK,
      CAMP_REX_ROAR_BITE,
    ]);
    expect(json.materials?.map((material) => material.name)).toEqual(['M_Rex', 'M_Rex_Teeth']);
    expect(json.materials?.[0]?.emissiveFactor).toBeUndefined();
    expect(json.skins?.[0]?.joints?.length).toBeGreaterThanOrEqual(31);
    expect(campCreatureLook('rex').glb).toContain(CAMP_REX_FILE);
  });
});

describe('Dilophosaurus v03 camp asset', () => {
  it('ships dilo_v03.glb with the Form Forger SHA-256, clips, 38-bone rig, and Frill_Flare morph', () => {
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', CAMP_DILO_FILE);
    const bytes = readFileSync(filePath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(digest).toBe(CAMP_DILO_SHA256);
    expect(bytes.byteLength).toBe(1_486_340);
    expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      animations?: Array<{ name?: string }>;
      materials?: Array<{ name?: string; emissiveFactor?: number[] }>;
      skins?: Array<{ joints?: number[] }>;
      nodes?: Array<{ name?: string }>;
      meshes?: Array<{ extras?: { targetNames?: string[] }; primitives?: Array<{ targets?: unknown[] }> }>;
    };
    expect((json.animations ?? []).map((clip) => clip.name)).toEqual([
      CAMP_DILO_IDLE,
      CAMP_DILO_WALK,
      CAMP_DILO_SPIT,
    ]);
    expect(json.materials?.[0]?.name).toBe('M_Dilo');
    expect(json.materials?.[0]?.emissiveFactor).toBeUndefined();
    expect(json.skins?.[0]?.joints?.length).toBe(37);
    expect(json.nodes?.some((node) => node.name === 'Dilo_Rig')).toBe(true);
    expect((json.skins?.[0]?.joints?.length ?? 0) + 1).toBe(CAMP_DILO_BONES);
    expect(json.meshes?.[0]?.extras?.targetNames).toEqual([CAMP_DILO_MORPH]);
    expect(json.meshes?.[0]?.primitives?.[0]?.targets).toHaveLength(1);
    expect(campCreatureLook('dilo').glb).toContain(CAMP_DILO_FILE);
    expect(campCreatureLook('dilo').idle).toBe(CAMP_DILO_IDLE);
    expect(campCreatureLook('dilo').walk).toBe(CAMP_DILO_WALK);
    expect(campCreatureLook('dilo').greet).toBe(CAMP_DILO_SPIT);
  });
});

describe('Carnotaurus v03 camp asset', () => {
  it('ships carno_v03.glb with the Form Forger SHA-256, clips, and 30-bone rig', () => {
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', CAMP_CARNO_FILE);
    const bytes = readFileSync(filePath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(digest).toBe(CAMP_CARNO_SHA256);
    expect(bytes.byteLength).toBe(1_497_244);
    expect(bytes.subarray(0, 4).toString('utf8')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      animations?: Array<{ name?: string }>;
      materials?: Array<{ name?: string; emissiveFactor?: number[] }>;
      skins?: Array<{ joints?: number[] }>;
      nodes?: Array<{ name?: string }>;
    };
    expect((json.animations ?? []).map((clip) => clip.name)).toEqual([
      CAMP_CARNO_IDLE,
      CAMP_CARNO_WALK,
      CAMP_CARNO_HEADBUTT,
    ]);
    expect(json.materials?.[0]?.name).toBe('M_Carno');
    expect(json.materials?.[0]?.emissiveFactor).toBeUndefined();
    expect(json.skins?.[0]?.joints?.length).toBe(29);
    expect(json.nodes?.some((node) => node.name === 'Carno_Rig')).toBe(true);
    expect((json.skins?.[0]?.joints?.length ?? 0) + 1).toBe(CAMP_CARNO_BONES);
    expect(campCreatureLook('carno').glb).toContain(CAMP_CARNO_FILE);
    expect(campCreatureLook('carno').idle).toBe(CAMP_CARNO_IDLE);
    expect(campCreatureLook('carno').walk).toBe(CAMP_CARNO_WALK);
    expect(campCreatureLook('carno').greet).toBe(CAMP_CARNO_HEADBUTT);
  });
});

describe('non-GLB creature fallbacks', () => {
  it('builds a recognizable Stego silhouette with plates, legs, head, and tail', () => {
    const look = campCreatureLook('stego');
    expect(look.plan).toBe('stego');
    const stego = buildProceduralCreature(look);
    expect(stego.name).toBe('fallback-stego');
    expect(proceduralCreatureHasLimbs(stego)).toBe(true);
    let cones = 0;
    stego.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry && mesh.geometry.type === 'ConeGeometry') cones += 1;
    });
    expect(cones).toBeGreaterThanOrEqual(5);
    const box = new THREE.Box3().setFromObject(stego);
    expect(box.max.z - box.min.z).toBeGreaterThan(1);
    expect(box.max.y).toBeGreaterThan(0.7);
  });

  it('gives other non-GLB plans legs or wings instead of a bare capsule', () => {
    (['trike', 'rex', 'ptera'] as const).forEach((species) => {
      const creature = buildProceduralCreature(campCreatureLook(species));
      expect(creature.children.length).toBeGreaterThan(3);
    });
    expect(proceduralCreatureHasLimbs(buildProceduralCreature(campCreatureLook('trike')))).toBe(true);
    expect(proceduralCreatureHasLimbs(buildProceduralCreature(campCreatureLook('rex')))).toBe(true);
    expect(campCreatureLook('rex').plan).toBe('rex');
  });
});
