import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneSkinnedGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';

export const ANKYLO_GLB = '/assets/3d/creatures/ankylo_v02.glb';
/** Native GLB is 3.345 m L × 1.430 m W × 1.420 m H, grounded at Y=0, facing +Z. */
export const ANKYLO_SCALE = 1;
export const ANKYLO_IDLE = 'Ankylo_Idle';
export const ANKYLO_WALK = 'Ankylo_Walk';
export const ANKYLO_TAIL_SLAM = 'Ankylo_TailSlam';
export const TAIL_SLAM_S = 0.45;
export const ANKYLO_TAIL_SLAM_S = 1.0;

const CARAPACE = '#6B7340';
const PLATE = '#8A6A32';
const BELLY = '#C4A46A';
const HORN = '#D8C49A';
const CLUB = '#5A5348';
const LOCOMOTION_FADE_S = 0.18;
const SLAM_FADE_S = 0.08;

type AnkyloDebug = {
  clips: string[];
  loaded: boolean;
  clip?: string;
  walking?: boolean;
  slamming?: boolean;
};

function ProceduralAnkylo({
  walking,
  tailSlamSeq,
}: {
  walking: boolean;
  tailSlamSeq: number;
}) {
  const body = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const gait = useRef(0);
  const walkBlend = useRef(0);
  const slamAge = useRef(-1);
  const lastSlam = useRef(tailSlamSeq);

  useEffect(() => {
    if (tailSlamSeq !== lastSlam.current) {
      lastSlam.current = tailSlamSeq;
      slamAge.current = 0;
    }
  }, [tailSlamSeq]);

  useFrame((_, dt) => {
    const target = walking ? 1 : 0;
    walkBlend.current += (target - walkBlend.current) * Math.min(1, dt * 5.2);
    if (walkBlend.current > 0.01) gait.current += dt * (3.6 + walkBlend.current * 0.8);
    const blend = walkBlend.current;
    const step = gait.current;
    if (slamAge.current >= 0) {
      slamAge.current += dt;
      if (slamAge.current >= TAIL_SLAM_S) slamAge.current = -1;
    }
    const slam = slamAge.current >= 0 ? Math.sin(Math.min(1, slamAge.current / TAIL_SLAM_S) * Math.PI) : 0;
    if (body.current) {
      body.current.position.y = Math.abs(Math.sin(step)) * 0.028 * blend;
      body.current.rotation.z = Math.sin(step) * 0.07 * blend;
      body.current.rotation.x = 0.04 + Math.sin(step * 2) * 0.018 * blend;
      body.current.rotation.y = slam * 0.22;
    }
    if (tail.current) {
      tail.current.rotation.y = slam * 1.35;
      tail.current.rotation.x = -0.18 - slam * 0.55;
    }
  });

  return (
    <group ref={body}>
      <mesh position={[0, 0.34, 0.02]} scale={[1.15, 0.62, 1.45]}>
        <sphereGeometry args={[0.42, 8, 6]} />
        <meshStandardMaterial color={CARAPACE} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.28, 0.02]} scale={[1.22, 0.38, 1.5]}>
        <sphereGeometry args={[0.38, 8, 6]} />
        <meshStandardMaterial color={BELLY} roughness={0.82} />
      </mesh>
      {[-0.22, 0, 0.22].map((z) => (
        <mesh key={`plate-${z}`} position={[0, 0.56, z]} rotation={[0.15, 0, 0]}>
          <boxGeometry args={[0.42, 0.08, 0.16]} />
          <meshStandardMaterial color={PLATE} roughness={0.7} metalness={0.12} />
        </mesh>
      ))}
      {[-0.28, -0.08, 0.12, 0.3].map((z, index) => (
        <mesh key={`spike-${z}`} position={[index % 2 === 0 ? 0.22 : -0.22, 0.5, z]} rotation={[0, 0, index % 2 === 0 ? -0.7 : 0.7]}>
          <coneGeometry args={[0.045, 0.16, 5]} />
          <meshStandardMaterial color={PLATE} roughness={0.66} />
        </mesh>
      ))}
      <mesh position={[0, 0.3, 0.58]}>
        <sphereGeometry args={[0.16, 7, 6]} />
        <meshStandardMaterial color={CARAPACE} roughness={0.74} />
      </mesh>
      <mesh position={[0.1, 0.4, 0.66]} rotation={[0.4, 0.2, 0.5]}>
        <coneGeometry args={[0.035, 0.16, 5]} />
        <meshStandardMaterial color={HORN} roughness={0.55} />
      </mesh>
      <mesh position={[-0.1, 0.4, 0.66]} rotation={[0.4, -0.2, -0.5]}>
        <coneGeometry args={[0.035, 0.16, 5]} />
        <meshStandardMaterial color={HORN} roughness={0.55} />
      </mesh>
      {[
        [0.28, 0.16, 0.28],
        [-0.28, 0.16, 0.28],
        [0.3, 0.16, -0.28],
        [-0.3, 0.16, -0.28],
      ].map(([x, y, z]) => (
        <mesh key={`leg-${x}-${z}`} position={[x, y, z]}>
          <cylinderGeometry args={[0.07, 0.085, 0.28, 6]} />
          <meshStandardMaterial color={BELLY} roughness={0.8} />
        </mesh>
      ))}
      <group ref={tail} position={[0, 0.28, -0.52]}>
        <mesh position={[0, 0.02, -0.22]} rotation={[Math.PI / 2.15, 0, 0]}>
          <capsuleGeometry args={[0.07, 0.38, 3, 6]} />
          <meshStandardMaterial color={CARAPACE} roughness={0.76} />
        </mesh>
        <mesh position={[0, 0.04, -0.52]}>
          <sphereGeometry args={[0.13, 7, 6]} />
          <meshStandardMaterial color={CLUB} roughness={0.62} metalness={0.18} />
        </mesh>
      </group>
    </group>
  );
}

