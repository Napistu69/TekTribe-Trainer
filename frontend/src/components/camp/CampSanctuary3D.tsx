import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cloneGltfScene, loadOptionalGLB } from '../../world/useGLB';
import { campCreatureLook, type CampCreatureLook } from './campCreatureCatalog';
import {
  buildEmberHearthClearing,
  CAMP_CARE_EMERALD,
  CAMP_CARE_GOLD,
  CAMP_GOLD,
  disposeObject3D,
} from './campEmberHearth';
import {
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

function makeStandard(color: string, extras?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.74, metalness: 0.04, ...extras });
}

function buildProceduralCreature(look: CampCreatureLook): THREE.Group {
  const group = new THREE.Group();
  const body = makeStandard(look.body);
  const belly = makeStandard(look.belly);
  const accent = makeStandard(look.accent, { emissive: look.accent, emissiveIntensity: 0.28 });

  if (look.plan === 'dodo') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), body);
    torso.position.set(0, 0.38, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), belly);
    head.position.set(0, 0.62, 0.16);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), accent);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.6, 0.32);
    group.add(torso, head, beak);
    return group;
  }

  if (look.plan === 'flyer') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), body);
    torso.position.y = 0.55;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.22), accent);
    wingL.position.set(-0.32, 0.58, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.32;
    group.add(torso, wingL, wingR);
    return group;
  }

  if (look.plan === 'parasaur') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 3, 6), body);
    torso.position.set(0, 0.72, 0.15);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), belly);
    head.position.set(0, 1.18, 0.72);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 6), accent);
    crest.position.set(0, 1.55, 0.42);
    crest.rotation.x = 0.4;
    group.add(torso, head, crest);
    return group;
  }

  if (look.plan === 'ankylo') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), body);
    torso.scale.set(1.15, 0.62, 1.45);
    torso.position.y = 0.34;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.16), accent);
    plate.position.y = 0.56;
    group.add(torso, plate);
    return group;
  }

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 3, 6), body);
  torso.rotation.x = look.plan === 'quad' ? Math.PI / 2 : 0.15;
  torso.position.set(0, look.plan === 'quad' ? 0.42 : 0.62, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), belly);
  head.position.set(0, look.plan === 'quad' ? 0.58 : 1.05, look.plan === 'quad' ? 0.48 : 0.18);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.42, 2, 5), body);
  tail.rotation.x = Math.PI / 2.2;
  tail.position.set(0, look.plan === 'quad' ? 0.4 : 0.5, -0.48);
  group.add(torso, head, tail);
  if (look.plan === 'raptor' || look.plan === 'biped') {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), accent);
    crest.position.set(0, 1.22, 0.12);
    group.add(crest);
  }
  return group;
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
    to.clampWhenFinished = false;
  } else {
    to.setLoop(THREE.LoopRepeat, Infinity);
  }
  to.play();
  if (from && from !== to) to.crossFadeFrom(from, 0.18, false);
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

