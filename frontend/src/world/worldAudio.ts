const PACKS = [
  {
    manifestUrl: '/assets/audio/stonecrest-edge/audio-manifest.json',
    assetDir: '/assets/audio/stonecrest-edge/',
  },
  {
    manifestUrl: '/assets/audio/stonecrest-phase2/audio-manifest.json',
    assetDir: '/assets/audio/stonecrest-phase2/',
  },
] as const;

const MUTE_KEY = 'tektribe-sound-muted';
const OVERLAP_CUES = new Set(['parasaur_sonar_ping']);

type BusName = 'ambient' | 'sfx' | 'ui';

interface ManifestBus {
  defaultGain: number;
}

interface ManifestCue {
  id: string;
  bus: BusName;
  loop: boolean;
  spatial: boolean;
  channels: number;
  durationSec: number;
  defaultGain: number;
  files: string[];
}

interface AudioManifest {
  pack: string;
  version: string;
  sampleRate: number;
  buses: Record<BusName, ManifestBus>;
  cues: ManifestCue[];
  groups: Record<string, string[]>;
}

function canPlay(mime: string): boolean {
  if (typeof document === 'undefined') return false;
  const probe = document.createElement('audio');
  const result = probe.canPlayType(mime);
  return result === 'probably' || result === 'maybe';
}

function pickFile(files: string[]): string | null {
  const ogg = files.find((file) => file.endsWith('.ogg'));
  const m4a = files.find((file) => file.endsWith('.m4a'));
  const oggOk = canPlay('audio/ogg; codecs="vorbis"') || canPlay('audio/ogg');
  const m4aOk = canPlay('audio/mp4; codecs="mp4a.40.2"') || canPlay('audio/mp4') || canPlay('audio/aac');
  if (oggOk && ogg) return ogg;
  if (m4aOk && m4a) return m4a;
  return ogg ?? m4a ?? files[0] ?? null;
}

function jitterRate(): number {
  return 0.94 + Math.random() * 0.12;
}

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

class WorldAudio {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private muted = typeof window !== 'undefined' ? readMuted() : false;
  private manifest: AudioManifest | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private cueDirs = new Map<string, string>();
  private buses = new Map<BusName, GainNode>();
  private lastGroupPick = new Map<string, string>();
  private loops = new Map<string, AudioBufferSourceNode>();
  private loading: Promise<void> | null = null;

