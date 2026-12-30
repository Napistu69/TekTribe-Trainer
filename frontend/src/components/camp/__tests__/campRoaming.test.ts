import {
  CAMP_HEARTH_KEEP_OUT,
  CAMP_MAX_VISIBLE,
  CAMP_WORLD,
  actorInsideKeepOut,
  dist,
  isBlocked,
  mulberry32,
  wrapAngle,
  selectVisibleCampCompanions,
  spawnCampActors,
  tickCampRoaming,
  triggerCampCare,
  triggerCampGreeting,
  type CampCompanionSeed,
} from '../campRoaming';
import {
  CAMP_ALLO_BITE_SLASH,
  CAMP_ALLO_GLB,
  CAMP_ALLO_IDLE,
  CAMP_ALLO_SCALE,
  CAMP_ALLO_SOURCE_SIZE_M,
  CAMP_ALLO_WALK,
  CAMP_ARGENT_DIVE_SWOOP,
  CAMP_ARGENT_FLY,
  CAMP_ARGENT_GLB,
  CAMP_ARGENT_HOVER_Y,
  CAMP_ARGENT_IDLE,
  CAMP_ARGENT_SCALE,
  CAMP_ARGENT_SOURCE_SIZE_M,
  CAMP_CARNO_GLB,
  CAMP_CARNO_HEADBUTT,
  CAMP_CARNO_IDLE,
  CAMP_CARNO_SCALE,
  CAMP_CARNO_SOURCE_SIZE_M,
  CAMP_CARNO_WALK,
  CAMP_DILO_GLB,
  CAMP_DILO_IDLE,
  CAMP_DILO_SCALE,
  CAMP_DILO_SOURCE_SIZE_M,
  CAMP_DILO_SPIT,
  CAMP_DILO_WALK,
  CAMP_GLB_SPECIES,
  CAMP_MANTIS_GLB,
  CAMP_MANTIS_IDLE,
  CAMP_MANTIS_SCALE,
  CAMP_MANTIS_SCYTHE_LEAP,
  CAMP_MANTIS_SOURCE_SIZE_M,
  CAMP_MANTIS_WALK,
  CAMP_PARASAUR_GLB,
  CAMP_PARASAUR_IDLE,
  CAMP_PARASAUR_SCALE,
  CAMP_PARASAUR_SONAR_PING,
  CAMP_PARASAUR_SOURCE_SIZE_M,
  CAMP_PARASAUR_WALK,
  CAMP_PTERA_BARREL_ROLL,
  CAMP_PTERA_FLY,
  CAMP_PTERA_GLB,
  CAMP_PTERA_HOVER_Y,
  CAMP_PTERA_IDLE,
  CAMP_PTERA_SCALE,
  CAMP_PTERA_SOURCE_SIZE_M,
  CAMP_REX_GLB,
  CAMP_REX_IDLE,
  CAMP_REX_ROAR_BITE,
  CAMP_REX_SCALE,
  CAMP_REX_SOURCE_SIZE_M,
  CAMP_REX_WALK,
  CAMP_SPINO_GLB,
  CAMP_SPINO_IDLE,
  CAMP_SPINO_SCALE,
  CAMP_SPINO_SNAP_BITE,
  CAMP_SPINO_SOURCE_SIZE_M,
  CAMP_SPINO_WALK,
  CAMP_SPINO_YAW_OFFSET,
  CAMP_STEGO_GLB,
  CAMP_STEGO_IDLE,
  CAMP_STEGO_SCALE,
  CAMP_STEGO_SOURCE_SIZE_M,
  CAMP_STEGO_TAIL_SWIPE,
  CAMP_STEGO_WALK,
  CAMP_TRIKE_GLB,
  CAMP_TRIKE_HORN_CHARGE,
  CAMP_TRIKE_IDLE,
  CAMP_TRIKE_SCALE,
  CAMP_TRIKE_SOURCE_SIZE_M,
  CAMP_TRIKE_WALK,
  campActorPadding,
  campCreatureLook,
  resolveCampSpecies,
} from '../campCreatureCatalog';

