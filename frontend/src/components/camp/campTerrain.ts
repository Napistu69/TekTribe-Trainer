/** Procedural Ember-Hearth clearing terrain helpers — unit-testable, no WebGL. */

export const CAMP_TERRAIN_SKIRT = 2.35;
export const CAMP_TERRAIN_TEXTURE_SIZE = 256;

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise2(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = fade(x - x0);
  const fz = fade(z - z0);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

export function fbm2(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / Math.max(norm, 1e-6);
}

export function clearingElevation(x: number, z: number, clearingRadius: number): number {
  const radial = Math.hypot(x, z);
  const undulation = (fbm2(x * 0.42, z * 0.42) - 0.5) * 0.11
    + (fbm2(x * 1.15 + 8.2, z * 1.15 - 3.4) - 0.5) * 0.035;
  const hearthBowl = radial < 2.15 ? -((2.15 - radial) / 2.15) * 0.028 : 0;
  const rimLift = radial > clearingRadius - 1.15
    ? Math.min(1, (radial - (clearingRadius - 1.15)) / 1.15) * 0.1
    : 0;
  const skirtT = radial > clearingRadius
    ? Math.min(1, (radial - clearingRadius) / CAMP_TERRAIN_SKIRT)
    : 0;
  const skirtDrop = skirtT * skirtT * 0.62;
  return undulation + hearthBowl + rimLift - skirtDrop;
}

export function clearingRadialFade(x: number, z: number, clearingRadius: number): number {
  const radial = Math.hypot(x, z);
  if (radial <= clearingRadius - 0.15) return 1;
  const t = Math.min(1, (radial - (clearingRadius - 0.15)) / (CAMP_TERRAIN_SKIRT + 0.15));
  return Math.max(0, 1 - t * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function clearingAlbedoRgb(
  u: number,
  v: number,
  clearingRadius: number,
  worldRadius: number,
): [number, number, number] {
  const x = (u * 2 - 1) * worldRadius;
  const z = (v * 2 - 1) * worldRadius;
  const radial = Math.hypot(x, z);
  const moss = fbm2(x * 1.8, z * 1.8);
  const grit = fbm2(x * 6.4 + 2.1, z * 6.4 - 5.7);
  const fade = clearingRadialFade(x, z, clearingRadius);

  let r = mix(58, 86, moss);
  let g = mix(72, 104, moss);
  let b = mix(42, 58, moss);

  r = mix(r, r + 18, grit * 0.35);
  g = mix(g, g + 12, grit * 0.28);

  if (radial < 2.55) {
    const stone = fbm2(x * 3.4, z * 3.4);
    const blend = Math.max(0, 1 - radial / 2.55);
    r = mix(r, mix(42, 62, stone), blend * 0.82);
    g = mix(g, mix(40, 56, stone), blend * 0.82);
    b = mix(b, mix(38, 52, stone), blend * 0.82);
  }

  const duskR = 26;
  const duskG = 20;
  const duskB = 36;
  r = mix(duskR, r, fade);
  g = mix(duskG, g, fade);
  b = mix(duskB, b, fade);
  return [clampByte(r), clampByte(g), clampByte(b)];
}

export function buildClearingAlbedoPixels(
  size = CAMP_TERRAIN_TEXTURE_SIZE,
  clearingRadius: number,
  worldRadius: number,
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / (size - 1);
      const v = y / (size - 1);
      const [r, g, b] = clearingAlbedoRgb(u, v, clearingRadius, worldRadius);
      const i = (y * size + x) * 4;
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}
