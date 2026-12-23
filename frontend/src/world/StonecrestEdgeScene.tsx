import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PALETTE } from './stonecrestPalette';
import { NodeMesh } from './NodeMesh';
import { StonecrestTerrain } from './StonecrestTerrain';
import { cloneGltfScene, cloneSkinnedGltfScene, useGLB } from './useGLB';
import { AnkyloActor } from './AnkyloActor';
import { BuriedVeinMarker, ParasaurActor, SonarRing } from './ParasaurActor';
import { DistantMesaRing, PetraSkyDome } from './PetraHorizon';
import { FirstPersonViewmodel } from './FirstPersonViewmodel';
import { HarvestFx, type HarvestBurst } from './HarvestFx';
import { FP_FOG, FP_FOG_FAR, FP_FOG_NEAR } from './cameraMode';
import type { FieldCompanion, ToolTier, Vec2, WorldNode } from './types';
import { worldAudio } from './worldAudio';

export function playParasaurSonarPing(): void {
  worldAudio.playParasaurSonar();
}

export const USE_OVERSEER_PROOF_GLB = false;

interface SceneProps {
  nodes: WorldNode[];
  avatar: Vec2;
  companion: Vec2;
  companionYaw: number;
  companionIsDodo: boolean;
  fieldCompanion: FieldCompanion;
  companionWalking: boolean;
  tailSlamSeq: number;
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
  revealedGeodes: Set<string>;
  nodeStrikes: Record<string, number>;
  depleted: Set<string>;
  toolTier: ToolTier;
  moving: boolean;
  onNode: (node: WorldNode) => void;
  onCompanion: () => void;
}

function BlobShadow({ x, z, radius = 0.48 }: { x: number; z: number; radius?: number }) {
  return (
    <mesh position={[x, 0.1, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 12]} />
      <meshBasicMaterial color={PALETTE.blobShadow} transparent opacity={0.45} />
    </mesh>
  );
}

function ProceduralDodo({ position, yaw }: { position: Vec2; yaw: number }) {
  return (
    <group position={[position.x, 0, position.z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.38, 0]}>
        <sphereGeometry args={[0.28, 8, 6]} />
        <meshStandardMaterial color="#C9B48A" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.62, 0.16]}>
        <sphereGeometry args={[0.16, 8, 6]} />
        <meshStandardMaterial color="#D8C49A" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.6, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.05, 0.14, 5]} />
        <meshStandardMaterial color="#C47A3A" roughness={0.6} />
      </mesh>
    </group>
  );
}