const roster: CampCompanionSeed[] = [
  { uuid: 'a', species: 'dodo', name: 'Pip' },
  { uuid: 'b', species: 'raptor', name: 'Kite' },
  { uuid: 'c', species: 'parasaur', name: 'Lumen' },
  { uuid: 'd', species: 'ankylo', name: 'Bastion' },
  { uuid: 'e', species: 'stego', name: 'Moss' },
  { uuid: 'f', species: 'trike', name: 'Horn' },
  { uuid: 'g', species: 'dilo', name: 'Frill' },
  { uuid: 'h', species: 'rex', name: 'Crown' },
  { uuid: 'i', species: 'spino', name: 'Sail' },
];

describe('camp companion visibility', () => {
  it('prioritizes the active field companion and caps the clearing at three actors', () => {
    const visible = selectVisibleCampCompanions(roster, 'ankylo');
    expect(CAMP_MAX_VISIBLE).toBe(3);
    expect(visible).toHaveLength(CAMP_MAX_VISIBLE);
    expect(visible[0].species).toBe('ankylo');
    expect(visible.map((item) => item.uuid)).not.toContain('i');
    expect(visible.map((item) => item.uuid)).toEqual(['d', 'a', 'b']);
  });

  it('returns an empty clearing when the roster is empty', () => {
    expect(selectVisibleCampCompanions([], 'dodo')).toEqual([]);
    expect(spawnCampActors([], 'dodo', mulberry32(1))).toEqual([]);
  });

  it('keeps strictly three active Camp actors when four or more companions are passed', () => {
    const visible = selectVisibleCampCompanions(roster, 'spino');
    const actors = spawnCampActors(roster, 'spino', mulberry32(11));
    expect(roster.length).toBeGreaterThan(CAMP_MAX_VISIBLE);
    expect(visible).toHaveLength(3);
    expect(actors).toHaveLength(3);
    expect(visible[0].species).toBe('spino');
    expect(actors.map((actor) => actor.uuid)).toEqual(visible.map((item) => item.uuid));
    expect(actors.map((actor) => actor.uuid)).not.toContain('h');
  });
});

describe('camp roaming state machine', () => {
  it('spawns actors outside the hearth keep-out and sanctuary props', () => {
    const actors = spawnCampActors(roster.slice(0, 4), 'raptor', mulberry32(7));
    expect(actors).toHaveLength(CAMP_MAX_VISIBLE);
    actors.forEach((actor) => {
      expect(dist(actor, CAMP_WORLD.hearth)).toBeGreaterThanOrEqual(CAMP_HEARTH_KEEP_OUT);
      expect(isBlocked(actor)).toBe(false);
      expect(actorInsideKeepOut(actor)).toBe(false);
    });
  });

  it('keeps roaming companions out of the fire-ring and props over a long tick', () => {
    const rng = mulberry32(42);
    const actors = spawnCampActors(roster.slice(0, 6), 'dodo', rng);
    for (let step = 0; step < 480; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(dist(actor, CAMP_WORLD.hearth)).toBeGreaterThan(CAMP_HEARTH_KEEP_OUT - 0.05);
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
        expect(Math.hypot(actor.x, actor.z)).toBeLessThan(CAMP_WORLD.clearingRadius);
      });
    }
  });

  it('interpolates heading instead of snapping and can enter rest or forage states', () => {
    const rng = mulberry32(99);
    const actors = spawnCampActors([{ uuid: 'solo', species: 'raptor', name: 'Kite' }], 'raptor', rng);
    const startHeading = actors[0].heading;
    tickCampRoaming(actors, 0.05, rng);
    const delta = Math.abs(wrapAngle(actors[0].heading - startHeading));
    expect(delta).toBeLessThan(0.4);

    const seen = new Set<string>();
    for (let step = 0; step < 600; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      seen.add(actors[0].state);
    }
    expect(seen.has('roaming')).toBe(true);
    expect([...seen].some((state) => state === 'warming' || state === 'foraging' || state === 'social')).toBe(true);
  });

  it('records greeting and care reactions on the matching companion', () => {
    const actors = spawnCampActors(roster.slice(0, 2), 'dodo', mulberry32(3));
    triggerCampGreeting(actors, 'a');
    triggerCampCare(actors, 'b');
    expect(actors[0].greetAge).toBe(0);
    expect(actors[1].careAge).toBe(0);
    tickCampRoaming(actors, 0.05, mulberry32(3));
    expect(actors[0].greetAge).toBeGreaterThan(0);
    expect(actors[1].careAge).toBeGreaterThan(0);
  });
});

