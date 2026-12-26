import * as THREE from 'three';
import { cloneGltfScene, loadOptionalGLB } from '../../world/useGLB';
import {
  CAMP_BEACON_PLINTH_GLB,
  CAMP_HEARTH_GLB,
  CAMP_SHELTER_GLB,
  CAMP_STANDING_STONE_GLB,
  CAMP_TROUGH_GLB,
  CAMP_RELIC_HOVER_Y,
  standingStoneYaw,
} from './campPropAssets';
import {
  CAMP_BEACON,
  CAMP_CLEARING_RADIUS,
  CAMP_FEATHERED_PERCH,
  CAMP_FURRY_PLINTH,
  CAMP_HEARTH,
  CAMP_SHELTER,
  CAMP_STANDING_STONES,
  CAMP_TROUGH,
} from './campRoaming';
import { CAMP_PROP_SLOTS, campPropSlot, inwardYaw } from './campPropSlots';
import {
  CAMP_TERRAIN_SKIRT,
  CAMP_TERRAIN_TEXTURE_SIZE,
  buildClearingAlbedoPixels,
  clearingElevation,
} from './campTerrain';

export const CAMP_GOLD = '#E8C46A';
export const CAMP_FIRE = '#ff8c3a';
export const CAMP_FIRE_HOT = '#ffb85c';
export const CAMP_CARE_GOLD = '#E8C46A';
export const CAMP_CARE_EMERALD = '#3DDC97';
export const CAMP_RELIC_GLB = '/assets/3d/guides/ae-relic_v02.glb';
export const CAMP_RELIC_HEIGHT = 0.54;
export { CAMP_RELIC_HOVER_Y };

export interface CampPerchHandle {
  id: string;
  root: THREE.Group;
  surfaceY: number;
  focus: THREE.Vector3;
}

export interface EmberHearthHandles {
  root: THREE.Group;
  fireLight: THREE.PointLight;
  lanternLight: THREE.PointLight;
  beacon: THREE.Object3D;
  beaconAnchor: THREE.Group;
  beaconLight: THREE.PointLight;
  emberMotes: THREE.Points;
  fernLights: THREE.PointLight[];
  perches: Record<string, CampPerchHandle>;
  tick: (elapsed: number) => void;
}

function basaltMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#2A2724',
    roughness: 0.92,
    metalness: 0.08,
  });
}

function mossMaterial(map?: THREE.Texture | null): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: map ? '#ffffff' : '#4A5C34',
    map: map ?? null,
    roughness: 0.96,
    metalness: 0.02,
    vertexColors: !map,
  });
}

function stoneMaterial(color = '#4A453E'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.06,
  });
}

function sandstoneMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#C4A06A',
    roughness: 0.78,
    metalness: 0.05,
  });
}

function timberMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#5A3A24',
    roughness: 0.84,
    metalness: 0.04,
  });
}

function goldRuneMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: CAMP_GOLD,
    emissive: CAMP_GOLD,
    emissiveIntensity: 0.85,
    roughness: 0.38,
    metalness: 0.22,
  });
}

function groundY(x: number, z: number): number {
  return clearingElevation(x, z, CAMP_CLEARING_RADIUS);
}

function makeClearingTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = CAMP_TERRAIN_TEXTURE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const pixels = buildClearingAlbedoPixels(size, CAMP_CLEARING_RADIUS, CAMP_CLEARING_RADIUS + CAMP_TERRAIN_SKIRT);
  const image = ctx.createImageData(size, size);
  image.data.set(pixels);
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function sculptMossGlade(): THREE.Mesh {
  const worldRadius = CAMP_CLEARING_RADIUS + CAMP_TERRAIN_SKIRT;
  const geometry = new THREE.CircleGeometry(worldRadius, 96);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const dusk = new THREE.Color('#1a1424');
  const moss = new THREE.Color('#4A5C34');
  const stone = new THREE.Color('#3A3632');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = clearingElevation(x, z, CAMP_CLEARING_RADIUS);
    position.setY(i, y);
    const radial = Math.hypot(x, z);
    const tint = moss.clone();
    if (radial < 2.55) tint.lerp(stone, Math.max(0, 1 - radial / 2.55) * 0.75);
    if (radial > CAMP_CLEARING_RADIUS - 0.2) {
      const fade = Math.min(1, (radial - (CAMP_CLEARING_RADIUS - 0.2)) / CAMP_TERRAIN_SKIRT);
      tint.lerp(dusk, fade * fade);
    }
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, mossMaterial(makeClearingTexture()));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'moss-glade';
  mesh.userData.propSlot = 'clearing-terrain';
  return mesh;
}

