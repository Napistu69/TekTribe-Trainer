import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { WorldCanvas } from '../world/WorldCanvas';
import {
  BOULDER_OBSTACLES,
  CONIFER_OBSTACLES,
  NODE_INTERACT_RANGE,
  applyAxes,
  distance,
  facingYaw,
  stepToward,
} from '../world/controls';
import { CAMERA } from '../world/stonecrestPalette';
import { pickOverseerScanLine, type OverseerScanBucket } from '../world/overseerScanLines';
import {
  TIER_FEEL,
  TIER_TOO_LOW,
  TOOL_RANK,
  type HarvestResult,
  type ToolTier,
  type Vec2,
  type WorldNode,
  type WorldState,
} from '../world/types';
import { worldAudio } from '../world/worldAudio';

const SCAN_MS = 8000;
const SCAN_RADIUS = 6;
const MIN_STRIKE_MS = 350;

type RadialAction = 'pet' | 'feed' | 'send';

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
      lastTierCallout?: string | null;
      playSonar?: () => void;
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
  const [avatarYaw, setAvatarYaw] = useState(0);
  const [companion, setCompanion] = useState<Vec2>({ x: -1.2, z: 0.8 });
  const [companionYaw, setCompanionYaw] = useState(0);
  const [target, setTarget] = useState<Vec2 | null>(null);
  const [pendingNode, setPendingNode] = useState<WorldNode | null>(null);
  const [companionTarget, setCompanionTarget] = useState<Vec2 | null>(null);
  const [strikes, setStrikes] = useState<Record<string, number>>({});
  const [depleted, setDepleted] = useState<Set<string>>(new Set());
  const [swing, setSwing] = useState(0);
  const [hitstop, setHitstop] = useState(false);
  const [shatterNode, setShatterNode] = useState<string | null>(null);
  const [magnetFrom, setMagnetFrom] = useState<Vec2 | null>(null);
  const [tierCallout, setTierCallout] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanOrigin, setScanOrigin] = useState<Vec2>({ x: 0, z: 0 });
  const [scanAge, setScanAge] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState<number>(CAMERA.zoomDefault);
  const [radial, setRadial] = useState(false);
  const [awaitingSend, setAwaitingSend] = useState(false);
  const [assisting, setAssisting] = useState(false);
  const [hearts, setHearts] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [guideLine, setGuideLine] = useState<string | null>(null);
  const [keys, setKeys] = useState({ x: 0, z: 0 });
  const [stick, setStick] = useState({ x: 0, z: 0 });
  const harvestLock = useRef(false);
  const strikeTimer = useRef<number | null>(null);
  const harvestStarted = useRef<number>(0);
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
  avatarRef.current = avatar;
  assistingRef.current = assisting;

  const obstacles = useMemo(
    () => [...BOULDER_OBSTACLES, ...CONIFER_OBSTACLES],
    [],
  );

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
    }, 4200);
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

  const startScan = useCallback(() => {
    worldAudio.unlock();
    worldAudio.play('sfx_guide_scan_ping');
    setScanning(true);
    setScanOrigin({ ...avatarRef.current });
    setScanAge(0);
    setRevealed((current) => {
      const next = new Set(current);
      state?.nodes.forEach((node) => {
        if (node.type === 'mycelial_geode' && distance(avatarRef.current, node) <= SCAN_RADIUS) {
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
    if (!sessionToken || !state?.active_companion) return;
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
          companion_uuid: state.active_companion.uuid,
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
      ].filter(Boolean);
      pushToast(bits.join(' · ') || 'Harvested');
      worldAudio.play('ui_reward_pickup');
      if ((result.tool_tier ?? state.tool_tier) === 'tek' && result.bonus_roll) {
        worldAudio.play('pick_tek_shatter_bonus');
      }
      setDepleted((current) => new Set(current).add(node.node_id));
      setShatterNode(node.node_id);
      if ((result.tool_tier ?? state.tool_tier) === 'tek') {
        setMagnetFrom({ x: node.x, z: node.z });
        window.setTimeout(() => setMagnetFrom(null), 700);
      }
      window.setTimeout(() => setShatterNode(null), 420);
      respawnUntil.current[node.node_id] = Date.now() + result.respawn_in * 1000;
      if (window.__tektribeWorld) window.__tektribeWorld.lastHarvest = result;
      if (dodoAssist) {
        showGuideLine('dodo');
      } else if ((state.active_companion.species || '').toLowerCase() === 'ankylo') {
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
    if (!state || harvestLock.current) return;
    if (node.respawn_in > 0 || depleted.has(node.node_id)) {
      pushToast('This node is still recovering');
      return;
    }
    if (TOOL_RANK[state.tool_tier] < TOOL_RANK[node.min_tool]) {
      worldAudio.play('pick_clink_blocked');
      setTierCallout(TIER_TOO_LOW);
      if (window.__tektribeWorld) window.__tektribeWorld.lastTierCallout = TIER_TOO_LOW;
      window.setTimeout(() => setTierCallout(null), 2600);
      return;
    }
    setPendingNode(node);
    setTarget({ x: node.x, z: node.z });
  }, [depleted, pushToast, state]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent, down: boolean) => {
      const key = event.key.toLowerCase();
      if (key === 'q' && down) {
        startScan();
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
  }, [startScan]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setAvatar((current) => {
        let next = current;
        if (keys.x || keys.z || stick.x || stick.z) {
          next = applyAxes(current, keys.x + stick.x, keys.z + stick.z, dt, obstacles);
          setTarget(null);
        } else if (target) {
          next = stepToward(current, target, dt, obstacles);
          if (distance(next, target) < 0.08) setTarget(null);
        }
        if (next !== current) {
          setAvatarYaw(facingYaw(current, next));
        }
        return next;
      });
      setCompanion((current) => {
        const follow = companionTarget ?? {
          x: avatarRef.current.x - 1.1,
          z: avatarRef.current.z + 0.7,
        };
        const next = stepToward(current, follow, dt, obstacles);
        if (next !== current) setCompanionYaw(facingYaw(current, next));
        return next;
      });
      setScanAge((age) => (scanning ? age + dt : 0));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [companionTarget, keys, obstacles, scanning, stick, target]);

  useEffect(() => {
    if (!scanning) return;
    const timer = window.setTimeout(() => setScanning(false), SCAN_MS);
    return () => window.clearTimeout(timer);
  }, [scanning]);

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
      if (distance(avatarRef.current, node) > NODE_INTERACT_RANGE) return;

      setAvatarYaw(facingYaw(avatarRef.current, node));
      setTarget(null);
      harvestStarted.current = performance.now();
      let done = 0;
      const dodoAssist = assistingRef.current && Boolean(state?.active_companion?.has_3d);
      const needed = node.strikes_required;

      const feel = TIER_FEEL[state?.tool_tier ?? 'stone'];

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
        window.setTimeout(() => setHitstop(false), feel.hitstopMs);
        window.setTimeout(() => setSwing(0), Math.max(180, feel.swingMs * 0.45));
        if (finalHit) {
          setShatterNode(node.node_id);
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

  const equipTier = useCallback(async (tier: ToolTier) => {
    if (!sessionToken || !state) return;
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
      scanning,
      lastHarvest: window.__tektribeWorld?.lastHarvest ?? null,
      lastScanLine: window.__tektribeWorld?.lastScanLine ?? null,
      lastScanBucket: window.__tektribeWorld?.lastScanBucket ?? null,
      moveTo: (x, z) => setTarget({ x, z }),
      scan: () => startScan(),
      harvestNode: (nodeId) => {
        const node = state?.nodes.find((item) => item.node_id === nodeId);
        if (node) beginHarvest(node);
      },
      equipTool: (tier) => {
        void equipTier(tier);
      },
      lastTierCallout: window.__tektribeWorld?.lastTierCallout ?? null,
      playSonar: () => worldAudio.playParasaurSonar(),
    };
  }, [avatar, beginHarvest, equipTier, scanning, startScan, state]);

  const handleFeed = async () => {
    setRadial(false);
    if (!sessionToken || !state?.active_companion) return;
    try {
      const inventory = await fetch(apiUrl('/api/inventory/'), {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = await inventory.json() as { items?: Array<{ item_id: string; quantity: number }> };
      const berries = data.items?.find((item) => item.item_id === 'berries');
      if (!berries || berries.quantity <= 0) {
        pushToast('No berries to feed');
        return;
      }
      const used = await fetch(apiUrl('/api/inventory/use'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companion_uuid: state.active_companion.uuid,
          item_id: 'berries',
        }),
      });
      if (!used.ok) {
        pushToast('Could not feed berries');
        return;
      }
      worldAudio.play('sfx_dodo_feed');
      pushToast('Fed berries');
    } catch {
      pushToast('Could not feed berries');
    }
  };

  const handleRadial = (action: RadialAction) => {
    if (action === 'pet') {
      setRadial(false);
      setHearts(true);
      worldAudio.play('sfx_dodo_happy_pet');
      window.setTimeout(() => setHearts(false), 900);
      pushToast('Pet');
      return;
    }
    if (action === 'feed') {
      void handleFeed();
      return;
    }
    setRadial(false);
    setAwaitingSend(true);
    pushToast('Tap a stone outcrop');
  };

  const onNode = (node: WorldNode) => {
    worldAudio.unlock();
    if (awaitingSend && node.type === 'stone_outcrop') {
      setAwaitingSend(false);
      setCompanionTarget({ x: node.x, z: node.z });
      setAssisting(true);
      setPendingNode(node);
      setTarget({ x: node.x, z: node.z });
      return;
    }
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
    <div className="world-view">
      <div className="world-hud">
        <div>
          <h1>Stonecrest Edge</h1>
          <p className="world-kicker">
            Harvests {state.daily.harvests_used}/{state.daily.harvests_cap}
            {state.active_companion ? ` · ${state.active_companion.name || state.active_companion.species}` : ''}
          </p>
        </div>
        <div className="world-hud-actions">
          {state.tools.filter((tool) => tool.unlocked).length > 1 && (
            <div className="world-tier-pills" role="group" aria-label="Pickaxe tier">
              {state.tools.filter((tool) => tool.unlocked).map((tool) => (
                <button
                  key={tool.tier}
                  type="button"
                  className={tool.tier === state.tool_tier ? 'is-active' : ''}
                  onClick={() => void equipTier(tool.tier)}
                >
                  {tool.tier}
                </button>
              ))}
            </div>
          )}
          <button className="world-scan" type="button" onClick={startScan}>
            Scan
          </button>
        </div>
      </div>

      <WorldCanvas
        nodes={state.nodes}
        avatar={avatar}
        avatarYaw={avatarYaw}
        companion={companion}
        companionYaw={companionYaw}
        companionIsDodo={Boolean(state.active_companion?.has_3d)}
        pickaxeTier={state.tool_tier}
        swing={swing}
        hitstop={hitstop}
        shatterNode={shatterNode}
        magnetFrom={magnetFrom}
        pickupRadiusBonus={state.pickup_radius_bonus_m ?? 0}
        scanning={scanning}
        scanOrigin={scanOrigin}
        scanAge={scanAge}
        revealedGeodes={revealed}
        nodeStrikes={strikes}
        depleted={depleted}
        toolTier={state.tool_tier}
        zoom={zoom}
        onZoom={setZoom}
        onGround={(point) => {
          worldAudio.unlock();
          setPendingNode(null);
          setTarget(point);
        }}
        onNode={onNode}
        onCompanion={() => {
          worldAudio.unlock();
          setRadial(true);
        }}
      />

      <div
        className="world-stick-zone"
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

      {radial && (
        <div className="world-radial" role="menu">
          <button type="button" onClick={() => handleRadial('pet')}>Pet</button>
          <button type="button" onClick={() => handleRadial('feed')}>Feed</button>
          <button type="button" onClick={() => handleRadial('send')}>Send to node</button>
        </div>
      )}

      {hearts && <div className="world-hearts" aria-hidden>♥ ♥ ♥</div>}

      {guideLine && (
        <div className="world-guide-callout" role="status">
          <span className="world-guide-kicker">Æ – the Overseer</span>
          <p>{guideLine}</p>
        </div>
      )}

      {tierCallout && (
        <div className="world-tier-callout" role="status">{tierCallout}</div>
      )}

      <div className="world-toasts">
        {toasts.map((toast) => (
          <div key={toast.id} className="world-toast">{toast.text}</div>
        ))}
      </div>
    </div>
  );
}
