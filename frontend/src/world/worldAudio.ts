const MANIFEST_URL = '/assets/audio/stonecrest-edge/audio-manifest.json';

type Manifest = {
  clips?: Record<string, string>;
};

class WorldAudio {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private manifest: Manifest | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading: Promise<void> | null = null;

  unlock(): void {
    if (this.unlocked) return;
    const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = this.ctx ?? new Ctor();
    void this.ctx.resume().catch(() => undefined);
    this.unlocked = true;
    void this.ensureManifest();
  }

  play(clipId: string): void {
    if (!this.unlocked) this.unlock();
    void this.ensureManifest().then(() => {
      const buffer = this.buffers.get(clipId);
      if (!buffer || !this.ctx) return;
      try {
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.ctx.destination);
        source.start();
      } catch {
        // Missing or blocked audio stays silent.
      }
    });
  }

  private async ensureManifest(): Promise<void> {
    if (this.manifest || this.loading) {
      await this.loading;
      return;
    }
    this.loading = this.loadManifest();
    await this.loading;
  }

  private async loadManifest(): Promise<void> {
    try {
      const response = await fetch(MANIFEST_URL);
      if (!response.ok) {
        this.manifest = { clips: {} };
        return;
      }
      this.manifest = (await response.json()) as Manifest;
      const clips = this.manifest.clips ?? {};
      await Promise.all(
        Object.entries(clips).map(async ([id, url]) => {
          try {
            const audio = await fetch(url);
            if (!audio.ok || !this.ctx) return;
            const data = await audio.arrayBuffer();
            const buffer = await this.ctx.decodeAudioData(data.slice(0));
            this.buffers.set(id, buffer);
          } catch {
            // Individual clips may not be committed yet.
          }
        }),
      );
    } catch {
      this.manifest = { clips: {} };
    }
  }
}

export const worldAudio = new WorldAudio();
