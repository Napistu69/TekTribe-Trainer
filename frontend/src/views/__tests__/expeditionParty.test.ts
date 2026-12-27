import {
  isAdultCompanion,
  isCompanionAway,
  partyBlockReason,
} from '../../lib/expeditionParty';

const adult = {
  maturation_progress: 1,
  life_stage: 'adult',
  current_state: 'resting',
  health_status: 1,
};

describe('expedition party eligibility', () => {
  it('treats maturation 100% as Adult even if life_stage is stale', () => {
    expect(isAdultCompanion({ maturation_progress: 1, life_stage: 'adolescent' })).toBe(true);
    expect(isAdultCompanion({ maturation_progress: 0.99, life_stage: 'adult' })).toBe(false);
  });

  it('blocks away or injured Adults with inline reasons', () => {
    expect(partyBlockReason({ ...adult, current_state: 'on_expedition' })).toBe('On expedition');
    expect(partyBlockReason({ ...adult, health_status: 0.4 })).toBe('Too injured');
    expect(partyBlockReason(adult)).toBeNull();
    expect(isCompanionAway({ current_state: 'expedition' })).toBe(true);
  });
});