function DodoActor({
  position,
  yaw,
  enabled,
  walking,
  onCompanion,
}: {
  position: Vec2;
  yaw: number;
  enabled: boolean;
  walking: boolean;
  onCompanion: () => void;
}) {
  const gltf = useGLB(enabled ? '/assets/3d/creatures/dodo_v01_animated.glb' : null);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const body = useRef<THREE.Group>(null);
  const gait = useRef(0);
  const walkBlend = useRef(0);
  const scene = useMemo(() => (gltf ? cloneSkinnedGltfScene(gltf) : null), [gltf]);

  useLayoutEffect(() => {
    if (!gltf || !scene) {
      mixer.current = null;
      return;
    }
    const next = new THREE.AnimationMixer(scene);
    const clip = gltf.animations.find((item) => item.name === 'Dodo_Idle') ?? gltf.animations[0];
    if (clip) next.clipAction(clip).play();
    mixer.current = next;
    return () => {
      next.stopAllAction();
    };
  }, [gltf, scene]);

  useFrame((_, dt) => {
    mixer.current?.update(dt);
    const target = walking ? 1 : 0;
    walkBlend.current += (target - walkBlend.current) * Math.min(1, dt * 7.5);
    if (walkBlend.current > 0.012) gait.current += dt * (6.8 + walkBlend.current * 1.6);
    const blend = walkBlend.current;
    const step = gait.current;
    if (!body.current) return;
    body.current.position.y = Math.abs(Math.sin(step)) * 0.058 * blend;
    body.current.rotation.z = Math.sin(step) * 0.12 * blend;
    body.current.rotation.x = (0.035 + Math.sin(step * 2) * 0.03) * blend;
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
      <group ref={body}>
        {scene ? <primitive object={scene} /> : <ProceduralDodo position={{ x: 0, z: 0 }} yaw={0} />}
      </group>
    </group>
  );
}

function MagnetPull({
  from,
  to,
  radiusM,
  satchelPull,
  tekMagnet,
}: {
  from: Vec2;
  to: Vec2;
  radiusM: number;
  satchelPull: boolean;
  tekMagnet: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const age = useRef(0);
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const inRange = dist <= radiusM;
  const pullSeconds = tekMagnet || satchelPull ? 0.48 : 0.62;
  const color = tekMagnet ? '#7FE7F2' : satchelPull ? '#E8C46A' : '#E6D3AE';
  const emissive = tekMagnet ? '#5FD3DC' : satchelPull ? '#C9A24A' : '#C4A574';
  useFrame((_, dt) => {
    age.current += dt;
    if (!group.current || !inRange) return;
    const t = Math.min(1, age.current / pullSeconds);
    group.current.children.forEach((child, index) => {
      const wobble = (index - 1) * 0.18;
      child.position.set(
        from.x + (to.x - from.x) * t + wobble * (1 - t),
        0.25 + Math.sin(t * Math.PI) * (tekMagnet ? 0.48 : 0.35),
        from.z + (to.z - from.z) * t,
      );
    });
  });
  if (!inRange) return null;
  return (
    <group>
      <group ref={group}>
        {[0, 1, 2, 3].map((index) => (
          <mesh key={index} position={[from.x, 0.25, from.z]}>
            <dodecahedronGeometry args={[tekMagnet ? 0.14 : 0.12, 0]} />
            <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={tekMagnet || satchelPull ? 0.85 : 0.45} />
          </mesh>
        ))}
      </group>
      {(tekMagnet || satchelPull) && (
        <mesh position={[to.x, 0.12, to.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[Math.max(0.2, radiusM - 0.12), radiusM, 36]} />
          <meshBasicMaterial
            color={tekMagnet ? '#7FE7F2' : '#E8C46A'}
            transparent
            opacity={0.38}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}

function OverseerGuide({ avatar }: { avatar: Vec2 }) {
  const ring = useRef<THREE.Mesh>(null);
  const proof = useGLB(USE_OVERSEER_PROOF_GLB ? '/assets/3d/guides/overseer_v01.glb' : null);
  const scene = useMemo(() => (proof ? cloneGltfScene(proof) : null), [proof]);

  useFrame(({ clock }) => {
    if (!ring.current) return;
    const breath = 1 + Math.sin(clock.elapsedTime * 2.1) * 0.08;
    ring.current.scale.set(breath, breath, breath);
    const material = ring.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.45 + Math.sin(clock.elapsedTime * 2.1) * 0.18;
  });

  return (
    <group position={[avatar.x - 1.4, 0, avatar.z - 1.1]}>
      <mesh ref={ring} position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.58, 20]} />
        <meshBasicMaterial color={PALETTE.overseerRing} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      {scene ? (
        <primitive object={scene} />
      ) : (
        <mesh position={[0, 1.35, 0]}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color="#9FE7C8"
            emissive="#6FA36A"
            emissiveIntensity={0.7}
            roughness={0.3}
          />
        </mesh>
      )}
    </group>
  );
}

function ScanRings({
  nodes,
  scanning,
  toolTier,
}: {
  nodes: WorldNode[];
  scanning: boolean;
  toolTier: ToolTier;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    if (!scanning) {
      mesh.current.count = 0;
      return;
    }
    nodes.forEach((node, index) => {
      dummy.position.set(node.x, 0.11, node.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(index, dummy.matrix);
      const outOfTier =
        (toolTier === 'stone' && node.min_tool !== 'stone')
        || (toolTier === 'metal' && node.min_tool === 'tek');
      color.set(outOfTier ? PALETTE.outOfTierRing : NODE_RING[node.type]);
      mesh.current?.setColorAt(index, color);
    });
    mesh.current.count = nodes.length;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [color, dummy, nodes, scanning, toolTier]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, 20]} frustumCulled={false}>
      <ringGeometry args={[0.62, 0.78, 12]} />
      <meshBasicMaterial transparent opacity={0.85} side={THREE.DoubleSide} vertexColors />
    </instancedMesh>
  );
}

const NODE_RING: Record<WorldNode['type'], string> = {
  stone_outcrop: '#E6D3AE',
  copper_vein: '#E08A3C',
  stonecrest_crystal: '#5FD3DC',
  mycelial_geode: '#E8C46A',
};

function ScanPulse({ origin, age, active }: { origin: Vec2; age: number; active: boolean }) {
  if (!active) return null;
  const t = Math.min(1, age / 0.7);
  const radius = 0.4 + t * 6;
  return (
    <mesh position={[origin.x, 0.12, origin.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[Math.max(0.1, radius - 0.18), radius, 32]} />
      <meshBasicMaterial color={PALETTE.scanPulse} transparent opacity={0.7 * (1 - t * 0.35)} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function StonecrestEdgeScene({
  nodes,
  avatar,
  companion,
  companionYaw,
  companionIsDodo,
  fieldCompanion,
  companionWalking,
  tailSlamSeq,
  sonarActive,
  sonarAge,
  sonarRadius,
  sonarOrigin,
  revealDuration,
  pickaxeTier,
  swing,
  hitstop,
  shatterNode,
  harvestBurst,
  magnetFrom,
  pickupRadiusM,
  satchelPull,
  tekMagnet,
  scanning,
  scanOrigin,
  scanAge,
  revealedGeodes,
  nodeStrikes,
  depleted,
  toolTier,
  moving,
  onNode,
  onCompanion,
}: SceneProps) {
  return (
    <>
      <color attach="background" args={['#7BA4C8']} />
      <fog attach="fog" args={[FP_FOG, FP_FOG_NEAR, FP_FOG_FAR]} />
      <hemisphereLight args={[PALETTE.hemiSky, PALETTE.hemiGround, PALETTE.hemiIntensity]} />
      <directionalLight
        color={PALETTE.sun}
        intensity={PALETTE.sunIntensity}
        position={PALETTE.sunPosition}
      />

      <PetraSkyDome />
      <DistantMesaRing />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <StonecrestTerrain scanning={scanning} scanAge={scanAge} />

      {nodes.map((node) => {
        const revealed = revealedGeodes.has(node.node_id) || Boolean(node.revealed && node.buried);
        if (node.buried) {
          return (
            <group key={node.node_id}>
              <BuriedVeinMarker
                nodeId={node.node_id}
                x={node.x}
                z={node.z}
                revealed={revealed && !depleted.has(node.node_id) && node.respawn_in <= 0}
                remaining={node.reveal_remaining_s ?? 0}
                duration={revealDuration}
              />
              {revealed && (
                <NodeMesh
                  node={node}
                  strikesDone={nodeStrikes[node.node_id] ?? 0}
                  depleted={depleted.has(node.node_id) || node.respawn_in > 0}
                  scanning={scanning}
                  scanAge={scanAge}
                  revealed
                  shatter={shatterNode === node.node_id}
                  tekFlash={toolTier === 'tek' && shatterNode === node.node_id}
                  onSelect={onNode}
                />
              )}
            </group>
          );
        }
        return (
          <NodeMesh
            key={node.node_id}
            node={node}
            strikesDone={nodeStrikes[node.node_id] ?? 0}
            depleted={depleted.has(node.node_id) || node.respawn_in > 0}
            scanning={scanning}
            scanAge={scanAge}
            revealed={revealedGeodes.has(node.node_id)}
            shatter={shatterNode === node.node_id}
            tekFlash={toolTier === 'tek' && shatterNode === node.node_id}
            onSelect={onNode}
          />
        );
      })}

      <HarvestFx burst={harvestBurst} />
      <FirstPersonViewmodel tier={pickaxeTier} swing={swing} hitstop={hitstop} moving={moving} />
      {magnetFrom && (
        <MagnetPull
          from={magnetFrom}
          to={avatar}
          radiusM={pickupRadiusM}
          satchelPull={satchelPull}
          tekMagnet={tekMagnet}
        />
      )}
      {fieldCompanion === 'parasaur' ? (
        <ParasaurActor
          position={companion}
          yaw={companionYaw}
          walking={companionWalking}
          pinging={sonarActive}
          pingAge={sonarAge}
          onCompanion={onCompanion}
        />
      ) : fieldCompanion === 'ankylo' ? (
        <AnkyloActor
          position={companion}
          yaw={companionYaw}
          walking={companionWalking}
          tailSlamSeq={tailSlamSeq}
          onCompanion={onCompanion}
        />
      ) : (
        <DodoActor
          position={companion}
          yaw={companionYaw}
          enabled={companionIsDodo || fieldCompanion === 'dodo'}
          walking={companionWalking}
          onCompanion={onCompanion}
        />
      )}
      <BlobShadow x={companion.x} z={companion.z} radius={fieldCompanion === 'ankylo' ? 0.72 : 0.48} />
      <OverseerGuide avatar={avatar} />
      <ScanRings nodes={nodes.filter((node) => !node.buried)} scanning={scanning} toolTier={toolTier} />
      <ScanPulse origin={scanOrigin} age={scanAge} active={scanning} />
      <SonarRing origin={sonarOrigin} age={sonarAge} radius={sonarRadius} active={sonarActive} />
    </>
  );
}
