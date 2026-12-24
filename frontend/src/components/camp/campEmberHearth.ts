import * as THREE from 'three';
import {
  CAMP_BEACON,
  CAMP_CLEARING_RADIUS,
  CAMP_HEARTH,
  CAMP_SHELTER,
  CAMP_STANDING_STONES,
  CAMP_TROUGH,
} from './campRoaming';

export const CAMP_GOLD = '#E8C46A';
export const CAMP_FIRE = '#ff8c3a';
export const CAMP_FIRE_HOT = '#ffb85c';
export const CAMP_CARE_GOLD = '#E8C46A';
export const CAMP_CARE_EMERALD = '#3DDC97';

export interface EmberHearthHandles {
  root: THREE.Group;
  fireLight: THREE.PointLight;
  lanternLight: THREE.PointLight;
  beacon: THREE.Object3D;
  emberMotes: THREE.Points;
  fernLights: THREE.PointLight[];
  tick: (elapsed: number) => void;
}

function basaltMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#2A2724',
    roughness: 0.92,
    metalness: 0.08,
  });
}

function mossMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#4A5C34',
    roughness: 0.96,
    metalness: 0.02,
  });
}

function stoneMaterial(color = '#4A453E'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.06,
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

function sculptMossGlade(): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(CAMP_CLEARING_RADIUS + 0.35, 64);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const radial = Math.hypot(x, z);
    const bowl = Math.sin(radial * 0.55) * 0.045 + Math.cos(x * 0.7) * Math.sin(z * 0.6) * 0.03;
    const rim = radial > CAMP_CLEARING_RADIUS - 0.8 ? (radial - (CAMP_CLEARING_RADIUS - 0.8)) * 0.08 : 0;
    position.setY(i, bowl + rim);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, mossMaterial());
  mesh.receiveShadow = false;
  mesh.name = 'moss-glade';
  return mesh;
}

function addFlagstoneRing(root: THREE.Group): void {
  const stone = basaltMaterial();
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const radius = CAMP_CLEARING_RADIUS - 0.18;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.58), stone);
    mesh.position.set(Math.sin(angle) * radius, 0.05, Math.cos(angle) * radius);
    mesh.rotation.y = angle;
    mesh.rotation.z = ((i % 3) - 1) * 0.03;
    root.add(mesh);
  }
}

function addHearth(root: THREE.Group): { fireLight: THREE.PointLight; emberMotes: THREE.Points } {
  const ring = new THREE.Group();
  ring.position.set(CAMP_HEARTH.x, 0, CAMP_HEARTH.z);
  const stones = 12;
  for (let i = 0; i < stones; i += 1) {
    const angle = (i / stones) * Math.PI * 2;
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMaterial('#3E3934'));
    mesh.position.set(Math.sin(angle) * 1.12, 0.16, Math.cos(angle) * 1.12);
    mesh.rotation.set(angle * 0.4, angle, 0.2);
    mesh.scale.set(1.15, 0.72, 0.95);
    ring.add(mesh);
  }

  const bed = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 24),
    new THREE.MeshStandardMaterial({
      color: '#3A1A0C',
      emissive: CAMP_FIRE,
      emissiveIntensity: 1.15,
      roughness: 0.7,
    }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0.07;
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
    flame.position.set(Math.sin(angle) * 0.18, 0.32, Math.cos(angle) * 0.18);
    flame.name = `hearth-flame-${i}`;
    ring.add(flame);
  }

  const fireLight = new THREE.PointLight(CAMP_FIRE, 2.4, 9.5, 1.6);
  fireLight.position.set(0, 0.85, 0);
  ring.add(fireLight);
  const hotLight = new THREE.PointLight(CAMP_FIRE_HOT, 1.1, 5.5, 1.8);
  hotLight.position.set(0.1, 0.45, -0.05);
  ring.add(hotLight);

  const moteCount = 48;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i += 1) {
    motePositions[i * 3] = (Math.random() - 0.5) * 0.7;
    motePositions[i * 3 + 1] = Math.random() * 1.4;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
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
  shelter.position.set(CAMP_SHELTER.x, 0, CAMP_SHELTER.z);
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
    shelter.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.85, 6), timber);
    post.position.set(x, 1.1, z);
    post.rotation.z = index < 2 ? 0.08 : -0.06;
    post.rotation.x = z > 0 ? -0.1 : 0.12;
    shelter.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.14), timber);
  beam.position.set(0, 2.02, 0);
  shelter.add(beam);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 1.9), timberMaterial());
  roof.position.set(0, 2.18, 0.05);
  roof.rotation.x = -0.18;
  shelter.add(roof);
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.04, 1.75),
    new THREE.MeshStandardMaterial({ color: '#3A4A2A', roughness: 0.9 }),
  );
  canopy.position.set(0, 2.12, 0.02);
  canopy.rotation.x = -0.18;
  shelter.add(canopy);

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
  trough.position.set(CAMP_TROUGH.x, 0, CAMP_TROUGH.z);
  const basin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.32, 0.62), stoneMaterial('#4A453E'));
  basin.position.y = 0.18;
  trough.add(basin);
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
  trough.add(inner);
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
  trough.add(mineral);
  root.add(trough);
}

