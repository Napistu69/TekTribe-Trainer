import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NODE_LOOK } from './stonecrestPalette';
import type { NodeType, ToolTier } from './types';

export interface HarvestBurst {
  id: number;
  x: number;
  y: number;
  z: number;
  nodeType: NodeType;
  toolTier: ToolTier;
  shatter: boolean;
}

const CHIP_POOL = 48;
const SPARK_POOL = 36;
const GRAVITY = 11.4;
const GROUND_Y = 0.07;

interface PooledParticle {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  baseScale: number;
  bounce: number;
}

export function harvestImpactY(type: NodeType): number {
  if (type === 'stonecrest_crystal') return 0.58;
  if (type === 'mycelial_geode') return 0.32;
  if (type === 'copper_vein') return 0.42;
  return 0.4;
}

function isCrystalNode(nodeType: string): boolean {
  return nodeType === 'stonecrest_crystal' || nodeType === 'crystal_spire';
}

export function harvestSparkColor(tier: ToolTier, nodeType: NodeType): string {
  if (tier === 'tek') return '#4EE6FF';
  if (nodeType === 'copper_vein') return '#D9854B';
  if (isCrystalNode(nodeType)) return '#5BE7E2';
  if (nodeType === 'mycelial_geode') return '#E8C46A';
  if (tier === 'metal') return '#E8C46A';
  return '#F4E6C4';
}

export function harvestChipColor(nodeType: NodeType): string {
  if (nodeType === 'copper_vein') return '#C66D3B';
  if (isCrystalNode(nodeType)) return '#5BE7E2';
  if (nodeType === 'mycelial_geode') return '#E8C46A';
  return NODE_LOOK.stone_outcrop.color;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function takeParticle(pool: PooledParticle[]): PooledParticle | null {
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) return pool[i];
  }
  let oldest = pool[0];
  for (let i = 1; i < pool.length; i += 1) {
    if (pool[i].age / pool[i].life > oldest.age / oldest.life) oldest = pool[i];
  }
  return oldest ?? null;
}

function hideParticle(particle: PooledParticle): void {
  particle.active = false;
  particle.mesh.visible = false;
  particle.material.opacity = 0;
}

function spawnChip(
  pool: PooledParticle[],
  burst: HarvestBurst,
  color: THREE.Color,
  large: boolean,
): void {
  const particle = takeParticle(pool);
  if (!particle) return;
  const shatter = burst.shatter;
  const yaw = rand(0, Math.PI * 2);
  const lift = shatter ? rand(0.35, 1.15) : rand(0.28, 0.92);
  const speed = shatter ? rand(large ? 2.4 : 3.1, large ? 4.6 : 5.4) : rand(1.6, 3.2);
  particle.active = true;
  particle.age = 0;
  particle.life = shatter ? rand(0.7, 0.9) : rand(0.45, 0.65);
  particle.vx = Math.cos(yaw) * speed;
  particle.vy = lift * (shatter ? 3.4 : 2.4);
  particle.vz = Math.sin(yaw) * speed;
  particle.spinX = rand(-10, 10);
  particle.spinY = rand(-12, 12);
  particle.spinZ = rand(-10, 10);
  particle.baseScale = large ? rand(1.35, 1.85) : rand(0.72, 1.12);
  particle.bounce = shatter ? 0.34 : 0.18;
  particle.mesh.visible = true;
  particle.mesh.position.set(
    burst.x + rand(-0.06, 0.06),
    burst.y + rand(-0.04, 0.08),
    burst.z + rand(-0.06, 0.06),
  );
  particle.mesh.rotation.set(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI));
  particle.mesh.scale.setScalar(particle.baseScale);
  const material = particle.material as THREE.MeshStandardMaterial;
  material.color.copy(color);
  material.emissive.copy(color);
  material.emissiveIntensity = isCrystalNode(burst.nodeType) || burst.nodeType === 'mycelial_geode' || burst.toolTier === 'tek'
    ? 0.55
    : burst.nodeType === 'copper_vein'
      ? 0.22
      : 0.04;
  material.opacity = 1;
}

function spawnSpark(
  pool: PooledParticle[],
  burst: HarvestBurst,
  color: THREE.Color,
): void {
  const particle = takeParticle(pool);
  if (!particle) return;
  const shatter = burst.shatter;
  const yaw = rand(0, Math.PI * 2);
  const speed = shatter ? rand(4.2, 7.4) : rand(3.2, 5.8);
  particle.active = true;
  particle.age = 0;
  particle.life = shatter ? rand(0.28, 0.46) : rand(0.18, 0.34);
  particle.vx = Math.cos(yaw) * speed;
  particle.vy = rand(1.4, shatter ? 4.2 : 3.1);
  particle.vz = Math.sin(yaw) * speed;
  particle.spinX = 0;
  particle.spinY = 0;
  particle.spinZ = 0;
  particle.baseScale = shatter ? rand(1.15, 1.7) : rand(0.85, 1.25);
  particle.bounce = 0;
  particle.mesh.visible = true;
  particle.mesh.position.set(burst.x, burst.y, burst.z);
  particle.mesh.scale.set(particle.baseScale, particle.baseScale, particle.baseScale * (shatter ? 1.8 : 1.35));
  particle.mesh.lookAt(
    burst.x + particle.vx,
    burst.y + particle.vy,
    burst.z + particle.vz,
  );
  const material = particle.material as THREE.MeshBasicMaterial;
  material.color.copy(color);
  material.opacity = 1;
}

