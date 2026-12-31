import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PALETTE } from './stonecrestPalette';
import { StonecrestEdgeScene } from './StonecrestEdgeScene';
import { CrosshairProbe, FirstPersonCamera } from './FirstPersonRig';
import {
  FP_EYE_HEIGHT,
  FP_FAR,
  FP_FOV,
  FP_LOOK_SENS,
  FP_NEAR,
  clampPitch,
} from './cameraMode';
import type { HarvestBurst } from './HarvestFx';
import type { FieldCompanion, ToolTier, Vec2, WorldNode } from './types';

interface WorldCanvasProps {
  nodes: WorldNode[];
  avatar: Vec2;
  companion: Vec2;
  companionYaw: number;
  companionIsDodo: boolean;
  fieldCompanion: FieldCompanion;
  companionWalking: boolean;
  tailSlamSeq: number;
  actionSeq: number;
  sonarActive: boolean;
  sonarAge: number;
  sonarRadius: number;
  sonarOrigin: Vec2;
  revealDuration: number;
  pickaxeTier: ToolTier;
  swing: number;
  hitstop: boolean;
  shatterNode: string | null;
  harvestBurst: HarvestBurst | null;
  magnetFrom: Vec2 | null;
  pickupRadiusM: number;
  satchelPull: boolean;
  tekMagnet: boolean;
  scanning: boolean;
  scanOrigin: Vec2;
  scanAge: number;
  guideSpeaking?: boolean;
  revealedGeodes: Set<string>;
  nodeStrikes: Record<string, number>;
  depleted: Set<string>;
  toolTier: ToolTier;
  lookYaw: number;
  lookPitch: number;
  moving: boolean;
  onLook: (yaw: number, pitch: number) => void;
  onFpTarget: (node: WorldNode | null) => void;
  onFpHarvest: () => void;
  onNode: (node: WorldNode) => void;
  onCompanion: () => void;
  lookPaused?: boolean;
  onFpSend?: () => void;
}

function DrawCallProbe() {
  const { gl } = useThree();
  useFrame(() => {
    const debug = (window as typeof window & {
      __tektribeWorld?: { drawCalls?: number };
    }).__tektribeWorld;
    if (debug) debug.drawCalls = gl.info.render.calls;
  });
  return null;
}

export function WorldCanvas(props: WorldCanvasProps) {
  const lookRef = useRef({ yaw: props.lookYaw, pitch: props.lookPitch });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const locked = useRef(false);
  const lookPaused = useRef(Boolean(props.lookPaused));
  const sendRef = useRef(props.onFpSend);
  lookRef.current = { yaw: props.lookYaw, pitch: props.lookPitch };
  lookPaused.current = Boolean(props.lookPaused);
  sendRef.current = props.onFpSend;

  useEffect(() => {
    const onLockChange = () => {
      locked.current = document.pointerLockElement === document.querySelector('.world-canvas canvas');
    };
    const onMove = (event: MouseEvent) => {
      if (!locked.current || lookPaused.current) return;
      const yaw = lookRef.current.yaw - event.movementX * FP_LOOK_SENS;
      const pitch = clampPitch(lookRef.current.pitch - event.movementY * FP_LOOK_SENS);
      lookRef.current = { yaw, pitch };
      props.onLook(yaw, pitch);
    };
    const onMouseDown = (event: MouseEvent) => {
      const canvas = document.querySelector('.world-canvas canvas');
      const onCanvas = event.target === canvas;
      if (event.button === 2 && (locked.current || onCanvas)) {
        event.preventDefault();
        sendRef.current?.();
        return;
      }
      if (!locked.current || event.button !== 0 || lookPaused.current) return;
      props.onFpHarvest();
    };
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [props]);

  const fpCamera = useMemo(
    () => ({
      fov: FP_FOV,
      near: FP_NEAR,
      far: FP_FAR,
      position: [props.avatar.x, FP_EYE_HEIGHT, props.avatar.z] as [number, number, number],
    }),
    [props.avatar.x, props.avatar.z],
  );

  return (
    <div
      className="world-canvas is-first-person"
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onPointerDown={(event) => {
        if (event.pointerType === 'touch' && event.clientX < window.innerWidth * 0.42) return;
        if (event.button === 2) {
          event.preventDefault();
          return;
        }
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        const canvas = event.currentTarget.querySelector('canvas');
        if (event.pointerType !== 'touch' && canvas && document.pointerLockElement !== canvas) {
          void canvas.requestPointerLock?.();
        }
      }}
      onPointerMove={(event) => {
        if (locked.current || !drag.current) return;
        if (event.pointerType !== 'touch' && event.buttons === 0) return;
        const dx = event.clientX - drag.current.x;
        const dy = event.clientY - drag.current.y;
        if (Math.hypot(dx, dy) > 2) drag.current.moved = true;
        drag.current = { x: event.clientX, y: event.clientY, moved: drag.current.moved };
        const yaw = lookRef.current.yaw - dx * FP_LOOK_SENS * 1.35;
        const pitch = clampPitch(lookRef.current.pitch - dy * FP_LOOK_SENS * 1.35);
        lookRef.current = { yaw, pitch };
        props.onLook(yaw, pitch);
      }}
      onPointerUp={(event) => {
        const wasDrag = drag.current?.moved;
        drag.current = null;
        if (locked.current) return;
        if (event.button !== 0 && event.pointerType !== 'touch') return;
        if (event.pointerType === 'touch' && event.clientX < window.innerWidth * 0.42) return;
        if (!wasDrag) props.onFpHarvest();
      }}
    >
      <Canvas
        dpr={[1, 1.5]}
        shadows={false}
        camera={fpCamera}
        gl={{
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: PALETTE.exposure,
          antialias: true,
        }}
      >
        <FirstPersonCamera avatar={props.avatar} lookYaw={props.lookYaw} lookPitch={props.lookPitch} />
        <CrosshairProbe
          avatar={props.avatar}
          nodes={props.nodes}
          revealed={props.revealedGeodes}
          depleted={props.depleted}
          onTarget={props.onFpTarget}
        />
        <DrawCallProbe />
        <StonecrestEdgeScene {...props} />
      </Canvas>
    </div>
  );
}