describe('camp creature catalog', () => {
  it('wires all 14 TekTribe Trainer species onto real animated GLB assets', () => {
    expect(CAMP_GLB_SPECIES).toEqual([
      'raptor',
      'dodo',
      'parasaur',
      'ankylo',
      'stego',
      'rex',
      'dilo',
      'carno',
      'trike',
      'ptera',
      'mantis',
      'allo',
      'argent',
      'spino',
    ]);
    expect(CAMP_GLB_SPECIES).toHaveLength(14);
    CAMP_GLB_SPECIES.forEach((species) => {
      const look = campCreatureLook(species);
      expect(look.glb).toMatch(/^\/assets\/3d\/creatures\/.+\.glb$/);
      expect(look.idle).toBeTruthy();
    });
    expect(campCreatureLook('raptor').glb).toBe('/assets/3d/creatures/raptor_v02.glb');
    expect(campCreatureLook('raptor').idle).toBe('Raptor_Idle');
    expect(campCreatureLook('raptor').walk).toBe('Raptor_Run');
    expect(campCreatureLook('raptor').greet).toBe('Raptor_PounceSlash');
    expect(campCreatureLook('dodo').glb).toContain('dodo_v01_animated.glb');
    expect(campCreatureLook('parasaur').glb).toBe(CAMP_PARASAUR_GLB);
    expect(campCreatureLook('ankylo').glb).toContain('ankylo_v02.glb');
    expect(campCreatureLook('rex').glb).toBe(CAMP_REX_GLB);
    expect(campCreatureLook('rex').plan).toBe('rex');
    expect(campCreatureLook('stego').plan).toBe('stego');
    expect(campCreatureLook('dilo').glb).toBe(CAMP_DILO_GLB);
    expect(campCreatureLook('dilo').plan).toBe('dilo');
    expect(campCreatureLook('carno').glb).toBe(CAMP_CARNO_GLB);
    expect(campCreatureLook('carno').plan).toBe('carno');
    expect(campCreatureLook('trike').glb).toBe(CAMP_TRIKE_GLB);
    expect(campCreatureLook('ptera').glb).toBe(CAMP_PTERA_GLB);
    expect(campCreatureLook('mantis').glb).toBe(CAMP_MANTIS_GLB);
    expect(campCreatureLook('allo').glb).toBe(CAMP_ALLO_GLB);
    expect(campCreatureLook('argent').glb).toBe(CAMP_ARGENT_GLB);
    expect(campCreatureLook('spino').glb).toBe(CAMP_SPINO_GLB);
  });

  it('maps Parasaurolophus aliases onto parasaur_v08 clips and a camp-scale footprint', () => {
    expect(resolveCampSpecies('Parasaurolophus')).toBe('parasaur');
    expect(resolveCampSpecies('para-saur')).toBe('parasaur');
    expect(campCreatureLook('parasaurolophus').glb).toBe(CAMP_PARASAUR_GLB);
    expect(campCreatureLook('parasaur').glb).toBe('/assets/3d/creatures/parasaur_v08.glb');
    expect(campCreatureLook('parasaur').idle).toBe(CAMP_PARASAUR_IDLE);
    expect(campCreatureLook('parasaur').walk).toBe(CAMP_PARASAUR_WALK);
    expect(campCreatureLook('parasaur').greet).toBe(CAMP_PARASAUR_SONAR_PING);
    expect(campCreatureLook('parasaur').idle).toBe('Parasaur_Idle');
    expect(campCreatureLook('parasaur').walk).toBe('Parasaur_Walk');
    expect(campCreatureLook('parasaur').greet).toBe('Parasaur_SonarPing');
    expect(campCreatureLook('parasaur').scale).toBe(CAMP_PARASAUR_SCALE);
    expect(CAMP_PARASAUR_SOURCE_SIZE_M).toEqual({ width: 1.576, length: 4.738, height: 2.976 });
    expect(campActorPadding('parasaur')).toBeGreaterThan(CAMP_PARASAUR_SOURCE_SIZE_M.length * CAMP_PARASAUR_SCALE * 0.45);
  });

  it('maps Stegosaurus aliases onto stego_v03 clips and a camp-scale footprint', () => {
    expect(resolveCampSpecies('Stegosaurus')).toBe('stego');
    expect(resolveCampSpecies('stego-saurus')).toBe('stego');
    expect(campCreatureLook('stegosaurus').glb).toBe(CAMP_STEGO_GLB);
    expect(campCreatureLook('stego').glb).toBe('/assets/3d/creatures/stego_v03.glb');
    expect(campCreatureLook('stego').idle).toBe(CAMP_STEGO_IDLE);
    expect(campCreatureLook('stego').walk).toBe(CAMP_STEGO_WALK);
    expect(campCreatureLook('stego').greet).toBe(CAMP_STEGO_TAIL_SWIPE);
    expect(campCreatureLook('stego').idle).toBe('Stego_Idle');
    expect(campCreatureLook('stego').walk).toBe('Stego_Walk');
    expect(campCreatureLook('stego').greet).toBe('Stego_TailSwipe');
    expect(campCreatureLook('stego').scale).toBe(CAMP_STEGO_SCALE);
    expect(CAMP_STEGO_SOURCE_SIZE_M).toEqual({ width: 0.995, length: 4.466, height: 1.919 });
    expect(campActorPadding('stego')).toBeGreaterThan(CAMP_STEGO_SOURCE_SIZE_M.length * CAMP_STEGO_SCALE * 0.45);
  });

  it('maps Tyrannosaurus aliases onto rex_v04 clips and a camp-scale footprint', () => {
    expect(resolveCampSpecies('Tyrannosaurus')).toBe('rex');
    expect(resolveCampSpecies('t_rex')).toBe('rex');
    expect(resolveCampSpecies('t-rex')).toBe('rex');
    expect(resolveCampSpecies('T Rex')).toBe('rex');
    expect(resolveCampSpecies('tyrannosaurus_rex')).toBe('rex');
    expect(campCreatureLook('tyrannosaurus').glb).toBe(CAMP_REX_GLB);
    expect(campCreatureLook('t_rex').glb).toBe('/assets/3d/creatures/rex_v04.glb');
    expect(campCreatureLook('rex').idle).toBe(CAMP_REX_IDLE);
    expect(campCreatureLook('rex').walk).toBe(CAMP_REX_WALK);
    expect(campCreatureLook('rex').greet).toBe(CAMP_REX_ROAR_BITE);
    expect(campCreatureLook('rex').idle).toBe('Rex_Idle');
    expect(campCreatureLook('rex').walk).toBe('Rex_Walk');
    expect(campCreatureLook('rex').greet).toBe('Rex_RoarBite');
    expect(campCreatureLook('rex').scale).toBe(CAMP_REX_SCALE);
    expect(CAMP_REX_SOURCE_SIZE_M).toEqual({ width: 2.145, length: 6.187, height: 2.648 });
    expect(campActorPadding('rex')).toBeGreaterThan(CAMP_REX_SOURCE_SIZE_M.length * CAMP_REX_SCALE * 0.45);
    expect(campCreatureLook('rex').scale * CAMP_REX_SOURCE_SIZE_M.height).toBeGreaterThan(
      CAMP_STEGO_SOURCE_SIZE_M.height * CAMP_STEGO_SCALE,
    );
  });

  it('maps Dilophosaurus aliases onto dilo_v03 clips and a camp-scale footprint', () => {
    expect(resolveCampSpecies('Dilophosaurus')).toBe('dilo');
    expect(resolveCampSpecies('dilo-phosaur')).toBe('dilo');
    expect(resolveCampSpecies('Dilophosaur')).toBe('dilo');
    expect(campCreatureLook('dilophosaurus').glb).toBe(CAMP_DILO_GLB);
    expect(campCreatureLook('dilo').glb).toBe('/assets/3d/creatures/dilo_v03.glb');
    expect(campCreatureLook('dilo').idle).toBe(CAMP_DILO_IDLE);
    expect(campCreatureLook('dilo').walk).toBe(CAMP_DILO_WALK);
    expect(campCreatureLook('dilo').greet).toBe(CAMP_DILO_SPIT);
    expect(campCreatureLook('dilo').idle).toBe('Dilo_Idle');
    expect(campCreatureLook('dilo').walk).toBe('Dilo_Walk');
    expect(campCreatureLook('dilo').greet).toBe('Dilo_Spit');
    expect(campCreatureLook('dilo').scale).toBe(CAMP_DILO_SCALE);
    expect(CAMP_DILO_SOURCE_SIZE_M).toEqual({ width: 0.843, length: 2.401, height: 1.177 });
    expect(campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.height).toBeGreaterThan(1.05);
    expect(campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.height).toBeLessThan(
      campCreatureLook('raptor').scale * 1.539,
    );
    expect(campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.height).toBeLessThan(
      CAMP_PARASAUR_SOURCE_SIZE_M.height * CAMP_PARASAUR_SCALE,
    );
  });

  it('maps Carnotaurus aliases onto carno_v03 clips and a camp-scale footprint', () => {
    expect(resolveCampSpecies('Carnotaurus')).toBe('carno');
    expect(resolveCampSpecies('carno-taurus')).toBe('carno');
    expect(resolveCampSpecies('Carnotaur')).toBe('carno');
    expect(campCreatureLook('carnotaurus').glb).toBe(CAMP_CARNO_GLB);
    expect(campCreatureLook('carno').glb).toBe('/assets/3d/creatures/carno_v03.glb');
    expect(campCreatureLook('carno').idle).toBe(CAMP_CARNO_IDLE);
    expect(campCreatureLook('carno').walk).toBe(CAMP_CARNO_WALK);
    expect(campCreatureLook('carno').greet).toBe(CAMP_CARNO_HEADBUTT);
    expect(campCreatureLook('carno').idle).toBe('Carno_Idle');
    expect(campCreatureLook('carno').walk).toBe('Carno_Walk');
    expect(campCreatureLook('carno').greet).toBe('Carno_Headbutt');
    expect(campCreatureLook('carno').scale).toBe(CAMP_CARNO_SCALE);
    expect(CAMP_CARNO_SOURCE_SIZE_M).toEqual({ width: 1.501, length: 4.545, height: 2.592 });
    expect(campCreatureLook('carno').scale * CAMP_CARNO_SOURCE_SIZE_M.height).toBeGreaterThan(
      campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.height,
    );
    expect(campCreatureLook('carno').scale * CAMP_CARNO_SOURCE_SIZE_M.length).toBeGreaterThan(
      campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.length,
    );
    expect(campCreatureLook('carno').scale * CAMP_CARNO_SOURCE_SIZE_M.height).toBeLessThan(
      CAMP_REX_SOURCE_SIZE_M.height * CAMP_REX_SCALE,
    );
    expect(campActorPadding('carno')).toBeGreaterThan(CAMP_CARNO_SOURCE_SIZE_M.length * CAMP_CARNO_SCALE * 0.45);
  });

  it('maps Triceratops aliases onto trike_v02 clips and a heavy-herbivore camp scale', () => {
    expect(resolveCampSpecies('Triceratops')).toBe('trike');
    expect(campCreatureLook('triceratops').glb).toBe(CAMP_TRIKE_GLB);
    expect(campCreatureLook('trike').idle).toBe(CAMP_TRIKE_IDLE);
    expect(campCreatureLook('trike').walk).toBe(CAMP_TRIKE_WALK);
    expect(campCreatureLook('trike').greet).toBe(CAMP_TRIKE_HORN_CHARGE);
    expect(campCreatureLook('trike').scale).toBe(CAMP_TRIKE_SCALE);
    expect(campCreatureLook('trike').hoverY).toBe(0);
    expect(CAMP_TRIKE_SOURCE_SIZE_M).toEqual({ width: 2.138, length: 5.806, height: 2.973 });
    expect(campCreatureLook('trike').scale * CAMP_TRIKE_SOURCE_SIZE_M.length).toBeGreaterThan(
      CAMP_STEGO_SOURCE_SIZE_M.length * CAMP_STEGO_SCALE,
    );
    expect(campActorPadding('trike')).toBeGreaterThan(CAMP_TRIKE_SOURCE_SIZE_M.length * CAMP_TRIKE_SCALE * 0.45);
  });

  it('maps Pteranodon aliases onto ptera_v02 hover/fly clips and a clearing hover height', () => {
    expect(resolveCampSpecies('Pteranodon')).toBe('ptera');
    expect(campCreatureLook('pteranodon').glb).toBe(CAMP_PTERA_GLB);
    expect(campCreatureLook('ptera').idle).toBe(CAMP_PTERA_IDLE);
    expect(campCreatureLook('ptera').walk).toBe(CAMP_PTERA_FLY);
    expect(campCreatureLook('ptera').greet).toBe(CAMP_PTERA_BARREL_ROLL);
    expect(campCreatureLook('ptera').scale).toBe(CAMP_PTERA_SCALE);
    expect(campCreatureLook('ptera').hoverY).toBe(CAMP_PTERA_HOVER_Y);
    expect(CAMP_PTERA_HOVER_Y).toBeGreaterThan(0.45);
    expect(CAMP_PTERA_SOURCE_SIZE_M).toEqual({ width: 4.997, length: 3.31, height: 3.954 });
  });

  it('maps Mantis onto mantis_v02 clips at a Raptor/Dilo camp scale', () => {
    expect(campCreatureLook('mantis').glb).toBe(CAMP_MANTIS_GLB);
    expect(campCreatureLook('mantis').idle).toBe(CAMP_MANTIS_IDLE);
    expect(campCreatureLook('mantis').walk).toBe(CAMP_MANTIS_WALK);
    expect(campCreatureLook('mantis').greet).toBe(CAMP_MANTIS_SCYTHE_LEAP);
    expect(campCreatureLook('mantis').scale).toBe(CAMP_MANTIS_SCALE);
    expect(campCreatureLook('mantis').hoverY).toBe(0);
    expect(CAMP_MANTIS_SOURCE_SIZE_M).toEqual({ width: 2.526, length: 3.2, height: 2.552 });
    expect(campCreatureLook('mantis').scale * CAMP_MANTIS_SOURCE_SIZE_M.height).toBeGreaterThan(
      campCreatureLook('dilo').scale * CAMP_DILO_SOURCE_SIZE_M.height,
    );
    expect(campCreatureLook('mantis').scale * CAMP_MANTIS_SOURCE_SIZE_M.height).toBeLessThan(
      campCreatureLook('raptor').scale * 1.539,
    );
  });

  it('maps Allosaurus aliases onto allo_v02 clips between Carno and Rex scale', () => {
    expect(resolveCampSpecies('Allosaurus')).toBe('allo');
    expect(campCreatureLook('allosaurus').glb).toBe(CAMP_ALLO_GLB);
    expect(campCreatureLook('allo').idle).toBe(CAMP_ALLO_IDLE);
    expect(campCreatureLook('allo').walk).toBe(CAMP_ALLO_WALK);
    expect(campCreatureLook('allo').greet).toBe(CAMP_ALLO_BITE_SLASH);
    expect(campCreatureLook('allo').scale).toBe(CAMP_ALLO_SCALE);
    expect(campCreatureLook('allo').hoverY).toBe(0);
    expect(CAMP_ALLO_SOURCE_SIZE_M).toEqual({ width: 2.301, length: 8.501, height: 3.314 });
    expect(campCreatureLook('allo').scale * CAMP_ALLO_SOURCE_SIZE_M.height).toBeGreaterThan(
      CAMP_CARNO_SOURCE_SIZE_M.height * CAMP_CARNO_SCALE - 0.08,
    );
    expect(campCreatureLook('allo').scale * CAMP_ALLO_SOURCE_SIZE_M.height).toBeLessThan(
      CAMP_REX_SOURCE_SIZE_M.height * CAMP_REX_SCALE + 0.02,
    );
    expect(campActorPadding('allo')).toBeGreaterThan(CAMP_ALLO_SOURCE_SIZE_M.length * CAMP_ALLO_SCALE * 0.45);
  });

  it('maps Argentavis aliases onto argent_v03 fly clips and a higher hover than Ptera', () => {
    expect(resolveCampSpecies('Argentavis')).toBe('argent');
    expect(campCreatureLook('argentavis').glb).toBe(CAMP_ARGENT_GLB);
    expect(campCreatureLook('argent').idle).toBe(CAMP_ARGENT_IDLE);
    expect(campCreatureLook('argent').walk).toBe(CAMP_ARGENT_FLY);
    expect(campCreatureLook('argent').greet).toBe(CAMP_ARGENT_DIVE_SWOOP);
    expect(campCreatureLook('argent').scale).toBe(CAMP_ARGENT_SCALE);
    expect(campCreatureLook('argent').hoverY).toBe(CAMP_ARGENT_HOVER_Y);
    expect(CAMP_ARGENT_HOVER_Y).toBeGreaterThan(CAMP_PTERA_HOVER_Y);
    expect(CAMP_ARGENT_SOURCE_SIZE_M).toEqual({ width: 5.822, length: 4.014, height: 3.766 });
  });

  it('maps Spinosaurus aliases onto spino_v03 clips with a 180° yaw so the -Z mesh faces forward', () => {
    expect(resolveCampSpecies('Spinosaurus')).toBe('spino');
    expect(campCreatureLook('spinosaurus').glb).toBe(CAMP_SPINO_GLB);
    expect(campCreatureLook('spino').idle).toBe(CAMP_SPINO_IDLE);
    expect(campCreatureLook('spino').walk).toBe(CAMP_SPINO_WALK);
    expect(campCreatureLook('spino').greet).toBe(CAMP_SPINO_SNAP_BITE);
    expect(campCreatureLook('spino').scale).toBe(CAMP_SPINO_SCALE);
    expect(campCreatureLook('spino').yawOffset).toBe(CAMP_SPINO_YAW_OFFSET);
    expect(campCreatureLook('spino').yawOffset).toBeCloseTo(Math.PI, 6);
    expect(campCreatureLook('rex').yawOffset).toBe(0);
    expect(campCreatureLook('spino').hoverY).toBe(0);
    expect(CAMP_SPINO_SOURCE_SIZE_M).toEqual({ width: 3.357, length: 8.448, height: 4.214 });
    expect(campCreatureLook('spino').scale * CAMP_SPINO_SOURCE_SIZE_M.height).toBeGreaterThan(
      CAMP_REX_SOURCE_SIZE_M.height * CAMP_REX_SCALE,
    );
    expect(campActorPadding('spino')).toBeGreaterThan(CAMP_SPINO_SOURCE_SIZE_M.length * CAMP_SPINO_SCALE * 0.45);
  });
});

