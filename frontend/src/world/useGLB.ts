import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const cache = new Map<string, Promise<GLTF | null>>();

function getLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export function loadGLB(url: string, silent = false): Promise<GLTF | null> {
  const existing = cache.get(url);
  if (existing) return existing;

  const pending = new Promise<GLTF | null>((resolve) => {
    getLoader().load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      (error) => {
        if (!silent) console.error('GLTFLoader', url, error);
        resolve(null);
      },
    );
  });
  cache.set(url, pending);
  return pending;
}

export async function loadOptionalGLB(url: string): Promise<GLTF | null> {
  try {
    const probe = await fetch(url, { method: 'HEAD' });
    const contentType = (probe.headers.get('content-type') || '').toLowerCase();
    // Vite/SPA hosts often rewrite missing files to index.html with HTTP 200.
    if (!probe.ok || contentType.includes('text/html')) return null;
  } catch {
    return null;
  }
  return loadGLB(url, true);
}

export function sceneHasSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((child) => {
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) found = true;
  });
  return found;
}

export function cloneSkinnedGltfScene(gltf: GLTF): THREE.Group {
  const cloned = cloneSkinned(gltf.scene) as THREE.Group;
  cloned.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone();
  });
  return cloned;
}

export function cloneGltfScene(gltf: GLTF): THREE.Group {
  if (sceneHasSkinnedMesh(gltf.scene)) return cloneSkinnedGltfScene(gltf);
  return gltf.scene.clone(true);
}

export function useGLB(url: string | null, optional = false): GLTF | null {
  const [gltf, setGltf] = useState<GLTF | null>(null);

  useEffect(() => {
    if (!url) {
      setGltf(null);
      return;
    }
    let cancelled = false;
    const pending = optional ? loadOptionalGLB(url) : loadGLB(url);
    void pending.then((loaded) => {
      if (!cancelled) setGltf(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [url, optional]);

  return gltf;
}
