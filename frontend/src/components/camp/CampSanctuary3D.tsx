import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cloneGltfScene, loadOptionalGLB } from '../../world/useGLB';
import { campCreatureLook, type CampCreatureLook } from './campCreatureCatalog';
import {
  attachBeaconRelic,
  buildEmberHearthClearing,
  CAMP_CARE_EMERALD,
  CAMP_CARE_GOLD,
  CAMP_GOLD,
  CAMP_RELIC_GLB,
  CAMP_RELIC_HEIGHT,
  disposeObject3D,
  dressCampPropGlbs,
} from './campEmberHearth';
import { plantOnSurface, plantRelicHover } from './campGltfPlant';
import { buildProceduralCreature } from './campProceduralCreature';
import { campPropSlot } from './campPropSlots';
import {
  CAMP_SHEPHERD_GUIDES,
  campShepherdById,
  shepherdCallout,
  type CampShepherdId,
} from './campShepherdGuides';
import { clearingElevation } from './campTerrain';
import { CAMP_CLEARING_RADIUS } from './campRoaming';
import {
  CAMP_MAX_VISIBLE,
  selectVisibleCampCompanions,
  spawnCampActors,
  tickCampRoaming,
  triggerCampCare,
  triggerCampGreeting,
  type CampActor,
  type CampCompanionSeed,
  type CampCarePulse,
} from './campRoaming';
import './campSanctuary.css';

export type { CampCarePulse };

export interface CampSanctuaryCompanion extends CampCompanionSeed {
  name?: string | null;
}

export interface CampSanctuary3DProps {
  companions: CampSanctuaryCompanion[];
  selectedUuid: string | null;
  activeSpecies: string | null;
  loading?: boolean;
  carePulse?: CampCarePulse | null;
  emptyPrompt?: string | null;
  onSelect?: (uuid: string) => void;
}

interface LiveActor {
  sim: CampActor;
  group: THREE.Group;
  body: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  currentClip: string;
  look: CampCreatureLook;
  ring: THREE.Mesh;
  gait: number;
  greetPlayed: boolean;
  flourishAge: number;
  flourishWait: number;
}

interface LiveShepherd {
  id: CampShepherdId;
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

interface CareMote {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

const OVERVIEW = {
  theta: 0.58,
  phi: 1.18,
  radius: 9.6,
  target: new THREE.Vector3(0, 0.85, 0.15),
};

function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function displayName(companion: CampSanctuaryCompanion | undefined): string {
  if (!companion) return 'Ember-Hearth Clearing';
  const raw = companion.name?.trim() || companion.species;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function fadeClip(
  actions: Record<string, THREE.AnimationAction>,
  fromName: string,
  toName: string,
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
  if (from && from !== to) to.crossFadeFrom(from, 0.18, false);
}

function clipStillPlaying(action: THREE.AnimationAction | undefined): boolean {
  if (!action) return false;
  const duration = action.getClip().duration;
  return action.isRunning() && action.time < duration - 0.04;
}

function dressCampCreature(root: THREE.Object3D, bloomOff: boolean): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (!bloomOff) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((entry) => {
      const standard = entry as THREE.MeshStandardMaterial;
      if (!standard?.isMeshStandardMaterial) return;
      standard.emissive.set('#000000');
      standard.emissiveIntensity = 0;
      standard.toneMapped = true;
    });
  });
}

