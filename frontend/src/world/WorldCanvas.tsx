import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA, PALETTE } from './stonecrestPalette';
import { StonecrestEdgeScene } from './StonecrestEdgeScene';
import { CrosshairProbe, FirstPersonCamera } from './FirstPersonRig';
import {
  FP_FAR,
  FP_FOV,
  FP_LOOK_SENS,
  FP_NEAR,
  clampPitch,
  type CameraMode,
} from './cameraMode';
import type { FieldCompanion, ToolTier, Vec2, WorldNode } from './types';

interface WorldCanvasProps {
  nodes: WorldNode[];
  avatar: Vec2;
  avatarYaw: number;
  companion: Vec2;
  companionYaw: number;
  companionIsDodo: boolean;
  fieldCompanion: FieldCompanion;
  companionWalking: boolean;
  sonarActive: boolean;
  sonarAge: number;
  sonarRadius: number;
  sonarOrigin: Vec2;
  revealDuration: number;
  pickaxeTier: ToolTier;
  swing: number;
  hitstop: boolean;
  shatterNode: string | null;
  magnetFrom: Vec2 | null;
  pickupRadiusBonus: number;
  scanning: boolean;
  scanOrigin: Vec2;
  scanAge: number;
  revealedGeodes: Set<string>;
  nodeStrikes: Record<string, number>;
  depleted: Set<string>;
  toolTier: ToolTier;
  zoom: number;
  cameraMode: CameraMode;
  lookYaw: number;
  lookPitch: number;
  moving: boolean;
  onZoom: (next: number) => void;
  onLook: (yaw: number, pitch: number) => void;
  onFpTarget: (node: WorldNode | null) => void;
  onFpHarvest: () => void;
  onGround: (point: Vec2) => void;
  onNode: (node: WorldNode) => void;
  onCompanion: () => void;
}

