import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { WorldCanvas } from '../world/WorldCanvas';
import { harvestImpactY, type HarvestBurst } from '../world/HarvestFx';
import {
  TERRAIN_OBSTACLES,
  applyAxes,
  distance,
  facingYaw,
  nodeObstacles,
  stepToward,
} from '../world/controls';
import {
  FP_HARVEST_RANGE,
  FP_SPRINT_SPEED,
  FP_WALK_SPEED,
  NODE_PROMPT_NAME,
  avatarYawToLookYaw,
  cameraRelativeAxes,
} from '../world/cameraMode';
import { pickOverseerScanLine, type OverseerScanBucket } from '../world/overseerScanLines';
import {
  EXPECTED_YIELD_MIN,
  TIER_FEEL,
  TIER_TOO_LOW,
  TOOL_RANK,
  effectivePickupRadiusM,
  harvestCompanionUuid,
  type FieldCompanion,
  type HarvestResult,
  type SonarResult,
  type ToolTier,
  type Vec2,
  type WorldNode,
  type WorldState,
} from '../world/types';
import { worldAudio } from '../world/worldAudio';
import { WorldHotbar } from '../world/WorldHotbar';
import { WorldCompanionSelector } from '../world/WorldCompanionSelector';
import {
  WORLD_FIELD_SPECIES,
  resolveWorldFieldSpecies,
  worldCompanionFollow,
  worldCompanionLook,
  type WorldFieldSpecies,
} from '../world/worldCompanionCatalog';
import {
  WorldRadialWheel,
  clampRadialCursor,
  pickRadialSlice,
  type RadialSliceId,
} from '../world/WorldRadialWheel';

const SCAN_MS = 8000;
const SCAN_RADIUS = 6;
const MIN_STRIKE_MS = 350;
const SONAR_BASE_RADIUS = 20;
const SONAR_COLLAR_RADIUS = 24;
const SONAR_BASE_REVEAL = 12;
const SONAR_COLLAR_REVEAL = 15;
const SONAR_ANIM_S = 2.05;
const COMPANION_SEND_LEASH_M = 8;
const COMPANION_SEND_ARRIVE_M = 1.35;
const COMPANION_SEND_DWELL_MS = 800;

const FIELD_CYCLE: FieldCompanion[] = [...WORLD_FIELD_SPECIES];
const TOOL_HOTKEYS: Record<string, ToolTier> = { '1': 'stone', '2': 'metal', '3': 'tek' };
const COMPANION_HOTKEYS: Record<string, FieldCompanion> = { '4': 'dodo', '5': 'parasaur', '6': 'ankylo' };

function ownsFieldSpecies(state: WorldState | null, species: FieldCompanion): boolean {
  if (!state) return species === 'dodo';
  if (species === 'dodo') return Boolean(state.field_companions?.dodo ?? true);
  if (species === 'parasaur') return Boolean(state.field_companions?.parasaur ?? true);
  return Boolean(state.field_companions?.[species]);
}

function ownedCompanionMap(state: WorldState | null): Record<WorldFieldSpecies, boolean> {
  return WORLD_FIELD_SPECIES.reduce((map, species) => {
    map[species] = ownsFieldSpecies(state, species);
    return map;
  }, {} as Record<WorldFieldSpecies, boolean>);
}

interface Toast {
  id: number;
  text: string;
}

declare global {
  interface Window {
    __tektribeWorld?: {
      drawCalls?: number;
      avatar?: Vec2;
      scanning?: boolean;
      lastHarvest?: HarvestResult | null;
      lastScanLine?: string | null;
      lastScanBucket?: OverseerScanBucket | null;
      moveTo?: (x: number, z: number) => void;
      scan?: () => void;
      harvestNode?: (nodeId: string) => void;
      equipTool?: (tier: ToolTier) => void;
      setCompanion?: (companion: FieldCompanion) => void;
      sonar?: () => void;
      lastTierCallout?: string | null;
      playSonar?: () => void;
      lastSonar?: SonarResult | null;
      fieldCompanion?: FieldCompanion;
      sonarActive?: boolean;
      cameraMode?: 'firstPerson';
      setLook?: (yaw: number, pitch: number) => void;
      teleport?: (x: number, z: number) => void;
      audio?: () => { worldActive: boolean; loops: string[]; activeSources: number; unlocked: boolean; muted: boolean };
      companion?: Vec2;
      fpTarget?: string | null;
      sendCompanion?: () => void;
      radialOpen?: boolean;
      lookPaused?: boolean;
    };
  }
}

function apiUrl(path: string): string {
  return `${import.meta.env.VITE_API_URL}${path}`;
}

