import * as THREE from 'three';
import { shepherdWorldScale } from './campShepherdGuides';

export interface PlantedBounds {
  minY: number;
  maxY: number;
  height: number;
  width: number;
  depth: number;
}

export function measureObjectBounds(root: THREE.Object3D): PlantedBounds {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    minY: box.min.y,
    maxY: box.max.y,
    height: size.y,
    width: size.x,
    depth: size.z,
  };
}

export function plantOnSurface(
  root: THREE.Object3D,
  surfaceY: number,
  targetHeight?: number,
): PlantedBounds {
  const before = measureObjectBounds(root);
  if (targetHeight && before.height > 1e-6) {
    root.scale.multiplyScalar(shepherdWorldScale(before.height, targetHeight));
  }
  root.updateMatrixWorld(true);
  const scaled = measureObjectBounds(root);
  root.position.y += surfaceY - scaled.minY;
  root.updateMatrixWorld(true);
  return measureObjectBounds(root);
}

export function plantRelicHover(
  root: THREE.Object3D,
  hoverY: number,
  targetHeight: number,
): PlantedBounds {
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const before = measureObjectBounds(root);
  if (before.height > 1e-6) {
    root.scale.multiplyScalar(targetHeight / before.height);
  }
  root.updateMatrixWorld(true);
  const scaled = measureObjectBounds(root);
  const centerY = (scaled.minY + scaled.maxY) * 0.5;
  root.position.y += hoverY - centerY;
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  return measureObjectBounds(root);
}