  unlock(): void {
    if (this.unlocked) {
      void this.ctx?.resume().catch(() => undefined);
      return;
    }
    const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = this.ctx ?? new Ctor();
    void this.ctx.resume().catch(() => undefined);
    this.unlocked = true;
    void this.ensureManifest().then(() => {
      this.play('amb_stonecrest_edge_loop');
    });
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage failures; mute still applies for this session.
    }
    this.buses.forEach((gain) => {
      gain.gain.value = muted ? 0 : 1;
    });
    if (muted) {
      this.loops.forEach((source) => {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
      });
      this.loops.clear();
    } else if (this.unlocked) {
      this.play('amb_stonecrest_edge_loop');
    }
  }

  play(id: string): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlock();
    void this.ensureManifest().then(() => {
      const cueId = this.resolveCueId(id);
      if (!cueId) return;
      this.playCue(cueId);
    });
  }

  playDamped(id: string): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlock();
    void this.ensureManifest().then(() => {
      const cueId = this.resolveCueId(id);
      if (!cueId) return;
      this.playCue(cueId, { gain: 0.35, rate: 0.72 });
    });
  }

  playParasaurSonar(): void {
    this.play('parasaur_sonar_ping');
  }

  private resolveCueId(id: string): string | null {
    if (!this.manifest) return null;
    const group = this.manifest.groups[id];
    if (group && group.length > 0) {
      const previous = this.lastGroupPick.get(id);
      const choices = group.length > 1 ? group.filter((cueId) => cueId !== previous) : group;
      const picked = choices[Math.floor(Math.random() * choices.length)] ?? group[0];
      this.lastGroupPick.set(id, picked);
      return picked;
    }
    return this.manifest.cues.some((cue) => cue.id === id) ? id : null;
  }

  private playCue(cueId: string, opts?: { gain?: number; rate?: number }): void {
    if (this.muted) return;
    const cue = this.manifest?.cues.find((item) => item.id === cueId);
    const buffer = this.buffers.get(cueId);
    if (!cue || !buffer || !this.ctx) return;
    try {
      if (cue.loop && this.loops.has(cueId)) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = cue.loop;
      source.playbackRate.value = cue.loop ? 1 : (opts?.rate ?? jitterRate());
      const gain = this.ctx.createGain();
      const busGain = this.manifest?.buses[cue.bus]?.defaultGain ?? 1;
      const target = (cue.defaultGain ?? 1) * busGain * (opts?.gain ?? 1);
      if (OVERLAP_CUES.has(cueId)) {
        const now = this.ctx.currentTime;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, target), now + 0.08);
      } else {
        gain.gain.value = target;
      }
      source.connect(gain);
      const bus = this.buses.get(cue.bus);
      gain.connect(bus ?? this.ctx.destination);
      source.start();
      if (cue.loop) {
        this.loops.set(cueId, source);
      }
    } catch {
      // Missing or blocked audio stays silent.
    }
  }

  private async ensureManifest(): Promise<void> {
    if (this.manifest && this.buffers.size > 0) return;
    if (this.loading) {
      await this.loading;
      return;
    }
    this.loading = this.loadManifest();
    await this.loading;
  }

  private ensureBuses(): void {
    if (!this.ctx || !this.manifest) return;
    (Object.keys(this.manifest.buses) as BusName[]).forEach((name) => {
      if (this.buses.has(name) || !this.ctx) return;
      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 1;
      gain.connect(this.ctx.destination);
      this.buses.set(name, gain);
    });
  }

  private mergeManifest(base: AudioManifest | null, next: AudioManifest): AudioManifest {
    if (!base) {
      return {
        ...next,
        cues: [...next.cues],
        groups: { ...next.groups },
        buses: { ...next.buses },
      };
    }
    const cueIds = new Set(base.cues.map((cue) => cue.id));
    return {
      pack: `${base.pack}+${next.pack}`,
      version: next.version || base.version,
      sampleRate: next.sampleRate || base.sampleRate,
      buses: { ...base.buses, ...next.buses },
      cues: [...base.cues, ...next.cues.filter((cue) => !cueIds.has(cue.id))],
      groups: { ...base.groups, ...next.groups },
    };
  }

  private async loadPack(pack: (typeof PACKS)[number]): Promise<AudioManifest | null> {
    try {
      const response = await fetch(pack.manifestUrl);
      if (!response.ok) return null;
      const parsed = (await response.json()) as AudioManifest;
      if (!parsed?.cues || !parsed.buses) return null;
      parsed.groups = parsed.groups ?? {};
      parsed.cues.forEach((cue) => this.cueDirs.set(cue.id, pack.assetDir));
      return parsed;
    } catch {
      return null;
    }
  }

  private async loadManifest(): Promise<void> {
    try {
      let merged: AudioManifest | null = null;
      for (const pack of PACKS) {
        const parsed = await this.loadPack(pack);
        if (parsed) merged = this.mergeManifest(merged, parsed);
      }
      if (!merged) {
        this.manifest = null;
        return;
      }
      this.manifest = merged;
      this.ensureBuses();
      await Promise.all(
        merged.cues.map(async (cue) => {
          const file = pickFile(cue.files);
          const dir = this.cueDirs.get(cue.id);
          if (!file || !dir || !this.ctx) return;
          try {
            const audio = await fetch(`${dir}${file}`);
            if (!audio.ok) return;
            const data = await audio.arrayBuffer();
            const buffer = await this.ctx.decodeAudioData(data.slice(0));
            this.buffers.set(cue.id, buffer);
          } catch {
            // Individual clips may fail to decode on this browser.
          }
        }),
      );
    } catch {
      this.manifest = null;
    }
  }
}

export const worldAudio = new WorldAudio();