function fadeTo(
  actions: Record<string, THREE.AnimationAction>,
  fromName: string,
  toName: string,
  duration: number,
  loopOnce: boolean,
) {
  const from = actions[fromName];
  const to = actions[toName];
  if (!to) return;
  to.reset();
  to.enabled = true;
  to.setEffectiveWeight(1);
  if (loopOnce) {
    to.setLoop(THREE.LoopOnce, 1);
    to.clampWhenFinished = false;
  }
  to.play();
  if (from && from !== to) to.crossFadeFrom(from, duration, false);
}

export function AnkyloActor({
  position,
  yaw,
  walking,
  tailSlamSeq,
  onCompanion,
}: {
  position: Vec2;
  yaw: number;
  walking: boolean;
  tailSlamSeq: number;
  onCompanion: () => void;
}) {
  const gltf = useGLB(ANKYLO_GLB, true);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const actions = useRef<Record<string, THREE.AnimationAction>>({});
  const current = useRef<string>(ANKYLO_IDLE);
  const slamming = useRef(false);
  const walkingRef = useRef(walking);
  const lastSlam = useRef(tailSlamSeq);
  const scene = useMemo(() => (gltf ? cloneSkinnedGltfScene(gltf) : null), [gltf]);
  walkingRef.current = walking;

  useEffect(() => {
    if (tailSlamSeq === lastSlam.current) return;
    lastSlam.current = tailSlamSeq;
    const slam = actions.current[ANKYLO_TAIL_SLAM];
    if (!slam) return;
    slamming.current = true;
    fadeTo(actions.current, current.current, ANKYLO_TAIL_SLAM, SLAM_FADE_S, true);
    current.current = ANKYLO_TAIL_SLAM;
  }, [tailSlamSeq]);

  useLayoutEffect(() => {
    if (!gltf || !scene) {
      mixer.current = null;
      actions.current = {};
      slamming.current = false;
      return;
    }
    const next = new THREE.AnimationMixer(scene);
    const clips: Record<string, THREE.AnimationAction> = {};
    for (const name of [ANKYLO_IDLE, ANKYLO_WALK, ANKYLO_TAIL_SLAM]) {
      const clip = gltf.animations.find((item) => item.name === name);
      if (!clip) continue;
      const action = next.clipAction(clip);
      if (name === ANKYLO_TAIL_SLAM) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = false;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      clips[name] = action;
    }
    clips[ANKYLO_IDLE]?.play();
    mixer.current = next;
    actions.current = clips;
    current.current = ANKYLO_IDLE;
    slamming.current = false;

    const onFinished = (event: { action: THREE.AnimationAction }) => {
      if (event.action.getClip().name !== ANKYLO_TAIL_SLAM) return;
      slamming.current = false;
      const resume = walkingRef.current ? ANKYLO_WALK : ANKYLO_IDLE;
      fadeTo(actions.current, ANKYLO_TAIL_SLAM, resume, LOCOMOTION_FADE_S, false);
      current.current = resume;
    };
    next.addEventListener('finished', onFinished);

    const debug = window as typeof window & { __tektribeAnkylo?: AnkyloDebug };
    debug.__tektribeAnkylo = {
      clips: gltf.animations.map((clip) => clip.name),
      loaded: true,
      clip: ANKYLO_IDLE,
      walking: walkingRef.current,
      slamming: false,
    };
    return () => {
      next.removeEventListener('finished', onFinished);
      next.stopAllAction();
    };
  }, [gltf, scene]);

  useFrame((_, dt) => {
    mixer.current?.update(dt);
    if (!scene) return;
    if (!slamming.current) {
      const desired = walking ? ANKYLO_WALK : ANKYLO_IDLE;
      if (desired !== current.current) {
        fadeTo(actions.current, current.current, desired, LOCOMOTION_FADE_S, false);
        current.current = desired;
      }
    }
    const debug = (window as typeof window & { __tektribeAnkylo?: AnkyloDebug }).__tektribeAnkylo;
    if (debug) {
      debug.clip = current.current;
      debug.walking = walking;
      debug.slamming = slamming.current;
    }
  });

  return (
    <group
      position={[position.x, 0, position.z]}
      rotation={[0, yaw, 0]}
      scale={ANKYLO_SCALE}
      onPointerDown={(event) => {
        event.stopPropagation();
        onCompanion();
      }}
    >
      {scene ? <primitive object={scene} /> : <ProceduralAnkylo walking={walking} tailSlamSeq={tailSlamSeq} />}
    </group>
  );
}
