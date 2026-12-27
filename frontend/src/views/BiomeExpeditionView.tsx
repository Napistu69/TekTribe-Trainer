import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { CompanionCollectibleCard } from '../components/companions/CompanionCollectibleCard';
import { companionImage } from '../components/companions/companionCollectible';
import { UiIcon } from '../components/shared/UiIcon';
import { useExpeditions } from '../hooks/useExpeditions';
import {
  biomeLandscapeSrc,
  getBiome,
  getBiomeName,
  isExpeditionBiomeId,
} from '../lib/expeditionCatalog';
import {
  MAX_EXPEDITION_PARTIES_PER_MAP,
  MAX_EXPEDITION_PARTY_SIZE,
  partyBlockReason,
} from '../lib/expeditionParty';
import { resetAppContentScroll } from '../lib/scrollAppContent';
import { getExpeditionBadgeIcon } from '../utils/uiIcons';
import { formatRewards, getRewardEmoji, getRewardIcon, historyRewardSummary } from './expeditionRewards';

const MAX_PARTY_SIZE = MAX_EXPEDITION_PARTY_SIZE;
const MAX_PARTIES_PER_MAP = MAX_EXPEDITION_PARTIES_PER_MAP;
const EXPEDITIONS_TAB = '/camp?tab=expeditions';

