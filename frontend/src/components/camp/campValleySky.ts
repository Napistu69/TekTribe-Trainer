/** Ember-Hearth valley sky-dome helpers — unit-testable. */

import * as THREE from 'three';
import {
  CAMP_VALLEY_SKY_URL,
  configureSkyTexture,
  disposeSkyResources,
} from '../../world/stonecrestContainment';

export { CAMP_VALLEY_SKY_URL };

export const CAMP_SKY_RADIUS = 96;
export const CAMP_CAMERA_FAR = 240;
export const CAMP_SKY_HORIZON_Y = -1.35;

export interface CampValleySkyHandle {
  mesh: THREE.Mesh;
  dispose: () => void;
}

export function createCampValleySkyDome(): CampValleySkyHandle {
  const geometry = new THREE.SphereGeometry(CAMP_SKY_RADIUS, 40, 24);
  const material = new THREE.MeshBasicMaterial({
    color: '#8aa0b4',
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, CAMP_SKY_HORIZON_Y, 0);
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;
  mesh.raycast = () => undefined;
  mesh.name = 'camp-valley-sky-dome';

  let texture: THREE.Texture | null = null;
  let disposed = false;
  const loader = new THREE.TextureLoader();
  loader.load(CAMP_VALLEY_SKY_URL, (loaded) => {
    if (disposed) {
      loaded.dispose();
      return;
    }
    texture = configureSkyTexture(loaded);
    material.map = texture;
    material.color.set('#ffffff');
    material.needsUpdate = true;
  });

  return {
    mesh,
    dispose: () => {
      disposed = true;
      disposeSkyResources({ geometry, material, texture });
    },
  };
}
