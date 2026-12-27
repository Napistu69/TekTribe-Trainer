import { readFileSync } from 'fs';
import { resolve } from 'path';

const srcRoot = resolve(__dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('Parasaur v08 field companion rig', () => {
  it('wires parasaur_v08.glb with Idle, Walk, and SonarPing clips in /world', () => {
    const actor = readSrc('world/ParasaurActor.tsx');
    expect(actor).toContain("export const PARASAUR_GLB = '/assets/3d/creatures/parasaur_v08.glb'");
    expect(actor).toContain("export const PARASAUR_IDLE = 'Parasaur_Idle'");
    expect(actor).toContain("export const PARASAUR_WALK = 'Parasaur_Walk'");
    expect(actor).toContain("export const PARASAUR_SONAR = 'Parasaur_SonarPing'");
    expect(actor).toContain('PARASAUR_SOURCE_SIZE_M');
    expect(actor).toContain('plantParasaurFeet');
    expect(actor).not.toContain('parasaur_v03_animated.glb');
    const scene = readSrc('world/StonecrestEdgeScene.tsx');
    expect(scene).toContain('<ParasaurActor');
    expect(scene).toContain('pinging={sonarActive}');
  });
});
