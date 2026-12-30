import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CAMP_GLB_SPECIES,
  campCreatureLook,
} from '../campCreatureCatalog';
import { cloneGltfScene } from '../../../world/useGLB';

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  width = 1024;
  height = 1024;
  addEventListener(type: string, listener: () => void): void {
    if (type === 'load') this.onload = listener;
    if (type === 'error') this.onerror = listener;
  }
  removeEventListener(): void {}
  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

function installGltfNodePolyfills(): void {
  const root = globalThis as typeof globalThis & {
    self?: typeof globalThis;
    Image?: typeof FakeImage;
  };
  root.self = root;
  root.Image = FakeImage;
  const fakeDocument = {
    createElementNS: () => new FakeImage(),
  };
  (root as typeof root & { document?: typeof fakeDocument }).document = fakeDocument;
  URL.createObjectURL = () => 'blob:camp-creature-clone';
  URL.revokeObjectURL = () => undefined;
}

function parseGlb(bytes: Buffer): Promise<GLTF> {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const loader = new GLTFLoader();
  return new Promise((resolveGltf, reject) => {
    loader.parse(arrayBuffer, '', resolveGltf, reject);
  });
}

function firstSkinnedMesh(root: THREE.Object3D): THREE.SkinnedMesh {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((child) => {
    const mesh = child as THREE.SkinnedMesh;
    if (!found && mesh.isSkinnedMesh) found = mesh;
  });
  if (!found) throw new Error('Expected a SkinnedMesh on the creature clone');
  return found;
}

function creatureFile(species: string): string {
  const glb = campCreatureLook(species).glb;
  if (!glb) throw new Error(`Missing GLB mapping for ${species}`);
  return glb.split('/').pop() as string;
}

describe('Camp 14/14 SkeletonUtils clones', () => {
  beforeAll(() => {
    installGltfNodePolyfills();
  });

  it('resolves every roster species to a GLB with the catalog clip names', async () => {
    expect(CAMP_GLB_SPECIES).toHaveLength(14);
    for (const species of CAMP_GLB_SPECIES) {
      const look = campCreatureLook(species);
      expect(look.glb).toBeTruthy();
      const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', creatureFile(species));
      const gltf = await parseGlb(readFileSync(filePath));
      const clipNames = gltf.animations.map((clip) => clip.name);
      if (look.idle) expect(clipNames).toContain(look.idle);
      if (look.walk) expect(clipNames).toContain(look.walk);
      if (look.greet) expect(clipNames).toContain(look.greet);
    }
  });

  it.each([...CAMP_GLB_SPECIES])('keeps independent skeletons and mixers across two Camp %s clones', async (species) => {
    const look = campCreatureLook(species);
    const filePath = resolve(__dirname, '../../../../public/assets/3d/creatures', creatureFile(species));
    const gltf = await parseGlb(readFileSync(filePath));

    const cloneA = cloneGltfScene(gltf);
    const cloneB = cloneGltfScene(gltf);
    const meshA = firstSkinnedMesh(cloneA);
    const meshB = firstSkinnedMesh(cloneB);

    expect(meshA.skeleton).not.toBe(meshB.skeleton);
    expect(meshA.skeleton.bones.length).toBeGreaterThan(2);
    expect(meshB.skeleton.bones).toHaveLength(meshA.skeleton.bones.length);
    expect(meshA.skeleton.bones[0]).not.toBe(meshB.skeleton.bones[0]);
    expect(meshA.material).not.toBe(meshB.material);

    const boneA = meshA.skeleton.bones.find((bone) => bone.name === 'Head') ?? meshA.skeleton.bones[0];
    const boneB = meshB.skeleton.bones.find((bone) => bone.name === 'Head') ?? meshB.skeleton.bones[0];
    const restBX = boneB.rotation.x;
    const restBY = boneB.rotation.y;
    const restBZ = boneB.rotation.z;

    boneA.rotation.x += 0.85;
    boneA.rotation.y -= 0.4;
    meshA.skeleton.update();

    expect(boneB.rotation.x).toBeCloseTo(restBX, 6);
    expect(boneB.rotation.y).toBeCloseTo(restBY, 6);
    expect(boneB.rotation.z).toBeCloseTo(restBZ, 6);
    expect(boneA.rotation.x).not.toBeCloseTo(boneB.rotation.x, 3);

    const mixerA = new THREE.AnimationMixer(cloneA);
    const mixerB = new THREE.AnimationMixer(cloneB);
    const idle = look.idle ? gltf.animations.find((clip) => clip.name === look.idle) : gltf.animations[0];
    const walk = look.walk ? gltf.animations.find((clip) => clip.name === look.walk) : idle;
    expect(idle).toBeTruthy();
    mixerA.clipAction(idle!).play();
    mixerB.clipAction((walk ?? idle)!).play();
    mixerA.update(0.4);
    mixerB.update(0.4);

    const posedAX = boneA.rotation.x;
    boneB.rotation.z += 0.55;
    mixerB.update(0.2);
    expect(boneA.rotation.x).toBeCloseTo(posedAX, 5);

    mixerA.stopAllAction();
    mixerB.stopAllAction();
  });
});
