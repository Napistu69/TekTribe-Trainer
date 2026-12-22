export type OverseerScanBucket = 'standard' | 'rare' | 'dodo' | 'ankylo';

export const OVERSEER_SCAN_LINES: Record<OverseerScanBucket, readonly string[]> = {
  standard: [
    'Petra holds her breath in layers here — read the seam before the swing.',
    'Clean shale at the surface, deeper warmth underneath. Steady rhythm opens it.',
    'The 532 nm sweep shows a clean fault line. No force needed, only timing.',
    'Copper trace just beneath the crust — patina still breathing through the stone.',
    'Thin ridge rock, honest yield. Even small chips build the first shelter.',
    'We are reading low-frequency resonance along this face. Worth a careful tap.',
  ],
  rare: [
    'Hold — Stonecrest Crystal humming inside the seam. Clear aperture, high resonance.',
    'Rare frequency ahead. A crystal pocket is catching the Zero Point light.',
    'Wait — luminous threads inside hollow stone. Mykes has woven a Mycelial Geode here.',
    'That glow is not synthetic. We are looking at a living pocket of the Mutual Mesh.',
    'Deep vein signature — Petra and Mykes met right under this ridge. Handle gently.',
  ],
  dodo: [
    'Good eye from the Dodo — luck always notices what haste walks past.',
    'The Dodo scratched loose a second glint at the edge of the seam.',
    'Curious beak, sharp fortune — the Dodo turned up an extra pocket.',
    "Never underestimate a Dodo's wander. We would have missed that shard without it.",
  ],
  ankylo: [
    'Steady tail-strike from the Ankylo — the whole vein opened on the first cadence.',
    'The Ankylo caught the scent of copper before our lamp even settled.',
    'Heavy armor, gentle precision. The Ankylo cracked the hard shell clean through.',
    'Ankylo resonance on the rock face — extra ore loosened, and it looks pleased with the crunch.',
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
