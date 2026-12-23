import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';

export const ANKYLO_GLB = '/assets/3d/creatures/ankylo_v01_animated.glb';
export const ANKYLO_SCALE = 0.78;
export const TAIL_SLAM_S = 0.45;

const CARAPACE = '#6B7340';
const PLATE = '#8A6A32';
const BELLY = '#C4A46A';
const HORN = '#D8C49A';
const CLUB = '#5A5348';

function findClip(animations: THREE.AnimationClip[], hints: string[]): THREE.AnimationClip | undefined {
  const lowered = hints.map((hint) => hint.toLowerCase());
  return animations.find((clip) => {
    const name = clip.name.toLowerCase();
    return lowered.some((hint) => name.includes(hint));
  });
}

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
  const current = useRef<string>('idle');
  const body = useRef<THREE.Group>(null);
  const gait = useRef(0);
  const walkBlend = useRef(0);
  const slamAge = useRef(-1);
  const lastSlam = useRef(tailSlamSeq);
  const scene = useMemo(() => (gltf ? cloneGltfScene(gltf) : null), [gltf]);

  useEffect(() => {
    if (tailSlamSeq !== lastSlam.current) {
      lastSlam.current = tailSlamSeq;
      slamAge.current = 0;
      const attack = actions.current.attack;
      if (attack) {
        attack.reset();
        attack.setLoop(THREE.LoopOnce, 1);
        attack.clampWhenFinished = true;
        attack.play();
        current.current = 'attack';
      }
    }
  }, [tailSlamSeq]);

  useLayoutEffect(() => {
    if (!gltf || !scene) {
      mixer.current = null;
      actions.current = {};
      return;
    }
    const next = new THREE.AnimationMixer(scene);
    const clips: Record<string, THREE.AnimationAction> = {};
    const idle = findClip(gltf.animations, ['idle']);
    const walk = findClip(gltf.animations, ['walk', 'waddle']);
    const attack = findClip(gltf.animations, ['attack', 'slam', 'tail']);
    if (idle) {
      clips.idle = next.clipAction(idle);
      clips.idle.setLoop(THREE.LoopRepeat, Infinity);
    }
    if (walk) {
      clips.walk = next.clipAction(walk);
      clips.walk.setLoop(THREE.LoopRepeat, Infinity);
    }
    if (attack) {
      clips.attack = next.clipAction(attack);
      clips.attack.setLoop(THREE.LoopOnce, 1);
      clips.attack.clampWhenFinished = true;
    }
    clips.idle?.play();
    mixer.current = next;
    actions.current = clips;
    current.current = 'idle';
    return () => {
      next.stopAllAction();
    };
  }, [gltf, scene]);

  useFrame((_, dt) => {
    mixer.current?.update(dt);
    if (slamAge.current >= 0) {
      slamAge.current += dt;
      if (slamAge.current >= TAIL_SLAM_S) slamAge.current = -1;
    }
    const slamming = slamAge.current >= 0;
    const desired = slamming && actions.current.attack ? 'attack' : walking ? 'walk' : 'idle';
    if (desired !== current.current) {
      const from = actions.current[current.current];
      const to = actions.current[desired];
      if (to) {
        to.reset();
        to.enabled = true;
        to.setEffectiveWeight(1);
        to.play();
        if (from) to.crossFadeFrom(from, 0.18, false);
        current.current = desired;
      }
    }
    if (scene) {
      const target = walking ? 1 : 0;
      walkBlend.current += (target - walkBlend.current) * Math.min(1, dt * 5.2);
      if (walkBlend.current > 0.01) gait.current += dt * (3.6 + walkBlend.current * 0.8);
      const blend = walkBlend.current;
      const step = gait.current;
      const slam = slamAge.current >= 0 ? Math.sin(Math.min(1, slamAge.current / TAIL_SLAM_S) * Math.PI) : 0;
      if (body.current) {
        body.current.position.y = Math.abs(Math.sin(step)) * 0.028 * blend;
        body.current.rotation.z = Math.sin(step) * 0.07 * blend;
        body.current.rotation.x = 0.04 + Math.sin(step * 2) * 0.018 * blend;
        body.current.rotation.y = slam * 0.22;
      }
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
      <group ref={body}>
        {scene ? <primitive object={scene} /> : <ProceduralAnkylo walking={walking} tailSlamSeq={tailSlamSeq} />}
      </group>
    </group>
  );
}