export function BiomeExpeditionView() {
  const { biomeId } = useParams<{ biomeId: string }>();
  const navigate = useNavigate();
  const {
    duration,
    setDuration,
    dispatchMsg,
    expeditions,
    history,
    companions,
    biomeProgress,
    loading,
    selectedCompanions,
    setSelectedCompanions,
    rewardPopup,
    setRewardPopup,
    adultCompanions,
    toggleCompanionSelection,
    activeCountFor,
    handleDispatch,
    handleCollect,
    handleCancel,
    getCountdown,
    isReady,
    isBiomeUnlocked,
  } = useExpeditions();

  useEffect(() => {
    setSelectedCompanions([]);
  }, [biomeId, setSelectedCompanions]);

  useEffect(() => {
    document.querySelector('.app-content')?.scrollTo({ top: 0 });
    window.scrollTo?.(0, 0);
    resetAppContentScroll();
  }, [biomeId]);

  if (!isExpeditionBiomeId(biomeId)) {
    return <Navigate to="/camp?tab=expeditions" replace />;
  }

  const selected = getBiome(biomeId);
  if (!selected) {
    return <Navigate to="/camp?tab=expeditions" replace />;
  }

  const selectedUnlocked = isBiomeUnlocked(selected.zone_id, selected.in_phase1);
  const biomeExpeditions = expeditions.filter((expedition) => expedition.biome_zone === selected.zone_id);
  const biomeHistory = history.filter((expedition) => expedition.biome_zone === selected.zone_id);
  const mapCount = activeCountFor(selected.zone_id);
  const selectedMapFull = mapCount >= MAX_PARTIES_PER_MAP;
  const dispatchedCompanions = companions.filter((companion) => (
    biomeExpeditions.some((expedition) => expedition.companion_uuids.includes(companion.uuid))
  ));

  return (
    <div className="biome-detail-view">
      {rewardPopup?.show && (
        <div className="reward-popup-overlay" onClick={() => setRewardPopup(null)}>
          <div className="reward-popup" onClick={(event) => event.stopPropagation()}>
            <h3>🎉 Expedition Complete!</h3>
            <p className="reward-biome">{getBiomeName(rewardPopup.biome)}</p>
            <div className="reward-list">
              {formatRewards(rewardPopup.rewards)}
            </div>
            <button className="btn-primary" onClick={() => setRewardPopup(null)}>Collect</button>
          </div>
        </div>
      )}

      <div className="biome-detail-hero" data-biome-hero="">
        <img
          src={biomeLandscapeSrc(selected.imagePrefix)}
          alt={selected.name}
          className="biome-detail-background"
          loading="eager"
          decoding="async"
        />
        {dispatchedCompanions.map((companion, index) => (
          <div
            key={companion.uuid}
            className="dispatched-companion"
            style={{ right: `${6 + index * 16}%` }}
          >
            <img
              src={companionImage(companion.species)}
              alt={companion.species}
              className="dispatched-companion-image"
            />
            <span className="dispatched-companion-name">{companion.name || companion.species}</span>
          </div>
        ))}
        <button type="button" className="back-btn" onClick={() => navigate(EXPEDITIONS_TAB)}>
          ← Back
        </button>
        <div className="biome-detail-title">
          <h1>{selected.name}</h1>
          <p>{selected.description}</p>
          <p className="biome-party-count">{mapCount} / {MAX_PARTIES_PER_MAP} parties</p>
        </div>
      </div>

      {dispatchMsg && <div className="game-message">{dispatchMsg}</div>}

      <div className="biome-detail-content">
        {!selectedUnlocked && (
          <div className="locked-panel" data-lock-panel="">
            <h3 className="locked-panel-title">
              <UiIcon
                className="expedition-status-badge"
                src={getExpeditionBadgeIcon('locked')}
                alt=""
                size={28}
              />
              Locked
            </h3>
            {selected.unlock_criteria && (
              <div className="unlock-requirements">
                <span className="unlock-icon">{selected.unlock_criteria.icon}</span>
                <span className="unlock-desc">{selected.unlock_criteria.description}</span>
                {biomeProgress[selected.zone_id] && (
                  <div className="unlock-progress-large">
                    <div className="meter">
                      <div className="meter-fill" style={{ width: `${biomeProgress[selected.zone_id].progress_percent}%` }} />
                    </div>
                    <span className="progress-text">
                      {biomeProgress[selected.zone_id].current} / {biomeProgress[selected.zone_id].threshold}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {biomeExpeditions.length > 0 && (
          <div className="expeditions-panel">
            <h3>Active parties in this biome</h3>
            {biomeExpeditions.slice(0, MAX_PARTIES_PER_MAP).map((expedition) => {
              const expCompanions = companions.filter((companion) => expedition.companion_uuids.includes(companion.uuid));
              return (
                <div key={expedition.uuid} className="expedition-card">
                  <div className="expedition-companions">
                    {expCompanions.map((companion) => (
                      <div key={companion.uuid} className="expedition-companion">
                        <img
                          src={companionImage(companion.species)}
                          alt={companion.species}
                          className="expedition-companion-image"
                        />
                        <span className="expedition-companion-name">{companion.name || companion.species}</span>
                      </div>
                    ))}
                  </div>
                  <div className="expedition-countdown">
                    {isReady(expedition.returns_at) ? (
                      <span className="ready-text">Ready to collect!</span>
                    ) : (
                      <span className="countdown-timer">{getCountdown(expedition.returns_at)}</span>
                    )}
                  </div>
                  <div className="expedition-actions">
                    {isReady(expedition.returns_at) ? (
                      <button className="btn-primary collect-btn" onClick={() => handleCollect(expedition.uuid)}>Collect</button>
                    ) : (
                      <button className="btn-secondary cancel-btn" onClick={() => handleCancel(expedition.uuid)}>Cancel</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedUnlocked && (
          <div className="dispatch-panel" data-dispatch-panel="">
            <h3>Dispatch Expedition</h3>
            <p className="dispatch-biome-summary">
              <UiIcon
                className="expedition-status-badge"
                src={getExpeditionBadgeIcon(true)}
                alt="Unlocked"
                size={24}
              />
              <strong>{selected.name}</strong>
              {' · '}
              {mapCount} / {MAX_PARTIES_PER_MAP} parties
            </p>
            <div className="biome-rewards">
              <h4>Possible Rewards</h4>
              <div className="rewards-list">
                {selected.rewards.map((reward) => {
                  const icon = getRewardIcon(reward);
                  const emoji = getRewardEmoji(reward);
                  return (
                    <span key={reward} className="reward-tag">
                      {icon && <img className="reward-icon" src={icon} alt="" />}
                      {emoji && <span className="reward-emoji">{emoji}</span>}
                      {reward}
                    </span>
                  );
                })}
              </div>
            </div>
            <p className="dispatch-party-limit">
              Active parties on this map: {mapCount} / {MAX_PARTIES_PER_MAP}
            </p>
            {selectedMapFull && (
              <p className="dispatch-map-full">This map is at the 2-party limit until a party is collected.</p>
            )}
            <div className="duration-select">
              {['2h', '6h', '12h', '24h'].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`duration-btn ${duration === option ? 'active' : ''}`}
                  onClick={() => setDuration(option)}
                >
                  {option}
                </button>
              ))}
            </div>

            <h4>Select Adult Companions (max {MAX_PARTY_SIZE})</h4>
            <div className="companion-selection expedition-party-picker">
              {adultCompanions.length === 0 ? (
                <p className="no-companions">No Adult companions available. Raise a companion to adulthood in Camp first.</p>
              ) : (
                adultCompanions.map((companion, index) => {
                  const reason = partyBlockReason(companion);
                  const selectedCard = selectedCompanions.includes(companion.uuid);
                  return (
                    <button
                      type="button"
                      key={companion.uuid}
                      className={`expedition-party-card ${selectedCard ? 'selected' : ''} ${reason ? 'blocked' : ''}`}
                      onClick={() => toggleCompanionSelection(companion)}
                      disabled={Boolean(reason) || selectedMapFull}
                      aria-pressed={selectedCard}
                    >
                      <CompanionCollectibleCard
                        companion={companion}
                        rosterIndex={index}
                        selected={selectedCard}
                        layout="compact"
                        showcase
                        careDisabled
                      />
                      {reason && <span className="expedition-party-reason">{reason}</span>}
                    </button>
                  );
                })
              )}
            </div>

            <button
              className="btn-primary dispatch-btn"
              onClick={() => handleDispatch(selected.zone_id)}
              disabled={loading || selectedCompanions.length === 0 || selectedMapFull}
            >
              {loading ? 'Dispatching...' : selectedMapFull ? 'Map at 2 / 2 parties' : `Dispatch ${selectedCompanions.length} Companion${selectedCompanions.length !== 1 ? 's' : ''}`}
            </button>
          </div>
        )}

        {selectedUnlocked === false && (
          <div className="biome-rewards biome-rewards-locked">
            <h4>Possible Rewards</h4>
            <div className="rewards-list">
              {selected.rewards.map((reward) => {
                const icon = getRewardIcon(reward);
                const emoji = getRewardEmoji(reward);
                return (
                  <span key={reward} className="reward-tag">
                    {icon && <img className="reward-icon" src={icon} alt="" />}
                    {emoji && <span className="reward-emoji">{emoji}</span>}
                    {reward}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {biomeHistory.length > 0 && (
          <div className="history-panel">
            <h3>Expedition History</h3>
            {biomeHistory.slice(0, 5).map((expedition) => (
              <div key={expedition.uuid} className="history-row">
                <span>{getBiomeName(expedition.biome_zone)}</span>
                <span>{expedition.result?.companion_results?.length || expedition.companion_uuids.length} companions</span>
                <span>{historyRewardSummary(expedition.result)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default BiomeExpeditionView;