function enableMeshShadows(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}

function markFallbackSlot(group: THREE.Group, slotId: string): THREE.Group {
  const meshSlot = new THREE.Group();
  meshSlot.name = 'mesh-slot';
  meshSlot.userData.propSlot = slotId;
  group.add(meshSlot);
  return meshSlot;
}

function clearMeshSlot(meshSlot: THREE.Object3D): void {
  while (meshSlot.children.length > 0) {
    const child = meshSlot.children[0];
    meshSlot.remove(child);
    disposeObject3D(child);
  }
}

function findPropHost(root: THREE.Object3D, slotId: string): THREE.Object3D | null {
  let host: THREE.Object3D | null = null;
  root.traverse((child) => {
    if (!host && child.userData.propSlot === slotId && child.name !== 'mesh-slot') host = child;
  });
  return host;
}

function placeClonedProp(meshSlot: THREE.Object3D, cloned: THREE.Object3D, slotId: string): void {
  cloned.name = `${slotId}-glb`;
  enableMeshShadows(cloned);
  meshSlot.add(cloned);
}

async function swapMeshSlot(root: THREE.Object3D, slotId: string, url: string): Promise<boolean> {
  const host = findPropHost(root, slotId);
  if (!host) return false;
  const meshSlot = host.getObjectByName('mesh-slot');
  if (!meshSlot) return false;
  const gltf = await loadOptionalGLB(url);
  if (!gltf) return false;
  clearMeshSlot(meshSlot);
  placeClonedProp(meshSlot, cloneGltfScene(gltf), slotId);
  host.userData.glb = url;
  return true;
}

export async function dressCampPropGlbs(handles: EmberHearthHandles): Promise<void> {
  const root = handles.root;
  await Promise.all([
    swapMeshSlot(root, 'hearth', CAMP_HEARTH_GLB),
    swapMeshSlot(root, 'shelter', CAMP_SHELTER_GLB),
    swapMeshSlot(root, 'trough', CAMP_TROUGH_GLB),
    swapMeshSlot(root, 'beacon-plinth', CAMP_BEACON_PLINTH_GLB),
  ]);

  const stoneGltf = await loadOptionalGLB(CAMP_STANDING_STONE_GLB);
  if (!stoneGltf) return;
  CAMP_STANDING_STONES.forEach((stone) => {
    const host = findPropHost(root, stone.id);
    const meshSlot = host?.getObjectByName('mesh-slot');
    if (!host || !meshSlot) return;
    clearMeshSlot(meshSlot);
    placeClonedProp(meshSlot, cloneGltfScene(stoneGltf), stone.id);
    host.userData.glb = CAMP_STANDING_STONE_GLB;
  });
}

