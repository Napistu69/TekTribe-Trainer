import * as THREE from 'three';
import type { CampCreatureLook } from './campCreatureCatalog';

function makeStandard(color: string, extras?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.74, metalness: 0.04, ...extras });
}

function addLegs(
  group: THREE.Group,
  material: THREE.Material,
  positions: Array<[number, number, number]>,
  height: number,
  radius: number,
): void {
  positions.forEach(([x, y, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, height, 6), material);
    leg.position.set(x, y, z);
    group.add(leg);
  });
}

function addSpiritRim(group: THREE.Group, look: CampCreatureLook): void {
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 5),
    new THREE.MeshStandardMaterial({
      color: look.accent,
      emissive: '#E8C46A',
      emissiveIntensity: 0.42,
      roughness: 0.38,
      metalness: 0.12,
    }),
  );
  glow.position.set(0, 0.18, 0);
  glow.name = 'spirit-ember';
  group.add(glow);
}

export function buildProceduralCreature(look: CampCreatureLook): THREE.Group {
  const group = new THREE.Group();
  group.name = `fallback-${look.plan}`;
  const body = makeStandard(look.body);
  const belly = makeStandard(look.belly);
  const accent = makeStandard(look.accent, { emissive: look.accent, emissiveIntensity: 0.28 });
  const limb = makeStandard(look.body, { roughness: 0.8 });

  if (look.plan === 'dodo') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), body);
    torso.scale.set(1.05, 0.92, 1.18);
    torso.position.set(0, 0.4, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), belly);
    head.position.set(0, 0.64, 0.18);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), accent);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.6, 0.34);
    group.add(torso, head, beak);
    addLegs(group, limb, [[-0.1, 0.14, 0.04], [0.1, 0.14, 0.04]], 0.28, 0.045);
    addSpiritRim(group, look);
    return group;
  }

  if (look.plan === 'flyer' || look.plan === 'ptera' || look.plan === 'argent') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), body);
    torso.scale.set(0.9, 0.72, 1.25);
    torso.position.y = 0.58;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), belly);
    head.position.set(0, 0.66, 0.26);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.24), accent);
    wingL.position.set(-0.36, 0.6, 0);
    wingL.rotation.z = 0.18;
    const wingR = wingL.clone();
    wingR.position.x = 0.36;
    wingR.rotation.z = -0.18;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), body);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.54, -0.32);
    group.add(torso, head, wingL, wingR, tail);
    addSpiritRim(group, look);
    return group;
  }

  if (look.plan === 'parasaur') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 3, 6), body);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.78, 0.08);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), belly);
    head.position.set(0, 1.12, 0.78);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 6), accent);
    crest.position.set(0, 1.48, 0.48);
    crest.rotation.x = 0.4;
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.7, 2, 5), body);
    tail.rotation.x = Math.PI / 2.15;
    tail.position.set(0, 0.7, -0.72);
    group.add(torso, head, crest, tail);
    addLegs(group, limb, [[-0.16, 0.28, 0.28], [0.16, 0.28, 0.28], [-0.16, 0.28, -0.22], [0.16, 0.28, -0.22]], 0.56, 0.07);
    addSpiritRim(group, look);
    return group;
  }

  if (look.plan === 'ankylo') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), body);
    torso.scale.set(1.15, 0.62, 1.45);
    torso.position.y = 0.4;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.16), accent);
    plate.position.y = 0.62;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), belly);
    head.position.set(0, 0.38, 0.62);
    const club = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), accent);
    club.position.set(0, 0.32, -0.78);
    group.add(torso, plate, head, club);
    addLegs(group, limb, [[-0.22, 0.16, 0.28], [0.22, 0.16, 0.28], [-0.22, 0.16, -0.28], [0.22, 0.16, -0.28]], 0.32, 0.08);
    addSpiritRim(group, look);
    return group;
  }

  if (look.plan === 'stego') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), body);
    torso.scale.set(1.05, 0.72, 1.55);
    torso.position.set(0, 0.48, 0.02);
    const bellyPlate = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), belly);
    bellyPlate.scale.set(1.05, 0.55, 1.2);
    bellyPlate.position.set(0, 0.34, 0.04);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 6), belly);
    head.scale.set(0.85, 0.75, 1.15);
    head.position.set(0, 0.5, 0.62);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.62, 2, 5), body);
    tail.rotation.x = Math.PI / 2.05;
    tail.position.set(0, 0.42, -0.72);
    group.add(torso, bellyPlate, head, tail);
    for (let i = 0; i < 5; i += 1) {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28 + (i % 2) * 0.06, 5), accent);
      plate.position.set(0, 0.78, 0.28 - i * 0.16);
      plate.rotation.x = -0.12;
      group.add(plate);
    }
    const spikeL = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 5), accent);
    spikeL.position.set(-0.08, 0.46, -0.98);
    spikeL.rotation.x = Math.PI / 2.4;
    const spikeR = spikeL.clone();
    spikeR.position.x = 0.08;
    group.add(spikeL, spikeR);
    addLegs(group, limb, [[-0.16, 0.18, 0.28], [0.16, 0.18, 0.28], [-0.18, 0.18, -0.26], [0.18, 0.18, -0.26]], 0.36, 0.065);
    addSpiritRim(group, look);
    return group;
  }

  const quad = look.plan === 'quad' || look.plan === 'trike' || look.plan === 'spino';
  const torso = new THREE.Mesh(
    quad ? new THREE.SphereGeometry(0.28, 8, 6) : new THREE.CapsuleGeometry(0.18, 0.42, 3, 6),
    body,
  );
  if (quad) {
    torso.scale.set(1.05, 0.78, 1.45);
    torso.position.set(0, 0.5, 0.04);
  } else {
    torso.rotation.x = 0.12;
    torso.position.set(0, 0.7, 0);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(quad ? 0.15 : 0.16, 8, 6), belly);
  head.position.set(0, quad ? 0.62 : 1.12, quad ? 0.5 : 0.16);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, quad ? 0.52 : 0.42, 2, 5), body);
  tail.rotation.x = Math.PI / 2.15;
  tail.position.set(0, quad ? 0.46 : 0.52, quad ? -0.62 : -0.42);
  group.add(torso, head, tail);
  if (quad) {
    addLegs(group, limb, [[-0.14, 0.18, 0.26], [0.14, 0.18, 0.26], [-0.14, 0.18, -0.22], [0.14, 0.18, -0.22]], 0.36, 0.055);
  } else {
    addLegs(group, limb, [[-0.1, 0.2, 0.04], [0.1, 0.2, 0.04]], 0.4, 0.05);
  }
  if (
    look.plan === 'raptor'
    || look.plan === 'biped'
    || look.plan === 'rex'
    || look.plan === 'dilo'
    || look.plan === 'carno'
    || look.plan === 'allo'
    || look.plan === 'mantis'
  ) {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), accent);
    crest.position.set(0, 1.28, 0.1);
    group.add(crest);
  }
  addSpiritRim(group, look);
  return group;
}

export function proceduralCreatureHasLimbs(root: THREE.Object3D): boolean {
  let cylinders = 0;
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry && (mesh.geometry as THREE.CylinderGeometry).type === 'CylinderGeometry') {
      cylinders += 1;
    }
  });
  return cylinders >= 2;
}
