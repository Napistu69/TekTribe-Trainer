import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAMP_SPINO_YAW_OFFSET, campCreatureLook } from '../../components/camp/campCreatureCatalog';
import { cloneGltfScene } from '../useGLB';
import {
  WORLD_FIELD_SPECIES,
  WORLD_GLB_PATHS,
  isWorldFieldSpecies,
  resolveWorldFieldSpecies,
  worldCatalogMatchesCamp,
  worldCompanionFollow,
  worldCompanionLook,
} from '../worldCompanionCatalog';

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
  URL.createObjectURL = () => 'blob:world-creature-clone';
  URL.revokeObjectURL = () => undefined;
}

function parseGlb(bytes: Buffer): Promise<GLTF> {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const loader = new GLTFLoader();
  return new Promise((resolveGltf, reject) => {
    loader.parse(arrayBuffer, '', resolveGltf, reject);
  });
}

const srcRoot = resolve(__dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('World 14/14 field companions', () => {
  beforeAll(() => {
    installGltfNodePolyfills();
  });

  it('resolves all 14 species to the same Camp GLB paths, clips, yaw, and hover rules', () => {
    expect(WORLD_FIELD_SPECIES).toHaveLength(14);
    expect(WORLD_GLB_PATHS).toHaveLength(14);
    expect(worldCatalogMatchesCamp()).toBe(true);

    WORLD_FIELD_SPECIES.forEach((species) => {
      const look = worldCompanionLook(species);
      const camp = campCreatureLook(species);
      expect(look.glb).toBe(camp.glb);
      expect(look.glb).toMatch(/^\/assets\/3d\/creatures\/.+\.glb$/);
      expect(look.idle).toBe(camp.idle);
      expect(look.walk).toBe(camp.walk);
      expect(look.action).toBe(camp.greet);
      expect(look.yawOffset).toBe(camp.yawOffset);
      expect(look.scale).toBeGreaterThan(0.2);
    });

    expect(worldCompanionLook('dodo').glb).toBe('/assets/3d/creatures/dodo_v01_animated.glb');
    expect(worldCompanionLook('parasaur').glb).toBe('/assets/3d/creatures/parasaur_v08.glb');
    expect(worldCompanionLook('parasaur').action).toBe('Parasaur_SonarPing');
    expect(worldCompanionLook('ankylo').glb).toBe('/assets/3d/creatures/ankylo_v02.glb');
    expect(worldCompanionLook('raptor').glb).toBe('/assets/3d/creatures/raptor_v02.glb');
    expect(worldCompanionLook('stego').glb).toBe('/assets/3d/creatures/stego_v03.glb');
    expect(worldCompanionLook('rex').glb).toBe('/assets/3d/creatures/rex_v04.glb');
    expect(worldCompanionLook('dilo').glb).toBe('/assets/3d/creatures/dilo_v03.glb');
    expect(worldCompanionLook('carno').glb).toBe('/assets/3d/creatures/carno_v03.glb');
    expect(worldCompanionLook('trike').glb).toBe('/assets/3d/creatures/trike_v02.glb');
    expect(worldCompanionLook('trike').action).toBe('Trike_HornCharge');
    expect(worldCompanionLook('ptera').glb).toBe('/assets/3d/creatures/ptera_v02.glb');
    expect(worldCompanionLook('ptera').action).toBe('Ptera_BarrelRoll');
    expect(worldCompanionLook('mantis').action).toBe('Mantis_ScytheLeap');
    expect(worldCompanionLook('allo').action).toBe('Allo_BiteSlash');
    expect(worldCompanionLook('argent').glb).toBe('/assets/3d/creatures/argent_v03.glb');
    expect(worldCompanionLook('argent').action).toBe('Argent_DiveSwoop');
    expect(worldCompanionLook('spino').glb).toBe('/assets/3d/creatures/spino_v03.glb');
    expect(worldCompanionLook('spino').action).toBe('Spino_SnapBite');
    expect(worldCompanionLook('carno').action).toBe('Carno_Headbutt');
  });

  it('grounds walkers at Y=0, hovers flyers, and yaws Spino from glTF -Z', () => {
    WORLD_FIELD_SPECIES.forEach((species) => {
      const look = worldCompanionLook(species);
      if (species === 'ptera' || species === 'argent') {
        expect(look.flying).toBe(true);
        expect(look.hoverY).toBeGreaterThan(0.45);
      } else {
        expect(look.flying).toBe(false);
        expect(look.hoverY).toBe(0);
        expect(look.yawOffset).toBe(species === 'spino' ? CAMP_SPINO_YAW_OFFSET : 0);
      }
    });
    expect(worldCompanionLook('spino').yawOffset).toBeCloseTo(Math.PI, 6);
    expect(worldCompanionLook('argent').hoverY).toBeGreaterThan(worldCompanionLook('ptera').hoverY);
    expect(resolveWorldFieldSpecies('Spinosaurus')).toBe('spino');
    expect(isWorldFieldSpecies('argentavis')).toBe(true);
  });

  it('gives apex and large grazers extra follow clearance from the first-person camera', () => {
    const dodo = worldCompanionFollow('dodo');
    ['rex', 'spino', 'trike', 'stego', 'allo', 'carno'].forEach((species) => {
      const follow = worldCompanionFollow(species);
      expect(follow.ahead).toBeGreaterThan(dodo.ahead);
      expect(follow.side).toBeGreaterThan(dodo.side);
    });
    expect(worldCompanionFollow('spino').ahead).toBeGreaterThan(worldCompanionFollow('trike').ahead);
  });

  it('loads every world GLB clip name and keeps independent SkeletonUtils mixers', async () => {
    for (const species of WORLD_FIELD_SPECIES) {
      const look = worldCompanionLook(species);
      const file = look.glb.split('/').pop() as string;
      const filePath = resolve(__dirname, '../../../public/assets/3d/creatures', file);
      const gltf = await parseGlb(readFileSync(filePath));
      const clipNames = gltf.animations.map((clip) => clip.name);
      expect(clipNames).toContain(look.idle);
      if (look.walk) expect(clipNames).toContain(look.walk);
      if (look.action) expect(clipNames).toContain(look.action);

      const cloneA = cloneGltfScene(gltf);
      const cloneB = cloneGltfScene(gltf);
      const mixerA = new THREE.AnimationMixer(cloneA);
      const mixerB = new THREE.AnimationMixer(cloneB);
      expect(mixerA).not.toBe(mixerB);
      mixerA.stopAllAction();
      mixerB.stopAllAction();
    }
  });

  it('wires Companion3D, roster switching, and the existing Parasaur sonar actor into /world', () => {
    const scene = readSrc('world/StonecrestEdgeScene.tsx');
    const actor = readSrc('world/Companion3D.tsx');
    const world = readSrc('views/WorldView.tsx');
    const hotbar = readSrc('world/WorldHotbar.tsx');
    const radial = readSrc('world/WorldRadialWheel.tsx');
    expect(actor).toContain('cloneSkinnedGltfScene');
    expect(actor).toContain('AnimationMixer');
    expect(actor).toContain('look.yawOffset');
    expect(actor).toContain('look.hoverY');
    expect(actor).toContain('worldToLocal');
    expect(scene).toContain('<Companion3D');
    expect(scene).toContain('<ParasaurActor');
    expect(scene).toContain('pinging={sonarActive}');
    expect(world).toContain('WORLD_FIELD_SPECIES');
    expect(world).toContain('WorldCompanionSelector');
    expect(world).toContain('worldCompanionFollow');
    expect(hotbar).toContain('onOpenRoster');
    expect(radial).toContain('Companion Roster');
    expect(readSrc('world/ParasaurActor.tsx')).toContain("PARASAUR_GLB = '/assets/3d/creatures/parasaur_v08.glb'");
    expect(readSrc('world/cameraMode.ts')).toContain('FP_EYE_HEIGHT');
    expect(scene).not.toContain('UnrealBloom');
  });
});
