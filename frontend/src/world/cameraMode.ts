export type CameraMode = 'isometric' | 'firstPerson';

export const CAMERA_MODE_KEY = 'tektribe_world_camera_mode';

export const FP_EYE_HEIGHT = 1.65;
export const FP_FOV = 68;
export const FP_NEAR = 0.08;
export const FP_FAR = 220;
export const FP_WALK_SPEED = 5.2;
export const FP_SPRINT_SPEED = 7.4;
export const FP_HARVEST_RANGE = 4.5;
export const FP_PITCH_MIN = (-75 * Math.PI) / 180;
export const FP_PITCH_MAX = (70 * Math.PI) / 180;
export const FP_LOOK_SENS = 0.0022;
export const FP_FOG = '#D9C3A3';
export const FP_FOG_NEAR = 35;
export const FP_FOG_FAR = 160;

export function readStoredCameraMode(): CameraMode {
  try {
    const stored = window.localStorage.getItem(CAMERA_MODE_KEY);
    if (stored === 'firstPerson' || stored === 'isometric') return stored;
  } catch {
    // Ignore storage failures and keep the isometric default.
  }
  return 'isometric';
}

export function persistCameraMode(mode: CameraMode): void {
  try {
    window.localStorage.setItem(CAMERA_MODE_KEY, mode);
  } catch {
    // Mode still applies for this session.
  }
}

export function clampPitch(pitch: number): number {
  return Math.max(FP_PITCH_MIN, Math.min(FP_PITCH_MAX, pitch));
}

export function avatarYawToLookYaw(avatarYaw: number): number {
  return avatarYaw + Math.PI;
}

export function lookYawToAvatarYaw(lookYaw: number): number {
  return lookYaw + Math.PI;
}

export function cameraRelativeAxes(
  axisX: number,
  axisZ: number,
  lookYaw: number,
): { x: number; z: number } {
  const sin = Math.sin(lookYaw);
  const cos = Math.cos(lookYaw);
  return {
    x: axisX * cos + axisZ * sin,
    z: -axisX * sin + axisZ * cos,
  };
}

export const NODE_PROMPT_NAME: Record<string, string> = {
  stone_outcrop: 'Stone Outcrop',
  copper_vein: 'Copper Vein',
  stonecrest_crystal: 'Stonecrest Crystal',
  mycelial_geode: 'Mycelial Geode',
};
