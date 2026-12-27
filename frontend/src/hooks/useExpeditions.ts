import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import type { CollectibleCompanion } from '../components/companions/companionCollectible';
import {
  MAX_EXPEDITION_PARTIES_PER_MAP,
  MAX_EXPEDITION_PARTY_SIZE,
  isAdultCompanion,
  partyBlockReason,
} from '../lib/expeditionParty';
import type {
  BiomeProgress,
  CollectResponse,
  Expedition,
} from '../lib/expeditionCatalog';

export interface ExpeditionCompanion extends CollectibleCompanion {
  current_state: string;
  life_stage: string;
  maturation_progress: number;
  health_status: number;
}

export function useExpeditions() {
  const [duration, setDuration] = useState('2h');
  const [dispatchMsg, setDispatchMsg] = useState<string | null>(null);
  const [expeditions, setExpeditions] = useState<Expedition[]>([]);
  const [history, setHistory] = useState<Expedition[]>([]);
  const [companions, setCompanions] = useState<ExpeditionCompanion[]>([]);
  const [biomeProgress, setBiomeProgress] = useState<Record<string, BiomeProgress>>({});
  const [partyCounts, setPartyCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [selectedCompanions, setSelectedCompanions] = useState<string[]>([]);
  const [rewardPopup, setRewardPopup] = useState<{ show: boolean; rewards: Record<string, number>; biome: string } | null>(null);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchExpeditions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/active`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setExpeditions(Array.isArray(data) ? data : data.expeditions || []);
    } catch (err) {
      console.error('Failed to fetch expeditions:', err);
    }
  };

  const fetchHistory = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/history`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setHistory(data);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    }
  };

  const fetchCompanions = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/companions`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (mountedRef.current) setCompanions(data);
    } catch (err) {
      console.error('Failed to fetch companions:', err);
    }
  };

  const fetchBiomeProgress = async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/biomes/progress`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      if (!mountedRef.current) return;
      setBiomeProgress(data.biomes || {});
      setPartyCounts(data.active_parties_by_biome || {});
    } catch (err) {
      console.error('Failed to fetch biome progress:', err);
    }
  };

  const refreshAll = async () => {
    await Promise.all([
      fetchExpeditions(),
      fetchHistory(),
      fetchCompanions(),
      fetchBiomeProgress(),
    ]);
  };

  useEffect(() => {
    void refreshAll();
  }, [sessionToken]);

  const toggleCompanionSelection = (companion: ExpeditionCompanion) => {
    if (partyBlockReason(companion)) return;
    if (selectedCompanions.includes(companion.uuid)) {
      setSelectedCompanions(selectedCompanions.filter((id) => id !== companion.uuid));
    } else if (selectedCompanions.length < MAX_EXPEDITION_PARTY_SIZE) {
      setSelectedCompanions([...selectedCompanions, companion.uuid]);
    }
  };

  const activeCountFor = (zoneId: string) => {
    if (partyCounts[zoneId] != null) return partyCounts[zoneId];
    return expeditions.filter((expedition) => expedition.biome_zone === zoneId).length;
  };

  const handleDispatch = async (biomeZone: string) => {
    if (!sessionToken || !biomeZone || loading || selectedCompanions.length === 0) return;
    if (activeCountFor(biomeZone) >= MAX_EXPEDITION_PARTIES_PER_MAP) {
      setDispatchMsg(`This map already has ${MAX_EXPEDITION_PARTIES_PER_MAP} / ${MAX_EXPEDITION_PARTIES_PER_MAP} expedition parties out.`);
      return;
    }
    setLoading(true);
    setDispatchMsg(null);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/dispatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ companion_uuids: selectedCompanions, biome_zone: biomeZone, duration_hours: duration }),
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        setDispatchMsg('Expedition dispatched!');
        setSelectedCompanions([]);
        await refreshAll();
      } else {
        try {
          const err = await response.json();
          setDispatchMsg(err.detail || 'Dispatch failed');
        } catch {
          setDispatchMsg('Dispatch failed');
        }
      }
    } catch (err) {
      console.error('Dispatch error:', err);
      if (mountedRef.current) setDispatchMsg('Network error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleCollect = async (expeditionUuid: string) => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/${expeditionUuid}/collect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        const data = await response.json() as CollectResponse;
        if (data.rewards) {
          setRewardPopup({ show: true, rewards: data.rewards, biome: data.biome_zone });
        } else {
          setDispatchMsg('Resources collected!');
        }
        await refreshAll();
      } else {
        try { const err = await response.json(); setDispatchMsg(err.detail || 'Collect failed'); } catch { setDispatchMsg('Collect failed'); }
      }
    } catch {
      if (mountedRef.current) setDispatchMsg('Network error');
    }
  };

  const handleCancel = async (expeditionUuid: string) => {
    if (!sessionToken) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/expeditions/${expeditionUuid}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!mountedRef.current) return;
      if (response.ok) {
        setDispatchMsg('Expedition cancelled — companions returned!');
        await refreshAll();
      } else {
        try { const err = await response.json(); setDispatchMsg(err.detail || 'Cancel failed'); } catch { setDispatchMsg('Cancel failed'); }
      }
    } catch {
      if (mountedRef.current) setDispatchMsg('Network error');
    }
  };

  const getCountdown = (returnsAt: string) => {
    const diff = new Date(returnsAt).getTime() - now;
    if (diff <= 0) return 'Ready!';
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours}h ${minutes}m ${seconds}s`;
  };

  const isReady = (returnsAt: string) => new Date(returnsAt).getTime() <= now;

  const isBiomeUnlocked = (zoneId: string, inPhase1: boolean) => (
    inPhase1 || (biomeProgress[zoneId]?.unlocked ?? false)
  );

  return {
    duration,
    setDuration,
    dispatchMsg,
    setDispatchMsg,
    expeditions,
    history,
    companions,
    biomeProgress,
    loading,
    selectedCompanions,
    setSelectedCompanions,
    rewardPopup,
    setRewardPopup,
    sessionToken,
    adultCompanions: companions.filter(isAdultCompanion),
    toggleCompanionSelection,
    activeCountFor,
    handleDispatch,
    handleCollect,
    handleCancel,
    getCountdown,
    isReady,
    isBiomeUnlocked,
  };
}
