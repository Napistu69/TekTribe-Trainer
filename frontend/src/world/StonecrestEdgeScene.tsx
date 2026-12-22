import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PALETTE } from './stonecrestPalette';
import { BOULDER_OBSTACLES, CONIFER_OBSTACLES } from './controls';
import { NodeMesh } from './NodeMesh';
import { cloneGltfScene, useGLB } from './useGLB';
import type { ToolTier, Vec2, WorldNode } from './types';
import { worldAudio } from './worldAudio';

export function playParasaurSonarPing(): void {
  worldAudio.playParasaurSonar();
}

export const USE_OVERSEER_PROOF_GLB = false;

const TILE = 4;
const GRID = 10;
const ORIGIN = -18;

interface SceneProps {
  nodes: WorldNode[];
  avatar: Vec2;
  avatarYaw: number;
  companion: Vec2;
  companionYaw: number;
  companionIsDodo: boolean;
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
  onGround: (point: Vec2) => void;
  onNode: (node: WorldNode) => void;
  onCompanion: () => void;
}

function InstancedTiles() {
  const ground = useRef<THREE.InstancedMesh>(null);
  const path = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    if (!ground.current || !path.current) return;
    let g = 0;
    let p = 0;
    for (let ix = 0; ix < GRID; ix += 1) {
      for (let iz = 0; iz < GRID; iz += 1) {
        const x = ORIGIN + ix * TILE;
        const z = ORIGIN + iz * TILE;
        dummy.position.set(x, 0, z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        const onPath = Math.abs(x) <= 2 || Math.abs(z + 2) <= 2;
        if (onPath) {
          path.current.setMatrixAt(p, dummy.matrix);
          p += 1;
        } else {
          ground.current.setMatrixAt(g, dummy.matrix);
          g += 1;
        }
      }
    }
    ground.current.count = g;
    path.current.count = p;
    ground.current.instanceMatrix.needsUpdate = true;
    path.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  return (
    <group>
      <instancedMesh ref={ground} args={[undefined, undefined, GRID * GRID]} frustumCulled={false}>
        <planeGeometry args={[TILE, TILE]} />
        <meshStandardMaterial
          color={PALETTE.ground}
          roughness={PALETTE.groundRoughness}
          metalness={PALETTE.groundMetalness}
        />
      </instancedMesh>
      <instancedMesh ref={path} args={[undefined, undefined, GRID * GRID]} frustumCulled={false}>
        <planeGeometry args={[TILE, TILE]} />
        <meshStandardMaterial color={PALETTE.path} roughness={0.9} metalness={0} />
      </instancedMesh>
    </group>
  );
}

function InstancedProps() {
  const boulders = useRef<THREE.InstancedMesh>(null);
  const conifers = useRef<THREE.InstancedMesh>(null);
  const cliffs = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    if (boulders.current) {
      BOULDER_OBSTACLES.forEach((item, index) => {
        dummy.position.set(item.x, 0.45, item.z);
        dummy.rotation.set(0.2, index, 0.1);
        dummy.scale.set(item.radius, item.radius * 0.8, item.radius);
        dummy.updateMatrix();
        boulders.current?.setMatrixAt(index, dummy.matrix);
      });
      boulders.current.instanceMatrix.needsUpdate = true;
    }
    if (conifers.current) {
      CONIFER_OBSTACLES.forEach((item, index) => {
        dummy.position.set(item.x, 1.1, item.z);
        dummy.rotation.set(0, index * 0.7, 0);
        dummy.scale.set(1, 1.2, 1);
        dummy.updateMatrix();
        conifers.current?.setMatrixAt(index, dummy.matrix);
      });
      conifers.current.instanceMatrix.needsUpdate = true;
    }
    if (cliffs.current) {
      const spots: Array<[number, number, number]> = [];
      for (let i = -20; i <= 20; i += 4) {
        spots.push([i, -20.8, 0], [i, 20.8, 0], [-20.8, i, Math.PI / 2], [20.8, i, Math.PI / 2]);
      }
      spots.forEach(([x, z, rot], index) => {
        dummy.position.set(x, 1.3, z);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.set(4.1, 2.6, 1.2);
        dummy.updateMatrix();
        cliffs.current?.setMatrixAt(index, dummy.matrix);
      });
      cliffs.current.count = spots.length;
      cliffs.current.instanceMatrix.needsUpdate = true;
    }
  }, [dummy]);

  return (
    <group>
      <instancedMesh ref={boulders} args={[undefined, undefined, BOULDER_OBSTACLES.length]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={PALETTE.foliage} roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={conifers} args={[undefined, undefined, CONIFER_OBSTACLES.length]}>
        <coneGeometry args={[0.7, 2.2, 6]} />
        <meshStandardMaterial color={PALETTE.foliage} roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={cliffs} args={[undefined, undefined, 44]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={PALETTE.cliffLight} roughness={0.95} />
      </instancedMesh>
    </group>
  );
}

function BlobShadow({ x, z }: { x: number; z: number }) {
  return (
    <mesh position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.48, 12]} />
      <meshBasicMaterial color={PALETTE.blobShadow} transparent opacity={0.45} />
    </mesh>
  );
}

