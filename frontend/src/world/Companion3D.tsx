import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneSkinnedGltfScene, useGLB } from './useGLB';
import type { Vec2 } from './types';
import { worldCompanionLook } from './worldCompanionCatalog';

const LOCOMOTION_FADE_S = 0.2;
const ACTION_FADE_S = 0.1;

type CompanionDebug = {
  species: string;
  glb: string;
  clips: string[];
  loaded: boolean;
  clip?: string;
  walking?: boolean;
  acting?: boolean;
  hoverY: number;
  yawOffset: number;
  scale: number;
};

function plantCompanionFeet(root: THREE.Object3D): void {
  root.position.y = 0;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (!Number.isFinite(box.min.y)) return;
  const localMin = root.worldToLocal(new THREE.Vector3(
    (box.min.x + box.max.x) * 0.5,
    box.min.y,
    (box.min.z + box.max.z) * 0.5,
  ));
  root.position.y -= localMin.y;
}

function fadeClip(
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

function ProceduralCompanion({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0]}>
        <capsuleGeometry args={[0.28, 0.7, 3, 6]} />
        <meshStandardMaterial color={color} roughness={0.74} />
      </mesh>
      <mesh position={[0, 1.05, 0.28]}>
        <sphereGeometry args={[0.2, 8, 6]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  );
}

export function Companion3D({
  species,
  position,
  yaw,
  walking,
  actionSeq,
  onCompanion,
}: {
  species: string;
  position: Vec2;
  yaw: number;
  walking: boolean;
  actionSeq: number;
  onCompanion: () => void;
}) {
  const look = worldCompanionLook(species);
  const gltf = useGLB(look.glb);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const actions = useRef<Record<string, THREE.AnimationAction>>({});
  const current = useRef<string>(look.idle);
  const acting = useRef(false);
  const walkingRef = useRef(walking);
  const lastAction = useRef(actionSeq);
  const hover = useRef<THREE.Group>(null);
  const clock = useRef(0);
  const scene = useMemo(() => (gltf ? cloneSkinnedGltfScene(gltf) : null), [gltf]);
  walkingRef.current = walking;

  useEffect(() => {
    if (actionSeq === lastAction.current) return;
    lastAction.current = actionSeq;
    if (!look.action) return;
    const action = actions.current[look.action];
    if (!action) return;
    acting.current = true;
    fadeClip(actions.current, current.current, look.action, ACTION_FADE_S, true);
    current.current = look.action;
  }, [actionSeq, look.action]);

  useLayoutEffect(() => {
    if (!scene) return;
    plantCompanionFeet(scene);
  }, [scene]);

  useLayoutEffect(() => {
    if (!gltf || !scene) {
      mixer.current = null;
      actions.current = {};
      acting.current = false;
      return;
    }
    const next = new THREE.AnimationMixer(scene);
    const clips: Record<string, THREE.AnimationAction> = {};
    const names = [look.idle, look.walk, look.action].filter((name): name is string => Boolean(name));
    for (const name of names) {
      const clip = gltf.animations.find((item) => item.name === name);
      if (!clip) continue;
      const clipAction = next.clipAction(clip);
      if (name === look.action) {
        clipAction.setLoop(THREE.LoopOnce, 1);
        clipAction.clampWhenFinished = true;
      } else {
        clipAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      clips[name] = clipAction;
    }
    clips[look.idle]?.play();
    mixer.current = next;
    actions.current = clips;
    current.current = look.idle;
    acting.current = false;

    const onFinished = (event: { action: THREE.AnimationAction }) => {
      if (!look.action || event.action.getClip().name !== look.action) return;
      acting.current = false;
      const resume = walkingRef.current && look.walk ? look.walk : look.idle;
      fadeClip(actions.current, look.action, resume, LOCOMOTION_FADE_S, false);
      current.current = resume;
    };
    next.addEventListener('finished', onFinished);

    const debug = window as typeof window & { __tektribeCompanion?: CompanionDebug };
    debug.__tektribeCompanion = {
      species: look.species,
      glb: look.glb,
      clips: gltf.animations.map((clip) => clip.name),
      loaded: true,
      clip: look.idle,
      walking: walkingRef.current,
      acting: false,
      hoverY: look.hoverY,
      yawOffset: look.yawOffset,
      scale: look.scale,
    };
    return () => {
      next.removeEventListener('finished', onFinished);
      next.stopAllAction();
    };
  }, [gltf, look.action, look.glb, look.hoverY, look.idle, look.scale, look.species, look.walk, look.yawOffset, scene]);

  useFrame((_, dt) => {
    mixer.current?.update(dt);
    clock.current += dt;
    if (hover.current) {
      const bob = look.flying ? Math.sin(clock.current * 2.1) * 0.045 : 0;
      hover.current.position.y = look.hoverY + bob;
    }
    if (!scene || acting.current) {
      const debugBusy = (window as typeof window & { __tektribeCompanion?: CompanionDebug }).__tektribeCompanion;
      if (debugBusy) {
        debugBusy.clip = current.current;
        debugBusy.walking = walking;
        debugBusy.acting = acting.current;
      }
      return;
    }
    const desired = walking && look.walk ? look.walk : look.idle;
    if (desired !== current.current) {
      fadeClip(actions.current, current.current, desired, LOCOMOTION_FADE_S, false);
      current.current = desired;
    }
    const debug = (window as typeof window & { __tektribeCompanion?: CompanionDebug }).__tektribeCompanion;
    if (debug) {
      debug.clip = current.current;
      debug.walking = walking;
      debug.acting = acting.current;
    }
  });

  return (
    <group
      position={[position.x, 0, position.z]}
      rotation={[0, yaw, 0]}
      onPointerDown={(event) => {
        event.stopPropagation();
        onCompanion();
      }}
    >
      <group ref={hover} position={[0, look.hoverY, 0]}>
        <group rotation={[0, look.yawOffset, 0]} scale={look.scale}>
          {scene ? <primitive object={scene} /> : <ProceduralCompanion color="#8A6A42" />}
        </group>
      </group>
    </group>
  );
}