describe('Parasaur roaming clearance', () => {
  it('keeps Lumen the Parasaur from clipping the hearth, trough, shelter, or standing stones', () => {
    const rng = mulberry32(19);
    const actors = spawnCampActors(
      [
        { uuid: 'lumen', species: 'parasaurolophus', name: 'Lumen' },
        { uuid: 'a', species: 'dodo', name: 'Pip' },
        { uuid: 'd', species: 'ankylo', name: 'Bastion' },
      ],
      'parasaur',
      rng,
    );
    expect(actors[0].species).toBe('parasaurolophus');
    for (let step = 0; step < 520; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
      });
    }
  });
});

describe('Tyrannosaurus roaming clearance', () => {
  it('keeps Crown the Rex from clipping the hearth, trough, shelter, or standing stones', () => {
    const rng = mulberry32(27);
    const actors = spawnCampActors(
      [
        { uuid: 'crown', species: 'tyrannosaurus_rex', name: 'Crown' },
        { uuid: 'a', species: 'dodo', name: 'Pip' },
        { uuid: 'e', species: 'stego', name: 'Moss' },
      ],
      'rex',
      rng,
    );
    expect(actors[0].species).toBe('tyrannosaurus_rex');
    for (let step = 0; step < 520; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
      });
    }
  });
});