function ExplorerAvatar({ position, yaw }: { position: Vec2; yaw: number }) {
  return (
    <group position={[position.x, 0, position.z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.72, 0]}>
        <capsuleGeometry args={[0.22, 0.55, 3, 6]} />
        <meshStandardMaterial color="#C4A574" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <sphereGeometry args={[0.2, 8, 6]} />
        <meshStandardMaterial color="#E2C39A" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <cylinderGeometry args={[0.22, 0.24, 0.1, 8]} />
        <meshStandardMaterial color="#5A4634" roughness={0.8} />
      </mesh>
      <mesh position={[0.28, 0.78, 0]} rotation={[0, 0, -0.4]}>
        <capsuleGeometry args={[0.07, 0.38, 2, 5]} />
        <meshStandardMaterial color="#C4A574" roughness={0.7} />
      </mesh>
      <mesh position={[-0.28, 0.78, 0]} rotation={[0, 0, 0.4]}>
        <capsuleGeometry args={[0.07, 0.38, 2, 5]} />
        <meshStandardMaterial color="#C4A574" roughness={0.7} />
      </mesh>
    </group>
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
  onCompanion,
}: {
  position: Vec2;
  yaw: number;
  enabled: boolean;
  onCompanion: () => void;
}) {
  const gltf = useGLB(enabled ? '/assets/3d/creatures/dodo_v01_animated.glb' : null);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const scene = useMemo(() => (gltf ? cloneGltfScene(gltf) : null), [gltf]);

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
      {scene ? <primitive object={scene} /> : <ProceduralDodo position={{ x: 0, z: 0 }} yaw={0} />}
    </group>
  );
}