function addStandingStones(root: THREE.Group): THREE.PointLight[] {
  const fernLights: THREE.PointLight[] = [];
  CAMP_STANDING_STONES.forEach((stone, index) => {
    const group = new THREE.Group();
    group.position.set(stone.x, 0, stone.z);
    const height = 1.55 + (index % 3) * 0.18;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, height, 0.28), basaltMaterial());
    pillar.position.y = height / 2;
    pillar.rotation.y = index * 0.4;
    pillar.rotation.z = ((index % 2) * 2 - 1) * 0.05;
    group.add(pillar);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.04), goldRuneMaterial());
    rune.position.set(0, height * 0.58, 0.16);
    rune.rotation.y = pillar.rotation.y;
    group.add(rune);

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

function addBeacon(root: THREE.Group): THREE.Object3D {
  const group = new THREE.Group();
  group.position.set(CAMP_BEACON.x, 0, CAMP_BEACON.z);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.42, 8), stoneMaterial('#3E3934'));
  plinth.position.y = 0.21;
  group.add(plinth);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 8), stoneMaterial('#4A453E'));
  cap.position.y = 0.46;
  group.add(cap);
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({
      color: CAMP_GOLD,
      emissive: CAMP_GOLD,
      emissiveIntensity: 1.7,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );
  beacon.position.y = 1.05;
  beacon.name = 'sanctuary-beacon';
  group.add(beacon);
  const light = new THREE.PointLight(CAMP_GOLD, 0.95, 4.8, 1.8);
  light.position.y = 1.05;
  group.add(light);
  root.add(group);
  return beacon;
}

export function buildEmberHearthClearing(scene: THREE.Scene): EmberHearthHandles {
  const root = new THREE.Group();
  root.name = 'ember-hearth-clearing';
  root.add(sculptMossGlade());
  addFlagstoneRing(root);
  const { fireLight, emberMotes } = addHearth(root);
  const lanternLight = addShelter(root);
  addTrough(root);
  const fernLights = addStandingStones(root);
  const beacon = addBeacon(root);
  scene.add(root);

  const tick = (elapsed: number) => {
    fireLight.intensity = 2.15 + Math.sin(elapsed * 9.4) * 0.38 + Math.sin(elapsed * 17.2) * 0.16;
    lanternLight.intensity = 1.05 + Math.sin(elapsed * 6.1) * 0.12;
    beacon.position.y = 1.05 + Math.sin(elapsed * 1.35) * 0.08;
    beacon.rotation.y = elapsed * 0.55;
    root.traverse((child) => {
      if (child.name.startsWith('hearth-flame-')) {
        const i = Number(child.name.slice(-1));
        child.scale.y = 0.86 + Math.sin(elapsed * 11 + i) * 0.18;
        child.position.y = 0.32 + Math.sin(elapsed * 8 + i) * 0.03;
      }
    });
    const positions = emberMotes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      let y = positions.getY(i) + 0.012 + (i % 5) * 0.0015;
      if (y > 1.7) y = 0.08;
      positions.setY(i, y);
      positions.setX(i, positions.getX(i) + Math.sin(elapsed * 2 + i) * 0.0015);
    }
    positions.needsUpdate = true;
  };

  return { root, fireLight, lanternLight, beacon, emberMotes, fernLights, tick };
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
