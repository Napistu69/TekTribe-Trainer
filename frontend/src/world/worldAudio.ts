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
const VOLUME_KEY = 'tektribe-sound-volume';
export const SOUND_MUTE_EVENT = 'tektribe-sound-mute';
export const SOUND_VOLUME_EVENT = 'tektribe-sound-volume';
const OVERLAP_CUES = new Set(['parasaur_sonar_ping']);
const AMBIENT_LOOP = 'amb_stonecrest_edge_loop';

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

export interface WorldAudioDebugState {
  worldActive: boolean;
  loops: string[];
  activeSources: number;
  unlocked: boolean;
  muted: boolean;
  volume: number;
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

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

function readVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw == null || raw === '') return 1;
    return clampVolume(Number(raw));
  } catch {
    return 1;
  }
}

class WorldAudio {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private muted = typeof window !== 'undefined' ? readMuted() : false;
  private volume = typeof window !== 'undefined' ? readVolume() : 1;
  private manifest: AudioManifest | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private cueDirs = new Map<string, string>();
  private buses = new Map<BusName, GainNode>();
  private master: GainNode | null = null;
  private lastGroupPick = new Map<string, string>();
  private loops = new Map<string, AudioBufferSourceNode>();
  private sources = new Set<AudioBufferSourceNode>();
  private hatchNodes: AudioScheduledSourceNode[] = [];
  private loading: Promise<void> | null = null;
  private worldActive = false;
  private generation = 0;

  constructor() {
    if (typeof window === 'undefined') return;
    const sync = () => {
      this.volume = readVolume();
      this.applyMuted(readMuted(), false);
    };
    window.addEventListener(SOUND_MUTE_EVENT, sync);
    window.addEventListener(SOUND_VOLUME_EVENT, sync);
    window.addEventListener('storage', (event) => {
      if (event.key === MUTE_KEY || event.key === VOLUME_KEY || event.key === null) sync();
    });
  }

  enterWorld(): void {
    this.worldActive = true;
    this.generation += 1;
    this.unlock();
    this.play(AMBIENT_LOOP);
  }

  stopAll(): void {
    this.worldActive = false;
    this.generation += 1;
    this.loops.forEach((source) => this.stopSource(source));
    this.sources.forEach((source) => this.stopSource(source));
    this.loops.clear();
    this.sources.clear();
  }