function Pickaxe({
  position,
  yaw,
  swing,
  hitstop,
  tier,
}: {
  position: Vec2;
  yaw: number;
  swing: number;
  hitstop: boolean;
  tier: ToolTier;
}) {
  const gltf = useGLB(`/assets/3d/tools/pickaxe_${tier}_v02.glb`);
  const scene = useMemo(() => (gltf ? cloneGltfScene(gltf) : null), [gltf]);
  const angle = swing > 0 ? (hitstop ? 1.05 : Math.sin(swing * Math.PI) * 1.1) : 0;
  const glow = tier === 'tek' && swing > 0;

  return (
    <group position={[position.x, 0, position.z]} rotation={[0, yaw, 0]}>
      <group position={[0.34, 0.85, 0.12]} rotation={[angle, 0, 0.2]}>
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
        {glow && (
          <mesh position={[0, 0.62, 0]}>
            <sphereGeometry args={[0.08, 8, 6]} />
            <meshBasicMaterial color="#7FE7F2" transparent opacity={0.55} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function PickupRing({ position, bonus }: { position: Vec2; bonus: number }) {
  const radius = 1.6 + bonus;
  return (
    <mesh position={[position.x, 0.04, position.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius - 0.08, radius, 28]} />
      <meshBasicMaterial color={bonus > 0 ? '#E8C46A' : '#C9B48A'} transparent opacity={bonus > 0 ? 0.55 : 0.22} side={THREE.DoubleSide} />
    </mesh>
  );
}

function MagnetPull({ from, to }: { from: Vec2; to: Vec2 }) {
  const group = useRef<THREE.Group>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    age.current += dt;
    if (!group.current) return;
    const t = Math.min(1, age.current / 0.55);
    group.current.children.forEach((child, index) => {
      const wobble = (index - 1) * 0.18;
      child.position.set(
        from.x + (to.x - from.x) * t + wobble * (1 - t),
        0.25 + Math.sin(t * Math.PI) * 0.35,
        from.z + (to.z - from.z) * t,
      );
    });
  });
  return (
    <group ref={group}>
      {[0, 1, 2].map((index) => (
        <mesh key={index} position={[from.x, 0.25, from.z]}>
          <dodecahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial color="#7FE7F2" emissive="#5FD3DC" emissiveIntensity={0.7} />
        </mesh>
      ))}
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
      <mesh ref={ring} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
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
      dummy.position.set(node.x, 0.05, node.z);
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
    <mesh position={[origin.x, 0.06, origin.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[Math.max(0.1, radius - 0.18), radius, 32]} />
      <meshBasicMaterial color={PALETTE.scanPulse} transparent opacity={0.7 * (1 - t * 0.35)} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function StonecrestEdgeScene({
  nodes,
  avatar,
  avatarYaw,
  companion,
  companionYaw,
  companionIsDodo,
  pickaxeTier,
  swing,
  hitstop,
  shatterNode,
  magnetFrom,
  pickupRadiusBonus,
  scanning,
  scanOrigin,
  scanAge,
  revealedGeodes,
  nodeStrikes,
  depleted,
  toolTier,
  onGround,
  onNode,
  onCompanion,
}: SceneProps) {
  return (
    <>
      <color attach="background" args={[PALETTE.fog]} />
      <fog attach="fog" args={[PALETTE.fog, PALETTE.fogNear, PALETTE.fogFar]} />
      <hemisphereLight args={[PALETTE.hemiSky, PALETTE.hemiGround, PALETTE.hemiIntensity]} />
      <directionalLight
        color={PALETTE.sun}
        intensity={PALETTE.sunIntensity}
        position={PALETTE.sunPosition}
      />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, 0]}
        onPointerDown={(event) => {
          event.stopPropagation();
          onGround({ x: event.point.x, z: event.point.z });
        }}
      >
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <InstancedTiles />
      <mesh position={[11, 0.02, -6]} rotation={[-Math.PI / 2, 0, 0.4]}>
        <planeGeometry args={[3.2, 18]} />
        <meshStandardMaterial color={PALETTE.stream} roughness={0.35} metalness={0.08} />
      </mesh>
      <InstancedProps />

      {nodes.map((node) => (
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
      ))}

      <ExplorerAvatar position={avatar} yaw={avatarYaw} />
      <Pickaxe position={avatar} yaw={avatarYaw} swing={swing} hitstop={hitstop} tier={pickaxeTier} />
      <PickupRing position={avatar} bonus={pickupRadiusBonus} />
      {magnetFrom && <MagnetPull from={magnetFrom} to={avatar} />}
      <BlobShadow x={avatar.x} z={avatar.z} />
      <DodoActor
        position={companion}
        yaw={companionYaw}
        enabled={companionIsDodo}
        onCompanion={onCompanion}
      />
      <BlobShadow x={companion.x} z={companion.z} />
      <OverseerGuide avatar={avatar} />
      <ScanRings nodes={nodes} scanning={scanning} toolTier={toolTier} />
      <ScanPulse origin={scanOrigin} age={scanAge} active={scanning} />
    </>
  );
}
