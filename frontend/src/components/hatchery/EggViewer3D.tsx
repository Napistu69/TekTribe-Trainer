import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cloneGltfScene, loadGLB } from '../../world/useGLB';
import { eggRarityLook } from './eggRarityPalette';

const EGG_GLB_URL = '/assets/3d/eggs/egg_master_v02_animated.glb';
const WOBBLE_CLIP = 'EggWobblePulse';
const GLOW_PERIOD_S = 3.233;
const GLOW_PULSE = 0.28;
const HATCH_BURST_S = 0.86;
const STONE_SHARD = '#3A342E';

export interface EggViewer3DProps {
  rarity: string;
  fallbackSrc: string;
  hatchBurst?: boolean;
  onHatchBurstComplete?: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  born: number;
  life: number;
}

function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function cloneInstanceMaterials(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone();
  });
}

function asStandard(material: THREE.Material | THREE.Material[] | undefined): THREE.MeshStandardMaterial | null {
  if (!material || Array.isArray(material)) return null;
  return (material as THREE.MeshStandardMaterial).isMeshStandardMaterial
    ? (material as THREE.MeshStandardMaterial)
    : null;
}

function applyRarityTint(root: THREE.Object3D, rarity: string): THREE.MeshStandardMaterial | null {
  const look = eggRarityLook(rarity);
  const shell = root.getObjectByName('EggInlayShell') as THREE.Mesh | undefined;
  const inlay = asStandard(shell?.material);
  if (!inlay) return null;
  inlay.color.set(look.color);
  inlay.emissive.set(look.color);
  inlay.emissiveIntensity = look.emissiveStrength;
  inlay.roughness = look.roughness;
  inlay.needsUpdate = true;
  return inlay;
}

