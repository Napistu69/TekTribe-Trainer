export const PALETTE = {
  hemiSky: '#E9D3AE',
  hemiGround: '#5A4634',
  hemiIntensity: 0.85,
  sun: '#FFD9A6',
  sunIntensity: 2.6,
  sunPosition: [-14, 22, 9] as [number, number, number],
  fog: '#C9AE86',
  fogNear: 38,
  fogFar: 95,
  ground: '#7D6A50',
  groundRoughness: 0.94,
  groundMetalness: 0,
  path: '#A0835C',
  cliffLight: '#8A6B4E',
  cliffDark: '#5E4836',
  stream: '#5F7F78',
  foliage: '#4F5A38',
  blobShadow: '#2A2118',
  scanPulse: '#7FC8C4',
  outOfTierRing: '#8E7456',
  overseerRing: '#6FA36A',
  exposure: 1.05,
} as const;

export const NODE_LOOK = {
  stone_outcrop: {
    color: '#A79C8C',
    emissive: '#E6D3AE',
    emissiveIdle: 0.0,
    emissiveActive: 0.35,
  },
  copper_vein: {
    color: '#6B5A4B',
    accent: '#B8733A',
    emissive: '#E08A3C',
    emissiveIdle: 0.12,
    emissiveActive: 0.9,
  },
  stonecrest_crystal: {
    color: '#6FBFC4',
    emissive: '#5FD3DC',
    emissiveIdle: 0.35,
    emissiveActive: 1.2,
  },
  mycelial_geode: {
    color: '#5A4A3C',
    emissive: '#E8C46A',
    emissiveIdle: 0.0,
    emissiveActive: 1.3,
  },
} as const;

export const CAMERA = {
  elevationDeg: 50,
  azimuthDeg: 45,
  distance: 28,
  zoomMin: 0.8,
  zoomMax: 1.4,
  zoomDefault: 1,
} as const;