describe('Carnotaurus roaming clearance', () => {
  it('keeps Horn the Carnotaurus from clipping the hearth, trough, shelter, or standing stones', () => {
    const rng = mulberry32(41);
    const actors = spawnCampActors(
      [
        { uuid: 'horn', species: 'carnotaurus', name: 'Horn' },
        { uuid: 'a', species: 'dodo', name: 'Pip' },
        { uuid: 'b', species: 'raptor', name: 'Kite' },
      ],
      'carno',
      rng,
    );
    expect(actors[0].species).toBe('carnotaurus');
    for (let step = 0; step < 520; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
      });
    }
  });
});

describe('Dilophosaurus roaming clearance', () => {
  it('keeps Frill the Dilophosaurus from clipping the hearth, trough, shelter, or standing stones', () => {
    const rng = mulberry32(33);
    const actors = spawnCampActors(
      [
        { uuid: 'frill', species: 'dilophosaurus', name: 'Frill' },
        { uuid: 'a', species: 'dodo', name: 'Pip' },
        { uuid: 'b', species: 'raptor', name: 'Kite' },
      ],
      'dilo',
      rng,
    );
    expect(actors[0].species).toBe('dilophosaurus');
    for (let step = 0; step < 520; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
      });
    }
  });
});

describe('Stegosaurus roaming clearance', () => {
  it('keeps Moss the Stegosaurus from clipping the hearth, trough, shelter, or standing stones', () => {
    const rng = mulberry32(21);
    const actors = spawnCampActors(
      [
        { uuid: 'moss', species: 'stegosaurus', name: 'Moss' },
        { uuid: 'a', species: 'dodo', name: 'Pip' },
        { uuid: 'd', species: 'ankylo', name: 'Bastion' },
      ],
      'stego',
      rng,
    );
    expect(actors[0].species).toBe('stegosaurus');
    for (let step = 0; step < 520; step += 1) {
      tickCampRoaming(actors, 0.05, rng);
      actors.forEach((actor) => {
        expect(actorInsideKeepOut(actor)).toBe(false);
        expect(isBlocked(actor, CAMP_WORLD, campActorPadding(actor.species))).toBe(false);
      });
    }
  });
});
