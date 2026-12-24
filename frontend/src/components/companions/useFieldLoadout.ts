import { useCallback, useEffect, useState } from 'react';

export interface FieldLoadout {
  activeFieldCompanion: string | null;
  equippedGear: string[];
}

const EMPTY_LOADOUT: FieldLoadout = {
  activeFieldCompanion: null,
  equippedGear: [],
};

export function useFieldLoadout(sessionToken: string | null) {
  const [loadout, setLoadout] = useState<FieldLoadout>(EMPTY_LOADOUT);

  const refresh = useCallback(async () => {
    if (!sessionToken) {
      setLoadout(EMPTY_LOADOUT);
      return;
    }
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/world/state`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) return;
      const data = await response.json();
      setLoadout({
        activeFieldCompanion: typeof data.active_field_companion === 'string'
          ? data.active_field_companion
          : null,
        equippedGear: Array.isArray(data.equipped_gear) ? data.equipped_gear : [],
      });
    } catch {
      /* Camp and Nursery still render cards if world state is unavailable. */
    }
  }, [sessionToken]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setActiveFieldCompanion = useCallback(async (species: string) => {
    if (!sessionToken) return false;
    const response = await fetch(`${import.meta.env.VITE_API_URL}/api/world/equip`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ companion: species }),
    });
    if (!response.ok) return false;
    const data = await response.json();
    setLoadout((current) => ({
      ...current,
      activeFieldCompanion: data.active_field_companion || species,
    }));
    return true;
  }, [sessionToken]);

  return { loadout, refreshLoadout: refresh, setActiveFieldCompanion };
}
