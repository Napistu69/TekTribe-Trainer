import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneSkinnedGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';

export const PARASAUR_GLB = '/assets/3d/creatures/parasaur_v08.glb';
/** Native GLB is 1.576 m W × 2.976 m H × 4.738 m L, grounded at Y=0, facing +Z. */
export const PARASAUR_SOURCE_SIZE_M = { width: 1.576, height: 2.976, length: 4.738 } as const;
/** Field scale keeps the v08 crest near 1.55 m so it sits naturally beside Dodo and Ankylo. */
export const PARASAUR_SCALE = 0.52;
export const PARASAUR_IDLE = 'Parasaur_Idle';
export const PARASAUR_WALK = 'Parasaur_Walk';
export const PARASAUR_SONAR = 'Parasaur_SonarPing';
export const SONAR_CLIP_S = 2.033;
export const SONAR_RING_S = 2.05;

const IDLE_EMISSIVE = 0;
const BRACE_EMISSIVE = 0.55;
const PEAK_EMISSIVE = 1.85;
const LOCOMOTION_FADE_S = 0.22;
const SONAR_FADE_S = 0.16;

function sonarEmissive(age: number, pinging: boolean): number {
  if (!pinging) return IDLE_EMISSIVE;
  if (age <= 0.5) {
    const t = age / 0.5;
    return IDLE_EMISSIVE + (BRACE_EMISSIVE - IDLE_EMISSIVE) * t;
  }
  if (age <= 1.5) {
    const t = (age - 0.5) / 1.0;
    return BRACE_EMISSIVE + (PEAK_EMISSIVE - BRACE_EMISSIVE) * t;
  }
  const t = Math.min(1, (age - 1.5) / Math.max(0.001, SONAR_CLIP_S - 1.5));
  return PEAK_EMISSIVE + (IDLE_EMISSIVE - PEAK_EMISSIVE) * t;
}

function plantParasaurFeet(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y)) {
    root.position.y -= box.min.y;
  }
}

function fadeParasaurClip(
  actions: Record<string, THREE.AnimationAction>,
  fromName: string,
  toName: string,
  duration: number,
  loopOnce: boolean,
): void {
  const from = actions[fromName];
  const to = actions[toName];
  if (!to) return;
  to.reset();
  to.enabled = true;
  to.setEffectiveWeight(1);
  if (loopOnce) {
    to.setLoop(THREE.LoopOnce, 1);
    to.clampWhenFinished = true;
  } else {
    to.setLoop(THREE.LoopRepeat, Infinity);
    to.clampWhenFinished = false;
  }
  to.play();
  if (from && from !== to) to.crossFadeFrom(from, duration, false);
}

function findParasaurMaterial(root: THREE.Object3D): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  root.traverse((child) => {
    if (found) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial;
      if (standard.isMeshStandardMaterial && (standard.name === 'M_Parasaur' || !found)) {
        found = standard;
        if (standard.name === 'M_Parasaur') return;
      }
    }
  });
  return found;
}

function ProceduralParasaur() {
  return (
    <group>
      <mesh position={[0, 0.72, 0.15]}>
        <capsuleGeometry args={[0.28, 0.9, 3, 6]} />
        <meshStandardMaterial color="#C4843A" roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.18, 0.72]}>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color="#D8A05A" roughness={0.68} />
      </mesh>
      <mesh position={[0, 1.55, 0.42]} rotation={[0.4, 0, 0]}>
        <coneGeometry args={[0.08, 0.55, 6]} />
        <meshStandardMaterial color="#48E5DC" emissive="#48E5DC" emissiveIntensity={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.7, -0.85]} rotation={[Math.PI / 2.4, 0, 0]}>
        <capsuleGeometry args={[0.08, 0.9, 2, 5]} />
        <meshStandardMaterial color="#A86A32" roughness={0.75} />
      </mesh>
    </group>
  );
}