export default function WorldView() {
  const navigate = useNavigate();
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const [state, setState] = useState<WorldState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<Vec2>({ x: 0, z: 0 });
  const [companion, setCompanion] = useState<Vec2>({ x: 2.4, z: 1.35 });
  const [companionYaw, setCompanionYaw] = useState(0);
  const [pendingNode, setPendingNode] = useState<WorldNode | null>(null);
  const [companionTarget, setCompanionTarget] = useState<Vec2 | null>(null);
  const [strikes, setStrikes] = useState<Record<string, number>>({});
  const [depleted, setDepleted] = useState<Set<string>>(new Set());
  const [swing, setSwing] = useState(0);
  const [hitstop, setHitstop] = useState(false);
  const [shatterNode, setShatterNode] = useState<string | null>(null);
  const [harvestBurst, setHarvestBurst] = useState<HarvestBurst | null>(null);
  const [magnetFrom, setMagnetFrom] = useState<Vec2 | null>(null);
  const [pickupCue, setPickupCue] = useState<string | null>(null);
  const [yieldFx, setYieldFx] = useState<{ text: string; burst: boolean } | null>(null);
  const [tierCallout, setTierCallout] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanOrigin, setScanOrigin] = useState<Vec2>({ x: 0, z: 0 });
  const [scanAge, setScanAge] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [companionWalking, setCompanionWalking] = useState(false);
  const [tailSlamSeq, setTailSlamSeq] = useState(0);
  const [actionSeq, setActionSeq] = useState(0);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [sonarActive, setSonarActive] = useState(false);
  const [sonarAge, setSonarAge] = useState(0);
  const [sonarOrigin, setSonarOrigin] = useState<Vec2>({ x: 2.4, z: 1.35 });
  const [sonarCooldown, setSonarCooldown] = useState(0);
  const companionPrev = useRef<Vec2>({ x: 2.4, z: 1.35 });
  const startSonarRef = useRef<() => void>(() => undefined);
  const [assisting, setAssisting] = useState(false);
  const [radialOpen, setRadialOpen] = useState(false);
  const [radialInteractive, setRadialInteractive] = useState(false);
  const [radialCursor, setRadialCursor] = useState({ x: 0, y: 0 });
  const [radialSlice, setRadialSlice] = useState<RadialSliceId | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [guideLine, setGuideLine] = useState<string | null>(null);
  const [keys, setKeys] = useState({ x: 0, z: 0 });
  const [stick, setStick] = useState({ x: 0, z: 0 });
  const [lookYaw, setLookYaw] = useState(() => avatarYawToLookYaw(0));
  const [lookPitch, setLookPitch] = useState(-0.08);
  const [sprinting, setSprinting] = useState(false);
  const [fpTarget, setFpTarget] = useState<WorldNode | null>(null);
  const [moving, setMoving] = useState(false);
  const harvestLock = useRef(false);
  const strikeTimer = useRef<number | null>(null);
  const harvestStarted = useRef<number>(0);
  const harvestBurstId = useRef(0);
  const companionSend = useRef<{
    nodeId: string;
    x: number;
    z: number;
    arrivedAt: number | null;
  } | null>(null);
  const depletedRef = useRef(depleted);
  const toastId = useRef(1);
  const avatarRef = useRef(avatar);
  const assistingRef = useRef(false);
  const scannedNodes = useRef(new Set<string>());
  const usedScanLines = useRef<Record<OverseerScanBucket, Set<string>>>({
    standard: new Set(),
    rare: new Set(),
    dodo: new Set(),
    ankylo: new Set(),
  });
  const guideTimer = useRef<number | null>(null);
  const respawnUntil = useRef<Record<string, number>>({});
  const lookYawRef = useRef(lookYaw);
  const sprintingRef = useRef(sprinting);
  const fpTargetRef = useRef(fpTarget);
  const beginHarvestRef = useRef<(node: WorldNode) => boolean>(() => false);
  const sendCompanionToTargetRef = useRef<() => void>(() => undefined);
  const executeRadialSliceRef = useRef<(slice: RadialSliceId | null) => void>(() => undefined);
  const radialOpenRef = useRef(false);
  const radialHeldRef = useRef(false);
  const radialCursorRef = useRef({ x: 0, y: 0 });
  const radialSliceRef = useRef<RadialSliceId | null>(null);
  avatarRef.current = avatar;
  assistingRef.current = assisting;
  depletedRef.current = depleted;
  lookYawRef.current = lookYaw;
  sprintingRef.current = sprinting;
  fpTargetRef.current = fpTarget;
  radialOpenRef.current = radialOpen;
  radialCursorRef.current = radialCursor;
  radialSliceRef.current = radialSlice;

  const obstacles = useMemo(() => {
    if (!state) return TERRAIN_OBSTACLES;
    return [...TERRAIN_OBSTACLES, ...nodeObstacles(state.nodes, depleted)];
  }, [depleted, state]);

  const pushToast = useCallback((text: string) => {
    const id = toastId.current;
    toastId.current += 1;
    setToasts((current) => [...current, { id, text }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 2800);
  }, []);

  const showGuideLine = useCallback((bucket: OverseerScanBucket) => {
    const line = pickOverseerScanLine(bucket, usedScanLines.current[bucket]);
    setGuideLine(line);
    if (window.__tektribeWorld) {
      window.__tektribeWorld.lastScanLine = line;
      window.__tektribeWorld.lastScanBucket = bucket;
    }
    if (guideTimer.current) window.clearTimeout(guideTimer.current);
    guideTimer.current = window.setTimeout(() => {
      setGuideLine(null);
      guideTimer.current = null;
    }, 2400);
  }, []);

  const refreshState = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(apiUrl('/api/world/state'), {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) {
        setLoadError('Could not load Stonecrest Edge.');
        return;
      }
      const data = (await response.json()) as WorldState;
      setState(data);
      setLoadError(null);
      const now = Date.now();
      data.nodes.forEach((node) => {
        if (node.respawn_in > 0) {
          respawnUntil.current[node.node_id] = now + node.respawn_in * 1000;
        } else {
          delete respawnUntil.current[node.node_id];
        }
      });
      setDepleted(new Set(data.nodes.filter((node) => node.respawn_in > 0).map((node) => node.node_id)));
      setRevealed((current) => {
        const next = new Set(current);
        data.nodes.forEach((node) => {
          if (node.buried && node.revealed) next.add(node.node_id);
          if (node.buried && !node.revealed) next.delete(node.node_id);
        });
        return next;
      });
      setSonarCooldown(data.sonar?.cooldown_remaining_s ?? data.parasaur_sonar?.cooldown_remaining_s ?? 0);
      setStrikes((current) => {
        const next = { ...current };
        data.nodes.forEach((node) => {
          if (node.respawn_in <= 0) delete next[node.node_id];
        });
        return next;
      });
    } catch {
      setLoadError('Could not load Stonecrest Edge.');
    }
  }, [sessionToken]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    worldAudio.enterWorld();
    return () => {
      worldAudio.stopAll();
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  const startScan = useCallback(() => {
    worldAudio.unlock();
    worldAudio.play('sfx_guide_scan_ping');
    setScanning(true);
    setScanOrigin({ ...avatarRef.current });
    setScanAge(0);
    setRevealed((current) => {
      const next = new Set(current);
      state?.nodes.forEach((node) => {
        if (node.type === 'mycelial_geode' && !node.buried && distance(avatarRef.current, node) <= SCAN_RADIUS) {
          next.add(node.node_id);
        }
      });
      return next;
    });
    const inRange = (state?.nodes ?? []).filter(
      (node) => node.respawn_in <= 0 && distance(avatarRef.current, node) <= SCAN_RADIUS,
    );
    const rareFind = inRange.some(
      (node) =>
        (node.type === 'stonecrest_crystal' || node.type === 'mycelial_geode')
        && !scannedNodes.current.has(node.node_id),
    );
    inRange.forEach((node) => scannedNodes.current.add(node.node_id));
    showGuideLine(rareFind ? 'rare' : 'standard');
  }, [showGuideLine, state]);

  const submitHarvest = useCallback(async (node: WorldNode, strikeCount: number, elapsed: number, dodoAssist: boolean) => {
    const companionUuid = state ? harvestCompanionUuid(state) : null;
    if (!sessionToken || !state || !companionUuid) return;
    harvestLock.current = true;
    try {
      const response = await fetch(apiUrl('/api/world/harvest'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zone_id: state.zone_id,
          node_id: node.node_id,
          companion_uuid: companionUuid,
          strikes: strikeCount,
          companion_assisting: dodoAssist,
          client_elapsed_ms: Math.round(elapsed),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = typeof body.detail === 'string' ? body.detail : 'Harvest failed';
        pushToast(detail);
        harvestLock.current = false;
        return;
      }
      const result = body as HarvestResult;
      setBalance({
        dust: result.dust_balance,
        shard: useEconomyStore.getState().shard,
        cuboid: useEconomyStore.getState().cuboid,
        ele: useEconomyStore.getState().ele,
      });
      const bits = [
        result.dust_gained > 0 ? `+${result.dust_gained} Dust` : null,
        (result.shards_gained ?? 0) > 0 ? `+${result.shards_gained} Shard` : null,
        ...result.materials.map((item) => `+${item.quantity} ${item.name}`),
        result.collar_bonus?.note ?? null,
        result.harness_bonus
          ? `${result.harness_bonus.note} (+${result.harness_bonus.amount})`
          : null,
      ].filter(Boolean);
      pushToast(bits.join(' · ') || 'Harvested');
      worldAudio.play('ui_reward_pickup');
      if ((result.tool_tier ?? state.tool_tier) === 'tek' && result.bonus_roll) {
        worldAudio.play('pick_tek_shatter_bonus');
      }
      setDepleted((current) => new Set(current).add(node.node_id));
      setShatterNode(node.node_id);
      if (companionSend.current?.nodeId === node.node_id) {
        companionSend.current = null;
        setCompanionTarget(null);
      }
      const pickupRadius = effectivePickupRadiusM(
        state.pickup_radius_bonus_m ?? 0,
        state.tek_magnet_m ?? 0,
      );
      const nodeDistance = distance(avatarRef.current, node);
      if (nodeDistance <= pickupRadius) {
        setMagnetFrom({ x: node.x, z: node.z });
        const cues = [
          (state.pickup_radius_bonus_m ?? 0) > 0 ? 'Satchel pull' : null,
          (state.tek_magnet_m ?? 0) > 0 ? 'Tek magnet' : null,
        ].filter(Boolean);
        if (cues.length > 0) {
          setPickupCue(cues.join(' · '));
          window.setTimeout(() => setPickupCue(null), 900);
        }
        window.setTimeout(() => setMagnetFrom(null), 700);
      }
      window.setTimeout(() => setShatterNode(null), 520);
      respawnUntil.current[node.node_id] = Date.now() + result.respawn_in * 1000;
      if (window.__tektribeWorld) window.__tektribeWorld.lastHarvest = result;
      if (dodoAssist) {
        showGuideLine('dodo');
      } else if ((state.active_field_companion ?? 'dodo') === 'ankylo') {
        showGuideLine('ankylo');
      }
      void refreshState();
    } catch {
      pushToast('Harvest failed');
    } finally {
      harvestLock.current = false;
      setAssisting(false);
      setPendingNode(null);
    }
  }, [pushToast, refreshState, sessionToken, setBalance, showGuideLine, state]);

  const beginHarvest = useCallback((node: WorldNode) => {
    if (!state || harvestLock.current) return false;
    if (node.respawn_in > 0 || depleted.has(node.node_id)) {
      pushToast('This node is still recovering');
      return false;
    }
    if (node.buried && !revealed.has(node.node_id) && !node.revealed) {
      pushToast('Buried vein—use Sonar.');
      return false;
    }
    if (TOOL_RANK[state.tool_tier] < TOOL_RANK[node.min_tool]) {
      worldAudio.play('pick_clink_blocked');
      setTierCallout(TIER_TOO_LOW);
      if (window.__tektribeWorld) window.__tektribeWorld.lastTierCallout = TIER_TOO_LOW;
      window.setTimeout(() => setTierCallout(null), 2600);
      return false;
    }
    setPendingNode(node);
    return true;
  }, [depleted, pushToast, revealed, state]);
  beginHarvestRef.current = beginHarvest;

  const sendCompanionToTarget = useCallback(() => {
    const node = fpTargetRef.current;
    if (!node) {
      pushToast('Aim at a node to send companion');
      return;
    }
    if (!beginHarvestRef.current(node)) return;
    companionSend.current = {
      nodeId: node.node_id,
      x: node.x,
      z: node.z,
      arrivedAt: null,
    };
    setCompanionTarget({ x: node.x, z: node.z });
    setAssisting(true);
    setActionSeq((current) => current + 1);
    if ((state?.active_field_companion ?? 'dodo') === 'ankylo') {
      setTailSlamSeq((current) => current + 1);
    }
  }, [pushToast, state?.active_field_companion]);
  sendCompanionToTargetRef.current = sendCompanionToTarget;

  const recallCompanion = useCallback(() => {
    companionSend.current = null;
    setCompanionTarget(null);
    setAssisting(false);
    pushToast('Companion recalled');
  }, [pushToast]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent, down: boolean) => {
      const key = event.key.toLowerCase();
      if (key === 'tab') {
        event.preventDefault();
        return;
      }
      if (key === 'shift') {
        setSprinting(down);
        return;
      }
      if (radialOpenRef.current && key !== 'c') {
        return;
      }
      if (key === 'e' && down) {
        startScan();
        return;
      }
      if (key === 'f' && down) {
        const node = fpTargetRef.current;
        if (node) beginHarvestRef.current(node);
        return;
      }
      if (key === 'q' && down) {
        if ((state?.active_field_companion ?? 'dodo') === 'parasaur') {
          startSonarRef.current();
        } else {
          startScan();
        }
        return;
      }
      if (key === 'r' && down && !event.repeat) {
        sendCompanionToTargetRef.current();
        return;
      }
      setKeys((current) => {
        const next = { ...current };
        if (key === 'a' || key === 'arrowleft') next.x = down ? -1 : current.x === -1 ? 0 : current.x;
        if (key === 'd' || key === 'arrowright') next.x = down ? 1 : current.x === 1 ? 0 : current.x;
        if (key === 'w' || key === 'arrowup') next.z = down ? -1 : current.z === -1 ? 0 : current.z;
        if (key === 's' || key === 'arrowdown') next.z = down ? 1 : current.z === 1 ? 0 : current.z;
        return next;
      });
    };
    const down = (event: KeyboardEvent) => onKey(event, true);
    const up = (event: KeyboardEvent) => onKey(event, false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [startScan, state?.active_field_companion]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setAvatar((current) => {
        let next = current;
        const axisX = keys.x + stick.x;
        const axisZ = keys.z + stick.z;
        if (axisX || axisZ) {
          const relative = cameraRelativeAxes(axisX, axisZ, lookYawRef.current);
          const speed = sprintingRef.current ? FP_SPRINT_SPEED : FP_WALK_SPEED;
          next = applyAxes(current, relative.x, relative.z, dt, obstacles, speed);
        }
        setMoving(next !== current);
        return next;
      });
      setCompanion((current) => {
        const field = resolveWorldFieldSpecies(state?.active_field_companion);
        const yaw = lookYawRef.current;
        const followClearance = worldCompanionFollow(field);
        const ahead = followClearance.ahead;
        const side = followClearance.side;
        const follow = companionTarget ?? {
          x: avatarRef.current.x - Math.sin(yaw) * ahead - Math.cos(yaw) * side,
          z: avatarRef.current.z - Math.cos(yaw) * ahead + Math.sin(yaw) * side,
        };
        const next = stepToward(current, follow, dt, obstacles);
        const moved = next !== current;
        setCompanionWalking(moved);
        if (moved) setCompanionYaw(facingYaw(current, next));
        companionPrev.current = next;
        return next;
      });
      const send = companionSend.current;
      if (send) {
        if (distance(companionPrev.current, send) <= COMPANION_SEND_ARRIVE_M && send.arrivedAt == null) {
          send.arrivedAt = now;
        }
        const harvested = depletedRef.current.has(send.nodeId);
        const dwelled = send.arrivedAt != null && now - send.arrivedAt >= COMPANION_SEND_DWELL_MS;
        const playerAway = distance(avatarRef.current, send) > COMPANION_SEND_LEASH_M;
        if (harvested || (dwelled && playerAway)) {
          companionSend.current = null;
          setCompanionTarget(null);
          setAssisting(false);
        }
      }
      setScanAge((age) => (scanning ? age + dt : 0));
      setSonarAge((age) => (sonarActive ? age + dt : 0));
      setSonarCooldown((value) => (value > 0 ? Math.max(0, value - dt) : 0));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [companionTarget, keys, obstacles, scanning, sonarActive, state?.active_field_companion, stick]);

  useEffect(() => {
    if (!scanning) return;
    const timer = window.setTimeout(() => setScanning(false), SCAN_MS);
    return () => window.clearTimeout(timer);
  }, [scanning]);

  useEffect(() => {
    if (!sonarActive) return;
    const timer = window.setTimeout(() => setSonarActive(false), SONAR_ANIM_S * 1000);
    return () => window.clearTimeout(timer);
  }, [sonarActive]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const restored: string[] = [];
      Object.entries(respawnUntil.current).forEach(([nodeId, until]) => {
        if (now >= until) {
          restored.push(nodeId);
          delete respawnUntil.current[nodeId];
        }
      });
      if (restored.length === 0) return;
      setDepleted((current) => {
        const next = new Set(current);
        restored.forEach((nodeId) => next.delete(nodeId));
        return next;
      });
      setStrikes((current) => {
        const next = { ...current };
        restored.forEach((nodeId) => {
          delete next[nodeId];
        });
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!pendingNode) return;
    const node = pendingNode;
    const watch = window.setInterval(() => {
      if (harvestLock.current || strikeTimer.current) return;
      const reach = FP_HARVEST_RANGE;
      if (distance(avatarRef.current, node) > reach) return;

      harvestStarted.current = performance.now();
      let done = 0;
      const field = state?.active_field_companion ?? 'dodo';
      const fieldDodo = state?.field_companions?.dodo;
      const dodoAssist = assistingRef.current && field === 'dodo' && Boolean(fieldDodo || state?.active_companion?.has_3d);
      const needed = node.strikes_required;

      const feel = TIER_FEEL[state?.tool_tier ?? 'stone'];
      const expected = EXPECTED_YIELD_MIN[state?.tool_tier ?? 'stone'][node.type];

      const finish = () => {
        const elapsed = performance.now() - harvestStarted.current;
        const minElapsed = MIN_STRIKE_MS * done;
        const wait = Math.max(0, minElapsed - elapsed);
        strikeTimer.current = window.setTimeout(() => {
          void submitHarvest(node, done, performance.now() - harvestStarted.current, dodoAssist);
          strikeTimer.current = null;
        }, wait);
      };

      const swingOnce = () => {
        done += 1;
        const finalHit = done >= needed;
        setStrikes((current) => ({ ...current, [node.node_id]: done }));
        setSwing(1);
        setHitstop(true);
        const tier = state?.tool_tier ?? 'stone';
        if (tier === 'metal') worldAudio.play('pick_metal_strike');
        else if (tier === 'tek') worldAudio.play('pick_tek_pulse');
        else worldAudio.play('sfx_pickaxe_stone');
        harvestBurstId.current += 1;
        setHarvestBurst({
          id: harvestBurstId.current,
          x: node.x,
          y: harvestImpactY(node.type),
          z: node.z,
          nodeType: node.type,
          toolTier: tier,
          shatter: finalHit,
        });
        window.setTimeout(() => setHitstop(false), feel.hitstopMs);
        window.setTimeout(() => setSwing(0), Math.max(180, feel.swingMs * 0.45));
        if (expected) {
          const earlier = Math.max(1, needed - 1);
          if (finalHit) {
            const burst = Math.max(1, Math.round(expected.min * 0.4));
            setYieldFx({ text: `Shatter · ~${burst} ${expected.name}`, burst: true });
          } else {
            const share = Math.max(1, Math.round((expected.min * 0.6) / earlier));
            setYieldFx({ text: `~${share} ${expected.name}`, burst: false });
          }
          window.setTimeout(() => setYieldFx(null), finalHit ? 900 : 520);
        }
        if (finalHit) {
          setShatterNode(node.node_id);
          if (
            field === 'ankylo'
            && (node.type === 'copper_vein' || node.type === 'stonecrest_crystal' || node.type === 'mycelial_geode')
          ) {
            setTailSlamSeq((current) => current + 1);
          }
          finish();
          return;
        }
        strikeTimer.current = window.setTimeout(swingOnce, feel.swingMs);
      };
      strikeTimer.current = window.setTimeout(swingOnce, 80);
    }, 80);

    return () => {
      window.clearInterval(watch);
      if (strikeTimer.current) {
        window.clearTimeout(strikeTimer.current);
        strikeTimer.current = null;
      }
    };
  }, [pendingNode, state, submitHarvest]);

  const fieldCompanion: FieldCompanion = resolveWorldFieldSpecies(state?.active_field_companion);
  const collarEquipped = Boolean(
    state?.equipped_gear.includes('gear_parasaur_collar')
    || state?.sonar?.collar_equipped
    || state?.parasaur_sonar?.collar_equipped,
  );
  const sonarRadius = collarEquipped ? SONAR_COLLAR_RADIUS : SONAR_BASE_RADIUS;
  const sonarReveal = collarEquipped ? SONAR_COLLAR_REVEAL : SONAR_BASE_REVEAL;
  const gearBadge = fieldCompanion === 'parasaur'
    ? (collarEquipped ? 'Resonance Collar' : null)
    : fieldCompanion === 'ankylo'
      ? (state?.equipped_gear.includes('gear_ankylo_harness') ? 'Reinforced Harness' : null)
      : (state?.equipped_gear.includes('gear_dodo_satchel') ? 'Forage Satchel' : null);
  const ownedCompanions = ownedCompanionMap(state);

  const switchCompanion = useCallback(async (companion: FieldCompanion) => {
    if (!sessionToken) return;
    if (!ownsFieldSpecies(state, companion)) {
      pushToast(`${worldCompanionLook(companion).label} is not yet in your field roster`);
      return;
    }
    if (companion !== (state?.active_field_companion ?? 'dodo')) {
      companionSend.current = null;
      setCompanionTarget(null);
      setAssisting(false);
    }
    try {
      const response = await fetch(apiUrl('/api/world/equip'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companion }),
      });
      if (!response.ok) {
        pushToast('Could not switch companion');
        return;
      }
      await refreshState();
    } catch {
      pushToast('Could not switch companion');
    }
  }, [pushToast, refreshState, sessionToken, state]);

  const startSonar = useCallback(async () => {
    if (!sessionToken || fieldCompanion !== 'parasaur') {
      pushToast('Parasaur Sonar Ping requires Parasaur as the active field companion');
      return;
    }
    if (sonarCooldown > 0.05) {
      pushToast(`Sonar cooling down · ${sonarCooldown.toFixed(1)}s`);
      return;
    }
    worldAudio.unlock();
    worldAudio.playParasaurSonar();
    setSonarActive(true);
    setSonarAge(0);
    setSonarOrigin({ ...companionPrev.current });
    try {
      const response = await fetch(apiUrl('/api/world/sonar'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          x: companionPrev.current.x,
          z: companionPrev.current.z,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = typeof body.detail === 'string' ? body.detail : 'Sonar Ping failed';
        pushToast(detail);
        return;
      }
      const result = body as SonarResult;
      setRevealed((current) => {
        const next = new Set(current);
        result.revealed_node_ids.forEach((id) => next.add(id));
        return next;
      });
      setSonarCooldown(result.cooldown_s);
      if (window.__tektribeWorld) window.__tektribeWorld.lastSonar = result;
      pushToast(
        result.revealed_node_ids.length > 0
          ? `Sonar revealed ${result.revealed_node_ids.length} buried vein${result.revealed_node_ids.length === 1 ? '' : 's'}`
          : 'Sonar Ping · no buried veins in range',
      );
      void refreshState();
    } catch {
      pushToast('Sonar Ping failed');
    }
  }, [fieldCompanion, pushToast, refreshState, sessionToken, sonarCooldown]);
  startSonarRef.current = () => {
    void startSonar();
  };

  const equipTier = useCallback(async (tier: ToolTier) => {
    if (!sessionToken || !state) return;
    const tool = state.tools.find((item) => item.tier === tier);
    if (tool && !tool.unlocked) {
      pushToast(
        tier === 'tek'
          ? 'Tek Pick is locked — craft it at the Forge'
          : 'Metal Pick is locked — craft it at the Forge',
      );
      return;
    }
    try {
      const response = await fetch(apiUrl('/api/world/equip'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tool_tier: tier }),
      });
      if (!response.ok) {
        pushToast('Could not equip that pickaxe');
        return;
      }
      worldAudio.play('tool_equip');
      await refreshState();
    } catch {
      pushToast('Could not equip that pickaxe');
    }
  }, [pushToast, refreshState, sessionToken, state]);

  useEffect(() => {
    window.__tektribeWorld = {
      drawCalls: window.__tektribeWorld?.drawCalls,
      avatar,
      companion,
      scanning,
      lastHarvest: window.__tektribeWorld?.lastHarvest ?? null,
      lastScanLine: window.__tektribeWorld?.lastScanLine ?? null,
      lastScanBucket: window.__tektribeWorld?.lastScanBucket ?? null,
      moveTo: (x, z) => setAvatar({ x, z }),
      scan: () => startScan(),
      harvestNode: (nodeId) => {
        const node = state?.nodes.find((item) => item.node_id === nodeId);
        if (node) beginHarvest(node);
      },
      equipTool: (tier) => {
        void equipTier(tier);
      },
      setCompanion: (companion) => {
        void switchCompanion(companion);
      },
      sonar: () => {
        void startSonar();
      },
      lastTierCallout: window.__tektribeWorld?.lastTierCallout ?? null,
      playSonar: () => worldAudio.playParasaurSonar(),
      lastSonar: window.__tektribeWorld?.lastSonar ?? null,
      fieldCompanion,
      sonarActive,
      cameraMode: 'firstPerson',
      setLook: (yaw, pitch) => {
        setLookYaw(yaw);
        setLookPitch(pitch);
      },
      teleport: (x, z) => {
        setAvatar({ x, z });
        setCompanion({ x: x + 2.4, z: z + 1.35 });
      },
      audio: () => worldAudio.getDebugState(),
      fpTarget: fpTarget?.node_id ?? null,
      sendCompanion: () => sendCompanionToTargetRef.current(),
      radialOpen,
      lookPaused: radialOpen || rosterOpen,
    };
  }, [avatar, beginHarvest, companion, equipTier, fieldCompanion, fpTarget, radialOpen, rosterOpen, scanning, sonarActive, startScan, startSonar, state, switchCompanion]);

  const closeRadial = useCallback(() => {
    radialHeldRef.current = false;
    radialOpenRef.current = false;
    setRadialOpen(false);
    setRadialInteractive(false);
    setRadialCursor({ x: 0, y: 0 });
    setRadialSlice(null);
  }, []);

  const executeRadialSlice = useCallback((slice: RadialSliceId | null) => {
    closeRadial();
    if (!slice) return;
    if (slice === 'attack') {
      sendCompanionToTargetRef.current();
      return;
    }
    if (slice === 'roster') {
      setRosterOpen(true);
      return;
    }
    if (slice === 'next' || slice === 'prev') {
      const owned = FIELD_CYCLE.filter((companion) => ownsFieldSpecies(state, companion));
      const current = resolveWorldFieldSpecies(state?.active_field_companion);
      const index = Math.max(0, owned.indexOf(current));
      const delta = slice === 'next' ? 1 : -1;
      const next = owned[(index + delta + owned.length) % owned.length] ?? 'dodo';
      void switchCompanion(next);
      return;
    }
    if (slice === 'recall') {
      recallCompanion();
      return;
    }
    if (fieldCompanion === 'parasaur') {
      startSonarRef.current();
    } else {
      startScan();
    }
  }, [closeRadial, fieldCompanion, recallCompanion, startScan, state, switchCompanion]);
  executeRadialSliceRef.current = executeRadialSlice;

  const cycleCompanion = useCallback(() => {
    const owned = FIELD_CYCLE.filter((companion) => ownsFieldSpecies(state, companion));
    const current = resolveWorldFieldSpecies(state?.active_field_companion);
    const index = Math.max(0, owned.indexOf(current));
    const next = owned[(index + 1) % Math.max(1, owned.length)] ?? 'dodo';
    void switchCompanion(next);
  }, [state, switchCompanion]);

  useEffect(() => {
    const onHotbarKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      if (key === 'tab') {
        event.preventDefault();
        if (!radialOpenRef.current) cycleCompanion();
        return;
      }
      if (radialOpenRef.current) return;
      const tier = TOOL_HOTKEYS[key];
      if (tier) {
        void equipTier(tier);
        return;
      }
      if (key === '7') {
        setRosterOpen(true);
        return;
      }
      const companion = COMPANION_HOTKEYS[key];
      if (companion) {
        void switchCompanion(companion);
      }
    };
    window.addEventListener('keydown', onHotbarKey);
    return () => window.removeEventListener('keydown', onHotbarKey);
  }, [cycleCompanion, equipTier, switchCompanion]);

  useEffect(() => {
    const openHoldRadial = () => {
      radialHeldRef.current = true;
      radialOpenRef.current = true;
      radialCursorRef.current = { x: 0, y: 0 };
      radialSliceRef.current = null;
      setRadialOpen(true);
      setRadialInteractive(false);
      setRadialCursor({ x: 0, y: 0 });
      setRadialSlice(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'c' || event.repeat) return;
      event.preventDefault();
      openHoldRadial();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'c') return;
      if (!radialHeldRef.current) return;
      executeRadialSliceRef.current(radialSliceRef.current);
    };
    const onMove = (event: MouseEvent) => {
      if (!radialOpenRef.current) return;
      event.stopImmediatePropagation();
      const next = clampRadialCursor(
        radialCursorRef.current.x + event.movementX,
        radialCursorRef.current.y + event.movementY,
      );
      radialCursorRef.current = next;
      const slice = pickRadialSlice(next.x, next.y);
      radialSliceRef.current = slice;
      setRadialCursor(next);
      setRadialSlice(slice);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMove, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('mousemove', onMove, true);
    };
  }, []);

  useEffect(() => {
    const canvasSelector = '.world-canvas canvas';
    const isWorldCanvasEvent = (event: Event) => {
      const canvas = document.querySelector(canvasSelector);
      if (!canvas) return false;
      if (document.pointerLockElement === canvas) return true;
      const target = event.target;
      return target instanceof Node && (target === canvas || canvas.contains(target) || Boolean((target as Element).closest?.('.world-canvas')));
    };
    const onContextMenu = (event: MouseEvent) => {
      if (!isWorldCanvasEvent(event) && !(event.target instanceof Element && event.target.closest('.world-view'))) return;
      event.preventDefault();
    };
    document.addEventListener('contextmenu', onContextMenu);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, []);

  const onNode = (node: WorldNode) => {
    worldAudio.unlock();
    beginHarvest(node);
  };

  if (loadError) {
    return <div className="world-view"><p>{loadError}</p></div>;
  }

  if (!state) {
    return <div className="world-view"><p>Loading Stonecrest Edge…</p></div>;
  }

  if (!state.unlocked) {
    return (
      <div className="world-view world-locked">
        <h1>Stonecrest Edge</h1>
        <p>Reach 25 imprint with any companion</p>
        <p>Best: {state.unlock.best_imprint}/{state.unlock.threshold}</p>
        <button className="btn-primary" type="button" onClick={() => navigate('/')}>Back to Map</button>
      </div>
    );
  }

  return (
    <div className="world-view is-first-person">
      <div className="world-hud">
        <div>
          <h1>Stonecrest Edge</h1>
          <p className="world-kicker">
            Harvests: {state.daily.harvests_today ?? state.daily.harvests_used}
            {state.active_companion ? ` · ${state.active_companion.name || state.active_companion.species}` : ''}
          </p>
        </div>
        <div className="world-hud-actions">
          {gearBadge && <span className="world-gear-badge">{gearBadge}</span>}
          <button
            className="world-radial-toggle"
            type="button"
            onClick={() => {
              worldAudio.unlock();
              setRadialInteractive(true);
              setRadialOpen(true);
              setRadialCursor({ x: 0, y: 0 });
              setRadialSlice(null);
            }}
          >
            Wheel
          </button>
          <button className="world-scan" type="button" onClick={startScan}>
            Scan (6m)
          </button>
          {fieldCompanion === 'parasaur' && (
            <button
              className="world-sonar"
              type="button"
              onClick={() => void startSonar()}
              disabled={sonarCooldown > 0.05}
            >
              Sonar Ping
              <span>
                {sonarCooldown > 0.05 ? `${sonarCooldown.toFixed(1)}s` : 'Q'}
                {' · '}
                {collarEquipped ? '24m · Collar' : '20m'}
              </span>
            </button>
          )}
        </div>
      </div>

      <WorldCanvas
        nodes={state.nodes}
        avatar={avatar}
        companion={companion}
        companionYaw={companionYaw}
        companionIsDodo={fieldCompanion === 'dodo'}
        fieldCompanion={fieldCompanion}
        companionWalking={companionWalking}
        tailSlamSeq={tailSlamSeq}
        actionSeq={actionSeq}
        sonarActive={sonarActive}
        sonarAge={sonarAge}
        sonarRadius={sonarRadius}
        sonarOrigin={sonarOrigin}
        revealDuration={sonarReveal}
        pickaxeTier={state.tool_tier}
        swing={swing}
        hitstop={hitstop}
        shatterNode={shatterNode}
        harvestBurst={harvestBurst}
        magnetFrom={magnetFrom}
        pickupRadiusM={effectivePickupRadiusM(state.pickup_radius_bonus_m ?? 0, state.tek_magnet_m ?? 0)}
        satchelPull={(state.pickup_radius_bonus_m ?? 0) > 0}
        tekMagnet={(state.tek_magnet_m ?? 0) > 0}
        scanning={scanning}
        scanOrigin={scanOrigin}
        scanAge={scanAge}
        guideSpeaking={Boolean(guideLine)}
        revealedGeodes={revealed}
        nodeStrikes={strikes}
        depleted={depleted}
        toolTier={state.tool_tier}
        lookYaw={lookYaw}
        lookPitch={lookPitch}
        moving={moving}
        onLook={(yaw, pitch) => {
          setLookYaw(yaw);
          setLookPitch(pitch);
        }}
        onFpTarget={setFpTarget}
        onFpHarvest={() => {
          worldAudio.unlock();
          const node = fpTargetRef.current;
          if (node) beginHarvest(node);
        }}
        onNode={onNode}
        onCompanion={() => {
          worldAudio.unlock();
        }}
        lookPaused={radialOpen || rosterOpen}
        onFpSend={() => {
          worldAudio.unlock();
          sendCompanionToTarget();
        }}
      />

      <div className="world-crosshair" aria-hidden>
        <span className="world-crosshair-reticle" />
        {fpTarget && (
          <p className="world-crosshair-prompt">
            {NODE_PROMPT_NAME[fpTarget.type] ?? fpTarget.type}
            {' · '}
            {TOOL_RANK[state.tool_tier] < TOOL_RANK[fpTarget.min_tool]
              ? `Tier too low · Needs ${fpTarget.min_tool === 'tek' ? 'Tek Pickaxe' : 'Metal Pickaxe'}`
              : 'LMB / F · Harvest · RMB / R · Send'}
          </p>
        )}
      </div>

      {fpTarget && (
        <button
          className="world-swing"
          type="button"
          onClick={() => beginHarvest(fpTarget)}
        >
          Swing
        </button>
      )}

      <div
        className="world-stick-zone is-first-person"
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          setStick({
            x: (event.clientX - cx) / (rect.width / 2),
            z: (event.clientY - cy) / (rect.height / 2),
          });
        }}
        onPointerMove={(event) => {
          if (event.buttons === 0 && event.pointerType !== 'touch') return;
          const rect = event.currentTarget.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          setStick({
            x: Math.max(-1, Math.min(1, (event.clientX - cx) / (rect.width / 2))),
            z: Math.max(-1, Math.min(1, (event.clientY - cy) / (rect.height / 2))),
          });
        }}
        onPointerUp={() => setStick({ x: 0, z: 0 })}
        onPointerLeave={() => setStick({ x: 0, z: 0 })}
      />

      <WorldCompanionSelector
        open={rosterOpen}
        active={fieldCompanion}
        owned={ownedCompanions}
        onChoose={(species) => {
          setRosterOpen(false);
          void switchCompanion(species);
        }}
        onClose={() => setRosterOpen(false)}
      />

      <WorldRadialWheel
        open={radialOpen}
        cursor={radialCursor}
        activeSlice={radialSlice}
        interactive={radialInteractive}
        onHoverSlice={setRadialSlice}
        onChooseSlice={(slice) => executeRadialSlice(slice)}
        onCancel={closeRadial}
      />

      <WorldHotbar
        tools={state.tools}
        toolTier={state.tool_tier}
        fieldCompanion={fieldCompanion}
        ownedCompanions={ownedCompanions}
        onOpenRoster={() => setRosterOpen(true)}
        equippedGear={state.equipped_gear}
        onEquip={(tier) => {
          void equipTier(tier);
        }}
        onSwitch={(companion) => {
          void switchCompanion(companion);
        }}
      />

      {guideLine && (
        <div className="world-guide-callout" role="status">
          <span className="world-guide-kicker">Æ – the Overseer</span>
          <p>{guideLine}</p>
        </div>
      )}

      {tierCallout && (
        <div className="world-tier-callout" role="status">{tierCallout}</div>
      )}

      {yieldFx && (
        <div className={`world-yield-fx${yieldFx.burst ? ' is-burst' : ''}`} role="status">
          {yieldFx.text}
        </div>
      )}

      {pickupCue && (
        <div className="world-pickup-cue" role="status">{pickupCue}</div>
      )}

      <div className="world-toasts">
        {toasts.map((toast) => (
          <div key={toast.id} className="world-toast">{toast.text}</div>
        ))}
      </div>
    </div>
  );
}