function addHearthFlagstones(root: THREE.Group): void {
  const stone = basaltMaterial();
  const count = 16;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.12;
    const radius = 1.72 + (i % 3) * 0.16;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.4), stone);
    const x = CAMP_HEARTH.x + Math.sin(angle) * radius;
    const z = CAMP_HEARTH.z + Math.cos(angle) * radius;
    mesh.position.set(x, groundY(x, z) + 0.035, z);
    mesh.rotation.y = angle;
    mesh.rotation.z = ((i % 3) - 1) * 0.04;
    mesh.name = `hearth-flagstone-${i}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

function addBoulderRing(root: THREE.Group): void {
  const stone = basaltMaterial();
  const count = 18;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.2;
    const radius = CAMP_CLEARING_RADIUS + 0.18 + (i % 4) * 0.12;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34 + (i % 3) * 0.08, 0), stone);
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    boulder.position.set(x, groundY(x, z) + 0.16, z);
    boulder.rotation.set(angle * 0.35, angle, 0.18);
    boulder.scale.set(1.15 + (i % 2) * 0.2, 0.62 + (i % 3) * 0.08, 0.95);
    boulder.name = `basalt-boulder-${i}`;
    boulder.userData.propSlot = 'boulder-ring';
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    root.add(boulder);
  }
}

function addPerimeterTufts(root: THREE.Group): void {
  const fernMat = new THREE.MeshStandardMaterial({
    color: '#2A4A3A',
    emissive: '#1F6A52',
    emissiveIntensity: 0.18,
    roughness: 0.78,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#3A4A28',
    roughness: 0.9,
  });
  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2 + 0.37;
    const radius = CAMP_CLEARING_RADIUS - 0.55 + (i % 3) * 0.18;
    const tuft = new THREE.Group();
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    tuft.position.set(x, groundY(x, z), z);
    const blades = 3 + (i % 3);
    for (let b = 0; b < blades; b += 1) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.035, 0.28 + (b % 2) * 0.1, 5),
        i % 2 === 0 ? fernMat : grassMat,
      );
      blade.position.set((b - 1) * 0.05, 0.16, ((b % 2) - 0.5) * 0.04);
      blade.rotation.z = (b - 1) * 0.16;
      tuft.add(blade);
    }
    tuft.name = `twilight-tuft-${i}`;
    tuft.userData.propSlot = 'fern-tuft';
    root.add(tuft);
  }
}

function addHearth(root: THREE.Group): { fireLight: THREE.PointLight; emberMotes: THREE.Points } {
  const ring = new THREE.Group();
  ring.position.set(CAMP_HEARTH.x, groundY(CAMP_HEARTH.x, CAMP_HEARTH.z), CAMP_HEARTH.z);
  ring.userData.propSlot = 'hearth';
  const meshSlot = markFallbackSlot(ring, 'hearth');
  const stones = 12;
  for (let i = 0; i < stones; i += 1) {
    const angle = (i / stones) * Math.PI * 2;
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMaterial('#3E3934'));
    mesh.position.set(Math.sin(angle) * 1.12, 0.16, Math.cos(angle) * 1.12);
    mesh.rotation.set(angle * 0.4, angle, 0.2);
    mesh.scale.set(1.15, 0.72, 0.95);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshSlot.add(mesh);
  }

  const bed = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshStandardMaterial({
      color: '#3A1A0C',
      emissive: CAMP_FIRE,
      emissiveIntensity: 1.15,
      roughness: 0.7,
    }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0.08;
  bed.receiveShadow = true;
  ring.add(bed);

  const flameMat = new THREE.MeshStandardMaterial({
    color: CAMP_FIRE_HOT,
    emissive: CAMP_FIRE,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.88,
    roughness: 0.4,
  });
  for (let i = 0; i < 5; i += 1) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12 + i * 0.015, 0.42 + (i % 3) * 0.08, 6), flameMat);
    const angle = (i / 5) * Math.PI * 2;
    flame.position.set(Math.sin(angle) * 0.12, 0.24, Math.cos(angle) * 0.12);
    flame.name = `hearth-flame-${i}`;
    ring.add(flame);
  }

  const fireLight = new THREE.PointLight(CAMP_FIRE, 2.55, 10.2, 1.45);
  fireLight.position.set(0, 0.62, 0);
  fireLight.name = 'hearth-fire-light';
  ring.add(fireLight);
  const hotLight = new THREE.PointLight(CAMP_FIRE_HOT, 1.15, 5.8, 1.7);
  hotLight.position.set(0.08, 0.28, -0.04);
  ring.add(hotLight);

  const moteCount = 48;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i += 1) {
    motePositions[i * 3] = (Math.random() - 0.5) * 0.42;
    motePositions[i * 3 + 1] = 0.16 + Math.random() * 1.15;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * 0.42;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const emberMotes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: CAMP_FIRE_HOT,
      size: 0.055,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  emberMotes.name = 'ember-motes';
  ring.add(emberMotes);
  root.add(ring);
  return { fireLight, emberMotes };
}

function addShelter(root: THREE.Group): THREE.PointLight {
  const shelter = new THREE.Group();
  shelter.position.set(CAMP_SHELTER.x, groundY(CAMP_SHELTER.x, CAMP_SHELTER.z), CAMP_SHELTER.z);
  shelter.userData.propSlot = 'shelter';
  const meshSlot = markFallbackSlot(shelter, 'shelter');
  const timber = timberMaterial();
  const stone = stoneMaterial('#3A3632');
  const posts: Array<[number, number]> = [
    [-1.05, -0.7],
    [1.05, -0.7],
    [-1.05, 0.75],
    [1.05, 0.75],
  ];
  posts.forEach(([x, z], index) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 6), stone);
    base.position.set(x, 0.14, z);
    meshSlot.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.85, 6), timber);
    post.position.set(x, 1.1, z);
    post.rotation.z = index < 2 ? 0.08 : -0.06;
    post.rotation.x = z > 0 ? -0.1 : 0.12;
    meshSlot.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.14), timber);
  beam.position.set(0, 2.02, 0);
  meshSlot.add(beam);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 1.9), timberMaterial());
  roof.position.set(0, 2.18, 0.05);
  roof.rotation.x = -0.18;
  meshSlot.add(roof);
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.04, 1.75),
    new THREE.MeshStandardMaterial({ color: '#3A4A2A', roughness: 0.9 }),
  );
  canopy.position.set(0, 2.12, 0.02);
  canopy.rotation.x = -0.18;
  meshSlot.add(canopy);
  enableMeshShadows(meshSlot);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshStandardMaterial({
      color: CAMP_FIRE_HOT,
      emissive: CAMP_FIRE,
      emissiveIntensity: 1.6,
      roughness: 0.35,
    }),
  );
  lantern.position.set(0, 1.72, 0.1);
  lantern.name = 'shelter-lantern';
  shelter.add(lantern);
  const lanternLight = new THREE.PointLight(CAMP_FIRE_HOT, 1.15, 5.2, 1.7);
  lanternLight.position.set(0, 1.7, 0.1);
  shelter.add(lanternLight);
  root.add(shelter);
  return lanternLight;
}

function addTrough(root: THREE.Group): void {
  const trough = new THREE.Group();
  trough.position.set(CAMP_TROUGH.x, groundY(CAMP_TROUGH.x, CAMP_TROUGH.z), CAMP_TROUGH.z);
  trough.userData.propSlot = 'trough';
  const meshSlot = markFallbackSlot(trough, 'trough');
  const basin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.32, 0.62), stoneMaterial('#4A453E'));
  basin.position.y = 0.18;
  meshSlot.add(basin);
  const inner = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.08, 0.42),
    new THREE.MeshStandardMaterial({
      color: '#6A8A4A',
      emissive: '#3D6A32',
      emissiveIntensity: 0.25,
      roughness: 0.55,
    }),
  );
  inner.position.y = 0.32;
  meshSlot.add(inner);
  const mineral = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.1, 0),
    new THREE.MeshStandardMaterial({
      color: CAMP_GOLD,
      emissive: CAMP_GOLD,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    }),
  );
  mineral.position.set(0.28, 0.4, 0.04);
  meshSlot.add(mineral);
  enableMeshShadows(meshSlot);
  root.add(trough);
}

function addStandingStones(root: THREE.Group): THREE.PointLight[] {
  const fernLights: THREE.PointLight[] = [];
  CAMP_STANDING_STONES.forEach((stone, index) => {
    const group = new THREE.Group();
    group.position.set(stone.x, groundY(stone.x, stone.z), stone.z);
    group.rotation.y = standingStoneYaw(index, inwardYaw(stone.x, stone.z));
    group.userData.propSlot = stone.id;
    const meshSlot = markFallbackSlot(group, stone.id);
    const height = 1.55 + (index % 3) * 0.18;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, height, 0.28), basaltMaterial());
    pillar.position.y = height / 2;
    pillar.rotation.z = ((index % 2) * 2 - 1) * 0.05;
    meshSlot.add(pillar);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.04), goldRuneMaterial());
    rune.position.set(0, height * 0.58, 0.16);
    meshSlot.add(rune);
    enableMeshShadows(meshSlot);

    const fern = new THREE.Group();
    fern.position.set(0.38, 0, 0.22);
    for (let i = 0; i < 4; i += 1) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.05, 0.38, 5),
        new THREE.MeshStandardMaterial({
          color: '#2F6A48',
          emissive: '#3DDC97',
          emissiveIntensity: 0.35,
          roughness: 0.7,
        }),
      );
      blade.position.set((i - 1.5) * 0.07, 0.2, (i % 2) * 0.05);
      blade.rotation.z = (i - 1.5) * 0.18;
      fern.add(blade);
    }
    group.add(fern);
    if (index % 2 === 0) {
      const glow = new THREE.PointLight('#3DDC97', 0.35, 2.4, 2);
      glow.position.set(0.3, 0.35, 0.2);
      group.add(glow);
      fernLights.push(glow);
    }
    root.add(group);
  });
  return fernLights;
}

function addShepherdLights(group: THREE.Group, surfaceY: number): void {
  const key = new THREE.PointLight('#ffc080', 0.72, 3.4, 1.7);
  key.position.set(0.35, surfaceY + 0.55, 0.55);
  key.name = 'shepherd-key';
  group.add(key);
  const rim = new THREE.PointLight('#ffe0a8', 0.48, 2.8, 1.8);
  rim.position.set(-0.42, surfaceY + 0.42, -0.38);
  rim.name = 'shepherd-rim';
  group.add(rim);
}

function addFeatheredPerch(root: THREE.Group): CampPerchHandle {
  const slot = campPropSlot('feathered-perch')!;
  const group = new THREE.Group();
  group.position.set(CAMP_FEATHERED_PERCH.x, groundY(CAMP_FEATHERED_PERCH.x, CAMP_FEATHERED_PERCH.z), CAMP_FEATHERED_PERCH.z);
  group.rotation.y = inwardYaw(CAMP_FEATHERED_PERCH.x, CAMP_FEATHERED_PERCH.z);
  group.name = 'prop-feathered-perch';
  group.userData.propSlot = slot.id;
  group.userData.futureGlb = slot.glb;

  const meshSlot = new THREE.Group();
  meshSlot.name = 'mesh-slot';
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.22, 6), timberMaterial());
  postL.position.set(-0.3, 0.61, -0.16);
  const postR = postL.clone();
  postR.position.x = 0.3;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.16), timberMaterial());
  beam.position.set(0, 1.18, -0.16);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.46), sandstoneMaterial());
  ledge.position.set(0, 1.23, 0.02);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.08), stoneMaterial('#8A6A42'));
  lip.position.set(0, 1.18, 0.26);
  meshSlot.add(postL, postR, beam, ledge, lip);
  enableMeshShadows(meshSlot);
  group.add(meshSlot);
  addShepherdLights(group, slot.surfaceY);
  root.add(group);

  return {
    id: slot.id,
    root: group,
    surfaceY: group.position.y + slot.surfaceY,
    focus: new THREE.Vector3(CAMP_FEATHERED_PERCH.x, group.position.y + slot.surfaceY + 0.32, CAMP_FEATHERED_PERCH.z),
  };
}

function addFurryPlinth(root: THREE.Group): CampPerchHandle {
  const slot = campPropSlot('furry-plinth')!;
  const group = new THREE.Group();
  group.position.set(CAMP_FURRY_PLINTH.x, groundY(CAMP_FURRY_PLINTH.x, CAMP_FURRY_PLINTH.z), CAMP_FURRY_PLINTH.z);
  group.rotation.y = inwardYaw(CAMP_FURRY_PLINTH.x, CAMP_FURRY_PLINTH.z);
  group.name = 'prop-furry-plinth';
  group.userData.propSlot = slot.id;
  group.userData.futureGlb = slot.glb;

  const meshSlot = new THREE.Group();
  meshSlot.name = 'mesh-slot';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.22, 8), basaltMaterial());
  base.position.y = 0.11;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.32, 8), stoneMaterial('#3E3934'));
  shaft.position.y = 0.38;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.1, 8), sandstoneMaterial());
  cap.position.y = 0.59;
  meshSlot.add(base, shaft, cap);
  enableMeshShadows(meshSlot);
  group.add(meshSlot);
  addShepherdLights(group, slot.surfaceY);
  root.add(group);

  return {
    id: slot.id,
    root: group,
    surfaceY: group.position.y + slot.surfaceY,
    focus: new THREE.Vector3(CAMP_FURRY_PLINTH.x, group.position.y + slot.surfaceY + 0.3, CAMP_FURRY_PLINTH.z),
  };
}

function addBeacon(root: THREE.Group): {
  beacon: THREE.Object3D;
  beaconAnchor: THREE.Group;
  beaconLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.position.set(CAMP_BEACON.x, groundY(CAMP_BEACON.x, CAMP_BEACON.z), CAMP_BEACON.z);
  group.userData.propSlot = 'beacon-plinth';
  const meshSlot = markFallbackSlot(group, 'beacon-plinth');
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.42, 8), stoneMaterial('#3E3934'));
  plinth.position.y = 0.21;
  meshSlot.add(plinth);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 8), stoneMaterial('#4A453E'));
  cap.position.y = 0.46;
  meshSlot.add(cap);
  enableMeshShadows(meshSlot);

  const beaconAnchor = new THREE.Group();
  beaconAnchor.name = 'sanctuary-beacon-anchor';
  beaconAnchor.position.y = CAMP_RELIC_HOVER_Y;
  group.add(beaconAnchor);

  const fallback = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({
      color: CAMP_GOLD,
      emissive: CAMP_GOLD,
      emissiveIntensity: 1.7,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );
  fallback.name = 'sanctuary-beacon';
  beaconAnchor.add(fallback);

  const beaconLight = new THREE.PointLight(CAMP_GOLD, 0.72, 4.8, 1.8);
  beaconLight.position.y = CAMP_RELIC_HOVER_Y;
  beaconLight.name = 'sanctuary-beacon-light';
  group.add(beaconLight);
  root.add(group);
  return { beacon: fallback, beaconAnchor, beaconLight };
}

export function attachBeaconRelic(handles: EmberHearthHandles, relic: THREE.Object3D): void {
  const fallback = handles.beaconAnchor.getObjectByName('sanctuary-beacon');
  if (fallback) {
    handles.beaconAnchor.remove(fallback);
    disposeObject3D(fallback);
  }
  relic.name = 'sanctuary-beacon';
  relic.rotation.set(0, 0, 0);
  handles.beaconAnchor.add(relic);
  handles.beacon = relic;
}

export function buildEmberHearthClearing(scene: THREE.Scene): EmberHearthHandles {
  const root = new THREE.Group();
  root.name = 'ember-hearth-clearing';
  root.userData.propSlots = CAMP_PROP_SLOTS.map((slot) => slot.id);
  root.add(sculptMossGlade());
  addHearthFlagstones(root);
  addBoulderRing(root);
  addPerimeterTufts(root);
  const { fireLight, emberMotes } = addHearth(root);
  const lanternLight = addShelter(root);
  addTrough(root);
  const fernLights = addStandingStones(root);
  const feathered = addFeatheredPerch(root);
  const furry = addFurryPlinth(root);
  const { beacon, beaconAnchor, beaconLight } = addBeacon(root);
  scene.add(root);

  const tick = (elapsed: number) => {
    fireLight.intensity = 2.15 + Math.sin(elapsed * 9.4) * 0.38 + Math.sin(elapsed * 17.2) * 0.16;
    lanternLight.intensity = 1.05 + Math.sin(elapsed * 6.1) * 0.12;
    beaconAnchor.position.y = CAMP_RELIC_HOVER_Y + Math.sin(elapsed * 1.35) * 0.04;
    beaconAnchor.rotation.set(0, 0, 0);
    beaconLight.position.y = beaconAnchor.position.y;
    beaconLight.intensity = 0.88 + Math.sin(elapsed * 1.7) * 0.12;
    root.traverse((child) => {
      if (child.name.startsWith('hearth-flame-')) {
        const i = Number(child.name.slice(-1));
        child.scale.y = 0.86 + Math.sin(elapsed * 11 + i) * 0.18;
        child.position.y = 0.24 + Math.sin(elapsed * 8 + i) * 0.03;
      }
    });
    const positions = emberMotes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      let y = positions.getY(i) + 0.012 + (i % 5) * 0.0015;
      if (y > 1.55) y = 0.16;
      positions.setY(i, y);
      positions.setX(i, positions.getX(i) + Math.sin(elapsed * 2 + i) * 0.0015);
    }
    positions.needsUpdate = true;
  };

  return {
    root,
    fireLight,
    lanternLight,
    beacon,
    beaconAnchor,
    beaconLight,
    emberMotes,
    fernLights,
    perches: {
      'feathered-perch': feathered,
      'furry-plinth': furry,
    },
    tick,
  };
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (!material) return;
    const materials = Array.isArray(material) ? material : [material];
    materials.forEach((entry) => {
      const standard = entry as THREE.MeshStandardMaterial;
      standard.map?.dispose();
      standard.emissiveMap?.dispose();
      standard.normalMap?.dispose();
      standard.roughnessMap?.dispose();
      standard.metalnessMap?.dispose();
      entry.dispose();
    });
  });
}
