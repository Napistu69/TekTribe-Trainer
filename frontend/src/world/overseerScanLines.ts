export type OverseerScanBucket = 'standard' | 'rare' | 'dodo' | 'ankylo';

export const OVERSEER_SCAN_LINES: Record<OverseerScanBucket, readonly string[]> = {
  standard: [
    'Stone seam nearby.',
    'Copper trace ahead.',
    'Crystal signal locked.',
    'Clear perimeter.',
    'Shale ridge ahead.',
    'Buried vein—use Sonar.',
  ],
  rare: [
    'Geode resonance detected.',
    'Rare seam—6m.',
    'Crystal pocket locked.',
    'Geode signal strong.',
    'Rare vein ahead.',
  ],
  dodo: [
    'Companion ready.',
    'Dodo found extra.',
    'Bonus pocket marked.',
    'Dodo luck hit.',
  ],
  ankylo: [
    'Companion ready.',
    'Ankylo cracked shell.',
    'Vein opened clean.',
    'Extra ore loose.',
  ],
};

export function pickOverseerScanLine(bucket: OverseerScanBucket, used: Set<string>): string {
  const pool = OVERSEER_SCAN_LINES[bucket];
  let available = pool.filter((line) => !used.has(line));
  if (available.length === 0) {
    used.clear();
    available = [...pool];
  }
  const line = available[Math.floor(Math.random() * available.length)] ?? pool[0];
  used.add(line);
  return line;
}