function emitBurst(
  chips: PooledParticle[],
  sparks: PooledParticle[],
  burst: HarvestBurst,
  chipTint: THREE.Color,
  sparkTint: THREE.Color,
): void {
  chipTint.set(harvestChipColor(burst.nodeType));
  sparkTint.set(harvestSparkColor(burst.toolTier, burst.nodeType));
  if (burst.shatter) {
    for (let i = 0; i < 10; i += 1) spawnChip(chips, burst, chipTint, true);
    for (let i = 0; i < 12; i += 1) spawnChip(chips, burst, chipTint, false);
    for (let i = 0; i < 14; i += 1) spawnSpark(sparks, burst, sparkTint);
    return;
  }
  const chipCount = 6 + Math.floor(Math.random() * 5);
  const sparkCount = 5 + Math.floor(Math.random() * 4);
  for (let i = 0; i < chipCount; i += 1) spawnChip(chips, burst, chipTint, false);
  for (let i = 0; i < sparkCount; i += 1) spawnSpark(sparks, burst, sparkTint);
}

function integrate(pool: PooledParticle[], dt: number, spark: boolean): void {
  for (let i = 0; i < pool.length; i += 1) {
    const particle = pool[i];
    if (!particle.active) continue;
    particle.age += dt;
    const t = particle.age / particle.life;
    if (t >= 1) {
      hideParticle(particle);
      continue;
    }
    particle.vy -= (spark ? GRAVITY * 0.35 : GRAVITY) * dt;
    particle.mesh.position.x += particle.vx * dt;
    particle.mesh.position.y += particle.vy * dt;
    particle.mesh.position.z += particle.vz * dt;
    if (!spark && particle.mesh.position.y < GROUND_Y) {
      particle.mesh.position.y = GROUND_Y;
      particle.vy = Math.abs(particle.vy) * particle.bounce;
      particle.vx *= 0.7;
      particle.vz *= 0.7;
    }
    if (spark) {
      particle.mesh.lookAt(
        particle.mesh.position.x + particle.vx,
        particle.mesh.position.y + particle.vy,
        particle.mesh.position.z + particle.vz,
      );
      const fade = 1 - t;
      particle.mesh.scale.set(
        particle.baseScale * (0.55 + fade * 0.45),
        particle.baseScale * (0.55 + fade * 0.45),
        particle.baseScale * (spark ? 1.2 : 1) * (0.4 + fade),
      );
    } else {
      particle.mesh.rotation.x += particle.spinX * dt;
      particle.mesh.rotation.y += particle.spinY * dt;
      particle.mesh.rotation.z += particle.spinZ * dt;
      const fade = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
      particle.mesh.scale.setScalar(particle.baseScale * Math.max(0.08, fade));
    }
    particle.material.opacity = spark ? Math.max(0, 1 - t * t) : Math.max(0, 1 - t * 0.92);
  }
}

export function HarvestFx({ burst }: { burst: HarvestBurst | null }) {
  const group = useRef<THREE.Group>(null);
  const chips = useRef<PooledParticle[]>([]);
  const sparks = useRef<PooledParticle[]>([]);
  const lastId = useRef(0);
  const chipTint = useRef(new THREE.Color());
  const sparkTint = useRef(new THREE.Color());
  const owned = useRef<{
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  }>({ geometries: [], materials: [] });

  useLayoutEffect(() => {
    const root = group.current;
    if (!root) return undefined;

    const chipGeometry = new THREE.TetrahedronGeometry(0.075, 0);
    const sparkGeometry = new THREE.BoxGeometry(0.016, 0.016, 0.11);
    owned.current.geometries = [chipGeometry, sparkGeometry];

    const nextChips: PooledParticle[] = [];
    const nextSparks: PooledParticle[] = [];
    const materials: THREE.Material[] = [];

    for (let i = 0; i < CHIP_POOL; i += 1) {
      const material = new THREE.MeshStandardMaterial({
        color: '#A79C8C',
        emissive: '#A79C8C',
        emissiveIntensity: 0.18,
        roughness: 0.78,
        metalness: 0.08,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(chipGeometry, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      root.add(mesh);
      materials.push(material);
      nextChips.push({
        mesh,
        material,
        active: false,
        age: 0,
        life: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        baseScale: 1,
        bounce: 0.2,
      });
    }

    for (let i = 0; i < SPARK_POOL; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: '#F4E6C4',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(sparkGeometry, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      root.add(mesh);
      materials.push(material);
      nextSparks.push({
        mesh,
        material,
        active: false,
        age: 0,
        life: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        baseScale: 1,
        bounce: 0,
      });
    }

    chips.current = nextChips;
    sparks.current = nextSparks;
    owned.current.materials = materials;

    return () => {
      nextChips.forEach((particle) => root.remove(particle.mesh));
      nextSparks.forEach((particle) => root.remove(particle.mesh));
      owned.current.geometries.forEach((geometry) => geometry.dispose());
      owned.current.materials.forEach((material) => material.dispose());
      chips.current = [];
      sparks.current = [];
      owned.current = { geometries: [], materials: [] };
    };
  }, []);

  useFrame((_, dt) => {
    if (burst && burst.id !== lastId.current && chips.current.length > 0) {
      lastId.current = burst.id;
      emitBurst(chips.current, sparks.current, burst, chipTint.current, sparkTint.current);
    }
    const step = Math.min(0.05, dt);
    integrate(chips.current, step, false);
    integrate(sparks.current, step, true);
  });

  return <group ref={group} />;
}
