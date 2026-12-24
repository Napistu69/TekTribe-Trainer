import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cloneGltfScene, useGLB } from './useGLB';
import { TIER_FEEL, type ToolTier } from './types';

const REST_POS = { x: 0.28, y: -0.56, z: -0.64 };
const REST_ROT = { x: 0.36, y: 0, z: -0.4 };
const REST_SCALE = 0.74;
// GLB heads span local X. Clockwise 90° around the handle (Y) aims a pick at -Z.
const HEAD_YAW = -Math.PI / 2;

const WINDUP_END = 0.22;
const STRIKE_END = 0.56;
const IMPACT_END = 0.68;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function easeInCubic(value: number): number {
  const t = clamp01(value);
  return t * t * t;
}

function easeOutCubic(value: number): number {
  const t = 1 - clamp01(value);
  return 1 - t * t * t;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

interface SwingPose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

const REST_SWING: SwingPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
const WINDUP_SWING: SwingPose = { x: 0.04, y: 0.07, z: 0.08, rx: 0.32, ry: 0.06, rz: -0.12 };
const STRIKE_SWING: SwingPose = { x: -0.16, y: -0.14, z: -0.18, rx: -0.94, ry: -0.14, rz: 0.36 };

function mixPose(from: SwingPose, to: SwingPose, t: number): SwingPose {
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    z: lerp(from.z, to.z, t),
    rx: lerp(from.rx, to.rx, t),
    ry: lerp(from.ry, to.ry, t),
    rz: lerp(from.rz, to.rz, t),
  };
}

function swingPose(phase: number): SwingPose {
  if (phase <= 0) return REST_SWING;
  if (phase < WINDUP_END) {
    return mixPose(REST_SWING, WINDUP_SWING, smoothstep(phase / WINDUP_END));
  }
  if (phase < STRIKE_END) {
    const t = easeInCubic((phase - WINDUP_END) / (STRIKE_END - WINDUP_END));
    return mixPose(WINDUP_SWING, STRIKE_SWING, t);
  }
  if (phase < IMPACT_END) {
    const t = (phase - STRIKE_END) / (IMPACT_END - STRIKE_END);
    const recoil = Math.sin(t * Math.PI) * 0.07;
    return {
      x: STRIKE_SWING.x + recoil * 0.35,
      y: STRIKE_SWING.y + recoil,
      z: STRIKE_SWING.z + recoil * 0.4,
      rx: STRIKE_SWING.rx + recoil * 0.55,
      ry: STRIKE_SWING.ry,
      rz: STRIKE_SWING.rz - recoil * 0.4,
    };
  }
  const t = easeOutCubic((phase - IMPACT_END) / (1 - IMPACT_END));
  const recovered = mixPose(STRIKE_SWING, REST_SWING, t);
  const spring = Math.sin(t * Math.PI) * (1 - t) * 0.08;
  return {
    ...recovered,
    y: recovered.y + spring,
    rx: recovered.rx + spring * 0.45,
  };
}

export function FirstPersonViewmodel({
  tier,
  swing,
  hitstop,
  moving,
}: {
  tier: ToolTier;
  swing: number;
  hitstop: boolean;
  moving: boolean;
}) {
  const { camera } = useThree();
  const root = useRef<THREE.Group>(null);
  const hold = useRef<THREE.Group>(null);
  const swingAge = useRef(0);
  const swinging = useRef(false);
  const prevSwing = useRef(0);
  const gltf = useGLB(`/assets/3d/tools/pickaxe_${tier}_v02.glb`);
  const scene = useMemo(() => (gltf ? cloneGltfScene(gltf) : null), [gltf]);
  const feel = TIER_FEEL[tier];

  useFrame(({ clock }, dt) => {
    const anchor = root.current;
    const hand = hold.current;
    if (!anchor || !hand) return;
    anchor.position.copy(camera.position);
    anchor.quaternion.copy(camera.quaternion);

    if (swing > 0 && prevSwing.current <= 0) {
      swinging.current = true;
      swingAge.current = 0;
    }
    prevSwing.current = swing;

    if (swinging.current && !hitstop) {
      swingAge.current += Math.min(0.05, dt) * 1000;
    }

    const swingMs = Math.max(120, feel.swingMs);
    let phase = swinging.current ? Math.min(1, swingAge.current / swingMs) : 0;
    if (swinging.current && phase >= 1 && !hitstop) {
      swinging.current = false;
      phase = 0;
    }

    const pose = swingPose(phase);
    const t = clock.elapsedTime;
    const breath = Math.sin(t * 1.55) * 0.01;
    const stride = moving ? Math.sin(t * 9.4) : 0;
    const tekPulse = tier === 'tek' && swinging.current ? 1.04 : 1;

    hand.position.set(
      REST_POS.x + pose.x + stride * 0.018,
      REST_POS.y + pose.y + breath + Math.abs(stride) * 0.016,
      REST_POS.z + pose.z,
    );
    hand.rotation.set(
      REST_ROT.x + pose.rx,
      REST_ROT.y + pose.ry,
      REST_ROT.z + pose.rz + stride * 0.045,
    );
    hand.scale.setScalar(REST_SCALE * tekPulse);
  });

  const glow = tier === 'tek' && swing > 0;

  return (
    <group ref={root} frustumCulled={false}>
      <group ref={hold} frustumCulled={false}>
        <group rotation={[0, HEAD_YAW, 0]}>
          {scene ? (
            <primitive object={scene} />
          ) : (
            <group>
              <mesh position={[0, 0.28, 0]}>
                <cylinderGeometry args={[0.035, 0.04, 0.7, 6]} />
                <meshStandardMaterial color="#6B4A2A" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}>
                <boxGeometry args={[0.08, 0.38, 0.12]} />
                <meshStandardMaterial
                  color={tier === 'tek' ? '#7FE7F2' : tier === 'metal' ? '#C47A3A' : '#8A8178'}
                  roughness={0.55}
                  metalness={0.2}
                  emissive={glow ? '#5FD3DC' : '#000000'}
                  emissiveIntensity={glow ? 0.8 : 0}
                />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}
