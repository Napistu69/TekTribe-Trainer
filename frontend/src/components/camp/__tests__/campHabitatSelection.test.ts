import {
  CAMP_HABITAT_EMPTY_HINT,
  CAMP_HABITAT_STORAGE_KEY,
  defaultHabitatIds,
  filterHabitatCompanions,
  filterRoamingHabitatCompanions,
  pruneHabitatIds,
  readSavedHabitatIds,
  resolveActiveCompanionUuid,
  resolveHabitatIds,
  toggleHabitatId,
  writeSavedHabitatIds,
  type HabitatStorage,
} from '../campHabitatSelection';

const roster = [
  { uuid: 'pip', species: 'dodo' },
  { uuid: 'lumen', species: 'parasaur' },
  { uuid: 'bastion', species: 'ankylo' },
];

function memoryStorage(initial: Record<string, string> = {}): HabitatStorage {
  const data = { ...initial };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('camp habitat selection', () => {
  it('defaults to the active companion, then the first roster card', () => {
    expect(resolveActiveCompanionUuid(roster, 'parasaur')).toBe('lumen');
    expect(defaultHabitatIds(roster, 'lumen')).toEqual(['lumen']);
    expect(defaultHabitatIds(roster, null)).toEqual(['pip']);
    expect(defaultHabitatIds([], 'lumen')).toEqual([]);
    expect(resolveHabitatIds({ saved: null, roster, activeUuid: 'lumen' })).toEqual(['lumen']);
    expect(resolveHabitatIds({ saved: null, roster, activeUuid: null })).toEqual(['pip']);
  });

  it('toggles cards in and out of the habitat set', () => {
    expect(toggleHabitatId(['pip'], 'lumen')).toEqual(['pip', 'lumen']);
    expect(toggleHabitatId(['pip', 'lumen'], 'pip')).toEqual(['lumen']);
    expect(toggleHabitatId(['lumen'], 'lumen')).toEqual([]);
  });

  it('persists habitat ids in localStorage and reads them back', () => {
    const storage = memoryStorage();
    expect(readSavedHabitatIds(storage)).toBeNull();
    writeSavedHabitatIds(['pip', 'bastion'], storage);
    expect(storage.getItem(CAMP_HABITAT_STORAGE_KEY)).toBe(JSON.stringify(['pip', 'bastion']));
    expect(readSavedHabitatIds(storage)).toEqual(['pip', 'bastion']);
  });

  it('honors an explicit empty selection instead of re-defaulting', () => {
    const storage = memoryStorage();
    writeSavedHabitatIds([], storage);
    const saved = readSavedHabitatIds(storage);
    expect(saved).toEqual([]);
    expect(resolveHabitatIds({ saved, roster, activeUuid: 'pip' })).toEqual([]);
    expect(CAMP_HABITAT_EMPTY_HINT).toBe('Select cards below to place companions in the habitat');
  });

  it('prunes released companions and filters the habitat roster', () => {
    expect(pruneHabitatIds(['pip', 'gone', 'pip', 'lumen'], ['pip', 'lumen', 'bastion'])).toEqual(['pip', 'lumen']);
    expect(resolveHabitatIds({
      saved: ['gone'],
      roster,
      activeUuid: 'bastion',
    })).toEqual(['bastion']);
    expect(filterHabitatCompanions(roster, ['lumen', 'bastion']).map((item) => item.uuid)).toEqual(['lumen', 'bastion']);
    expect(filterHabitatCompanions(roster, [])).toEqual([]);
  });

  it('keeps companions away on expedition out of the 3D habitat roam', () => {
    const habitat = [
      { uuid: 'pip', species: 'dodo', current_state: 'resting' },
      { uuid: 'lumen', species: 'parasaur', current_state: 'on_expedition' },
      { uuid: 'bastion', species: 'ankylo', current_state: 'expedition' },
    ];
    expect(filterRoamingHabitatCompanions(habitat, ['pip', 'lumen', 'bastion']).map((item) => item.uuid)).toEqual(['pip']);
  });
});