export function ParasaurActor({
  position,
  yaw,
  walking,
  pinging,
  pingAge,
  actionSeq = 0,
  onCompanion,
}: {
  position: Vec2;
  yaw: number;
  walking: boolean;
  pinging: boolean;
  pingAge: number;
  actionSeq?: number;
  onCompanion: () => void;
}) {
  const gltf = useGLB(PARASAUR_GLB);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const actions = useRef<Record<string, THREE.AnimationAction>>({});
  const current = useRef<string>(PARASAUR_IDLE);
  const material = useRef<THREE.MeshStandardMaterial | null>(null);
  const pingClock = useRef(0);
  const walkingRef = useRef(walking);
  const pingingRef = useRef(pinging);
  const lastAction = useRef(actionSeq);
  const acting = useRef(false);
  const scene = useMemo(() => (gltf ? cloneSkinnedGltfScene(gltf) : null), [gltf]);
  walkingRef.current = walking;
  pingingRef.current = pinging;

  useLayoutEffect(() => {
    if (actionSeq === lastAction.current) return;
    lastAction.current = actionSeq;
    if (pingingRef.current) return;
    const sonar = actions.current[PARASAUR_SONAR];
    if (!sonar) return;
    acting.current = true;
    fadeParasaurClip(actions.current, current.current, PARASAUR_SONAR, SONAR_FADE_S, true);
    current.current = PARASAUR_SONAR;
  }, [actionSeq]);

  useLayoutEffect(() => {
    if (!scene) return;
    plantParasaurFeet(scene);
  }, [scene]);

  useLayoutEffect(() => {
    if (!gltf || !scene) {
      mixer.current = null;
      actions.current = {};
      material.current = null;
      return;
    }
    const next = new THREE.AnimationMixer(scene);
    const clips: Record<string, THREE.AnimationAction> = {};
    for (const name of [PARASAUR_IDLE, PARASAUR_WALK, PARASAUR_SONAR]) {
      const clip = gltf.animations.find((item) => item.name === name);
      if (!clip) continue;
      const action = next.clipAction(clip);
      if (name === PARASAUR_SONAR) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      clips[name] = action;
    }
    clips[PARASAUR_IDLE]?.play();
    mixer.current = next;
    actions.current = clips;
    current.current = PARASAUR_IDLE;
    material.current = findParasaurMaterial(scene);
    if (material.current) {
      material.current.emissive.set('#48E5DC');
      material.current.emissiveIntensity = IDLE_EMISSIVE;
    }
    const onFinished = (event: { action: THREE.AnimationAction }) => {
      if (event.action.getClip().name !== PARASAUR_SONAR) return;
      acting.current = false;
      if (pingingRef.current) return;
      const resume = walkingRef.current ? PARASAUR_WALK : PARASAUR_IDLE;
      fadeParasaurClip(actions.current, PARASAUR_SONAR, resume, LOCOMOTION_FADE_S, false);
      current.current = resume;
    };
    next.addEventListener('finished', onFinished);
    const debug = (window as typeof window & {
      __tektribeParasaur?: { clips: string[]; loaded: boolean; emissiveIntensity: number };
    });
    debug.__tektribeParasaur = {
      clips: gltf.animations.map((clip) => clip.name),
      loaded: true,
      emissiveIntensity: IDLE_EMISSIVE,
    };
    return () => {
      next.removeEventListener('finished', onFinished);
      next.stopAllAction();
    };
  }, [gltf, scene]);

  useFrame((_, dt) => {
    mixer.current?.update(dt);
    const desired = pinging || acting.current ? PARASAUR_SONAR : walking ? PARASAUR_WALK : PARASAUR_IDLE;
    if (desired !== current.current) {
      fadeParasaurClip(
        actions.current,
        current.current,
        desired,
        desired === PARASAUR_SONAR || current.current === PARASAUR_SONAR ? SONAR_FADE_S : LOCOMOTION_FADE_S,
        desired === PARASAUR_SONAR,
      );
      current.current = desired;
    }
    if (pinging) pingClock.current += dt;
    else pingClock.current = 0;
    const intensity = sonarEmissive(pinging ? pingClock.current : pingAge, pinging);
    if (material.current) material.current.emissiveIntensity = intensity;
    const debug = (window as typeof window & {
      __tektribeParasaur?: {
        clips: string[];
        loaded: boolean;
        emissiveIntensity: number;
        clip?: string;
        pinging?: boolean;
      };
    }).__tektribeParasaur;
    if (debug) {
      debug.emissiveIntensity = material.current?.emissiveIntensity ?? intensity;
      debug.clip = current.current;
      debug.pinging = pinging;
    }
  });

  return (
    <group
      position={[position.x, 0, position.z]}
      rotation={[0, yaw, 0]}
      scale={PARASAUR_SCALE}
      onPointerDown={(event) => {
        event.stopPropagation();
        onCompanion();
      }}
    >
      {scene ? <primitive object={scene} /> : <ProceduralParasaur />}
    </group>
  );
}

export function SonarRing({
  origin,
  age,
  radius,
  active,
}: {
  origin: Vec2;
  age: number;
  radius: number;
  active: boolean;
}) {
  if (!active) return null;
  const t = Math.min(1, age / SONAR_RING_S);
  const current = 0.35 + t * radius;
  const fade = 0.85 * (1 - t * 0.45);
  return (
    <group position={[origin.x, 0.14, origin.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.max(0.08, current - 0.28), current, 48]} />
        <meshBasicMaterial color="#48E5DC" transparent opacity={fade} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[Math.max(0.04, current - 0.52), Math.max(0.12, current - 0.3), 48]} />
        <meshBasicMaterial color="#F5BC4E" transparent opacity={fade * 0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function BuriedVeinMarker({
  nodeId,
  x,
  z,
  revealed,
  remaining,
  duration,
}: {
  nodeId: string;
  x: number;
  z: number;
  revealed: boolean;
  remaining: number;
  duration: number;
}) {
  const ripple = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ripple.current || revealed) return;
    const pulse = 0.55 + Math.sin(clock.elapsedTime * 2.4 + x) * 0.12;
    ripple.current.scale.setScalar(pulse);
    const material = ripple.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.18 + Math.sin(clock.elapsedTime * 2.4 + z) * 0.06;
  });

  const countdown = revealed && duration > 0 ? Math.max(0.08, remaining / duration) : 0;

  return (
    <group position={[x, 0.12, z]}>
      {!revealed && (
        <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.28, 0.46, 20]} />
          <meshBasicMaterial color="#C9B48A" transparent opacity={0.2} side={THREE.DoubleSide} />
        </mesh>
      )}
      {revealed && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.52, 0.52 + 0.16 * countdown, 24]} />
          <meshBasicMaterial color="#48E5DC" transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh visible={false} userData={{ nodeId }} />
    </group>
  );
}