  dispose(): void {
    this.stopAll();
  }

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
    const gen = this.generation;
    void this.ensureManifest().then(() => {
      if (!this.worldActive || gen !== this.generation) return;
      this.play(AMBIENT_LOOP);
    });
  }

  isMuted(): boolean {
    this.muted = readMuted();
    return this.muted;
  }

  getVolume(): number {
    this.volume = readVolume();
    return this.volume;
  }

  setVolume(volume: number): void {
    const next = clampVolume(volume);
    this.volume = next;
    try {
      window.localStorage.setItem(VOLUME_KEY, String(next));
    } catch {
      // Ignore storage failures; volume still applies for this session.
    }
    this.applyOutputGain(true);
    try {
      window.dispatchEvent(new CustomEvent(SOUND_VOLUME_EVENT, { detail: { volume: next } }));
    } catch {
      // Event dispatch is best-effort.
    }
  }

  setMuted(muted: boolean): void {
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage failures; mute still applies for this session.
    }
    this.applyMuted(muted, true);
    try {
      window.dispatchEvent(new CustomEvent(SOUND_MUTE_EVENT, { detail: { muted } }));
    } catch {
      // Event dispatch is best-effort.
    }
  }

  play(id: string): void {
    if (this.isMuted()) return;
    if (!this.unlocked) this.unlock();
    const gen = this.generation;
    void this.ensureManifest().then(() => {
      if (gen !== this.generation) return;
      const cueId = this.resolveCueId(id);
      if (!cueId) return;
      const cue = this.manifest?.cues.find((item) => item.id === cueId);
      if (cue?.loop && !this.worldActive) return;
      this.playCue(cueId);
    });
  }

  playDamped(id: string): void {
    if (this.isMuted()) return;
    if (!this.unlocked) this.unlock();
    const gen = this.generation;
    void this.ensureManifest().then(() => {
      if (gen !== this.generation) return;
      const cueId = this.resolveCueId(id);
      if (!cueId) return;
      this.playCue(cueId, { gain: 0.35, rate: 0.72 });
    });
  }

  playParasaurSonar(): void {
    this.play('parasaur_sonar_ping');
  }

  stopHatchSfx(): void {
    this.hatchNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        // Already stopped.
      }
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    });
    this.hatchNodes = [];
  }

  playHatchSfx(): void {
    if (this.isMuted() || this.getVolume() <= 0) return;
    if (!this.unlocked) this.unlock();
    if (!this.ctx) return;
    this.stopHatchSfx();
    this.ensureMaster();
    const ctx = this.ctx;
    const dest = this.master ?? ctx.destination;
    const now = ctx.currentTime;

    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'triangle';
    crack.frequency.setValueAtTime(420, now);
    crack.frequency.exponentialRampToValueAtTime(90, now + 0.09);
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    crack.connect(crackGain);
    crackGain.connect(dest);
    crack.start(now);
    crack.stop(now + 0.12);
    this.hatchNodes.push(crack);

    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.7), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

    const rattle = ctx.createBufferSource();
    rattle.buffer = noise;
    const rattleFilter = ctx.createBiquadFilter();
    rattleFilter.type = 'bandpass';
    rattleFilter.frequency.value = 1800;
    rattleFilter.Q.value = 0.8;
    const rattleGain = ctx.createGain();
    rattleGain.gain.setValueAtTime(0.0001, now);
    rattleGain.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
    rattleGain.gain.exponentialRampToValueAtTime(0.05, now + 0.24);
    rattleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    rattle.connect(rattleFilter);
    rattleFilter.connect(rattleGain);
    rattleGain.connect(dest);
    rattle.start(now);
    rattle.stop(now + 0.32);
    this.hatchNodes.push(rattle);

    const shatter = ctx.createBufferSource();
    shatter.buffer = noise;
    const shatterFilter = ctx.createBiquadFilter();
    shatterFilter.type = 'lowpass';
    shatterFilter.frequency.setValueAtTime(3200, now + 0.26);
    shatterFilter.frequency.exponentialRampToValueAtTime(280, now + 0.78);
    const shatterGain = ctx.createGain();
    shatterGain.gain.setValueAtTime(0.0001, now + 0.26);
    shatterGain.gain.exponentialRampToValueAtTime(0.28, now + 0.29);
    shatterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);
    shatter.connect(shatterFilter);
    shatterFilter.connect(shatterGain);
    shatterGain.connect(dest);
    shatter.start(now + 0.26);
    shatter.stop(now + 0.84);
    this.hatchNodes.push(shatter);

    const sparkle = ctx.createOscillator();
    const sparkleGain = ctx.createGain();
    sparkle.type = 'sine';
    sparkle.frequency.setValueAtTime(880, now + 0.3);
    sparkle.frequency.exponentialRampToValueAtTime(1480, now + 0.52);
    sparkleGain.gain.setValueAtTime(0.0001, now + 0.3);
    sparkleGain.gain.exponentialRampToValueAtTime(0.08, now + 0.34);
    sparkleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    sparkle.connect(sparkleGain);
    sparkleGain.connect(dest);
    sparkle.start(now + 0.3);
    sparkle.stop(now + 0.72);
    this.hatchNodes.push(sparkle);
  }

  getDebugState(): WorldAudioDebugState {
    return {
      worldActive: this.worldActive,
      loops: [...this.loops.keys()],
      activeSources: this.sources.size,
      unlocked: this.unlocked,
      muted: this.isMuted(),
      volume: this.getVolume(),
    };
  }

  private outputGain(): number {
    return this.isMuted() || this.getVolume() <= 0 ? 0 : this.getVolume();
  }

  private rampGain(param: AudioParam, value: number, smooth: boolean): void {
    if (!this.ctx || !smooth) {
      param.value = value;
      return;
    }
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + 0.06);
  }

  private applyOutputGain(smooth: boolean): void {
    const gain = this.outputGain();
    if (this.master) this.rampGain(this.master.gain, gain, smooth);
    this.buses.forEach((bus) => {
      this.rampGain(bus.gain, this.isMuted() ? 0 : 1, smooth);
    });
  }

  private applyMuted(muted: boolean, resumeAmbient: boolean): void {
    this.muted = muted;
    this.applyOutputGain(true);
    if (!muted && this.getVolume() <= 0) {
      this.stopHatchSfx();
    }
    if (muted) {
      this.loops.forEach((source) => this.stopSource(source));
      this.sources.forEach((source) => this.stopSource(source));
      this.loops.clear();
      this.sources.clear();
      this.stopHatchSfx();
      return;
    }
    if (resumeAmbient && this.worldActive) {
      this.play(AMBIENT_LOOP);
    }
  }

  private stopSource(source: AudioBufferSourceNode): void {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
    try {
      source.disconnect();
    } catch {
      // Already disconnected.
    }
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
    if (this.isMuted()) return;
    const cue = this.manifest?.cues.find((item) => item.id === cueId);
    const buffer = this.buffers.get(cueId);
    if (!cue || !buffer || !this.ctx) return;
    if (cue.loop && !this.worldActive) return;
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
      gain.connect(bus ?? this.master ?? this.ctx.destination);
      source.onended = () => {
        this.sources.delete(source);
        if (cue.loop && this.loops.get(cueId) === source) this.loops.delete(cueId);
      };
      source.start();
      this.sources.add(source);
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

  private ensureMaster(): void {
    if (!this.ctx || this.master) return;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.outputGain();
    this.master.connect(this.ctx.destination);
  }

  private ensureBuses(): void {
    if (!this.ctx || !this.manifest) return;
    this.ensureMaster();
    (Object.keys(this.manifest.buses) as BusName[]).forEach((name) => {
      if (this.buses.has(name) || !this.ctx) return;
      const gain = this.ctx.createGain();
      gain.gain.value = this.isMuted() ? 0 : 1;
      gain.connect(this.master ?? this.ctx.destination);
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
    const gen = this.generation;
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
            if (!this.ctx) return;
            const buffer = await this.ctx.decodeAudioData(data.slice(0));
            this.buffers.set(cue.id, buffer);
          } catch {
            // Individual clips may fail to decode on this browser.
          }
        }),
      );
      if (gen !== this.generation && !this.worldActive) {
        this.loops.forEach((source) => this.stopSource(source));
        this.loops.clear();
      }
    } catch {
      this.manifest = null;
    }
  }
}

function getWorldAudio(): WorldAudio {
  if (typeof window === 'undefined') return new WorldAudio();
  const host = window as typeof window & { __tektribeWorldAudio?: WorldAudio };
  host.__tektribeWorldAudio ??= new WorldAudio();
  return host.__tektribeWorldAudio;
}

export const worldAudio = getWorldAudio();

declare global {
  interface Window {
    __tektribeAudio?: WorldAudioDebugState;
  }
}

if (typeof window !== 'undefined') {
  const publish = () => {
    window.__tektribeAudio = worldAudio.getDebugState();
  };
  publish();
  window.setInterval(publish, 250);
}