export default function CampSanctuary3D({
  companions,
  selectedUuid,
  activeSpecies,
  loading = false,
  carePulse = null,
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
  const [expanded, setExpanded] = useState(false);
  const [resetTick, setResetTick] = useState(0);
  const [useFallback, setUseFallback] = useState(() => typeof window !== 'undefined' && !canUseWebGL());

  companionsRef.current = companions;
  selectedRef.current = selectedUuid;
  activeRef.current = activeSpecies;
  careRef.current = carePulse;
  onSelectRef.current = onSelect;
  resetRef.current = resetTick;
  if (selectedUuid !== lastSelectedRef.current) {
    lastSelectedRef.current = selectedUuid;
    if (selectedUuid) followRef.current = true;
  }

  const selected = companions.find((item) => item.uuid === selectedUuid);
  const empty = companions.length === 0;

  useEffect(() => {
    if (useFallback) return;
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    const live: LiveActor[] = [];
    const motes: CareMote[] = [];
    const moteGroup = new THREE.Group();
    let lastCareSeq = careRef.current?.seq ?? 0;
    let lastReset = resetRef.current;
    let lastRosterKey = '';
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
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);
    renderer.domElement.className = 'camp-sanctuary-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    scene.add(new THREE.HemisphereLight(0x9bb4d4, 0x3a2c1c, 1.05));
    const rim = new THREE.DirectionalLight(0xffb070, 1.45);
    rim.position.set(-4.2, 3.4, 5.6);
    scene.add(rim);
    const moon = new THREE.DirectionalLight(0x9bb4d8, 0.62);
    moon.position.set(3.5, 6.2, -2.4);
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
      const phi = THREE.MathUtils.clamp(orbit.phi, 0.86, 1.34);
      const radius = THREE.MathUtils.clamp(orbit.radius, 5.4, 14.8);
      orbit.phi = phi;
      orbit.radius = radius;
      camera.position.set(
        orbit.target.x + Math.sin(orbit.theta) * Math.sin(phi) * radius,
        orbit.target.y + Math.cos(phi) * radius,
        orbit.target.z + Math.cos(orbit.theta) * Math.sin(phi) * radius,
      );
      camera.position.y = Math.max(1.85, camera.position.y);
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

    const pickCompanion = (event: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(live.map((actor) => actor.group), true);
      const hit = hits.find((item) => {
        let node: THREE.Object3D | null = item.object;
        while (node) {
          if (typeof node.userData.campUuid === 'string') return true;
          node = node.parent;
        }
        return false;
      });
      if (!hit) return null;
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        if (typeof node.userData.campUuid === 'string') return node.userData.campUuid as string;
        node = node.parent;
      }
      return null;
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
      const uuid = pickCompanion(event);
      if (!uuid) return;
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

    const clearActors = () => {
      live.forEach((actor) => {
        actor.mixer?.stopAllAction();
        scene.remove(actor.group);
        disposeObject3D(actor.group);
      });
      live.length = 0;
    };

    const spawnActors = async () => {
      const roster = companionsRef.current;
      const key = `${activeRef.current ?? ''}|${roster.map((item) => item.uuid).join(',')}`;
      if (key === lastRosterKey) return;
      lastRosterKey = key;
      clearActors();
      const sims = spawnCampActors(roster, activeRef.current);
      for (const sim of sims) {
        if (disposed) return;
        const look = campCreatureLook(sim.species);
        const group = new THREE.Group();
        group.userData.campUuid = sim.uuid;
        const body = new THREE.Group();
        group.add(body);
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(0.42, 16),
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
          if (disposed) return;
          if (gltf) {
            const cloned = cloneGltfScene(gltf);
            cloned.scale.setScalar(look.scale);
            body.add(cloned);
            const attached = attachMixer(cloned, look, gltf.animations);
            mixer = attached.mixer;
            actions = attached.actions;
          } else {
            body.add(buildProceduralCreature(look));
          }
        } else {
          body.add(buildProceduralCreature(look));
        }

        group.traverse((child) => {
          child.userData.campUuid = sim.uuid;
        });
        scene.add(group);
        live.push({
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
        });
      }
    };

    const clock = new THREE.Clock();
    const tick = () => {
      if (disposed) return;
      frame = window.requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      hearth.tick(elapsed);

      const rosterKey = `${activeRef.current ?? ''}|${companionsRef.current.map((item) => item.uuid).join(',')}`;
      if (rosterKey !== lastRosterKey) void spawnActors();

      if (resetRef.current !== lastReset) {
        lastReset = resetRef.current;
        orbit.theta = OVERVIEW.theta;
        orbit.phi = OVERVIEW.phi;
        orbit.radius = OVERVIEW.radius;
        desiredTarget.copy(OVERVIEW.target);
        orbit.target.copy(OVERVIEW.target);
        followRef.current = false;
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

      const selectedActor = followRef.current
        ? live.find((item) => item.sim.uuid === selectedRef.current)
        : undefined;
      if (selectedActor) {
        desiredTarget.set(selectedActor.sim.x, 0.95, selectedActor.sim.z);
        focusBlend = Math.min(1, focusBlend + dt * 1.8);
      } else {
        desiredTarget.copy(OVERVIEW.target);
        focusBlend = Math.max(0, focusBlend - dt * 1.4);
      }
      orbit.target.lerp(desiredTarget, Math.min(1, dt * 2.4));
      if (selectedActor) {
        orbit.radius += ((6.6 - orbit.radius) * Math.min(1, dt * 1.6)) * focusBlend;
      }

      live.forEach((actor) => {
        actor.sim = live.find((item) => item.sim.uuid === actor.sim.uuid)?.sim ?? actor.sim;
        actor.group.position.set(actor.sim.x, 0, actor.sim.z);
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
          if ((actor.sim.greetAge >= 0 || actor.sim.careAge >= 0) && greetName && actor.actions[greetName] && !actor.greetPlayed) {
            fadeClip(actor.actions, actor.currentClip, greetName, true);
            actor.currentClip = greetName;
            actor.greetPlayed = true;
          }
          if (actor.sim.greetAge < 0 && actor.sim.careAge < 0) {
            actor.greetPlayed = false;
            const desired = actor.sim.walking && actor.look.walk ? actor.look.walk : (actor.look.idle ?? actor.currentClip);
            if (desired && desired !== actor.currentClip && actor.actions[desired]) {
              fadeClip(actor.actions, actor.currentClip, desired, false);
              actor.currentClip = desired;
            }
          }
        } else {
          actor.gait += dt * (actor.sim.walking ? 7.2 : 2.1);
          const bob = actor.sim.walking ? Math.abs(Math.sin(actor.gait)) * 0.05 : Math.sin(elapsed * 2 + actor.gait) * 0.015;
          actor.body.position.y = hop + bob;
          actor.body.rotation.z = actor.sim.walking ? Math.sin(actor.gait) * 0.08 : 0;
        }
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
    };

    void spawnActors();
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
          {selected ? displayName(selected) : empty ? 'Hearth at rest' : 'Sanctuary roster'}
        </div>
        <button
          type="button"
          className="camp-sanctuary-btn"
          onClick={() => {
            followRef.current = false;
            setResetTick((value) => value + 1);
          }}
        >
          Reset View
        </button>
        <button type="button" className="camp-sanctuary-btn" onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Compact' : 'Expand'}
        </button>
      </div>
      {(empty || loading) && (
        <p className="camp-sanctuary-prompt">
          {loading ? 'Gathering companions by the hearth…' : 'The clearing is quiet. Raise a companion to share the fire.'}
        </p>
      )}
    </div>
  );
}
