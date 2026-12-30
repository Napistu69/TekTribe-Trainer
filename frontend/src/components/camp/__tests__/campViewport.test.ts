import { readFileSync } from 'fs';
import { resolve } from 'path';

const srcRoot = resolve(__dirname, '../../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('lazy camp sanctuary viewport', () => {
  it('lazy-loads CampSanctuary3D into the reserved roster slot without pulling Three into CampView', () => {
    const camp = readSrc('views/CampView.tsx');
    expect(camp).toContain('data-camp-viewport="roster"');
    expect(camp).toContain("lazy(() => import('../components/camp/CampSanctuary3D'))");
    expect(camp).toContain('<Suspense');
    expect(camp).toContain('<CampSanctuary3D');
    expect(camp).toContain('companions={roamingCompanions}');
    expect(camp).toContain('filterRoamingHabitatCompanions');
    expect(camp).toContain('onToggleHabitat');
    expect(camp).toContain('camp-habitat-bar');
    expect(camp).toContain('filterHabitatCompanions');
    const habitat = readSrc('components/camp/campHabitatSelection.ts');
    expect(habitat).toContain('tektribe.camp.habitatIds.v1');
    expect(camp).not.toMatch(/from ['"]three['"]/);
    expect(camp).not.toMatch(/@react-three\/fiber/);
    expect(camp).not.toMatch(/import CampSanctuary3D/);
  });

  it('keeps CampHub and App free of direct Three.js imports', () => {
    const hub = readSrc('views/CampHubView.tsx');
    const app = readSrc('App.tsx');
    expect(hub).not.toMatch(/from ['"]three['"]/);
    expect(app).not.toMatch(/from ['"]three['"]/);
    expect(app).toContain("lazy(() => import('./views/WorldView'))");
  });

  it('builds a fresh Ember-Hearth viewport with overlay controls, fallback, and disposal', () => {
    const viewport = readSrc('components/camp/CampSanctuary3D.tsx');
    const scene = readSrc('components/camp/campEmberHearth.ts');
    const assets = readSrc('components/camp/campPropAssets.ts');
    const guides = readSrc('components/camp/campShepherdGuides.ts');
    expect(viewport).toContain('Reset View');
    expect(viewport).toContain('Expand');
    expect(viewport).toContain('Compact');
    expect(viewport).toContain('canUseWebGL');
    expect(viewport).toContain('forceContextLoss');
    expect(viewport).toContain('cancelAnimationFrame');
    expect(viewport).toContain('loadOptionalGLB');
    expect(viewport).toContain('buildProceduralCreature');
    expect(viewport).toContain('CAMP_SHEPHERD_GUIDES');
    expect(viewport).toContain('AnimationMixer');
    expect(viewport).toContain('cloneGltfScene');
    expect(viewport).toContain("actor.look.plan === 'dilo'");
    expect(viewport).toContain("actor.look.plan === 'carno'");
    expect(viewport).toContain("actor.look.plan === 'spino'");
    expect(viewport).toContain('look.yawOffset');
    expect(viewport).toContain('look.hoverY');
    expect(viewport).toContain('dressCampCreature');
    expect(viewport).toContain('plantOnSurface');
    expect(viewport).toContain('campShepherd');
    expect(viewport).toContain('data-camp-shepherd-callout');
    expect(viewport).toContain('dressCampPropGlbs');
    expect(viewport).toContain('shadowMap.enabled = true');
    expect(viewport).toContain('syncActors');
    expect(viewport).toContain('selectVisibleCampCompanions(companionsRef.current, activeRef.current)');
    expect(viewport).toContain('CAMP_MAX_VISIBLE');
    expect(viewport).not.toContain('spawnCampActors([companion]');
    expect(viewport).toContain('disposeLiveActor');
    expect(viewport).toContain('0 in habitat');
    expect(viewport).toContain('emptyPrompt');
    expect(guides).toContain('feathered-shepherd_v02.glb');
    expect(guides).toContain('furry-shepherd_v02.glb');
    expect(scene).toContain('ember-hearth-clearing');
    expect(scene).not.toContain('hearth-flagstone');
    expect(scene).toContain('inwardYaw(CAMP_SHELTER.x, CAMP_SHELTER.z)');
    expect(scene).toContain('inwardYaw(CAMP_TROUGH.x, CAMP_TROUGH.z)');
    expect(scene).toContain('#ff8c3a');
    expect(scene).toContain('#E8C46A');
    expect(scene).toContain('sanctuary-beacon');
    expect(scene).toContain('ae-relic_v02.glb');
    expect(scene).toContain('moss-glade');
    expect(scene).toContain('prop-feathered-perch');
    expect(scene).toContain('prop-furry-plinth');
    expect(assets).toContain('camp-hearth_v03.glb');
    expect(assets).toContain('camp-shelter_v02.glb');
    expect(assets).toContain('camp-standing-stone_v02.glb');
    expect(assets).toContain('camp-trough_v03.glb');
    expect(assets).toContain('camp-beacon-plinth_v03.glb');
    expect(scene).toContain('cloneGltfScene');
    expect(scene).toContain('CAMP_HEARTH_GLB');
    expect(scene).toContain('CAMP_STANDING_STONE_GLB');
    expect(scene).not.toContain('Stonecrest');
    expect(viewport).not.toContain('EffectComposer');
    expect(viewport).not.toContain('UnrealBloom');
    expect(scene).not.toContain('EffectComposer');
    expect(scene).not.toContain('UnrealBloom');
    expect(viewport).toContain("scene.background = new THREE.Color('#16101c')");
    expect(viewport).toContain("FogExp2('#1a1424', 0.038)");
    expect(viewport).toContain('setClearColor(0x16101c, 1)');
    expect(viewport).toContain('PerspectiveCamera(42, 1, 0.1, 60)');
    expect(viewport).not.toContain('createCampValleySkyDome');
    expect(viewport).not.toContain('campValleySky');
    expect(viewport).not.toContain('camp_ember_valley_sky');
  });
});
