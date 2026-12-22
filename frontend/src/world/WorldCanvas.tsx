import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA, PALETTE } from './stonecrestPalette';
import { StonecrestEdgeScene } from './StonecrestEdgeScene';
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
  onZoom: (next: number) => void;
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

  useEffect(() => {
    const onWheel = (event: Event) => {
      const wheel = event as WheelEvent;
      wheel.preventDefault();
      const next = props.zoom + (wheel.deltaY > 0 ? -0.06 : 0.06);
      props.onZoom(Math.max(CAMERA.zoomMin, Math.min(CAMERA.zoomMax, next)));
    };
    const canvas = document.querySelector('.world-canvas canvas');
    canvas?.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas?.removeEventListener('wheel', onWheel);
  }, [props]);

  const camera = useMemo(
    () => ({
      zoom: CAMERA.zoomDefault,
      near: 0.1,
      far: 200,
      position: [16, 22, 16] as [number, number, number],
    }),
    [],
  );

  return (
    <div
      className="world-canvas"
      onTouchStart={(event) => {
        if (event.touches.length === 2) {
          const dx = event.touches[0].clientX - event.touches[1].clientX;
          const dy = event.touches[0].clientY - event.touches[1].clientY;
          pinch.current = { dist: Math.hypot(dx, dy), zoom: props.zoom };
        }
      }}
      onTouchMove={(event) => {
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
        orthographic
        dpr={[1, 1.5]}
        shadows={false}
        camera={camera}
        gl={{
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: PALETTE.exposure,
          antialias: true,
        }}
      >
        <FollowCamera avatar={props.avatar} zoom={props.zoom} />
        <DrawCallProbe />
        <StonecrestEdgeScene {...props} />
      </Canvas>
    </div>
  );
}