function disposeClonedMaterials(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
  });
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export default function EggViewer3D({
  rarity,
  fallbackSrc,
  hatchBurst = false,
  onHatchBurstComplete,
}: EggViewer3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rarityRef = useRef(rarity);
  const hatchRef = useRef(hatchBurst);
  const completeRef = useRef(onHatchBurstComplete);
  const [useFallback, setUseFallback] = useState(() => typeof window !== 'undefined' && !canUseWebGL());
  const look = eggRarityLook(rarity);

  rarityRef.current = rarity;
  hatchRef.current = hatchBurst;
  completeRef.current = onHatchBurstComplete;

  useEffect(() => {
    if (useFallback) return;
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let mixer: THREE.AnimationMixer | null = null;
    let eggRoot: THREE.Object3D | null = null;
    let inlay: THREE.MeshStandardMaterial | null = null;
    let loadedRoot: THREE.Object3D | null = null;
    const burstParticles: BurstParticle[] = [];
    const burstGroup = new THREE.Group();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 8);
    camera.position.set(0, 0.118, 0.33);
    camera.lookAt(0, 0.088, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);
    renderer.domElement.className = 'egg-viewer-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    scene.add(new THREE.HemisphereLight(0xffe2c4, 0x1a2430, 0.95));
    const key = new THREE.DirectionalLight(0xffd2a1, 2.15);
    key.position.set(0.38, 0.62, 0.48);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xfff1dd, 0.62);
    fill.position.set(-0.42, 0.18, 0.36);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x8ec8ff, 1.45);
    rim.position.set(-0.28, 0.34, -0.52);
    scene.add(rim);
    scene.add(burstGroup);

    const turntable = new THREE.Group();
    scene.add(turntable);

    const clock = new THREE.Clock();
    let yaw = 0.35;
    let dragging = false;
    let lastX = 0;
    let burstAge = -1;
    let burstFired = false;
    let burstCompleted = false;
    let eggHidden = false;
    let appliedRarity = '';

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      yaw += (event.clientX - lastX) * 0.012;
      lastX = event.clientX;
    };
    const onPointerUp = (event: PointerEvent) => {
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer may already be released.
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const clearBurst = () => {
      burstParticles.forEach((particle) => {
        burstGroup.remove(particle.mesh);
        particle.mesh.geometry.dispose();
        particle.material.dispose();
      });
      burstParticles.length = 0;
    };

    const spawnBurst = (tint: string) => {
      clearBurst();
      const shardGeo = new THREE.TetrahedronGeometry(0.02, 0);
      const sparkGeo = new THREE.SphereGeometry(0.0075, 6, 6);
      for (let i = 0; i < 26; i += 1) {
        const material = new THREE.MeshStandardMaterial({
          color: STONE_SHARD,
          roughness: 0.88,
          metalness: 0.04,
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(shardGeo.clone(), material);
        mesh.position.set(rand(-0.03, 0.03), rand(0.04, 0.14), rand(-0.03, 0.03));
        mesh.scale.setScalar(rand(0.7, 1.35));
        burstGroup.add(mesh);
        burstParticles.push({
          mesh,
          material,
          vx: rand(-0.72, 0.72),
          vy: rand(0.28, 0.92),
          vz: rand(-0.72, 0.72),
          spinX: rand(-10, 10),
          spinY: rand(-10, 10),
          spinZ: rand(-10, 10),
          born: 0.28,
          life: rand(0.5, 0.58),
        });
      }
      for (let i = 0; i < 42; i += 1) {
        const material = new THREE.MeshBasicMaterial({
          color: tint,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(sparkGeo.clone(), material);
        mesh.position.set(rand(-0.02, 0.02), rand(0.05, 0.13), rand(-0.02, 0.02));
        burstGroup.add(mesh);
        burstParticles.push({
          mesh,
          material,
          vx: rand(-1.05, 1.05),
          vy: rand(0.32, 1.15),
          vz: rand(-1.05, 1.05),
          spinX: 0,
          spinY: 0,
          spinZ: 0,
          born: 0.28,
          life: rand(0.42, 0.56),
        });
      }
      shardGeo.dispose();
      sparkGeo.dispose();
    };

    void loadGLB(EGG_GLB_URL).then((gltf) => {
      if (disposed) return;
      if (!gltf) {
        setUseFallback(true);
        return;
      }
      loadedRoot = cloneGltfScene(gltf);
      cloneInstanceMaterials(loadedRoot);
      inlay = applyRarityTint(loadedRoot, rarityRef.current);
      appliedRarity = rarityRef.current;
      eggRoot = loadedRoot;
      turntable.add(loadedRoot);
      mixer = new THREE.AnimationMixer(loadedRoot);
      const clip = THREE.AnimationClip.findByName(gltf.animations, WOBBLE_CLIP)
        ?? gltf.animations.find((item) => item.name === WOBBLE_CLIP)
        ?? null;
      if (clip) {
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
    });

    const tick = () => {
      if (disposed) return;
      frame = window.requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      mixer?.update(dt);

      if (!dragging && burstAge < 0) yaw += dt * 0.38;
      turntable.rotation.y = yaw;

      const currentLook = eggRarityLook(rarityRef.current);
      if (loadedRoot && appliedRarity !== rarityRef.current) {
        inlay = applyRarityTint(loadedRoot, rarityRef.current);
        appliedRarity = rarityRef.current;
      }
      if (inlay && burstAge < 0) {
        if (currentLook.emissiveStrength <= 0) {
          inlay.emissiveIntensity = 0;
        } else {
          const wave = Math.sin((elapsed / GLOW_PERIOD_S) * Math.PI * 2);
          inlay.emissiveIntensity = currentLook.emissiveStrength * (1 + GLOW_PULSE * wave);
        }
      }

      if (hatchRef.current && burstAge < 0) {
        burstAge = 0;
        burstFired = false;
        burstCompleted = false;
      }
      if (!hatchRef.current && burstAge >= 0) {
        burstAge = -1;
        burstFired = false;
        burstCompleted = false;
        eggHidden = false;
        if (eggRoot) eggRoot.visible = true;
        clearBurst();
      }

      if (burstAge >= 0) {
        burstAge += dt;
        if (eggRoot && burstAge < 0.28) {
          const rattle = (0.28 - burstAge) / 0.28;
          eggRoot.position.x = Math.sin(burstAge * 86) * 0.008 * rattle;
          eggRoot.position.z = Math.cos(burstAge * 73) * 0.007 * rattle;
          eggRoot.rotation.z = Math.sin(burstAge * 64) * 0.12 * rattle;
          if (inlay) {
            const surge = currentLook.emissiveStrength <= 0 ? 1.4 * rattle : currentLook.emissiveStrength * (2.4 + rattle);
            inlay.emissiveIntensity = surge;
          }
        } else if (eggRoot) {
          eggRoot.position.set(0, 0, 0);
          eggRoot.rotation.z = 0;
        }

        if (!burstFired && burstAge >= 0.28) {
          burstFired = true;
          eggHidden = true;
          if (eggRoot) eggRoot.visible = false;
          spawnBurst(currentLook.color);
        }

        if (burstFired) {
          burstParticles.forEach((particle) => {
            particle.vy -= 2.8 * dt;
            particle.mesh.position.x += particle.vx * dt;
            particle.mesh.position.y += particle.vy * dt;
            particle.mesh.position.z += particle.vz * dt;
            particle.mesh.rotation.x += particle.spinX * dt;
            particle.mesh.rotation.y += particle.spinY * dt;
            particle.mesh.rotation.z += particle.spinZ * dt;
            const fade = Math.max(0, 1 - (burstAge - particle.born) / particle.life);
            particle.material.opacity = fade;
            particle.mesh.visible = fade > 0.02;
          });
        }

        if (!burstCompleted && burstAge >= HATCH_BURST_S) {
          burstCompleted = true;
          completeRef.current?.();
        }
      } else if (eggRoot && eggHidden) {
        eggRoot.visible = true;
        eggHidden = false;
      }

      renderer.render(scene, camera);
    };
    frame = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      mixer?.stopAllAction();
      clearBurst();
      if (loadedRoot) {
        turntable.remove(loadedRoot);
        disposeClonedMaterials(loadedRoot);
      }
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [useFallback]);

  useEffect(() => {
    if (!useFallback || !hatchBurst) return;
    const timer = window.setTimeout(() => completeRef.current?.(), HATCH_BURST_S * 1000);
    return () => window.clearTimeout(timer);
  }, [useFallback, hatchBurst]);

  if (useFallback) {
    return (
      <div className={`egg-viewer-fallback${hatchBurst ? ' is-hatching' : ''}`}>
        <img
          src={fallbackSrc}
          alt="Egg"
          className="egg-visual large"
          style={{ filter: `drop-shadow(0 0 20px ${look.uiGlow})` }}
        />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`egg-viewer-3d${hatchBurst ? ' is-hatching' : ''}`}
      role="img"
      aria-label={`${look.name} master egg incubator`}
    />
  );
}