function FollowCamera({ avatar, zoom }: { avatar: Vec2; zoom: number }) {
  const { camera, size } = useThree();
  const target = useRef(new THREE.Vector3(avatar.x, 0, avatar.z));

  useFrame((_, dt) => {
    const ortho = camera as THREE.OrthographicCamera;
    const elev = THREE.MathUtils.degToRad(CAMERA.elevationDeg);
    const azim = THREE.MathUtils.degToRad(CAMERA.azimuthDeg);
    const offset = new THREE.Vector3(
      CAMERA.distance * Math.cos(elev) * Math.sin(azim),
      CAMERA.distance * Math.sin(elev),
      CAMERA.distance * Math.cos(elev) * Math.cos(azim),
    );
    const halfH = 11;
    const aspect = size.width / Math.max(1, size.height);
    ortho.left = -halfH * aspect;
    ortho.right = halfH * aspect;
    ortho.top = halfH;
    ortho.bottom = -halfH;
    target.current.lerp(new THREE.Vector3(avatar.x, 0.6, avatar.z), 1 - Math.exp(-dt * 4.5));
    ortho.position.copy(target.current).add(offset);
    ortho.lookAt(target.current);
    ortho.zoom = zoom;
    ortho.updateProjectionMatrix();
  });

  return null;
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
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const lookRef = useRef({ yaw: props.lookYaw, pitch: props.lookPitch });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const locked = useRef(false);
  lookRef.current = { yaw: props.lookYaw, pitch: props.lookPitch };
  const firstPerson = props.cameraMode === 'firstPerson';

  useEffect(() => {
    const onWheel = (event: Event) => {
      if (props.cameraMode !== 'isometric') return;
      const wheel = event as WheelEvent;
      wheel.preventDefault();
      const next = props.zoom + (wheel.deltaY > 0 ? -0.06 : 0.06);
      props.onZoom(Math.max(CAMERA.zoomMin, Math.min(CAMERA.zoomMax, next)));
    };
    const canvas = document.querySelector('.world-canvas canvas');
    canvas?.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas?.removeEventListener('wheel', onWheel);
  }, [props]);

  useEffect(() => {
    const onLockChange = () => {
      locked.current = document.pointerLockElement === document.querySelector('.world-canvas canvas');
    };
    const onMove = (event: MouseEvent) => {
      if (!firstPerson || !locked.current) return;
      const yaw = lookRef.current.yaw - event.movementX * FP_LOOK_SENS;
      const pitch = clampPitch(lookRef.current.pitch - event.movementY * FP_LOOK_SENS);
      lookRef.current = { yaw, pitch };
      props.onLook(yaw, pitch);
    };
    const onMouseDown = (event: MouseEvent) => {
      if (!firstPerson || !locked.current || event.button !== 0) return;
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
  }, [firstPerson, props]);

  const isoCamera = useMemo(
    () => ({
      zoom: CAMERA.zoomDefault,
      near: 0.1,
      far: 200,
      position: [16, 22, 16] as [number, number, number],
    }),
    [],
  );

  const fpCamera = useMemo(
    () => ({
      fov: FP_FOV,
      near: FP_NEAR,
      far: FP_FAR,
      position: [props.avatar.x, 1.65, props.avatar.z] as [number, number, number],
    }),
    [props.avatar.x, props.avatar.z],
  );

  return (
    <div
      className={`world-canvas${firstPerson ? ' is-first-person' : ''}`}
      onPointerDown={(event) => {
        if (!firstPerson) return;
        if (event.pointerType === 'touch' && event.clientX < window.innerWidth * 0.42) return;
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        const canvas = event.currentTarget.querySelector('canvas');
        if (event.pointerType !== 'touch' && canvas && document.pointerLockElement !== canvas) {
          void canvas.requestPointerLock?.();
        }
      }}
      onPointerMove={(event) => {
        if (!firstPerson || locked.current || !drag.current) return;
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
        if (!firstPerson) return;
        const wasDrag = drag.current?.moved;
        drag.current = null;
        if (locked.current) return;
        if (event.pointerType === 'touch' && event.clientX < window.innerWidth * 0.42) return;
        if (!wasDrag) props.onFpHarvest();
      }}
      onTouchStart={(event) => {
        if (firstPerson) return;
        if (event.touches.length === 2) {
          const dx = event.touches[0].clientX - event.touches[1].clientX;
          const dy = event.touches[0].clientY - event.touches[1].clientY;
          pinch.current = { dist: Math.hypot(dx, dy), zoom: props.zoom };
        }
      }}
      onTouchMove={(event) => {
        if (firstPerson) return;
        if (event.touches.length === 2 && pinch.current) {
          const dx = event.touches[0].clientX - event.touches[1].clientX;
          const dy = event.touches[0].clientY - event.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const next = pinch.current.zoom * (dist / pinch.current.dist);
          props.onZoom(Math.max(CAMERA.zoomMin, Math.min(CAMERA.zoomMax, next)));
        }
      }}
      onTouchEnd={() => {
        pinch.current = null;
      }}
    >
      <Canvas
        key={props.cameraMode}
        orthographic={!firstPerson}
        dpr={[1, 1.5]}
        shadows={false}
        camera={firstPerson ? fpCamera : isoCamera}
        gl={{
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: PALETTE.exposure,
          antialias: true,
        }}
      >
        {firstPerson ? (
          <>
            <FirstPersonCamera avatar={props.avatar} lookYaw={props.lookYaw} lookPitch={props.lookPitch} />
            <CrosshairProbe
              avatar={props.avatar}
              nodes={props.nodes}
              revealed={props.revealedGeodes}
              depleted={props.depleted}
              onTarget={props.onFpTarget}
            />
          </>
        ) : (
          <FollowCamera avatar={props.avatar} zoom={props.zoom} />
        )}
        <DrawCallProbe />
        <StonecrestEdgeScene {...props} />
      </Canvas>
    </div>
  );
}