function attachMixer(scene: THREE.Object3D, look: CampCreatureLook, clips: THREE.AnimationClip[]): {
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
} {
  const mixer = new THREE.AnimationMixer(scene);
  const actions: Record<string, THREE.AnimationAction> = {};
  const names = [look.idle, look.walk, look.greet].filter((name): name is string => Boolean(name));
  for (const name of names) {
    const clip = clips.find((item) => item.name === name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (name === look.greet) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[name] = action;
  }
  if (look.idle && actions[look.idle]) actions[look.idle].play();
  else if (clips[0]) {
    const action = mixer.clipAction(clips[0]);
    action.play();
    actions[clips[0].name] = action;
  }
  return { mixer, actions };
}

function readUserData(object: THREE.Object3D, key: string): string | null {
  let node: THREE.Object3D | null = object;
  while (node) {
    const value = node.userData[key];
    if (typeof value === 'string') return value;
    node = node.parent;
  }
  return null;
}

export default function CampSanctuary3D({
  companions,
  selectedUuid,
  activeSpecies,
  loading = false,
  carePulse = null,
  emptyPrompt = null,
  onSelect,
}: CampSanctuary3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const companionsRef = useRef(companions);
  const selectedRef = useRef(selectedUuid);
  const activeRef = useRef(activeSpecies);
  const careRef = useRef(carePulse);
  const onSelectRef = useRef(onSelect);
  const resetRef = useRef(0);
  const followRef = useRef(Boolean(selectedUuid));
  const lastSelectedRef = useRef(selectedUuid);
  const shepherdFocusRef = useRef<CampShepherdId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [resetTick, setResetTick] = useState(0);
  const [shepherdFocus, setShepherdFocus] = useState<CampShepherdId | null>(null);
  const [useFallback, setUseFallback] = useState(() => typeof window !== 'undefined' && !canUseWebGL());

  companionsRef.current = companions;
  selectedRef.current = selectedUuid;
  activeRef.current = activeSpecies;
  careRef.current = carePulse;
  onSelectRef.current = onSelect;
  resetRef.current = resetTick;
  shepherdFocusRef.current = shepherdFocus;

  useEffect(() => {
    if (selectedUuid !== lastSelectedRef.current) {
      lastSelectedRef.current = selectedUuid;
      if (selectedUuid) {
        followRef.current = true;
        shepherdFocusRef.current = null;
        setShepherdFocus(null);
      }
    }
  }, [selectedUuid]);

  const selected = companions.find((item) => item.uuid === selectedUuid);
  const empty = companions.length === 0;
  const callout = shepherdFocus ? shepherdCallout(shepherdFocus) : null;

  useEffect(() => {
    if (useFallback) return;
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    const live: LiveActor[] = [];
    const shepherds: LiveShepherd[] = [];
    const motes: CareMote[] = [];
    const moteGroup = new THREE.Group();
    let lastCareSeq = careRef.current?.seq ?? 0;
    let lastReset = resetRef.current;
    let lastRosterKey = '';
    let syncingActors = false;
    let pendingActorSync = false;
    let focusBlend = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setUseFallback(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#16101c');
    scene.fog = new THREE.FogExp2('#1a1424', 0.038);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    renderer.setClearColor(0x16101c, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    renderer.domElement.className = 'camp-sanctuary-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    scene.add(new THREE.HemisphereLight(0x9bb4d4, 0x4a3828, 1.22));
    const rim = new THREE.DirectionalLight(0xffc090, 0.78);
    rim.position.set(-4.2, 3.4, 5.6);
    rim.castShadow = true;
    rim.shadow.mapSize.set(1024, 1024);
    rim.shadow.camera.near = 0.8;
    rim.shadow.camera.far = 22;
    rim.shadow.camera.left = -9;
    rim.shadow.camera.right = 9;
    rim.shadow.camera.top = 9;
    rim.shadow.camera.bottom = -9;
    rim.shadow.bias = -0.0007;
    scene.add(rim);
    const moon = new THREE.DirectionalLight(0x9bb4d8, 0.84);
    moon.position.set(3.5, 6.2, -2.4);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.near = 0.8;
    moon.shadow.camera.far = 24;
    moon.shadow.camera.left = -10;
    moon.shadow.camera.right = 10;
    moon.shadow.camera.top = 10;
    moon.shadow.camera.bottom = -10;
    moon.shadow.bias = -0.0008;
    scene.add(moon);

    const hearth = buildEmberHearthClearing(scene);
    scene.add(moteGroup);

    const orbit = {
      theta: OVERVIEW.theta,
      phi: OVERVIEW.phi,
      radius: OVERVIEW.radius,
      target: OVERVIEW.target.clone(),
    };
    const desiredTarget = OVERVIEW.target.clone();

    const applyCamera = () => {
      const shepherdClose = Boolean(shepherdFocusRef.current);
      const phi = THREE.MathUtils.clamp(orbit.phi, shepherdClose ? 0.72 : 0.86, 1.34);
      const radius = THREE.MathUtils.clamp(orbit.radius, shepherdClose ? 1.55 : 5.4, 14.8);
      orbit.phi = phi;
      orbit.radius = radius;
      camera.position.set(
        orbit.target.x + Math.sin(orbit.theta) * Math.sin(phi) * radius,
        orbit.target.y + Math.cos(phi) * radius,
        orbit.target.z + Math.cos(orbit.theta) * Math.sin(phi) * radius,
      );
      camera.position.y = Math.max(shepherdClose ? 0.72 : 1.85, camera.position.y);
      camera.lookAt(orbit.target);
    };
    applyCamera();

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const pointer = {
      dragging: false,
      moved: false,
      lastX: 0,
      lastY: 0,
      pinch: 0,
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const setPointerFromEvent = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
    };

    const pickShepherd = (event: PointerEvent): CampShepherdId | null => {
      setPointerFromEvent(event);
      const hits = raycaster.intersectObjects(shepherds.map((item) => item.root), true);
      for (const hit of hits) {
        const id = readUserData(hit.object, 'campShepherd');
        if (id === 'feathered-shepherd' || id === 'furry-shepherd') return id;
      }
      return null;
    };

    const pickCompanion = (event: PointerEvent): string | null => {
      setPointerFromEvent(event);
      const hits = raycaster.intersectObjects(live.map((actor) => actor.group), true);
      const hit = hits.find((item) => Boolean(readUserData(item.object, 'campUuid')));
      if (!hit) return null;
      return readUserData(hit.object, 'campUuid');
    };

    const onPointerDown = (event: PointerEvent) => {
      pointer.dragging = true;
      pointer.moved = false;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pointer.dragging) return;
      const dx = event.clientX - pointer.lastX;
      const dy = event.clientY - pointer.lastY;
      if (Math.hypot(dx, dy) > 3) pointer.moved = true;
      orbit.theta -= dx * 0.008;
      orbit.phi -= dy * 0.006;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
    };
    const onPointerUp = (event: PointerEvent) => {
      pointer.dragging = false;
      try {
        renderer.domElement.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer may already be released.
      }
      if (pointer.moved) return;
      const shepherdId = pickShepherd(event);
      if (shepherdId) {
        followRef.current = false;
        shepherdFocusRef.current = shepherdId;
        setShepherdFocus(shepherdId);
        return;
      }
      const uuid = pickCompanion(event);
      if (!uuid) return;
      shepherdFocusRef.current = null;
      setShepherdFocus(null);
      const actor = live.find((item) => item.sim.uuid === uuid);
      if (actor) {
        triggerCampGreeting(live.map((item) => item.sim), uuid);
        actor.greetPlayed = false;
      }
      followRef.current = true;
      onSelectRef.current?.(uuid);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      orbit.radius += event.deltaY * 0.012;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const dx = event.touches[0].clientX - event.touches[1].clientX;
      const dy = event.touches[0].clientY - event.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pointer.pinch > 0) orbit.radius += (pointer.pinch - dist) * 0.02;
      pointer.pinch = dist;
    };
    const onTouchEnd = () => {
      pointer.pinch = 0;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('touchmove', onTouchMove, { passive: true });
    renderer.domElement.addEventListener('touchend', onTouchEnd);

    const clearMotes = () => {
      motes.forEach((mote) => {
        moteGroup.remove(mote.mesh);
        mote.mesh.geometry.dispose();
        mote.material.dispose();
      });
      motes.length = 0;
    };

    const spawnCareMotes = (actor: LiveActor) => {
      for (let i = 0; i < 16; i += 1) {
        const material = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? CAMP_CARE_GOLD : CAMP_CARE_EMERALD,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), material);
        mesh.position.set(actor.sim.x, 0.45, actor.sim.z);
        moteGroup.add(mesh);
        motes.push({
          mesh,
          material,
          vx: (Math.random() - 0.5) * 0.7,
          vy: 0.55 + Math.random() * 0.55,
          vz: (Math.random() - 0.5) * 0.7,
          age: 0,
          life: 0.9 + Math.random() * 0.4,
        });
      }
    };

    const disposeLiveActor = (actor: LiveActor) => {
      actor.mixer?.stopAllAction();
      scene.remove(actor.group);
      disposeObject3D(actor.group);
    };

    const clearActors = () => {
      live.forEach(disposeLiveActor);
      live.length = 0;
    };

    const buildLiveActor = async (sim: CampActor): Promise<LiveActor | null> => {
      const look = campCreatureLook(sim.species);
      const group = new THREE.Group();
      group.userData.campUuid = sim.uuid;
      const body = new THREE.Group();
      group.add(body);
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(
          look.plan === 'parasaur' || look.plan === 'trike' || look.plan === 'spino'
            ? 0.78
            : look.plan === 'carno' || look.plan === 'allo'
              ? 0.74
              : look.plan === 'dilo' || look.plan === 'mantis'
                ? 0.62
                : look.plan === 'ptera' || look.plan === 'argent'
                  ? 0.58
                  : 0.42,
          16,
        ),
        new THREE.MeshBasicMaterial({ color: '#120c08', transparent: true, opacity: 0.38, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.03;
      group.add(shadow);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.66, 28),
        new THREE.MeshBasicMaterial({
          color: CAMP_GOLD,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      group.add(ring);

      let mixer: THREE.AnimationMixer | null = null;
      let actions: Record<string, THREE.AnimationAction> = {};
      if (look.glb) {
        const gltf = await loadOptionalGLB(look.glb);
        if (disposed) {
          disposeObject3D(group);
          return null;
        }
        if (gltf) {
          const cloned = cloneGltfScene(gltf);
          cloned.scale.setScalar(look.scale);
          cloned.rotation.y = look.yawOffset;
          plantOnSurface(cloned, look.hoverY);
          dressCampCreature(cloned, true);
          body.add(cloned);
          const attached = attachMixer(cloned, look, gltf.animations);
          mixer = attached.mixer;
          actions = attached.actions;
        } else {
          const fallback = buildProceduralCreature(look);
          fallback.scale.setScalar(look.scale);
          plantOnSurface(fallback, 0);
          dressCampCreature(fallback, false);
          body.add(fallback);
        }
      } else {
        const fallback = buildProceduralCreature(look);
        fallback.scale.setScalar(look.scale);
        plantOnSurface(fallback, 0);
        dressCampCreature(fallback, false);
        body.add(fallback);
      }

      group.traverse((child) => {
        child.userData.campUuid = sim.uuid;
      });
      return {
        sim,
        group,
        body,
        mixer,
        actions,
        currentClip: look.idle ?? '',
        look,
        ring,
        gait: Math.random() * 4,
        greetPlayed: true,
        flourishAge: -1,
        flourishWait: 5.5 + Math.random() * 6.5,
      };
    };

    const syncActors = async () => {
      if (syncingActors) {
        pendingActorSync = true;
        return;
      }
      syncingActors = true;
      try {
        do {
          pendingActorSync = false;
          const roster = selectVisibleCampCompanions(companionsRef.current, activeRef.current);
          const key = `${activeRef.current ?? ''}:${roster.map((item) => item.uuid).join(',')}`;
          lastRosterKey = key;
          const desired = new Set(roster.map((item) => item.uuid));

          for (let index = live.length - 1; index >= 0; index -= 1) {
            const actor = live[index];
            if (desired.has(actor.sim.uuid)) continue;
            disposeLiveActor(actor);
            live.splice(index, 1);
          }
          while (live.length > CAMP_MAX_VISIBLE) {
            const extra = live.pop();
            if (extra) disposeLiveActor(extra);
          }

          const present = new Set(live.map((actor) => actor.sim.uuid));
          const missing = roster.filter((item) => !present.has(item.uuid));
          if (missing.length === 0) continue;

          const sims = spawnCampActors(roster, activeRef.current);
          for (const companion of missing) {
            if (disposed) return;
            if (live.length >= CAMP_MAX_VISIBLE) break;
            if (!roster.some((item) => item.uuid === companion.uuid)) continue;
            if (live.some((actor) => actor.sim.uuid === companion.uuid)) continue;
            const sim = sims.find((item) => item.uuid === companion.uuid);
            if (!sim) continue;
            const actor = await buildLiveActor(sim);
            if (!actor) return;
            const stillVisible = selectVisibleCampCompanions(companionsRef.current, activeRef.current);
            if (disposed || !stillVisible.some((item) => item.uuid === sim.uuid) || live.length >= CAMP_MAX_VISIBLE) {
              disposeLiveActor(actor);
              continue;
            }
            if (live.some((item) => item.sim.uuid === sim.uuid)) {
              disposeLiveActor(actor);
              continue;
            }
            scene.add(actor.group);
            live.push(actor);
          }
        } while (pendingActorSync && !disposed);
      } finally {
        syncingActors = false;
      }
    };

    const plantGuides = async () => {
      await dressCampPropGlbs(hearth);
      if (disposed) return;
      const relicGltf = await loadOptionalGLB(CAMP_RELIC_GLB);
      if (disposed) return;
      if (relicGltf) {
        const relic = cloneGltfScene(relicGltf);
        plantRelicHover(relic, 0, CAMP_RELIC_HEIGHT);
        relic.traverse((child) => {
          child.userData.campRelic = 'ae-relic-v02';
        });
        relic.rotation.set(0, 0, 0);
        attachBeaconRelic(hearth, relic);
      }

      for (const guide of CAMP_SHEPHERD_GUIDES) {
        const perch = hearth.perches[guide.perchSlotId];
        const slot = campPropSlot(guide.perchSlotId);
        if (!perch || !slot) continue;
        const holder = new THREE.Group();
        holder.name = guide.id;
        holder.userData.campShepherd = guide.id;
        const gltf = await loadOptionalGLB(guide.glb);
        if (disposed) return;
        let mixer: THREE.AnimationMixer | null = null;
        if (gltf) {
          const cloned = cloneGltfScene(gltf);
          plantOnSurface(cloned, 0, guide.targetHeight);
          holder.add(cloned);
          const clip = gltf.animations.find((item) => item.name === guide.idleClip) ?? gltf.animations[0];
          if (clip) {
            mixer = new THREE.AnimationMixer(cloned);
            const action = mixer.clipAction(clip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            action.play();
            action.time = guide.idlePhase;
          }
        }
        holder.position.set(0, slot.surfaceY, 0);
        holder.traverse((child) => {
          child.userData.campShepherd = guide.id;
        });
        perch.root.add(holder);
        shepherds.push({ id: guide.id, root: holder, mixer });
      }
      renderer.domElement.dataset.campReady = '1';
    };

    const projectShepherd = (id: CampShepherdId) => {
      const liveGuide = shepherds.find((item) => item.id === id);
      if (!liveGuide) return;
      const world = new THREE.Vector3();
      liveGuide.root.getWorldPosition(world);
      world.y += 0.28;
      world.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      const sx = ((world.x + 1) / 2) * rect.width;
      const sy = ((-world.y + 1) / 2) * rect.height;
      renderer.domElement.dataset[id === 'feathered-shepherd' ? 'shepherdFeathered' : 'shepherdFurry'] = `${sx.toFixed(1)},${sy.toFixed(1)}`;
    };

    const clock = new THREE.Clock();
    const tick = () => {
      if (disposed) return;
      frame = window.requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      hearth.tick(elapsed);

      const visibleRoster = selectVisibleCampCompanions(companionsRef.current, activeRef.current);
      const rosterKey = `${activeRef.current ?? ''}:${visibleRoster.map((item) => item.uuid).join(',')}`;
      if (rosterKey !== lastRosterKey) void syncActors();

      if (resetRef.current !== lastReset) {
        lastReset = resetRef.current;
        orbit.theta = OVERVIEW.theta;
        orbit.phi = OVERVIEW.phi;
        orbit.radius = OVERVIEW.radius;
        desiredTarget.copy(OVERVIEW.target);
        orbit.target.copy(OVERVIEW.target);
        followRef.current = false;
        shepherdFocusRef.current = null;
        focusBlend = 0;
      }

      const care = careRef.current;
      if (care && care.seq !== lastCareSeq) {
        lastCareSeq = care.seq;
        triggerCampCare(live.map((item) => item.sim), care.uuid);
        const actor = live.find((item) => item.sim.uuid === care.uuid);
        if (actor) spawnCareMotes(actor);
      }

      tickCampRoaming(live.map((item) => item.sim), dt);

      const focusedGuide = campShepherdById(shepherdFocusRef.current);
      const focusedPerch = focusedGuide ? hearth.perches[focusedGuide.perchSlotId] : undefined;
      const selectedActor = followRef.current
        ? live.find((item) => item.sim.uuid === selectedRef.current)
        : undefined;
      if (focusedPerch) {
        desiredTarget.copy(focusedPerch.focus);
        const viewTheta = Math.atan2(-focusedPerch.root.position.x, -focusedPerch.root.position.z) + 0.22;
        orbit.theta += (viewTheta - orbit.theta) * Math.min(1, dt * 2.2);
        focusBlend = Math.min(1, focusBlend + dt * 1.8);
      } else if (selectedActor) {
        desiredTarget.set(
          selectedActor.sim.x,
          clearingElevation(selectedActor.sim.x, selectedActor.sim.z, CAMP_CLEARING_RADIUS)
            + (selectedActor.look.plan === 'rex' || selectedActor.look.plan === 'spino'
            ? 1.28
            : selectedActor.look.plan === 'stego' || selectedActor.look.plan === 'trike'
              ? 1.12
            : selectedActor.look.plan === 'parasaur'
              ? 1.08
              : selectedActor.look.plan === 'carno' || selectedActor.look.plan === 'allo'
                ? 1.18
                : selectedActor.look.plan === 'argent'
                  ? 1.42
                  : selectedActor.look.plan === 'ptera'
                    ? 1.28
                    : selectedActor.look.plan === 'dilo' || selectedActor.look.plan === 'mantis'
                      ? 1.02
                      : 0.95),
          selectedActor.sim.z,
        );
        focusBlend = Math.min(1, focusBlend + dt * 1.8);
      } else {
        desiredTarget.copy(OVERVIEW.target);
        focusBlend = Math.max(0, focusBlend - dt * 1.4);
      }
      orbit.target.lerp(desiredTarget, Math.min(1, dt * 2.4));
      if (focusedPerch) {
        orbit.radius += ((1.72 - orbit.radius) * Math.min(1, dt * 2.1)) * focusBlend;
        orbit.phi += ((1.18 - orbit.phi) * Math.min(1, dt * 1.6)) * focusBlend;
      } else if (selectedActor) {
        const focusRadius = selectedActor.look.plan === 'rex' || selectedActor.look.plan === 'spino'
          ? 5.55
          : selectedActor.look.plan === 'stego' || selectedActor.look.plan === 'trike'
            ? 5.15
            : selectedActor.look.plan === 'parasaur'
              ? 5.85
              : selectedActor.look.plan === 'carno' || selectedActor.look.plan === 'allo'
                ? 5.7
                : selectedActor.look.plan === 'ptera' || selectedActor.look.plan === 'argent'
                  ? 6.35
                  : selectedActor.look.plan === 'dilo' || selectedActor.look.plan === 'mantis'
                    ? 6.15
                    : 6.6;
        orbit.radius += ((focusRadius - orbit.radius) * Math.min(1, dt * 1.6)) * focusBlend;
      }

      live.forEach((actor) => {
        actor.sim = live.find((item) => item.sim.uuid === actor.sim.uuid)?.sim ?? actor.sim;
        const ground = clearingElevation(actor.sim.x, actor.sim.z, CAMP_CLEARING_RADIUS);
        actor.group.position.set(actor.sim.x, ground, actor.sim.z);
        actor.group.rotation.y = actor.sim.heading;
        const selectedNow = actor.sim.uuid === selectedRef.current;
        const ringMat = actor.ring.material as THREE.MeshBasicMaterial;
        ringMat.opacity += ((selectedNow ? 0.72 : 0) - ringMat.opacity) * Math.min(1, dt * 6);

        const hop = actor.sim.careAge >= 0
          ? Math.sin(Math.min(1, actor.sim.careAge / 0.55) * Math.PI) * 0.28
          : actor.sim.greetAge >= 0
            ? Math.sin(Math.min(1, actor.sim.greetAge / 0.45) * Math.PI) * 0.12
            : 0;
        actor.body.position.y = hop;

        if (actor.mixer) {
          actor.mixer.update(dt);
          const greetName = actor.look.greet;
          const greetAction = greetName ? actor.actions[greetName] : undefined;
          if ((actor.sim.greetAge >= 0 || actor.sim.careAge >= 0) && greetName && greetAction && !actor.greetPlayed) {
            fadeClip(actor.actions, actor.currentClip, greetName, true);
            actor.currentClip = greetName;
            actor.greetPlayed = true;
            actor.flourishAge = -1;
          }
          const greeting = actor.sim.greetAge >= 0 || actor.sim.careAge >= 0;
          if (!greeting) {
            actor.greetPlayed = false;
            const holdingGreet = Boolean(greetName && actor.currentClip === greetName && clipStillPlaying(greetAction));
            if (holdingGreet) {
              actor.flourishAge = Math.max(actor.flourishAge, 0);
            } else if (
              (
                actor.look.plan === 'parasaur'
                || actor.look.plan === 'dilo'
                || actor.look.plan === 'carno'
                || actor.look.plan === 'trike'
                || actor.look.plan === 'ptera'
                || actor.look.plan === 'mantis'
                || actor.look.plan === 'allo'
                || actor.look.plan === 'argent'
                || actor.look.plan === 'spino'
              )
              && greetName
              && greetAction
              && !actor.sim.walking
            ) {
              if (actor.flourishAge >= 0) {
                actor.flourishAge += dt;
                const flourishHold = actor.look.plan === 'dilo' ? 2.2 : 2.15;
                if (!clipStillPlaying(greetAction) || actor.flourishAge > flourishHold) {
                  actor.flourishAge = -1;
                  actor.flourishWait = 7.5 + Math.random() * 6;
                }
              } else {
                actor.flourishWait -= dt;
                if (actor.flourishWait <= 0) {
                  fadeClip(actor.actions, actor.currentClip, greetName, true);
                  actor.currentClip = greetName;
                  actor.flourishAge = 0;
                }
              }
            } else if (actor.flourishAge >= 0) {
              actor.flourishAge = -1;
            }
            if (actor.flourishAge < 0 && !holdingGreet) {
              const desired = actor.sim.walking && actor.look.walk ? actor.look.walk : (actor.look.idle ?? actor.currentClip);
              if (desired && desired !== actor.currentClip && actor.actions[desired]) {
                fadeClip(actor.actions, actor.currentClip, desired, false);
                actor.currentClip = desired;
              }
            }
          }
        } else {
          actor.gait += dt * (actor.sim.walking ? 7.2 : 2.1);
          const bob = actor.sim.walking ? Math.abs(Math.sin(actor.gait)) * 0.05 : Math.sin(elapsed * 2 + actor.gait) * 0.015;
          actor.body.position.y = hop + bob;
          actor.body.rotation.z = actor.sim.walking ? Math.sin(actor.gait) * 0.08 : 0;
        }
      });

      shepherds.forEach((guide) => {
        guide.mixer?.update(dt);
      });

      for (let i = motes.length - 1; i >= 0; i -= 1) {
        const mote = motes[i];
        mote.age += dt;
        mote.mesh.position.x += mote.vx * dt;
        mote.mesh.position.y += mote.vy * dt;
        mote.mesh.position.z += mote.vz * dt;
        mote.material.opacity = Math.max(0, 1 - mote.age / mote.life);
        if (mote.age >= mote.life) {
          moteGroup.remove(mote.mesh);
          mote.mesh.geometry.dispose();
          mote.material.dispose();
          motes.splice(i, 1);
        }
      }

      applyCamera();
      renderer.render(scene, camera);
      projectShepherd('feathered-shepherd');
      projectShepherd('furry-shepherd');
    };

    void syncActors();
    void plantGuides();
    frame = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('touchmove', onTouchMove);
      renderer.domElement.removeEventListener('touchend', onTouchEnd);
      clearActors();
      shepherds.forEach((guide) => {
        guide.mixer?.stopAllAction();
      });
      shepherds.length = 0;
      clearMotes();
      disposeObject3D(hearth.root);
      scene.remove(hearth.root);
      scene.remove(moteGroup);
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
    };
  }, [useFallback]);

  if (useFallback) {
    return (
      <div className={`camp-sanctuary-shell${expanded ? ' is-expanded' : ''}`}>
        <div className="camp-sanctuary-fallback">
          <strong>Ember-Hearth Clearing</strong>
          <span>The sanctuary view needs WebGL. Companion cards below still work.</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`camp-sanctuary-shell${expanded ? ' is-expanded' : ''}`}>
      <div ref={hostRef} className="camp-sanctuary-canvas" />
      <div className="camp-sanctuary-overlay">
        <div className="camp-sanctuary-pill">
          {callout
            ? callout.title
            : selected
              ? displayName(selected)
              : empty
                ? (emptyPrompt ? '0 in habitat' : 'Hearth at rest')
                : 'Sanctuary roster'}
        </div>
        <button
          type="button"
          className="camp-sanctuary-btn"
          onClick={() => {
            followRef.current = false;
            shepherdFocusRef.current = null;
            setShepherdFocus(null);
            setResetTick((value) => value + 1);
          }}
        >
          Reset View
        </button>
        <button type="button" className="camp-sanctuary-btn" onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Compact' : 'Expand'}
        </button>
      </div>
      {callout && (
        <div className="camp-sanctuary-callout" data-camp-shepherd-callout={shepherdFocus ?? ''}>
          <strong>{callout.title}</strong>
          <span>{callout.flavor}</span>
        </div>
      )}
      {(empty || loading) && !callout && (
        <p className="camp-sanctuary-prompt">
          {loading
            ? 'Gathering companions by the hearth…'
            : (emptyPrompt || 'The clearing is quiet. Raise a companion to share the fire.')}
        </p>
      )}
    </div>
  );
}
